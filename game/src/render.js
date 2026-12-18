// Ember Lantern Duel — rendering. Pure string builders: renderBoard() draws the table
// (heroes, lanes, hand) and renderOverlay() draws title/help/pause/win/loss panels.
// All art is inline SVG drawn here — no image files, no fonts, no network.

import { CARDS, ELEMENTS } from './cards.js';

// --- Inline SVG portraits ----------------------------------------------------
// One charming little creature per art key, drawn with circles/paths in the
// element's palette over a soft radial backdrop.

function svgArt(key, element) {
  const e = ELEMENTS[element];
  const bg = `<rect width="120" height="84" fill="${e.deep}"/><circle cx="60" cy="40" r="30" fill="${e.color}" opacity="0.35"/><circle cx="60" cy="40" r="21" fill="${e.color}" opacity="0.3"/>`;
  const eye = (x, y) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#1d1408"/>`;
  const art = {
    pup: `<ellipse cx="60" cy="56" rx="20" ry="13" fill="#f4a259"/><circle cx="44" cy="44" r="11" fill="#f4a259"/><path d="M36 36 L32 24 L44 30 Z" fill="#e8642c"/><path d="M52 36 L56 24 L44 30 Z" fill="#e8642c"/>${eye(41, 43)}${eye(48, 43)}<circle cx="44" cy="49" r="2.4" fill="#1d1408"/><path d="M78 50 Q92 40 88 28 Q96 42 84 54 Z" fill="#ffb347"/>`,
    imp: `<circle cx="60" cy="48" r="17" fill="#ff7b4a"/><path d="M46 36 L40 22 L54 30 Z" fill="#ffd166"/><path d="M74 36 L80 22 L66 30 Z" fill="#ffd166"/>${eye(54, 46)}${eye(66, 46)}<path d="M52 58 Q60 64 68 58" stroke="#1d1408" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M60 24 Q54 14 60 6 Q66 14 60 24Z" fill="#ffb347"/>`,
    fish: `<path d="M28 48 Q52 28 78 48 Q52 68 28 48Z" fill="#7cc7ee"/><path d="M78 48 L94 34 L94 62Z" fill="#2e8fd6"/>${eye(42, 46)}<path d="M52 40 Q58 48 52 56" stroke="#14507e" stroke-width="2.4" fill="none"/><circle cx="34" cy="30" r="3" fill="#bfe6fb"/><circle cx="42" cy="22" r="2" fill="#bfe6fb"/>`,
    sprout: `<path d="M60 74 L60 46" stroke="#2f7d32" stroke-width="4" stroke-linecap="round"/><path d="M60 46 Q38 44 34 24 Q54 26 60 46Z" fill="#66bb6a"/><path d="M60 46 Q82 44 86 24 Q66 26 60 46Z" fill="#43a047"/><circle cx="60" cy="60" r="9" fill="#a5d6a7"/>${eye(57, 59)}${eye(63, 59)}`,
    pebble: `<path d="M34 66 Q30 40 52 32 Q78 26 86 46 Q92 66 74 70 L46 70 Q36 70 34 66Z" fill="#b8a88e"/><path d="M44 44 L58 38 L66 48" stroke="#7d6f57" stroke-width="2.4" fill="none"/>${eye(52, 54)}${eye(68, 54)}<path d="M54 62 Q60 65 66 62" stroke="#4a3f30" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
    fox: `<path d="M38 30 L34 14 L52 24Z" fill="#e8642c"/><path d="M82 30 L86 14 L68 24Z" fill="#e8642c"/><circle cx="60" cy="46" r="19" fill="#f4843c"/><path d="M46 56 Q60 72 74 56 Q66 52 60 52 Q54 52 46 56Z" fill="#ffe3c2"/>${eye(53, 44)}${eye(67, 44)}<circle cx="60" cy="56" r="2.6" fill="#1d1408"/>`,
    turtle: `<path d="M28 62 Q30 34 60 32 Q90 34 92 62Z" fill="#3f9e8f"/><path d="M44 44 Q60 36 76 44 Q76 58 60 60 Q44 58 44 44Z" fill="#2e8fd6" opacity="0.55"/><circle cx="94" cy="56" r="8" fill="#7cc7ee"/>${eye(96, 54)}<ellipse cx="42" cy="66" rx="8" ry="4" fill="#7cc7ee"/><ellipse cx="78" cy="66" rx="8" ry="4" fill="#7cc7ee"/>`,
    stag: `<path d="M44 30 Q34 14 26 16 M44 30 Q40 16 34 10 M76 30 Q86 14 94 16 M76 30 Q80 16 86 10" stroke="#8a6d3b" stroke-width="3.4" fill="none" stroke-linecap="round"/><ellipse cx="60" cy="52" rx="17" ry="19" fill="#c9a06c"/><path d="M52 64 Q60 72 68 64" fill="#e8d3ae"/>${eye(53, 48)}${eye(67, 48)}<circle cx="60" cy="62" r="2.6" fill="#4a3520"/><path d="M60 26 Q54 18 60 10 Q66 18 60 26Z" fill="#66bb6a"/>`,
    whelp: `<circle cx="60" cy="50" r="16" fill="#ff8a5c"/><path d="M44 44 Q26 34 22 18 Q40 22 48 36Z" fill="#e8642c"/><path d="M76 44 Q94 34 98 18 Q80 22 72 36Z" fill="#e8642c"/>${eye(54, 48)}${eye(66, 48)}<path d="M54 58 Q60 62 66 58" stroke="#1d1408" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="60" cy="30" r="4" fill="#ffd166"/>`,
    owl: `<path d="M46 30 L42 20 L54 26Z" fill="#c9b48c" stroke="#8a6d3b" stroke-width="1.5"/><path d="M74 30 L78 20 L66 26Z" fill="#c9b48c" stroke="#8a6d3b" stroke-width="1.5"/><ellipse cx="60" cy="50" rx="19" ry="21" fill="#e6d7b8" stroke="#8a6d3b" stroke-width="2"/><ellipse cx="60" cy="59" rx="11" ry="10" fill="#f7ecd2"/><path d="M44 52 Q42 62 48 68 M76 52 Q78 62 72 68" stroke="#b8a88e" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="52" cy="44" r="7.5" fill="#fff8e6" stroke="#e8a33d" stroke-width="1.6"/><circle cx="68" cy="44" r="7.5" fill="#fff8e6" stroke="#e8a33d" stroke-width="1.6"/>${eye(52, 44)}${eye(68, 44)}<path d="M50 36 Q60 41 70 36" stroke="#8a6d3b" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M57 52 L63 52 L60 57Z" fill="#ffb347"/>`,
    serpent: `<path d="M24 62 Q40 30 62 44 Q84 58 96 34" stroke="#2e8fd6" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="97" cy="32" r="9" fill="#7cc7ee"/>${eye(99, 30)}<path d="M104 36 L112 38 L104 41Z" fill="#e8642c"/><path d="M40 40 Q34 28 26 30 Q32 42 40 40Z" fill="#bfe6fb"/>`,
    ram: `<path d="M40 36 Q24 36 26 22 Q38 20 44 30Z" fill="#e8dcc4"/><path d="M80 36 Q96 36 94 22 Q82 20 76 30Z" fill="#e8dcc4"/><ellipse cx="60" cy="50" rx="17" ry="19" fill="#d9c7a7"/><path d="M48 66 Q60 74 72 66 L68 76 L52 76Z" fill="#b8a88e"/>${eye(53, 48)}${eye(67, 48)}<circle cx="56" cy="58" r="1.8" fill="#4a3f30"/><circle cx="64" cy="58" r="1.8" fill="#4a3f30"/>`,
    guardian: `<path d="M60 74 L60 40" stroke="#4a3520" stroke-width="7" stroke-linecap="round"/><circle cx="60" cy="30" r="17" fill="#43a047"/><circle cx="44" cy="38" r="11" fill="#66bb6a"/><circle cx="76" cy="38" r="11" fill="#66bb6a"/>${eye(55, 32)}${eye(65, 32)}<path d="M42 58 Q30 52 26 42 M78 58 Q90 52 94 42" stroke="#4a3520" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    golem: `<rect x="40" y="26" width="40" height="34" rx="8" fill="#9a8a72"/><rect x="30" y="38" width="12" height="24" rx="6" fill="#7d6f57"/><rect x="78" y="38" width="12" height="24" rx="6" fill="#7d6f57"/><circle cx="53" cy="40" r="3" fill="#ffd166"/><circle cx="67" cy="40" r="3" fill="#ffd166"/><rect x="52" y="50" width="16" height="3" rx="1.5" fill="#4a3f30"/><path d="M46 62 L40 74 M74 62 L80 74" stroke="#7d6f57" stroke-width="6" stroke-linecap="round"/>`,
    dragon: `<path d="M42 40 Q20 30 16 10 Q38 16 48 32Z" fill="#c94f1e"/><path d="M78 40 Q100 30 104 10 Q82 16 72 32Z" fill="#c94f1e"/><circle cx="60" cy="48" r="18" fill="#f4843c"/><path d="M50 34 L46 22 L56 30Z" fill="#ffd166"/><path d="M70 34 L74 22 L64 30Z" fill="#ffd166"/>${eye(53, 46)}${eye(67, 46)}<path d="M52 58 Q60 64 68 58" stroke="#1d1408" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M56 60 L58 65 L60 60Z" fill="#fff"/>`,
    leviathan: `<path d="M16 58 Q34 24 58 40 Q82 56 98 28" stroke="#14507e" stroke-width="14" fill="none" stroke-linecap="round"/><circle cx="99" cy="26" r="11" fill="#2e8fd6"/>${eye(101, 24)}<path d="M44 34 Q38 18 26 20 Q32 36 44 34Z" fill="#7cc7ee"/><path d="M70 48 Q66 34 56 34 Q60 50 70 48Z" fill="#7cc7ee"/><circle cx="30" cy="66" r="3" fill="#bfe6fb"/><circle cx="86" cy="64" r="2.4" fill="#bfe6fb"/>`,
    bolt: `<path d="M64 8 L38 46 L56 46 L48 76 L84 34 L64 34Z" fill="#ffd166" stroke="#e8642c" stroke-width="3"/>`,
    glow: `<rect x="48" y="18" width="24" height="40" rx="6" fill="#8a6d3b"/><rect x="52" y="24" width="16" height="28" rx="4" fill="#ffe9a8"/><circle cx="60" cy="38" r="6" fill="#ffb347"/><path d="M52 18 Q60 8 68 18" stroke="#8a6d3b" stroke-width="3" fill="none"/>`,
    wind: `<path d="M22 34 Q50 22 66 34 Q78 44 66 52 M18 52 Q46 42 62 52 Q72 60 62 66" stroke="#bfe6fb" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M84 26 Q92 36 84 46 Q76 36 84 26Z" fill="#7cc7ee"/>`,
    kindle: `<path d="M60 74 Q38 58 46 36 Q50 24 60 14 Q70 24 74 36 Q82 58 60 74Z" fill="#e8642c"/><path d="M60 66 Q48 54 54 40 Q57 32 60 28 Q63 32 66 40 Q72 54 60 66Z" fill="#ffd166"/>`,
    frost: `<path d="M60 10 L60 74 M24 28 L96 60 M96 28 L24 60" stroke="#bfe6fb" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="42" r="7" fill="#e8f6ff"/>`,
    nova: `<circle cx="60" cy="42" r="13" fill="#ffd166"/><path d="M60 6 L66 28 L60 22 L54 28Z M60 78 L66 56 L60 62 L54 56Z M24 42 L46 48 L40 42 L46 36Z M96 42 L74 48 L80 42 L74 36Z" fill="#e8642c"/>`,
  };
  return `<svg viewBox="0 0 120 84" class="art-svg" aria-hidden="true">${bg}${art[key] || art.pup}</svg>`;
}

