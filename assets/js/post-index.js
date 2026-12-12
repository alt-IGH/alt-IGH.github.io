const index = document.querySelector('.post-index');
const tools = index.querySelector('.index-tools');
const search = index.querySelector('[data-post-search]');
const year = index.querySelector('[data-post-year]');
const month = index.querySelector('[data-post-month]');
const list = index.querySelector('.post-list');
const count = index.querySelector('.index-count');
const empty = index.querySelector('[data-index-empty]');
const status = index.querySelector('[data-index-status]');
const sort = index.querySelector('[data-sort]');
const random = document.querySelector('[data-random]');
const state = history.state?.postIndex || {};
let ascending = Boolean(state.ascending);
let bodies, loading;

function entries() {
  return [...list.querySelectorAll('.post-row')].map(row => ({
    row,
    date: row.querySelector('time').dateTime,
    title: row.querySelector('h3').textContent,
    excerpt: row.querySelector('.post-excerpt')?.textContent || ''
  }));
}

function options(select, values, label, format = value => value) {
  const selected = select.value;
  select.replaceChildren(new Option(label, ''), ...values.map(value => new Option(format(value), value)));
  select.value = values.includes(selected) ? selected : '';
}

function filterOptions(posts) {
  if (!year) return;
  const years = [...new Set(posts.map(post => post.date.slice(0, 4)))].sort().reverse();
  options(year, years, '所有年份', value => value + ' 年');
  const months = [...new Set(posts.filter(post => !year.value || post.date.startsWith(year.value))
    .map(post => post.date.slice(5, 7)))].sort().reverse();
  options(month, months, '所有月份', value => Number(value) + ' 月');
}

function normalize(text) {
  return text.normalize('NFKC').toLocaleLowerCase().trim().replace(/\s+/g, ' ');
}

function showMatch(row, body, query) {
  row.querySelector('.search-match')?.remove();
  if (!query || !body) return;
  const start = body.toLocaleLowerCase().indexOf(query);
  if (start === -1) return;
  const snippet = document.createElement('p');
  snippet.className = 'search-match';
  const match = document.createElement('mark');
  const end = start + query.length;
  match.textContent = body.slice(start, end);
  snippet.append(
    (start > 12 ? '…' : '') + body.slice(Math.max(0, start - 12), start),
    match, body.slice(end, end + 100) + (body.length > end + 100 ? '…' : '')
  );
  row.querySelector('h3').after(snippet);
}

function render(posts = entries()) {
  const query = normalize(search.value);
  let visible = 0;
  for (const {row, date, title, excerpt} of posts) {
    const inPeriod = (!year?.value || date.slice(0, 4) === year.value) &&
      (!month?.value || date.slice(5, 7) === month.value);
    const body = bodies?.[row.dataset.postPath] || '';
    row.hidden = !inPeriod || !!query && ![title, excerpt, body].some(value => normalize(value).includes(query));
    if (!row.hidden) {
      visible++;
      if (year) showMatch(row, body, query);
    }
  }
  const filtered = query || year?.value || month?.value;
  count.textContent = (filtered ? '找到 ' : '') + visible + ' 篇';
  history.replaceState({...history.state, postIndex: {
    ascending, query: search.value, year: year?.value, month: month?.value
  }}, '');
  empty.textContent = filtered ? '没有符合条件的文章。' : '暂无文章。';
  empty.hidden = visible > 0 || Boolean(query && loading);
  status.hidden = !query || !status.textContent;
}

async function searchPosts() {
  if (normalize(search.value) && !bodies && !loading) {
    status.textContent = '正在载入正文索引…';
    loading = true;
    render();
    try {
      const response = await fetch(index.dataset.searchUrl);
      if (!response.ok) throw new Error();
      bodies = await response.json();
      status.textContent = '';
    } catch {
      status.textContent = '正文索引暂时无法读取，已按标题搜索。';
    } finally {
      loading = false;
    }
  }
  render();
}

// Keep Jekyll's original order for identical timestamps, also after live publication.
const observer = new MutationObserver(refresh);
function refresh() {
  const posts = entries();
  const ordered = [...posts].sort((a,b) =>
    (Date.parse(a.date) - Date.parse(b.date)) * (ascending ? 1 : -1));
  if (ordered.some((post,i) => post !== posts[i])) {
    observer.disconnect();
    list.replaceChildren(...ordered.map(post => post.row));
  }
  observer.observe(list, {childList: true});
  const label = ascending ? '最早在前' : '最新在前';
  sort.classList.toggle('ascending', ascending);
  sort.querySelector('span').textContent = label;
  sort.setAttribute('aria-label', '切换排序，当前' + label);
  if (random) random.hidden = !list.querySelector('.post-title');
  filterOptions(posts);
  render(posts);
}

tools.hidden = false;
search.value = state.query || '';
if (year && (state.year || state.month)) {
  filterOptions(entries());
  year.value = state.year;
  filterOptions(entries());
  month.value = state.month || '';
}
refresh();
if (search.value) searchPosts();
sort.addEventListener('click', () => {
  ascending = !ascending;
  refresh();
});
random?.addEventListener('click', () => {
  const links = list.querySelectorAll('a.post-title');
  links[Math.floor(Math.random() * links.length)]?.click();
});
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey ||
      event.target.closest('input, textarea, select, [contenteditable], dialog')) return;
  event.preventDefault();
  search.focus();
});
search.addEventListener('input', searchPosts);
year?.addEventListener('change', refresh);
month?.addEventListener('change', () => render());
window.addEventListener('pageshow', event => { if (event.persisted) searchPosts(); });
