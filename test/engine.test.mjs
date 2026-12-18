// Ember Lantern Duel — engine tests (node:test). Run: node --test test/
// These drive the exact modules the browser loads: cards.js, engine.js, ai.js, shots.js.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CARDS, DECK_LIST } from '../game/src/cards.js';
import { applyAction, createGame, drawCard, hasGuard, legalMoves } from '../game/src/engine.js';
import { aiTakeTurn, simulateMatch } from '../game/src/ai.js';
import { stageShot } from '../game/src/shots.js';

// Put a known card into a hand and a known creature onto a board, for targeted tests.
function giveCard(state, who, cardId) {
  state[who].hand.push({ uid: 9000 + state[who].hand.length, cardId });
  return state[who].hand.length - 1;
}
function placeCreature(state, who, lane, cardId, overrides = {}) {
  const def = CARDS[cardId];
  state[who].board[lane] = {
    uid: 8000 + lane, cardId, atk: def.atk, hp: def.hp, maxHp: def.hp,
    exhausted: false, frozen: false, justPlayed: false, ...overrides,
  };
  return state[who].board[lane];
}

test('deck composition: 24 cards, 16 creatures and 8 spells, all defined', () => {
  assert.equal(DECK_LIST.length, 24);
  const creatures = DECK_LIST.filter((id) => CARDS[id].kind === 'creature');
  const spells = DECK_LIST.filter((id) => CARDS[id].kind === 'spell');
  assert.equal(creatures.length, 16);
  assert.equal(spells.length, 8);
  for (const id of DECK_LIST) assert.ok(CARDS[id], `${id} is defined`);
  const abilities = new Set(Object.values(CARDS).filter((c) => c.ability).map((c) => c.ability));
  assert.deepEqual([...abilities].sort(), ['Guard', 'Mend', 'Spark', 'Surge', 'Swift']);
  const effects = new Set(Object.values(CARDS).filter((c) => c.effect).map((c) => c.effect));
  assert.deepEqual([...effects].sort(), ['buff22', 'damage3', 'draw2', 'freeze', 'heal4', 'nova2']);
  const arts = new Set(Object.values(CARDS).filter((c) => c.kind === 'creature').map((c) => c.art));
  assert.ok(arts.size >= 8, `at least 8 distinct creature arts (got ${arts.size})`);
});

test('opening: 4-card hands, player starts turn 1 with 1 mana and draws to 5', () => {
  const s = createGame(7);
  assert.equal(s.player.hand.length, 5);
  assert.equal(s.ai.hand.length, 4);
  assert.equal(s.player.life, 30);
  assert.equal(s.ai.life, 30);
  assert.equal(s.player.mana, 1);
  assert.equal(s.player.maxMana, 1);
  assert.equal(s.active, 'player');
  assert.equal(s.phase, 'play');
});

test('deterministic: same seed deals the same game', () => {
  const a = createGame(42), b = createGame(42);
  assert.deepEqual(a.player.hand.map((c) => c.cardId), b.player.hand.map((c) => c.cardId));
  assert.deepEqual(a.ai.deck, b.ai.deck);
});

test('mana grows by 1 per turn, caps at 8, and refills', () => {
  const s = createGame(7);
  s.player.mana = 0;
  applyAction(s, 'player', { type: 'endTurn' });
  applyAction(s, 'ai', { type: 'endTurn' });
  assert.equal(s.player.maxMana, 2);
  assert.equal(s.player.mana, 2);
  for (let i = 0; i < 10; i++) { applyAction(s, 'player', { type: 'endTurn' }); applyAction(s, 'ai', { type: 'endTurn' }); }
  assert.equal(s.player.maxMana, 8);
  assert.equal(s.player.mana, 8);
});

