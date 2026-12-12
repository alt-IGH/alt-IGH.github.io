export const species = [
  ['agaric', '红白鹅膏', 119], ['bells', '橙黄小菇', 135], ['bolete', '美味牛肝菌', 103], ['chanterelle', '鸡油菌', 100],
  ['morel', '羊肚菌', 128], ['amethyst', '紫蜡蘑', 114], ['inkcap', '毛头鬼伞', 127], ['parasol', '绿褶小伞', 124],
  ['coral', '珊瑚菌', 98], ['turkey', '云芝', 91], ['poppy', '虞美人', 169], ['forget', '勿忘我', 131],
  ['daisy', '雏菊', 136], ['fern', '羽叶蕨', 156], ['clover', '三叶草', 99], ['moss', '葫芦藓', 74],
  ['lily', '铃兰', 143], ['pansy', '三色堇', 125], ['dandelion', '蒲公英', 148], ['cornflower', '矢车菊', 161],
  ['foxtail', '狗尾草', 148], ['pampas', '蒲苇', 194], ['wheat', '野麦草', 165], ['fescue', '细叶草', 112],
  ['oxalis', '紫叶酢浆草', 114], ['glory', '牵牛花', 173], ['ivy', '常春藤', 178], ['maidenhair', '铁线蕨', 112]
];
// IDs are persisted. Only the catalogue changes order.
const flowers = [12,11,16,17,10,18,19,25];
const grasses = [20,21,22,23,14];
const greens = [24,26,27,13,15];
const fungi = [0,1,2,3,4,5,6,7,8,9];
export const catalogue = [...flowers, ...grasses, ...greens, ...fungi];
export function randomKind(random = Math.random) {
  const n = random();
  const group = n < .4 ? flowers : n < .65 ? grasses : n < .8 ? greens : fungi;
  return group[Math.floor(random() * group.length)];
}
export const durations = [10, 20, 30, 40, 60, 120];
// Previously planted specimens keep their original growth time.
const savedDurations = [...durations, 15, 240, 480];
export const storageKey = 'journal-watercolor-v1';
export const hour = 3600000;
export const clamp = n => Math.min(1, Math.max(0, n));
export const progress = (plant, now) => clamp((now - plant.born) / (plant.minutes * 60000));
export const wiltWindow = 3 * 60000;
const decisions = new WeakMap();

// The existing independent 32-bit seed is the saved random input. Mix its
// bits separately from the drawing PRNG so size and orientation don't pick
// the outcome. Keep this mapping stable across reloads and offline growth.
export function wilting(plant, now) {
  const start = plant.born + plant.minutes * 60000 - wiltWindow;
  if (now < start) return null;
  if (!decisions.has(plant)) {
    let x = plant.seed ^ 0x9e3779b9;
    x = Math.imul(x ^ x >>> 16, 0x7feb352d);
    x = Math.imul(x ^ x >>> 15, 0x846ca68b);
    const roll = ((x ^ x >>> 16) >>> 0) / 4294967296;
    decisions.set(plant, roll < .1);
  }
  return decisions.get(plant) ? clamp((now - start) / wiltWindow) : null;
}
export const stage = p => p >= 1 ? '成熟' : p >= .45 ? '发育' : p >= .15 ? '幼苗' : '萌芽';
export const label = minutes => minutes < 60 ? minutes + ' 分钟' : minutes / 60 + ' 小时';

export function time(ms) {
  const s = Math.floor(ms / 1000);
  const pad = n => String(n).padStart(2, '0');
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(pad).join(':');
}

function valid(p) {
  return p && Number.isInteger(p.kind) && species[p.kind] && savedDurations.includes(p.minutes)
    && Number.isSafeInteger(p.born) && p.born > 0 && Number.isFinite(p.seed)
    && [p.u, p.v].every(n => Number.isFinite(n) && n >= 0 && n <= 1);
}

export function restore(raw, now) {
  let data;
  try { data = JSON.parse(raw); } catch {}
  return {
    start: Number.isSafeInteger(data?.start) && data.start > 0 ? data.start : now,
    hours: data?.hours === 48 ? 48 : 24,
    minutes: durations.includes(data?.minutes) ? data.minutes : 30,
    choice: Number.isInteger(data?.choice) && (species[data.choice] || data.choice === -1) ? data.choice : flowers[0],
    plants: Array.isArray(data?.plants) ? data.plants.filter(valid) : []
  };
}

// Anchor to the original boundary, even after several cycles away.
export function rollover(state, now) {
  const span = state.hours * hour;
  if (now - state.start < span) return false;
  state.start += Math.floor((now - state.start) / span) * span;
  state.plants = [];
  return true;
}
