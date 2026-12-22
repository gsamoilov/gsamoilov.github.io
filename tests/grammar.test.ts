import { LocalLinter, Dialect } from 'harper.js';
import { slimBinary } from 'harper.js/slimBinary';
import { expect, it } from 'vitest';
import { check, guessDialect, ignoreKey } from '../src/lib/grammar';
import { applyFix } from '../src/lib/study';

it('finds spelling and grammar mistakes, in the right place, with fixes that work', async () => {
  const linter = new LocalLinter({ binary: slimBinary, dialect: Dialect.British });
  // an emoji first: positions must count the way JavaScript strings do
  let text = '😂 He don\'t like the libary , and I should of known that that  colour was wrong.';
  const found = (await check(linter, text))!;
  expect(found.map((i) => [i.kind, i.text])).toEqual(expect.arrayContaining([['grammar', "don't"], ['spelling', 'libary'], ['grammar', 'should of']]));
  for (const i of [...found].reverse()) {
    expect(text.slice(i.start, i.end)).toBe(i.text);
    text = applyFix(text, i, i.fix!.options[0]);
  }
  expect(text).toBe("😂 He doesn't like the library, and I should have known that colour was wrong.");
  // a long sentence doesn't hide the mistakes in it
  const long = 'Lady Macbeth is a intresting character becuase she pushes her husband into the murder, which he did at night while the king was asleep in the castle that they had made ready for him and his two sons and the guards.';
  expect((await check(linter, long))!.map((i) => i.text)).toEqual(['a', 'intresting', 'becuase']);
  expect(await check(linter, 'Me gusta mucho comer manzanas en la playa con mis amigos y mi familia.')).toBeNull();
  expect(ignoreKey('x', { ...found[0], kind: 'spelling', text: 'Libary' })).toBe('libary');
  expect(['en-US', 'en-GB', 'en-NZ', 'es', 'en'].map(guessDialect)).toEqual(['American', 'British', 'Australian', 'British', 'British']);
}, 20000);
