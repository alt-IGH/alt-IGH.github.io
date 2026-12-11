---
layout: editorial
title: 首页
---

<header class="masthead">
  <h1>{{ site.description | escape }}</h1>
  <dl class="masthead-meta">
    <div><dt>作者</dt><dd>{{ site.author | escape }}</dd></div>
    <div><dt>文章总数</dt><dd>{{ site.posts | size }} 篇</dd></div>
    {% assign latest = site.posts | first %}
    {% if latest %}
    <div><dt>最近发表</dt><dd><time datetime="{{ latest.date | date_to_xmlschema }}">{{ latest.date | date: '%Y-%m-%d' }}</time></dd></div>
    {% endif %}
  </dl>
</header>

<div id="quick-note" hidden></div>

{% include post-index.html %}
