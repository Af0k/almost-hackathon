import sys
sys.path.insert(0, "src")
from harness import run_tests
T = [{"args": "([1, 2, 3],)", "expected": "6"}, {"args": "([],)", "expected": "0"}]
ok = "def total(xs):\n    return sum(xs)\n"
assert run_tests(ok, "total", T) == {"passed": 2, "total": 2, "first_fail": None, "error": None}
bad = "def total(xs):\n    return sum(xs[1:])\n"
r = run_tests(bad, "total", T)
assert r["passed"] == 1 and r["first_fail"] == {"args": "([1, 2, 3],)", "expected": "6", "actual": "5"}
r = run_tests("def total(xs) return 1", "total", T)          # синтаксична помилка
assert r["passed"] == 0 and r["error"].startswith("SyntaxError")
r = run_tests("def other(xs):\n    return 0\n", "total", T)   # функцію перейменовано
assert r["passed"] == 0 and r["error"] == "Функцію total не знайдено"
r = run_tests("def total(xs):\n    return xs[10]\n", "total", T)  # виняток у тесті
assert r["passed"] == 0 and r["first_fail"]["actual"].startswith("IndexError")
print("ok")
r = run_tests("raise SystemExit", "total", T)
assert r["passed"] == 0 and r["error"].startswith("SystemExit")
r = run_tests("def total(xs):\n    exit()\n", "total", T)
assert r["passed"] == 0 and r["first_fail"]["actual"].startswith("SystemExit")
print("ok2")
