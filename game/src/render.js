// Canvas 2D rendering for Emberline Tactics. Everything is drawn; no images,
// no fonts loaded from the network (system fonts only).
import { COLS, ROWS, T, CLASSES, terrainAt, reachableTiles, attackableTiles, selectedUnit, turnOrder, manhattan } from './game.js';

export const W = 1280;
export const H = 800;
export const BOARD = { x: 36, y: 118, tile: 72 };
export const PANEL = { x: 800, y: 118, w: 444, h: 640 };

export function layout() {
  const b = PANEL;
  return {
    board: BOARD,
    buttons: {
      end: { x: b.x, y: b.y + 368, w: 214, h: 44 },
      ability: { x: b.x + 230, y: b.y + 368, w: 214, h: 44 },
      restart: { x: b.x, y: b.y + 420, w: 214, h: 44 },
      sound: { x: b.x + 230, y: b.y + 420, w: 214, h: 44 },
    },
    startButton: { x: W / 2 - 130, y: 560, w: 260, h: 60 },
    overButton: { x: W / 2 - 130, y: 540, w: 260, h: 60 },
  };
}

function tileRect(x, y) {
  return { x: BOARD.x + x * BOARD.tile, y: BOARD.y + y * BOARD.tile, s: BOARD.tile };
}

export function pointInRect(px, py, r) {
  return px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;
}

export function tileAtPoint(px, py) {
  const tx = Math.floor((px - BOARD.x) / BOARD.tile);
  const ty = Math.floor((py - BOARD.y) / BOARD.tile);
  if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) return null;
  return { x: tx, y: ty };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawButton(ctx, r, label, enabled, accent) {
  ctx.save();
  roundRect(ctx, r.x, r.y, r.w, r.h, 8);
  ctx.fillStyle = enabled ? (accent || '#e2574c') : '#3a4552';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = enabled ? '#fff' : '#9aa5b1';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1);
  ctx.restore();
}

function terrainColor(t) {
  if (t === T.FOREST) return '#24402a';
  if (t === T.ROCK) return '#454550';
  if (t === T.EMBER) return '#5a2d1a';
  return '#33402f';
}

export function draw(ctx, game, ui) {
  // Background.
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#171d29');
  g.addColorStop(1, '#10141c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  drawTopBar(ctx, game);
  if (game.screen === 'title') {
    drawBoard(ctx, game, ui);
    drawTitleOverlay(ctx);
    return;
  }
  drawBoard(ctx, game, ui);
  drawPanel(ctx, game, ui);
  if (game.screen === 'win' || game.screen === 'lose') drawOverOverlay(ctx, game);
}

function drawTopBar(ctx, game) {
  ctx.save();
  ctx.fillStyle = '#1e2635';
  ctx.fillRect(0, 0, W, 96);
  ctx.fillStyle = '#e2574c';
  ctx.fillRect(0, 96, W, 3);
  ctx.fillStyle = '#f5efe0';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('EMBERLINE TACTICS', 36, 34);
  ctx.fillStyle = '#f2a541';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('A turn-based tactics battle — hold the ember line.', 36, 68);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f5efe0';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`Turn ${game.turn}  •  Score ${game.score}`, W - 36, 30);
  const phase = game.screen === 'win' ? 'Victory!' : game.screen === 'lose' ? 'Defeat' : game.phase === 'player' ? 'Your turn' : 'Enemy turn…';
  ctx.fillStyle = game.phase === 'player' ? '#7fd08a' : '#f2a541';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(phase, W - 36, 62);
  ctx.fillStyle = '#c9d2de';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`Kills ${game.kills}/5  •  Damage ${game.damageDealt}`, W - 36, 84);
  ctx.restore();
}

