import { englishDataset, englishRecommendedTransformers, pattern, RegExpMatcher } from 'obscenity'

export const NAME_MAX = 14
export const ANON = 'Golfer'

const extra = [pattern`hitler`, pattern`|nazi`, pattern`|heil|`, pattern`|kkk|`, pattern`|isis|`, pattern`pedo|`, pattern`|pedo`]
const built = englishDataset.build()
const matcher = new RegExpMatcher({
  ...built,
  ...englishRecommendedTransformers,
  blacklistedTerms: [...(built.blacklistedTerms ?? []), ...extra.map((pattern, i) => ({ id: 10000 + i, pattern }))],
  // Real names that the word list would otherwise catch.
  whitelistedTerms: [...(built.whitelistedTerms ?? []), 'dick', 'dickson', 'dickens', 'nazir', 'nazia', 'titus'],
})

export function offensive(name: string) {
  if (matcher.hasMatch(name)) return true
  // "f u c k" and "f.u.c.k": single characters with gaps between them.
  const parts = name.split(/[\s\p{P}\p{S}]+/u).filter(Boolean)
  return parts.length > 2 && parts.every((p) => [...p].length === 1) && matcher.hasMatch(parts.join(''))
}

/** Turns whatever was typed into something safe to show to strangers. Never fails, so a finished round is never lost over its name. */
export function cleanName(raw: string) {
  const name = [
    ...raw
      .slice(0, 200)
      .normalize('NFKC')
      .replace(/[^\p{L}\p{M}\p{N}\p{P}\p{S} ]/gu, ' ')
      .replace(/(\p{M}{2})\p{M}+/gu, '$1')
      .replace(/ +/g, ' ')
      .trim(),
  ]
    .slice(0, NAME_MAX)
    .join('')
    .trim()
  if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(name) || name.toLowerCase() === ANON.toLowerCase()) return ANON
  return offensive(name) ? ANON : name
}
