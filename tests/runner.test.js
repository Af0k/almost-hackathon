import test from 'node:test';
import assert from 'node:assert/strict';
import { createRunner } from '../src/runner.js';

const task = { fnName: 'f', tests: [{ args: [1], expected: 1 }] };

function fakeFactory(behavior) {
  const workers = [];
  const makeWorker = () => {
    const w = {
      sent: [], terminated: false, onmessage: null,
      postMessage(m) { this.sent.push(m); behavior?.(this, m); },
      terminate() { this.terminated = true; },
    };
    workers.push(w);
    setTimeout(() => w.onmessage?.({ data: { type: 'ready' } }), 0);
    return w;
  };
  return { workers, makeWorker };
}

test('result is converted from first_fail to firstFail', async () => {
  const { makeWorker } = fakeFactory((w, m) => w.onmessage({ data: { type: 'result', id: m.id,
    result: { passed: 0, total: 1, first_fail: { args: [1], expected: 1, actual: 2 }, error: null } } }));
  const r = createRunner({ makeWorker, timeoutMs: 50 });
  await r.ready;
  const res = await r.run('code', task);
  assert.deepEqual(res, { passed: 0, total: 1, firstFail: { args: [1], expected: 1, actual: 2 }, error: null, timeout: false });
});

test('timeout terminates worker and spawns a new one', async () => {
  const { workers, makeWorker } = fakeFactory();
  const r = createRunner({ makeWorker, timeoutMs: 50 });
  await r.ready;
  const res = await r.run('while True: pass', task);
  assert.equal(res.timeout, true);
  assert.equal(res.passed, 0);
  assert.equal(res.error, 'Час вийшов (нескінченний цикл?)');
  assert.equal(workers[0].terminated, true);
  assert.equal(workers.length, 2);
});

test('load-error rejects ready', async () => {
  const makeWorker = () => {
    const w = { postMessage() {}, terminate() {}, onmessage: null };
    setTimeout(() => w.onmessage({ data: { type: 'load-error', message: 'boom' } }), 0);
    return w;
  };
  const r = createRunner({ makeWorker, timeoutMs: 50 });
  await assert.rejects(r.ready, /boom/);
});

test('worker script error (e.g. importScripts fails) rejects ready instead of hanging', async () => {
  const makeWorker = () => {
    const w = { postMessage() {}, terminate() {}, onmessage: null, onerror: null };
    setTimeout(() => w.onerror({ message: 'NetworkError: importScripts failed' }), 0);
    return w;
  };
  const r = createRunner({ makeWorker, timeoutMs: 50 });
  await assert.rejects(r.ready, /importScripts failed/);
});

test('second run while one is pending returns null and is not queued', async () => {
  const { workers, makeWorker } = fakeFactory();
  const r = createRunner({ makeWorker, timeoutMs: 50 });
  await r.ready;
  const p1 = r.run('a', task);
  assert.equal(r.busy(), true);
  assert.equal(await r.run('b', task), null);
  assert.equal(workers[0].sent.length, 1);
  assert.equal((await p1).timeout, true);
  assert.equal(r.busy(), false);
});
