import contextlib, io, json, sys
sys.path.insert(0, "src")
from harness import run_tests

def load(path):
    s = open(path, encoding="utf-8").read()
    return json.loads(s[s.index("=") + 1:s.rindex(";")])

tasks = load("data/tasks.js")
questions = load("data/questions.js")
errs, ids = [], set()
if len(tasks) < 20:
    errs.append("задач менше 20: " + str(len(tasks)))
for lv in (1, 2, 3):
    n = sum(1 for t in tasks if t["level"] == lv)
    if n < 6:
        errs.append("рівень %d: лише %d задач (треба ≥ 6)" % (lv, n))
for t in tasks:
    i = t["id"]
    if i in ids:
        errs.append(i + ": дублікат id")
    ids.add(i)
    if len(t["tests"]) < 3:
        errs.append(i + ": менше 3 тестів")
    r = run_tests(t["solution"], t["fnName"], t["tests"])
    if r["passed"] != r["total"] or r["error"]:
        errs.append(i + ": solution не проходить тести " + str(r))
    r = run_tests(t["buggy"], t["fnName"], t["tests"])
    if r["error"] and r["error"].startswith("SyntaxError"):
        errs.append(i + ": buggy має синтаксичну помилку")
    elif r["passed"] == r["total"] and not r["error"]:
        errs.append(i + ": buggy проходить усі тести")
if len(questions) < 20:
    errs.append("питань менше 20: " + str(len(questions)))
qids = set()
for q in questions:
    i = q["id"]
    if i in qids:
        errs.append(i + ": дублікат id питання")
    qids.add(i)
    o = q["options"]
    if len(set(o)) != len(o):
        errs.append(i + ": однакові варіанти")
    if not 0 <= q["answer"] < len(o):
        errs.append(i + ": answer поза межами")
        continue
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf):
            exec(q["code"], {})
        out = buf.getvalue().strip()
    except Exception:
        out = "Помилка"
    if out != o[q["answer"]]:
        errs.append("%s: код дає %r, а відповідь %r" % (i, out, o[q["answer"]]))
if errs:
    print("\n".join(errs))
    sys.exit(1)
print(len(tasks), "tasks ok,", len(questions), "questions ok")
