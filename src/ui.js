// DOM-інтерфейс: оверлеї, вибір перка, редактор, вікторина, кінець гри.
import { CONFIG } from "./config.js";
import { buggyLine, toolText, reviewText } from "./game.js";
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

export const PERKS = [
  ["debugger", "Налагоджувач", "Показує перший тест, що впав: вхідні дані, очікуване й отримане."],
  ["ironWill", "Залізна воля", "Поранений, ти не стогнеш зовсім. Не діє, поки ти втомлений (після спринту тощо)."],
  ["technician", "Технік", "Провалений запуск не шумить, але генератор блокується на 4,5 с замість 3."],
  ["sprint", "Спринт", "Початок бігу дає прискорення на 3 с. Виснаження 40 с."],
  ["lightStep", "Легкий крок", "Після швидкого перелазу прискорення на 3 с. Виснаження 40 с."],
  ["quietVault", "Тихо й швидко", "Гучна дія (швидкий перелаз, швидкий залаз чи вилаз із шафи) тиха, раз на 30 с."],
  ["selfHeal", "Самолікування", "Лікуєш себе без аптечки: тримай ПКМ або H 20 с."],
  ["spineChill", "Мороз по шкірі", "Індикатор, коли мисливець у 24 клітинках дивиться в твій бік, навіть крізь стіни."],
  ["adrenaline", "Адреналін", "Коли ворота отримують живлення: лікування й прискорення на 3 с, без виснаження."],
  ["treasure", "Шукач скарбів", "Усі сундуки видно на карті; предмети з сундуків частіше рідкісні."],
  ["codeReview", "Рев'ю коду", "+4 с на питання вікторини."],
  ["lightFoot", "Легка хода", "Сліди бігу зникають на 5 с швидше."],
  ["pathfinder", "Слідопит", "Ходьба швидша на 20 %, а свої сліди бігу ти бачиш."],
];

// overlay of buttons with data-v; resolves with the clicked one's value ("" -> null), focus on the first button
function pick(html) {
  return new Promise((resolve) => {
    const el = overlay(html);
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b) { el.remove(); resolve(b.dataset.v || null); }
    });
    el.querySelector("button").focus({ preventScroll: true }); // a long page (how to play) opens at its top
  });
}

export const showMenu = () => pick(`<h2>Dead By Python</h2><div class="perks"><button data-v="play"><strong>Грати</strong>Матч проти мисливця</button><button data-v="tutorial"><strong>Навчання</strong>Усі механіки крок за кроком на карті, програти не можна</button><button data-v="training"><strong>Тренування</strong>Задачі без мисливця й таймерів</button><button data-v="howto"><strong>Як грати</strong>Правила й керування</button></div>`);

export const chooseDifficulty = () => pick(`<h2>Складність</h2><div class="perks"><button data-v="easy"><strong>Легко</strong>Мисливець повільніший на 8 %, на лупах без хитрощів і з'являється лише за 45 с.</button><button data-v="medium"><strong>Середньо</strong>Звичайна швидкість, з'являється одразу, але передбачуваний: на лупах і біля палет без хитрощів і фінтів.</button><button data-v="hard"><strong>Важко</strong>Розумний мисливець: усі хитрощі й фінти.</button></div><p><button data-v="">Назад</button></p>`);

export async function showTaskList(tasks, solvedIds) {
  const i = await pick(`<h2>Тренування</h2><div class="perks">${tasks.map((t, i) => `<button data-v="${i + 1}"><strong>${esc(t.title)}</strong>Рівень ${t.level}${solvedIds.has(t.id) ? " · пройдено" : ""}</button>`).join("")}</div><p><button data-v="">Меню</button></p>`);
  return i ? tasks[i - 1] : null;
}