test('illegal: playing a creature without enough mana is rejected and spends nothing', () => {
  const s = createGame(7);
  s.player.mana = 1;
  const idx = giveCard(s, 'player', 'tideLeviathan'); // costs 6
  const before = s.player.hand.length;
  const r = applyAction(s, 'player', { type: 'playCreature', handIndex: idx, lane: 0 });
  assert.equal(r.ok, false);
  assert.equal(s.player.hand.length, before);
  assert.equal(s.player.mana, 1);
  assert.equal(s.player.board[0], null);
});

test('illegal: playing into an occupied lane is rejected', () => {
  const s = createGame(7);
  s.player.mana = 8;
  placeCreature(s, 'player', 1, 'emberFox');
  const idx = giveCard(s, 'player', 'emberPup');
  const r = applyAction(s, 'player', { type: 'playCreature', handIndex: idx, lane: 1 });
  assert.equal(r.ok, false);
});

test('illegal: acting out of turn and after the duel ends are rejected', () => {
  const s = createGame(7);
  assert.equal(applyAction(s, 'ai', { type: 'endTurn' }).ok, false);
  s.ai.life = 1;
  placeCreature(s, 'player', 0, 'emberFox');
  assert.equal(applyAction(s, 'player', { type: 'attack', lane: 0, target: { kind: 'hero' } }).ok, true);
  assert.equal(s.phase, 'win');
  assert.equal(applyAction(s, 'player', { type: 'endTurn' }).ok, false);
});

test('Swift attacks the turn it is played; other creatures wait a turn', () => {
  const s = createGame(7);
  s.player.mana = 8;
  const pup = giveCard(s, 'player', 'emberPup'); // Swift
  assert.equal(applyAction(s, 'player', { type: 'playCreature', handIndex: pup, lane: 0 }).ok, true);
  assert.equal(s.player.board[0].exhausted, false);
  assert.equal(applyAction(s, 'player', { type: 'attack', lane: 0, target: { kind: 'hero' } }).ok, true);
  assert.equal(s.ai.life, 28);

  const s2 = createGame(7);
  s2.player.mana = 8;
  const fox = giveCard(s2, 'player', 'emberFox'); // no Swift
  applyAction(s2, 'player', { type: 'playCreature', handIndex: fox, lane: 0 });
  assert.equal(s2.player.board[0].exhausted, true);
  const r = applyAction(s2, 'player', { type: 'attack', lane: 0, target: { kind: 'hero' } });
  assert.equal(r.ok, false);
  applyAction(s2, 'player', { type: 'endTurn' });
  applyAction(s2, 'ai', { type: 'endTurn' });
  assert.equal(s2.player.board[0].exhausted, false);
  assert.equal(applyAction(s2, 'player', { type: 'attack', lane: 0, target: { kind: 'hero' } }).ok, true);
});

test('Guard: hero attacks are blocked until the Guard is attacked', () => {
  const s = createGame(7);
  placeCreature(s, 'player', 0, 'emberRam'); // 5/3
  placeCreature(s, 'ai', 2, 'stonePebble'); // Guard 1/4
  assert.equal(hasGuard(s, 'ai'), true);
  const blocked = applyAction(s, 'player', { type: 'attack', lane: 0, target: { kind: 'hero' } });
  assert.equal(blocked.ok, false);
  assert.equal(s.ai.life, 30);
  const hit = applyAction(s, 'player', { type: 'attack', lane: 0, target: { kind: 'creature', lane: 2 } });
  assert.equal(hit.ok, true);
  assert.equal(s.ai.board[2], null); // 5 damage kills the 4-health Guard
  assert.equal(s.player.board[0].hp, 2); // took 1 back
  assert.equal(hasGuard(s, 'ai'), false);
});

test('combat is mutual and lethal damage destroys both ways', () => {
  const s = createGame(7);
  placeCreature(s, 'player', 0, 'emberFox'); // 3/2
  placeCreature(s, 'ai', 0, 'leafStag'); // 3/3
  applyAction(s, 'player', { type: 'attack', lane: 0, target: { kind: 'creature', lane: 0 } });
  assert.equal(s.ai.board[0], null); // 3 damage kills the stag
  assert.equal(s.player.board[0], null); // 3 back kills the fox
  assert.ok(s.player.discard.includes('emberFox'));
  assert.ok(s.ai.discard.includes('leafStag'));
});

