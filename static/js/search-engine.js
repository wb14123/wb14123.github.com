import { fieldWeights, isHan, isNumber, normalize, sharedOptions, stemToken, words } from './search-config.js'

const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('zh', { granularity: 'word' })
  : null

// MiniSearch needs a square matrix for each spelling check.
const maxSpellingLength = 64

const functionWords = new Set(`a all an and any are as at be been being both but by can could did do does
  each either for from had has have he her hers him his how i if in into is it its may me might must my
  neither no nor not of on or our ours she should so some than that the their theirs them then there
  these they this those to us was we were what when where which who whom whose why will with would you
  your yours`.split(/\s+/))

function parse(text, segmenter) {
  const terms = new Set()
  const phrases = new Set()
  let lastEnglish
  for (const [word] of words(text)) {
    if (isHan(word) && segmenter) {
      const parts = new Set()
      for (const part of segmenter.segment(word)) {
        if (part.isWordLike) parts.add(part.segment)
      }
      if (parts.size >= 2) {
        phrases.add(word)
        for (const part of parts) terms.add(part)
        continue
      }
    }
    if (!isHan(word) && !isNumber(word)) lastEnglish = word
    terms.add(word)
  }
  return { text, terms, phrases, lastEnglish }
}

function wordMatches(index, term, lastEnglish) {
  const matches = new Map()
  function collect(token, type, options) {
    for (const { id, score, terms } of index.search(token, options)) {
      if (!matches.has(id)) matches.set(id, { type, score, forms: {} })
      matches.get(id).forms[type] = terms
    }
  }

  if (isNumber(term)) {
    collect(`num:${term}`, 'exact')
  } else {
    const token = `word:${term}`
    const letters = term.match(/\p{Script=Latin}/gu).length
    collect(token, 'exact')
    collect(stemToken(term), 'stem')
    if (term === lastEnglish && letters >= 3) collect(token, 'prefix', { prefix: true })
    if (!matches.size && letters >= 5 && term.length <= maxSpellingLength) collect(token, 'spelling', { fuzzy: 1 })
  }
  return matches
}

function hanCandidates(index, term, cache) {
  const sets = []
  for (const character of new Set(term)) {
    if (!cache.has(character)) {
      cache.set(character, new Set(index.search(`han:${character}`).map(hit => hit.id)))
    }
    const ids = cache.get(character)
    if (!ids.size) return []
    sets.push(ids)
  }
  const [smallest, ...others] = sets.sort((a, b) => a.size - b.size)
  return [...smallest].filter(id => others.every(ids => ids.has(id)))
}

function candidates(index, query) {
  const characters = new Map()
  const records = new Map()
  function add(id, term, hit) {
    if (!records.has(id)) records.set(id, new Map())
    records.get(id).set(term, hit)
  }

  for (const term of query.terms) {
    if (isHan(term)) {
      for (const id of hanCandidates(index, term, characters)) add(id, term, { type: 'han' })
    } else {
      for (const [id, hit] of wordMatches(index, term, query.lastEnglish)) add(id, term, hit)
    }
  }
  return records
}

function fieldsOf(record) {
  const fields = []
  for (const key of sharedOptions.fields) {
    const values = record[key]
    for (const value of Array.isArray(values) ? values : [values]) {
      if (value) fields.push({ key, value, text: normalize(value), weight: fieldWeights[key] })
    }
  }
  return fields
}

function phraseIndex(text, phrase) {
  let start = text.indexOf(phrase)
  while (start !== -1) {
    if (!insideWord(text, start) && !insideWord(text, start + phrase.length)) return start
    start = text.indexOf(phrase, start + 1)
  }
  return -1
}

function insideWord(text, offset) {
  if (!offset || offset === text.length) return false
  const left = offset - (/[\uDC00-\uDFFF]/.test(text[offset - 1]) ? 2 : 1)
  return /^(?:[\p{Script=Latin}\p{M}]{2}|\p{N}{2})/u.test(text.slice(left, offset + 2))
}

function rank(record, hits, query) {
  const fields = fieldsOf(record)
  const counts = { exact: 0, stem: 0, prefix: 0 }
  let score = 0
  for (const [term, hit] of hits) {
    if (hit.type === 'han') {
      const field = fields.find(field => field.text.includes(term))
      if (!field) {
        hits.delete(term)
        continue
      }
      score += field.weight
    } else {
      if (hit.type !== 'spelling') counts[hit.type]++
      score += hit.score
    }
  }

  const complete = hits.size === query.terms.size
  if (!complete && (hits.size * 2 < query.terms.size || [...hits.keys()].every(term => functionWords.has(term)))) {
    return null
  }
  let direct = 0
  for (const phrase of query.phrases) {
    if (fields.some(field => field.text.includes(phrase))) direct++
  }
  const phrase = complete && fields.find(field => phraseIndex(field.text, query.text) !== -1)
  let group = 0
  if (phrase) {
    group = phrase.key === 'title' ? (phrase.text === query.text ? 3 : 2) : 1
    score += phrase.weight
  }
  return { record, hits, complete, group, direct, ...counts, score }
}

