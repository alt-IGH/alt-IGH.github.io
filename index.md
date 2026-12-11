---
layout: default
title: hi
---

# 📝 

<div id="quick-note" hidden></div>

<ul id="home-posts">
  {% for post in site.posts %}
    <li data-post-path="{{ post.path | escape }}">
      <a href="{{ post.url | relative_url }}">{{ post.title | default: '无标题' | escape }}</a>
      <span style="color: #666; font-size: 0.9rem;">
        ({% include publication-time.html date=post.date %})
      </span>
    </li>
  {% endfor %}
</ul>

<p id="home-post-count" style="margin-top: 2rem; color: #888; font-size: 0.9rem;">
  共 {{ site.posts | size }} 篇文章
</p>