test('a creature attacks only once per turn', () => {
  const s = createGame(7);
  placeCreature(s, 'player', 0, 'emberFox');
  assert.equal(applyAction(s, 'player', { type: 'attack', lane: 0, target: { kind: 'hero' } }).ok, true);
  assert.equal(applyAction(s, 'player', { type: 'attack', lane: 0, target: { kind: 'hero' } }).ok, false);
  assert.equal(s.ai.life, 27);
});

test('Spark: hits the weakest enemy creature, else the hero', () => {
  const s = createGame(7);
  s.player.mana = 8;
  placeCreature(s, 'ai', 0, 'leafStag', { hp: 3 });
  placeCreature(s, 'ai', 1, 'emberFox', { hp: 1 });
  const imp = giveCard(s, 'player', 'cinderImp');
  applyAction(s, 'player', { type: 'playCreature', handIndex: imp, lane: 0 });
  assert.equal(s.ai.board[1], null); // weakest (1 hp) took the Spark and died
  assert.equal(s.ai.board[0].hp, 3);
  assert.equal(s.ai.life, 30);

  const s2 = createGame(7);
  s2.player.mana = 8;
  const imp2 = giveCard(s2, 'player', 'cinderImp');
  applyAction(s2, 'player', { type: 'playCreature', handIndex: imp2, lane: 0 });
  assert.equal(s2.ai.life, 29); // no enemy creature: hero takes it
});

test('Mend restores 2 life and never exceeds 30', () => {
  const s = createGame(7);
  s.player.mana = 8;
  s.player.life = 29;
  const minnow = giveCard(s, 'player', 'tideMinnow');
  applyAction(s, 'player', { type: 'playCreature', handIndex: minnow, lane: 0 });
  assert.equal(s.player.life, 30);
  s.player.life = 20;
  const owl = giveCard(s, 'player', 'stoneOwl');
  applyAction(s, 'player', { type: 'playCreature', handIndex: owl, lane: 1 });
  assert.equal(s.player.life, 22);
});

test('Surge gives the strongest other creature +1 attack, permanently', () => {
  const s = createGame(7);
  s.player.mana = 8;
  placeCreature(s, 'player', 0, 'emberFox'); // 3 atk
  placeCreature(s, 'player', 1, 'tideMinnow'); // 1 atk
  const sprout = giveCard(s, 'player', 'leafSprout');
  applyAction(s, 'player', { type: 'playCreature', handIndex: sprout, lane: 2 });
  assert.equal(s.player.board[0].atk, 4);
  assert.equal(s.player.board[1].atk, 1);
  applyAction(s, 'player', { type: 'endTurn' });
  applyAction(s, 'ai', { type: 'endTurn' });
  assert.equal(s.player.board[0].atk, 4); // still buffed next turn
});

test('spell: Ember Bolt deals exactly 3 to an enemy creature', () => {
  const s = createGame(7);
  s.player.mana = 8;
  placeCreature(s, 'ai', 1, 'leafStag'); // 3/3
  const bolt = giveCard(s, 'player', 'emberBolt');
  assert.equal(applyAction(s, 'player', { type: 'castSpell', handIndex: bolt, target: { lane: 1 } }).ok, true);
  assert.equal(s.ai.board[1], null);
  assert.equal(s.player.mana, 6);
});

test('spell: Lantern Glow restores 4 life (capped at 30)', () => {
  const s = createGame(7);
  s.player.mana = 8;
  s.player.life = 28;
  const glow = giveCard(s, 'player', 'lanternGlow');
  applyAction(s, 'player', { type: 'castSpell', handIndex: glow, target: null });
  assert.equal(s.player.life, 30);
});

