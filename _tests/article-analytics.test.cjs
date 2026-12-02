// Run: node --test _tests/article-analytics.test.cjs (Node 18+; no dependencies).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('assets/js/article-analytics.js', 'utf8');

function browser(options = {}) {
  let now = 0;
  let nextId = 0;
  const timers = new Map();
  const handlers = { window: {}, document: {} };
  const events = [];
  const rect = { top: 0, height: 3200 };
  const heading = { matches: () => true, querySelector: () => ({}) };
  const content = { classList: { contains: () => false } };
  const footer = { classList: { contains: name => name === 'footer' } };
  heading.classList = { contains: () => false };
  const container = {
    firstElementChild: heading,
    childNodes: [heading, content, footer],
    children: [heading, content, footer]
  };
  const listen = target => (name, handler) => {
    (handlers[target][name] ||= []).push(handler);
  };
  const schedule = (callback, ms, repeat) => {
    const id = ++nextId;
    timers.set(id, { callback, next: now + ms, repeat });
    return id;
  };
  const window = {
    location: { pathname: '/2026/08/18/first-post/' },
    innerHeight: 800,
    addEventListener: listen('window'),
    setInterval: (callback, ms) => schedule(callback, ms, ms),
    setTimeout: (callback, ms) => schedule(callback, ms, 0),
    umami: options.noTracker ? undefined : {
      track(name, data) {
        events.push({ name, ...data });
        if (options.throwTracker) throw new Error('Unavailable');
        return options.rejectTracker ? Promise.reject(new Error('Offline')) : Promise.resolve();
      }
    }
  };
  const document = {
    visibilityState: options.hidden ? 'hidden' : 'visible',
    addEventListener: listen('document'),
    querySelector: () => options.noContainer ? null : container,
    createRange: () => ({
      setStart(node, offset) { assert.equal(node, container); assert.equal(offset, 1); },
      setEnd(node, offset) { assert.equal(node, container); assert.equal(offset, 2); },
      getBoundingClientRect: () => rect
    })
  };
  const context = vm.createContext({ window, document, performance: { now: () => now }, Promise });
  vm.runInContext(source, context);
  function emit(target, name, event = {}) {
    for (const callback of handlers[target][name] || []) callback(event);
  }
  return {
    events, window, rect,
    rerun: () => vm.runInContext(source, context),
    advance(ms) {
      const end = now + ms;
      while (true) {
        const entry = [...timers].filter(([, timer]) => timer.next <= end)
          .sort((a, b) => a[1].next - b[1].next)[0];
        if (!entry) break;
        const [id, timer] = entry;
        now = timer.next;
        if (timer.repeat) timer.next += timer.repeat;
        else timers.delete(id);
        timer.callback();
      }
      now = end;
    },
    hide() { document.visibilityState = 'hidden'; emit('document', 'visibilitychange'); },
    show() { document.visibilityState = 'visible'; emit('document', 'visibilitychange'); },
    leave: () => emit('window', 'pagehide'),
    restore: () => emit('window', 'pageshow', { persisted: true }),
    scroll: () => emit('window', 'scroll')
  };
}

test('60 seconds visible sends one delta with the article path', () => {
  const b = browser();
  b.advance(60000);
  assert.equal(b.events.length, 1);
  assert.equal(b.events[0].active_seconds_delta, 60);
  assert.equal(b.events[0].active_seconds_total, 60);
  assert.equal(b.events[0].article_path, '/2026/08/18/first-post/');
  assert.equal(b.events[0].max_scroll_percent, 25);
});

test('hidden time is excluded and visible time resumes', () => {
  const b = browser();
  b.advance(30000); b.hide(); b.advance(300000); b.show(); b.advance(30000); b.leave();
  assert.equal(b.events.length, 2);
  assert.deepEqual(b.events.map(e => e.active_seconds_delta), [30, 30]);
  assert.equal(b.events[1].active_seconds_total, 60);
});

test('visibilitychange followed by pagehide does not duplicate a segment', () => {
  const b = browser();
  b.advance(27000); b.hide(); b.leave(); b.leave();
  assert.equal(b.events.length, 1);
  assert.equal(b.events[0].active_seconds_delta, 27);
});

test('rapid tab switching is rate limited without duplicating time', () => {
  const b = browser();
  for (let i = 0; i < 20; i++) {
    b.advance(1000); b.hide(); b.advance(1000); b.show();
  }
  b.leave();
  assert.ok(b.events.length <= 5);
  assert.equal(b.events.reduce((sum, e) => sum + e.active_seconds_delta, 0), 20);
});

test('scroll records a maximum, clamps to 100, and does not send on every scroll', () => {
  const b = browser();
  b.rect.top = -1760; b.scroll(); b.advance(250);
  b.rect.top = 0; b.scroll(); b.advance(250);
  assert.equal(b.events.length, 0);
  b.hide();
  assert.equal(b.events[0].max_scroll_percent, 80);
  b.show(); b.rect.top = -4000; b.scroll(); b.advance(10000); b.hide();
  assert.equal(b.events[1].max_scroll_percent, 100);
});

test('a short article completely in the viewport reports 100 percent', () => {
  const b = browser();
  b.rect.height = 100; b.scroll(); b.advance(250); b.leave();
  assert.equal(b.events[0].max_scroll_percent, 100);
});

test('an initially hidden page does not accumulate background time', () => {
  const b = browser({ hidden: true });
  b.advance(300000); b.show(); b.advance(5000); b.leave();
  assert.equal(b.events[0].active_seconds_total, 5);
});

test('back-forward cache excludes cached time and keeps already reported deltas', () => {
  const b = browser();
  b.advance(20000); b.leave(); b.advance(300000); b.restore(); b.advance(20000); b.leave();
  assert.deepEqual(b.events.map(e => e.active_seconds_delta), [20, 20]);
  assert.equal(b.events[1].active_seconds_total, 40);
});

test('a failed or blocked Umami script does not throw; late availability works', () => {
  const b = browser({ noTracker: true });
  b.advance(120000);
  assert.equal(b.events.length, 0);
  b.window.umami = { track: (name, data) => b.events.push({ name, ...data }) };
  b.advance(15000);
  assert.equal(b.events[0].active_seconds_total, 135);
});

test('tracker exceptions and promise rejections do not escape', async () => {
  for (const options of [{ throwTracker: true }, { rejectTracker: true }]) {
    const b = browser(options);
    assert.doesNotThrow(() => { b.advance(60000); b.hide(); b.leave(); });
    await Promise.resolve();
    assert.equal(b.events.length, 1);
  }
});

test('loading the custom script twice installs only one set of handlers', () => {
  const b = browser();
  b.rerun(); b.advance(60000); b.hide();
  assert.equal(b.events.length, 1);
});

test('missing theme container is a safe no-op', () => {
  const b = browser({ noContainer: true });
  assert.doesNotThrow(() => { b.advance(60000); b.leave(); });
  assert.equal(b.events.length, 0);
});
