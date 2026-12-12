import { growFungi } from './fungi.js';

// Angles are measured clockwise from the upright stem. All coordinates
// and growth times are relative to this root and the instant of planting.
const turn = Math.PI * 2;
const root = { x: 0, y: 0 };
const step = (p, a, d) => ({ x: p.x + Math.sin(a) * d, y: p.y - Math.cos(a) * d });
const mix = (x, y, t) => x + (y - x) * t;

export function specimen({ seed, kind, lean, size, offshoot, companion }) {
  // Seed only the construction pass. No flicker, even in the finest hatching.
  function rand(lo, hi) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return mix(lo, hi, seed / 4294967296);
  }
  const sign = () => rand(0, 1) < .5 ? -1 : 1;
  const count = (a, b) => Math.floor(rand(a, b + 1));
  const marks = [], nodes = [root];
  let duration = 0;
  function mark(start, span, paint) {
    marks.push({ start, span, paint });
    duration = Math.max(duration, start + span);
  }

  function dot(p, radius, start, ink = .65) {
    mark(start, 160, (c, t) => {
      c.globalAlpha = ink * t;
      c.beginPath();
      c.arc(p.x, p.y, radius * t, 0, turn);
      c.fill();
    });
  }

  function line(p, q, start, span, width, ink = .74) {
    mark(start, span, (c, t) => {
      c.globalAlpha = ink;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(mix(p.x, q.x, t), mix(p.y, q.y, t));
      c.stroke();
    });
  }

  // Integrate a gently turning, tapered pen stroke. Side shoots get
  // both the tangent and the exact arrival time at their attachment.
  function stem(p, angle, bend, length, start, span, width, rough = .04) {
    const n = Math.ceil(length / 4);
    const points = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = angle + bend * t + Math.sin(t * 6) * bend * .13 + rand(-rough, rough);
      const time = start + span * t;
      points.push({ p, a, time });
      nodes.push(p);
      if (i === n) break;
      const q = step(p, a, length / n);
      line(p, q, time, span / n, Math.max(.45, width * (1 - t * .66)), rand(.65, .91));
      p = q;
    }
    return fraction => points[Math.round(fraction * n)];
  }

  // Two unequal outlines, a midrib and oblique veins. Rounder blades
  // with translucent paper centres also serve as petals and glumes.
  function blade(p, angle, length, breadth, start, shade, round = false, curl = rand(-.16, .16)) {
    const span = rand(250, 490), offset = length * curl;
    const waist = rand(.44, .68);
    const ribs = breadth > 2.6 && !round ? count(3, 6) : 0;
    mark(start, span, (c, t) => {
      c.save();
      c.translate(p.x, p.y);
      c.rotate(angle + curl * (1 - t));
      const h = length * t, w = breadth * t * t, b = offset * t;
      const top = round ? 1.15 : .78;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-w * .42, -h * .2, b - w * 1.32, -h * top, 0, -h);
      c.bezierCurveTo(b + w * 1.21, -h * (round ? top : waist), w * .56, -h * .18, 0, 0);
      if (round) {
        c.fillStyle = 'white';
        c.globalAlpha = .9;
        c.fill();
        c.fillStyle = '#171715';
      }
      c.globalAlpha = shade;
      c.fill();
      c.lineWidth = .56;
      c.globalAlpha = .74 * t;
      c.stroke();
      if (length > 7) {
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(b * .72, -h * .46, b * .22, -h * .91);
        for (let i = 1; i <= ribs; i++) {
          const u = i / (ribs + 2);
          for (const side of [-1, 1]) {
            c.moveTo(b * u * (1 - u) * 1.55, -h * u);
            c.lineTo(b * .4 + side * w * Math.sin((u + .12) * Math.PI) * .52, -h * (u + .14));
          }
        }
        c.lineWidth = .42;
        c.globalAlpha = .59 * t;
        c.stroke();
      }
      c.restore();
    });
  }

  function fern() {
    const fronds = offshoot ? 1 : count(2, 3);
    const fine = rand(0, 1) < .58;
    const side = lean < 0 ? -1 : 1;
    for (let j = 0; j < fronds; j++) {
      const dir = j === 1 ? -side : side;
      const length = (j === 0 ? rand(125, 165) : rand(69, 120)) * size;
      const start = lean * .58 + dir * (j === 2 ? .65 : j * .25);
      const spine = stem(root, start, dir * rand(.4, 1.12) * Math.min(size, 1), length, j * 275, length * 9, 1.38);
      const pairs = Math.floor(length / (fine ? 9 : 6)) + 2;
      for (let i = 0; i < pairs; i++) {
        const f = i / pairs;
        for (const s of [-1, 1]) {
          const { p, a, time } = spine(.14 + .84 * (i + (s === 1 ? .38 : 0)) / pairs);
          const l = length * rand(.16, .22) * (.33 + .67 * Math.sin((f * .85 + .15) * Math.PI)) * (1 - f * .48);
          const dir = a + s * (1.32 - .77 * f + rand(-.13, .13));
          const ink = rand(.13, .49);
          if (fine && l > 11) {
            const pinna = stem(p, dir, -s * .38, l, time, 310, .62);
            for (let k = 0; k < 8; k++) {
              const tip = pinna(.1 + k * .12);
              blade(tip.p, tip.a + (k % 2 ? 1 : -1) * .82, l * (.28 - k * .018), l * .045, tip.time, ink * .72);
            }
          } else {
            blade(p, dir - s * .15, l, l * rand(.11, .18), time, ink, false, s * .14);
          }
        }
      }
      const tip = spine(1);
      blade(tip.p, tip.a, length * .066, 1.25, tip.time, .28);
    }
  }

  function flower({ p, a, time }, radius, type) {
    if (type === 0) {
      const n = count(6, 13);
      for (let i = 0; i < n; i++) {
        const angle = a + turn * i / n + rand(-.07, .07);
        blade(p, angle, radius * rand(.72, 1.12), radius * 3 / n, time + i * 16, rand(.01, .14), true);
      }
      dot(p, radius * .21, time + 210, .82);
      for (let i = 0; i < 24; i++) {
        dot(step(p, turn * i / 24, radius * rand(.14, .32)), rand(.34, .95), time + 240 + i * 5);
      }
    } else if (type === 1) {
      // Downy seed head, with separate forked tufts at the end of each ray.
      const n = count(28, 41);
      for (let i = 0; i < n; i++) {
        const angle = turn * i / n + rand(-.12, .12);
        const q = step(p, angle, radius * rand(.67, 1.22));
        const delay = time + rand(0, 250);
        line(p, q, delay, 315, .5, rand(.26, .6));
        for (const d of [-.95, -.48, 0, .57, 1]) {
          line(q, step(q, angle + d, rand(1.5, 3.8)), delay + 315, 160, .44, .55);
        }
      }
      dot(p, 1.6, time, .83);
    } else if (type === 2) {
      const ear = stem(p, a, rand(-.35, .35), radius * 3.6, time, 480, .72);
      for (let i = 0; i < 14; i++) {
        const bud = ear(i / 14);
        const angle = bud.a + (i % 2 ? -1 : 1) * rand(.32, .88);
        const l = radius * rand(.46, .95);
        blade(bud.p, angle, l, l * .2, bud.time, rand(.2, .7));
        line(bud.p, step(bud.p, angle, l * 1.75), bud.time, 380, .41, .56);
      }
    } else {
      for (let i = 0; i < 12; i++) {
        const angle = a - 1.23 + i * .21;
        const q = step(p, angle, radius * rand(1.1, 1.65));
        line(p, q, time, 320, .53);
        for (let j = -2; j <= 2; j++) {
          const tip = step(q, angle + j * .52, rand(1.8, 4));
          line(q, tip, time + 320, 130, .46);
          dot(tip, rand(.44, 1), time + 440);
        }
      }
    }
  }

  function meadow() {
    const type = count(0, 3), shoots = offshoot ? 1 : count(2, 4);
    const height = size * rand(86, 148);
    for (let j = 0; j < shoots; j++) {
      const a = lean + (j ? (j % 2 ? 1 : -1) * rand(.22, .63) * Math.min(size, 1) : 0);
      const h = height * (j ? rand(.48, .95) : 1);
      const stalk = stem(root, a, -a * .68 + rand(-.34, .34), h, j * 146, h * 8.8, rand(.85, 1.43));
      for (let k = 0; k < 4; k++) {
        const bud = stalk(rand(.08, .7));
        const l = (1 - k * .13) * rand(17, 36) * size;
        blade(bud.p, bud.a + (k % 2 ? 1 : -1) * rand(.3, 1.18), l, l * (type === 2 ? .05 : .13), bud.time, rand(.08, .33));
      }
      flower(stalk(1), rand(8, 14) * size, type);
    }
    for (let j = 0; j < (offshoot ? 3 : 9); j++) {
      blade(root, lean + rand(-1, 1), rand(15, 58) * size, rand(.6, 1.72), rand(60, 580), rand(.11, .41), false, rand(-.41, .41));
    }
  }

  function shrub() {
    const leafiness = rand(.25, .8);
    function fork(p, a, length, start, depth) {
      const twig = stem(p, a, rand(-.33, .33), length, start, length * 10, .55 + depth * .42, .15);
      const tip = twig(1);
      if (depth > 0) {
        const side = sign();
        fork(tip.p, tip.a + side * rand(.09, .54), length * rand(.64, .88), tip.time, depth - 1);
        const bud = twig(rand(.52, .94));
        fork(bud.p, bud.a - side * rand(.34, 1.02), length * rand(.47, .79), bud.time, depth - 1);
        if (depth > 2) {
          const low = twig(rand(.3, .51));
          fork(low.p, low.a + side * rand(.55, 1.07), length * .72, low.time + 100, depth - 2);
        }
      } else dot(tip.p, rand(.4, 1), tip.time);
      if (depth < 2 && rand(0, 1) < leafiness) {
        const bud = twig(rand(.4, .97));
        blade(bud.p, bud.a + sign() * rand(.36, 1.18), rand(7, 17) * size, rand(1.56, 3.85) * size, bud.time, rand(.12, .69));
      }
    }
    fork(root, lean, rand(38, 59) * size, 0, offshoot ? 3 : count(4, 5));
  }

  function mushroom(p, r, start) {
    const h = r * rand(1.45, 2.85);
    const stalk = stem(p, lean * .5 + rand(-.35, .35), rand(-.22, .22), h, start, 580, 1.7);
    const tip = stalk(1);
    line({ x: p.x + 2, y: p.y }, { x: tip.p.x + 1.4, y: tip.p.y }, start, 580, .72);
    const dome = rand(.62, 1.23);
    mark(tip.time, 530, (c, t) => {
      c.save();
      c.translate(tip.p.x, tip.p.y);
      c.rotate(tip.a * .63);
      const w = r * t, h = w * dome;
      c.beginPath();
      c.moveTo(-w, 0);
      c.bezierCurveTo(-w * .87, -h, w * .57, -1.65 * h, w, 0);
      c.bezierCurveTo(w, .24 * w, -.94 * w, .29 * w, -w, 0);
      c.globalAlpha = t;
      c.fillStyle = 'white';
      c.fill();
      c.lineWidth = .87;
      c.stroke();
      c.beginPath();
      c.moveTo(-w, 0);
      c.quadraticCurveTo(0, -w * .3, w, 0);
      for (let k = -8; k <= 8; k++) {
        const x = k / 9;
        c.moveTo(x * w, (1 - x * x) * w * .18);
        c.lineTo(x * w * .65, -w * .08);
        c.moveTo(x * w, -w * .17 * (1 - x * x));
        c.quadraticCurveTo(x * w * .9, -h * .47, x * w * .42, -h * (.73 - x * x * .25));
      }
      c.globalAlpha = t * .64;
      c.lineWidth = .47;
      c.stroke();
      c.restore();
    });
  }

  function moss(withMushrooms = true) {
    const extent = rand(38, 65) * size;
    const fungi = withMushrooms && rand(0, 1) < .63 ? count(1, 3) : 0;
    for (let j = 0; j < fungi; j++) {
      mushroom({ x: (j - .5) * 15 * size, y: -4 }, (j ? rand(6, 12) : rand(12, 19)) * size, 280 + j * 230);
    }
    for (const s of [-1, 1]) {
      const track = stem(root, s * 1.54, rand(-.12, .12), extent * rand(.68, 1.2), 0, 900, .83, .28);
      const density = Math.ceil(extent * .31);
      for (let i = 0; i < density; i++) {
        const base = track(i / density);
        const h = size * rand(6, 23) * (1 - .6 * i / density);
        const a = rand(-.8, .8);
        const shoot = stem(base.p, a, -.5 * a, h, base.time, 270, .69);
        for (let j = 1; j <= 5; j++) {
          const bud = shoot(j / 5);
          blade(bud.p, bud.a + (j % 2 ? 1 : -1) * rand(.47, 1.15), rand(2.1, 6), rand(.64, 1.28), bud.time, rand(.12, .44));
        }
        if (rand(0, 1) < .14) {
          const tip = shoot(1);
          const spore = stem(tip.p, a, rand(-.8, .8), rand(9, 25) * size, tip.time, 420, .65)(1);
          blade(spore.p, spore.a + .8, 4.6, 1.47, spore.time, .74, true);
        }
      }
    }
  }

  // Broken soil strokes and stippling anchor even a single, isolated plant.
  const spread = (kind >= 3 ? 53 : 23) * size;
  for (let i = 0; i < 44; i++) {
    const x = rand(-1, 1) * rand(0, spread);
    const p = { x, y: rand(-2, 5) };
    if (i % 4) dot(p, rand(.27, 1.03), rand(0, 490), rand(.14, .69));
    else line(p, step(p, rand(1.33, 1.83), rand(2, 9)), rand(0, 320), 210, .52, .53);
  }
  if (kind < 4) [fern, meadow, shrub, moss][kind]();
  if (kind === 4 || companion) {
    growFungi({ rand, count, sign, mark, nodes, size, lean, offshoot, companion, moss });
  }

  return {
    nodes, duration,
    draw(c, age) {
      c.lineCap = c.lineJoin = 'round';
      c.fillStyle = c.strokeStyle = '#171715';
      for (const { start, span, paint } of marks) {
        if (age > start) paint(c, Math.min(1, (age - start) / span));
      }
    }
  };
}