function drawBoard(ctx, game, ui) {
  const sel = selectedUnit(game);
  const hoverTile = ui.hoverTile;
  const hoverUnit = ui.hoverUnit;

  // Tiles first — highlights are painted on top of them.
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const r = tileRect(x, y);
      const t = terrainAt(x, y);
      ctx.fillStyle = terrainColor(t);
      ctx.fillRect(r.x + 1, r.y + 1, r.s - 2, r.s - 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.s - 1, r.s - 1);
      if (t === T.FOREST) {
        ctx.fillStyle = '#3f7a4a';
        ctx.font = '26px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♣', r.x + r.s / 2, r.y + r.s / 2);
      } else if (t === T.ROCK) {
        ctx.fillStyle = '#6b6b78';
        ctx.font = '24px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('▲', r.x + r.s / 2, r.y + r.s / 2);
      } else if (t === T.EMBER) {
        ctx.fillStyle = '#f2a541';
        ctx.font = '22px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✦', r.x + r.s / 2, r.y + r.s / 2);
      }
    }
  }

  // Range highlights (on top of the tiles).
  if (game.screen === 'battle' && game.phase === 'player') {
    const showUnit = sel || hoverUnit;
    if (showUnit) {
      const reach = reachableTiles(game, showUnit);
      for (const key of reach.keys()) {
        const [x, y] = key.split(',').map(Number);
        const r = tileRect(x, y);
        ctx.fillStyle = 'rgba(77,182,214,0.30)';
        ctx.fillRect(r.x + 2, r.y + 2, r.s - 4, r.s - 4);
      }
      if (showUnit === sel) {
        for (const t of attackableTiles(game, showUnit)) {
          const r = tileRect(t.x, t.y);
          ctx.fillStyle = 'rgba(226,87,76,0.25)';
          ctx.fillRect(r.x + 2, r.y + 2, r.s - 4, r.s - 4);
        }
      }
      // Ability AoE preview for the mage.
      if (showUnit === sel && game.mode === 'ability' && showUnit.cls === 'mage' && hoverTile) {
        for (let y = 0; y < ROWS; y++) {
          for (let x = 0; x < COLS; x++) {
            if (manhattan(x, y, hoverTile.x, hoverTile.y) <= 2) {
              const r = tileRect(x, y);
              ctx.fillStyle = 'rgba(242,165,65,0.38)';
              ctx.fillRect(r.x + 2, r.y + 2, r.s - 4, r.s - 4);
            }
          }
        }
      }
    }
  }

  // Cursor (keyboard).
  if (ui.showCursor && game.screen === 'battle') {
    const r = tileRect(game.cursor.x, game.cursor.y);
    ctx.strokeStyle = '#f5efe0';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x + 4, r.y + 4, r.s - 8, r.s - 8);
  }

  // Hover tile outline.
  if (hoverTile && game.screen === 'battle') {
    const r = tileRect(hoverTile.x, hoverTile.y);
    ctx.strokeStyle = 'rgba(245,239,224,0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x + 3, r.y + 3, r.s - 6, r.s - 6);
  }

  // Units.
  for (const u of game.units) {
    if (!u.alive) continue;
    drawUnit(ctx, game, u, sel && u.id === sel.id);
  }

  // Board caption.
  ctx.save();
  ctx.fillStyle = '#8b98a9';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('♣ Forest: −2 damage taken    ▲ Rock: blocked    ✦ Ember: 2 burn damage on move end', BOARD.x, BOARD.y + ROWS * BOARD.tile + 24);
  ctx.fillText('Click a unit to select • click a blue tile to move • click a red-ringed enemy to attack • Space: end turn', BOARD.x, BOARD.y + ROWS * BOARD.tile + 44);
  ctx.restore();
}

