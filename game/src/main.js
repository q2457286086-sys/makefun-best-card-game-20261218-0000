// Ember Lantern Duel — browser wiring. Owns the UI state (screen, selection,
// targeting mode), translates mouse/keyboard into engine actions, animates the
// Keeper's turn step by step, and stages screenshot scenes from ?shot= URLs.
// All rules live in engine.js; this file never invents a move the engine rejects.

import { CARDS } from './cards.js';
import { applyAction, createGame } from './engine.js';
import { aiStep } from './ai.js';
import { stageShot } from './shots.js';
import { renderBoard, renderOverlay } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const params = new URLSearchParams(location.search);
const seedParam = Number.parseInt(params.get('seed') || '7', 10);
const baseSeed = Number.isFinite(seedParam) ? seedParam : 7;
const shot = params.get('shot');
const still = params.get('still') === '1';
if (still) document.body.classList.add('still');

const boardEl = document.getElementById('board');
const overlayEl = document.getElementById('overlay');
const statusEl = document.getElementById('status');
const fx = document.getElementById('fx').getContext('2d');

let state;
let sessionCarry = { wins: 0, losses: 0 };
let rematchCount = 0;
const ui = {
  screen: 'title', // title | play | help | pause (win/loss derive from state.phase)
  helpFrom: 'title',
  mode: 'idle', // idle | playCreature | spellEnemy | spellFriendly | attack
  selectedHand: -1,
  selectedAttacker: -1,
  prompt: '',
  muted: false,
  lunge: null,
  shakeSide: null,
  aiBusy: false,
};

function newMatch(seed) {
  state = createGame(seed);
  state.session = { ...sessionCarry };
  ui.mode = 'idle'; ui.selectedHand = -1; ui.selectedAttacker = -1; ui.prompt = '';
  ui.lunge = null; ui.shakeSide = null; ui.aiBusy = false;
}

function render() {
  boardEl.innerHTML = renderBoard(state, ui);
  overlayEl.innerHTML = renderOverlay(state, ui);
  statusEl.textContent = state.lastEvent;
}

// --- Particles (canvas sparkles on play / win) -------------------------------
const particles = [];
function burst(x, y, color, n = 16) {
  if (still) return;
  for (let i = 0; i < n; i++) {
    particles.push({
      x, y, vx: (Math.random() - 0.5) * 3.4, vy: -Math.random() * 3 - 0.6,
      life: 1, color, r: 2 + Math.random() * 3,
    });
  }
}
function tickFx() {
  fx.clearRect(0, 0, 1280, 720);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= 0.022;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    fx.globalAlpha = Math.max(0, p.life);
    fx.fillStyle = p.color;
    fx.beginPath(); fx.arc(p.x, p.y, p.r, 0, Math.PI * 2); fx.fill();
  }
  fx.globalAlpha = 1;
  requestAnimationFrame(tickFx);
}
requestAnimationFrame(tickFx);

// --- Action plumbing -----------------------------------------------------------
function afterAction(action, who) {
  // Sound + motion cues keyed to what just happened.
  if (action.type === 'playCreature') { sfx.play(); burst(640, 470, '#ffb347'); }
  if (action.type === 'castSpell') { sfx.play(); burst(640, 300, '#bfe6fb'); }
  if (action.type === 'attack') {
    ui.lunge = { side: who, lane: action.lane };
    if (action.target.kind === 'hero') { sfx.heroHit(); ui.shakeSide = who === 'player' ? 'ai' : 'player'; }
    else sfx.hit();
    setTimeout(() => { ui.lunge = null; ui.shakeSide = null; render(); }, still ? 0 : 420);
  }
  if (state.floaters.some((f) => f.kind === 'heal')) sfx.heal();
  if (state.phase === 'win') { sfx.win(); burst(640, 300, '#ffd166', 40); sessionCarry = { ...state.session }; }
  if (state.phase === 'loss') { sfx.lose(); sessionCarry = { ...state.session }; }
}

function doPlayerAction(action) {
  const result = applyAction(state, 'player', action);
  if (!result.ok) {
    sfx.error();
    ui.prompt = result.reason;
    render();
    return false;
  }
  ui.mode = 'idle'; ui.selectedHand = -1; ui.selectedAttacker = -1; ui.prompt = '';
  afterAction(action, 'player');
  render();
  if (action.type === 'endTurn' && state.phase === 'play') runAiTurn();
  return true;
}