function elementIcon(element) {
  const icons = {
    flame: '<path d="M8 15 Q3 10 5 4 Q7 1 8 0 Q9 1 11 4 Q13 10 8 15Z" fill="#ffb347"/>',
    wave: '<path d="M1 10 Q4 5 8 10 Q12 15 15 10 L15 14 L1 14Z" fill="#7cc7ee"/>',
    leaf: '<path d="M13 2 Q4 3 3 12 Q12 13 13 2Z" fill="#8fd18a"/><path d="M4 12 Q8 7 12 4" stroke="#256b24" stroke-width="1.4"/>',
    gem: '<path d="M8 1 L14 6 L8 15 L2 6Z" fill="#d8c9a8"/>',
  };
  return `<svg viewBox="0 0 16 16" class="el-icon" aria-hidden="true">${icons[ELEMENTS[element].icon]}</svg>`;
}

// The Lantern Keeper's portrait (top) and the player's lantern-bearer (bottom).
function heroPortrait(who) {
  if (who === 'ai') {
    return `<svg viewBox="0 0 80 80" class="portrait-svg" aria-hidden="true">
      <circle cx="40" cy="40" r="38" fill="#2a1d3f"/><circle cx="40" cy="40" r="30" fill="#3d2b5c"/>
      <path d="M24 66 Q26 34 40 30 Q54 34 56 66Z" fill="#57407e"/>
      <circle cx="40" cy="38" r="11" fill="#e8d3ae"/>
      <path d="M28 34 Q40 22 52 34 L50 28 Q40 20 30 28Z" fill="#2a1d3f"/>
      <circle cx="36" cy="38" r="1.8" fill="#1d1408"/><circle cx="44" cy="38" r="1.8" fill="#1d1408"/>
      <rect x="60" y="34" width="10" height="16" rx="3" fill="#8a6d3b"/><rect x="62" y="37" width="6" height="10" rx="2" fill="#ffe9a8"/>
      <circle cx="65" cy="42" r="3" fill="#ffb347"/></svg>`;
  }
  return `<svg viewBox="0 0 80 80" class="portrait-svg" aria-hidden="true">
    <circle cx="40" cy="40" r="38" fill="#3f2417"/><circle cx="40" cy="40" r="30" fill="#5c3620"/>
    <path d="M24 66 Q26 36 40 32 Q54 36 56 66Z" fill="#a0522d"/>
    <circle cx="40" cy="39" r="11" fill="#f2c79b"/>
    <path d="M28 36 Q32 24 40 24 Q48 24 52 36 Q46 30 40 30 Q34 30 28 36Z" fill="#4a2c14"/>
    <circle cx="36" cy="39" r="1.8" fill="#1d1408"/><circle cx="44" cy="39" r="1.8" fill="#1d1408"/>
    <path d="M36 45 Q40 48 44 45" stroke="#1d1408" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <rect x="10" y="34" width="10" height="16" rx="3" fill="#8a6d3b"/><rect x="12" y="37" width="6" height="10" rx="2" fill="#ffe9a8"/>
    <circle cx="15" cy="42" r="3" fill="#ffb347"/></svg>`;
}

