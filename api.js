import { demoArticles } from './demo.js?v=3e86cdfe8240';
import { answerQuestion, keywords, summarize } from './insights.js?v=3e86cdfe8240';

const key = 'news-reading-public-library';
const pageSize = 6;
let library = { bookmarks: [], history: [] };
try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(stored?.bookmarks) && Array.isArray(stored?.history)) library = stored;
} catch {
  // Browsers that block storage keep the library for the current visit.
}

export async function api(path, options = {}) {
  options.signal?.throwIfAborted();
  const { pathname, searchParams } = new URL(path, 'https://demo.invalid');
  if (pathname === '/api/feed') {
    const category = searchParams.get('category');
    const page = Number(searchParams.get('page') || 1);
    const stories = category === 'All' ? demoArticles : demoArticles.filter(article => article.category === category);
    const end = page * pageSize;
    return { items: stories.slice(end - pageSize, end), mode: 'demo', nextPage: end < stories.length ? page + 1 : null };
  }
  if (pathname === '/api/library') return structuredClone(library);
  const match = pathname.match(/^\/api\/articles\/([^/]+)\/(summary|keywords|question|bookmark|history)$/u);
  const article = match && demoArticles.find(story => story.id === match[1]);
  if (!article) throw new Error('This demo article is unavailable.');
  const operation = match[2];
  if (operation === 'summary') return { bullets: summarize(article), basedOn: 'article' };
  if (operation === 'keywords') return { keywords: keywords(article) };
  if (operation === 'question') {
    const question = JSON.parse(options.body).question;
    return { result: answerQuestion(article, question) };
  }
  const field = operation === 'bookmark' ? 'bookmarks' : 'history';
  const entries = library[field].filter(entry => entry.article.id !== article.id);
  library[field] = options.method === 'DELETE' ? entries : [{ article, at: new Date().toISOString() }, ...entries].slice(0, 100);
  try {
    localStorage.setItem(key, JSON.stringify(library));
  } catch {
    // The in-memory library remains available for this visit.
  }
  return { ok: true };
}
