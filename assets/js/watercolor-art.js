import { drawMeadow } from './watercolor-meadow.js';
import { species, clamp } from './watercolor-state.js';

const url = id => new URL('../watercolor/' + species[id][0] + '.webp', import.meta.url).href;
export const thumbnail = id => '<img alt="" draggable="false" src="' + url(id) + '">';
const sheets = [];
export async function loadArt() {
  const results = await Promise.allSettled(species.map(async (_, i) => {
    const image = sheets[i] ??= new Image();
    if (!image.src || (image.complete && !image.naturalWidth)) image.src = url(i);
    await image.decode();
  }));
  return results.every(result => result.status === 'fulfilled');
}

const smooth = (x, a = 0, b = 1) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a,b,t) => a + (b-a)*t;
const tau = 2 * Math.PI;

// Each tip attaches at (x,y) in the original botanical plate. Its silhouette
// follows the underside of the gills.
// [x, y, stem radius, emergence, bend, painted outline]
const tips = {
  0: [[158,129,29,0,-4,'M0 0H314V170H185L183 135Q156 130 131 134L126 170H0Z']],
  1: [
    [467,76,6,0,-14,'M385 0H558L523 92L488 101H473V79L461 77V101H433L385 73Z'],
    [400,137,5,.22,13,'M320 75L390 80L444 105V153H408L405 140L395 140L396 154H320Z'],
    [534,151,6,.38,12,'M490 105L549 84L609 93V175H536L539 154L528 154L522 171H478Z']
  ],
  2: [[771,128,47,0,-9,'M630 0H935V160H844L816 129L730 141L707 160H630Z']],
  3: [
    [1066,120,23,0,18,'M942 0H1246L1191 113L1090 128L1076 166L1041 156L1000 160H942Z'],
    [1134,190,12,.34,-10,'M1082 158L1120 114H1245V220L1176 216L1128 232L1110 212L1107 178L1083 174Z']
  ],
  4: [[155,510,28,0,2,'M32 314H276V531H181V509L130 511V531H32Z']],
  5: [
    [448,422,15,0,-14,'M314 314H584L550 413L497 429L466 456V429L430 426V452H314Z'],
    [524,488,12,.34,-6,'M466 461L513 429L549 421L608 445V516H530L536 489L516 481L502 509L472 505Z']
  ],
  6: [[767,482,18,0,-1,'M641 314H908V554H786V495H746V554H641Z']],
  7: [
    [1119,386,4,0,-5,'M1010 314H1215V406H1120L1125 380L1114 378L1112 405H1079L1051 374L1010 369Z'],
    [1025,423,4,.18,9,'M947 370L1025 371L1078 410L1072 424L1054 442H1034L1030 417L1020 417L1023 445H947Z'],
    [1156,462,3,.32,6,'M1115 453L1148 414H1210V483H1158L1161 458L1152 457L1147 473L1119 465Z'],
    [1083,461,3,.46,1,'M1046 450L1074 421L1107 427L1118 457L1104 470H1086V462H1080V471H1046Z']
  ]
};

const palettes = [
  ['#876046','#ffefd2','#c6a583'], ['#96502d','#ffde96','#b27643'],
  ['#704126','#fff0cf','#c3956e'], ['#b86316','#ffdd72','#efa428'],
  ['#785433','#fff1c8','#d4ae76'], ['#613852','#e2aedb','#a16da0'],
  ['#79644e','#fff9e6','#d0b99a'], ['#62622d','#ebe7ba','#b4ac73']
];


function oval(c, x, y, w, h, fill, a = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x,y,w,h,a,0,tau);
  c.fill();
}
function line(c, path, color, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke(path);
}
function gradient(c, a, b, colors) {
  const g = c.createLinearGradient(a,0,b,0);
  colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color));
  return g;
}

