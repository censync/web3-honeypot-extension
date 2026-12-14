import { test } from 'node:test';
import assert from 'node:assert/strict';

import { AsyncQueue } from '../src/common/util/AsyncQueue';

test('AsyncQueue runs operations strictly sequentially', async () => {
  const queue = new AsyncQueue();
  const log: string[] = [];
  const op = (label: string) => (): Promise<void> =>
    new Promise<void>((resolve) => {
      log.push(`${label}:start`);
      queueMicrotask(() => {
        log.push(`${label}:end`);
        resolve();
      });
    });

  await Promise.all([queue.run(op('a')), queue.run(op('b'))]);
  assert.deepEqual(log, ['a:start', 'a:end', 'b:start', 'b:end']);
});

test('AsyncQueue returns each result and is not wedged by a rejection', async () => {
  const queue = new AsyncQueue();
  await assert.rejects(queue.run(() => Promise.reject(new Error('boom'))));
  assert.equal(await queue.run(() => Promise.resolve(42)), 42);
});
