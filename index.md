---
layout: editorial
title: 首页
---

<div class="journal-home">
  <div class="journal-margin">
    <header class="journal-intro">
      <h1>{{ site.description | escape }}</h1>
      <p>我随便写了一些日记放在这里。</p>
      <div class="journal-shortcuts">
        <button type="button" data-random hidden>
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3.5-1.5 5-3.7M14 9.5C15 7.5 16.5 6 18 6h3m-3-3 3 3-3 3"/></svg>
          随机读一篇
        </button>
        <button type="button" class="note-toggle" aria-controls="quick-note" aria-expanded="false" hidden>
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 12-12a2.83 2.83 0 0 1 4 4L8 20l-5 1Z M14 6l4 4 M13 21h8"/></svg>
          <span>随手记</span>
        </button>
      </div>
    </header>
    <nav class="space-links" aria-labelledby="space-heading" hidden>
      <header>
        <h2 id="space-heading">我的空间</h2>
        <button type="button" data-manage-links hidden>管理链接</button>
      </header>
      <ul id="space-list"></ul>
      <button type="button" data-add-link hidden>＋ 添加链接</button>
    </nav>
  </div>
  <div class="journal-pages">
    <div id="quick-note" hidden></div>
    {% include post-index.html %}
  </div>
</div>
<script type="module" src="{{ '/assets/js/home-links.js' | relative_url }}"></script>