function blade(c,x,y,angle,len,width,light) {
  if (len < .2) return;
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.scale(width, len);
  const path = new Path2D('M0 0 Q-1.5 -.44 .21 -1 Q1.2 -.45 0 0');
  c.fillStyle = gradient(c,-.65,.6,light ? ['#6e772d','#cdd575','#839336'] : ['#405322','#9fae52','#596e2a']);
  c.fill(path);
  c.restore();
}

// A tapered stalk with independent curvature, widening foot and fine
// longitudinal fibres. The head is anchored to the moving end of the curve.
function stalk(c, root, x, y, bend, radius, kind, t) {
  const [shade,light,mid] = palettes[kind];
  const axis = u => [mix(root,x,u) + bend * Math.sin(Math.PI*u),
    mix(275,y,u)];
  const width = u => radius * (kind === 2 ? 1.15 + .64*Math.sin(Math.PI*(u+.06)) : 1 + .35*(1-u)**4);
  const edge = (u,k) => {
    const [a,b] = axis(u);
    return [a + k * width(u), b];
  };
  const path = new Path2D();
  for (let i=0;i<=36;i++) path.lineTo(...edge(i/36,-1));
  for (let i=36;i>=0;i--) path.lineTo(...edge(i/36,1));
  path.closePath();
  c.fillStyle = radius > 20 ? gradient(c,root-radius*1.6,root+radius*1.6,[mid,light,light,mid]) : light;
  c.fill(path);
  // Follow the curved stem with many translucent washes.
  for (let j=0;j<=26;j++) {
    const k = j/13-1;
    const stroke = new Path2D();
    for (let i=0;i<=18;i++) stroke.lineTo(...edge(i/18,k));
    const dark = Math.pow(Math.abs(k+.13),2);
    c.globalAlpha = Math.min(.75, dark * .6 + .12);
    line(c,stroke,Math.abs(k) > .65 ? shade : k > .14 ? mid : light,radius*.14);
    c.globalAlpha = 1;
  }
  line(c,path,shade+'ae',.85);
  if (radius > 5) {
    c.save();
    c.clip(path);
    const shadow = c.createLinearGradient(0,y,0,275);
    shadow.addColorStop(0,shade+'e6');
    shadow.addColorStop(.25,shade+'28');
    shadow.addColorStop(.68,'#ffffec55');
    shadow.addColorStop(1,shade+'7f');
    c.fillStyle = shadow;
    c.fill(path);
    for (let i=0;i<240;i++) {
      const u = (i*.794645)%1, k = (i*.21381)%2-1;
      oval(c,...edge(u,k),.5+i%3,1+i%7,i%3 ? shade+'23' : '#fffbdd77',-.1);
    }
    c.restore();
    for (let i=0;i<58;i++) {
      const u = (i*.618)%1, k = Math.cos(i*17)*.91;
      const stroke = new Path2D();
      stroke.moveTo(...edge(u,k));
      stroke.lineTo(...edge(Math.min(1,u+.015+.12*(i%7)/7),k+.025));
      line(c,stroke,i%4 ? shade+'52' : '#fffcdfaf', .4+i%4*.34);
    }
  }
  if (kind === 0 && t > .34) {
    const [a,b] = axis(.76);
    const r = radius*(1+smooth(t,.34,.79));
    c.save();
    c.translate(a,b);
    c.scale(r/52,r/52);
    const skirt = new Path2D('M-25 -19 Q-26 0 -54 23 L-39 22 L-32 28 L-18 17 L-1 27 L13 22 L21 29 L34 23 L50 23 Q27 1 24 -19Z');
    c.fillStyle = gradient(c,-50,50,[shade,light,mid,light,mid]);
    c.fill(skirt);
    line(c,skirt,shade+'77',1.6);
    c.restore();
  }
}

