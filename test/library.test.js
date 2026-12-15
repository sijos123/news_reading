import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../server/index.js';
import { createFeed } from '../server/feed.js';
import { openLibrary } from '../server/library.js';

test('reader actions and insights work, isolate sessions and persist across restarts', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'news-reading-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const feed = createFeed();
  const library = await openLibrary({ uri: '', directory });
  const server = createApp({ feed, library }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const id = 'demo-global-1';
  const route = '/api/articles/' + id + '/';
  const start = await fetch(base + '/api/library');
  assert.deepEqual(await start.json(), { bookmarks: [], history: [] });
  const cookie = start.headers.get('set-cookie').split(';')[0];
  const read = async endpoint => (await fetch(base + endpoint, { headers: { Cookie: cookie } })).json();
  const mutate = (kind, method) => fetch(base + route + kind, { method, headers: { Cookie: cookie } });
  const insight = await read(route + 'summary');
  assert.equal(insight.bullets.length, 3);
  assert.match(insight.bullets[0], /rail/);
  const terms = await read(route + 'keywords');
  assert.deepEqual(terms.keywords[1], { label: 'Street lighting', section: 1 });
  const ask = async question => fetch(base + route + 'question', {
    method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ question })
  });
  const answer = await (await ask('What does the article say about street lighting?')).json();
  assert.equal(answer.result.section, 1);
  assert.match(answer.result.answer, /lighting/);
  assert.deepEqual(await (await ask('How many volcanoes are on Mars?')).json(), { result: null });
  assert.equal((await ask('')).status, 400);
  assert.equal((await ask('a'.repeat(241))).status, 400);
  assert.equal((await ask('a'.repeat(5000))).status, 413);
  const updates = await Promise.all([mutate('bookmark', 'PUT'), mutate('history', 'PUT'), mutate('history', 'PUT')]);
  assert.ok(updates.every(response => response.ok));
  const state = await read('/api/library');
  assert.equal(state.bookmarks.length, 1);
  assert.equal(state.history.length, 1);
  const other = await fetch(base + '/api/library');
  assert.deepEqual(await other.json(), { bookmarks: [], history: [] });
  const restartedLibrary = await openLibrary({ uri: '', directory });
  assert.deepEqual(await restartedLibrary.get(cookie.slice('reader='.length)), state);
  assert.equal((await mutate('bookmark', 'DELETE')).status, 200);
  assert.equal((await read('/api/library')).bookmarks.length, 0);
});

test('MongoDB keeps concurrent updates and survives reconnecting', { skip: !process.env.MONGODB_TEST_URI }, async t => {
  const uri = process.env.MONGODB_TEST_URI;
  const name = 'news_reading_integration';
  const reader = randomUUID();
  const article = createFeed().find('demo-tech-1');
  const first = await openLibrary({ uri, name });
  let second;
  t.after(async () => {
    const active = second ?? first;
    await Promise.allSettled([
      active.update(reader, 'bookmark', article, false),
      active.update(reader, 'history', article, false)
    ]);
    await active.close();
  });
  await Promise.all([
    first.update(reader, 'bookmark', article, true),
    first.update(reader, 'history', article, true),
    first.update(reader, 'history', article, true)
  ]);
  await first.close();
  second = await openLibrary({ uri, name });
  const record = await second.get(reader);
  assert.deepEqual(record.bookmarks.map(entry => entry.article.id), [article.id]);
  assert.deepEqual(record.history.map(entry => entry.article.id), [article.id]);
  assert.deepEqual(await second.get(randomUUID()), { bookmarks: [], history: [] });
  await second.update(reader, 'bookmark', article, false);
  assert.deepEqual((await second.get(reader)).bookmarks, []);
});
