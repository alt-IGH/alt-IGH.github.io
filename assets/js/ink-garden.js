import { specimen } from './botany.js';
import { textZones, updateMask } from './paper-mask.js';

const key = 'journal-ink-garden-v1';
const limit = 64;
const zones = textZones + ', .post-row, .paper-effects, .admin-main, dialog[open]';
const interactive = 'a, button, summary, input, select, textarea, label, [contenteditable], [role="button"], dialog';
const random = (a, b) => a + Math.random() * (b - a);
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
let saved = [];
let memoryOnly = false;

function valid(d) {
  return d && Number.isInteger(d.seed) && [0, 1, 2, 3, 4].includes(d.kind)
    && [d.u, d.v, d.lean, d.size].every(Number.isFinite)
    && d.u >= 0 && d.u <= 1 && d.v >= 0 && d.v <= 1
    && Math.abs(d.lean) <= 1 && d.size >= .3 && d.size <= 1.5;
}

function readGarden() {
  if (memoryOnly) return saved;
  try {
    const data = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(data)) saved = data.filter(valid).slice(-limit);
  } catch {}
  return saved;
}

// Cache each mature specimen on its own small sheet. Movement then only
// needs to bend the sheet about its root, even for a fern with 500 leaflets.
function sprout(data, born = -Infinity) {
  const { nodes, duration, draw } = specimen(data);
  const pad = Math.ceil(60 * data.size);
  const xs = nodes.map(p => p.x), ys = nodes.map(p => p.y);
  const left = Math.floor(Math.min(...xs)) - pad, top = Math.floor(Math.min(...ys)) - pad;
  const w = Math.ceil(Math.max(...xs)) + pad - left;
  const h = Math.ceil(Math.max(...ys)) + pad - top;
  const sheet = document.createElement('canvas');
  const ratio = Math.min(2, Math.max(1.5, devicePixelRatio));
  sheet.width = Math.ceil(w * ratio);
  sheet.height = Math.ceil(h * ratio);
  const c = sheet.getContext('2d');
  c.scale(sheet.width / w, sheet.height / h);
  c.translate(-left, -top);
  let paint = draw;
  let bend = 0, speed = 0;
  return {
    data,
    near(x, y, radius) {
      if (x < left - radius || x > left + w + radius || y < top - radius || y > top + h + radius) return false;
      return nodes.some(p => (p.x - x) ** 2 + (p.y - y) ** 2 <= radius ** 2);
    },
    brush(force) {
      speed = clamp(speed + force, -1.32, 1.32);
    },
    render(ctx, age, dt) {
      const elapsed = age - born;
      if (paint) {
        c.clearRect(left, top, w, h);
        paint(c, elapsed);
        if (elapsed >= duration) paint = null;
      }
      speed = (speed - 112 * bend * dt) * Math.exp(-6.2 * dt);
      bend += speed * dt;
      if (Math.abs(bend) + Math.abs(speed) < .001) speed = bend = 0;
      ctx.transform(1, 0, -bend, 1, 0, 0);
      ctx.drawImage(sheet, left, top, w, h);
      return !!paint || !!bend || !!speed;
    }
  };
}

