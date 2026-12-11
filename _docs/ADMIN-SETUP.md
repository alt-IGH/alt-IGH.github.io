# 内置写作与发布：配置及维护

博客继续由 Jekyll / GitHub Pages 构建，Pages 设置保持 `main / (root)`。无需改用 Sites 托管。管理入口 `/admin/` 是静态页面，服务端 API 是独立的 Cloudflare Worker；公开页面中只有 Worker 地址，没有任何 GitHub 凭据。

## 当前正式配置（2026-12-03）

- 管理页：<https://alt-igh.github.io/admin/>
- API：<https://blog-admin-api.weiyi0755.workers.dev>
- KV 绑定 `AUTH`：`a55d306decdd4d8cb05f62ddfce7c14c`。
- Client ID 已同步到本地公开变量，两个 Secret 仍只保存在 Cloudflare；部署前后均核对过 Secret 名称。
- `keep_vars = true` 保留控制台变量；保留原有关闭预览地址和启用运行日志的设置。代码部署不会重建、删除或读取 Secret 的值。
- 初次正式前端提交 `5b160d7`，实际 GitHub Pages 构建成功。当前站主已亲自确认 GitHub 管理员登录成功。
- 本机旧分支存在未推送文章提交，因此正式发布使用基于最新远端的隔离工作区 `_tools/deploy`。原工作区的五篇本地文章保持原样，远端新增或修改的文章也保留。后续同步应以最新远端为准，避免推送旧文章或强制推送。

下方是重建服务时的完整配置说明；当前服务已完成配置，无需重复创建密钥或 KV。

## 为什么需要服务端

GitHub Pages 无法运行 OAuth 回调、保管密钥或校验写入权限。Worker 用 GitHub OAuth 确认登录账户，再以只授权本仓库的细粒度 Token 操作文章。OAuth 只请求 `read:user`，不向浏览器发放 GitHub Token。管理员必须同时匹配 GitHub 数字 ID 和用户名。写入目标固定在 Worker 配置中的仓库和分支，客户端无法指定其他仓库。

新登录会得到有效期 90 天的随机管理会话，保存在博客源的 localStorage，供同一浏览器刷新、重开和跨标签页恢复。已有旧会话沿用原到期时间。Worker 的 AUTH KV 按令牌哈希保存会话，退出时删除服务端会话和浏览器令牌。OAuth 的 state、verifier 和一次性登录码继续短期有效。首页会先向 Worker 验证会话，再显示管理员操作。

## 需要站主完成的配置

密钥只在 Cloudflare 的 Secret 输入处填写，不要发在聊天中、写进 admin-config.js、wrangler.toml 或提交到仓库。

1. 在 Cloudflare 创建 Worker `blog-admin-api` 和一个 Workers KV 命名空间。在 `_admin-service/wrangler.toml` 中将 `AUTH` 的 `id` 改为该命名空间 ID。ID 不是密钥。
2. 创建 GitHub OAuth App：主页 `https://alt-igh.github.io`，回调地址 `https://你的Worker域名/auth/callback`。将 Client ID 作为 Worker 普通变量 `GITHUB_CLIENT_ID`，Client Secret 作为 **Secret** `GITHUB_CLIENT_SECRET`。
3. 创建 GitHub **fine-grained personal access token**，Repository access 仅选择 `alt-IGH.github.io`，Repository permissions 设置 **Contents: Read and write**、**Actions: Read-only**，Metadata 为默认只读。设置合理有效期。将其作为 Worker **Secret** `GITHUB_WRITE_TOKEN`。不需要管理仓库、工作流写入或账户全局权限。
4. 核对 `ADMIN_LOGIN` 和 `ADMIN_ID`。当前按仓库提交身份配置为 `alt-IGH / 294467295`；可通过 `https://api.github.com/users/alt-IGH` 核对公开数字 ID。核对域名、`ADMIN_URL`、目标仓库与分支。项目型 Pages 如有子路径，应同时配置 `SITE_BASEURL` 与前端路径。
5. 安装 Node.js LTS，在本项目打开终端，使用以下命令完成 Worker 部署。生产部署前应先用自己的测试仓库验收。

