import { lookup } from 'node:dns/promises';
import { get } from 'node:https';
import { BlockList, isIP } from 'node:net';

const agentName = 'Dayline';
const noSummary = /\bnosnippet\b|\bmax-snippet\s*:\s*0\b/iu;
const privateNetworks = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]
]) privateNetworks.addSubnet(address, prefix);

function publisherUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      isIP(url.hostname) || !url.hostname.includes('.') || url.hostname.endsWith('.')) {
    throw new Error('Publisher URL must be a public HTTPS host.');
  }
  url.hash = '';
  return url;
}

async function download(url, signal, limit, contentType) {
  publisherUrl(url);
  signal.throwIfAborted();
  const addresses = await Promise.race([
    lookup(url.hostname, { family: 4, all: true }),
    new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
  ]);
  if (!addresses.length || addresses.some(({ address }) => privateNetworks.check(address))) {
    throw new Error('Publisher host has a non-public address.');
  }
  const response = await new Promise((resolve, reject) => {
    get(url, {
      agent: false, family: 4, signal, headers: { 'User-Agent': agentName + '/1.0', Accept: contentType },
      // Keep TLS verification on the original hostname while pinning the checked address.
      lookup: (_hostname, options, callback) => {
        const [{ address }] = addresses;
        if (options.all) callback(null, [{ address, family: 4 }]);
        else callback(null, address, 4);
      }
    }, resolve).once('error', reject);
  });
  const status = response.statusCode;
  if (status !== 200) {
    const location = response.headers.location;
    response.destroy();
    return { status, location };
  }
  if (!response.headers['content-type']?.toLowerCase().includes(contentType) ||
      Number(response.headers['content-length']) > limit) {
    response.destroy();
    throw new Error('Unexpected publisher response.');
  }
  if (contentType === 'text/html' && (noSummary.test(response.headers['x-robots-tag'] ?? '') ||
      response.headers['tdm-reservation'] === '1')) {
    response.destroy();
    return { status: 403 };
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of response) {
    size += chunk.length;
    if (size > limit) throw new Error('Publisher response exceeded its size limit.');
    chunks.push(chunk);
  }
  return { status, body: Buffer.concat(chunks).toString('utf8') };
}

export async function extractPublisherSections(html, title) {
  const [{ parseHTML }, { Readability }] = await Promise.all([import('linkedom'), import('@mozilla/readability')]);
  const { document } = parseHTML(html);
  const robots = document.querySelector('meta[name="robots" i]')?.getAttribute('content') ?? '';
  if (noSummary.test(robots)) return null;
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    if (/"isAccessibleForFree"\s*:\s*(?:false|"false")\s*[,}]/iu.test(script.textContent)) return null;
  }
  for (const element of document.querySelectorAll('[hidden], [data-nosnippet]')) element.remove();
  const readable = new Readability(document, { maxElemsToParse: 24_000, charThreshold: 400 }).parse();
  if (!readable?.content) return null;
  const terms = value => new Set(value.toLowerCase().match(/\p{L}[\p{L}-]{3,}/gu) ?? []);
  const headline = terms(title);
  const readableTitle = terms(readable.title ?? '');
  if ([...headline].filter(word => readableTitle.has(word)).length < Math.min(2, headline.size)) return null;
  const { document: body } = parseHTML('<html><body>' + readable.content + '</body></html>');
  const paragraphs = [...body.querySelectorAll('p')].map(paragraph => paragraph.textContent.replace(/\s+/gu, ' ').trim())
    .filter(text => text.length >= 45 && !/^(?:advertisement|read more:|sign up for|subscribe to|related:)/iu.test(text));
  const content = [...new Set(paragraphs)].join('\n').slice(0, 20_000);
  if (content.split(/\s+/u).length < 120) return null;
  return content.split('\n').map(text => ({ text }));
}

export function createPublisherReader({ fetchPage = download } = {}) {
  const cache = new Map();
  const robotRules = new Map();

  async function allowed(url, signal) {
    if (!robotRules.has(url.origin)) {
      if (robotRules.size >= 64) robotRules.delete(robotRules.keys().next().value);
      const rulesUrl = new URL('/robots.txt', url);
      const job = (async () => {
        const [{ default: parseRobots }, response] = await Promise.all([
          import('robots-parser'), fetchPage(rulesUrl, signal, 512_000, 'text/plain')
        ]);
        if ([404, 410].includes(response.status)) return () => true;
        if (response.status !== 200) return () => false;
        const comments = response.body.split(/\r?\n/u).filter(line => line.startsWith('#')).join(' ');
        if (/\b(?:may not|must not|prohibited)\b.{0,250}\b(?:scrape|scraping|automated extraction|data gathering|text and data mining)\b/iu.test(comments)) {
          return () => false;
        }
        const rules = parseRobots(rulesUrl.href, response.body);
        return target => rules.isAllowed(target.href, agentName) !== false;
      })();
      job.catch(() => { if (robotRules.get(url.origin) === job) robotRules.delete(url.origin); });
      robotRules.set(url.origin, job);
    }
    const permits = await robotRules.get(url.origin);
    return permits(url);
  }

  async function read(article) {
    let url = publisherUrl(article.url);
    const signal = AbortSignal.timeout(7_000);
    for (let redirect = 0; redirect < 3; redirect += 1) {
      if (!await allowed(url, signal)) return null;
      const page = await fetchPage(url, signal, 2_500_000, 'text/html');
      if (page.status === 200) return extractPublisherSections(page.body, article.title);
      if (![301, 302, 303, 307, 308].includes(page.status) || !page.location) return null;
      url = publisherUrl(new URL(page.location, url));
    }
    return null;
  }

  return article => {
    if (article.demo || article.bodyStatus === 'full' || !article.url) return null;
    const existing = cache.get(article.url);
    if (existing && existing.expires > Date.now()) return existing.result;
    if (cache.size >= 96) cache.delete(cache.keys().next().value);
    const result = read(article).catch(() => null);
    const entry = { expires: Date.now() + 10 * 60_000, result };
    cache.set(article.url, entry);
    void result.then(sections => { if (!sections) entry.expires = Date.now() + 90_000; });
    return result;
  };
}
