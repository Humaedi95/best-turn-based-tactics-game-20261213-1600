// Emberline Tactics — dossier builder entrypoint.
//
// What this script does, in order:
//   1. Stages the finished game for make.fun by mirroring game/ and
//      screenshots/ into the output folder.
//   2. Asks the vendored dossier builder to describe the submission
//      and saves that description as dossier.json.
//   3. If the builder refuses the submission, walks game/ and
//      screenshots/ with its own checks and prints every problem it
//      finds, so a failed run still explains itself instead of dying
//      on a single opaque error.
//
// Run from the repo root, for example:
//   MAKEFUN_OUTPUT_DIR=../out2 node main.ts

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// Caps the bounty gate enforces. Keep these in sync with the call to
// buildDossier below; the audit further down reuses them so a refusal
// is always explained against the same numbers.
const TEXT_BUDGET = 163_840; // max source-text bytes carried in the dossier
const SHOT_LIMIT = 4; // max screenshots
const SHOT_BUDGET = 262_144; // max bytes of one screenshot (256 KiB)
const GAME_FILE_LIMIT = 993; // max files under game/
const GAME_BYTE_LIMIT = 50_331_648; // max total bytes under game/ (48 MiB)
const PATH_BYTE_LIMIT = 1_000; // max bytes of one game path
const INDEX_LIMIT = 1_048_576; // max bytes of game/index.html (1 MiB)

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

interface FoundEntry {
  rel: string;
  abs: string;
  kind: 'file' | 'dir' | 'other';
  bytes: number;
}

// Recursively list everything under `root`. Symlinks are reported as
// 'other' without being followed, so a link can never smuggle a file
// in through the back door.
function walkTree(root: string): FoundEntry[] {
  const found: FoundEntry[] = [];
  const visit = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const abs = join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        found.push({ rel, abs, kind: 'other', bytes: 0 });
      } else if (entry.isDirectory()) {
        found.push({ rel, abs, kind: 'dir', bytes: 0 });
        visit(abs, rel);
      } else if (entry.isFile()) {
        found.push({ rel, abs, kind: 'file', bytes: statSync(abs).size });
      } else {
        found.push({ rel, abs, kind: 'other', bytes: 0 });
      }
    }
  };
  visit(root, '');
  return found;
}

// Copy a directory tree file by file and return how many files were
// copied. Symlinks and special files are deliberately left behind;
// the audit below reports them instead of copying something the gate
// would reject.
function mirrorDir(src: string, dst: string): number {
  mkdirSync(dst, { recursive: true });
  let copied = 0;
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dst, entry.name);
    if (entry.isDirectory()) {
      copied += mirrorDir(from, to);
    } else if (entry.isFile()) {
      copyFileSync(from, to);
      copied += 1;
    }
  }
  return copied;
}

// True when the file at `abs` starts with a PNG signature or a JPEG
// start-of-image marker. Extension alone is not enough to trust.
function looksLikePngOrJpeg(abs: string): boolean {
  const head = readFileSync(abs).subarray(0, PNG_MAGIC.length);
  if (PNG_MAGIC.every((byte, i) => head[i] === byte)) return true;
  return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
}

// Walk game/ and screenshots/ and collect every refusal in plain
// words. Returns an empty list when nothing is wrong.
function auditSubmission(repoRoot: string): string[] {
  const problems: string[] = [];
  const gameDir = join(repoRoot, 'game');
  const shotsDir = join(repoRoot, 'screenshots');

  if (!existsSync(gameDir)) {
    problems.push('game/ folder is missing from the repo');
  } else {
    const entries = walkTree(gameDir);
    const files = entries.filter((e) => e.kind === 'file');
    for (const entry of entries.filter((e) => e.kind === 'other')) {
      problems.push(
        `game/${entry.rel} is a symlink or special file, not a regular file`,
      );
    }
    const index = files.find((f) => f.rel === 'index.html');
    if (!index) {
      problems.push('game/index.html is missing');
    } else if (index.bytes > INDEX_LIMIT) {
      problems.push(
        `game/index.html is ${index.bytes} bytes, over the ${INDEX_LIMIT} byte limit`,
      );
    }
    if (files.length > GAME_FILE_LIMIT) {
      problems.push(
        `game/ holds ${files.length} files, over the ${GAME_FILE_LIMIT} file limit`,
      );
    }
    const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
    if (totalBytes > GAME_BYTE_LIMIT) {
      problems.push(
        `game/ totals ${totalBytes} bytes, over the ${GAME_BYTE_LIMIT} byte limit`,
      );
    }
    for (const file of files) {
      if (Buffer.byteLength(file.rel, 'utf8') > PATH_BYTE_LIMIT) {
        problems.push(
          `game/${file.rel} path is over ${PATH_BYTE_LIMIT} bytes long`,
        );
      }
    }
  }

  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ folder is missing from the repo');
  } else {
    const entries = walkTree(shotsDir);
    const files = entries.filter((e) => e.kind === 'file');
    for (const entry of entries.filter((e) => e.kind === 'other')) {
      problems.push(
        `screenshots/${entry.rel} is a symlink or special file, not a regular file`,
      );
    }
    if (files.length === 0) {
      problems.push('screenshots/ folder is empty — at least one screenshot is required');
    }
    if (files.length > SHOT_LIMIT) {
      problems.push(
        `found ${files.length} screenshots, over the ${SHOT_LIMIT} screenshot limit`,
      );
    }
    for (const file of files) {
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.(png|jpe?g)$/i.test(file.rel)) {
        problems.push(
          `screenshot name ${file.rel} is not allowed — use letters, digits, dashes and a .png or .jpg ending`,
        );
      }
      if (file.bytes === 0) {
        problems.push(`screenshot ${file.rel} is empty`);
      } else if (file.bytes > SHOT_BUDGET) {
        problems.push(
          `screenshot ${file.rel} is ${file.bytes} bytes, over the ${SHOT_BUDGET} byte limit`,
        );
      } else if (!looksLikePngOrJpeg(file.abs)) {
        problems.push(`screenshot ${file.rel} is neither a PNG nor a JPEG file`);
      }
    }
  }

  return problems;
}

function main(): void {
  const repoRoot = dirname(fileURLToPath(import.meta.url));
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
  const gameDir = join(repoRoot, 'game');
  const shotsDir = join(repoRoot, 'screenshots');

  mkdirSync(outDir, { recursive: true });
  const stagedGame = existsSync(gameDir)
    ? mirrorDir(gameDir, join(outDir, 'game'))
    : 0;
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  const stagedShots = existsSync(shotsDir)
    ? mirrorDir(shotsDir, join(outDir, 'screenshots'))
    : 0;

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(repoRoot, {
      text_max_bytes: TEXT_BUDGET,
      screenshots: { max: SHOT_LIMIT, max_bytes: SHOT_BUDGET },
      game_max_files: GAME_FILE_LIMIT,
      game_max_bytes: GAME_BYTE_LIMIT,
      game_path_max_bytes: PATH_BYTE_LIMIT,
    });
  } catch (error) {
    if (error instanceof DossierError) {
      const problems = auditSubmission(repoRoot);
      if (problems.length === 0) {
        problems.push(`dossier builder refused the submission: ${error.message}`);
      }
      for (const problem of problems) console.error(`refused: ${problem}`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }

  const dossierPath = join(outDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  console.log(
    `dossier written: ${dossierPath} (${dossier.length} bytes, ` +
      `${stagedGame} game files and ${stagedShots} screenshots staged)`,
  );
}

main();
