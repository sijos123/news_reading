import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createFeed } from '../server/feed.js';
import { createApp } from '../server/index.js';

test('feed serves distinct pages, validates parameters and filters categories', async t => {
  const server = createApp({ feed: createFeed() }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const get = async query => (await fetch(base + '/api/feed?' + query)).json();
  const first = await get('category=Tech');
  assert.equal(first.items.length, 6);
  assert.ok(first.items.every(item => item.category === 'Tech'));
  const next = await get('category=Tech&page=' + first.nextPage + '&mode=demo');
  assert.equal(next.items.length, 1);
  assert.equal(next.nextPage, null);
  assert.ok(!first.items.some(item => item.id === next.items[0].id));
  assert.equal((await fetch(base + '/api/feed?page=-1')).status, 400);
  assert.equal((await fetch(base)).status, 200);
});

test('GNews mapping, category, caching and fallback', async () => {
  let calls = 0;
  const feed = createFeed({ key: 'test', request: async input => {
    calls += 1;
    const url = new URL(input);
    assert.equal(url.searchParams.get('category'), 'business');
    assert.equal(url.searchParams.get('apikey'), 'test');
    return Response.json({ totalArticles: 20, articles: [
      { title: 'Test story', url: 'https://example.com/story', image: 'javascript:alert(1)', content: 'Article body. [+28 chars]', source: { name: 'Test Publisher' } }
    ] });
  } });
  const page = await feed.get('Finance', 1);
  assert.equal(page.mode, 'live');
  assert.equal(page.nextPage, 2);
  assert.equal(page.items[0].image, null);
  assert.equal(page.items[0].sections[0].text, 'Article body.');
  assert.equal((await feed.get('Finance', 1)).items[0].id, page.items[0].id);
  assert.equal(calls, 1);
  const offline = createFeed({ key: 'test', request: async () => new Response(null, { status: 429 }) });
  assert.equal((await offline.get('Tech', 1)).mode, 'demo');
  await assert.rejects(offline.get('Tech', 2, 'live'), { status: 502 });
});
