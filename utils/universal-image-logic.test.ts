import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  IMAGE_RETRY_BACKOFF_MS,
  INITIAL_IMAGE_LOAD_STATE,
  MAX_IMAGE_RETRIES,
  advanceImageOnError,
  buildImageSourceChain,
  resolveImageSrc,
  withRetryParam,
} from './universal-image-logic.ts';
import type { ImageLoadState } from './universal-image-logic.ts';

const CHAIN = buildImageSourceChain(
  'https://pub.example.test/a.jpg',
  'https://pub.example.test/b.jpg',
  '/images/placeholder-carpet.svg',
);

function runFailures(chain: readonly string[], count: number): ImageLoadState | null {
  let state: ImageLoadState = INITIAL_IMAGE_LOAD_STATE;
  for (let i = 0; i < count; i += 1) {
    const step = advanceImageOnError(chain, state);
    if (!step) return null;
    state = step.next;
  }
  return state;
}

test('buildImageSourceChain keeps unique non-empty sources in order', () => {
  assert.deepEqual(
    buildImageSourceChain('https://a/1.jpg', 'https://a/1.jpg', '/placeholder.svg'),
    ['https://a/1.jpg', '/placeholder.svg'],
  );
  assert.deepEqual(buildImageSourceChain(null, undefined, '/placeholder.svg'), [
    '/placeholder.svg',
  ]);
  assert.deepEqual(buildImageSourceChain('', '  ', undefined), []);
});

test('bounded retry: at most 2 retries per source with backoff', () => {
  assert.equal(MAX_IMAGE_RETRIES, 2);
  assert.equal(IMAGE_RETRY_BACKOFF_MS.length, MAX_IMAGE_RETRIES);

  const first = advanceImageOnError(CHAIN, INITIAL_IMAGE_LOAD_STATE);
  assert.ok(first);
  assert.equal(first.next.sourceIndex, 0);
  assert.equal(first.next.retryCount, 1);
  assert.equal(first.delayMs, 300);

  const second = advanceImageOnError(CHAIN, first.next);
  assert.ok(second);
  assert.equal(second.next.retryCount, 2);
  assert.equal(second.delayMs, 900);

  const afterRetries = advanceImageOnError(CHAIN, second.next);
  assert.ok(afterRetries);
  assert.equal(afterRetries.next.sourceIndex, 1);
  assert.equal(afterRetries.next.retryCount, 0);
  assert.equal(afterRetries.delayMs, 0);
});

test('fallback chain advances to fallback then placeholder, then terminates with no endless loop', () => {
  const steps = MAX_IMAGE_RETRIES + 1; // retries + final failure of a source
  assert.deepEqual(runFailures(CHAIN, steps), {
    sourceIndex: 1,
    retryCount: 0,
    loaded: false,
    failed: false,
  });
  assert.deepEqual(runFailures(CHAIN, steps * 2), {
    sourceIndex: 2,
    retryCount: 0,
    loaded: false,
    failed: false,
  });
  assert.equal(runFailures(CHAIN, steps * 3), null);
  assert.equal(runFailures(CHAIN, 1000), null);
});

test('retry query produces a distinct URL without breaking hash or data URIs', () => {
  assert.equal(withRetryParam('https://x.test/a.jpg', 0), 'https://x.test/a.jpg');
  assert.equal(
    withRetryParam('https://x.test/a.jpg', 1),
    'https://x.test/a.jpg?__retry=1',
  );
  assert.equal(
    withRetryParam('https://x.test/a.jpg?w=480', 2),
    'https://x.test/a.jpg?w=480&__retry=2',
  );
  assert.equal(
    withRetryParam('/images/a.jpg#frag', 1),
    '/images/a.jpg?__retry=1#frag',
  );
  assert.equal(withRetryParam('data:image/png;base64,AAA', 1), 'data:image/png;base64,AAA');

  assert.equal(
    resolveImageSrc(CHAIN, { ...INITIAL_IMAGE_LOAD_STATE, retryCount: 1 }),
    'https://pub.example.test/a.jpg?__retry=1',
  );
});

test('independent image states do not affect each other', () => {
  const failing = runFailures(CHAIN, 3);
  const healthy = INITIAL_IMAGE_LOAD_STATE;
  assert.ok(failing);
  assert.equal(failing.sourceIndex, 1);
  assert.equal(healthy.sourceIndex, 0);
  assert.equal(healthy.retryCount, 0);
  assert.equal(resolveImageSrc(CHAIN, healthy), CHAIN[0]);
});
