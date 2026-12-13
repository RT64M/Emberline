// 构建和正式模拟的只读前置检查。基准来自 2026-12-13 验收版本，禁止随构建更新。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as data from '../src/data/index.js';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const digest = text => createHash('sha256').update(text).digest('hex');
const expected = JSON.parse(read('./balance-lock.json'));
const actual = {};

// 保留枚举顺序，因为部分随机抽取依赖表顺序。文案、配色和播放速度可以独立修改。
function gameplay(key, value) {
  if (key === 'color' || (value && typeof value.zh === 'string' && typeof value.en === 'string')) return;
  if (typeof value === 'number' && !Number.isFinite(value)) throw Error('基础数值无效 ' + key);
  return value;
}
for (const [name, table] of Object.entries(data)) {
  if (typeof table === 'function' || ['SPARE_COLORS', 'DUPLICATE_MARKS', 'SPEEDS'].includes(name)) continue;
  actual[name] = digest(JSON.stringify(table, gameplay));
}
for (const file of ['basic-endgames', 'systems/economy', 'systems/core', 'systems/invasion', 'systems/victory']) {
  const path = 'src/sim/' + file + '.js';
  actual[path] = digest(read('../' + path).replaceAll('\r\n', '\n'));
}

const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
const changed = [...keys].filter(key => actual[key] !== expected[key]);
if (changed.length) {
  throw Error('基础数值已锁定，检测到变更 ' + changed.join(', ') + '。请恢复验收基准，在 src/sim/ai/ 内调整策略。');
}
