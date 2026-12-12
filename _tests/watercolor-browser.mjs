import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { storageKey, restore, progress, rollover, hour, species, catalogue, randomKind, wilting, durations } from '../assets/js/watercolor-state.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = 'http://127.0.0.1:18772/';
const now = Date.now();
const cycle = restore(null, now);
cycle.hours = 48;
cycle.plants.push({ born: now, minutes: 480 });
assert.equal(progress(cycle.plants[0], now + 4*hour), .5);
assert.equal(rollover(cycle, now + 48*hour - 1), false);
assert.equal(rollover(cycle, now + 97*hour), true);
assert.equal(cycle.start, now + 96*hour);
assert.equal(cycle.plants.length, 0);
assert.deepEqual(restore('{', now), restore(null, now));
const legacy = [15,240,480].map(minutes => ({ kind: 1, seed: 42, u: .2, v: .3, born: now, minutes }));
const restored = restore(JSON.stringify({ minutes: 240, plants: legacy }), now);
assert.deepEqual(restored.plants, legacy);
assert.equal(restored.minutes, 30);
for (const minutes of [...durations,15,240,480]) {
  const end = now + minutes*60000;
  const plant = { ...legacy[0], minutes, seed: 2 };
  const saved = JSON.stringify({plants:[plant]});
  assert.equal(wilting(plant,end-180001),null);
  assert.equal(wilting(plant,end-180000),0);
  assert.equal(wilting(plant,end-90000),.5);
  assert.equal(wilting(restore(saved,end).plants[0],end-90000),.5);
  assert.equal(wilting(restore(saved,end).plants[0],end+hour),1);
  assert.equal(wilting({...plant,seed:1},end),null);
  assert.equal(JSON.stringify({plants:[plant]}),saved);
}
let losses=0;
for(let seed=0;seed<100000;seed++) {
  const plant={seed,born:now,minutes:10};
  if(wilting(plant,now+hour)===1) losses++;
}
assert.ok(losses>9600 && losses<10400);
console.log('Wilting frequency:',losses,'/ 100000 seeds');
assert.deepEqual([...catalogue].sort((a,b)=>a-b),species.map((_,id)=>id));
const counts = [0,0,0,0];
for(let i=0;i<100;i++){
  const kind=randomKind(()=>(i+.5)/100);
  const pos=catalogue.indexOf(kind);
  counts[pos<8?0:pos<13?1:pos<18?2:3]++;
}
assert.deepEqual(counts,[40,25,15,20]);

