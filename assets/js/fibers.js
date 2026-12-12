// Only mount on the site's desktop layout with a mouse or trackpad.
// iPadOS can report a desktop platform when a trackpad is connected.
const desktop = matchMedia('(min-width: 701px) and (hover: hover) and (pointer: fine)');
const mobile = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const key = 'journal-fibers';
const linkRange = 64;
let enabled = true;
let button;
let stop;

function sync() {
  if (!desktop.matches) {
    button?.remove();
    button = null;
  } else {
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'fiber-toggle';
      button.setAttribute('aria-label', '纤维动画');
      button.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 14 8 5l9 2 4 9-10 3-8-5 14-7-6 12L8 5"/>
        <path class="fiber-slash" d="M4 3l16 18"/>
      </svg>`;
      button.onclick = () => {
        enabled = !enabled;
        try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
        sync();
      };
      document.body.append(button);
    }
    button.title = enabled ? '关闭纤维动画' : '开启纤维动画';
    button.setAttribute('aria-pressed', String(enabled));
  }
  if (button && enabled && !document.hidden) {
    stop ??= animate();
  } else {
    stop?.();
    stop = null;
  }
}

if (!mobile) {
  try { enabled = localStorage.getItem(key) !== 'off'; } catch {}
  desktop.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      enabled = event.newValue !== 'off';
      sync();
    }
  });
  sync();
}

const random = (low, high) => low + Math.random() * (high - low);
const smooth = t => t * t * (3 - 2 * t);

function animate() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.className = 'fiber-field';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);

  const mask = document.createElement('canvas');
  const zones = '.header-inner, .site-footer, .journal-intro, .space-links, .archive, #quick-note, ' +
    '.journal-pages :is(.index-header, h3, .post-row-date, .post-actions, .index-archive-link, .index-message), ' +
    '.reading-width, .journal-cover, #login, #library, #writing';
  let width, height, frame, last, time = 0;
  const particles = [];
  let collected = 0;
  let resize = true, refreshMask = true;
  const mouse = { active: false, travel: 0, speed: 0, x: 0, y: 0, lastMove: -Infinity };
  const observer = new ResizeObserver(() => { refreshMask = true; });
  document.querySelectorAll(zones + ', .post-index').forEach(zone => observer.observe(zone));
  const list = document.querySelector('.journal-pages .post-list');
  const changes = new MutationObserver(() => { refreshMask = true; });
  if (list) changes.observe(list, { childList: true, subtree: true, attributeFilter: ['hidden'] });

  // A small, cached alpha map fades both particles and continuous strokes
  // through the same soft margin, even when a thread crosses the text.
  function updateMask() {
    const scale = 8;
    const w = mask.width = Math.ceil(width / scale);
    const h = mask.height = Math.ceil(height / scale);
    const layer = mask.getContext('2d');
    const pixels = layer.createImageData(w, h);
    const feather = Math.min(78, width * .07);
    for (const zone of document.querySelectorAll(zones)) {
      const { left, top, right, bottom } = zone.getBoundingClientRect();
      if (left === right || top === bottom || bottom < -feather || top > height + feather) continue;
      const start = Math.max(0, Math.floor((left - feather) / scale));
      for (let j = Math.max(0, Math.floor((top - feather) / scale)); j < h && j * scale < bottom + feather; j++) {
        const y = (j + .5) * scale;
        const dy = Math.max(top - y, y - bottom, 0);
        for (let i = start; i < w && i * scale < right + feather; i++) {
          const x = (i + .5) * scale;
          const dx = Math.max(left - x, x - right, 0);
          const fade = smooth(Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / feather));
          const index = (j * w + i) * 4 + 3;
          pixels.data[index] = Math.max(pixels.data[index], 225 * fade);
        }
      }
    }
    layer.putImageData(pixels, 0, 0);
    refreshMask = false;
  }

  function fit() {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(4000000 / (width * height)));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = ctx.strokeStyle = '#292929';
    ctx.lineCap = 'round';
    const count = Math.min(620, Math.ceil(width * height / 3500));
    if (particles.length > count) particles.length = count;
    while (particles.length < count) {
      const u = Math.random(), v = Math.random();
      particles.push({
        u, v, x: u * width, y: v * height, vx: 0, vy: 0,
        phase: random(0, Math.PI * 2), speed: random(.14, .32),
        size: random(.85, 1.75), strength: random(.78, 1.28),
        orbit: Math.sqrt(Math.random()), spin: random(.32, .72),
        grip: 0, cooldown: 0
      });
    }
    refreshMask = true;
    resize = false;
  }

  function move(dt, elapsed) {
    // Integrate the whole path between frames, including quick reversals.
    const speed = Math.min(3500, mouse.travel * 1000 / Math.max(1, elapsed));
    mouse.travel = 0;
    mouse.speed += (speed - mouse.speed) * (1 - Math.exp(-dt / .065));
    const radius = Math.sqrt(36 ** 2 + collected * 78);
    collected = 0;
    for (const p of particles) {
      const t = time * p.speed + p.phase;
      const homeX = p.u * width + 32 * Math.sin(t) + 14 * Math.cos(t * 1.93);
      const homeY = p.v * height + 36 * Math.cos(t * .83) + 12 * Math.sin(t * 1.64);
      const distance = Math.hypot(mouse.x - p.x, mouse.y - p.y);
      const near = smooth(Math.max(0, 1 - distance / 124));
      const slip = mouse.active
        ? smooth(Math.min(1, Math.max(0, (mouse.speed / p.strength - 350) / 900)))
        : 1;

      // Once caught, a point no longer depends on its original position.
      // Different strengths let a moderate flick shed only part of the net.
      p.cooldown = Math.max(0, p.cooldown - dt);
      const before = p.grip;
      const catchRate = p.cooldown ? 0 : 9 * (before > .5 ? 1 : near) * (1 - slip) ** 3;
      const releaseRate = 23 * slip + (before < .5 ? 3 * (1 - near) : 0);
      const rate = catchRate + releaseRate;
      if (rate) p.grip += (catchRate / rate - before) * (1 - Math.exp(-rate * dt));
      if (before >= .5 && p.grip < .5) p.cooldown = .72;
      collected += p.grip;

      // Distribute targets over a slowly breathing disc, with a faster inner flow.
      const angle = p.phase + time * p.spin;
      const r = 9 + radius * p.orbit * (1 + .12 * Math.sin(t * 2));
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const hold = p.grip ** 2;
      const free = 1 - hold;
      const kick = Math.max(0, before - p.grip) * (mouse.active ? 430 : 100);
      const drag = Math.exp(-(free * 2 + hold * 19) * dt);
      const ax = (homeX - p.x) * free * 1.35 + (mouse.x + r * cos - p.x) * hold * 155;
      const ay = (homeY - p.y) * free * 1.35 + (mouse.y + r * sin - p.y) * hold * 155;
      p.vx = (p.vx + ax * dt + cos * kick) * drag;
      p.vy = (p.vy + ay * dt + sin * kick) * drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function weave() {
    // Points move slowly, so the previous frame is already almost sorted.
    particles.sort((a, b) => a.x - b.x);
    ctx.lineWidth = .72;
    const tightRange = 24 + 24 / (1 + collected / 20);
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      ctx.globalAlpha = .32 + a.grip * .16;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.size, 0, Math.PI * 2);
      ctx.fill();
      for (let j = i - 1; j >= 0; j--) {
        const b = particles[j];
        const dx = a.x - b.x;
        if (dx > linkRange) break;
        const dy = a.y - b.y;
        const hold = (a.grip + b.grip) / 2;
        const limit = linkRange + (tightRange - linkRange) * hold;
        const d2 = dx * dx + dy * dy;
        if (d2 >= limit * limit) continue;
        ctx.globalAlpha = (.28 + .08 * hold) * smooth(1 - d2 / (limit * limit));
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    const elapsed = now - (last ?? now);
    if (last != null && elapsed < (now - mouse.lastMove < 1000 ? 15 : 31)) return;
    last = now;
    const dt = Math.min(elapsed / 1000, .05);
    time += dt;
    if (resize) fit();
    if (refreshMask) updateMask();
    ctx.clearRect(0, 0, width, height);
    move(dt, elapsed);
    weave();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask, 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  }

  const events = new AbortController();
  const options = { signal: events.signal, passive: true };
  const release = () => {
    mouse.active = false;
    mouse.travel = mouse.speed = 0;
    mouse.lastMove = performance.now();
  };
  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    if (mouse.active) mouse.travel += Math.hypot(event.clientX - mouse.x, event.clientY - mouse.y);
    mouse.active = true;
    mouse.lastMove = performance.now();
    mouse.x = event.clientX;
    mouse.y = event.clientY;
  }, options);
  document.documentElement.addEventListener('pointerleave', release, options);
  window.addEventListener('blur', release, options);
  window.addEventListener('resize', () => { resize = true; }, options);
  window.addEventListener('scroll', () => { refreshMask = true; }, options);
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    events.abort();
    observer.disconnect();
    changes.disconnect();
    canvas.remove();
  };
}