function manaCrystals(side) {
  let out = '';
  for (let i = 0; i < side.maxMana; i++) {
    out += `<span class="crystal ${i < side.mana ? 'full' : 'spent'}"></span>`;
  }
  return `<span class="mana" title="Mana ${side.mana} of ${side.maxMana}">${out}<b>${side.mana}/${side.maxMana}</b></span>`;
}

function floaterHtml(state, side, lane) {
  return state.floaters
    .filter((f) => f.side === side && f.lane === lane)
    .map((f) => `<span class="floater ${f.kind}">${f.text}</span>`)
    .join('');
}

function creatureCard(state, who, lane, ui) {
  const c = state[who].board[lane];
  if (!c) {
    const targetable = who === 'player' && ui.mode === 'playCreature';
    return `<div class="lane empty ${targetable ? 'targetable' : ''}" data-action="lane" data-lane="${lane}">
      <span class="lane-hint">${targetable ? 'Play here' : 'Empty lane'}</span></div>`;
  }
  const def = CARDS[c.cardId];
  const e = ELEMENTS[def.element];
  const selected = who === 'player' && ui.selectedAttacker === lane;
  const targetable =
    (who === 'ai' && ui.mode === 'attack') ||
    (who === 'ai' && ui.mode === 'spellEnemy') ||
    (who === 'player' && ui.mode === 'spellFriendly');
  const hurt = c.hp < c.maxHp;
  return `<div class="lane creature ${c.exhausted ? 'exhausted' : 'ready'} ${selected ? 'selected' : ''} ${targetable ? 'targetable' : ''} ${c.justPlayed ? 'pop' : ''} ${ui.lunge && ui.lunge.side === who && ui.lunge.lane === lane ? 'lunge' : ''}"
      style="--el:${e.color};--el-deep:${e.deep}" data-action="creature" data-side="${who}" data-lane="${lane}"
      title="${def.name} — ${def.text}">
    <div class="c-art">${svgArt(def.art, def.element)}</div>
    <div class="c-name">${def.name}</div>
    <div class="c-tags">${elementIcon(def.element)}<span>${def.element}</span>${def.ability ? `<span class="ability">${def.ability}</span>` : ''}</div>
    <div class="c-stats"><span class="atk">⚔ ${c.atk}</span><span class="hp ${hurt ? 'hurt' : ''}">♥ ${c.hp}</span></div>
    ${c.frozen ? '<span class="frozen-badge">❄ Frozen</span>' : ''}
    ${c.exhausted && who === 'player' && state.active === 'player' ? '<span class="sleep-badge">💤</span>' : ''}
    ${floaterHtml(state, who, lane)}
  </div>`;
}

