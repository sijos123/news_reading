import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const output = new URL('.data/pages-dist/', root);
const assets = {
  'index.html': 'public/index.html',
  'styles.css': 'public/styles.css',
  'app.js': 'public/app.js',
  'api.js': 'scripts/pages-api.js',
  'demo.js': 'server/demo.js',
  'demo-context.js': 'server/demo-context.js',
  'insights.js': 'server/insights.js'
};

const sources = await Promise.all(Object.entries(assets).map(async ([filename, source]) => [
  filename, await readFile(new URL(source, root), 'utf8')
]));
const version = createHash('sha256').update(JSON.stringify(sources)).digest('hex').slice(0, 12);
await mkdir(output, { recursive: true });
await Promise.all([
  ...sources.map(([filename, source]) => {
    if (filename.endsWith('.js')) {
      source = source.replace(/from '(\.\/[^']+\.js)'/gu, "from '$1?v=" + version + "'");
    } else if (filename === 'index.html') {
      source = source.replace(/((?:href|src)="\.\/(?:app\.js|styles\.css))"/gu, '$1?v=' + version + '"');
    }
    return writeFile(new URL(filename, output), source);
  }),
  writeFile(new URL('.nojekyll', output), '')
]);
console.log('Public demo built in .data/pages-dist.');