function compare(a, b) {
  return b.hits.size - a.hits.size || b.group - a.group || b.direct - a.direct ||
    b.exact - a.exact || b.stem - a.stem || b.prefix - a.prefix || b.score - a.score ||
    (b.record.date ?? '').localeCompare(a.record.date ?? '') ||
    (a.record.url < b.record.url ? -1 : a.record.url > b.record.url ? 1 : 0)
}

const strength = { exact: 4, stem: 3, prefix: 2, spelling: 1 }

function highlightTerms(hits) {
  const han = []
  const tokens = new Map()
  let stems = false
  for (const [term, hit] of hits) {
    if (hit.type === 'han') {
      han.push(term)
      continue
    }
    if (hit.forms.stem) stems = true
    for (const [type, forms] of Object.entries(hit.forms)) {
      for (const token of forms) tokens.set(token, Math.max(tokens.get(token) ?? 0, strength[type]))
    }
  }
  return { han, tokens, stems }
}

function highlights(text, query, { han, tokens, stems }) {
  const ranges = []
  function add(start, length, strength) {
    if (start >= 0) ranges.push({ start, end: start + length, strength })
  }
  add(phraseIndex(text, query.text), query.text.length, 6)
  for (const phrase of query.phrases) add(text.indexOf(phrase), phrase.length, 5)
  for (const term of han) {
    for (let i = text.indexOf(term); i >= 0; i = text.indexOf(term, i + term.length)) {
      add(i, term.length, strength.exact)
    }
  }
  if (tokens.size) {
    for (const match of words(text)) {
      const word = match[0]
      if (isHan(word)) continue
      const number = isNumber(word)
      let weight = tokens.get(number ? `num:${word}` : `word:${word}`) ?? 0
      if (stems && !number && weight < strength.stem) {
        weight = Math.max(weight, tokens.get(stemToken(word)) ?? 0)
      }
      if (weight) add(match.index, word.length, weight)
    }
  }
  return ranges.sort((a, b) => a.start - b.start)
}

function originalOffsets({ text, value }, ranges) {
  if (!ranges.length || (text.length === value.length && text === value.toLowerCase())) return

  // Source text and its NFKC form have the same NFKD decomposition.
  const source = value[Symbol.iterator]()
  const starts = []
  const ends = []
  let start = 0
  let end = 0
  let remaining = 0
  let space = true
  for (const character of value.normalize('NFKC')) {
    const first = remaining ? start : end
    remaining -= character.normalize('NFKD').length
    while (remaining < 0) {
      const unit = source.next().value
      start = end
      end += unit.length
      remaining += unit.normalize('NFKD').length
    }
    const whitespace = /\s/u.test(character)
    if (space && whitespace) continue
    space = whitespace
    const length = character.toLowerCase().length
    for (let i = 0; i < length; i++) {
      starts.push(first)
      ends.push(end)
    }
  }
  for (const range of ranges) {
    range.start = starts[range.start]
    range.end = ends[range.end - 1]
  }
}

function segments(value, ranges, start = 0, end = value.length) {
  const parts = []
  if (start > 0) parts.push({ text: '...', match: false })
  let offset = start
  for (const range of ranges) {
    if (range.start >= end) break
    if (range.end <= offset) continue
    if (range.start > offset) parts.push({ text: value.slice(offset, range.start), match: false })
    const stop = Math.min(end, range.end)
    parts.push({ text: value.slice(Math.max(offset, range.start), stop), match: true })
    offset = stop
  }
  if (offset < end) parts.push({ text: value.slice(offset, end), match: false })
  if (end < value.length) parts.push({ text: '...', match: false })
  return parts
}

function item({ record, hits }, query) {
  const { url, kind, date, body } = record
  const [title, ...fields] = fieldsOf(record)
  const terms = highlightTerms(hits)
  const marks = highlights(title.text, query, terms)
  originalOffsets(title, marks)
  let best = { value: body, ranges: [], strength: 0 }
  for (const field of fields) {
    const ranges = highlights(field.text, query, terms)
    for (const range of ranges) {
      if (range.strength > best.strength ||
          (range.strength === best.strength && field.key === 'body' && best.key === 'tags')) {
        best = { ...field, ranges, anchor: range, strength: range.strength }
      }
    }
  }
  originalOffsets(best, best.ranges)
  const { value, ranges, anchor } = best
  let start = Math.max(0, Math.min((anchor?.start ?? 0) - 60, value.length - 160))
  let end = Math.min(value.length, start + 160)
  if (/[\uDC00-\uDFFF]/.test(value[start])) start--
  if (/[\uDC00-\uDFFF]/.test(value[end])) end++
  const result = { url, kind, date, title: segments(title.value, marks), extract: segments(value, ranges, start, end) }
  if (kind === 'post') {
    result.categories = record.categories
    result.tags = record.tags
  }
  return result
}

export function search(index, text, limit = 10, chinese = segmenter) {
  const query = parse(normalize(text), chinese)
  const complete = []
  const partial = []
  for (const [id, hits] of candidates(index, query)) {
    if (hits.size * 2 < query.terms.size) continue
    if (complete.length && hits.size < query.terms.size) continue
    const result = rank(index.getStoredFields(id), hits, query)
    if (result) (result.complete ? complete : partial).push(result)
  }
  const results = complete.length ? complete : partial
  results.sort(compare)
  return {
    total: results.length,
    partial: !complete.length && partial.length > 0,
    items: results.slice(0, limit).map(result => item(result, query))
  }
}
