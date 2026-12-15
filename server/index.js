import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { categories, createFeed } from './feed.js';

const assetTypes = { '/': 'text/html', '/app.js': 'text/javascript', '/styles.css': 'text/css' };
const json = (response, value, status = 200) => response.writeHead(status, {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
}).end(JSON.stringify(value));

export function createApp({ feed = createFeed({ key: process.env.GNEWS_API_KEY }) } = {}) {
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
      if (request.method === 'GET' && pathname === '/api/health') return json(response, { status: 'ok' });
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
  createApp().listen(port, host, () => console.log('News Reading at http://' + host + ':' + port));
}
