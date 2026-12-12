---
layout: editorial
title: 首页
---

<header class="journal-cover">
  <div class="intro">
    <h1>{{ site.description | escape }}</h1>
    <p>我随便写了一些日记放在这里。</p>
    <button type="button" data-random hidden>
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3.5-1.5 5-3.7M14 9.5C15 7.5 16.5 6 18 6h3m-3-3 3 3-3 3"/></svg>
      随机读一篇
    </button>
  </div>
  {% include landscape.html %}
</header>

<div id="quick-note" hidden></div>

{% include post-index.html %}
