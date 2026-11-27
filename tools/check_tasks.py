import json, sys
sys.path.insert(0, "src")
from harness import run_tests

s = open("data/tasks.js", encoding="utf-8").read()
tasks = json.loads(s[s.index("=") + 1:s.rindex(";")])
errs, ids = [], set()
for t in tasks:
    i = t["id"]
    if i in ids:
        errs.append(i + ": дублікат id")
    ids.add(i)
    r = run_tests(t["solution"], t["fnName"], t["tests"])
    if r["passed"] != r["total"] or r["error"]:
        errs.append(i + ": solution не проходить тести " + str(r))
    r = run_tests(t["buggy"], t["fnName"], t["tests"])
    if r["error"] and r["error"].startswith("SyntaxError"):
        errs.append(i + ": buggy має синтаксичну помилку")
    elif r["passed"] == r["total"] and not r["error"]:
        errs.append(i + ": buggy проходить усі тести")
if errs:
    print("\n".join(errs))
    sys.exit(1)
print(len(tasks), "tasks ok")
