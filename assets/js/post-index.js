const index = document.querySelector('.post-index');
const tools = index.querySelector('.index-tools');
const search = index.querySelector('[data-post-search]');
const year = index.querySelector('[data-post-year]');
const month = index.querySelector('[data-post-month]');
const list = index.querySelector('.post-list');
const count = index.querySelector('.index-count');
const empty = index.querySelector('[data-index-empty]');
const status = index.querySelector('[data-index-status]');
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

function render(posts = entries()) {
  const query = normalize(search.value);
  let visible = 0;
  for (const {row, date, title, excerpt} of posts) {
    const inPeriod = (!year?.value || date.slice(0, 4) === year.value) &&
      (!month?.value || date.slice(5, 7) === month.value);
    const text = [title, excerpt, bodies?.[row.dataset.postPath] || ''].join(' ');
    row.hidden = !(inPeriod && (!query || normalize(text).includes(query)));
    if (!row.hidden) visible++;
  }
  const filtered = query || year?.value || month?.value;
  count.textContent = filtered ? '找到 ' + visible + ' 篇文章' : '共 ' + visible + ' 篇文章';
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
      status.textContent = '正文索引暂时无法读取，已按标题和摘要搜索。';
    } finally {
      loading = false;
    }
  }
  render();
}

function refresh() {
  const posts = entries();
  filterOptions(posts);
  render(posts);
}

tools.hidden = false;
refresh();
search.addEventListener('input', searchPosts);
year?.addEventListener('change', refresh);
month?.addEventListener('change', () => render());
new MutationObserver(refresh).observe(list, {childList: true});
