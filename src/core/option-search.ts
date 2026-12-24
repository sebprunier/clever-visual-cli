/**
 * The search of a long list of choices (#48): which options match what was
 * typed, and in which order.
 */
import { normalise } from './palette.js';

export interface SearchOption {
  value: string;
  /** The name, what the search looks at first. */
  label: string;
  logo?: string;
  /** Shown after the name: the provider of an add-on, the runtime of an application. */
  detail?: string;
  tags?: readonly string[];
  /** Searched but not shown: the ids. */
  keywords?: readonly string[];
}

/**
 * The options that hold every word of the query, in the name, the detail, the
 * tags or the keywords, whatever the case and the accents. Names that start
 * with the query come first, then names that hold every word, then the rest;
 * within each, the order of the options is kept.
 */
export function searchOptions(options: readonly SearchOption[], query: string): SearchOption[] {
  const text = normalise(query);
  if (text === '') {
    return [...options];
  }
  const words = text.split(/\s+/);
  const ranked: SearchOption[][] = [[], [], []];
  for (const option of options) {
    const name = normalise(option.label);
    const all = normalise(
      [option.label, option.detail ?? '', ...(option.tags ?? []), ...(option.keywords ?? [])].join(' '),
    );
    if (words.every((word) => all.includes(word))) {
      const rank = name.startsWith(text) ? 0 : words.every((word) => name.includes(word)) ? 1 : 2;
      ranked[rank].push(option);
    }
  }
  return ranked.flat();
}
