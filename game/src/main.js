// Emberline Tactics — bootstrap, input and the render loop.
import {
  createGame, selectedUnit, unitAt, moveUnit, attackUnit, useAbility,
  endPlayerTurn, startPlayerTurn, checkEnd, aiActOne, CLASSES,
} from './game.js';
import { draw, layout, tileAtPoint, pointInRect, W, H } from './render.js';
import { stageShot } from './stage.js';
import { sfx, unlockAudio, setMuted } from './audio.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || (Date.now() % 100000)) || 1;

let game = createGame(seed);
let ui = { hoverTile: null, hoverUnit: null, showCursor: false, muted: false };
let staged = false;

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');

function restart() {
  game = createGame(Number(params.get('seed') || (Date.now() % 100000)) || 1);
  game.screen = 'title';
  ui = { hoverTile: null, hoverUnit: null, showCursor: false, muted: ui.muted };
  staged = false;
}

function startBattle() {
  game.screen = 'battle';
  startPlayerTurn(game);
  sfx.turn();
}

function boardClick(tile) {
  if (game.screen !== 'battle' || game.phase !== 'player') return;
  const sel = selectedUnit(game);
  const clicked = unitAt(game, tile.x, tile.y);
  // Clicking an enemy: attack if in range of the selected unit.
  if (clicked && clicked.side === 'enemy' && sel && !sel.acted) {
    if (attackUnit(game, sel, clicked)) {
      sfx.attack();
      setTimeout(() => sfx.hit(), 90);
      afterAction();
      return;
    }
    sfx.error();
    return;
  }
  // Clicking one of our own units: select it.
  if (clicked && clicked.side === 'player') {
    game.selectedId = clicked.id;
    game.mode = 'move';
    sfx.select();
    return;
  }
  if (!sel) return;
  // Ability mode: mage Ember Burst targets a tile.
  if (game.mode === 'ability' && sel.cls === 'mage') {
    if (useAbility(game, sel, tile.x, tile.y)) {
      sfx.ability();
      afterAction();
    } else {
      sfx.error();
    }
    return;
  }
  // Otherwise: move to the clicked tile if reachable.
  if (!sel.moved && moveUnit(game, sel, tile.x, tile.y)) {
    sfx.move();
    afterAction();
    return;
  }
  game.selectedId = null;
  game.mode = 'move';
}

function afterAction() {
  game.mode = 'move';
  if (checkEnd(game)) {
    if (game.screen === 'win') sfx.win();
    else sfx.lose();
  }
}

function toggleAbility() {
  const sel = selectedUnit(game);
  if (!sel || game.screen !== 'battle' || game.phase !== 'player') return;
  if (sel.abilityUsed || sel.acted) {
    sfx.error();
    return;
  }
  const cls = CLASSES[sel.cls];
  if (cls.ability === 'emberburst' || cls.ability === 'mend' || cls.ability === 'doubleshot') {
    game.mode = game.mode === 'ability' ? 'move' : 'ability';
    sfx.select();
  } else {
    // Bulwark / Dash apply immediately.
    if (useAbility(game, sel)) {
      sfx.ability();
      afterAction();
    }
  }
}

function endTurn() {
  if (game.screen !== 'battle' || game.phase !== 'player') return;
  sfx.turn();
  endPlayerTurn(game);
}

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  const px = (e.clientX - r.left) * (W / r.width);
  const py = (e.clientY - r.top) * (H / r.height);
  const tile = tileAtPoint(px, py);
  ui.hoverTile = tile;
  ui.hoverUnit = tile ? unitAt(game, tile.x, tile.y) : null;
});

canvas.addEventListener('mouseleave', () => {
  ui.hoverTile = null;
  ui.hoverUnit = null;
});

canvas.addEventListener('click', (e) => {
  unlockAudio();
  const r = canvas.getBoundingClientRect();
  const px = (e.clientX - r.left) * (W / r.width);
  const py = (e.clientY - r.top) * (H / r.height);
  const L = layout();
  if (game.screen === 'title') {
    if (pointInRect(px, py, L.startButton)) startBattle();
    return;
  }
  if (game.screen === 'win' || game.screen === 'lose') {
    if (pointInRect(px, py, L.overButton)) restart();
    return;
  }
  if (pointInRect(px, py, L.buttons.end)) { endTurn(); return; }
  if (pointInRect(px, py, L.buttons.ability)) { toggleAbility(); return; }
  if (pointInRect(px, py, L.buttons.restart)) { restart(); return; }
  if (pointInRect(px, py, L.buttons.sound)) {
    ui.muted = !ui.muted;
    setMuted(ui.muted);
    return;
  }
  const tile = tileAtPoint(px, py);
  if (tile) boardClick(tile);
});

window.addEventListener('keydown', (e) => {
  if (e.key === ' ') { e.preventDefault(); endTurn(); return; }
  if (e.key === 'Escape') { game.selectedId = null; game.mode = 'move'; return; }
  if (e.key === 'a' || e.key === 'A') { toggleAbility(); return; }
  if (e.key === 'r' || e.key === 'R') { restart(); return; }
  if (e.key === 'm' || e.key === 'M') { ui.muted = !ui.muted; setMuted(ui.muted); return; }
  if (e.key === 'Enter') {
    if (game.screen === 'title') { startBattle(); return; }
    if (game.screen === 'win' || game.screen === 'lose') { restart(); return; }
    ui.showCursor = true;
    boardClick(game.cursor);
    return;
  }
  const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  if (arrows[e.key]) {
    e.preventDefault();
    ui.showCursor = true;
    const [dx, dy] = arrows[e.key];
    game.cursor.x = Math.max(0, Math.min(9, game.cursor.x + dx));
    game.cursor.y = Math.max(0, Math.min(7, game.cursor.y + dy));
  }
});

// AI phase: one enemy acts every 550 ms so the player can follow the battle.
let lastAiStep = 0;
function stepAi(now) {
  if (game.phase !== 'ai' || !game.aiQueue.length) return;
  if (now - lastAiStep < 550) return;
  lastAiStep = now;
  const step = game.aiQueue.shift();
  if (step.type === 'act') {
    aiActOne(game, step.unit);
    if (checkEnd(game)) {
      game.aiQueue = [];
      if (game.screen === 'win') sfx.win();
      else sfx.lose();
      return;
    }
  } else if (step.type === 'endAi') {
    game.turn += 1;
    startPlayerTurn(game);
    sfx.turn();
  }
}

function frame(now) {
  if (shot && !staged) {
    ui = { ...ui, ...stageShot(game, shot) };
    staged = true;
  }
  stepAi(now);
  draw(ctx, game, ui);
  if (shot && staged && !window.__shotReady) {
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
