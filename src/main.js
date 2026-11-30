import { parseMap } from './map.js';
import { MAP_ROWS } from './map-data.js';
import { TASKS } from '../data/tasks.js';
import { QUESTIONS } from '../data/questions.js';
import { step, createGame, canRun, applyRunResult, answerQuiz, visibleResult, useToolbox, toolText } from './game.js';
import { createRunner } from './runner.js';
import { showLoading, showMenu, chooseDifficulty, showTaskList, showHowTo, choosePerks, createEditor, showQuiz, showEnd, showTutor, showTutorDone } from './ui.js';
import { createTutorial } from './tutorial.js';
import { HOWTO } from '../data/howto.js';
import { fillScene } from './howto-scenes.js';
import { CONFIG } from './config.js';
import { render, camera } from './render.js';
import { createSynth } from './synth.js';
import { createSound } from './sound.js';

const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
const ctx = document.getElementById('game').getContext('2d');
const debug = new URLSearchParams(location.search).has('debug');
const flashSandbox = new URLSearchParams(location.search).has('flash'); // dev sandbox to try the flashlight
const noBlock = new URLSearchParams(location.search).has('noblock'); // dev sandbox: windows never block
const runner = createRunner({ makeWorker: () => new Worker('src/python-worker.js', { type: 'module' }) });

let state, perks, openGen = null, shownTask = null, shownQuiz = null, last = 0, ended = false, looping = false, vaultPressed = false, difficulty = 'medium';
let explain = null; // the quiz panel left open with the explanation after a wrong answer
let tutor = null, panel = null; // tutorial: its steps and the top panel
let training = null, trainSeq = 0, trainEnd; // training: the task open in the editor; trainSeq voids runs started for an earlier opening
let solved; // training tasks passed, kept across reloads
try { solved = new Set(JSON.parse(localStorage.getItem('solved') ?? '[]')); } catch { solved = new Set(); }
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
const quitBtn = document.getElementById('quit');
quitBtn.addEventListener('click', () => { quitBtn.blur(); quitToMenu(); });
// out of the match to the menu (author: there was no way back but F5); confirm() pauses the game meanwhile
function quitToMenu() {
  keys.clear();
  if (state?.status === 'playing' && !ended && confirm('Вийти в меню? Матч не збережеться.')) { ended = true; leaveTutor(); leaveGen(); explain?.cancel(); explain = null; menu(); }
  last = performance.now();
}

const editor = createEditor({
  onRun: async (code) => {
    if (training) return runTraining(code);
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
      editor.showReview(task, true); // open() cleared the hint
    } else { editor.showResult(visibleResult(state, r)); if (r.passed === r.total && !r.error && !r.timeout) editor.showReview(task); }
  },
  onTool: () => { const n = openGen && useToolbox(state, openGen.task); if (n) editor.showHint(n, toolText(openGen.task, true)); },
  onClose: () => { if (training) { training = null; trainSeq++; trainEnd(); return; } if (openGen) openGen.code = editor.getCode(); openGen = null; },
});

async function runTraining(code) {
  const task = training, seq = trainSeq;
  if (runner.busy()) return;
  editor.showMessage('Запуск…'); editor.setRunEnabled(false);
  let r;
  try { r = await runner.run(code, task); }
  catch { r = { passed: 0, total: task.tests.length, firstFail: null, error: 'Python недоступний', timeout: false }; }
  if (seq !== trainSeq) return; // the task was closed or reopened meanwhile
  editor.setRunEnabled(true);
  if (r === null) return;
  const ok = r.passed === r.total && !r.error && !r.timeout;
  if (ok) { solved.add(task.id); try { localStorage.setItem('solved', JSON.stringify([...solved])); } catch {} }
  editor.showResult({ passed: r.passed, total: r.total, error: r.error, firstFail: r.firstFail ?? null });
  if (ok) editor.showReview(task);
}

const trainTask = (task) => new Promise((res) => { training = task; trainEnd = res; trainSeq++; editor.openTraining(task); });

async function menu() {
  state = undefined; ctx.clearRect(0, 0, 960, 640); quitBtn.hidden = true; // frame() stops without a match
  for (;;) {
    const c = await showMenu();
    if (c === 'tutorial') { start('easy', true); return; }
    if (c === 'play') { const d = await chooseDifficulty(); if (d) { start(d); return; } }
    else if (c === 'training') for (let t; (t = await showTaskList(TASKS, solved));) await trainTask(t);
    else await showHowTo(HOWTO, fillScene);
  }
}