// «Як грати»: вкладки (HOWTO), текст зліва, малюнок справа (fill(el, id) малює сцену). Esc або «Меню» закриває; ←/→ міняють вкладку.
export function showHowTo(tabs, fill) {
  return new Promise((resolve) => {
    const body = (s) => `<h3>${esc(s.title)}</h3>${Array.isArray(s.text) ? `<ul>${s.text.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p>${esc(s.text)}</p>`}`;
    const el = overlay(`<h2>Як грати</h2><div class="howto"><div class="tabs" role="tablist" aria-label="Розділи">${tabs.map((t, i) => `<button type="button" role="tab" id="ht${i}" aria-controls="hp" data-i="${i}">${esc(t.tab)}</button>`).join("")}</div><div class="hbody" id="hp" role="tabpanel"><div class="htext"></div><div class="hpic"></div></div></div><p><button type="button" data-v="">Меню</button> <span class="hint">Esc: назад, ←/→: вкладки</span></p>`);
    const tabEls = [...el.querySelectorAll("[role=tab]")], text = el.querySelector(".htext"), pic = el.querySelector(".hpic"), panel = el.querySelector("#hp");
    const select = (i, focus) => {
      tabEls.forEach((b, k) => { b.setAttribute("aria-selected", k === i); b.tabIndex = k === i ? 0 : -1; });
      panel.setAttribute("aria-labelledby", "ht" + i);
      text.innerHTML = tabs[i].sections.map(body).join(""); text.scrollTop = 0;
      pic.hidden = !tabs[i].scene; el.querySelector(".hbody").classList.toggle("wide", !tabs[i].scene);
      if (tabs[i].scene) fill(pic, tabs[i].scene);
      if (focus) tabEls[i].focus();
    };
    const cur = () => tabEls.findIndex((b) => b.getAttribute("aria-selected") === "true");
    const close = () => { document.removeEventListener("keydown", onKey); el.remove(); resolve(null); };
    const onKey = (e) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); select((cur() + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length, true); }
    };
    document.addEventListener("keydown", onKey);
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b?.dataset.i) select(+b.dataset.i, true);
      else if (b) close();
    });
    select(0, true);
  });
}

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
  let training = null; // the task open in training mode (no generator)
  let toolSteps = 0; // training: toolbox presses on this task; the 2nd one adds the explanation
  const root = document.getElementById("editor");
  root.innerHTML = `
    <h2 id="ed-title"></h2><p id="ed-desc"></p>
    <label for="code">Код розв'язку (Python)</label>
    <textarea id="code" spellcheck="false" autocomplete="off"></textarea>
    <div class="row">
      <button id="ed-run" type="button">Запустити тести</button>
      <button id="ed-tool" type="button" disabled>Інструменти (0)</button>
      <button id="ed-reset" type="button" hidden>Скинути код</button>
      <button id="ed-close" type="button">Закрити (Esc / клік по карті)</button>
    </div>
    <div id="ed-hint" aria-live="polite"></div>
    <div id="result" aria-live="polite"></div>`;
  const $ = (id) => root.querySelector("#" + id);
  const ta = $("code"), result = $("result"), run = $("ed-run"), tool = $("ed-tool"), hint = $("ed-hint");

  const close = () => { if (!root.hidden) { root.hidden = true; onClose(); } };
  run.onclick = () => onRun(ta.value);
  $("ed-close").onclick = close;
  tool.onclick = () => training ? api.showHint(buggyLine(training), toolText(training, ++toolSteps > 1)) : onTool(); // training: free and unlimited, it is for learning
  const reset = $("ed-reset");
  reset.onclick = () => { ta.value = training.buggy; toolSteps = 0; ta.focus(); };
  const mode = (t) => { training = t; toolSteps = 0; root.classList.toggle("training", !!t); if (t) { tool.textContent = "Інструменти (∞)"; tool.disabled = false; } reset.hidden = !t; $("ed-close").textContent = t ? "До списку" : "Закрити (Esc / клік по карті)"; };
  root.addEventListener("keydown", (e) => {
    if (!training && e.target !== ta && /^(Key[WASD]|Arrow)/.test(e.code)) { close(); return; } // рух із кнопки панелі: закрити й пустити клавішу в гру
    e.stopPropagation(); // клавіші панелі не керують грою
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab" && e.target === ta) {
      e.preventDefault();
      ta.setRangeText("    ", ta.selectionStart, ta.selectionEnd, "end");
    }
  });

  const api = {
    openTraining(task) {
      mode(task); run.disabled = false; // a run from an earlier opening may have left it off
      $("ed-title").textContent = task.title;
      $("ed-desc").textContent = task.description;
      ta.value = task.buggy;
      result.textContent = ""; hint.textContent = "";
      root.hidden = false;
      ta.focus();
    },
    open(gen) {
      mode(null);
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
    showHint(n, text) {
      hint.textContent = text;
      const lines = ta.value.split("\n"), start = lines.slice(0, n - 1).join("\n").length + (n > 1 ? 1 : 0);
      ta.focus(); ta.setSelectionRange(start, start + (lines[n - 1] ?? "").length);
    },
    showReview: (task, prev) => { hint.textContent = reviewText(task, prev); }, // after a pass: what the bug was
    setRunEnabled: (b) => { run.disabled = !b; },
    isOpen: () => !root.hidden,
    hasFocus: () => !root.hidden && root.contains(document.activeElement), // a just-hidden panel may still hold focus
  };
  return api;
}

