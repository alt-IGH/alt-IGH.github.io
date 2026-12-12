// The desktop effects share a single mode and particle preference.
import { animateFibers } from './fibers.js';

const desktop = matchMedia('(min-width: 701px) and (hover: hover) and (pointer: fine)');
const mobile = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const key = 'journal-fibers';
let fibers = true, mode = '', expanded = false;
let controls, active, stop, gardenModule, colorModule;

function read(value) {
  mode = /^(garden|watercolor)(-off)?$/.test(value) ? value.split('-')[0] : '';
  fibers = value !== 'off' && !value?.endsWith('-off');
  expanded = false;
  sync();
}

function toggle(next) {
  if (!next) fibers = !!mode || !fibers;
  mode = mode === next ? '' : next;
  expanded = mode === 'watercolor';
  // Remember the previous particle preference when leaving the garden.
  const value = mode ? mode + (fibers ? '' : '-off') : (fibers ? 'on' : 'off');
  try { localStorage.setItem(key, value); } catch {}
  sync();
}

function mount() {
  const group = document.createElement('div');
  group.className = 'paper-effects';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', '背景效果');
  group.innerHTML = `
    <button type="button" class="watercolor-toggle" aria-label="水彩花园" aria-controls="watercolor-panel">
      <img width="25" height="25" alt=""><span>水彩花园</span>
    </button>
    <button type="button" class="garden-toggle" aria-label="墨迹花园" aria-describedby="garden-help">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 22Q12 15 14 7M9 17Q3 15 3 8Q10 10 9 17ZM12 12Q15 6 22 7Q19 13 12 12ZM14 8Q12 3 18 1Q18 6 14 8ZM8 19Q13 14 19 16Q14 21 8 19Z"/>
      </svg><span>墨迹花园</span>
    </button>
    <span id="garden-help" role="tooltip">
      <span>单击种植</span><span>长按添枝</span><span>轻扫拨动</span><span>双击清除</span>
    </span>
    <button type="button" class="fiber-toggle" aria-label="纤维动画">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 14 8 5l9 2 4 9-10 3-8-5 14-7-6 12L8 5"/>
        <path class="fiber-slash" d="M4 3l16 18"/>
      </svg>
    </button>`;
  const color = group.querySelector('.watercolor-toggle');
  color.querySelector('img').src = new URL('../watercolor/agaric.webp', import.meta.url);
  color.onclick = () => {
    if (mode !== 'watercolor') return toggle('watercolor');
    expanded = !expanded;
    sync();
  };
  group.querySelector('.garden-toggle').onclick = () => toggle('garden');
  group.querySelector('.fiber-toggle').onclick = () => toggle('');
  document.body.append(group);
  return group;
}

async function sync() {
  if (desktop.matches) {
    controls ??= mount();
    const button = controls.querySelector('.fiber-toggle');
    const garden = controls.querySelector('.garden-toggle');
    const color = controls.querySelector('.watercolor-toggle');
    button.title = fibers && !mode ? '关闭纤维动画' : '开启纤维动画';
    button.setAttribute('aria-pressed', String(fibers && !mode));
    garden.title = mode === 'garden' ? '退出墨迹花园' : '进入墨迹花园，在空白处种植';
    garden.setAttribute('aria-pressed', String(mode === 'garden'));
    color.title = mode !== 'watercolor' ? '开启水彩花园' : expanded ? '收起花园面板' : '展开花园面板';
    color.setAttribute('aria-pressed', String(mode === 'watercolor'));
    color.setAttribute('aria-expanded', String(expanded));
  } else {
    controls?.remove();
    controls = null;
  }
  const next = controls && !document.hidden && (mode || (fibers && 'fibers'));
  if (next === 'watercolor') stop?.setOpen?.(expanded);
  if (active === next) return;
  stop?.();
  stop = null;
  active = next;
  if (next === 'fibers') stop = animateFibers();
  if (next === 'garden') {
    gardenModule ??= import('./ink-garden.js');
    const { startGarden } = await gardenModule;
    if (active === 'garden' && !stop) stop = startGarden();
  }
  if (next === 'watercolor') {
    colorModule ??= import('./watercolor.js');
    const { startWatercolor } = await colorModule;
    if (active === next && !stop) {
      stop = startWatercolor(() => toggle('watercolor'), () => controls.querySelector('.watercolor-toggle').click());
      stop.setOpen(expanded);
    }
  }
}

if (!mobile) {
  let value;
  try { value = localStorage.getItem(key); } catch {}
  desktop.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) read(event.newValue);
  });
  read(value);
}