function drawUnit(ctx, game, u, isSelected) {
  const r = tileRect(u.x, u.y);
  const cx = r.x + r.s / 2;
  const cy = r.y + r.s / 2;
  const cls = CLASSES[u.cls];
  ctx.save();
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 24, 24, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.beginPath();
  ctx.arc(cx, cy, 25, 0, Math.PI * 2);
  ctx.fillStyle = cls.color;
  ctx.fill();
  ctx.lineWidth = u.side === 'player' ? 3 : 3;
  ctx.strokeStyle = u.side === 'player' ? '#7fd0ff' : '#ff8a7a';
  ctx.stroke();
  if (isSelected) {
    ctx.beginPath();
    ctx.arc(cx, cy, 31, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (u.acted && u.moved && game.phase === 'player' && u.side === 'player') {
    ctx.beginPath();
    ctx.arc(cx, cy, 25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
  }
  // Shield pip.
  if (u.shield > 0) {
    ctx.fillStyle = '#7fd0ff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('⛨' + u.shield, cx + 24, cy - 24);
  }
  // Glyph + HP number inside the circle (nothing spills into the tile below).
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cls.glyph, cx, cy - 5);
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(`${u.hp}`, cx, cy + 13);
  // HP bar (stays inside the tile).
  const bw = 46;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(cx - bw / 2, cy + 28, bw, 6);
  ctx.fillStyle = u.hp / u.maxHp > 0.5 ? '#7fd08a' : u.hp / u.maxHp > 0.25 ? '#f2a541' : '#e2574c';
  ctx.fillRect(cx - bw / 2, cy + 28, bw * (u.hp / u.maxHp), 6);
  ctx.restore();
}

function drawPanel(ctx, game, ui) {
  const p = PANEL;
  ctx.save();
  ctx.fillStyle = '#1e2635';
  roundRect(ctx, p.x, p.y, p.w, p.h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();

  let y = p.y + 26;
  ctx.fillStyle = '#f5efe0';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('TURN ORDER', p.x + 18, y);
  y += 26;
  const order = turnOrder(game);
  ctx.font = '14px system-ui, sans-serif';
  for (const u of order) {
    const cls = CLASSES[u.cls];
    const active = game.phase === 'player' && u.side === 'player' && !u.acted;
    ctx.fillStyle = u.side === 'player' ? '#7fd0ff' : '#ff8a7a';
    ctx.beginPath();
    ctx.arc(p.x + 26, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5efe0';
    ctx.fillText(`${u.name} — ${cls.name}`, p.x + 40, y);
    ctx.fillStyle = active ? '#7fd08a' : '#8b98a9';
    ctx.textAlign = 'right';
    ctx.fillText(`${u.hp}/${u.maxHp} HP${u.acted && u.side === 'player' ? ' • done' : ''}`, p.x + p.w - 18, y);
    ctx.textAlign = 'left';
    y += 20;
  }

  // Selected unit card.
  const sel = selectedUnit(game);
  y += 8;
  ctx.fillStyle = '#f5efe0';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(sel ? 'SELECTED UNIT' : 'SELECT A UNIT', p.x + 18, y);
  y += 24;
  if (sel) {
    const cls = CLASSES[sel.cls];
    ctx.fillStyle = cls.color;
    ctx.beginPath();
    ctx.arc(p.x + 34, y + 6, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(cls.glyph, p.x + 34, y + 7);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f5efe0';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(`${sel.name} — ${cls.name}`, p.x + 58, y + 6);
    y += 26;
    ctx.fillStyle = '#c9d2de';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(`HP ${sel.hp}/${sel.maxHp}${sel.shield ? `  •  Shield ${sel.shield}` : ''}   Move ${sel.move}   Range ${sel.range}   Dmg ${sel.dmg}`, p.x + 18, y);
    y += 22;
    ctx.fillText(`Ability: ${cls.abilityName} — ${cls.abilityDesc}`, p.x + 18, y);
    y += 22;
    ctx.fillStyle = game.mode === 'ability' ? '#f2a541' : '#8b98a9';
    ctx.fillText(sel.abilityUsed ? 'Ability used this turn.' : game.mode === 'ability' ? 'Ability armed — click a target tile.' : 'Press A or the Ability button to arm the ability.', p.x + 18, y);
  } else {
    ctx.fillStyle = '#8b98a9';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Click one of your blue-ringed units on the grid.', p.x + 18, y);
    y += 22;
    ctx.fillText('Hover any unit to preview its move and attack range.', p.x + 18, y);
  }

  // Buttons.
  const L = layout();
  const inBattle = game.screen === 'battle';
  drawButton(ctx, L.buttons.end, 'End Turn  (Space)', inBattle && game.phase === 'player', '#e2574c');
  drawButton(ctx, L.buttons.ability, 'Ability  (A)', !!(sel && !sel.abilityUsed && inBattle && game.phase === 'player'), '#9b6dd6');
  drawButton(ctx, L.buttons.restart, 'Restart  (R)', true, '#3a4552');
  drawButton(ctx, L.buttons.sound, ui.muted ? 'Sound: Off' : 'Sound: On', true, '#3a4552');

  // Battle log.
  let ly = p.y + 486;
  ctx.fillStyle = '#f5efe0';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('BATTLE LOG', p.x + 18, ly);
  ly += 24;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#c9d2de';
  for (const line of game.log) {
    ctx.fillText('• ' + line, p.x + 18, ly, p.w - 36);
    ly += 18;
  }
  ctx.restore();
}

function drawTitleOverlay(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,13,18,0.82)';
  ctx.fillRect(0, 96, W, H - 96);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5efe0';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.fillText('EMBERLINE TACTICS', W / 2, 260);
  ctx.fillStyle = '#f2a541';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('Five heroes. Five foes. One ember line to hold.', W / 2, 306);
  ctx.fillStyle = '#c9d2de';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Command Bara, Raka, Sela, Nyala and Tirta across a burning grid.', W / 2, 350);
  ctx.fillText('Move, attack, and spend each hero’s special ability — then survive the enemy turn.', W / 2, 378);
  ctx.fillText('Win by defeating all five enemies. Lose if your whole squad falls.', W / 2, 406);
  ctx.fillStyle = '#8b98a9';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Mouse: select • move • attack      Space: end turn      A: ability      Esc: deselect      R: restart', W / 2, 452);
  ctx.fillText('Arrow keys move the cursor, Enter selects and acts.', W / 2, 478);
  const L = layout();
  drawButton(ctx, L.startButton, 'START BATTLE', true, '#e2574c');
  ctx.fillStyle = '#8b98a9';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Original game — no libraries, no network, sounds are oscillator blips.', W / 2, 660);
  ctx.restore();
}

function drawOverOverlay(ctx, game) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,13,18,0.78)';
  ctx.fillRect(0, 96, W, H - 96);
  ctx.textAlign = 'center';
  const win = game.screen === 'win';
  ctx.fillStyle = win ? '#7fd08a' : '#e2574c';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(win ? 'VICTORY!' : 'DEFEAT', W / 2, 300);
  ctx.fillStyle = '#f5efe0';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText(win ? 'Every foe has fallen. The ember line holds!' : 'Your squad has fallen. The embers take the field.', W / 2, 352);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(`Final score: ${game.score}   •   Turns: ${game.turn}   •   Enemies defeated: ${game.kills}/5`, W / 2, 396);
  ctx.fillText(`Damage dealt: ${game.damageDealt}`, W / 2, 428);
  const L = layout();
  drawButton(ctx, L.overButton, 'PLAY AGAIN  (R)', true, '#e2574c');
  ctx.restore();
}
