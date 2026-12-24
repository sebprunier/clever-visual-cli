import { describe, expect, it } from 'vitest';
import { searchOptions, type SearchOption } from './option-search.js';

const OPTIONS: SearchOption[] = [
  { value: 'addon_1', label: 'api-redis', detail: 'redis-addon', tags: ['env:prod'], keywords: ['redis_aaa'] },
  { value: 'addon_2', label: 'billing', detail: 'redis-addon', tags: ['env:dev', 'project:shop'] },
  { value: 'addon_3', label: 'Mémoire', detail: 'cellar-addon', tags: [] },
  { value: 'addon_4', label: 'redis-sessions', detail: 'redis-addon', tags: ['env:prod', 'project:shop'] },
  { value: 'addon_5', label: 'shop-db', detail: 'postgresql-addon', keywords: ['postgresql_bbb'] },
];

const found = (query: string) => searchOptions(OPTIONS, query).map((option) => option.value);

describe('searching a list of options', () => {
  it('gives every option, in order, for an empty search', () => {
    expect(found('')).toEqual(['addon_1', 'addon_2', 'addon_3', 'addon_4', 'addon_5']);
    expect(found('   ')).toHaveLength(5);
  });

  it('puts names that start with the text first, then names that hold it, then the rest', () => {
    expect(found('redis')).toEqual(['addon_4', 'addon_1', 'addon_2']);
  });

  it('looks at the middle of a name, which a native list does not', () => {
    expect(found('db')).toEqual(['addon_5']);
  });

  it('asks for every word, in any order, across the name, the detail and the tags', () => {
    expect(found('prod redis')).toEqual(['addon_1', 'addon_4']);
    expect(found('shop env:dev')).toEqual(['addon_2']);
    expect(found('redis nothing')).toEqual([]);
  });

  it('ignores case and accents', () => {
    expect(found('MEMOIRE')).toEqual(['addon_3']);
    expect(found('mémo')).toEqual(['addon_3']);
  });

  it('finds an option by its ids', () => {
    expect(found('postgresql_bbb')).toEqual(['addon_5']);
  });

  it('does without a detail, tags or keywords', () => {
    expect(searchOptions([{ value: 'a', label: 'A' }], 'a')).toHaveLength(1);
  });
});
