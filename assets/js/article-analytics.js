/* Visible article time and maximum article scroll extent. No visitor identifiers. */
(function () {
  'use strict';

  if (window.__articleAnalyticsStarted) return;
  window.__articleAnalyticsStarted = true;

  // Track the reading body independently from nearby navigation and metadata.
  var container = document.querySelector('.markdown-body');
  if (!container) return;
  var content = container.dataset && 'articleContent' in container.dataset;
  var nodes = Array.from(container.childNodes);
  var heading = container.firstElementChild;
  var start = !content && heading && heading.matches('h1') && heading.querySelector('a')
    ? nodes.indexOf(heading) + 1 : 0;
  var footer = !content && Array.from(container.children).find(function (element) {
    return element.classList.contains('footer');
  });
  var end = footer ? nodes.indexOf(footer) : nodes.length;
  if (start >= end) return;
  var article = document.createRange();
  article.setStart(container, start);
  article.setEnd(container, end);

  var activeMs = 0;
  var lastTick = performance.now();
  var visible = document.visibilityState === 'visible';
  var suspended = false;
  var sentMs = 0;
  var maxScroll = 0;
  var sentScroll = -1;
  var lastReport = -Infinity;
  var scrollTimer;
  var path = window.location.pathname.slice(0, 500);

  function tick() {
    var now = performance.now();
    if (visible && !suspended) activeMs += Math.max(0, now - lastTick);
    lastTick = now;
  }

  function measureScroll() {
    if (!visible || suspended) return;
    var rect = article.getBoundingClientRect();
    if (rect.height <= 0 || rect.top >= window.innerHeight) return;
    var percent = Math.floor(100 * (window.innerHeight - rect.top) / rect.height);
    maxScroll = Math.max(maxScroll, Math.max(0, Math.min(100, percent)));
  }

  function report(final) {
    var now = performance.now();
    var totalMs = Math.floor(activeMs / 1000) * 1000;
    if (totalMs === sentMs && maxScroll <= sentScroll) return;
    // Rapid tab switching cannot generate a stream of tiny events. pagehide may
    // send the remaining delta, but never repeats the previous time segment.
    if (!final && now - lastReport < 10000) return;
    if (!window.umami || typeof window.umami.track !== 'function') return;
    var deltaSeconds = (totalMs - sentMs) / 1000;
    // Reserve before invoking the asynchronous tracker: visibilitychange and
    // pagehide often fire together. Do not retry ambiguous network failures.
    sentMs = totalMs;
    sentScroll = maxScroll;
    lastReport = now;
    try {
      Promise.resolve(window.umami.track('article-engagement', {
        article_path: path,
        active_seconds_delta: deltaSeconds,
        active_seconds_total: totalMs / 1000,
        max_scroll_percent: maxScroll
      })).catch(function () {});
    } catch (_) {
      // Analytics must never interrupt navigation or article features.
    }
  }

  measureScroll();
  // No request on every scroll: take a local maximum at most four times/second.
  window.addEventListener('scroll', function () {
    if (scrollTimer) return;
    scrollTimer = window.setTimeout(function () {
      scrollTimer = undefined;
      measureScroll();
    }, 250);
  }, { passive: true });
  window.addEventListener('resize', measureScroll, { passive: true });
  window.addEventListener('load', measureScroll);
  window.setInterval(function () {
    tick();
    measureScroll();
    if (visible && !suspended && activeMs - sentMs >= 60000) report(false);
  }, 15000);

  document.addEventListener('visibilitychange', function () {
    tick();
    // Capture the final visible viewport before pausing.
    measureScroll();
    visible = document.visibilityState === 'visible';
    if (visible) measureScroll();
    else report(false);
  });
  window.addEventListener('pagehide', function () {
    tick();
    measureScroll();
    suspended = true;
    report(true);
  });
  window.addEventListener('pageshow', function (event) {
    if (!event.persisted) return;
    // Back/forward cache restores the same instance; exclude time in the cache.
    lastTick = performance.now();
    suspended = false;
    visible = document.visibilityState === 'visible';
    measureScroll();
  });
}());
