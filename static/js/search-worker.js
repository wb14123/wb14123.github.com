import MiniSearch from './vendor/minisearch/dist/es/index.js'
import { manifestVersion, sharedOptions } from './search-config.js'
import { search } from './search-engine.js'

async function manifest(url) {
  const response = await fetch(url, { cache: 'no-store', mode: 'same-origin' })
  if (!response.ok) throw new Error(`Cannot load the search manifest (HTTP ${response.status}).`)
  const data = await response.json()
  if (data?.version !== manifestVersion || !Number.isSafeInteger(data.documentCount) || data.documentCount < 0 ||
      typeof data.index !== 'string' || !/^search-index\.[0-9a-f]{64}\.json$/.test(data.index)) {
    throw new Error('Invalid search manifest.')
  }
  return data
}

async function loadIndex(manifestUrl, missing) {
  const url = new URL(manifestUrl, self.location.href)
  if (url.origin !== self.location.origin) throw new Error('Invalid search manifest URL.')
  const data = await manifest(url)
  const options = { mode: 'same-origin' }
  if (data.index === missing) options.cache = 'reload'
  const response = await fetch(new URL(data.index, url), options)
  if (!missing && (response.status === 404 || response.status === 410)) return loadIndex(url, data.index)
  if (!response.ok) throw new Error(`Cannot load the search index (HTTP ${response.status}).`)
  const index = MiniSearch.loadJSON(await response.text(), sharedOptions)
  if (index.documentCount !== data.documentCount) throw new Error('Incorrect search document count.')
  return index
}

let startup
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init' && !startup) {
      startup = loadIndex(data.manifestUrl)
      await startup
      self.postMessage({ type: 'ready' })
    } else if (data.type === 'search') {
      const results = search(await startup, data.query, data.limit)
      self.postMessage({ type: 'results', id: data.id, ...results })
    }
  } catch (error) {
    self.postMessage({ type: 'error', id: data.type === 'search' ? data.id : null, message: error.message })
  }
}
