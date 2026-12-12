import { catalogue, durations, label, species, stage, time, hour } from './watercolor-state.js';
import { thumbnail } from './watercolor-art.js';
import { breeze, specimen } from './watercolor-breeze.js';

const icon = path => `<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="${path}"/></svg>`;
const shuffle = icon('M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-3.5M14 9c1-1.5 2-3 4-3h3m-3-3 3 3-3 3');
const options = (values, attr, format) => values.map(n =>
  `<button data-${attr}="${n}">${format(n)}</button>`).join('');

export function createPanel({ change, close, fold, clear }) {
  const panel = document.createElement('section');
  panel.id = 'watercolor-panel';
  panel.setAttribute('aria-label', '水彩花园控制面板');
  panel.innerHTML = `
    <header>
      <div class="wc-cover" aria-hidden="true">${[13, 12, 0].map(id => thumbnail(id)).join('')}</div>
      <div class="wc-stats">生长中 <b>0</b>　已成熟 <b>0</b><span hidden>　已枯萎 <b>0</b></span></div>
      <button data-action="close" aria-label="关闭水彩花园" title="关闭花园，植物仍会继续生长">${icon('M12 2v10M6 5a9 9 0 1 0 12 0')}</button>
      <button data-action="fold" aria-label="收起面板" title="收起面板 (Esc)">${icon('m5 9 7 7 7-7')}</button>
    </header>
    <div class="wc-body">
      <div class="wc-line">
        <strong class="wc-name"></strong>
        <button data-action="back" hidden>返回图鉴</button>
        <button data-choice="-1">${shuffle}随机</button>
      </div>
      <div class="wc-pages" role="group" aria-label="植物图鉴">
        <button data-page="0">花草与藤蔓 · 16</button>
        <button data-page="1">蕨藓与菌类 · 12</button>
      </div>
      <div class="wc-grid" role="group" aria-label="植物种类">
        ${catalogue.map(i => `<button data-choice="${i}" aria-label="${species[i][1]}" title="${species[i][1]} · 右键预览生长">${thumbnail(i)}</button>`).join('')}
      </div>
      <div class="wc-preview" hidden>
        <canvas width="460" height="334" aria-label="生长形态预览"></canvas>
        <div><span></span><button data-action="play">播放</button><time></time></div>
        <input type="range" min="0" max="1000" value="1000" aria-label="预览生长进度">
      </div>
      <div class="wc-line"><strong>生长时长</strong><span>仅用于新种植的植物</span></div>
      <div class="wc-times" role="group" aria-label="生长时长">${options(durations,'minutes',label)}</div>
      <div class="wc-line"><span>花园周期</span>
        <div class="wc-cycle" role="group" aria-label="花园周期">${options([24,48],'hours', n => n + ' 小时')}</div>
      </div>
      <div class="wc-line wc-footer"><span></span>
        <button data-action="reset">${icon('M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7')}清空</button>
        <button data-action="cancel" hidden>取消</button>
        <button data-action="confirm" hidden>确定</button>
      </div>
      <p class="wc-hint" role="status"></p>
    </div>`;
  const find = s => panel.querySelector(s);
  const action = name => find('[data-action="' + name + '"]');
  const grid = find('.wc-grid'), preview = find('.wc-preview');
  const slider = find('input'), canvas = find('canvas');
  const counts = panel.querySelectorAll('.wc-stats b');
  const foot = find('.wc-footer span');
  const name = find('.wc-name');
  let state, pending, previewKind, art, playback;
  const wind = breeze(renderPreview);

  function renderPreview(seconds) {
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, canvas.width, canvas.height);
    art.draw(c,(canvas.width-314)/2,canvas.height-314,314,seconds);
  }

  function showPage(page) {
    grid.classList.toggle('wc-woodland',page===1);
    for (const b of panel.querySelectorAll('[data-page]')) b.setAttribute('aria-pressed', String(+b.dataset.page === page));
    Array.from(grid.children).forEach((b,i) => { b.hidden = Math.floor(i/16) !== page; });
  }

  function drawPreview() {
    const t = slider.valueAsNumber / 1000;
    art = specimen(previewKind,t,42,art?.back);
    renderPreview(wind.time());
    wind.play(t===1 && !panel.hidden);
    find('.wc-preview span').textContent = stage(t) + ' · ' + Math.floor(t * 100) + '%';
    find('.wc-preview time').textContent = time(t * state.minutes * 60000);
  }
  // Playback uses the same growth functions without touching any timestamps.
  function pause() {
    cancelAnimationFrame(playback);
    playback = null;
    action('play').textContent = '播放';
  }
  function play() {
    if (playback != null) return pause();
    if (slider.valueAsNumber === 1000) slider.value = 0;
    const start = performance.now() - slider.valueAsNumber*12;
    action('play').textContent = '暂停';
    function advance(now) {
      const value = Math.min(1000,Math.max(0,Math.round((now-start)/12)));
      if (value===1000 || value-slider.valueAsNumber>=3) {
        slider.value = value;
        drawPreview();
      }
      if (value===1000) pause();
      else playback = requestAnimationFrame(advance);
    }
    playback = requestAnimationFrame(advance);
  }
  slider.oninput = () => { pause(); drawPreview(); };

  function showPreview(kind) {
    pause();
    const show = kind !== undefined;
    grid.hidden = show;
    find('.wc-pages').hidden = show;
    find('[data-choice="-1"]').hidden = show;
    preview.hidden = action('back').hidden = !show;
    wind.play(false);
    if (show) {
      previewKind = kind;
      slider.value = 0;
      drawPreview();
      play();
    }
    showName();
  }
  function showName(kind = preview.hidden ? state.choice : previewKind) {
    name.textContent = species[kind]?.[1] || '随机植物';
  }
  for (const item of grid.children) {
    item.onmouseenter = item.onfocus = () => showName(+item.dataset.choice);
    item.onmouseleave = item.onblur = () => showName();
    item.oncontextmenu = e => {
      e.preventDefault();
      confirm(null);
      showPreview(+item.dataset.choice);
    };
  }

  function confirm(task) {
    pending = task;
    action('reset').hidden = !!task;
    action('cancel').hidden = action('confirm').hidden = !task;
    footer(Date.now());
  }
  function footer(now) {
    const left = state.start + state.hours * hour - now;
    foot.textContent = pending ? (pending === 'reset' ? '清空花园并重新计时？' : '已满 24 小时，立即清空？')
      : time(Math.max(0, left)) + ' 后自动清空';
    action('reset').disabled = !state.plants.length;
  }

  panel.onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    const data = button.dataset;
    switch (data.action) {
      case 'close': return close();
      case 'fold': return fold();
      case 'back': return showPreview();
      case 'play': return play();
      case 'reset': return confirm('reset');
      case 'cancel': return confirm(null);
      case 'confirm':
        clear(pending === 'shorten');
        return confirm(null);
    }
    confirm(null);
    if ('page' in data) showPage(+data.page);
    if ('choice' in data) change('choice', +data.choice);
    if ('minutes' in data) change('minutes', +data.minutes);
    if ('hours' in data) {
      if (data.hours === '24' && state.plants.length && Date.now() >= state.start + 24 * hour) return confirm('shorten');
      change('hours', +data.hours);
    }
  };
  document.body.append(panel);
  return {
    panel,
    dispose() {
      pause();
      wind.dispose();
    },
    open(value) {
      panel.hidden = !value;
      if (!value) pause();
      wind.play(value && !preview.hidden && slider.valueAsNumber===1000);
      if (!value) confirm(null);
    },
    sync(next, temporary) {
      if (!state || state.choice !== next.choice) showPage(catalogue.indexOf(next.choice) >= 16 ? 1 : 0);
      state = next;
      for (const key of ['choice','minutes','hours']) {
        for (const b of panel.querySelectorAll('[data-' + key + ']')) {
          b.setAttribute('aria-pressed', String(+b.dataset[key] === state[key]));
        }
      }
      find('.wc-hint').textContent = temporary ? '本地存储不可用，仅本页有效'
        : panel.dataset.incomplete ? '部分插画未能加载，请刷新重试' : '';
      if (!preview.hidden) drawPreview();
      showName();
    },
    tick(now, mature, wilted) {
      counts[0].textContent = state.plants.length - mature - wilted;
      counts[1].textContent = mature;
      counts[2].parentElement.hidden = !wilted;
      counts[2].textContent = wilted;
      footer(now);
    }
  };
}