const browser = await chromium.launch({ headless: true, executablePath: process.env.EDGE_PATH });
const errors = [];
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
context.setDefaultTimeout(5000);
context.on('page', page => page.on('pageerror', e => errors.push(e.message)));
await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
await context.clock.setFixedTime(now);
const read = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
try {
  let page = await context.newPage();
  await page.goto(origin);
  const choose = id => page.click('[data-choice="' + id + '"]');
  const toggle = () => page.click('.watercolor-toggle');
  const stats = () => page.locator('.wc-stats b:visible').allTextContents();
  const tip = () => page.locator('.wc-tooltip').innerText();
  await toggle();
  await page.waitForSelector('#watercolor-panel');
  for (const width of [701, 1024, 1440]) {
    await page.setViewportSize({ width, height: width === 701 ? 620 : 900 });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const layout = await page.evaluate(() => {
      const group = document.querySelector('.paper-effects').getBoundingClientRect();
      const buttons = Array.from(document.querySelectorAll(".paper-effects button"), b => b.getBoundingClientRect());
      const back = document.querySelector('.site-footer a[href="#top"]');
      const rect = back.getBoundingClientRect();
      const target = document.elementFromPoint(rect.left + rect.width/2, rect.top + rect.height/2);
      return {
        right: document.documentElement.clientWidth - group.right === 24,
        column: buttons.length === 3 && buttons.every((b,i) => b.right === group.right && (!i || b.top > buttons[i-1].bottom)),
        clear: back.contains(target) && document.querySelector('#watercolor-panel').getBoundingClientRect().bottom < group.top
      };
    });
    assert.deepEqual(layout, {right:true, column:true, clear:true});
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.deepEqual(await page.locator('[data-minutes]').evaluateAll(nodes=>nodes.map(n=>+n.dataset.minutes)),[10,20,30,40,60,120]);
  assert.deepEqual(await page.locator('[data-hours]').evaluateAll(nodes=>nodes.map(n=>+n.dataset.hours)),[24,48]);
  assert.equal(await page.locator('#watercolor-panel h2, .wc-hint:visible').count(),0);
  assert.equal(await page.locator('.fiber-field, .garden-field:not(.watercolor-field)').count(),0);
  assert.equal(await page.locator('.wc-grid img').count(),28);
  assert.equal(await page.locator('.wc-grid img:visible').count(),16);
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.wc-grid img')).every(i=>i.naturalWidth===314));
  const rendered = await page.evaluate(async () => {
    const { paint, loadArt } = await import('/assets/js/watercolor-art.js');
    const { catalogue } = await import('/assets/js/watercolor-state.js');
    if (!await loadArt()) throw new Error('Incomplete botanical plates');
    return catalogue.map(id => {
      const heights = [];
      let sheet;
      for (const t of [0,.08,.23,.45,.63,.81,.96,1]) {
        sheet = paint(id,t,801,sheet);
        const rgba = sheet.getContext('2d').getImageData(0,0,314,314).data;
        const top = rgba.findIndex((value,i) => i%4===3 && value>90);
        heights.push(top<0 ? 0 : 314 - Math.floor(top/(314*4)));
      }
      return heights;
    });
  });
  rendered.forEach((heights,i)=>{
    assert.ok(heights.every(h=>h>0),species[catalogue[i]][1]+' visible at all stages');
    assert.ok(heights.at(-1)>heights[0]+60,species[catalogue[i]][1]+' develops');
  });
  const changed = await page.evaluate(async () => {
    const { specimen } = await import('/assets/js/watercolor-breeze.js');
    const { catalogue } = await import('/assets/js/watercolor-state.js');
    return catalogue.map(id=>{
      const shape = (age,wilt) => {
        const c=specimen(id,age,2,undefined,wilt).back;
        return c.getContext('2d').getImageData(0,0,314,314).data.filter((_,i)=>i%4===3);
      };
      const full=shape(1,0), middle=shape(.85,.5), dry=shape(1,1);
      const difference = (a,b)=>a.reduce((sum,v,i)=>sum+(Math.abs(v-b[i])>75),0);
      return [difference(full,dry),difference(middle,dry),dry.filter(v=>v>100).length];
    });
  });
  changed.forEach(([delta,animated,ink],i)=>{
    assert.ok(delta>800 && animated>300 && ink>1200, species[catalogue[i]][1]+' changes silhouette and remains visible');
  });
  const beforePreview = await read(page);
  await page.evaluate(() => window.addEventListener('contextmenu', e => {
    window.prevented = e.defaultPrevented;
  }, { once: true }));
  await page.click('[data-choice="26"] img', {button:'right'});
  assert.equal(await page.evaluate(() => window.prevented), true);
  assert.match(await page.locator('.wc-name').innerText(),/常春藤/);
  assert.match(await page.locator('.wc-preview span').innerText(),/萌芽/);
  await page.waitForFunction(() => document.querySelector('.wc-preview input').valueAsNumber > 150);
  assert.match(await page.locator('.wc-preview span').innerText(),/幼苗/);
  await page.waitForFunction(() => document.querySelector('.wc-preview input').valueAsNumber === 1000, null, {timeout:15000});
  assert.match(await page.locator('.wc-preview span').innerText(),/成熟.*100%/);
  await page.click('[data-action="back"]');
  assert.deepEqual(await read(page),beforePreview);
  await page.click('[data-page="1"]');
  assert.equal(await page.locator('.wc-grid img:visible').count(),12);
  await choose(1);
  await page.click('[data-minutes="10"]');
  // Reserve a known healthy seed for the mature sway assertion below.
  await page.evaluate(() => {
    const random = Math.random;
    Math.random = () => { Math.random = random; return 1/4294967296; };
  });
  await page.mouse.click(129, 440);
  await choose(-1);
  await page.click('[data-minutes="120"]');
  await page.mouse.click(86,630);
  await page.click('[data-post-search]');
  await page.click('[data-hours="48"]');
  await page.waitForTimeout(150);
  const initial = await read(page);
  assert.equal(initial.hours,48);
  assert.deepEqual(initial.plants.map(p=>p.minutes),[10,120]);
  assert.equal(initial.plants[0].kind,1);
  assert.ok(initial.plants[1].kind >= 0);
  assert.deepEqual(await stats(),['2','0']);
  await page.mouse.move(129,434);
  await page.waitForSelector('.wc-tooltip');
  assert.match(await tip(),/萌芽.*0%/);
  await context.clock.setFixedTime(now + 300000);
  await page.reload();
  await page.waitForSelector('.watercolor-field');
  await page.waitForTimeout(350);
  await page.mouse.move(129,437);
  await page.waitForSelector('.wc-tooltip');
  assert.match(await tip(),/橙黄小菇.*发育.*50%.*00:05:00.*00:05:00/s);
  await page.close();
  await context.clock.setFixedTime(now + hour);
  page = await context.newPage();
  await page.goto(origin);
  await page.waitForSelector('.watercolor-field');
  await toggle();
  await page.waitForTimeout(100);
  assert.deepEqual(await stats(),['1','1']);
  const snapshot = () => page.locator('.watercolor-field').evaluate(el=>el.toDataURL());
  const first = await snapshot();
  await page.waitForTimeout(520);
  assert.ok(first!==await snapshot(),'mature plants sway');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForTimeout(170);
  const still = await snapshot();
  await page.waitForTimeout(300);
  assert.ok(still===await snapshot(),'reduced motion holds mature plants still');
  await page.click('[data-page="1"]');
  await page.click('[data-choice="13"]', {button:'right'});
  await page.locator('.wc-preview input').fill('250');
  assert.match(await page.locator('.wc-preview span').innerText(),/幼苗.*25%/);
  await page.click('[data-action="play"]');
  await page.waitForTimeout(370);
  await page.click('[data-action="play"]');
  assert.ok(Number(await page.locator('.wc-preview input').inputValue())>250);
  assert.deepEqual((await read(page)).plants, initial.plants);
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#watercolor-panel'),false);
  await page.click('.garden-toggle');
  await page.waitForSelector('.garden-field:not(.watercolor-field)');
  await toggle();
  await page.click('[data-action="close"]');
  await page.waitForSelector('.fiber-field');
  await toggle();
  await page.click('[data-action="reset"]');
  await page.click('[data-action="cancel"]');
  assert.deepEqual((await read(page)).plants, initial.plants);
  await page.mouse.move(129,437);
  const remove = page.getByRole('button', {name:'清除这株橙黄小菇'});
  await remove.waitFor();
  const box = await remove.boundingBox();
  await page.mouse.move(box.x + box.width/2, box.y + box.height/2, {steps:20});
  await remove.click();
  assert.deepEqual(await read(page), {...initial, plants: initial.plants.slice(1)});
  await page.waitForSelector('.wc-tooltip', {state:'hidden'});
  await page.waitForFunction(() => document.querySelectorAll('.wc-stats b')[1].textContent === '0');
  assert.deepEqual(await stats(),['1','0']);
  await context.clock.setFixedTime(now + 25*hour);
  await page.reload();
  await page.waitForSelector('.watercolor-field');
  await toggle();
  await page.click('[data-hours="24"]');
  assert.equal((await read(page)).hours,48);
  await page.click('[data-action="confirm"]');
  assert.equal((await read(page)).hours,24);
  assert.equal((await read(page)).plants.length,0);
  await page.mouse.click(105,570);
  assert.equal((await read(page)).plants.length,1);
  await page.click('[data-action="reset"]');
  await page.click('[data-action="confirm"]');
  assert.equal((await read(page)).plants.length,0);
  await page.click('[data-page="0"]');
  await choose(21);
  await page.mouse.click(105,570);
  assert.equal((await read(page)).plants.length,1);
  assert.equal((await read(page)).plants[0].kind,21);
  await context.clock.setFixedTime(now + 49*hour);
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).plants.length===0,storageKey);
  await page.setViewportSize({width:701,height:680});
  await page.waitForFunction(() => document.querySelector('.watercolor-field').width === 701);
  await page.mouse.click(186,233);
  assert.equal((await read(page)).plants.length,1);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.mouse.move(186,232);
  await page.waitForSelector('.wc-tooltip');
  const card = await page.locator('.wc-tooltip').boundingBox();
  assert.ok(card.x + card.width < (await page.locator('#watercolor-panel').boundingBox()).x);
  await page.click('.wc-tooltip button');
  assert.equal((await read(page)).plants.length,0);
  await page.setViewportSize({width:1440,height:900});
  const born=now+49*hour;
  const mixed={start:born,minutes:10,hours:24,choice:12,plants:[
    {born,minutes:10,kind:12,seed:2,u:.1,v:.5},
    {born,minutes:10,kind:12,seed:1,u:.1,v:.8}
  ]};
  await page.evaluate(([key,state])=>localStorage.setItem(key,JSON.stringify(state)),[storageKey,mixed]);
  const inspectAt = async (elapsed) => {
    await context.clock.setFixedTime(born+elapsed);
    await page.reload();
    await page.waitForSelector('.watercolor-field');
    await toggle();
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('.wc-grid img')).every(i=>i.naturalWidth));
    await page.waitForTimeout(160);
    await page.mouse.move(144,449);
    await page.waitForSelector('.wc-tooltip');
    assert.deepEqual(await read(page),mixed);
    return tip();
  };
  assert.match(await inspectAt(419999),/发育/);
  await context.clock.setFixedTime(born+420000);
  await page.waitForFunction(()=>document.querySelector('.wc-tooltip span').textContent.includes('枯萎中'));
  assert.match(await tip(),/枯萎中.*70%/);
  await context.clock.setFixedTime(born+510000);
  await page.waitForFunction(()=>document.querySelector('.wc-tooltip span').textContent.includes('85%'));
  assert.match(await tip(),/枯萎中.*85%/);
  const midWilt=await snapshot();
  await inspectAt(510000);
  assert.equal(midWilt===await snapshot(),true,'mid-wilt reload keeps pose');
  assert.match(await inspectAt(600000),/已枯萎.*100%/);
  assert.deepEqual(await stats(),['0','1','1']);
  const finalWilt=await snapshot();
  assert.ok(midWilt!==finalWilt);
  assert.match(await inspectAt(hour),/已枯萎/);
  assert.equal(finalWilt===await snapshot(),true,'wilted form remains at rest');
  await page.click('.wc-tooltip button');
  assert.deepEqual(await read(page),{...mixed,plants:mixed.plants.slice(1)});
  await page.waitForFunction(()=>document.querySelector('.wc-stats span').hidden);
  assert.deepEqual(await stats(),['0','1']);
  await page.setViewportSize({width:680,height:800});
  await page.waitForSelector('.paper-effects',{state:'detached'});
  assert.equal(await page.locator('.watercolor-field,#watercolor-panel').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS controls, 28 growth and wilt silhouettes, weighting, playback, individual removal, sway, reduced motion, timing, recovery and desktop gate');
} finally {
  await browser.close();
}
