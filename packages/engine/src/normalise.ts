const HONORIFICS = new Set(['shri', 'shree', 'sri', 'sree', 'lord', 'rishi', 'maharishi']);

/** IAST letters whose usual English spelling is more than the letter without its mark. */
const IAST: Record<string, string> = { ṛ: 'ri', ṝ: 'ri', ś: 'sh', ṣ: 'sh' };

/** Lower-case, with diacritics, punctuation, honorifics and spaces removed. */
export function normalise(input: string): string {
  const words = input
    .normalize('NFC')
    .toLowerCase()
    .replace(/[ṛṝśṣ]/g, (letter) => IAST[letter] ?? letter)
    .normalize('NFD')
    // Latin combining marks only. Devanagari vowel signs are marks too and must survive.
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’‘`]/g, '')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);
  const kept = words.filter((word) => !HONORIFICS.has(word));
  return (kept.length > 0 ? kept : words).join('');
}

/** Shortest stem that may lose its final "a", so "Aja" does not become "aj". */
const MIN_STEM = 3;

/** Collapse common transliteration variants, so "Bheem" and "Bhima" become equal. */
export function fold(input: string): string {
  const folded = normalise(input)
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/au/g, 'o')
    .replace(/ai/g, 'e')
    .replace(/w/g, 'v')
    .replace(/([sct])h/g, '$1')
    // Any repeated letter: aa/a, tt/t, and stretched spellings such as "Krishnaaa".
    .replace(/(\p{L})\1+/gu, '$1');
  return folded.length > MIN_STEM && folded.endsWith('a') ? folded.slice(0, -1) : folded;
}