function handCard(state, inst, index, ui) {
  const def = CARDS[inst.cardId];
  const e = ELEMENTS[def.element];
  const affordable = state.player.mana >= def.cost && state.active === 'player' && state.phase === 'play';
  const selected = ui.selectedHand === index;
  const n = state.player.hand.length;
  const mid = (n - 1) / 2;
  const rot = (index - mid) * 1.7;
  const lift = Math.abs(index - mid) * 2.2;
  // Fan overlap stays shallow so no neighbor ever covers a card's HP badge;
  // a full 7-card hand overlaps a touch more to fit the row.
  const overlap = index === 0 ? 0 : (n >= 7 ? -14 : -8);
  return `<div class="hand-card ${def.kind} ${selected ? 'selected' : ''} ${affordable ? 'affordable' : 'dim'}"
      style="--el:${e.color};--el-deep:${e.deep};--rot:${rot}deg;--lift:${lift}px;margin-left:${overlap}px;z-index:${selected ? 30 : index + 1}"
      data-action="hand" data-index="${index}" title="${def.name} — ${def.text}">
    <span class="cost-gem">${def.cost}</span>
    <span class="rarity ${def.rarity}" title="${def.rarity}"></span>
    <div class="h-name">${def.name}</div>
    <div class="h-art">${svgArt(def.art, def.element)}</div>
    <div class="h-type">${elementIcon(def.element)} ${def.element} · ${def.kind === 'creature' ? 'Creature' : 'Spell'}</div>
    <div class="h-text">${def.text}</div>
    ${def.kind === 'creature' ? `<div class="h-stats"><span class="atk">⚔ ${def.atk}</span><span class="hp">♥ ${def.hp}</span></div>` : ''}
    <span class="h-key">${index + 1}</span>
  </div>`;
}

