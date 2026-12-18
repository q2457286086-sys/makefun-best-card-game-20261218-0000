// Ember Lantern Duel — the Lantern Keeper's brain, plus the autopilots used for
// screenshot staging and tests. All three play through engine.applyAction, so every
// staged screenshot is a real, legal game state — never a mockup.

import { CARDS } from './cards.js';
import { applyAction, createGame, foeOf, hasGuard } from './engine.js';

function creatureValue(c) { return c.atk * 2 + c.hp; }

// One sensible step for `who`: cast a good spell, else play the best affordable
// creature, else make the best attack, else end the turn. Returns the action taken.
export function aiStep(state, who) {
  const side = state[who];
  const foe = foeOf(who);
  const enemy = state[foe];

  // 1) Spells, in the order a careful duelist would consider them.
  for (let i = 0; i < side.hand.length; i++) {
    const def = CARDS[side.hand[i].cardId];
    if (def.kind !== 'spell' || side.mana < def.cost) continue;
    if (def.effect === 'nova2') {
      const targets = enemy.board.filter(Boolean);
      if (targets.length >= 2) return doAction(state, who, { type: 'castSpell', handIndex: i, target: null });
    }
    if (def.effect === 'damage3') {
      const lane = bestEnemyLane(enemy, (c) => c.hp <= 3 ? creatureValue(c) : creatureValue(c) - 4);
      if (lane >= 0 && (enemy.board[lane].hp <= 3 || enemy.board[lane].atk >= 4))
        return doAction(state, who, { type: 'castSpell', handIndex: i, target: { lane } });
    }
    if (def.effect === 'freeze') {
      const lane = bestEnemyLane(enemy, (c) => c.atk);
      if (lane >= 0 && enemy.board[lane].atk >= 4)
        return doAction(state, who, { type: 'castSpell', handIndex: i, target: { lane } });
    }
    if (def.effect === 'buff22') {
      const lane = bestFriendlyLane(side, (c) => c.atk);
      if (lane >= 0) return doAction(state, who, { type: 'castSpell', handIndex: i, target: { lane } });
    }
    if (def.effect === 'heal4' && side.life <= 18)
      return doAction(state, who, { type: 'castSpell', handIndex: i, target: null });
    if (def.effect === 'draw2')
      return doAction(state, who, { type: 'castSpell', handIndex: i, target: null });
  }

  // 2) Play the most expensive affordable creature into the first empty lane.
  let bestIdx = -1, bestCost = -1;
  side.hand.forEach((inst, i) => {
    const def = CARDS[inst.cardId];
    if (def.kind === 'creature' && side.mana >= def.cost && def.cost > bestCost) { bestCost = def.cost; bestIdx = i; }
  });
  if (bestIdx >= 0) {
    const lane = side.board.findIndex((c) => !c);
    if (lane >= 0) return doAction(state, who, { type: 'playCreature', handIndex: bestIdx, lane });
  }

  // 3) Attacks: lethal first, then favorable trades, then the hero.
  const ready = side.board.map((c, lane) => ({ c, lane })).filter((x) => x.c && !x.c.exhausted);
  if (ready.length) {
    const guardUp = hasGuard(state, foe);
    const totalAtk = ready.reduce((s, x) => s + x.c.atk, 0);
    if (!guardUp && totalAtk >= enemy.life) {
      const x = ready[0];
      return doAction(state, who, { type: 'attack', lane: x.lane, target: { kind: 'hero' } });
    }
    // Favorable trade: kill a defender and survive, or trade up in value.
    for (const { c: atk, lane } of ready) {
      let bestLane = -1, bestScore = 0;
      enemy.board.forEach((d, dLane) => {
        if (!d) return;
        const kills = atk.atk >= d.hp;
        const survives = atk.hp > d.atk;
        let score = 0;
        if (kills && survives) score = 10 + creatureValue(d);
        else if (kills && creatureValue(d) > creatureValue(atk)) score = 5 + creatureValue(d) - creatureValue(atk);
        else if (CARDS[d.cardId].ability === 'Guard' && kills) score = 6;
        if (score > bestScore) { bestScore = score; bestLane = dLane; }
      });
      if (bestLane >= 0) return doAction(state, who, { type: 'attack', lane, target: { kind: 'creature', lane: bestLane } });
    }
    // No good trade: hit the hero, or chip the Guard that blocks the way.
    const x = ready[0];
    if (!guardUp) return doAction(state, who, { type: 'attack', lane: x.lane, target: { kind: 'hero' } });
    const guardLane = enemy.board.findIndex((c) => c && CARDS[c.cardId].ability === 'Guard');
    return doAction(state, who, { type: 'attack', lane: x.lane, target: { kind: 'creature', lane: guardLane } });
  }

  // 4) Nothing useful left: end the turn.
  return doAction(state, who, { type: 'endTurn' });
}

