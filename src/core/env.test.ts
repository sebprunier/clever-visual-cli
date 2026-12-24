import { describe, expect, it } from 'vitest';
import { parseEnvFile } from '../data/api.js';
import { maskValue, toDotenv } from './env.js';

describe('toDotenv', () => {
  it('writes what clever env prints, by name', () => {
    expect(
      toDotenv([
        { name: 'REDIS_URL', value: 'redis://:p@ss@host:3000' },
        { name: 'GREETING', value: 'hello world' },
        { name: 'QUOTE', value: 'say "hi"' },
      ]),
    ).toBe(['GREETING="hello world"', 'QUOTE="say \\"hi\\""', 'REDIS_URL="redis://:p@ss@host:3000"'].join('\n'));
  });

  it('gives back the same values once imported (#51)', () => {
    const variables = [
      { name: 'BACKSLASH', value: 'C:\\path\\n' },
      { name: 'DOLLAR', value: 'a$b ${HOME}' },
      { name: 'EMPTY', value: '' },
      { name: 'HASH', value: 'a # not a comment' },
      { name: 'MULTI', value: 'line1\nline2' },
      { name: 'QUOTES', value: `say "hi" and 'bye'` },
      { name: 'TICKS', value: '`cmd`' },
      { name: 'UNICODE', value: 'été ✓' },
    ];
    expect(parseEnvFile(toDotenv(variables))).toEqual({ variables, errors: [] });
  });
});

describe('maskValue', () => {
  it('hides a value behind 6 to 24 bullets', () => {
    expect(maskValue('')).toBe('');
    expect(maskValue('abc')).toHaveLength(6);
    expect(maskValue('x'.repeat(100))).toHaveLength(24);
  });
});
