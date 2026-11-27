import { CONFIG } from './config.js';

export function createRunner({ makeWorker, timeoutMs = CONFIG.RUN_TIMEOUT_MS }) {
  let worker, workerReady, nextId = 0;

  function spawn() {
    worker = makeWorker();
    const w = worker;
    workerReady = new Promise((resolve, reject) => {
      w.onmessage = (e) => {
        if (e.data.type === 'ready') resolve();
        else if (e.data.type === 'load-error') reject(new Error(e.data.message));
      };
      w.onerror = (e) => reject(new Error(e.message || 'Python worker failed to start'));
    });
    workerReady.catch(() => {}); // rejection is surfaced via ready/run, not as unhandled
  }
  spawn();
  const ready = workerReady;

  const toResult = (r) => ({
    passed: r.passed, total: r.total, firstFail: r.first_fail ?? null, error: r.error ?? null, timeout: false,
  });

  function runOnce(code, task) {
    return workerReady.then(() => new Promise((resolve) => {
      const w = worker, id = nextId++;
      const timer = setTimeout(() => {
        w.terminate();
        spawn();
        resolve({ passed: 0, total: task.tests.length, firstFail: null, error: 'Час вийшов (нескінченний цикл?)', timeout: true });
      }, timeoutMs);
      w.onmessage = (e) => {
        if (e.data.type !== 'result' || e.data.id !== id) return;
        clearTimeout(timer);
        resolve(toResult(e.data.result));
      };
      w.postMessage({ type: 'run', id, code, fnName: task.fnName, tests: task.tests });
    }));
  }

  let pending = false;
  function run(code, task) {
    if (pending) return Promise.resolve(null); // one run at a time, no queue
    pending = true;
    return runOnce(code, task).finally(() => { pending = false; });
  }

  return { ready, run, busy: () => pending };
}