addEventListener('blur', () => keys.clear());
addEventListener('keydown', (e) => {
  if (editor.hasFocus()) return;
  if (!state) { if (e.code === 'KeyM') setMute(!sound.muted()); return; } // menu or training: no match to steer
  if (openGen) { // panel open, focus elsewhere: Esc or a movement key leaves it (a running quiz counts as failed)
    if (e.code === 'Escape') { leaveGen(); return; }
    if (/^(Key[WASD]|Arrow)/.test(e.code)) leaveGen(); // then falls through: the key counts as held now
  }
  if (e.code === 'KeyM') { setMute(!sound.muted()); return; }
  if (e.code === 'Escape' && !openGen) { quitToMenu(); return; }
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
const canvasEl = document.getElementById('game');
let mouse = null; // cursor over the map, canvas px; null = off the map (beam follows facing)
canvasEl.addEventListener('pointerdown', (e) => { if (openGen) leaveGen(); if (e.button === 2) keys.add('Mouse2'); });
canvasEl.addEventListener('pointermove', (e) => { // object-fit: contain letterboxes the canvas: bars count as off the map
  const r = canvasEl.getBoundingClientRect(), k = Math.min(r.width / canvasEl.width, r.height / canvasEl.height);
  const x = (e.clientX - r.left - (r.width - canvasEl.width * k) / 2) / k, y = (e.clientY - r.top - (r.height - canvasEl.height * k) / 2) / k;
  mouse = x >= 0 && y >= 0 && x <= canvasEl.width && y <= canvasEl.height ? { x, y } : null;
});
canvasEl.addEventListener('pointerleave', () => { mouse = null; });
canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('pointerup', (e) => { if (e.button === 2) keys.delete('Mouse2'); });

// like a missed skill check in DBD: walking away from a quiz fails it (noise), but you are free at once
function leaveGen() {
  if (shownQuiz) { const q = shownQuiz.q; shownQuiz.h.cancel(); shownQuiz = null; if (state.quiz === q) answerQuiz(state, false); }
  editor.close();
}

const held = (...c) => c.some((k) => keys.has(k));

function readInput() {
  const vault = vaultPressed; vaultPressed = false;
  if (openGen) return { dx: 0, dy: 0, run: false, vault: false, interact: false, heal: false, flash: false, editorGenId: openGen.id };
  const sv = state.survivor, T = CONFIG.TILE_PX, rmb = held('Mouse2'), lamp = sv.item?.kind === 'flashlight'; // RMB = the item in hand (DBD)
  const cam = mouse && camera(sv, state.map, canvasEl.width / T, canvasEl.height / T);
  return {
    dx: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
    dy: held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp'),
    run: held('ShiftLeft', 'ShiftRight'), vault, interact: held('KeyE'), heal: held('KeyH') || (rmb && !lamp), flash: held('KeyF') || (rmb && lamp),
    aim: cam ? { x: cam.x + mouse.x / T - sv.x, y: cam.y + mouse.y / T - sv.y } : null,
  };
}

async function askQuiz(q) {
  const h = showQuiz(q.question);
  shownQuiz = { q, h };
  const ok = await h.done;
  if (shownQuiz?.h !== h) return;
  shownQuiz = null;
  if (!ok) explain = h;
  if (state.quiz === q) answerQuiz(state, ok);
  if (openGen) editor.focus();
}

// the overlay follows state.quiz: closes on match end / restart / timeout, timer from game time
function syncQuiz() {
  if (explain && (!explain.isOpen() || state.status !== 'playing')) { explain.cancel(); explain = null; }
  if (shownQuiz && (shownQuiz.q !== state.quiz || state.status !== 'playing')) { shownQuiz.h.cancel(); shownQuiz = null; if (openGen && state.status === 'playing') editor.focus(); }
  if (shownQuiz) shownQuiz.h.setLeft(Math.ceil(state.quiz.until - state.now));
  else if (state.quiz && state.status === 'playing' && !explain) askQuiz(state.quiz); // the tutorial's next question waits for the explanation
}

function frame(t) {
  if (!state) { looping = false; return; } // back in the menu: the loop stops
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (state.status === 'playing') {
    step(state, readInput(), dt);
    if (debug) for (const e of state.events) if (e.swing) console.log(e.type === 'bump' ? 'промах, у стіну' : e.type === 'miss' ? 'промах' : 'удар', e.swing); // d: distance at the end, closest: nearest in the lunge, los: no wall between
    tutorTick();
    sound.tick(state);
    const g = openGen;
    if (g) {
      editor.setTool(state.survivor.item?.kind === 'toolbox' ? state.survivor.item.charges : 0);
      editor.setRunEnabled(!g.fixed && canRun(state, g.id) && !runner.busy());
      if (g.task !== shownTask) { shownTask = g.task; editor.open(g); } // regressed: new task
    }
  } else if (tutor) tutorTick();
  else if (!ended) {
    ended = true; editor.close(); sound.tick(state); quitBtn.hidden = true; // the killing hit still sounds; the end screen has its own menu button
    showEnd(state.status, () => start(difficulty), menu, { time: state.now, gens: state.gens.filter((g) => g.fixed).length, need: CONFIG.GENS_REQUIRED, hits: state.hitsTaken });
  }
  syncQuiz();
  render(ctx, state, { debug, reducedMotion: reduceMq.matches });
  requestAnimationFrame(frame);
}

function tutorTick() {
  if (!tutor) return; // a normal match
  const r = tutor.tick(state.events);
  if (!r.finished) { panel.set(r.n, r.total, r.text); return; }
  ended = true; leaveTutor(); showTutorDone(menu);
}

function leaveTutor() {
  tutor = null; panel?.remove(); panel = null; editor.close();
  if (shownQuiz) { shownQuiz.h.cancel(); shownQuiz = null; }
}

async function start(d, tut = false) {
  if (!tut) difficulty = d;
  perks = tut ? [] : await choosePerks(); // every match starts with a fresh pick
  state = createGame({ map: parseMap(MAP_ROWS), tasks: TASKS, questions: QUESTIONS, perks, rng: Math.random, difficulty: d, tutorial: tut });
  if (noBlock && !tut) { state.windows.noBlock = true; state.tutorial = true; } // ?noblock: no window blocks, can't lose
  if (flashSandbox && !tut) { state.tutorial = true; state.survivor.item = { kind: 'flashlight', rarity: 0, charges: 1e6 }; } // ?flash: endless flashlight, can't lose
  if (tut) { tutor = createTutorial(state); panel = showTutor(() => tutor?.skip(), () => { ended = true; leaveTutor(); menu(); }); }
  openGen = null; ended = false; vaultPressed = false; keys.clear(); quitBtn.hidden = false;
  last = performance.now();
  if (!looping) { looping = true; requestAnimationFrame(frame); }
}

if (debug) window.__state = () => state;
const loading = showLoading();
runner.ready.then(() => { loading.done(); menu(); }, (e) => loading.fail(e.message));
