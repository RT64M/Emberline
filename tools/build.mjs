// 网页版 index.html 单独请求音乐，离线版 offline.html 内嵌全部素材。
// 入口是外壳（封面与菜单）src/shell/boot.js，对局入口 src/app/main.js 由它按需载入，一起打进同一个文件。
import './balance-lock.mjs';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { emit } from './artifact.mjs';
import { CLIPS } from '../src/ui/sound/clips.js';

const root = new URL('..', import.meta.url);
const LINK = /<link rel="stylesheet" href="([^"]+)">\n?/g;   // dev.html 里引了哪些样式就内联哪些，按原顺序合进一个 <style>
const out = await build({
  entryPoints: [fileURLToPath(new URL('src/shell/boot.js', root))],
  bundle: true, format: 'iife', minify: true, write: false, target: 'es2020',
  define: { 'import.meta.emberOffline': 'true' }, metafile: true,
});
if (Object.keys(out.metafile.inputs).some(path => path.replaceAll('\\', '/').includes('sim/ai/arena/'))) {
  throw Error('Offline build includes the development arena');
}
const js = out.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
let html = await readFile(new URL('dev.html', root), 'utf8');
const css = (await Promise.all([...html.matchAll(LINK)].map((m) => readFile(new URL(m[1], root), 'utf8')))).join('\n');
let first = true;
html = html.replace(LINK, () => { const s = first ? `<style>\n${css}</style>\n` : ''; first = false; return s; });
const entry = '<script type="module" src="src/shell/boot.js"></script>';
if (!html.includes(entry)) throw new Error('dev.html 里没找到入口脚本 src/shell/boot.js');
const bundle = `<script>\n${js}</script>`;
const web = html.replace(entry, () => bundle);

// 双击打开的 file:// 页面不依赖旁边的 MP3，也不请求网站统计脚本。
const audio = {};
for (const [key, clip] of Object.entries(CLIPS)) audio[key] = (await readFile(new URL(clip.src, root))).toString('base64');
const audioTag = `<script>window.EMBER_AUDIO=${JSON.stringify(audio)};</script>\n`;
const offline = html
  .replace(/<script data-goatcounter=[^>]+><\/script>\n?/, '')
  .replace(entry, () => audioTag + bundle);
await emit('index.html', web, 'build');
await emit('offline.html', offline, 'build');
