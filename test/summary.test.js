import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../server/index.js';
import { summarize } from '../server/insights.js';
import { createPublisherReader } from '../server/publisher.js';

const paragraphs = [
  'The city will extend its busiest rail routes by two hours on Friday and Saturday evenings starting in June. Transit planners announced that the later trains will initially serve the downtown stations where weekend passengers are most likely to connect with buses.',
  'A survey found that hospital and restaurant staff routinely waited nearly an hour between the last bus and their train. The agency has changed three bus departure times so that workers can make those transfers without a long wait.',
  'The pilot will cost the city approximately three million dollars in its first year. The transportation department has separated the extra electricity costs from grants that will pay for station staffing and new passenger information displays.',
  'Passenger counts and missed connections will determine whether the agency expands the pilot to suburbs next year. A public report in March will compare weekday and weekend ridership and explain which stations would need additional maintenance before receiving later service.'
];
const title = 'City transit expands after midnight';
const page = metadata => '<!doctype html><html><head><title>' + title + '</title>' + metadata +
  '</head><body><article><h1>' + title + '</h1>' + paragraphs.map(paragraph => '<p>' + paragraph + '</p>').join('') +
  '</article></body></html>';
const article = { title, url: 'https://publisher.example/news/transit', bodyStatus: 'preview', sections: [{ text: paragraphs[0].split('. ')[0] + '.' }] };

test('summaries select distinct complete points from the body without metadata padding', () => {
  const expanded = { ...article, sections: [
    { text: paragraphs[0] }, { text: paragraphs[0] },
    { text: paragraphs[1] }, { text: paragraphs[2] }, { text: paragraphs[3] }
  ] };
  const bullets = summarize(expanded);
  assert.equal(bullets.length, 3);
  assert.ok(bullets.some(bullet => /Friday and Saturday/u.test(bullet)));
  assert.ok(bullets.some(bullet => /three million|next year/u.test(bullet)));
  assert.ok(bullets.every(bullet => paragraphs.some(paragraph => paragraph.includes(bullet))));
  assert.equal(summarize(article).length, 1);
  assert.deepEqual(summarize({ ...article, sections: [{ text: title }] }), []);
});

test('summary endpoint uses the publisher text and falls back to explicitly labeled preview bullets', async t => {
  let publish = true;
  const server = createApp({
    feed: { find: () => article },
    library: {},
    readPublisher: async () => publish ? paragraphs.map(text => ({ text })) : null
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/api/articles/test/summary';
  const full = await (await fetch(endpoint)).json();
  assert.equal(full.basedOn, 'publisher');
  assert.equal(full.bullets.length, 3);
  assert.ok(full.bullets.some(bullet => /three million|next year/u.test(bullet)));
  publish = false;
  assert.deepEqual(await (await fetch(endpoint)).json(), { basedOn: 'preview', bullets: summarize(article) });
  const paste = async text => fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text })
  });
  const supplied = await (await paste(paragraphs.join('\n\n'))).json();
  assert.equal(supplied.basedOn, 'provided');
  assert.deepEqual(supplied.bullets, full.bullets);
  assert.equal((await paste(' ')).status, 400);
  assert.equal((await paste('a'.repeat(20_001))).status, 400);
});

test('publisher extraction reads article paragraphs once and respects access signals', async () => {
  let pageRequests = 0;
  const reader = createPublisherReader({ fetchPage: async url => {
    if (url.pathname === '/robots.txt') return { status: 200, body: 'User-agent: *\nDisallow: /closed' };
    pageRequests += 1;
    if (url.pathname === '/private-redirect') return { status: 302, location: 'https://127.0.0.1/internal' };
    const metadata = url.pathname === '/paywall'
      ? '<script type="application/ld+json">{"isAccessibleForFree":false}</script>'
      : url.pathname === '/no-summary' ? '<meta name="robots" content="nosnippet">' : '';
    return { status: 200, body: page(metadata) };
  } });
  const [first, second] = await Promise.all([reader(article), reader(article)]);
  assert.equal(pageRequests, 1);
  assert.deepEqual(first, paragraphs.map(text => ({ text })));
  assert.deepEqual(second, first);
  for (const pathname of ['/closed/path', '/paywall', '/no-summary', '/private-redirect']) {
    assert.equal(await reader({ ...article, url: 'https://publisher.example' + pathname }), null);
  }
  assert.equal(pageRequests, 4);
});