// The Keeper plays one visible step at a time so the player can follow the duel.
function runAiTurn() {
  ui.aiBusy = true;
  const step = () => {
    if (state.phase !== 'play' || state.active !== 'ai') { ui.aiBusy = false; render(); return; }
    const { action } = aiStep(state, 'ai');
    afterAction(action, 'ai');
    render();
    if (action.type === 'endTurn' || state.phase !== 'play') {
      ui.aiBusy = false;
      if (state.phase === 'play') sfx.turn();
      render();
      return;
    }
    setTimeout(step, still ? 0 : 520);
  };
  setTimeout(step, still ? 0 : 420);
}

// --- Selection logic -------------------------------------------------------------
function selectHand(index) {
  const inst = state.player.hand[index];
  if (!inst || state.active !== 'player' || state.phase !== 'play') return;
  const def = CARDS[inst.cardId];
  ui.selectedAttacker = -1;
  if (state.player.mana < def.cost) {
    sfx.error();
    ui.prompt = `Not enough mana for ${def.name} (needs ${def.cost}, you have ${state.player.mana}).`;
    ui.selectedHand = -1; ui.mode = 'idle';
    render();
    return;
  }
  const noTarget = (what) => {
    sfx.error();
    ui.prompt = `${def.name} has no valid target right now — ${what}.`;
    ui.selectedHand = -1; ui.mode = 'idle';
    render();
  };
  if (def.kind === 'creature' && state.player.board.every((c) => c)) { noTarget('all your lanes are full'); return; }
  if ((def.effect === 'damage3' || def.effect === 'freeze') && !state.keeper.board.some((c) => c)) { noTarget('the Keeper has no creature in play'); return; }
  if (def.effect === 'buff22' && !state.player.board.some((c) => c)) { noTarget('you have no creature in play'); return; }
  ui.selectedHand = index;
  sfx.select();
  if (def.kind === 'creature') {
    ui.mode = 'playCreature';
    ui.prompt = `Play ${def.name} into an empty lane.`;
  } else if (def.effect === 'damage3' || def.effect === 'freeze') {
    ui.mode = 'spellEnemy';
    ui.prompt = `${def.name}: choose an enemy creature.`;
  } else if (def.effect === 'buff22') {
    ui.mode = 'spellFriendly';
    ui.prompt = `${def.name}: choose a friendly creature.`;
  } else {
    ui.mode = 'idle';
    doPlayerAction({ type: 'castSpell', handIndex: index, target: null });
    return;
  }
  render();
}

function selectAttacker(lane) {
  const c = state.player.board[lane];
  if (!c || state.active !== 'player' || state.phase !== 'play') return;
  if (c.exhausted) {
    sfx.error();
    ui.prompt = `${CARDS[c.cardId].name} cannot attack yet — it readies next turn (Swift creatures attack at once).`;
    render();
    return;
  }
  ui.selectedHand = -1;
  ui.selectedAttacker = lane;
  ui.mode = 'attack';
  ui.prompt = `${CARDS[c.cardId].name} ready. Choose a target.`;
  sfx.select();
  render();
}

function cancelSelection() {
  ui.mode = 'idle'; ui.selectedHand = -1; ui.selectedAttacker = -1; ui.prompt = '';
  render();
}

// --- Mouse ----------------------------------------------------------------------
document.getElementById('stage').addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  if (action === 'play') { ui.screen = 'play'; newMatch(baseSeed + rematchCount); sfx.turn(); render(); return; }
  if (action === 'help') { ui.helpFrom = ui.screen; ui.screen = 'help'; sfx.select(); render(); return; }
  if (action === 'closeHelp') { ui.screen = ui.helpFrom === 'help' ? 'title' : ui.helpFrom; render(); return; }
  if (action === 'mute') { ui.muted = !ui.muted; setMuted(ui.muted); render(); return; }
  if (action === 'pause') { if (ui.screen === 'play') { ui.screen = 'pause'; render(); } return; }
  if (action === 'resume') { ui.screen = 'play'; render(); return; }
  if (action === 'restart' || action === 'rematch') {
    rematchCount += 1; ui.screen = 'play'; newMatch(baseSeed + rematchCount); sfx.turn(); render(); return;
  }
  if (action === 'toTitle') { ui.screen = 'title'; render(); return; }
  if (ui.screen !== 'play' || ui.aiBusy || state.phase !== 'play' || state.active !== 'player') return;
  if (action === 'endTurn') { doPlayerAction({ type: 'endTurn' }); return; }
  if (action === 'hand') { selectHand(Number(el.dataset.index)); return; }
  if (action === 'lane') {
    if (ui.mode === 'playCreature') doPlayerAction({ type: 'playCreature', handIndex: ui.selectedHand, lane: Number(el.dataset.lane) });
    return;
  }
  if (action === 'creature') {
    const side = el.dataset.side, lane = Number(el.dataset.lane);
    if (side === 'player' && ui.mode === 'spellFriendly') { doPlayerAction({ type: 'castSpell', handIndex: ui.selectedHand, target: { lane } }); return; }
    if (side === 'player' && ui.mode === 'playCreature') { ui.prompt = 'That lane is occupied — choose an empty lane.'; sfx.error(); render(); return; }
    if (side === 'player') { selectAttacker(lane); return; }
    if (side === 'ai' && ui.mode === 'spellEnemy') { doPlayerAction({ type: 'castSpell', handIndex: ui.selectedHand, target: { lane } }); return; }
    if (side === 'ai' && ui.mode === 'attack') { doPlayerAction({ type: 'attack', lane: ui.selectedAttacker, target: { kind: 'creature', lane } }); return; }
    return;
  }
  if (action === 'hero') {
    if (el.dataset.side === 'ai' && ui.mode === 'attack')
      doPlayerAction({ type: 'attack', lane: ui.selectedAttacker, target: { kind: 'hero' } });
    return;
  }
});

