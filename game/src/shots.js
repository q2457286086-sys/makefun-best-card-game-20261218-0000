// Ember Lantern Duel — screenshot staging. Each scene is reached by playing the real
// engine with legal autopilot moves; nothing here fakes a board. The browser entry
// (main.js) calls stageShot() when the URL carries ?shot=title|table|win|loss, and the
// Node tests call the same functions to prove every scene is genuinely reachable.

import { createGame } from './engine.js';
import { aiTakeTurn, badTakeTurn, simulateMatch } from './ai.js';

function boardCount(side) { return side.board.filter(Boolean).length; }

// table: a mid-game moment — round 4+, both boards hold 2+ creatures, both heroes have
// taken damage, the player holds 4+ cards, and the last action left a visible banner
// plus floating damage numbers. Seeds are searched until a real game passes through
// such a moment at the start of a player turn.
export function stageTable(seed = 7) {
  for (let s = seed; s < seed + 400; s++) {
    const state = createGame(s);
    let guard = 0;
    while (state.phase === 'play' && guard++ < 200) {
      if (state.active === 'player') {
        const ready =
          state.round >= 4 &&
          boardCount(state.player) >= 2 &&
          boardCount(state.ai) >= 2 &&
          state.player.life < 30 &&
          state.ai.life < 30 &&
          state.player.hand.length >= 4;
        if (ready) {
          state.shotSeed = s;
          // Banner = the most recent meaningful line (not a bare "ends the turn"),
          // floaters = the damage numbers that real action produced.
          const interesting = [...state.log].reverse().find((m) => !m.includes('ends the turn'));
          if (interesting) state.lastEvent = interesting;
          if (state.lastFloaters && state.lastFloaters.length) state.floaters = state.lastFloaters.slice();
          return state;
        }
        aiTakeTurn(state, 'player');
      } else {
        aiTakeTurn(state, 'ai');
      }
    }
  }
  // Extremely defensive fallback (never observed in tests): return a plain game.
  const fallback = createGame(seed);
  fallback.shotSeed = seed;
  return fallback;
}

// win: the autopilot plays a full legal match against the Keeper until the player
// wins. Seeds are searched internally; the rules are never bent.
export function stageWin(seed = 7) {
  // Score every real win and keep the richest final board: a combat finish (not
  // fatigue), creatures still standing, and a player who took real damage.
  let best = null, bestScore = -1;
  for (let s = seed; s < seed + 160; s++) {
    const state = simulateMatch(s, 'ai');
    if (state.phase !== 'win') continue;
    state.shotSeed = s;
    let score = 0;
    if (state.round <= 14) score += 3;
    if (boardCount(state.player) >= 2) score += 2;
    if (boardCount(state.ai) >= 1) score += 1;
    if (state.player.life <= 24) score += 1;
    if (state.ai.life >= -5) score += 1;
    if (state.player.hand.length >= 2) score += 1;
    if (score > bestScore) { bestScore = score; best = state; }
    if (bestScore >= 9) break;
  }
  if (best) return best;
  const fallback = simulateMatch(seed, 'ai');
  fallback.shotSeed = seed;
  return fallback;
}

// loss: the poor pilot (never attacks the hero) plays a full legal match until the
// Keeper wins.
export function stageLoss(seed = 7) {
  for (let s = seed; s < seed + 400; s++) {
    const state = simulateMatch(s, 'bad');
    if (state.phase === 'loss') { state.shotSeed = s; return state; }
  }
  const fallback = simulateMatch(seed, 'bad');
  fallback.shotSeed = seed;
  return fallback;
}

// title: the title screen floats over a quiet, already-dealt table. We stage a real
// table state as the backdrop so the cover shows the actual game, dimmed.
export function stageTitle(seed = 7) {
  const state = stageTable(seed);
  state.screen = 'title';
  return state;
}

export function stageShot(name, seed = 7) {
  switch (name) {
    case 'title': return stageTitle(seed);
    case 'table': return stageTable(seed);
    case 'win': return stageWin(seed);
    case 'loss': return stageLoss(seed);
    default: return createGame(seed);
  }
}

// Used by tests: run one full bad-pilot match and report its shape.
export function playBadMatch(seed) {
  const state = createGame(seed);
  let guard = 0;
  while (state.phase === 'play' && guard++ < 400) {
    if (state.active === 'player') badTakeTurn(state, 'player');
    else aiTakeTurn(state, 'ai');
  }
  return state;
}
