// Ember Lantern Duel — pure game engine. No DOM, no timers: state in, actions applied,
// events out. The browser UI (main.js/render.js) and the Node tests both drive this file,
// so what the tests prove is exactly what the player plays.

import { CARDS, DECK_LIST, HERO_LIFE, MAX_MANA, HAND_LIMIT, LANES } from './cards.js';

// Deterministic RNG (mulberry32). Same seed => same shuffle, same game, every time.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let uidCounter = 1;
function nextUid() { return uidCounter++; }

function shuffledDeck(rng) {
  const deck = DECK_LIST.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function newSide(rng) {
  return {
    life: HERO_LIFE, maxLife: HERO_LIFE,
    mana: 0, maxMana: 0, turnsTaken: 0, fatigue: 0,
    deck: shuffledDeck(rng), hand: [], board: [null, null, null], discard: [],
  };
}

// createGame(seed) -> fresh state at the start of the player's first turn.
// Both sides draw an opening hand of 4; the player then starts turn 1 and draws.
export function createGame(seed = 7) {
  uidCounter = 1;
  const rng = makeRng(seed);
  const state = {
    seed, rng,
    round: 1, active: 'player', phase: 'play', winner: null,
    player: newSide(rng), ai: newSide(rng),
    damageDealt: { player: 0, ai: 0 },
    session: { wins: 0, losses: 0 },
    log: [], lastEvent: 'The lanterns are lit. Your move.',
    floaters: [], // {side, lane|null(hero), text, kind} — render hints for the last action
  };
  for (let i = 0; i < 4; i++) { drawCard(state, 'player'); drawCard(state, 'ai'); }
  startTurn(state, 'player');
  return state;
}

export function foeOf(who) { return who === 'player' ? 'ai' : 'player'; }
export function cardDef(id) { return CARDS[id]; }

function log(state, msg) {
  state.log.push(msg);
  if (state.log.length > 40) state.log.shift();
  state.lastEvent = msg;
}

// Draw one card. Empty deck => fatigue damage (grows by 1 each time), which guarantees
// every match terminates. A full hand (7) burns the drawn card to the discard pile.
export function drawCard(state, who) {
  const side = state[who];
  if (side.deck.length === 0) {
    side.fatigue += 1;
    damageHero(state, who, side.fatigue, 'fatigue');
    log(state, `${who === 'player' ? 'You' : 'The Keeper'} draw from an empty deck: ${side.fatigue} fatigue damage.`);
    return null;
  }
  const id = side.deck.pop();
  if (side.hand.length >= HAND_LIMIT) {
    side.discard.push(id);
    log(state, `${who === 'player' ? 'Your' : "The Keeper's"} hand is full — ${CARDS[id].name} is discarded.`);
    return null;
  }
  const inst = { uid: nextUid(), cardId: id };
  side.hand.push(inst);
  return inst;
}

export function damageHero(state, who, amount, source = 'combat') {
  if (amount <= 0) return;
  const side = state[who];
  side.life -= amount;
  state.damageDealt[foeOf(who)] += amount;
  state.floaters.push({ side: who, lane: null, text: `-${amount}`, kind: 'herohit' });
  checkWin(state);
}

export function healHero(state, who, amount) {
  const side = state[who];
  const healed = Math.min(amount, side.maxLife - side.life);
  side.life += healed;
  if (healed > 0) state.floaters.push({ side: who, lane: null, text: `+${healed}`, kind: 'heal' });
  return healed;
}

function damageCreature(state, who, lane, amount) {
  const c = state[who].board[lane];
  if (!c || amount <= 0) return;
  c.hp -= amount;
  state.floaters.push({ side: who, lane, text: `-${amount}`, kind: 'hit' });
  if (c.hp <= 0) killCreature(state, who, lane);
}

function killCreature(state, who, lane) {
  const c = state[who].board[lane];
  if (!c) return;
  state[who].board[lane] = null;
  state[who].discard.push(c.cardId);
  state.floaters.push({ side: who, lane, text: '✦', kind: 'death' });
  log(state, `${CARDS[c.cardId].name} is destroyed.`);
}

export function checkWin(state) {
  if (state.phase !== 'play') return;
  if (state.ai.life <= 0 && state.player.life <= 0) {
    state.phase = 'loss'; state.winner = 'ai'; // simultaneous fall: the Keeper keeps the lantern
  } else if (state.ai.life <= 0) {
    state.phase = 'win'; state.winner = 'player';
  } else if (state.player.life <= 0) {
    state.phase = 'loss'; state.winner = 'ai';
  }
  if (state.phase === 'win') { state.session.wins += 1; log(state, 'The Lantern Keeper bows. You win the duel!'); }
  if (state.phase === 'loss') { state.session.losses += 1; log(state, 'Your lantern gutters out. The Keeper wins.'); }
}

// startTurn: mana grows by 1 (max 8) and refills, creatures ready up (frozen ones skip),
// then draw 1. Called by createGame for turn 1 and by endTurn for every later turn.
export function startTurn(state, who) {
  const side = state[who];
  state.active = who;
  side.turnsTaken += 1;
  side.maxMana = Math.min(MAX_MANA, side.turnsTaken);
  side.mana = side.maxMana;
  for (const c of side.board) {
    if (!c) continue;
    if (c.frozen) { c.frozen = false; c.exhausted = true; }
    else c.exhausted = false;
  }
  drawCard(state, who);
}

function fail(reason) { return { ok: false, reason }; }

// --- Actions -----------------------------------------------------------------
// applyAction(state, who, action) validates first; an illegal action changes nothing
// and returns {ok:false, reason}. Legal actions return {ok:true}.

export function applyAction(state, who, action) {
  if (state.phase !== 'play') return fail('The duel is over.');
  if (state.active !== who) return fail('It is not your turn.');
  state.floaters = [];
  let result;
  switch (action.type) {
    case 'playCreature': result = playCreature(state, who, action.handIndex, action.lane); break;
    case 'castSpell': result = castSpell(state, who, action.handIndex, action.target); break;
    case 'attack': result = attack(state, who, action.lane, action.target); break;
    case 'endTurn': result = endTurn(state, who); break;
    default: return fail(`Unknown action ${action.type}.`);
  }
  // Remember the most recent visible effects so staged screenshots can show the
  // damage numbers from the last real action even after the turn passes.
  if (state.floaters.length) state.lastFloaters = state.floaters.slice();
  return result;
}

function playCreature(state, who, handIndex, lane) {
  const side = state[who];
  const inst = side.hand[handIndex];
  if (!inst) return fail('No card there.');
  const def = CARDS[inst.cardId];
  if (def.kind !== 'creature') return fail('That is a spell, not a creature.');
  if (lane < 0 || lane >= LANES) return fail('Pick one of the three lanes.');
  if (side.board[lane]) return fail('That lane is occupied.');
  if (side.mana < def.cost) return fail('Not enough mana.');
  side.mana -= def.cost;
  side.hand.splice(handIndex, 1);
  const creature = {
    uid: inst.uid, cardId: inst.cardId, atk: def.atk, hp: def.hp, maxHp: def.hp,
    exhausted: def.ability !== 'Swift', frozen: false, justPlayed: true,
  };
  side.board[lane] = creature;
  log(state, `${who === 'player' ? 'You play' : 'The Keeper plays'} ${def.name} (${def.atk}/${def.hp}).`);
  resolveOnPlay(state, who, lane, def);
  checkWin(state);
  return { ok: true };
}

function resolveOnPlay(state, who, lane, def) {
  const foe = foeOf(who);
  if (def.ability === 'Spark') {
    // Weakest enemy creature (lowest health, then lowest lane), else the enemy hero.
    let bestLane = -1, bestHp = Infinity;
    state[foe].board.forEach((c, i) => { if (c && c.hp < bestHp) { bestHp = c.hp; bestLane = i; } });
    if (bestLane >= 0) {
      log(state, `${def.name}'s Spark hits ${CARDS[state[foe].board[bestLane].cardId].name} for 1.`);
      damageCreature(state, foe, bestLane, 1);
    } else {
      log(state, `${def.name}'s Spark hits ${foe === 'player' ? 'you' : 'the Keeper'} for 1.`);
      damageHero(state, foe, 1, 'spark');
    }
  } else if (def.ability === 'Mend') {
    const healed = healHero(state, who, 2);
    log(state, `${def.name} mends ${who === 'player' ? 'you' : 'the Keeper'} for ${healed}.`);
  } else if (def.ability === 'Surge') {
    // Strongest other friendly creature (highest attack, then lowest lane) gains +1 attack.
    let bestLane = -1, bestAtk = -1;
    state[who].board.forEach((c, i) => { if (c && i !== lane && c.atk > bestAtk) { bestAtk = c.atk; bestLane = i; } });
    if (bestLane >= 0) {
      const target = state[who].board[bestLane];
      target.atk += 1;
      state.floaters.push({ side: who, lane: bestLane, text: '+1 ⚔', kind: 'buff' });
      log(state, `${def.name}'s Surge gives ${CARDS[target.cardId].name} +1 attack.`);
    } else {
      log(state, `${def.name}'s Surge finds no ally to bolster.`);
    }
  }
}

function castSpell(state, who, handIndex, target) {
  const side = state[who];
  const foe = foeOf(who);
  const inst = side.hand[handIndex];
  if (!inst) return fail('No card there.');
  const def = CARDS[inst.cardId];
  if (def.kind !== 'spell') return fail('That is a creature, not a spell.');
  if (side.mana < def.cost) return fail('Not enough mana.');
  // Validate the target before paying, so a bad target never spends the card.
  const needsEnemy = def.effect === 'damage3' || def.effect === 'freeze';
  const needsFriendly = def.effect === 'buff22';
  if (needsEnemy && (!target || !state[foe].board[target.lane])) return fail('Choose an enemy creature.');
  if (needsFriendly && (!target || !state[who].board[target.lane])) return fail('Choose a friendly creature.');
  side.mana -= def.cost;
  side.hand.splice(handIndex, 1);
  side.discard.push(inst.cardId);
  const whoName = who === 'player' ? 'You cast' : 'The Keeper casts';
  switch (def.effect) {
    case 'damage3': {
      const name = CARDS[state[foe].board[target.lane].cardId].name;
      log(state, `${whoName} ${def.name}: 3 damage to ${name}.`);
      damageCreature(state, foe, target.lane, 3);
      break;
    }
    case 'heal4': {
      const healed = healHero(state, who, 4);
      log(state, `${whoName} ${def.name}: restore ${healed} life.`);
      break;
    }
    case 'draw2': {
      log(state, `${whoName} ${def.name}: draw 2 cards.`);
      drawCard(state, who); drawCard(state, who);
      break;
    }
    case 'buff22': {
      const c = state[who].board[target.lane];
      c.atk += 2; c.hp += 2; c.maxHp += 2;
      state.floaters.push({ side: who, lane: target.lane, text: '+2/+2', kind: 'buff' });
      log(state, `${whoName} ${def.name}: ${CARDS[c.cardId].name} gains +2/+2.`);
      break;
    }
    case 'freeze': {
      const c = state[foe].board[target.lane];
      c.frozen = true;
      state.floaters.push({ side: foe, lane: target.lane, text: '❄', kind: 'frost' });
      log(state, `${whoName} ${def.name}: ${CARDS[c.cardId].name} is frozen and skips its next attack.`);
      break;
    }
    case 'nova2': {
      log(state, `${whoName} ${def.name}: 2 damage to all enemy creatures.`);
      for (let lane = 0; lane < LANES; lane++) damageCreature(state, foe, lane, 2);
      break;
    }
    default: return fail(`Unknown spell effect ${def.effect}.`);
  }
  checkWin(state);
  return { ok: true };
}

export function hasGuard(state, who) {
  return state[who].board.some((c) => c && CARDS[c.cardId].ability === 'Guard');
}

// attack: target is {kind:'hero'} or {kind:'creature', lane}. Combat is mutual:
// the defender deals its attack back. Guards must be attacked before the hero.
function attack(state, who, lane, target) {
  const foe = foeOf(who);
  const attacker = state[who].board[lane];
  if (!attacker) return fail('No creature in that lane.');
  if (attacker.exhausted) return fail('That creature cannot attack yet (it readies next turn; Swift creatures may attack at once).');
  if (!target) return fail('Choose a target.');
  if (target.kind === 'hero') {
    if (hasGuard(state, foe)) return fail('A Guard blocks the way — attack the Guard first.');
    attacker.exhausted = true;
    log(state, `${CARDS[attacker.cardId].name} strikes ${foe === 'player' ? 'you' : 'the Keeper'} for ${attacker.atk}.`);
    damageHero(state, foe, attacker.atk, 'combat');
  } else if (target.kind === 'creature') {
    const defender = state[foe].board[target.lane];
    if (!defender) return fail('No creature there to attack.');
    attacker.exhausted = true;
    const aName = CARDS[attacker.cardId].name, dName = CARDS[defender.cardId].name;
    log(state, `${aName} attacks ${dName}: ${attacker.atk} damage dealt, ${defender.atk} taken back.`);
    const back = defender.atk;
    damageCreature(state, foe, target.lane, attacker.atk);
    damageCreature(state, who, lane, back);
  } else return fail('Choose a target.');
  checkWin(state);
  return { ok: true };
}

function endTurn(state, who) {
  for (const c of state[who].board) if (c) c.justPlayed = false;
  const next = foeOf(who);
  if (next === 'player') state.round += 1;
  log(state, `${who === 'player' ? 'You end' : 'The Keeper ends'} the turn.`);
  startTurn(state, next);
  checkWin(state);
  return { ok: true };
}

// legalMoves(state, who): every action applyAction would accept right now.
// Used by the AI, the autopilots, and the tests as the single source of legality.
export function legalMoves(state, who) {
  const moves = [];
  if (state.phase !== 'play' || state.active !== who) return moves;
  const side = state[who];
  const foe = foeOf(who);
  side.hand.forEach((inst, handIndex) => {
    const def = CARDS[inst.cardId];
    if (side.mana < def.cost) return;
    if (def.kind === 'creature') {
      side.board.forEach((c, lane) => { if (!c) moves.push({ type: 'playCreature', handIndex, lane }); });
    } else if (def.effect === 'damage3' || def.effect === 'freeze') {
      state[foe].board.forEach((c, lane) => { if (c) moves.push({ type: 'castSpell', handIndex, target: { lane } }); });
    } else if (def.effect === 'buff22') {
      side.board.forEach((c, lane) => { if (c) moves.push({ type: 'castSpell', handIndex, target: { lane } }); });
    } else {
      moves.push({ type: 'castSpell', handIndex, target: null });
    }
  });
  side.board.forEach((c, lane) => {
    if (!c || c.exhausted) return;
    state[foe].board.forEach((d, dLane) => { if (d) moves.push({ type: 'attack', lane, target: { kind: 'creature', lane: dLane } }); });
    if (!hasGuard(state, foe)) moves.push({ type: 'attack', lane, target: { kind: 'hero' } });
  });
  moves.push({ type: 'endTurn' });
  return moves;
}
