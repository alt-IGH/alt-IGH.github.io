import { textZones, updateMask } from './paper-mask.js';
import { createPanel } from './watercolor-panel.js';
import { loadArt } from './watercolor-art.js';
import { breeze, specimen } from './watercolor-breeze.js';
import { storageKey, progress, wilting, wiltWindow, randomKind, restore, rollover, species, stage, time, clamp, hour } from './watercolor-state.js';

const zones = textZones + ', .post-row, .paper-effects, .admin-main, dialog[open]';
const blocked = 'a, button, input, select, textarea, label, summary, dialog, [contenteditable], [role="button"], #watercolor-panel, .wc-tooltip, .paper-effects';
const steps = 1200;
let memory;

export function startWatercolor(close, fold) {
  const events = new AbortController();
  const options = { signal: events.signal, passive: true };
  const canvas = document.createElement('canvas');
  canvas.className = 'watercolor-field';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const mask = document.createElement('canvas');
  const tip = document.createElement('div');
  tip.className = 'wc-tooltip';
  tip.hidden = true;
  tip.innerHTML = `<div><strong></strong><span></span><button type="button" title="清除这株植物">清除</button></div>
    <progress max="1"></progress><div><time></time><time></time></div>`;
  const remove = tip.querySelector('button');
  remove.onclick = () => {
    const index = state.plants.indexOf(hover);
    if (index === -1) return;
    state.plants.splice(index, 1);
    leave();
    save();
  };
  document.body.append(canvas, tip);
  const ui = createPanel({
    close, fold,
    change(key, value) {
      state[key] = value;
      save();
    },
    clear(shorten) {
      state.plants = [];
      visible = [];
      state.start = Date.now();
      if (shorten) state.hours = 24;
      leave();
      save();
    }
  });

  let state, width, height, areas, frame, timer, hover, pointer, hideTimer;
  let dirty = true, ready = false;
  const cache = new WeakMap();
  let visible = [];
  const wind = breeze(present);

  function read() {
    leave();
    visible = [];
    let raw = memory;
    if (raw === undefined) {
      try { raw = localStorage.getItem(storageKey); } catch { memory = ''; }
    }
    state = restore(raw, Date.now());
    if (!raw || rollover(state, Date.now())) save();
    else ui.sync(state, memory !== undefined);
    wake();
  }
  function save() {
    const raw = JSON.stringify(state);
    try { localStorage.setItem(storageKey, raw); memory = undefined; } catch { memory = raw; }
    ui.sync(state, memory !== undefined);
    wake();
  }

  function layout() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(2, devicePixelRatio, Math.sqrt(5000000 / (width * height)));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    areas = Array.from(document.querySelectorAll(zones), el => el.getBoundingClientRect())
      .filter(r => r.width && r.height && r.bottom > -24 && r.top < height + 24);
    updateMask(mask, width, height, zones, true);
    dirty = false;
  }

  function wake() {
    frame ??= requestAnimationFrame(draw);
  }
  function draw() {
    frame = null;
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    if (dirty) layout();
    const now = Date.now();
    if (rollover(state, now)) {
      leave();
      save();
    }
    visible = [];
    let mature = 0, wilted = 0, next = state.start + state.hours * hour;
    for (const plant of state.plants) {
      const p = progress(plant, now);
      const wilt = wilting(plant, now);
      const end = plant.born + plant.minutes * 60000;
      const step = Math.floor(p * steps);
      if (wilt === 1) wilted++;
      else if (p === 1) mature++;
      else if (wilt !== null) {
        // Long growth intervals must not slow a falling petal.
        next = Math.min(next, end, now + 100);
      } else {
        if (now < end - wiltWindow) next = Math.min(next, end - wiltWindow);
        next = Math.min(next, plant.born + (step + 1) * plant.minutes * 60000 / steps);
      }
      if (!ready) continue;
      let entry = cache.get(plant);
      if (entry?.step !== step || entry.wilt !== wilt) {
        const art = specimen(plant.kind, wilt === null ? step / steps : p, plant.seed, entry?.art.back, wilt ?? 0);
        entry = { step, wilt, art };
        cache.set(plant, entry);
      }
      const size = species[plant.kind][2] * (.87 + (plant.seed % 32) / 120);
      const bottom = Math.max(32, plant.v * height);
      const center = Math.max(18, Math.min(width-18, plant.u * width));
      const side = Math.min(size, bottom * 1.08, Math.max(70, Math.min(center,width-center)*2.55));
      visible.push({ plant, art: entry.art, side, left: center - side/2, top: bottom - side * .9 });
    }
    visible.sort((a,b) => a.plant.v - b.plant.v);
    present(wind.time());
    wind.play(ready && mature > 0);
    ui.tick(now, mature, wilted);
    if (pointer) inspect(pointer);
    if (hover) updateTip(hover);
    // Keep the text clock accurate without repainting mature plants.
    function tick() {
      const current = Date.now();
      if (current >= next || current < now) return wake();
      if (!ui.panel.hidden) ui.tick(current, mature, wilted);
      if (hover) updateTip(hover);
      timer = setTimeout(tick, Math.min(1000, next-current));
    }
    clearTimeout(timer);
    timer = setTimeout(tick, Math.min(1000, next-now));
  }

  function present(seconds) {
    ctx.clearRect(0,0,width,height);
    for (const { art, side, left, top } of visible) art.draw(ctx,left,top,side,seconds);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask,0,0,width,height);
    ctx.globalCompositeOperation = 'source-over';
  }

  function free(e) {
    if (e.pointerType !== 'mouse' || !e.target?.closest || e.target.closest(blocked)) return false;
    if (dirty) layout();
    return !areas.some(r => e.clientX >= r.left - 5 && e.clientX <= r.right + 5 &&
      e.clientY >= r.top - 5 && e.clientY <= r.bottom + 5);
  }

  function hit(x, y) {
    // Sample the specimen, not its transparent bounding square.
    for (let i = visible.length - 1; i >= 0; i--) {
      const { art, side, left, top, plant } = visible[i];
      const dx = (x - left) / side, dy = (y - top) / side;
      if (dx < 0 || dx > 1 || dy < 0 || dy > 1) continue;
      if (Math.hypot(dx-.5,dy-.9)*side <= 6) return plant;
      if (art.hit(dx,dy,Math.ceil(3*art.back.width/side))) return plant;
    }
  }
  function plant(e) {
    if (e.button || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || !free(e)) return;
    if (hit(e.clientX, e.clientY)) return;
    const born = Date.now();
    rollover(state, born);
    const kind = state.choice === -1 ? randomKind() : state.choice;
    state.plants.push({ kind, u: clamp(e.clientX / width), v: clamp(e.clientY / height),
      seed: Math.floor(Math.random() * 4294967296), born, minutes: state.minutes });
    save();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const ripple = document.createElement('i');
      ripple.className = 'wc-ripple';
      ripple.style.left = e.clientX + 'px';
      ripple.style.top = e.clientY + 'px';
      canvas.after(ripple);
      ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
    }
  }

  function updateTip(item) {
    const now = Date.now();
    const p = progress(item, now);
    const wilt = wilting(item, now);
    const status = wilt === null ? stage(p) : wilt === 1 ? '已枯萎' : '枯萎中';
    const total = item.minutes * 60000;
    tip.querySelector('strong').textContent = species[item.kind][1];
    tip.querySelector('span').textContent = status + ' · ' + Math.floor(p * 100) + '%';
    tip.querySelector('progress').value = p;
    tip.querySelector('time').textContent = '已生长 ' + time(p * total);
    tip.querySelector('time:last-child').textContent = '剩余 ' + time(total - Math.floor(p * total / 1000) * 1000);
  }
  function showTip(item, x, y) {
    hover = item;
    updateTip(item);
    remove.setAttribute('aria-label', '清除这株' + species[item.kind][1]);
    tip.hidden = false;
    const right = ui.panel.hidden ? width : ui.panel.getBoundingClientRect().left;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let left = x + 12, top = y - h / 2;
    if (left + w + 8 > right) {
      left = x - w - 12;
      if (left < 8) {
        // Neither side fits between the viewport edge and the open panel.
        left = Math.max(8, Math.min(x - w / 2, right - w - 8));
        top = y > h + 20 ? y - h - 12 : y + 12;
      }
    }
    tip.style.left = left + 'px';
    tip.style.top = Math.max(8, Math.min(top, height - h - 68)) + 'px';
  }
  function hideTip() {
    clearTimeout(hideTimer);
    hideTimer = hover = null;
    tip.hidden = true;
  }
  function inspect(e) {
    pointer = e;
    const overTip = tip.contains(e.target);
    const can = free(e);
    const item = can && hit(e.clientX, e.clientY);
    document.documentElement.classList.toggle('plantable', can && !item);
    // Keep the card stationary and allow time to cross the gap to its button.
    if (overTip || item) {
      clearTimeout(hideTimer);
      hideTimer = null;
      if (item && item !== hover) showTip(item, e.clientX, e.clientY);
    } else if (hover) {
      hideTimer ??= setTimeout(hideTip, 300);
    }
  }
  function leave() {
    pointer = null;
    hideTip();
    document.documentElement.classList.remove('plantable');
  }
  function refresh() {
    leave();
    dirty = true;
    wake();
  }

  const resize = new ResizeObserver(refresh);
  document.querySelectorAll(zones + ', main, .post-index').forEach(el => resize.observe(el));
  const changes = new MutationObserver(refresh);
  const main = document.querySelector('main');
  if (main) changes.observe(main, { subtree: true, childList: true, attributeFilter: ['hidden','open'] });
  window.addEventListener('resize', refresh, options);
  window.addEventListener('scroll', refresh, options);
  window.addEventListener('pointermove', inspect, options);
  window.addEventListener('click', plant, options);
  window.addEventListener('blur', leave, options);
  window.addEventListener('pageshow', read, options);
  window.addEventListener('storage', e => {
    if (e.key === storageKey || e.key === null) read();
  }, options);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !ui.panel.hidden) fold();
  }, options);
  document.documentElement.addEventListener('pointerleave', leave, options);
  read();
  loadArt().then(complete => {
    if (events.signal.aborted) return;
    ready = true;
    if (!complete) ui.panel.dataset.incomplete = 'true';
    ui.sync(state, memory !== undefined);
    wake();
  });
  function stop() {
    events.abort();
    wind.dispose();
    ui.dispose();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    resize.disconnect();
    changes.disconnect();
    leave();
    canvas.remove();
    tip.remove();
    document.querySelectorAll('.wc-ripple').forEach(el => el.remove());
    ui.panel.remove();
  }
  stop.setOpen = value => {
    ui.open(value);
    leave();
    wake();
  };
  return stop;
}