// Each fruiting body has its own centre of gravity and cap profile.
// Lateral slip, loss of height, stipe bow, girth, tilt, cap span and depth.
const collapse = [
  [[-39,67,26,.69,-.42,.81,.6]], // skirted agaric
  [[18,77,-36,.61,.65,.61,.88],[-9,62,31,.72,-.84,.74,.56],[14,62,-21,.62,.6,.64,.73]],
  [[25,53,-12,.84,.24,.93,.67]], // swollen bolete
  [[-23,58,4,.74,-.45,.76,.67],[6,36,-17,.77,.28,.68,.84]],
  [[-32,27,17,.68,-.36,.7,.79]], // pitted morel
  [[-29,81,27,.66,-.53,.83,.43],[19,54,-22,.59,.55,.8,.64]],
  [[31,38,-33,.58,.31,.67,.55]], // dissolving inkcap
  [[43,87,-38,.7,.72,.51,.96],[-14,76,25,.56,-.72,.6,.84],
   [33,41,-20,.64,.88,.67,.8],[-10,82,27,.7,-.57,.61,.87]]
];

function growHeads(c, kind, t, ox, oy, image, variation, wilt) {
  const root = [156,151,146,145,155,154,141,146][kind];
  tips[kind].forEach(([tx,ty,r,delay,curve,outline],index) => {
    if (t <= delay) return;
    const age = (t-delay)/(1-delay);
    const reach = (.06 + .94*smooth(Math.sqrt(age),.09,.97))*smooth(age,0,.04);
    const open = smooth(age,.17,1);
    const [slip,drop,bow,neck,tilt,span,depth] = collapse[kind][index];
    const sag = smooth(wilt,delay*.45,.93+delay*.15);
    const dry = smooth(wilt,.13+delay*.25,1);
    const x = root + (tx-ox-root)*reach + variation*Math.sin(age*3)*6 + slip*sag;
    const y = 275 + (ty-oy-275)*reach + drop*sag;
    const size = smooth(age,0,.075);
    const girth = r * (.24+.76*open) * size * mix(1,neck,dry);
    const collar = kind === 2 ? 1.34 : 1.1;
    oval(c,x,y-4*size,girth*collar,girth*.24+size*6,palettes[kind][0]);
    stalk(c,root,x,y-8*size,curve*reach+bow*sag,girth,kind,reach);
    c.save();
    c.translate(x,y);
    c.rotate((1-open)*.12*(index%2 ? 1 : -1)+tilt*sag);
    c.scale(size*(.23+.77*open)*mix(1,span,dry),size*(.29+.71*smooth(Math.sqrt(age),.15,.92))*mix(1,depth,dry));
    c.translate(-tx,-ty);
    c.clip(new Path2D(outline));
    // A tilted cap reveals parts of the adjacent stalk on the source
    // plate. Follow the pores / fluted gills back to the new attachment.
    if (wilt>0 && wilt<.18 && (kind===2 || kind===3)) {
      c.globalAlpha=1-smooth(wilt,0,.18);
      c.drawImage(image,ox,oy);
      c.globalAlpha=1;
    }
    if (wilt && kind===2) {
      c.clip(new Path2D('M630 0H920V126Q867 150 835 144L820 115L764 123L710 164H630Z'));
    }
    if (wilt && kind===3) {
      c.clip(new Path2D(index
        ? 'M1084 166Q1104 118 1175 121L1242 160V228H1144Q1129 179 1084 166Z'
        : 'M942 0H1240V98Q1094 91 1084 150L1061 153Q1014 129 942 157Z'));
    }
    c.drawImage(image,ox,oy);
    c.restore();
    if (kind === 6 && dry) {
      // Inky beads gather along the lower, liquefying rim.
      for (const [dx,len] of [[-48,21],[-42,39],[25,16],[39,23],[47,31]]) {
        const a = x + dx, b = y + dx*.32 + 4;
        const drop = new Path2D();
        drop.moveTo(a,b);
        drop.quadraticCurveTo(a+2,b+9*dry,a,b+len*dry);
        line(c,drop,'#342032cf',3*dry);
        oval(c,a,b+len*dry,3*dry,5*dry,'#271929');
      }
    }
  });
}

