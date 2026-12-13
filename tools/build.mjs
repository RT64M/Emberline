// 把 dev.html + 样式 + 全部模块打成一个可以直接双击打开的 index.html。
// 入口是外壳（封面与菜单）src/shell/boot.js，对局入口 src/app/main.js 由它按需载入，一起打进同一个文件。
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { emit } from './artifact.mjs';
import { CLIPS } from '../src/ui/sound/clips.js';

const root = new URL('..', import.meta.url);
const LINK = /<link rel="stylesheet" href="([^"]+)">\n?/g;   // dev.html 里引了哪些样式就内联哪些，按原顺序合进一个 <style>
const out = await build({
  entryPoints: [new URL('src/shell/boot.js', root).pathname],
  bundle: true, format: 'iife', minify: true, write: false, target: 'es2020',
  define: { 'import.meta.emberOffline': 'true' }, metafile: true,
});
if (Object.keys(out.metafile.inputs).some(path => path.replaceAll('\\', '/').includes('sim/ai/arena/'))) {
  throw Error('Offline build includes the development arena');
}
const js = out.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
let html = await readFile(new URL('dev.html', root), 'utf8');
// 音频素材按登记表以 base64 内嵌（双击打开的 file:// 页面不能 fetch 旁边的文件），引擎优先读 window.EMBER_AUDIO
const audio = {};
for (const [key, clip] of Object.entries(CLIPS)) audio[key] = (await readFile(new URL(clip.src, root))).toString('base64');
const audioTag = `<script>window.EMBER_AUDIO=${JSON.stringify(audio)};</script>\n`;
const css = (await Promise.all([...html.matchAll(LINK)].map((m) => readFile(new URL(m[1], root), 'utf8')))).join('\n');
let first = true;
html = html
  .replace(LINK, () => { const s = first ? `<style>\n${css}</style>\n` : ''; first = false; return s; })
  .replace('<script type="module" src="src/shell/boot.js"></script>', () => `${audioTag}<script>\n${js}</script>`);
if (!html.includes(js)) throw new Error('dev.html 里没找到入口脚本 src/shell/boot.js');
await emit('index.html', html, 'build');