```powershell
cd _admin-service
npx wrangler login
npx wrangler kv namespace create AUTH
# 将输出的命名空间 ID 填入 wrangler.toml
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler secret put GITHUB_WRITE_TOKEN
npx wrangler deploy
```

`wrangler.toml` 需要补充 `GITHUB_CLIENT_ID = "你的Client ID"` 到 `[vars]` 区域。不要把 Secret 放到 `[vars]`。如果已有 KV，跳过创建命令并填写已有 ID。

6. 修改 `assets/js/admin-config.js`，仅填写公开地址：

```js
window.BLOG_ADMIN = Object.freeze({ api: 'https://你的Worker域名' });
```

7. 将代码按原流程提交并推送到 `main`，等待 Pages 部署，然后在首页点击「管理」，由站主亲自完成 GitHub 授权。回到电脑端首页会看到随手记和文章编辑链接，文章页会出现「编辑本文」。同一浏览器的新标签页会自动验证已保存的登录状态。

## 首页随手记

- 公开发文继续写入 `_posts`，图片由现有 GitHub 发布流程转为站内附件，发布时间以 Worker 的北京时间为准。保存草稿或私密文章时，内容及图片通过管理员接口同步到 `NOTES` Durable Object 的私有 SQLite 数据库。部署 Worker 时 Wrangler 会自动创建该绑定的存储。
- 输入先写入浏览器的 IndexedDB，稍后同步云端。另一台设备可在电脑首页的「草稿与私密文章」打开已同步的内容。并发修改触发冲突时，当前修改会另存一条。有待同步的本地草稿时，重新打开首页并联网会继续尝试同步。单条随手记同步上限为 7 MB（含图片）。
- 管理页原有的整篇文章编辑草稿仍按原方式保存在浏览器。首页随手记使用独立的草稿列表。

