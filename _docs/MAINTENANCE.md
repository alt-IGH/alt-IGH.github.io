# 博客维护与访问统计

## 项目及部署

- 本地：`E:\vs\blog`；原仓库：<https://github.com/alt-IGH/alt-IGH.github.io>。
- Jekyll / Kramdown，GitHub Pages 默认 Primer 主题；未新增框架或运行依赖。
- 已在 GitHub Settings → Pages 确认：Deploy from a branch，`main`，`/ (root)`。
- GitHub 内置 Pages 构建发布，不是仓库内的教学练习 workflows 负责部署。
- `_posts/` 存放文章，`index.md` 是首页，`_config.yml` 是配置。
- `_includes/head-custom.html` 使用主题现有的公共扩展入口；官方脚本所有采用该主题布局的页面只加载一次，自定义脚本仅文章页加载。
- 自定义脚本通过 DOM Range 测量 `.markdown-body` 中的正文，排除站点标题和页脚，不修改 DOM、样式或文章内容。未来更换主题时需同步检查此选择逻辑。

## 日常维护

安装 Git for Windows 后重新打开 VS Code/终端，在项目目录执行：

```powershell
git pull --ff-only
# 编辑现有文章，或在 _posts 中新建 YYYY-MM-DD-英文标识.md
git status
git diff
git add _posts/你的文章文件.md
git commit -m "更新文章"
git push origin main
```

文章开头保留 YAML 元数据，例如：

```yaml
---
layout: post
title: "文章标题"
date: 2026-12-02
---
```

推送后到仓库 Actions 查看 `pages build and deployment`，成功后再检查线上页面。
不必在本机安装 Jekyll 才能维护 Markdown；GitHub 会构建。需要本地完整预览时可另行配置 Ruby/Jekyll，本次没有增加这些依赖。
如果远端有新提交，先拉取并处理差异，不要强制推送。凭据由 Git Credential Manager 保存，不能写入仓库。
提交身份仅设置在此仓库：`alt-IGH <294467295+alt-IGH@users.noreply.github.com>`。

## 在 Umami 查看

登录 <https://cloud.umami.is/>，选择网站 `ywy`（域名 `alt-igh.github.io`）。
按所需日期筛选，并确认后台显示时区；不要把 UTC 和北京时间混淆。

| 需求 | 入口与含义 |
| --- | --- |
| 访客、浏览量、访问次数 | 网站 Overview 中 Visitors / Views / Visits；文章浏览量按 Pages/Path 筛选。自定义事件数量不等于文章浏览量。 |
| 具体时间、浏览的文章和顺序 | Sessions/访客活动 → 访问详情，查看按时间排列的页面和事件；Journey 用于聚合路径分析。匿名会话可能合并或拆分，不是身份记录。 |
| 实时访问 | Realtime，查看最近的页面访问和事件。 |
| 原生访问时长 | Visit duration 为 Umami 根据事件时间估计的指标，不等于前台阅读时间；短访问、最后一页及缺失事件可能不准确。 |
| 文章有效停留、阅读进度 | Events → `article-engagement` → Properties，按 Path / `article_path` 筛选文章，再查看下面的字段；访问详情中的事件可按时间核对单次阅读。 |

自定义事件 `article-engagement` 参数：

| 参数 | 含义 |
| --- | --- |
| `article_path` | 文章路径，不包含查询参数或锚点。官方事件本身也附带页面标题和 URL。 |
| `active_seconds_delta` | 本次上报覆盖的新增可见秒数；汇总时只累加此值。 |
| `active_seconds_total` | 当前页面实例从打开到本次上报的累计可见秒数；用于读取快照，不能把多条累计值相加。刷新/重新打开重新计时；BFCache 恢复延续原实例。 |
| `max_scroll_percent` | 当前页面实例到本次上报为止，视口底部达到的正文最大百分比（0–100）。短文章首屏完整可见时即为 100，不代表确实阅读完毕。 |

Properties 选择 `article-engagement` 后再选择参数。字符串可按值查看；数值参数在当前后台有 Total / Average / Median / Max / Min，并在下方显示每条事件的完整参数和 Created 时间。筛选单篇文章后，`active_seconds_delta` 的 Total 就是已收到的可见秒数总和。Average 是每段报告的平均值，不是每次阅读的平均时长；`max_scroll_percent` 的 Average 也会重复计入同次阅读的多个快照。不要累加 `active_seconds_total`。需要精确按每次页面实例分组时，可导出进一步分析；没有新增页面实例或访客专属 ID，因此同一路径多次重开需结合原生会话时间线区分。
单次访问总时长使用 Umami 原生访问指标。它不保证包括最后一页停留，也不保证精确覆盖实际访问；本实现没有重新开发会话系统。

## 上报、隐私与限制

