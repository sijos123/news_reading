import { createHash } from 'node:crypto';
import { demoArticles } from './demo.js';

const providerCategories = { All: 'general', Tech: 'technology', Finance: 'business', Global: 'world', Sports: 'sports' };
export const categories = Object.keys(providerCategories);
export const articleId = /^[\w-]{1,80}$/;
const pageSize = 6;

export function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function normalizeArticle(item, category) {
  const url = safeUrl(item.url);
  if (!url || typeof item.title !== 'string' || !item.title.trim()) return null;
  const description = String(item.description ?? '').trim().slice(0, 1500);
  const text = String(item.content ?? '').replace(/\s*\[\+\d+ chars\]\s*$/u, '').trim().slice(0, 14000);
  const paragraphs = [...new Set([description, ...text.split(/\n+/).map(line => line.trim())])].filter(Boolean);
  const timestamp = Date.parse(item.publishedAt);
  return {
    id: createHash('sha256').update(url).digest('hex').slice(0, 32),
    title: item.title.trim().slice(0, 500),
    description,
    category: category === 'All' ? 'Global' : category,
    source: String(item.source?.name ?? new URL(url).hostname).slice(0, 120),
    image: safeUrl(item.image), url,
    publishedAt: Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null,
    sections: (paragraphs.length ? paragraphs : [item.title]).slice(0, 16).map((paragraph, index) => ({
      heading: index === 0 ? 'Article preview' : 'Section ' + (index + 1), text: paragraph
    })),
    demo: false
  };
}

export function createFeed({ key, request = fetch } = {}) {
  const articles = new Map(demoArticles.map(article => [article.id, article]));
  const pages = new Map();

  async function livePage(category, page) {
    const params = new URLSearchParams({ category: providerCategories[category], lang: 'en', max: String(pageSize), page: String(page), apikey: key });
    const response = await request('https://gnews.io/api/v4/top-headlines?' + params, { signal: AbortSignal.timeout(5500) });
    if (!response.ok) throw new Error('News provider HTTP ' + response.status);
    const payload = await response.json();
    if (!Array.isArray(payload.articles)) throw new Error('News provider returned an invalid feed');
    const items = payload.articles.map(item => normalizeArticle(item, category)).filter(Boolean);
    for (const article of items) articles.set(article.id, article);
    return { items, mode: 'live', nextPage: payload.articles.length && page < 20 && page * pageSize < Number(payload.totalArticles) ? page + 1 : null };
  }

  return {
    find: id => articles.get(id),
    async get(category, page, preferredMode) {
      let warning;
      if (key && preferredMode !== 'demo') {
        const cacheKey = category + '/' + page;
        let entry = pages.get(cacheKey);
        if (!entry || entry.expires < Date.now()) {
          entry = { expires: Date.now() + 300_000, result: livePage(category, page) };
          pages.set(cacheKey, entry);
        }
        try {
          return await entry.result;
        } catch {
          if (pages.get(cacheKey) === entry) pages.delete(cacheKey);
          if (preferredMode === 'live') throw Object.assign(new Error('The news provider is unavailable. Please retry.'), { status: 502 });
          warning = 'Live headlines are unavailable. Showing demo stories.';
        }
      }
      if (!key && preferredMode === 'live') throw Object.assign(new Error('Live news is unavailable.'), { status: 502 });
      const stories = category === 'All' ? demoArticles : demoArticles.filter(article => article.category === category);
      const start = (page - 1) * pageSize;
      return { items: stories.slice(start, start + pageSize), mode: 'demo', nextPage: start + pageSize < stories.length ? page + 1 : null, warning };
    }
  };
}