// Moss cushions, branching fungi, overlapping brackets and fern fronds
// have multiple growth fronts instead of a cap on a single stalk.
function spread(c, kind, t, image, wilt) {
  if (kind === 15) {
    const h = (.33+.67*smooth(t,0,.87))*(1-.29*wilt);
    c.save();
    c.translate(152,286);
    c.scale(.32+.68*Math.sqrt(t),h);
    c.translate(-152,-286);
    c.clip(new Path2D('M0 314V197Q51 155 92 169L134 157L158 169L199 155L244 169L314 164V314Z'));
    c.drawImage(image,0,0);
    c.restore();
    for (let i=0;i<17;i++) {
      const a = smooth(t,.17+(i*19%17)/42,.73+(i*7%17)/60);
      if (!a) continue;
      const start = 150+Math.sin(i*41)*108*h;
      const fall = smooth(wilt,(i%5)*.07,.82+(i%3)*.09);
      const x = start + (35+19*fall)*Math.cos(i*7)*a;
      const y = 270 - h*58 - a*(82+Math.sin(i*13)*60+48)*(1-.75*fall);
      const s = new Path2D();
      s.moveTo(start,270-h*44);
      s.quadraticCurveTo(start,y-12*a-62*fall,x,y);
      line(c,s,'#a55424',1.8);
      const tilt = -.3+fall*(i%2?1.32:-1);
      oval(c,x,y,11*a,5*a,'#965523',tilt);
      oval(c,x,y-2*a,9*a,3*a,'#e3a53a',tilt);
      oval(c,x-2*a,y-3*a,5*a,1.6*a,'#ffde82',tilt);
    }
    return;
  }
  if (kind === 13) {
    for (let j=0;j<3;j++) {
      const k = smooth(t,j*.14,.72+j*.14);
      if (k===0) continue;
      c.save();
      c.translate(137,274);
      const fold = smooth(wilt,j*.09,.85+j*.07);
      c.rotate([.09,-.69,.67][j]*k + [.2,-.26,.36][j]*fold);
      const point = u => [u*u*94*k-42*u*k + fold*(48*u**3-73*u**8),
        -u*(32+222*k)*(j ? .71 : 1)+fold*(j?91:133)*u**4];
      const spine = new Path2D();
      for (let i=0;i<=32;i++) spine.lineTo(...point(i/32));
      line(c,spine,'#5c6928',3.6);
      line(c,spine,'#b9b955',1.4);
      for (let i=1;i<=16;i++) {
        const u = i/17;
        const f = smooth(k,.04+.58*u,.34+.63*u);
        const [x,y] = point(u);
        for (const dir of [-1,1]) {
          const length = (j ? 55 : 87)*f*Math.sin(Math.PI*(.1+.88*u))**.68*(1-fold*.31);
          const angle = dir*(.15+f*(1.32-.62*u)+fold*(.62+.7*u)) + u*.42 + fold*u**3*1.5;
          blade(c,x,y,angle,length,9*f,i%3);
          for (let n=1;n<10;n++) {
            const a = n*.095;
            blade(c,x+Math.sin(angle)*length*a,y-Math.cos(angle)*length*a,angle+dir*(n%2 ? .72 : -.72),f*15*(1-a*.6),6*f,n%3);
          }
        }
      }
      const [x,y] = point(1);
      const r = 15*(1-smooth(k,.44,1))+fold*11;
      const curl = new Path2D();
      for (let i=0;i<=72;i++) {
        const a = i*.16;
        curl.lineTo(x+r-r*(1-i/82)*Math.cos(a),y-r*(1-i/82)*Math.sin(a));
      }
      line(c,curl,'#798329',4);
      c.restore();
    }
    return;
  }
  if (kind === 8) {
    // The outside arms start later and splay outwards.
    const separation = smooth(wilt,0,.22);
    [[-170,86,.17],[72,167,0],[148,227,.12],[213,485,.31]].forEach(([x,end,delay],i) => {
      const a = smooth(t,delay,1);
      if (!a) return;
      c.save();
      c.translate(154,282);
      const dry = smooth(wilt,delay,.93);
      c.rotate([-.23,-.11,.04,.21][i]*dry);
      c.scale((.2+a*.8)*(1-.14*dry), ((delay ? 0 : .11)+(delay ? 1 : .89)*Math.sqrt(a))*(1-[.44,.28,.4,.57][i]*dry));
      c.translate(-154,-282);
      const forks = [
        'M144 277Q123 195 91 184Q105 168 86 151L68 129L59 66L0 61V285Z',
        'M150 276Q149 205 120 159L111 110L92 86L83 30L90 0H169L160 67L148 98L168 141L156 183Z',
        'M157 273Q187 183 201 129L231 56V0H164L159 68L143 112L155 151Z',
        'M153 271Q165 185 189 154L207 132L239 58L310 48V278Z'
      ];
      if (separation<1) {
        c.save();
        c.clip(new Path2D(`M154 294L${x} 0H${end}Z`));
        c.globalAlpha=1-separation;
        c.drawImage(image,0,0);
        c.restore();
      }
      if (separation) {
        c.clip(new Path2D(forks[i]));
        c.globalAlpha=separation;
        c.drawImage(image,0,0);
      }
      c.restore();
    });
    if (wilt) {
      c.save();
      c.globalAlpha=separation;
      c.translate(153,274);
      c.scale(1-wilt*.16,1-wilt*.42);
      c.translate(-153,-274);
      c.clip(new Path2D('M87 184Q105 181 119 201Q123 161 97 127Q120 129 142 178L151 143Q170 180 192 139L198 159L228 133Q174 196 180 256H132Z'));
      c.drawImage(image,0,0);
      c.restore();
    }
    return;
  }
  // Fan-shaped shelves emerge at separate attachment points along the bark.
  c.save();
  c.translate(130,270);
  c.scale(.42+.58*smooth(t,0,.75), .39+.61*smooth(t,0,.78));
  c.translate(-130,-270);
  c.save();
  c.clip(new Path2D('M0 303L24 178L64 147L91 100L179 62L228 0H310V306Z'));
  c.drawImage(image,0,0);
  c.restore();
  for (const [x,y,delay,path] of [
    [137,111,0,'M66 98Q45 35 160 27L206 61L253 60L233 94L164 133Z'],
    [147,172,.16,'M68 159L117 149L208 133L268 149L257 239L84 231L34 186Z'],
    [103,136,.38,'M0 117L41 87L103 91L179 123L135 157L50 175L0 159Z']
  ]) {
    const a = smooth(t,delay,.8+.5*delay);
    if (!a) continue;
    c.save();
    c.translate(x,y);
    const dry = smooth(wilt,delay,.98);
    c.rotate(-(.21+delay)*dry);
    c.scale((.05+.95*a)*(1-.17*dry),(.19+.81*Math.sqrt(a))*(1-.54*dry));
    c.translate(-x,-y);
    c.clip(new Path2D(path));
    c.drawImage(image,0,0);
    c.restore();
  }
  c.restore();
}

