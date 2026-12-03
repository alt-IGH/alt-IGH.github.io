# 编辑器换行修复（2026-12-03）

## 原因和文章核查

正文使用 TOAST UI 的 `getMarkdown()`，草稿直接保存字符串；JSON、Worker 图片替换和 `serializePost()` 都没有压平换行。标题等元数据单独编辑时，现有 `bodyChanged` 逻辑继续提交原始正文。

真实 Edge 验证：富文本一次 Enter 输出 `A\nB`，两次输出 `A\n\nB`。原编辑器预览将软换行渲染为 `<br>`，而 Jekyll 默认软换行不会生成 `<br>`。另外，编辑器空段落、预览段落 margin、Primer 段落 margin 使用不同间距，TOAST 的空行 `<br>` 还有独立的 160% 行高。

只读获取远端 main（`fc07841`），核查其 7 篇文章，包括 `2026-12-03-进展抱告-26-12-3.md`；原始 Markdown 存在换行和段落空行，未发现正文被压平为一行。单行短文章本身不足以推断是否曾丢失内容。本地 5 篇文章亦保留原有换行。本次没有修改任何文章文件，也没有尝试根据标点恢复段落。

## 修改

- `_config.yml` 明确设置 GFM 和 `hard_wrap: true`，使用 GitHub Pages 自带解析器。
- 额外空行的默认序列化为 `A\n\n<br>\nB`；GFM 会在 `<br>` 后的换行处再生成一个 `<br>`。新增编辑器插件仅标记并序列化顶层多余空段落，生成 `A\n\n<br>B`，从而保持空行数量，重载后也不会增长。标记只在转换中临时存在，不写入 Markdown；不扫描替换用户文本、代码或 Markdown 模式的原文。列表等块级转换继续沿用上游逻辑。
- 两个页面入口加载 `article-content.css`，统一正文的字体、行高和段落空行距离，空白富文本段落继续占据一个完整行高。代码块继续使用原有样式。
- 保存、API 和文章内容无需迁移。配置生效后，现有 Markdown 中的单换行会显示为换行。

## 验证与运行

`_tests/line-breaks.test.mjs` 使用 Playwright + Edge 真正按键输入，分别在 1100px 和 390px 视口测试 1–5 次 Enter；比较富文本、预览和实际 Kramdown HTML 的文字纵向距离。覆盖序列化、模拟 API 保存、Front Matter 解析、重载稳定性、Markdown 原文、标题、粗斜体、删除线、链接、任务列表、引用、表格、代码块及工具栏加粗。

测试使用 GitHub Pages 公布的 kramdown 2.4.0、kramdown-parser-gfm 1.1.0；`render-markdown.rb` 直接读取本项目配置。需安装 Node、Playwright、浏览器、Ruby 及上述两个 gem，然后运行：

```powershell
# 非默认安装位置可设置 EDGE_PATH、RUBY；自定义 gem 位置可设置 GEM_HOME/GEM_PATH。
node _tests/line-breaks.test.mjs
node --input-type=module -e "import('./_tests/admin.test.mjs').then(async m => console.log(await m.run()))"
node --test _tests/article-analytics.test.cjs
```

验证范围是本地实际渲染器和浏览器，不冒充完整 Jekyll 构建或正式部署。本次没有提交、推送或发布测试文章。正式生效需部署这些前端文件及 Jekyll 配置；Worker 未改动，无需重新部署。

参考：[GFM 的 hard_wrap 实现](https://kramdown.gettalong.org/rdoc/Kramdown/Parser/GFM.html)、[GitHub Pages 依赖版本](https://pages.github.com/versions/)。
