import { parseMap } from './map.js';
import { MAP_ROWS } from './map-data.js';
import { TASKS } from '../data/tasks.js';
import { QUESTIONS } from '../data/questions.js';
import { step, createGame, canRun, applyRunResult, answerQuiz, visibleResult } from './game.js';
import { createRunner } from './runner.js';
import { showLoading, choosePerk, createEditor, showQuiz, showEnd } from './ui.js';
import { render } from './render.js';

const ctx = document.getElementById('game').getContext('2d');
const debug = new URLSearchParams(location.search).has('debug');
const runner = createRunner({ makeWorker: () => new Worker('src/python-worker.js', { type: 'module' }) });

let state, perk, openGen = null, quizShown = false, last = 0, ended = false, looping = false, vaultPressed = false;
const keys = new Set();

const editor = createEditor({
  onRun: async (code) => {
    const gen = openGen;
    if (!gen) return;
    gen.code = code;
    if (!canRun(state, gen.id)) return;
    const task = gen.task;
    const r = await runner.run(code, task);
    if (gen.task !== task || state.gens.indexOf(gen) < 0) return; // broken and reloaded, or new match
    applyRunResult(state, gen.id, r);
    editor.showResult(visibleResult(state, r));
  },
  onClose: () => { if (openGen) openGen.code = editor.getCode(); openGen = null; },
});

addEventListener('blur', () => keys.clear());
addEventListener('keydown', (e) => {
  if (editor.hasFocus()) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) vaultPressed = true; return; }
  if (e.code === 'KeyE') {
    if (e.repeat || openGen || state?.status !== 'playing') return;
    const sv = state.survivor, dist = (g) => Math.hypot(g.x - sv.x, g.y - sv.y);
    const near = state.gens.filter((g) => !g.fixed && dist(g) <= 1.2).sort((a, b) => dist(a) - dist(b))[0];
    if (near) { e.preventDefault(); openGen = near; editor.open(near); } // else the "e" lands in the just-focused textarea
    return;
  }
  if (e.key.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));

const held = (...c) => c.some((k) => keys.has(k));

function readInput() {
  const vault = vaultPressed; vaultPressed = false;
  if (openGen) return { dx: 0, dy: 0, walk: false, vault: false, editorGenId: openGen.id };
  return {
    dx: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
    dy: held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp'),
    walk: held('ShiftLeft', 'ShiftRight'), vault,
  };
}

async function askQuiz(q) {
  quizShown = true;
  const ok = await showQuiz(q.question, Math.max(1, Math.ceil(q.until - state.now)));
  if (state.quiz === q) answerQuiz(state, ok);
  quizShown = false;
}

function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (state.status === 'playing') {
    step(state, readInput(), dt);
    if (state.quiz && !quizShown) askQuiz(state.quiz);
    const g = openGen;
    if (g) {
      editor.setRunEnabled(!g.fixed && canRun(state, g.id));
      if (g.seenBreaks === undefined) g.seenBreaks = g.breaks;
      else if (g.breaks !== g.seenBreaks) { g.seenBreaks = g.breaks; editor.open(g); } // hunter broke it: new task
    }
  } else if (!ended) {
    ended = true; editor.close();
    showEnd(state.status, start);
  }
  render(ctx, state, { debug });
  requestAnimationFrame(frame);
}

async function start() {
  perk ??= await choosePerk();
  state = createGame({ map: parseMap(MAP_ROWS), tasks: TASKS, questions: QUESTIONS, perk, rng: Math.random });
  openGen = null; quizShown = false; ended = false; vaultPressed = false; keys.clear();
  last = performance.now();
  if (!looping) { looping = true; requestAnimationFrame(frame); }
}

const loading = showLoading();
runner.ready.then(() => { loading.done(); start(); }, (e) => loading.fail(e.message));