export const isMeadow = kind => kind >= 10 && kind !== 13 && kind !== 15;

// Glaze the drawn parts with granulated umber and ochre. Retain the
// original light and dark detail and let the pigment pool near the tips.
function dryWash(c, kind, wilt) {
  const fungus = kind < 10;
  const russet = kind === 0 || kind === 8 || kind === 10 || kind === 24;
  const shade = russet ? [72,29,21] : fungus ? [55,32,27] : [69,43,18];
  const mid = russet ? [179,86,44] : fungus ? [149,99,63] : [185,128,54];
  const light = fungus ? [247,216,164] : [255,232,166];
  const image = c.getImageData(0,0,314,296);
  const data = image.data;
  const strength = smooth(wilt,0,.9)*(fungus ? .69 : .89);
  for (let y=0;y<296;y++) {
    const intensity = strength*(1-.34*smooth(y,225,285));
    for (let x=0;x<314;x++) {
      const i=(y*314+x)*4;
      if (!data[i+3]) continue;
      const grain = ((Math.imul(i+57,0x45d9f3b) ^ Math.imul(x*y,0x119de1f3)) >>> 24)/255;
      const pool = .07*Math.sin(x*.22+y*.07)*Math.sin(y*.31-x*.13);
      const l = clamp((data[i]*.31+data[i+1]*.57+data[i+2]*.12)/255 + (grain-.5)*.073 + pool);
      const petal = data[i+2] > data[i+1]+12 || data[i] > data[i+1]+43;
      const amount = intensity*(.82+.2*grain)*(petal ? .55 : 1);
      for (let ch=0;ch<3;ch++) {
        const dry = l<.5 ? mix(shade[ch],mid[ch],2*l) : mix(mid[ch],light[ch],2*l-1);
        data[i+ch] = mix(data[i+ch],dry,amount);
      }
    }
  }
  c.putImageData(image,0,0);
}