function heroBar(state, who, ui) {
  const side = state[who];
  const isAi = who === 'ai';
  const targetable = isAi && ui.mode === 'attack';
  const shake = ui.shakeSide === who;
  const lifePct = Math.max(0, Math.min(100, (side.life / side.maxLife) * 100));
  return `<div class="hero ${who} ${targetable ? 'targetable' : ''} ${shake ? 'shake' : ''}" data-action="hero" data-side="${who}">
    <div class="portrait">${heroPortrait(who)}${floaterHtml(state, who, null)}</div>
    <div class="hero-info">
      <div class="hero-name">${isAi ? 'The Lantern Keeper' : 'You · Lantern Bearer'}</div>
      <div class="life-bar"><span style="width:${lifePct}%"></span></div>
      <div class="hero-nums"><span class="life">♥ ${Math.max(0, side.life)}</span>
        ${isAi ? `<span class="mana-note">Mana ${side.mana}/${side.maxMana}</span>` : manaCrystals(side)}
      </div>
    </div>
    <div class="piles">
      <span title="Cards left in deck">🂠 Deck ${side.deck.length}</span>
      <span title="Cards in discard pile">Discard ${side.discard.length}</span>
      ${isAi ? `<span title="Cards in the Keeper's hand">Hand ${side.hand.length}</span>` : ''}
    </div>
  </div>`;
}

function aiHandBacks(state) {
  const n = state.ai.hand.length;
  let out = '';
  for (let i = 0; i < n; i++) {
    out += `<span class="card-back" style="--i:${i}"><span class="back-lantern">🏮</span></span>`;
  }
  if (n > 0) out += `<span class="ai-hand-count" title="The Keeper holds ${n} cards">×${n}</span>`;
  return `<div class="ai-hand" title="The Keeper holds ${n} cards">${out}</div>`;
}