function bestEnemyLane(enemy, scoreFn) {
  let best = -1, bestScore = -Infinity;
  enemy.board.forEach((c, lane) => { if (c && scoreFn(c) > bestScore) { bestScore = scoreFn(c); best = lane; } });
  return best;
}
function bestFriendlyLane(side, scoreFn) {
  let best = -1, bestScore = -Infinity;
  side.board.forEach((c, lane) => { if (c && scoreFn(c) > bestScore) { bestScore = scoreFn(c); best = lane; } });
  return best;
}

function doAction(state, who, action) {
  const result = applyAction(state, who, action);
  if (!result.ok) {
    // The AI must never stall the game: fall back to ending the turn.
    const end = applyAction(state, who, { type: 'endTurn' });
    return { action: { type: 'endTurn' }, result: end, fallbackFrom: action };
  }
  return { action, result };
}

// Play `who`'s whole turn with aiStep. Returns the list of actions taken.
export function aiTakeTurn(state, who) {
  const taken = [];
  let guard = 0;
  while (state.phase === 'play' && state.active === who && guard++ < 60) {
    const { action } = aiStep(state, who);
    taken.push(action);
    if (action.type === 'endTurn') break;
  }
  return taken;
}

// A deliberately poor pilot for the loss staging: plays creatures but never attacks
// the hero and only trades into Guards, so a competent Keeper eventually wins.
export function badStep(state, who) {
  const side = state[who];
  const foe = foeOf(who);
  let bestIdx = -1, bestCost = -1;
  side.hand.forEach((inst, i) => {
    const def = CARDS[inst.cardId];
    if (def.kind === 'creature' && side.mana >= def.cost && def.cost > bestCost) { bestCost = def.cost; bestIdx = i; }
  });
  if (bestIdx >= 0) {
    const lane = side.board.findIndex((c) => !c);
    if (lane >= 0) return doAction(state, who, { type: 'playCreature', handIndex: bestIdx, lane });
  }
  const readyLane = side.board.findIndex((c) => c && !c.exhausted);
  const guardLane = state[foe].board.findIndex((c) => c && CARDS[c.cardId].ability === 'Guard');
  if (readyLane >= 0 && guardLane >= 0)
    return doAction(state, who, { type: 'attack', lane: readyLane, target: { kind: 'creature', lane: guardLane } });
  return doAction(state, who, { type: 'endTurn' });
}

export function badTakeTurn(state, who) {
  const taken = [];
  let guard = 0;
  while (state.phase === 'play' && state.active === who && guard++ < 60) {
    const { action } = badStep(state, who);
    taken.push(action);
    if (action.type === 'endTurn') break;
  }
  return taken;
}

// Run a full match: playerPilot ('ai' | 'bad') vs the Keeper. Returns the final state.
export function simulateMatch(seed, playerPilot = 'ai') {
  const state = createGame(seed);
  let guard = 0;
  while (state.phase === 'play' && guard++ < 400) {
    if (state.active === 'player') {
      if (playerPilot === 'bad') badTakeTurn(state, 'player'); else aiTakeTurn(state, 'player');
    } else {
      aiTakeTurn(state, 'ai');
    }
  }
  return state;
}