export function paint(kind, progress, seed, sheet = document.createElement('canvas'), layer = 'all', wilt = 0) {
  const image = sheets[kind];
  if (sheet.width !== 314) sheet.width = sheet.height = 314;
  const c = sheet.getContext('2d', {willReadFrequently:true});
  c.clearRect(0,0,314,314);
  if (!image?.naturalWidth) return sheet;
  let s = seed;
  const random = () => ((s = (Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  const t = .045 + progress*.955;
  const ox = (kind%4)*314, oy = [0,314,628,932][Math.floor(kind/4)];
  const variation = random()*2-1;
  c.save();
  c.translate(157,279);
  c.transform(seed%2 ? -1 : 1,0,variation*.066,1,0,0);
  c.translate(-157,-279);
  c.lineCap = c.lineJoin = 'round';
  const meadow = isMeadow(kind);
  if (meadow) {
    if (layer !== 'front') drawMeadow(c,image,kind,progress,variation,false,wilt);
    if (layer !== 'back') drawMeadow(c,image,kind,progress,variation,true,wilt);
  } else if (tips[kind]) growHeads(c,kind,t,ox,oy,image,variation,wilt);
  else spread(c,kind,t,image,wilt);
  // Stippled moss and young grass bind every specimen to the paper.
  const foot = meadow ? .17+.58*Math.sqrt(progress) : .29+.71*Math.sqrt(t);
  if (layer !== 'back' && kind !== 15 && kind !== 9) {
    for (let i=0;i<77;i++) {
      const u = random()*2-1;
      const x = 150+u*104*foot, y = 279 + (random()-.55)*20*foot*(1-u*u);
      oval(c,x,y,(3+random()*18)*foot,(1+random()*9)*foot,['#74702069','#aa832856','#55532488','#b2ba4259'][i%4]);
      const grass = meadow ? foot*smooth(progress,.08,.52) : foot;
      if (i%2) blade(c,x,y,u*(.28+random()),(9+random()*33)*grass,grass*4,i%3);
      if (i%4===0 && Math.abs(u)>.41) {
        const s = new Path2D();
        s.moveTo(x,y);
        const h = grass*(24+random()*54);
        s.quadraticCurveTo(x+u*12,y-h*.82,x+u*(12+random()*35),y-h*.71);
        line(c,s,i%8 ? '#87822b9d' : '#667321b3',1.2+foot*1.2);
      }
    }
    c.save();
    c.translate(150,279);
    c.scale(foot,foot);
    if (!meadow || progress > .1) {
      c.globalAlpha = meadow ? smooth(progress,.1,.44) : 1;
      c.drawImage(image,0,267,314,47,-150,-12,314,47);
    }
    c.restore();
  }
  c.restore();
  if (wilt) dryWash(c,kind,wilt);
  return sheet;
}