// --- The table ---------------------------------------------------------------
export function renderBoard(state, ui) {
  const turnText = state.phase !== 'play'
    ? (state.phase === 'win' ? 'Victory!' : 'Defeat')
    : state.active === 'player' ? 'Your turn' : "The Keeper's turn";
  const prompt = ui.prompt || defaultPrompt(state, ui);
  return `
  <div class="table-felt">
    <div class="top-row">
      ${heroBar(state, 'ai', ui)}
      ${aiHandBacks(state)}
      <div class="top-buttons">
        <button class="icon-btn" data-action="help" title="How to play (H)">?</button>
        <button class="icon-btn" data-action="mute" title="Sound on/off (M)">${ui.muted ? '🔇' : '🔊'}</button>
        <button class="icon-btn" data-action="pause" title="Pause (Esc)">⏸</button>
      </div>
    </div>
    <div class="lanes ai-lanes">${[0, 1, 2].map((l) => creatureCard(state, 'ai', l, ui)).join('')}</div>
    <div class="divider">
      <div class="banner">
        <span class="round">Round ${state.round}</span>
        <span class="turn">${turnText}</span>
        <span class="score" title="Session score">🏆 ${state.session.wins}W – ${state.session.losses}L · Damage dealt ${state.damageDealt.player}</span>
      </div>
      <div class="event-line">${state.lastEvent}</div>
      <div class="prompt-line">${prompt}</div>
      <button class="end-turn" data-action="endTurn" ${state.active !== 'player' || state.phase !== 'play' ? 'disabled' : ''}>End Turn ⏎</button>
    </div>
    <div class="lanes player-lanes">${[0, 1, 2].map((l) => creatureCard(state, 'player', l, ui)).join('')}</div>
    <div class="bottom-row">
      ${heroBar(state, 'player', ui)}
      <div class="hand">${state.player.hand.map((inst, i) => handCard(state, inst, i, ui)).join('') || '<div class="hand-empty">Your hand is empty</div>'}</div>
    </div>
  </div>`;
}

function defaultPrompt(state, ui) {
  if (state.phase !== 'play') return '';
  if (state.active !== 'player') return 'The Keeper is thinking…';
  switch (ui.mode) {
    case 'playCreature': return 'Choose an empty lane for your creature. (Q/W/E or click)';
    case 'spellEnemy': return 'Choose an enemy creature for your spell.';
    case 'spellFriendly': return 'Choose a friendly creature for your spell.';
    case 'attack': return 'Choose a target: an enemy creature, or the Keeper if no Guard blocks.';
    default: return 'Play a card (1–7 or click), attack with a ready creature, or End Turn (Space).';
  }
}

