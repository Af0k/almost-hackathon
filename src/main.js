import { parseMap } from './map.js';
import { MAP_ROWS } from './map-data.js';
import { TASKS } from '../data/tasks.js';
import { QUESTIONS } from '../data/questions.js';
import { step, createGame, canRun, applyRunResult, answerQuiz, visibleResult, useToolbox } from './game.js';
import { createRunner } from './runner.js';
import { showLoading, choosePerks, createEditor, showQuiz, showEnd } from './ui.js';
import { CONFIG } from './config.js';
import { render } from './render.js';
import { createSynth } from './synth.js';
import { createSound } from './sound.js';

const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
const ctx = document.getElementById('game').getContext('2d');
const debug = new URLSearchParams(location.search).has('debug');
const runner = createRunner({ makeWorker: () => new Worker('src/python-worker.js', { type: 'module' }) });

let state, perks, openGen = null, shownTask = null, shownQuiz = null, last = 0, ended = false, looping = false, vaultPressed = false;
const keys = new Set();
const synth = createSynth(), sound = createSound(synth);
addEventListener('pointerdown', () => synth.unlock(), { once: true });
addEventListener('keydown', () => synth.unlock(), { once: true });
const muteBtn = document.getElementById('mute');
const setMute = (m) => {
  sound.setMuted(m); muteBtn.setAttribute('aria-pressed', String(m)); muteBtn.textContent = m ? 'Звук: вимк.' : 'Звук: увімк.';
  try { localStorage.setItem('muted', m ? '1' : '0'); } catch {}
};
try { setMute(localStorage.getItem('muted') === '1'); } catch { setMute(false); }
muteBtn.addEventListener('click', () => { setMute(!sound.muted()); muteBtn.blur(); });

const editor = createEditor({
  onRun: async (code) => {
    const gen = openGen;
    if (!gen) return;
    gen.code = code;
    if (!canRun(state, gen.id)) return;
    const task = gen.task;
    if (runner.busy()) return;
    editor.showMessage('Запуск…');
    let r;
    try { r = await runner.run(code, task); }
    catch { r = { passed: 0, total: task.tests.length, firstFail: null, error: 'Python недоступний', timeout: false }; }
    if (r === null) return;
    // a late result still counts for its generator, but only touches the editor if it shows that generator
    if (state.status !== 'playing' || gen.task !== task || state.gens.indexOf(gen) < 0) return;
    const stage = gen.stage;
    applyRunResult(state, gen.id, r);
    if (openGen !== gen) return;
    if (gen.stage > stage && !gen.fixed) { // next stage: new task, new bug
      shownTask = gen.task; editor.open(gen);
      editor.showMessage(`Етап ${gen.stage} з ${CONFIG.GEN_STAGES} полагоджено`);
    } else editor.showResult(visibleResult(state, r));
  },
  onTool: () => { const n = openGen && useToolbox(state, openGen.task); if (n) editor.showHint(n); },
  onClose: () => { if (openGen) openGen.code = editor.getCode(); openGen = null; },
});

addEventListener('blur', () => keys.clear());
addEventListener('keydown', (e) => {
  if (editor.hasFocus()) return;
  if (openGen) { // panel open, focus elsewhere: Esc or a movement key leaves it (a running quiz counts as failed)
    if (e.code === 'Escape') { leaveGen(); return; }
    if (/^(Key[WASD]|Arrow)/.test(e.code)) leaveGen(); // then falls through: the key counts as held now
  }
  if (e.code === 'KeyM') { setMute(!sound.muted()); return; }
  if (e.code === 'Space') { if (e.target.tagName === 'BUTTON') return; e.preventDefault(); if (!e.repeat) vaultPressed = true; return; }
  if (e.code === 'KeyE') {
    if (e.repeat || openGen || state?.status !== 'playing') return;
    const sv = state.survivor, dist = (g) => Math.hypot(g.x - sv.x, g.y - sv.y);
    const near = state.gens.filter((g) => !g.fixed && dist(g) <= CONFIG.GEN_REACH).sort((a, b) => dist(a) - dist(b))[0];
    if (near) { e.preventDefault(); openGen = near; shownTask = near.task; editor.open(near); } // else the "e" lands in the just-focused textarea
    else keys.add(e.code); // no generator: E is a hold (chest / pickup)
    return;
  }
  if (e.key.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
document.getElementById('game').addEventListener('pointerdown', () => { if (openGen) leaveGen(); });

// like a missed skill check in DBD: walking away from a quiz fails it (noise), but you are free at once
function leaveGen() {
  if (shownQuiz) { const q = shownQuiz.q; shownQuiz.h.cancel(); shownQuiz = null; if (state.quiz === q) answerQuiz(state, false); }
  editor.close();
}

const held = (...c) => c.some((k) => keys.has(k));

function readInput() {
  const vault = vaultPressed; vaultPressed = false;
  if (openGen) return { dx: 0, dy: 0, run: false, vault: false, interact: false, heal: false, flash: false, editorGenId: openGen.id };
  return {
    dx: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
    dy: held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp'),
    run: held('ShiftLeft', 'ShiftRight'), vault, interact: held('KeyE'), heal: held('KeyH'), flash: held('KeyF'),
  };
}

async function askQuiz(q) {
  const h = showQuiz(q.question);
  shownQuiz = { q, h };
  const ok = await h.done;
  if (shownQuiz?.h !== h) return;
  shownQuiz = null;
  if (state.quiz === q) answerQuiz(state, ok);
  if (openGen) editor.focus();
}

// the overlay follows state.quiz: closes on match end / restart / timeout, timer from game time
function syncQuiz() {
  if (shownQuiz && (shownQuiz.q !== state.quiz || state.status !== 'playing')) { shownQuiz.h.cancel(); shownQuiz = null; if (openGen && state.status === 'playing') editor.focus(); }
  if (shownQuiz) shownQuiz.h.setLeft(Math.ceil(state.quiz.until - state.now));
  else if (state.quiz && state.status === 'playing') askQuiz(state.quiz);
}

function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (state.status === 'playing') {
    step(state, readInput(), dt);
    sound.tick(state);
    const g = openGen;
    if (g) {
      editor.setTool(state.survivor.item?.kind === 'toolbox' ? state.survivor.item.charges : 0);
      editor.setRunEnabled(!g.fixed && canRun(state, g.id) && !runner.busy());
      if (g.task !== shownTask) { shownTask = g.task; editor.open(g); } // regressed: new task
    }
  } else if (!ended) {
    ended = true; editor.close(); sound.tick(state); // the killing hit still sounds
    showEnd(state.status, start);
  }
  syncQuiz();
  render(ctx, state, { debug, reducedMotion: reduceMq.matches });
  requestAnimationFrame(frame);
}

async function start() {
  perks = await choosePerks(); // every match starts with a fresh pick
  state = createGame({ map: parseMap(MAP_ROWS), tasks: TASKS, questions: QUESTIONS, perks, rng: Math.random });
  openGen = null; ended = false; vaultPressed = false; keys.clear();
  last = performance.now();
  if (!looping) { looping = true; requestAnimationFrame(frame); }
}

if (debug) window.__state = () => state;
const loading = showLoading();
runner.ready.then(() => { loading.done(); start(); }, (e) => loading.fail(e.message));