- 可见时计时；隐藏标签页、最小化时暂停，恢复可见继续。前台静置也会计时，不能判断是否真的在阅读，也不追踪视线、键盘内容或鼠标轨迹。
- 每累计约 60 秒未报告的可见时间分段上报；每 15 秒检查一次。切到后台尝试上报，普通报告之间至少间隔 10 秒；离开页面通过 `pagehide` 补报剩余秒数和滚动进度。
- 先记录已报告快照，再调用官方 `umami.track()`，避免 `visibilitychange` 和 `pagehide` 重复累计；不重试结果不明的请求，避免双计。
- 官方脚本当前使用 `fetch(..., { keepalive: true })`。这能改善离开时传输，但断网、广告拦截、系统强杀、崩溃或配额限制仍会丢数据。分段上报减小丢失范围，不承诺完整交付。秒数向下取整，最多不足 1 秒尾数误差。
- 脚本不可用或请求失败不会阻断文章。没有额外服务器、依赖、公开计数器、提示横幅或弹窗。
- 没有新增姓名/联系方式收集、指纹代码、cookies、本地存储、专属链接或 `umami.identify()`。Umami 自身按其隐私机制处理匿名会话、IP/浏览器等请求信息；“不新增身份采集”不表示第三方网络请求完全不处理 IP。
- 自定义事件及每个参数会消耗 Cloud 事件额度；当前每次报告包含 1 个事件和 4 个参数，应在 Usage 中关注用量。不要开启付费试用或升级套餐来测试。
- 已于 2026-12-02 登录实际账号确认 Billing：当前为 Hobby（$0/月），每月 100,000 事件、1 个网站、保留 6 个月。Events 的 Properties 页可查看本次自定义事件及全部四项参数，无需升级或启用付费试用；额度与政策以后可能变化。

## 自测

1. 打开首页与文章，开发者工具 Network 中应只有一个 `script.js`，文章还有一个 `article-analytics.js`，查看请求而不是只看脚本标签存在。
2. 文章前台停留 65–80 秒，观察到 Umami `api/send` 请求；payload 中应有 `name: article-engagement` 和上面的参数。测试流量会进入真实统计。
3. 切到别的标签页 30 秒，再切回阅读约 10 秒后离开。`active_seconds_total` 应不包含后台 30 秒。
4. 滚到正文后面再返回顶部；后续 `max_scroll_percent` 不应下降。隐藏再关闭页面时，连续报告的 delta 不应重复覆盖相同时间。
5. Umami Events/Properties 应出现事件和参数；Sessions 详情核对页面顺序，Realtime 核对最近活动。数据展示可能略有延迟。
6. 浏览器禁用/阻止统计脚本，文章内容、链接和原有功能应仍可访问。

本地逻辑测试（需要 Node 18+，不需安装 npm 包）：

```powershell
node --test _tests/article-analytics.test.cjs
```

已覆盖 12 种计时/上报边界情形。模拟测试不能替代浏览器实测、GitHub Pages 构建结果或 Cloud 后台数据验证。

## 本次验证记录（2026-12-02）

- 功能提交 `4054ca7` 的 GitHub Pages 构建及部署成功：<https://github.com/alt-IGH/alt-IGH.github.io/actions/runs/46797384649>；GitHub API 返回 Pages `built`，部署分支 `main`、根目录 `/`。
- 首页与两篇文章均为 HTTP 200；首页官方脚本 1 次、自定义脚本 0 次；两篇文章各自官方脚本 1 次、自定义脚本 1 次。线上 JS 与本地文件一致。
- 仅新增统计入口、JS、测试和此维护说明，未修改原文章、首页、配置、样式和教学 workflows。
- 在 Edge 实际打开两篇文章后，Cloud Overview 显示 1 位访客、1 次访问、2 次页面浏览；Events 显示 `article-engagement`，Properties 可读 `article_path`、`active_seconds_delta`、`active_seconds_total`、`max_scroll_percent`。
- 实际记录示例：第一篇的两次 delta 为 30 秒、1 秒，total 为 30 秒、31 秒；第二篇的首条 delta/total 为 14 秒；两篇短文章首屏可见，滚动进度均为 100%。这些是真实后台记录，测试流量没有删除。
- 第二篇在后台停留数分钟后恢复前台：后续周期报告 delta 为 67 秒、total 为 81 秒，切走时补报 delta 30 秒、total 111 秒；未把后台数分钟算入累计值。Cloud 最终可见 5 条事件，验证了前台周期报告、后台暂停/恢复以及增量累加。
- Sessions 访问详情实际显示：10:47:20 浏览第一篇，10:48:11 浏览第二篇，后续各条自定义事件按时间排列；原生 Visit duration 为 5 分 20 秒。这个时长包含事件之间的后台间隔，与两篇文章合计已报告的 142 秒可见时间含义不同。
- Realtime 页面已实际显示两篇文章的浏览时间线与 5 条 `article-engagement` 事件。日常浏览量请使用 Overview 的 Views，避免把实时页面按路径列出的全部事件次数当作纯页面浏览量。
- 本次没有在本地安装 Ruby/Jekyll；构建验证依靠实际 GitHub Pages 成功结果。统计脚本不可用/抛错、长文章的不同滚动百分比和前进后退缓存通过本地模拟测试覆盖，未将其全部声称为线上浏览器验证；真实断网和强制关闭进程未实测。

参考：<https://docs.umami.is/docs/event-data>、<https://docs.umami.is/docs/tracker-functions>、<https://docs.umami.is/docs/sessions>、<https://docs.umami.is/docs/metric-definitions>、<https://umami.is/pricing>。
