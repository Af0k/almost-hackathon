// Module worker: Pyodide 314+ refuses to run in classic workers.
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs";

const ready = (async () => {
  const pyodide = await loadPyodide();
  const harness = await (await fetch(new URL("./harness.py", self.location))).text();
  pyodide.runPython(harness);
  return (code, fnName, tests) => pyodide.globals.get("run_tests")(code, fnName, pyodide.toPy(tests));
})();

ready.then(
  () => postMessage({ type: "ready" }),
  (err) => postMessage({ type: "load-error", message: String(err) }),
);

self.onmessage = async (e) => {
  const { type, id, code, fnName, tests } = e.data;
  if (type !== "run") return;
  const runTests = await ready;
  const pyResult = runTests(code, fnName, tests);
  const result = pyResult.toJs({ dict_converter: Object.fromEntries });
  pyResult.destroy();
  postMessage({ type: "result", id, result });
};