// --- Overlays: title / help / pause / win / loss -----------------------------
export function renderOverlay(state, ui) {
  if (ui.screen === 'title') {
    return `<div class="overlay title-overlay">
      <div class="panel title-panel">
        <div class="title-lanterns"><span>🏮</span><span>🏮</span><span>🏮</span></div>
        <h1>Ember Lantern Duel</h1>
        <p class="tagline">Out-duel the Lantern Keeper across three lanes of ember, tide, leaf and stone.</p>
        <div class="title-cards">${['emberFox', 'tideTurtle', 'leafGuardian'].map((id) => {
          const d = CARDS[id];
          return `<div class="mini-card" style="--el:${ELEMENTS[d.element].color};--el-deep:${ELEMENTS[d.element].deep}">
            <div class="h-art">${svgArt(d.art, d.element)}</div><div class="mini-name">${d.name}</div>
            <div class="mini-stats">⚔ ${d.atk} · ♥ ${d.hp}</div></div>`;
        }).join('')}</div>
        <div class="btn-row">
          <button class="big-btn primary" data-action="play">▶ Play</button>
          <button class="big-btn" data-action="help">How to Play</button>
          <button class="big-btn" data-action="mute">${ui.muted ? '🔇 Sound Off' : '🔊 Sound On'}</button>
        </div>
        <p class="keys-hint">Mouse + keyboard · 1–7 select · Q/W/E lanes · Space end turn · H help · M mute</p>
      </div>
    </div>`;
  }
  if (ui.screen === 'help') {
    return `<div class="overlay"><div class="panel help-panel">
      <h2>How to Play</h2>
      <div class="help-cols">
        <div>
          <h3>The duel</h3>
          <p>Reduce the Lantern Keeper from <b>30 life</b> to 0 before your own lantern goes out. Each turn you gain <b>+1 max mana</b> (up to 8), refill it, and draw a card.</p>
          <h3>Creatures &amp; lanes</h3>
          <p>Play creatures into your three lanes. A creature attacks once per turn — an enemy creature (both deal their ⚔ to each other) or the enemy hero. <b>Guard</b> creatures must be attacked before their hero. <b>Swift</b> creatures attack the turn they arrive.</p>
          <h3>Abilities</h3>
          <p><b>Spark</b> deals 1 to the weakest enemy creature (else hero) · <b>Mend</b> restores 2 life · <b>Surge</b> gives your strongest ally +1 ⚔.</p>
        </div>
        <div>
          <h3>Spells</h3>
          <p>Ember Bolt (3 damage) · Lantern Glow (+4 life) · Second Wind (draw 2) · Kindle (+2/+2) · Frostbite (freeze: skips next attack) · Ember Nova (2 to all enemy creatures).</p>
          <h3>Controls</h3>
          <p>Click a card, then a lane or target. Keys: <b>1–7</b> select card · <b>Q/W/E</b> or ←/→ choose lane/target · <b>Enter</b> confirm · <b>Space</b> end turn · <b>Esc</b> pause · <b>H</b> help · <b>M</b> mute.</p>
          <h3>Good to know</h3>
          <p>Hand limit is 7. Drawing from an empty deck deals growing fatigue damage, so no duel lasts forever. Wins, losses and total damage dealt are tracked on the table.</p>
        </div>
      </div>
      <div class="btn-row"><button class="big-btn primary" data-action="closeHelp">Back</button></div>
    </div></div>`;
  }
  if (ui.screen === 'pause') {
    return `<div class="overlay"><div class="panel small-panel">
      <h2>Paused</h2><p>The lanterns wait, patiently.</p>
      <div class="btn-row">
        <button class="big-btn primary" data-action="resume">Resume</button>
        <button class="big-btn" data-action="restart">Restart Duel</button>
        <button class="big-btn" data-action="toTitle">Title Screen</button>
      </div></div></div>`;
  }
  if (state.phase === 'win' || state.phase === 'loss') {
    const won = state.phase === 'win';
    return `<div class="overlay end-overlay"><div class="panel end-panel ${won ? 'won' : 'lost'}">
      <div class="end-lantern ${won ? 'lit' : 'dim'}"><svg viewBox="0 0 60 80" width="54" height="72" aria-hidden="true">
        <path d="M22 12 Q30 4 38 12" stroke="#a97c3f" stroke-width="3" fill="none"/>
        <rect x="16" y="12" width="28" height="6" rx="3" fill="#8a6d3b"/>
        <path d="M14 22 Q30 16 46 22 L44 58 Q30 64 16 58Z" fill="${won ? '#e8642c' : '#5d5040'}"/>
        <ellipse cx="30" cy="40" rx="8" ry="13" fill="${won ? '#ffd166' : '#8a7a63'}"/>
        <rect x="16" y="62" width="28" height="6" rx="3" fill="#8a6d3b"/>
        <path d="M30 68 L30 76" stroke="#a97c3f" stroke-width="3"/></svg></div>
      <h2>${won ? 'Victory!' : 'Defeat'}</h2>
      <p>${won ? 'The Lantern Keeper bows and hands you the brightest lantern.' : 'Your lantern gutters out — but embers can always be rekindled.'}</p>
      <div class="end-stats">
        <span>Your life <b>${Math.max(0, state.player.life)}</b></span>
        <span>Keeper life <b>${Math.max(0, state.ai.life)}</b></span>
        <span>Rounds <b>${state.round}</b></span>
        <span>Damage dealt <b>${state.damageDealt.player}</b></span>
        <span>Session <b>${state.session.wins}W – ${state.session.losses}L</b></span>
      </div>
      <div class="btn-row">
        <button class="big-btn primary" data-action="rematch">↻ Rematch</button>
        <button class="big-btn" data-action="toTitle">Title Screen</button>
      </div></div></div>`;
  }
  return '';
}