test('spell: Second Wind draws 2 cards', () => {
  const s = createGame(7);
  s.player.mana = 8;
  s.player.hand = s.player.hand.slice(0, 2);
  const wind = giveCard(s, 'player', 'secondWind');
  const deckBefore = s.player.deck.length;
  applyAction(s, 'player', { type: 'castSpell', handIndex: wind, target: null });
  assert.equal(s.player.hand.length, 4); // 3 - 1 cast + 2 drawn
  assert.equal(s.player.deck.length, deckBefore - 2);
});

test('spell: Kindle gives +2/+2 to a friendly creature', () => {
  const s = createGame(7);
  s.player.mana = 8;
  placeCreature(s, 'player', 2, 'emberPup'); // 2/1
  const kindle = giveCard(s, 'player', 'kindle');
  applyAction(s, 'player', { type: 'castSpell', handIndex: kindle, target: { lane: 2 } });
  assert.equal(s.player.board[2].atk, 4);
  assert.equal(s.player.board[2].hp, 3);
  assert.equal(s.player.board[2].maxHp, 3);
});

test('spell: Frostbite freezes — the creature skips its next attack, then thaws', () => {
  const s = createGame(7);
  s.player.mana = 8;
  placeCreature(s, 'ai', 0, 'emberRam');
  const frost = giveCard(s, 'player', 'frostbite');
  applyAction(s, 'player', { type: 'castSpell', handIndex: frost, target: { lane: 0 } });
  assert.equal(s.ai.board[0].frozen, true);
  applyAction(s, 'player', { type: 'endTurn' });
  // Keeper's turn: the frozen ram stays exhausted and cannot attack.
  assert.equal(s.ai.board[0].exhausted, true);
  assert.equal(s.ai.board[0].frozen, false);
  assert.equal(applyAction(s, 'ai', { type: 'attack', lane: 0, target: { kind: 'hero' } }).ok, false);
  applyAction(s, 'ai', { type: 'endTurn' });
  applyAction(s, 'player', { type: 'endTurn' });
  assert.equal(s.ai.board[0].exhausted, false); // thawed by the following turn
});

test('spell: Ember Nova deals 2 to all enemy creatures only', () => {
  const s = createGame(7);
  s.player.mana = 8;
  placeCreature(s, 'ai', 0, 'emberPup'); // 1 hp -> dies
  placeCreature(s, 'ai', 2, 'stoneGolem'); // 6 hp -> 4
  placeCreature(s, 'player', 1, 'emberFox'); // friendly, untouched
  const nova = giveCard(s, 'player', 'emberNova');
  applyAction(s, 'player', { type: 'castSpell', handIndex: nova, target: null });
  assert.equal(s.ai.board[0], null);
  assert.equal(s.ai.board[2].hp, 4);
  assert.equal(s.player.board[1].hp, 2);
  assert.equal(s.ai.life, 30);
});

test('spell with an invalid target is rejected without spending mana or the card', () => {
  const s = createGame(7);
  s.player.mana = 8;
  const bolt = giveCard(s, 'player', 'emberBolt');
  const r = applyAction(s, 'player', { type: 'castSpell', handIndex: bolt, target: { lane: 1 } });
  assert.equal(r.ok, false); // no enemy creature in lane 1
  assert.equal(s.player.mana, 8);
  assert.equal(s.player.hand[bolt].cardId, 'emberBolt');
});

test('hand limit 7 burns extra draws; empty deck deals growing fatigue', () => {
  const s = createGame(7);
  while (s.player.hand.length < 7) giveCard(s, 'player', 'emberPup');
  const deckBefore = s.player.deck.length;
  drawCard(s, 'player');
  assert.equal(s.player.hand.length, 7);
  assert.equal(s.player.deck.length, deckBefore - 1);
  assert.equal(s.player.discard.length, 1);

  const s2 = createGame(7);
  s2.player.deck = [];
  drawCard(s2, 'player');
  assert.equal(s2.player.life, 29);
  drawCard(s2, 'player');
  assert.equal(s2.player.life, 27); // fatigue grows: 1 then 2
});

