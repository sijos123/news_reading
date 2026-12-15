import { createHash } from 'node:crypto';
import { demoArticles } from './demo.js';

const providerCategories = { All: 'general', Tech: 'technology', Finance: 'business', Global: 'world', Sports: 'sports' };
export const categories = Object.keys(providerCategories);
export const articleId = /^[\w-]{1,80}$/;
const pageSize = 6;
const bodyLimit = 20_000;
const truncationNotice = /\s*\[\+\d+ chars\]\s*$/iu;

export function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function normalizeArticle(item, category, { excerptOnly = false } = {}) {
  if (!item || typeof item !== 'object') return null;
  const url = safeUrl(item.url);
  if (!url || typeof item.title !== 'string' || !item.title.trim() || item.title.trim() === '[Removed]') return null;
  const description = String(item.description ?? '').trim().slice(0, 1500);
  const raw = String(item.content ?? '').trim();
  const text = raw.replace(truncationNotice, '').trim();
  const paragraphs = text.slice(0, bodyLimit).split(/\r?\n+/u).map(line => line.trim()).filter(Boolean);
  const preview = excerptOnly || !text || truncationNotice.test(raw) || text.length > bodyLimit || /…$/u.test(text);
  const comparable = value => value.toLowerCase().replace(/\s+/gu, ' ').replace(/[. …]+$/u, '');
  const intro = comparable(description);
  if (intro && !paragraphs.some(paragraph => comparable(paragraph).startsWith(intro))) {
    if (paragraphs.length && intro.startsWith(comparable(paragraphs[0]))) paragraphs[0] = description;
    else paragraphs.unshift(description);
  }
  if (paragraphs.length > 120) paragraphs.push(paragraphs.splice(119).join(' '));
  const timestamp = Date.parse(item.publishedAt);
  return {
    id: createHash('sha256').update(url).digest('hex').slice(0, 32),
    title: item.title.trim().slice(0, 500),
    description,
    category: category === 'All' ? 'News' : category,
    source: String(item.source?.name ?? new URL(url).hostname).slice(0, 120),
    image: safeUrl(item.image ?? item.urlToImage), url,
    publishedAt: Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null,
    sections: [...new Set(paragraphs.length ? paragraphs : [item.title])].map((paragraph, index) => ({
      heading: 'Passage ' + (index + 1), text: paragraph
    })),
    bodyStatus: preview ? 'preview' : 'full',
    demo: false
  };
}

export function createFeed({ key, newsApiKey, request = fetch } = {}) {
  const articles = new Map(demoArticles.map(article => [article.id, article]));
  const pages = new Map();
  const useNewsApi = !key && Boolean(newsApiKey);
  const providerKey = key || newsApiKey;

  async function livePage(category, page) {
    const gnews = 'https://gnews.io/api/v4/top-headlines';
    const newsApi = 'https://newsapi.org/v2/';
    const world = useNewsApi && category === 'Global';
    const url = new URL(useNewsApi ? newsApi + (world ? 'everything' : 'top-headlines') : gnews);
    url.search = new URLSearchParams(useNewsApi ? {
      ...(world ? {
        q: 'diplomacy OR "foreign policy" OR "global summit" OR "world news"',
        searchIn: 'title,description', language: 'en', sortBy: 'publishedAt'
      } : { country: 'us', category: providerCategories[category] }),
      pageSize: String(pageSize), page: String(page)
    } : {
      category: providerCategories[category], lang: 'en', max: String(pageSize), page: String(page),
      nullable: 'description,content,image'
    });
    const response = await request(url, {
      headers: { 'X-Api-Key': providerKey, 'User-Agent': 'Dayline/1.0' },
      signal: AbortSignal.timeout(5500),
      redirect: 'error'
    });
    if (!response.ok) throw new Error('News provider HTTP ' + response.status);
    const payload = await response.json();
    if (!Array.isArray(payload.articles)) throw new Error('News provider returned an invalid feed');
    const items = payload.articles.map(item => normalizeArticle(item, category, { excerptOnly: useNewsApi })).filter(Boolean);
    for (const article of items) articles.set(article.id, article);
    const total = useNewsApi ? Math.min(Number(payload.totalResults), 96) : Number(payload.totalArticles);
    const nextPage = payload.articles.length && page < 20 && page * pageSize < total ? page + 1 : null;
    return { items, mode: 'live', nextPage };
  }

  return {
    find: id => articles.get(id),
    async get(category, page, preferredMode) {
      let warning;
      if (providerKey && preferredMode !== 'demo') {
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
      if (!providerKey && preferredMode === 'live') throw Object.assign(new Error('Live news is unavailable.'), { status: 502 });
      const stories = category === 'All' ? demoArticles : demoArticles.filter(article => article.category === category);
      const start = (page - 1) * pageSize;
      return { items: stories.slice(start, start + pageSize), mode: 'demo', nextPage: start + pageSize < stories.length ? page + 1 : null, warning };
    }
  };
}
