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
  ["ironWill", "Залізна воля", "Поранений, ти не стогнеш зовсім. Не діє, поки ти втомлений (після спринту тощо)."],
  ["technician", "Технік", "Провалений запуск не шумить, але генератор блокується на 4,5 с замість 3."],
  ["sprint", "Спринт", "Початок бігу дає прискорення на 3 с. Виснаження 40 с."],
  ["lightStep", "Легкий крок", "Після швидкого перелазу прискорення на 3 с. Виснаження 40 с."],
  ["quietVault", "Тихо й швидко", "Швидкий перелаз без шуму, раз на 30 с."],
  ["selfHeal", "Самолікування", "Лікуєш себе без аптечки: тримай H 20 с."],
  ["spineChill", "Мороз по шкірі", "Індикатор, коли мисливець у 24 клітинках дивиться в твій бік, навіть крізь стіни."],
  ["adrenaline", "Адреналін", "Коли відкривається вихід: лікування й прискорення на 3 с, без виснаження."],
  ["treasure", "Шукач скарбів", "Усі сундуки видно на карті; предмет із сундука має на 1 заряд більше."],
  ["codeReview", "Рев'ю коду", "+4 с на питання вікторини."],
  ["lightFoot", "Легка хода", "Сліди бігу зникають на 5 с швидше."],
  ["pathfinder", "Слідопит", "Ходьба швидша на 20 %, а свої сліди бігу ти бачиш."],
];

export function choosePerks() {
  return new Promise((resolve) => {
    const n = CONFIG.PERKS_PER_MATCH, picked = new Set();
    const el = overlay(
      `<h2>Обери ${n} перки</h2><div class="perks">${PERKS.map(
        ([id, name, d]) => `<button data-id="${id}" aria-pressed="false"><strong>${name}</strong>${d}</button>`
      ).join("")}</div><p><button id="perk-go" type="button" disabled>Почати</button></p>`
    );
    const go = el.querySelector("#perk-go");
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b === go) { el.remove(); resolve(new Set(picked)); return; }
      const id = b?.dataset.id;
      if (!id) return;
      if (picked.has(id)) picked.delete(id); else if (picked.size < n) picked.add(id);
      el.querySelectorAll(".perks button").forEach((x) => { const on = picked.has(x.dataset.id); x.setAttribute("aria-pressed", on); x.style.outline = on ? "2px solid var(--accent)" : ""; });
      go.disabled = picked.size !== n;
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
      <button id="ed-close" type="button">Закрити (Esc / клік по карті)</button>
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
    if (e.target !== ta && /^(Key[WASD]|Arrow)/.test(e.code)) { close(); return; } // рух із кнопки панелі: закрити й пустити клавішу в гру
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
    hasFocus: () => !root.hidden && root.contains(document.activeElement), // a just-hidden panel may still hold focus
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
