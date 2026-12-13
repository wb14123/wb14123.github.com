import EnglishStemmer from './vendor/snowball/javascript/english-stemmer.js'

export const manifestVersion = 2
export const fieldWeights = { title: 5, tags: 2, authors: 2, body: 1, comment: 1 }

const stemmer = new EnglishStemmer()

export function normalize(text) {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim()
}

export function words(text) {
  return text.matchAll(/\p{Script=Han}+|\p{Script=Latin}[\p{Script=Latin}\p{M}]*|\p{N}+/gu)
}

export function isHan(word) {
  return /^\p{Script=Han}/u.test(word)
}

export function isNumber(word) {
  return /^\p{N}/u.test(word)
}

export function stemToken(word) {
  return `stem:${stemmer.stem(word)}`
}

function tokenize(text) {
  const tokens = []
  for (const [word] of words(normalize(text))) {
    if (isHan(word)) {
      for (const character of word) tokens.push(`han:${character}`)
    } else if (isNumber(word)) {
      tokens.push(`num:${word}`)
    } else {
      tokens.push(`word:${word}`, stemToken(word))
    }
  }
  return tokens
}

export const sharedOptions = {
  fields: Object.keys(fieldWeights),
  storeFields: ['url', 'kind', 'date', 'categories', ...Object.keys(fieldWeights)],
  stringifyField: value => Array.isArray(value) ? value.join(' ') : value,
  tokenize,
  processTerm: token => token,
  searchOptions: { boost: fieldWeights, tokenize: token => [token] }
}
