// The drawings use local coordinates in paper pixels. Random choices belong
// to construction, never to a frame, so even fine gills survive a reload.
const ink = '#171715';
const tau = Math.PI * 2;
const series = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / (n - 1), i));

function pen(c, points, width = .55, opacity = .7, wash) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  if (wash != null) {
    c.closePath();
    c.globalAlpha = 1;
    c.fillStyle = 'white';
    c.fill();
    c.fillStyle = ink;
    c.globalAlpha = wash;
    c.fill();
  }
  c.globalAlpha = opacity;
  c.lineWidth = width;
  c.stroke();
}

function oval(c, x, y, rx, ry, wash = .15, width = .52) {
  pen(c, series(18, t => [x + rx * Math.cos(t * tau), y + ry * Math.sin(t * tau)]), width, .72, wash);
}

// Cap radius, stalk height, cap aspect ratio and stalk half-width.
const profiles = {
  cone:     [10, 69, 1.68, 1.15],
  bell:     [14, 52, 1.22, 1.63],
  flat:     [32, 36, .31, 3.95],
  parasol:  [27, 58, .64, 2.34],
  ruffled:  [26, 39, .47, 3.15],
  buttons:  [7, 24, .87, 1.22],
  stinkhorn: [10, 56, 1.95, 5.26]
};

