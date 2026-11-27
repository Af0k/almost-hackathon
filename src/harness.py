import ast


def run_tests(code, fn_name, tests):
    res = {"passed": 0, "total": len(tests), "first_fail": None, "error": None}
    ns = {}
    try:
        exec(compile(code, "<task>", "exec"), ns)
    except SyntaxError as e:
        res["error"] = "SyntaxError: " + str(e)
        return res
    except BaseException as e:  # SystemExit/KeyboardInterrupt from user code must not kill the worker
        res["error"] = type(e).__name__ + ": " + str(e)
        return res
    fn = ns.get(fn_name)
    if not callable(fn):
        res["error"] = "Функцію " + fn_name + " не знайдено"
        return res
    for t in tests:
        try:
            actual = fn(*ast.literal_eval(t["args"]))
            ok = actual == ast.literal_eval(t["expected"])
            shown = repr(actual)
        except BaseException as e:
            ok, shown = False, type(e).__name__ + ": " + str(e)
        if ok:
            res["passed"] += 1
        elif res["first_fail"] is None:
            res["first_fail"] = {"args": t["args"], "expected": t["expected"], "actual": shown}
    return res
