const input = document.getElementById('search-query');
const status = document.getElementById('search-status');
const results = document.getElementById('search-results');
const more = document.getElementById('search-more');
const retry = document.getElementById('search-retry');
const pageSize = 10;

let worker;
let state = 'idle';
let nextId = 0;
let request;
let timer;
let composing = false;

function appendSegments(parent, segments) {
  for (const { text, match } of segments) {
    if (match) {
      const mark = document.createElement('mark');
      mark.textContent = text;
      parent.append(mark);
    } else {
      parent.append(text);
    }
  }
}

function isLocal(url) {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') &&
    !/[\\?\x00-\x20]/.test(url) && new URL(url, location.href).origin === location.origin;
}

const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

function formatDate(date) {
  const [year, month, day] = date.split('-');
  return `${day} ${months[month - 1]} ${year}`;
}

function addDescription(item) {
  const line = document.createElement('div');
  line.className = 'description';
  item.append(line);
  return line;
}

function appendMetadata(item, { kind, date, categories = [] }) {
  const details = addDescription(item);
  const prefix = kind === 'post' ? 'Posted on ' : `${kind} - `;
  details.textContent = date ? prefix + formatDate(date) : kind;
  for (const [index, path] of categories.entries()) {
    const name = path.split('/').at(-1).replaceAll(' ', '-');
    const link = document.createElement('a');
    link.className = 'category-link';
    link.href = `/index_page.html#idx-${encodeURIComponent(name).replaceAll('%2B', '+')}`;
    link.textContent = path;
    details.append(index ? ', ' : ' in ', link);
  }
}

function appendTagsAndExtract(item, { tags = [], extract }) {
  let target;
  if (tags.length) {
    const text = extract.map(segment => segment.text).join('');
    const labels = addDescription(item);
    for (const tag of tags) {
      const code = document.createElement('code');
      if (!target && tag === text) target = code;
      else code.textContent = tag;
      labels.append(code);
    }
  }
  if (!target) {
    target = document.createElement('p');
    item.append(target);
  }
  appendSegments(target, extract);
}

function renderItem(result) {
  const { title, url } = result;
  const item = document.createElement('li');
  item.className = 'per_post';
  const heading = document.createElement('h2');
  heading.className = 'title';
  if (isLocal(url)) {
    const link = document.createElement('a');
    link.href = url;
    appendSegments(link, title);
    heading.append(link);
  } else {
    appendSegments(heading, title);
  }
  item.append(heading);
  appendMetadata(item, result);
  appendTagsAndExtract(item, result);
  return item;
}

function showResults({ total, partial, items }) {
  const previousCount = results.children.length;
  results.replaceChildren(...items.map(renderItem));
  const label = partial ? 'partial result' : 'result';
  status.textContent = total ? `${total} ${label}${total === 1 ? '' : 's'}.` : 'No matches.';
  if (document.activeElement === more) {
    results.children[previousCount]?.querySelector('a')?.focus();
  }
  more.hidden = items.length >= total;
}

function reset() {
  clearTimeout(timer);
  request = null;
  results.replaceChildren();
  status.textContent = '';
  more.hidden = true;
  retry.hidden = true;
}

function stopWorker() {
  worker?.terminate();
  worker = null;
  state = 'idle';
}

function fail() {
  reset();
  state = 'failed';
  status.textContent = 'Search failed. Try again.';
  retry.hidden = false;
}

function sendRequest() {
  status.textContent = 'Searching...';
  worker.postMessage(request);
}

function receive(data) {
  if (state === 'loading') {
    if (data.type === 'error' && data.id === null) {
      fail();
    } else if (data.type === 'ready') {
      state = 'ready';
      status.textContent = '';
      if (request) sendRequest();
    }
  } else if (request && data.id === request.id) {
    if (data.type === 'error') {
      fail();
    } else if (data.type === 'results') {
      request = null;
      showResults(data);
    }
  }
}

function load() {
  if (state === 'ready') return;
  if (state === 'failed') return fail();
  status.textContent = 'Loading search data...';
  if (state === 'loading') return;
  state = 'loading';
  try {
    const current = new Worker(new URL('./search-worker.js', import.meta.url), { type: 'module' });
    worker = current;
    current.onmessage = ({ data }) => {
      if (worker === current) receive(data);
    };
    current.onerror = current.onmessageerror = () => {
      if (worker === current) fail();
    };
    current.postMessage({ type: 'init', manifestUrl: new URL('/search-manifest.json', location.href).href });
  } catch {
    fail();
  }
}

function search(limit = pageSize) {
  request = { type: 'search', id: ++nextId, query: input.value.trim(), limit };
  if (state === 'ready') sendRequest();
}

function update(immediate = false) {
  reset();
  if (!input.value.trim()) {
    if (state === 'loading' || state === 'failed') stopWorker();
    return;
  }
  if (composing) return;
  load();
  if (state === 'failed') return;
  if (immediate) search();
  else timer = setTimeout(search, 200);
}

function submit() {
  if (!composing) update(true);
}

input.addEventListener('focus', load, { once: true });
input.addEventListener('compositionstart', () => {
  composing = true;
  reset();
});
input.addEventListener('compositionend', () => {
  composing = false;
  update();
});
input.addEventListener('input', event => {
  if (event.isComposing) reset();
  else update();
});
input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) submit();
});

document.getElementById('search-submit').addEventListener('click', submit);
more.addEventListener('click', event => {
  event.preventDefault();
  if (!request) search(results.children.length + pageSize);
});
retry.addEventListener('click', () => {
  stopWorker();
  submit();
  if (state === 'idle') load();
  input.focus();
});

document.getElementById('search-form').hidden = false;