export function growFungi({ rand, count, sign, mark, nodes, size, lean, offshoot, companion, moss }) {
  const types = [...Object.keys(profiles), 'ear', 'bracket', 'coral'];
  const type = companion ? ['cone', 'bell', 'buttons', 'ruffled'][count(0, 3)] : types[count(0, types.length - 1)];
  const scale = size * (companion ? .53 : offshoot ? .8 : 1);
  const origin = companion ? (lean > 0 ? -1 : 1) * rand(23, 39) * size : 0;
  const delay = companion ? rand(370, 750) : 0;
  const node = (x, y) => nodes.push({ x: origin + x * scale, y: y * scale });

  function part(x, y, start, span, paint) {
    node(x, y);
    mark(start + delay, span, (c, t) => {
      c.save();
      c.translate(origin + x * scale, y * scale);
      c.scale(scale, scale);
      paint(c, t);
      c.restore();
    });
  }

  // Short, broken strokes tuck the foot into earth or the bark fissures.
  function litter(x, y, radius, start) {
    const marks = series(22, () => {
      const a = rand(-radius, radius), b = rand(-1.4, 1.2);
      return [[a,b], [a + rand(-2.4, 2.4), b - rand(.3, 2.8)]];
    });
    part(x, y, start, 320, (c, t) => {
      for (const stroke of marks) pen(c, stroke, .57, .6 * t);
    });
  }

  // A widening foot, curved fibres, and a partially detached veil on
  // the tall parasols. The cap sits at the actual growing tip.
  function mushroom(x, y, species, ratio, angle, start) {
    const [width, height, depth, girth] = profiles[species];
    const w = width * ratio * rand(.88, 1.15);
    const h = height * ratio * rand(.81, 1.17);
    const r = girth * ratio * rand(.83, 1.18);
    const bend = rand(-.095, .095);
    const axis = u => h * (Math.sin(angle) * u + bend * Math.sin(u * Math.PI));
    const edge = (u, s) => [axis(u) + s * r * (1.02 - .29 * u + .65 * (1 - u) ** 8), -u * h];
    const span = 430 + h * 5;
    const porous = species === 'stinkhorn';
    const fibers = series(Math.ceil(r * 3) + 2, u => [u * 2 - 1, rand(.02, .58), rand(.18, .4)]);
    const pores = porous ? series(53, () => [rand(-.88, .85), rand(.06, .95), rand(.26, .81)]) : [];
    for (let j = 1; j <= 5; j++) node(x + axis(j / 5), y - h * j / 5);
    part(x, y, start, span, (c, t) => {
      const side = s => series(19, u => edge(t * u, s));
      pen(c, [...side(-1), ...side(1).reverse()], .82, .9, .035);
      for (const [s, base, len] of fibers) {
        if (base < t) pen(c, series(7, u => edge(base + u * Math.min(len, t - base), s * .87)), .43, .56);
      }
      if (porous) {
        for (const [s, u, d] of pores) {
          if (u < t) oval(c, ...edge(u, s), d, d * 1.35, .18, .36);
        }
      }
      if (species === 'parasol' && t > .66) {
        const [a, b] = edge(.66, 0);
        const k = Math.min(1, (t - .66) * 7) * r;
        const frill = series(20, v => [a + (v-.5)*k*5.3, b + k*(1.64 + .2*Math.sin(v*17) - .4*v)]);
        pen(c, [[a-k,b], ...frill, [a+k,b]], .66, .8, .11);
        for (const [x,y] of frill.slice(1, -1).filter((_, i) => i % 3 === 0)) {
          pen(c, [[a + (x-a)*.3,b+.5],[x,y]], .43, .6);
        }
      }
    });
    if (porous) {
      part(x, y, start, 350, (c, t) => {
        c.scale(r * t, r * t);
        oval(c, 0, -.81, 1.76, 1.04, .09, .14);
        pen(c, [[-1,0],[-1.68,-.71],[-1.76,-1.49],[-1.23,-2.37],[-1,-1.44],[-.55,-1.6],[0,-.9],
          [.46,-1.33],[1.5,-2.1],[1.7,-.72],[.85,0]], .13, .9, .16);
        for (let i = -4; i <= 4; i++) pen(c, [[i*.23,-.1],[i*.37,-.85-.22*Math.cos(i*2)]], .084);
      });
    }
    litter(x, y, 3 + r * 1.64, start + 45);
    const top = y - h, cx = x + axis(1);
    node(cx, top - w * depth);
    node(cx - w, top);
    node(cx + w, top);
    const cap = porous ? honeycomb(w, w * depth) : pileus(species, w, w * depth);
    part(cx, top, start + span * .7, 620, (c, t) => {
      const u = Math.min(1, .7 + t * 620 / span);
      c.translate(axis(u) - axis(1), (1 - u) * h);
      c.rotate(angle * .63 - bend * .84);
      // First a narrow bud, then the rim opens and exposes the gills.
      c.scale(.27 * t + .73 * t * t * (3 - 2 * t), Math.sqrt(t));
      cap(c);
    });
  }

  function pileus(species, w, h) {
    const wave = species === 'ruffled', flat = species === 'flat';
    const phase = rand(0, tau), lobes = rand(2.7, 4.8);
    const rise = rand(.14, .31) * w;
    const rim = u => (1 - u * u) * (wave ? w * .19 : 0)
      + (Math.sin(u * lobes * 3 + phase) + .38 * Math.cos(5 * u + phase)) * w * (wave ? .065 : .012);
    const back = u => rim(u) - rise * (1 - u * u) * .43;
    const front = u => rim(u) + rise * (1 - u * u) * .84;
    function crown(u) {
      const a = Math.abs(u);
      let height = Math.sqrt(1 - u * u);
      if (species === 'cone') height = (1 - a) ** 1.36;
      if (species === 'bell') height = (1 - a ** 2.7) ** 1.45;
      if (species === 'parasol') height = .65 * (1 - a ** 1.5) + .35 * Math.exp(-u * u * 29);
      if (wave) height *= .87 + .3 * Math.sin(4.5 * a - .82);
      return -height * h * (1 + u * .12 * Math.cos(phase)) + rim(u) * (wave ? .45 + .55*a : a);
    }
    const path = fn => series(61, t => [(2 * t - 1) * w, fn(2 * t - 1)]);
    const outer = path(crown), lip = path(front), underside = path(back);
    const ribs = series(Math.max(12, Math.round(w * 1.62)), (v, i) => {
      const u = (v * 2 - 1) * .97;
      const run = rand(.25, .91);
      const foot = i % 3 ? .14 : .65;
      const gill = series(7, t => {
        const f = foot + (1 - foot) * t;
        const a = u * f ** .78;
        return [a * w, back(a) * (1 - f) + front(a) * f];
      });
      const flute = series(8, t => {
        const f = run * t;
        const a = u * (1 - f * .61);
        return [a * w, back(a) * (1 - f) + crown(a) * f];
      });
      return { gill, flute, shade: rand(.27, .71) };
    });
    const specks = series(Math.ceil(w * 2), () => [rand(-.93, .93), rand(.1, .87), rand(.28, .88)]);
    const wash = rand(.015, .17);
    return c => {
      pen(c, [...outer, ...lip.slice().reverse()], .9, .9, wash);
      pen(c, [...underside, ...lip.slice().reverse()], .65, .82, .12);
      for (const { gill, flute, shade } of ribs) {
        pen(c, gill, .52, .8);
        if (!flat && species !== 'parasol') pen(c, flute, .5, shade);
      }
      for (const [u, f, d] of specks) {
        const a = u * w, b = crown(u) * f + back(u) * (1 - f);
        if (flat || species === 'parasol') pen(c, [[a-d,b],[a,b-d],[a+d,b+.26]], .5, .69);
        else pen(c, [[a,b],[a+d*.42,b+d]], .53, .58);
      }
    };
  }

  // Reticulate head and open apical pore of a stinkhorn.
  function honeycomb(w, h) {
    const cells = [];
    const point = (i, j) => {
      const v = j / 6, u = (i + (j % 2) * .38) / 3.35;
      return [w * u * (.49 + .51 * Math.sin(v * 2.34)) + rand(-.7,.7), h * (v - 1) + rand(-1.3,1.3)];
    };
    const rows = series(7, (_, j) => series(7, (_, i) => point(i - 3, j)));
    for (let j = 0; j < 6; j++) {
      for (let i = 0; i < 6; i++) {
        cells.push({ corners: [rows[j][i], rows[j][i+1], rows[j+1][i+1], rows[j+1][i]], shade: rand(.41, .92) });
      }
    }
    return c => {
      for (const { corners, shade } of cells) {
        pen(c, corners, .46, .18, shade);
        c.strokeStyle = 'white';
        c.globalAlpha = .6;
        c.stroke();
        c.strokeStyle = ink;
      }
      oval(c, 0, -h, w * .42, w * .2, .05);
      oval(c, 0, -h, w * .25, w * .11, .91);
    };
  }

  function deadwood() {
    const length = rand(43, 57), r = rand(8, 11);
    const bark = series(39, () => {
      const x = rand(-length + 8, length - 9);
      const y = rand(-r * .91, r * .92);
      const run = Math.min(length - x, rand(9, 28));
      return series(6, t => [x + t * run, y + rand(-1, 1)]);
    });
    const outline = [...series(28, t => [length*(2*t-1), -r+rand(-1,1)]),
      [length-6,-r*.7],[length+2,-r*.25],[length-4,0],[length,1],[length-3,r],
      ...series(24, t => [length*(1-2*t), r+rand(-1,1)])];
    part(0, -r, 0, 440, (c, t) => {
      c.rotate(.044);
      c.scale(t, Math.sqrt(t));
      pen(c, outline, 1, .84, .085);
      for (const crack of bark) pen(c, crack, .54, .62);
      for (let i = 0; i < 3; i++) {
        const x = -29 + i * 29, y = (i % 2 ? 1 : -1) * .42 * r;
        oval(c, x, y, 5, 1.8, .06);
        oval(c, x, y, 2, .8, .59);
      }
      for (const f of [1, .77, .51, .21]) oval(c, -length, 0, r * .61 * f, r * f, .05);
      pen(c, [[-length-2,2],[-length+1,4],[-length, r]], .82);
    });
    node(-length, -r);
    node(length, -r);
    return -r * 1.77;
  }

  function woodEar(x, y, radius, angle, start) {
    const phase = rand(0, tau), folds = count(3, 6);
    const contour = series(68, t => {
      const a = t * tau;
      const f = 1 + .091 * Math.sin(folds * a + phase) + .047 * Math.cos(7 * a);
      return [radius * (.8 * Math.sin(a) * f + .12 * Math.sin(2 * a)), radius * (Math.cos(a) - 1) * f];
    });
    const fold = series(24, t => [radius * (.18 + .29 * Math.sin(t * 5.8)), radius * (-.18 - 1.41 * t)]);
    const shade = rand(.14, .37);
    node(x + Math.sin(angle) * radius * 2, y - Math.cos(angle) * radius * 2);
    part(x, y, start, rand(540, 890), (c, t) => {
      c.rotate(angle * t);
      c.scale(t, Math.sqrt(t));
      pen(c, contour, .92, .94, shade);
      for (const f of [.93, .81, .72]) {
        pen(c, contour.slice(9, 57).map(([a,b]) => [a*f, b*f - radius*(1-f)]), .57, .68);
      }
      for (let i = 5; i < 65; i += 2) {
        const [a,b] = contour[i];
        pen(c, [[a,b],[a*.75,b*.83-radius*.14]], .53, .58);
      }
      pen(c, fold, 1.2, .87);
      pen(c, fold.map(([a,b]) => [a - 1.55,b]), .56, .72);
    });
  }

  function bracket(x, y, width, side, lift, start) {
    const phase = rand(0, tau);
    const height = width * rand(.46, .7);
    const fan = (f, dy) => series(60, t => {
      const a = (t - .5) * 4.08;
      const radius = f * (1 + .068 * Math.sin(6 * a + phase) + .035 * Math.cos(9 * a));
      return [width * radius * Math.sin(a), dy - height * radius * Math.cos(a)];
    });
    const rim = fan(1, 0);
    const rings = series(11, (t, i) => ({ path: fan(.19 + .73 * t, 0), width: i % 4 ? rand(.38, .76) : rand(1.2, 2.24) }));
    const shift = side * width * .49, rise = height * .66 + lift;
    const stipe = s => series(16, t => [shift * t * t + s * (3.4 - t), -rise * t]);
    node(x + shift, y - rise - height);
    part(x, y, start, 830, (c, t) => {
      c.scale(t, Math.sqrt(t));
      pen(c, [...stipe(1), ...stipe(-1).reverse()], .84,.8,.29);
      for (const s of [-.65, .2, .56]) pen(c, stipe(s), .53);
      c.translate(shift, -rise);
      c.rotate(side * .14);
      pen(c, [...rim, ...fan(.94, 4).reverse()], .77, .87, .08);
      pen(c, [[0,0], ...rim], .86, .91, .17);
      for (const ring of rings) pen(c, ring.path, ring.width, .71);
      for (const [a,b] of rim) pen(c, [[a*.93,b*.93],[a*.71,b*.71]], .41, .48);
    });
  }

  // Fleshy, blunt lobes rise in successive forks with a pale central ridge.
  function coral(x, y, a, length, r, depth, start, flesh) {
    const dx = Math.sin(a) * length, dy = -Math.cos(a) * length;
    const curve = rand(-.22, .22) * length;
    const span = rand(158, 264);
    const segment = (c, t, outline) => {
      const path = series(9, f => {
        const u = f * t;
        return [dx * u + curve * Math.sin(Math.PI * u), dy * u];
      });
      if (outline) return pen(c, path, 2 * r + 1.3, .9);
      c.strokeStyle = '#f0efec';
      pen(c, path, 2 * r, 1);
      c.strokeStyle = ink;
      pen(c, path.map(([a,b]) => [a + .55 * r,b]), .52, .62);
    };
    part(x, y, start, span, (c, t) => segment(c, t, true));
    flesh.push(() => part(x, y, start, span, (c, t) => segment(c, t, false)));
    if (depth) {
      for (const s of [-1, 1]) {
        coral(x + dx, y + dy, a * .65 + s * rand(.2, .78), length * rand(.58, .89),
          r * .71, depth - 1, start + span, flesh);
      }
    }
  }

  const woody = type === 'ear' || type === 'bracket';
  const log = woody || (!companion && type === 'buttons' && rand(0, 1) < .4);
  const base = log ? deadwood() : 0;
  const tilt = lean * .52;
  const start = log ? 355 : 60;
  const direction = sign();
  if (type === 'ear') {
    const n = count(5, 9);
    for (let j = 0; j < n; j++) {
      const x = rand(-32, 34);
      woodEar(x, base + j * .93, rand(9, 20), x * .024 + rand(-.68,.68), start + j * 103);
    }
  } else if (type === 'bracket') {
    const n = count(2, 4);
    for (let j = 0; j < n; j++) {
      const side = j % 2 ? -direction : direction;
      bracket(side * (8 + j * 4), base + 3, rand(25, 32) - j * 3.9, side, (n - j - 1) * 7, start + j * 172);
    }
  } else if (type === 'coral') {
    const n = count(3, 5);
    for (let i = 0; i < n; i++) {
      const a = i / (n - 1) - .5;
      const flesh = [];
      coral(a * 24, 0, tilt + a * 1.65, rand(15, 24), rand(2.5, 4.2), count(3, 4), i * 132, flesh);
      // Overpaint the branch interiors together to join forks without seams.
      for (const fill of flesh) fill();
      litter(a * 24, 1, 9, i * 132);
    }
  } else if (type === 'buttons') {
    const n = count(6, 12);
    for (let j = 0; j < n; j++) {
      const f = j / (n - 1);
      const x = (j % 2 ? -1 : 1) * (3 + f * 21);
      mushroom(x, base + rand(-2, 3), type, 1.42 - f * .86, x * .019 + rand(-.18,.18), start + 88 * j);
    }
  } else {
    mushroom(0, 0, type, 1, tilt + rand(-.22,.22), start);
    const n = count(0, companion || type === 'stinkhorn' ? 1 : 3);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? -direction : direction;
      const species = rand(0, 1) < .69 ? type : 'bell';
      mushroom(side * (rand(11, 22) + 9 * i), rand(-1, 3), species, rand(.46, .77),
        tilt + side * rand(.18,.47), start + 270 + i * 147);
    }
  }

  // A second, low layer weaves the bases into the surrounding ground.
  if (!companion && !offshoot && rand(0, 1) < .46) moss(false);
  if (!companion && type !== 'buttons' && rand(0, 1) < .46) {
    const n = count(2, 4);
    for (let j = 0; j < n; j++) {
      mushroom(direction * (29 + j * 8), 1, 'buttons', rand(.46, .96), direction * rand(.09, .41), 720 + 112 * j);
    }
  }
}
