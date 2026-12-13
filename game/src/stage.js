// Deterministic screenshot staging for ?shot=start|play|tactics|end.
// Plays the REAL rules forward from a fixed seed with the autopilot, so every
// screenshot is a genuine render of the game — never a mock-up.
import { autopilotPlayerTurn, runAiTurnSync, endPlayerTurn, checkEnd } from './game.js';

function runRounds(game, n) {
  for (let i = 0; i < n; i++) {
    if (game.screen !== 'battle') break;
    autopilotPlayerTurn(game);
    if (game.screen !== 'battle') break;
    endPlayerTurn(game);
    runAiTurnSync(game);
  }
}

export function stageShot(game, shot) {
  game.screen = 'battle';
  game.phase = 'player';
  game.log = ['The ember line holds. Defeat all five foes!'];
  const ui = { hoverTile: null, hoverUnit: null, showCursor: false, muted: true };
  if (shot === 'start') {
    // First turn, Vanguard selected with move + attack ranges visible.
    game.selectedId = 'p1';
    game.mode = 'move';
    game.cursor = { x: 2, y: 3 };
    ui.showCursor = true;
    return ui;
  }
  if (shot === 'play') {
    // Mid-battle after three full rounds, Ranger selected showing her long range.
    runRounds(game, 3);
    if (game.screen === 'battle') {
      const ranger = game.units.find((u) => u.id === 'p3' && u.alive);
      if (ranger) {
        game.selectedId = 'p3';
        game.mode = 'move';
        game.cursor = { x: ranger.x, y: ranger.y };
        ui.showCursor = true;
        const foe = game.units.find((u) => u.side === 'enemy' && u.alive);
        if (foe) ui.hoverTile = { x: foe.x, y: foe.y };
      }
    }
    return ui;
  }
  if (shot === 'tactics') {
    // Ability moment: after two rounds the Sparkweaver is armed with Ember Burst.
    runRounds(game, 2);
    if (game.screen === 'battle') {
      const mage = game.units.find((u) => u.id === 'p4' && u.alive);
      if (mage) {
        game.selectedId = 'p4';
        game.mode = 'ability';
        const foes = game.units.filter((u) => u.side === 'enemy' && u.alive);
        if (foes.length) {
          ui.hoverTile = { x: foes[0].x, y: foes[0].y };
          game.cursor = { x: foes[0].x, y: foes[0].y };
          ui.showCursor = true;
        }
      }
    }
    return ui;
  }
  if (shot === 'end') {
    // Autopilot to the end of the battle (victory screen).
    let rounds = 0;
    while (game.screen === 'battle' && rounds < 40) {
      autopilotPlayerTurn(game);
      if (game.screen !== 'battle') break;
      endPlayerTurn(game);
      runAiTurnSync(game);
      rounds += 1;
    }
    return ui;
  }
  return ui;
}
