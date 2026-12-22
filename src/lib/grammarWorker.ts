import { Dialect, LocalLinter } from 'harper.js';
import { slimBinary } from 'harper.js/slimBinary';
import { check, type DialectName } from './grammar';

const linters = new Map<DialectName, LocalLinter>();
onmessage = async ({ data: { id, text, dialect } }: MessageEvent<{ id: number; text: string; dialect: DialectName }>) => {
  try {
    if (!linters.has(dialect)) linters.set(dialect, new LocalLinter({ binary: slimBinary, dialect: Dialect[dialect] }));
    postMessage({ id, found: await check(linters.get(dialect)!, text) });
  } catch (e) {
    postMessage({ id, error: String(e) });
  }
};