export function startGarden() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.className = 'garden-field';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const mask = document.createElement('canvas');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const options = { signal: events.signal, passive: true };
  let plants = readGarden().map(d => sprout(d));
  let width, height, areas, frame, last, hold, notice, dirty = true;

  function hideNotice() {
    clearTimeout(notice);
    document.querySelector('.garden-full')?.remove();
  }

  function full() {
    hideNotice();
    const status = document.createElement('span');
    status.className = 'garden-full';
    status.setAttribute('role', 'status');
    status.textContent = '花园已满，双击腾出空地';
    document.querySelector('.paper-effects').append(status);
    notice = setTimeout(hideNotice, 2600);
  }

  function save() {
    saved = plants.map(p => p.data);
    try { localStorage.setItem(key, JSON.stringify(saved)); } catch { memoryOnly = true; }
  }

  function layout() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(5000000 / (width * height)));
    if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
    if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    areas = Array.from(document.querySelectorAll(zones), el => el.getBoundingClientRect())
      .filter(r => r.width && r.height && r.bottom > -24 && r.top < height + 24);
    updateMask(mask, width, height, zones, true);
    dirty = false;
  }

  function wake() {
    frame ??= requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = null;
    if (dirty) layout();
    const dt = Math.min(.035, (now - (last ?? now)) / 1000);
    last = now;
    ctx.clearRect(0, 0, width, height);
    let moving = false;
    for (const plant of plants) {
      ctx.save();
      ctx.translate(plant.data.u * width, plant.data.v * height);
      if (plant.render(ctx, now, dt)) moving = true;
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask, 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    if (moving) wake();
  }

  function free(x, y, margin = 4) {
    return x >= 0 && x <= width && y >= 0 && y <= height &&
      !areas.some(r => x >= r.left - margin && x <= r.right + margin &&
        y >= r.top - margin && y <= r.bottom + margin);
  }

  function canPlant(e) {
    if (dirty) layout();
    return !e.target.closest(interactive) && free(e.clientX, e.clientY);
  }

  function plant(x, y, parent) {
    if (dirty) layout();
    if (!free(x, y)) return;
    // A tall but narrow page margin calls for a smaller, more upright plant.
    function clearance(side) {
      let space = Math.min(110, side < 0 ? x : width - x);
      for (const r of areas) {
        if (r.top > y || r.bottom < y - 118) continue;
        const gap = side < 0 ? x - r.right : r.left - x;
        if (gap >= 0) space = Math.min(space, Math.max(0, gap - 12));
      }
      return space;
    }
    const left = clearance(-1), right = clearance(1);
    const room = clamp((left + right) / 150, .48, 1);
    const bias = (right - left) / 180;
    // Give the new fungal habitats a little more room than any one plant family.
    let kind = Math.min(4, Math.floor(Math.random() * 6));
    if (parent && Math.random() < .66) kind = parent.kind;
    if (y < 66 || ![-1, 0, 1].some(s => free(x + 24 * s, y - 46))) kind = 3;
    const data = {
      seed: Math.floor(Math.random() * 4294967296),
      u: x / width, v: y / height, kind, offshoot: !!parent,
      companion: kind < 3 && Math.random() < (parent ? .12 : .29),
      lean: clamp(bias + room * random(-.39, .39), -.83, .83),
      size: Math.min(random(.78, 1.3) * (parent ? .74 : 1), Math.max(.42, y / [148, 148, 148, 64, 98][kind]), room * 1.3)
    };
    plants.push(sprout(data, reduced.matches ? -Infinity : performance.now()));
    save();
    wake();
    return data;
  }

  function release() {
    clearTimeout(hold);
    hold = null;
  }

  function down(e) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !canPlant(e)) return;
    release();
    if (plants.length >= limit) return full();
    const x = e.clientX, y = e.clientY;
    const first = plant(x, y);
    if (!first) return;
    let index = 0;
    function spread() {
      if (plants.length >= limit) return full();
      const side = ++index % 2 ? 1 : -1;
      const dx = side * random(.84, 1.1) * Math.min(175, 5 + index * 12);
      const dy = random(-5, 7);
      // Grow back into the page when the next shoot would cross the edge.
      if (!plant(x + dx, y + dy, first) && !plant(x - dx, y + dy, first)) {
        plant(x + random(-22, 22), y, first);
      }
      hold = setTimeout(spread, 690);
    }
    hold = setTimeout(spread, 430);
  }

  function clear(e) {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !canPlant(e)) return;
    release();
    hideNotice();
    plants = plants.filter(p => !p.near(e.clientX - p.data.u * width, e.clientY - p.data.v * height, 38));
    save();
    wake();
  }

  function move(e) {
    if (e.pointerType !== 'mouse') return;
    document.documentElement.classList.toggle('plantable', canPlant(e));
    if (!(e.buttons & 1)) release();
    if (reduced.matches) return;
    for (const p of plants) {
      const dx = e.clientX - p.data.u * width, dy = e.clientY - p.data.v * height;
      if (!p.near(dx, dy, 39)) continue;
      p.brush((e.movementX + Math.abs(e.movementY) * (dx < 0 ? 1 : -1) * .52) * .017);
      wake();
    }
  }

  function refresh() {
    dirty = true;
    wake();
  }
  function leave() {
    release();
    document.documentElement.classList.remove('plantable');
  }
  const resize = new ResizeObserver(refresh);
  document.querySelectorAll(zones + ', main, .post-index').forEach(el => resize.observe(el));
  const changes = new MutationObserver(refresh);
  const main = document.querySelector('main');
  if (main) changes.observe(main, { subtree: true, childList: true, attributeFilter: ['hidden', 'open'] });
  window.addEventListener('resize', refresh, options);
  window.addEventListener('scroll', () => { leave(); refresh(); }, options);
  window.addEventListener('pointerdown', down, options);
  window.addEventListener('pointerup', release, options);
  window.addEventListener('pointercancel', leave, options);
  window.addEventListener('pointermove', move, options);
  window.addEventListener('dblclick', clear, options);
  window.addEventListener('blur', leave, options);
  window.addEventListener('storage', e => {
    if (e.key !== key && e.key !== null) return;
    plants = readGarden().map(d => sprout(d));
    wake();
  }, options);
  document.documentElement.addEventListener('pointerleave', leave, options);
  wake();
  return () => {
    leave();
    hideNotice();
    events.abort();
    resize.disconnect();
    changes.disconnect();
    cancelAnimationFrame(frame);
    canvas.remove();
  };
}