export function showQuiz(q) {
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } // shown shuffled; data-i keeps the real index
  const el = overlay(
    `<h2>Вікторина: <span class="t" role="timer"></span> с</h2><pre>${esc(q.code)}</pre><p>${esc(q.prompt)}</p>
     <div class="perks">${order.map((i) => `<button data-i="${i}">${esc(q.options[i])}</button>`).join("")}</div>`,
    "right"
  );
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.ok !== undefined) { el.remove(); return; }
    const ok = Number(b.dataset.i) === q.answer;
    finish(ok);
    if (ok) { el.remove(); return; }
    // wrong: the noise already went off; leave the right answer and why on screen for a moment
    el.querySelector(".box").innerHTML = `<h2>Неправильно</h2><pre>${esc(q.code)}</pre><p>Правильна відповідь: <b>${esc(q.options[q.answer])}</b></p><p>${esc(q.explain ?? "")}</p><div class="row"><button type="button" data-ok>Зрозуміло</button></div>`;
    setTimeout(() => el.remove(), 8000);
  });
  el.querySelector("button").focus();
  return { done, setLeft: (sec) => { el.querySelector(".t").textContent = sec; }, cancel: () => el.remove(), isOpen: () => el.isConnected };
}

// tutorial panel at the top: step N of M, what to do, skip / exit
export function showTutor(onSkip, onExit) {
  const el = document.createElement("div");
  el.className = "tutor";
  el.innerHTML = `<p class="tn"></p><p class="tt" role="status"></p><div class="row"><button type="button">Пропустити крок</button><button type="button">Вийти в меню</button></div>`;
  overlays().append(el);
  const [skip, exit] = el.querySelectorAll("button");
  skip.onclick = () => { skip.blur(); onSkip(); };
  exit.onclick = () => onExit();
  let last = "";
  return {
    set(n, total, text) { const k = n + text; if (k === last) return; last = k; el.querySelector(".tn").textContent = `Крок ${n} з ${total}`; el.querySelector(".tt").textContent = text; },
    remove: () => el.remove(),
  };
}

export function showTutorDone(onMenu) {
  const el = overlay(`<h2>Навчання пройдено</h2><p>Тепер спробуй справжній матч.</p><div class="row"><button type="button">Меню</button></div>`);
  const b = el.querySelector("button");
  b.onclick = () => { el.remove(); onMenu(); };
  b.focus();
}

export function showEnd(status, onRestart, onMenu, sum) {
  const won = status === "won";
  const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  const el = overlay(
    `<h2>${won ? "Ти втік!" : "Тебе спіймали"}</h2>${sum ? `<p>Час: ${mmss(sum.time)} · Генератори: ${sum.gens} з ${sum.need} · Ударів отримано: ${sum.hits}</p>` : ""}<div class="row"><button type="button">Грати знову</button><button type="button">Меню</button></div>`
  );
  const [again, menu] = el.querySelectorAll("button");
  again.onclick = () => { el.remove(); onRestart(); };
  menu.onclick = () => { el.remove(); onMenu(); };
  again.focus();
}
