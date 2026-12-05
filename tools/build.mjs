// 把 dev.html + 样式 + 全部模块打成一个可以直接双击打开的 index.html。
// 入口是外壳（封面与菜单）src/shell/boot.js，对局入口 src/app/main.js 由它按需载入，一起打进同一个文件。
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const LINK = /<link rel="stylesheet" href="([^"]+)">\n?/g;   // dev.html 里引了哪些样式就内联哪些，按原顺序合进一个 <style>
const out = await build({ entryPoints: [new URL('src/shell/boot.js', root).pathname], bundle: true, format: 'iife', minify: true, write: false, target: 'es2020' });
const js = out.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
let html = await readFile(new URL('dev.html', root), 'utf8');
const css = (await Promise.all([...html.matchAll(LINK)].map((m) => readFile(new URL(m[1], root), 'utf8')))).join('\n');
let first = true;
html = html
  .replace(LINK, () => { const s = first ? `<style>\n${css}</style>\n` : ''; first = false; return s; })
  .replace('<script type="module" src="src/shell/boot.js"></script>', () => `<script>\n${js}</script>`);
if (!html.includes(js)) throw new Error('dev.html 里没找到入口脚本 src/shell/boot.js');
await writeFile(new URL('index.html', root), html);
console.log(`index.html 已生成（${(html.length / 1024).toFixed(0)} KB）`);
