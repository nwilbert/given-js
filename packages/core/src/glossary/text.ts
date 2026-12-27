// pytest-given's model/text.py rules, which the report's readers share: a term's ID, its `.l`
// and `.s` forms, and the keys a definition ref matches a name by. Ported exactly.

const SIBILANT_ENDINGS = ['s', 'x', 'z', 'ch', 'sh'];
const CONSONANT_Y = /[b-df-hj-np-tv-z]y$/;

/** The name as a term ID, or null when no ASCII letter or digit survives the fold. */
export function derivedId(name: string): string | null {
  const id = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return id || null;
}

/** The regular English -s ending: a plural noun, or a verb's third person singular. */
export function sForm(text: string): string {
  if (SIBILANT_ENDINGS.some((ending) => text.endsWith(ending))) return `${text}es`;
  if (CONSONANT_Y.test(text)) return `${text.slice(0, -1)}ies`;
  return `${text}s`;
}

/**
 * Each capitalized word lowercased, acronyms (`LLM`), standalone letters (`Plan B`) and mixed
 * case (`iPhone`) left as written; a letter before a hyphen starts a word (`E-Mail`).
 */
export function lForm(text: string): string {
  return text.replace(/\p{L}+/gu, (word, offset: number) => {
    const first = word.charAt(0);
    const startsHyphenated = word.length === 1 && text.startsWith('-', offset + 1);
    return isUpper(first) && (isLower(word.slice(1)) || startsHyphenated)
      ? word.toLowerCase()
      : word;
  });
}

/** As names compare: lowercased, each run of whitespace and hyphens one space. */
export function nameKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s-]+/g, ' ')
    .trim();
}

/** The keys that spell a name: itself, its S-form, and the S-form of its lowercase. */
export function nameKeys(name: string): Set<string> {
  return new Set([nameKey(name), nameKey(sForm(name)), nameKey(sForm(name.toLowerCase()))]);
}

/** Python's `str.isupper`: at least one cased character, and none lowercase. */
export function isUpper(text: string): boolean {
  return text !== text.toLowerCase() && text === text.toUpperCase();
}

/** Python's `str.islower`: at least one cased character, and none uppercase. */
function isLower(text: string): boolean {
  return text !== text.toUpperCase() && text === text.toLowerCase();
}
