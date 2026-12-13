// Both commands compare the bytes they would write. --check never updates a stale artifact.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

export async function emit(file, text, command) {
  const target = new URL('../' + file, import.meta.url);
  const check = process.argv.includes('--check');
  if (check) {
    const current = await readFile(target).catch(err => {
      if (err.code !== 'ENOENT') throw err;
    });
    if (!current?.equals(Buffer.from(text))) throw Error(file + ' missing or stale. Run npm run ' + command);
  } else {
    await mkdir(new URL('.', target), { recursive: true });
    await writeFile(target, text);
  }
  console.log(check ? 'Verified' : 'Built', file, Buffer.byteLength(text), 'bytes');
}
