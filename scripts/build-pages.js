import { copyFile, mkdir, writeFile } from 'node:fs/promises';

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

await mkdir(output, { recursive: true });
await Promise.all([
  ...Object.entries(assets).map(([filename, source]) =>
    copyFile(new URL(source, root), new URL(filename, output))
  ),
  writeFile(new URL('.nojekyll', output), '')
]);
console.log('Public demo built in .data/pages-dist.');