test('legalMoves only offers moves applyAction accepts', () => {
  const s = createGame(11);
  for (let round = 0; round < 6 && s.phase === 'play'; round++) {
    for (const who of ['player', 'ai']) {
      if (s.phase !== 'play') break;
      const moves = legalMoves(s, who);
      assert.ok(moves.length >= 1);
      for (const m of moves) {
        const clone = structuredClone({ ...s, rng: undefined });
        clone.rng = s.rng;
        // Validate against a deep copy so probing does not disturb the real game.
        const probe = JSON.parse(JSON.stringify({ ...s, rng: null }));
        probe.rng = s.rng;
        probe.log = s.log.slice();
        const r = applyAction(probe, who, m);
        assert.equal(r.ok, true, `${who} move ${JSON.stringify(m)} should be legal (${r.reason || ''})`);
      }
      aiTakeTurn(s, who);
    }
  }
});

test('the AI completes its turns legally and the game advances', () => {
  const s = createGame(3);
  applyAction(s, 'player', { type: 'endTurn' });
  const taken = aiTakeTurn(s, 'ai');
  assert.ok(taken.length >= 1);
  assert.equal(taken[taken.length - 1].type, 'endTurn');
  assert.equal(s.active, 'player');
  assert.equal(s.round, 2);
});

test('full autopilot matches terminate with a winner and tracked damage', () => {
  for (const seed of [1, 5, 9, 13, 21]) {
    const s = simulateMatch(seed, 'ai');
    assert.ok(s.phase === 'win' || s.phase === 'loss', `seed ${seed} ended (${s.phase})`);
    assert.ok(s.round <= 60, `seed ${seed} ended by round ${s.round}`);
    assert.ok(s.damageDealt.player + s.damageDealt.ai >= 30);
    assert.equal(s.session.wins + s.session.losses, 1);
  }
});

test('shot staging: title state carries a real table backdrop', () => {
  const s = stageShot('title', 7);
  assert.equal(s.screen, 'title');
  assert.ok(s.player.board.filter(Boolean).length >= 2);
  assert.ok(s.ai.board.filter(Boolean).length >= 2);
});

test('shot staging: table is mid-game with both boards, damage and a full hand', () => {
  const s = stageShot('table', 7);
  assert.equal(s.phase, 'play');
  assert.equal(s.active, 'player');
  assert.ok(s.round >= 4, `round ${s.round}`);
  assert.ok(s.player.board.filter(Boolean).length >= 2);
  assert.ok(s.ai.board.filter(Boolean).length >= 2);
  assert.ok(s.player.life < 30 && s.ai.life < 30, `lives ${s.player.life}/${s.ai.life}`);
  assert.ok(s.player.hand.length >= 4);
  assert.ok(s.lastEvent.length > 0);
  assert.ok(s.floaters.length >= 1, 'damage numbers from the last real action are visible');
});

test('shot staging: win is a real won match, loss is a real lost match', () => {
  const w = stageShot('win', 7);
  assert.equal(w.phase, 'win');
  assert.ok(w.ai.life <= 0);
  assert.ok(w.player.life > 0);
  const l = stageShot('loss', 7);
  assert.equal(l.phase, 'loss');
  assert.ok(l.player.life <= 0);
  assert.ok(l.ai.life > 0);
});

test('static gate: game/ contains no network references', () => {
  const root = fileURLToPath(new URL('../game/', import.meta.url));
  const files = [];
  (function walk(dir) {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    }
  })(root);
  assert.ok(files.length >= 6);
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    assert.ok(!/https?:\/\//.test(text), `${f} must not reference http(s) URLs`);
    assert.ok(!/\/\/cdn/.test(text), `${f} must not reference a CDN`);
    assert.ok(!/@import/.test(text), `${f} must not @import`);
  }
  const indexBytes = statSync(join(root, 'index.html')).size;
  assert.ok(indexBytes <= 1024 * 1024, `index.html is ${indexBytes} bytes (max 1 MiB)`);
});
