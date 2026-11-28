// A port of pytest-given's report/slugs.py, which stays the authority, except that letters and
// digits of every script survive folding, as the TypeScript integration's slugs keep them.

/**
 * `name` is the short slug, `tail` what tells a scenario from siblings of the same name,
 * `parents` the directories above it, outermost first, and `fallback` a text unique by
 * construction.
 */
export interface SlugParts {
  name: string;
  tail: string;
  parents: string[];
  fallback: string;
}

/**
 * Each key's short slug, with what was dropped brought back only where it has to disambiguate:
 * the tail first, then parents, innermost first. Colliding scenarios escalate together, so a
 * slug does not depend on the order the report lists scenarios in.
 */
export function uniqueSlugs<K>(parts: Map<K, SlugParts>): Map<K, string> {
  const nameCounts = countBy([...parts.values()].map((p) => p.name));
  const tails = new Map<K, boolean>();
  const slugs = new Map<K, string>();
  for (const [key, part] of parts) {
    const withTail = (nameCounts.get(part.name) ?? 0) > 1;
    tails.set(key, withTail);
    slugs.set(key, slugOf(part, withTail, 0));
  }
  let depth = 0;
  for (
    let colliding = collidingKeys(slugs);
    colliding.length > 0;
    colliding = collidingKeys(slugs)
  ) {
    depth += 1;
    let moved = false;
    for (const key of colliding) {
      const part = parts.get(key);
      if (!part) continue;
      const candidate = slugOf(part, tails.get(key) ?? false, depth);
      moved ||= candidate !== slugs.get(key);
      slugs.set(key, candidate);
    }
    if (!moved) {
      // Every parent is already in the slug and the pair still reads the same.
      const inGroup = new Set(colliding);
      const settled = new Set([...slugs].filter(([key]) => !inGroup.has(key)).map(([, s]) => s));
      for (const [key, slug] of fallbackSlugs(parts, colliding, settled)) slugs.set(key, slug);
      break;
    }
  }
  return slugs;
}

/** Fragment-safe, unique slugs for keys no parent separates, by an ordinal over sorted fallbacks. */
function fallbackSlugs<K>(parts: Map<K, SlugParts>, colliding: K[], reserved: Set<string>) {
  const fallbackOf = (key: K) => parts.get(key)?.fallback ?? '';
  const bySafe = new Map<string, K[]>();
  for (const key of [...colliding].sort((a, b) => compare(fallbackOf(a), fallbackOf(b)))) {
    const safe = fragmentSafe(fallbackOf(key));
    bySafe.set(safe, [...(bySafe.get(safe) ?? []), key]);
  }
  const slugs = new Map<K, string>();
  for (const [safe, group] of bySafe) {
    let ordinal = group.length === 1 ? 0 : 1;
    for (const key of group) {
      let slug = ordinal === 0 ? safe : `${safe}-${String(ordinal)}`;
      while (reserved.has(slug)) slug = `${safe}-${String(++ordinal)}`;
      ordinal += 1;
      reserved.add(slug);
      slugs.set(key, slug);
    }
  }
  return slugs;
}

function collidingKeys<K>(slugs: Map<K, string>): K[] {
  const counts = countBy([...slugs.values()]);
  return [...slugs].filter(([, slug]) => (counts.get(slug) ?? 0) > 1).map(([key]) => key);
}

function slugOf(part: SlugParts, withTail: boolean, depth: number): string {
  const parents = part.parents.slice(Math.max(part.parents.length - depth, 0));
  return fragmentSafe([...parents, part.name + (withTail ? part.tail : '')].join('/'));
}

// Anything outside a set that reads well in a URL folds; brackets and the case ID's punctuation
// survive, so a slug still reads like the ID it came from.
const UNSAFE_IN_FRAGMENT = /[^\p{L}\p{N}\p{M}._~()[\]!$'*,;:@/-]+|[+&=#]/gu;

function fragmentSafe(text: string): string {
  return text.replace(UNSAFE_IN_FRAGMENT, '-');
}

function countBy(values: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