// --- Keyboard ---------------------------------------------------------------------
document.addEventListener('keydown', (ev) => {
  const key = ev.key;
  if (key === 'm' || key === 'M') { ui.muted = !ui.muted; setMuted(ui.muted); render(); return; }
  if (key === 'h' || key === 'H') {
    if (ui.screen === 'help') { ui.screen = ui.helpFrom; } else { ui.helpFrom = ui.screen; ui.screen = 'help'; }
    render(); return;
  }
  if (key === 'Escape') {
    if (ui.screen === 'help') { ui.screen = ui.helpFrom; render(); return; }
    if (ui.screen === 'pause') { ui.screen = 'play'; render(); return; }
    if (ui.mode !== 'idle') { cancelSelection(); return; }
    if (ui.screen === 'play') { ui.screen = 'pause'; render(); }
    return;
  }
  if (ui.screen === 'title' && (key === 'Enter' || key === ' ')) { ui.screen = 'play'; newMatch(baseSeed + rematchCount); render(); return; }
  if (state.phase !== 'play' && key === 'Enter') { rematchCount += 1; ui.screen = 'play'; newMatch(baseSeed + rematchCount); render(); return; }
  if (ui.screen !== 'play' || ui.aiBusy || state.phase !== 'play' || state.active !== 'player') return;

  if (key >= '1' && key <= '7') { selectHand(Number(key) - 1); return; }
  if (key === ' ') { ev.preventDefault(); doPlayerAction({ type: 'endTurn' }); return; }

  // Lane/target choosing: Q/W/E and arrows cycle a focus lane, Enter confirms.
  const laneKeys = { q: 0, w: 1, e: 2, Q: 0, W: 1, E: 2 };
  if (key in laneKeys || key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Enter') {
    ev.preventDefault();
    if (ui.mode === 'idle') {
      // No selection yet: Q/W/E picks up the creature in that lane as attacker.
      if (key in laneKeys) selectAttacker(laneKeys[key]);
      return;
    }
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      ui.focusLane = ((ui.focusLane ?? 1) + (key === 'ArrowRight' ? 1 : 2)) % 3;
      ui.prompt = `Lane ${ui.focusLane + 1} focused — Enter to confirm.`;
      render();
      return;
    }
    const lane = key in laneKeys ? laneKeys[key] : (ui.focusLane ?? 1);
    if (ui.mode === 'playCreature') doPlayerAction({ type: 'playCreature', handIndex: ui.selectedHand, lane });
    else if (ui.mode === 'spellEnemy' || ui.mode === 'spellFriendly') doPlayerAction({ type: 'castSpell', handIndex: ui.selectedHand, target: { lane } });
    else if (ui.mode === 'attack') {
      // Enter on an empty enemy lane means "strike the hero" (engine enforces Guard).
      if (state.ai.board[lane]) doPlayerAction({ type: 'attack', lane: ui.selectedAttacker, target: { kind: 'creature', lane } });
      else doPlayerAction({ type: 'attack', lane: ui.selectedAttacker, target: { kind: 'hero' } });
    }
  }
});

// --- Stage scaling ------------------------------------------------------------------
function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  document.getElementById('stage').style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);
fitStage();

// --- Boot: screenshot staging or a fresh title screen --------------------------------
if (shot) {
  state = stageShot(shot, baseSeed);
  ui.screen = shot === 'title' ? 'title' : 'play';
  sessionCarry = { ...state.session };
} else {
  state = stageShot('title', baseSeed); // idle table backdrop behind the title
  ui.screen = 'title';
}
render();
