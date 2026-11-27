// DOM-інтерфейс: оверлеї, вибір перка, редактор, вікторина, кінець гри.
import { CONFIG } from "./config.js";
const overlays = () => document.getElementById("overlays");

function overlay(html, cls = "") {
  const el = document.createElement("div");
  el.className = "overlay " + cls;
  el.innerHTML = `<div class="box" role="dialog" aria-modal="true">${html}</div>`;
  overlays().append(el);
  return el;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function showLoading() {
  const el = overlay(`<h2>Завантаження Python…</h2><p class="msg" role="status"></p>`);
  return {
    done: () => el.remove(),
    fail(message) {
      el.querySelector("h2").textContent = "Помилка";
      const p = el.querySelector(".msg");
      p.className = "msg err";
      p.textContent = `Не вдалося завантажити Python: ${message}. Перевірте інтернет і оновіть сторінку`;
    },
  };
}

const PERKS = [
  ["debugger", "Налагоджувач", "Показує перший тест, що впав: вхідні дані, очікуване й отримане."],
  ["quietKeys", "Тихі клавіші", "Перший провалений запуск на кожному генераторі видає твоє місце менш точно."],
  ["ironWill", "Залізна воля", "Поранений, ти стогнеш тихо: стогін не видає твого місця."],
];

export function choosePerk() {
  return new Promise((resolve) => {
    const el = overlay(
      `<h2>Обери перк</h2><div class="perks">${PERKS.map(
        ([id, name, d]) => `<button data-id="${id}"><strong>${name}</strong><br>${d}</button>`
      ).join("")}</div>`
    );
    el.addEventListener("click", (e) => {
      const id = e.target.closest("button")?.dataset.id;
      if (id) { el.remove(); resolve(id); }
    });
    el.querySelector("button").focus();
  });
}

export function createEditor({ onRun, onClose, onTool }) {
  const root = document.getElementById("editor");
  root.innerHTML = `
    <h2 id="ed-title"></h2><p id="ed-desc"></p>
    <label for="code">Код розв'язку (Python)</label>
    <textarea id="code" spellcheck="false" autocomplete="off"></textarea>
    <div class="row">
      <button id="ed-run" type="button">Запустити тести</button>
      <button id="ed-tool" type="button" disabled>Інструменти (0)</button>
      <button id="ed-close" type="button">Закрити (Esc)</button>
    </div>
    <div id="ed-hint" aria-live="polite"></div>
    <div id="result" aria-live="polite"></div>`;
  const $ = (id) => root.querySelector("#" + id);
  const ta = $("code"), result = $("result"), run = $("ed-run"), tool = $("ed-tool"), hint = $("ed-hint");

  const close = () => { if (!root.hidden) { root.hidden = true; onClose(); } };
  run.onclick = () => onRun(ta.value);
  $("ed-close").onclick = close;
  tool.onclick = () => onTool();
  root.addEventListener("keydown", (e) => {
    e.stopPropagation(); // клавіші панелі не керують грою
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab" && e.target === ta) {
      e.preventDefault();
      ta.setRangeText("    ", ta.selectionStart, ta.selectionEnd, "end");
    }
  });

  return {
    open(gen) {
      $("ed-title").textContent = `${gen.task.title} · етап ${gen.stage + 1}/${CONFIG.GEN_STAGES}`;
      $("ed-desc").textContent = gen.task.description;
      ta.value = gen.code;
      result.textContent = ""; hint.textContent = "";
      root.hidden = false;
      ta.focus();
    },
    close,
    getCode: () => ta.value,
    showResult(v) {
      let t = `Пройдено ${v.passed} з ${v.total}`;
      if (v.firstFail) {
        const f = v.firstFail;
        t += `\nВхід: ${f.args}\nОчікуване: ${f.expected}\nОтримане: ${f.actual}`;
      }
      if (v.error) t += `\nПомилка: ${v.error}`;
      result.textContent = t;
    },
    showMessage: (t) => { result.textContent = t; },
    focus: () => ta.focus(),
    setTool: (n) => { tool.textContent = `Інструменти (${n})`; tool.disabled = n <= 0; },
    // marks line n of the task text; the code itself is never touched (selection only)
    showHint(n) {
      hint.textContent = `Інструменти: помилка в рядку ${n}`;
      const lines = ta.value.split("\n"), start = lines.slice(0, n - 1).join("\n").length + (n > 1 ? 1 : 0);
      ta.focus(); ta.setSelectionRange(start, start + (lines[n - 1] ?? "").length);
    },
    setRunEnabled: (b) => { run.disabled = !b; },
    isOpen: () => !root.hidden,
    hasFocus: () => root.contains(document.activeElement),
  };
}

export function showQuiz(q) {
  const el = overlay(
    `<h2>Вікторина: <span class="t" role="timer"></span> с</h2><pre>${esc(q.code)}</pre><p>${esc(q.prompt)}</p>
     <div class="perks">${q.options.map((o, i) => `<button data-i="${i}">${esc(o)}</button>`).join("")}</div>`,
    "right"
  );
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) { el.remove(); finish(Number(b.dataset.i) === q.answer); }
  });
  el.querySelector("button").focus();
  return { done, setLeft: (sec) => { el.querySelector(".t").textContent = sec; }, cancel: () => el.remove() };
}

export function showEnd(status, onRestart) {
  const won = status === "won";
  const el = overlay(
    `<h2>${won ? "Ти втік!" : "Тебе спіймали"}</h2><button type="button">Грати знову</button>`
  );
  const b = el.querySelector("button");
  b.onclick = () => { el.remove(); onRestart(); };
  b.focus();
}