配置参考：[GitHub OAuth 授权](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)、[Git Trees API](https://docs.github.com/en/rest/git/trees)、[Cloudflare Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)。

## 写作与数据规则

- 富文本为默认界面，底部可切换 Markdown / WYSIWYG。Markdown 模式带实时预览；手机使用预览标签切换。支持快捷键撤销、重做，也提供可见按钮。
- 草稿使用 IndexedDB，只保存在本浏览器，按已验证的管理员账户区分。图片粘贴、拖拽或上传时先变成草稿内的数据，不会提前上传。清除浏览器数据、隐私模式关闭或更换设备会失去本地草稿；请使用「导出备份」。退出登录不会删除草稿；再次登录后可恢复。草稿不是跨设备同步或本地磁盘加密存储，同一系统账户的其他使用者可访问浏览器数据。
- 每次输入自动排队保存，Ctrl/⌘+S 可手动保存。刷新会恢复当前已落盘草稿；突然断电时尚未完成的 IndexedDB 事务不作绝对保证。保存失败会明确提示，发布失败保留草稿。
- 新文章使用 `YYYY-MM-DD-标题标识.md`；同名拒绝覆盖。发布时间由 Worker 在发布请求时自动记录到分钟，存为 `YYYY-MM-DD HH:mm +0800`，不使用草稿创建时间或客户端日期。页面显示 `YYYY-MM-DD HH:mm`（北京时间）。
- 编辑时载入全部 YAML 属性，可展开「文章属性」维护。发布时间只读；Worker 从匹配 SHA 的仓库原文读取并保留原日期，忽略客户端日期修改。没有 date 属性的文章继续使用文件名日期，不新增日期。YAML 的注释与排版会被规范化。对于 Kramdown 专用语法、Liquid 和复杂原生 HTML，请优先使用 Markdown 模式；富文本转换不保证保留非标准扩展的全部格式。未改正文时提交原始正文，避免无意义转换。
- 发布前校验内容和 `published` 属性。`published: false` 应保留为本地草稿，API 拒绝上传。草稿不预设发布时间，实际发布时自动记录。
- `_config.yml` 固定 `timezone: Asia/Shanghai`；首页及未来的归档、分类列表统一遍历 Jekyll 原生 `site.posts`，不要重新按标题或更新日期排序。Jekyll 原生日期降序保留已有同一时间文章的路径降序，管理列表也以该顺序为基础稳定排序。旧文章只有日期时按当天 `00:00` 处理，不修改旧文件、不猜测具体时刻。显示时间复用 `_includes/publication-time.html`。
- 本地图片最多 5MB/张、12 张/次，请求总量最多约 12MB（含 Base64）；支持 PNG、JPEG、GIF、WebP，校验文件头。文章和图片在同一 Git tree/commit 中发布。外链图片由原网址提供。
- 首先检查原文 blob SHA，再生成 tree 和 commit，最后以 `force: false` 更新分支。并发更改会拒绝提交，要求重新加载合并。不会自动覆盖其他设备的修改。
- 发布后查询与该 commit SHA 匹配的 `pages build and deployment`；等待过久或读取失败时给出明确状态和 Actions 入口，不将“提交成功”等同于“部署成功”。
- 网络在 GitHub 完成写入后断开时，结果可能未确认：先查看仓库及部署，再重试。新文章重试不会覆盖同名文章，旧文章重试会被 SHA 检查拦截。
- 删除要求确认对话框，删除原文需要匹配 SHA，并通过 Git 提交触发部署。删除可通过 Git 历史恢复。图片不会随文章自动清理，避免破坏其他文章引用。
- `/admin/` 独立布局且没有统计脚本，编辑与预览不计访客统计。原有文章统计脚本未修改。

## 备份、恢复与测试

修改前完整复制（排除 `.git`）保存在 `_backups/before-admin-*`。备份、旧本地发布器、服务端代码、测试与维护文档都排除在 Jekyll 构建中；备份和旧发布器也被 Git 忽略。旧发布器保留用于回溯，不再作为管理入口。

自动化测试：Node 18+ 环境可以运行：

```powershell
node --input-type=module -e "import('./_tests/admin.test.mjs').then(async m => console.log(await m.run()))"
node --test _tests/article-analytics.test.cjs
```

隔离本地浏览器验收服务器（不访问真实 GitHub、不会写入现有文章）：

```powershell
node --input-type=module -e "import('./_tests/preview-server.mjs').then(async m => { await m.start(process.cwd()); console.log('http://127.0.0.1:18764/test-login') })"
```

`/test-login` 是测试服务器专用的临时身份，生产 Worker 不包含这一路由。`/mobile` 是 390px 宽的预览容器，可核对窄屏；不能替代真机键盘、相册与触摸手势测试。

真实上线验收：新建一篇明确标记的测试文章，保存草稿并刷新，确认公开仓库没有变化；发布并观察 Actions 成功、公开页内容和图片；编辑并检查元数据；删除并确认公开页消失；退出后尝试直接请求写入应为 401。正式 API、图片和三轮 Pages 部署已验收，范围详见 `ADMIN-TEST-RESULTS.md`。

仅限站主主动执行的正式 API 验收工具：`node --use-env-proxy _tests/production-acceptance.mjs --live`。它要求已登录的 Cloudflare CLI（通过 `_admin-service/node_modules` 中锁定的 Wrangler），创建短期验收会话，真实发布独立测试文章和 PNG、编辑、检查部署、删除文章、核对所有既有文章 SHA 并撤销会话。默认不加 `--live` 会拒绝运行。此工具不代替正常 OAuth 登录和浏览器界面测试；文章删除后图片仍需按报告路径单独清理，避免误删共享图片。
