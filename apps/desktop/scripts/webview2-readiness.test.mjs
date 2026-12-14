import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { readProfileMarkers } from './webview2-readiness.mjs';

const root = 'test-profile';
const nested = join(root, 'EBWebView', 'DevToolsActivePort');
const direct = join(root, 'DevToolsActivePort');
const record = { port: 38123, pathname: '/devtools/browser/fixture-browser' };
const complete = `${record.port}\r\n${record.pathname}\r\n`;

function unavailable(code) {
  return Object.assign(new Error('Test marker unavailable'), { code });
}

test('a missing, then locked, then partially written marker becomes ready on a later sample', () => {
  const samples = [unavailable('ENOENT'), unavailable('EBUSY'), '38123\r\n', complete];
  const read = (path) => {
    if (path === direct) throw unavailable('ENOENT');
    assert.equal(path, nested);
    const next = samples.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  for (let n = 0; n < 3; n++) assert.deepEqual(readProfileMarkers(root, read), []);
  assert.deepEqual(readProfileMarkers(root, read), [record]);
});

test('a busy nested marker does not mask the alternate profile layout or real read errors', () => {
  const read = (path) => {
    if (path === nested) throw unavailable('EBUSY');
    assert.equal(path, direct);
    return complete;
  };
  assert.deepEqual(readProfileMarkers(root, read), [record]);
  assert.throws(
    () =>
      readProfileMarkers(root, () => {
        throw unavailable('EIO');
      }),
    { code: 'EIO' },
  );
});

test('only a complete local marker is a candidate for the existing live identity check', () => {
  for (const invalid of ['', '0', '65536', '1e3', '2.5', '-7']) {
    assert.deepEqual(
      readProfileMarkers(root, () => `${invalid}\n${record.pathname}`),
      [],
    );
  }
  for (const invalid of [
    '',
    '/',
    '/devtools/page/tab',
    `${record.pathname}?q=1`,
    `${record.pathname}\nextra`,
  ]) {
    assert.deepEqual(
      readProfileMarkers(root, () => `${record.port}\n${invalid}`),
      [],
    );
  }
  const second = { port: 38124, pathname: '/devtools/browser/other-fixture' };
  assert.deepEqual(
    readProfileMarkers(root, (path) => (path === nested ? complete : `${second.port}\n${second.pathname}`)),
    [record, second],
  );
});
