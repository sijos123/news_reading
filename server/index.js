import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { articleId, categories, createFeed } from './feed.js';
import { openLibrary } from './library.js';
import { answerQuestion, keywords, summarize } from './insights.js';

const assetTypes = { '/': 'text/html', '/app.js': 'text/javascript', '/api.js': 'text/javascript', '/styles.css': 'text/css' };
const json = (response, value, status = 200) => response.writeHead(status, {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
}).end(JSON.stringify(value));

function readerId(request, response) {
  const existing = request.headers.cookie?.match(/(?:^|;\s*)reader=([a-f0-9-]{36})(?:;|$)/u)?.[1];
  if (existing) return existing;
  const id = randomUUID();
  const secure = request.socket.encrypted || process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
  response.setHeader('Set-Cookie', 'reader=' + id + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000' + secure);
  return id;
}

async function readQuestion(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 4096) {
      request.resume();
      throw Object.assign(new Error('Question request is too large.'), { status: 413 });
    }
    chunks.push(chunk);
  }
  let question;
  try {
    question = JSON.parse(Buffer.concat(chunks).toString('utf8'))?.question;
  } catch {
    // The same validation applies to an empty or malformed request body.
  }
  if (typeof question !== 'string' || !question.trim() || question.length > 240) {
    throw Object.assign(new Error('Enter a question between 1 and 240 characters.'), { status: 400 });
  }
  return question.trim();
}

export function createApp({
  feed = createFeed({ key: process.env.GNEWS_API_KEY, newsApiKey: process.env.NEWSAPI_API_KEY }),
  library
} = {}) {
  return createServer(async (request, response) => {
    try {
      const { pathname, searchParams } = new URL(request.url, 'http://localhost');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      if (request.method === 'GET' && pathname === '/api/feed') {
        const category = searchParams.get('category') ?? 'All';
        const page = Number(searchParams.get('page') ?? 1);
        const mode = searchParams.get('mode');
        if (!categories.includes(category) || !Number.isInteger(page) || page < 1 || page > 20 ||
            (mode && mode !== 'live' && mode !== 'demo')) {
          return json(response, { error: 'Invalid feed parameters.' }, 400);
        }
        return json(response, await feed.get(category, page, mode));
      }
      if (request.method === 'GET' && pathname === '/api/health') return json(response, { status: 'ok', storage: library?.mode ?? 'unavailable' });
      if (library && request.method === 'GET' && pathname === '/api/library') {
        return json(response, await library.get(readerId(request, response)));
      }
      const resource = pathname.match(/^\/api\/articles\/([^/]+)\/(summary|keywords|question|bookmark|history)$/u);
      if (library && resource && articleId.test(resource[1])) {
        const [, id, action] = resource;
        const isLibraryAction = action === 'bookmark' || action === 'history';
        const methods = isLibraryAction ? ['PUT', 'DELETE'] : [action === 'question' ? 'POST' : 'GET'];
        if (!methods.includes(request.method)) {
          return json(response, { error: 'Method not allowed.' }, 405);
        }
        if (isLibraryAction && ['cross-site', 'same-site'].includes(request.headers['sec-fetch-site'])) {
          return json(response, { error: 'Use the app to update your library.' }, 403);
        }
        const reader = readerId(request, response);
        let article = feed.find(id);
        if (!article) {
          const saved = await library.get(reader);
          article = [...saved.bookmarks, ...saved.history].find(entry => entry.article.id === id)?.article;
        }
        if (!article) return json(response, { error: 'This article is unavailable. Reload the feed and try again.' }, 404);
        if (action === 'summary') return json(response, { bullets: await summarize(article) });
        if (action === 'keywords') return json(response, { keywords: keywords(article) });
        if (action === 'question') return json(response, { result: answerQuestion(article, await readQuestion(request)) });
        await library.update(reader, action, article, request.method === 'PUT');
        return json(response, { ok: true });
      }
      if (request.method === 'GET' && Object.hasOwn(assetTypes, pathname)) {
        const asset = pathname === '/' ? 'index.html' : pathname.slice(1);
        const body = await readFile(new URL('../public/' + asset, import.meta.url));
        return response.writeHead(200, { 'Content-Type': assetTypes[pathname] + '; charset=utf-8' }).end(body);
      }
      return json(response, { error: 'Not found.' }, 404);
    } catch (error) {
      return json(response, { error: error.status ? error.message : 'The request could not be completed.' }, error.status || 500);
    }
  });
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST || '127.0.0.1';
  try {
    const library = await openLibrary();
    const server = createApp({ library }).listen(port, host, () => console.log('News Reading (' + library.mode + ') at http://' + host + ':' + port));
    const stop = () => server.close(() => library.close());
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  } catch {
    console.error('Storage could not start. Check .env, MongoDB availability, and package installation.');
    process.exitCode = 1;
  }
}
