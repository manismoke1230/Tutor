// Folds dist-standalone/ (built with `vite build --mode standalone`) into one HTML file that
// opens straight from disk: the script and styles go inline, fonts are already data URLs.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'dist-standalone';
const outDir = 'standalone';
let html = readFileSync(join(dir, 'index.html'), 'utf8');
const assets = readdirSync(join(dir, 'assets'));

const jsName = assets.find((f) => f.endsWith('.js'));
const cssName = assets.find((f) => f.endsWith('.css'));
if (!jsName || !cssName || assets.filter((f) => f.endsWith('.js')).length !== 1) {
  throw new Error(`expected one .js and one .css in ${dir}/assets, found: ${assets.join(', ')}`);
}

// The woff fallbacks are only for very old browsers; every browser that runs Torque reads woff2.
const css = readFileSync(join(dir, 'assets', cssName), 'utf8').replace(/,\s*url\(data:font\/woff;base64,[^)]*\)\s*format\(["']?woff["']?\)/g, '');
// "</script" inside the code would end the inline script early.
const js = readFileSync(join(dir, 'assets', jsName), 'utf8').replace(/<\/script/gi, '<\\/script');

const scriptTag = new RegExp(`<script type="module" crossorigin src="\\./assets/${jsName.replace('.', '\\.')}"></script>`);
const linkTag = new RegExp(`<link rel="stylesheet" crossorigin href="\\./assets/${cssName.replace('.', '\\.')}">`);
if (!scriptTag.test(html) || !linkTag.test(html)) throw new Error('could not find the script or stylesheet tag in index.html');
html = html.replace(linkTag, () => `<style>${css}</style>`);
// The app script runs after the page has parsed, as a deferred module would.
html = html.replace(scriptTag, '');
html = html.replace('</body>', () => `<script type="module">${js}</script>\n</body>`);
if (/\.\/assets\//.test(html)) throw new Error('a ./assets/ reference is left in the page');

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'torque.html'), html);
console.log(`${outDir}/torque.html  ${(html.length / 1024 / 1024).toFixed(2)} MB`);
