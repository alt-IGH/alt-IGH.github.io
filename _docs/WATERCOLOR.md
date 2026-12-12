# 水彩花园

桌面版右下角的红蘑菇可开启水彩花园。再次点击或按 Esc 收起面板，右上角电源按钮退出模式。选好植物后点击空白处种植，可连续种多株。选择「预览生长」后可拖动滑块，也可以点「播放」，用约 12 秒看完整个生长过程。播放和暂停都不会改变花园中的真实时间。

图鉴分为两页，第一页有 16 种花草与藤蔓，第二页有 12 种蕨藓与菌类。旧花园里的编号、位置、时间、随机种子和设置保持不变。首次使用默认选中雏菊。

随机种植时先按权重抽取类别，再在类别内等概率选择。预览与种植使用同一套权重，每次独立抽取。

| 类别 | 概率 | 植物 |
| --- | --- | --- |
| 花卉 | 40% | 雏菊、勿忘我、铃兰、三色堇、虞美人、蒲公英、矢车菊、牵牛花 |
| 野草 | 25% | 狗尾草、蒲苇、野麦草、细叶草、三叶草 |
| 其他绿植 | 15% | 紫叶酢浆草、常春藤、铁线蕨、羽叶蕨、葫芦藓 |
| 菌类 | 20% | 原有的 10 种菌类 |

## 数据和绘制

- `assets/js/effects.js` 在桌面端按需加载模式，延续 `journal-fibers` 中的粒子偏好。墨迹数据与水彩数据互相独立。
- `assets/js/watercolor-state.js` 定义物种、时间和存储格式。数据写入当前浏览器、当前来源的 `journal-watercolor-v1`。本地预览和正式站点的存储相互独立。
- 周期从首次开启或手动重置时算起。经过多轮后，保留当前轮已经过的时间。关闭模式和标签页不会暂停生长。进入新周期会清除上一轮的全部植物。浏览器不允许存储时，使用当前页面的内存。
- `assets/js/watercolor.js` 按实际时间计算单株进度。缓存每株的透明画布，根据生长时长划分 1200 个绘制间隔。页面隐藏后释放画布，恢复时按种植时间重绘。
- `assets/js/watercolor-art.js` 以各株种子确定姿态和细纹。生长过程中分别计算主轴、菌盖、叶片、侧枝和花序的变化。各部位的裁切路径使用原图坐标，WebP 文件为 314 × 314，原图各列起点为 0、314、628、942，行起点为 0、314、628、932。
- `assets/js/watercolor-meadow.js` 计算花草的分枝、叶序、花苞和草穗。新图集每列起点为 0、360、720、1080，行起点为 0、351、710。每株的生长曲线在所选时长内变化，达到 100% 的时间保持一致。
- `assets/js/watercolor-breeze.js` 缓存成熟植株的前后枝叶，按根部位置和植株种子计算摆动。藤本的叶片跟随主茎摆动。系统开启减少动态效果时，成熟植株保持静止。
- `_tests/watercolor-browser.mjs` 通过 Playwright 在本地预览上模拟时间，覆盖刷新、关页重开、跨周期、清空确认等交互。测试使用独立的浏览器上下文。

## 插画生成记录

使用内置 image_gen，开启透明背景。两张透明图集共拆分为 28 个 WebP 文件，保存在 `assets/watercolor/`。

### 第一批 16 种

```text
Use case: scientific-educational. Create one exquisite TRANSPARENT BACKGROUND sprite atlas for a botanical journal. Square image, EXACTLY FOUR equal columns by FOUR equal rows. 16 individual natural history watercolor miniatures. Each isolated specimen centered in its OWN equal square cell, same visual height, occupies 80% of cell, all bases aligned to their row. Leave clear transparent gutters between ALL items. No borders, no labels or letters, no numbers. Meticulous realistic field-guide painting with luminous natural colors, fine wet pigment granulation, thin dry-brush striations, broken white highlights, translucent washes, rich shadow detail. Side view rooted at a tiny irregular tuft of olive moss with a few grass blades and flecks of soil. No shadows or ground outside tuft. Compact upright silhouette, no sticker outline.
Top row left to right: (1) one vermilion fly agaric with irregular white flecks beautiful dome and ivory skirted stipe, (2) trio apricot orange small bell cap mushrooms on long curving delicate stalks, (3) single fat porcini cep with dark chestnut bun and bulbous creamy stalk, (4) two golden chanterelle mushrooms, wavy funnel rims and fluted folds.
Second row: (1) elegant tall black morel honeycombed ochre pits on ivory stem, (2) purple amethyst deceiver mushrooms with violet gills in a pair, (3) one shaggy white inkcap with peeling scales black ink dripping at fringe, (4) cluster of thin long stalked translucent sage green pleated parasol mushrooms.
Third row: (1) flame coral mushroom with many antler branches in salmon pink, (2) brown log stub with layered fan-shaped blue and rust striped turkey tail bracket fungi, (3) wild red poppy in bloom with a nodding bud and feathery green leaves (4) dainty sky blue forget-me-not wildflowers on leafy upright stems.
Bottom row: (1) white daisy wildflowers with sunny yellow centers, delicate green foliage (2) arching green fern with several finely divided fronds and curled fiddlehead (3) green three leaf clover plant several distinct shamrock leaves and pink clover blossom (4) lush cushion of vivid green moss with tall delicate red thread stalks tipped by golden spore capsules.
Each cell must be fully separate. No text or graphic marks anywhere. Richly detailed hand-painted watercolor, no cartoon simplification.
```

### 第二批 12 种花草与观赏植物

```text
Use case: scientific-educational. One transparent watercolor botanical atlas for a nature journal, landscape aspect 4:3. Exactly FOUR equal columns by THREE equal rows, twelve whole plants, one plant per square cell, centered, equal height. Keep a completely empty gutter between each specimen, with 10% margin all sides WITHIN each cell. No borders or graphic marks. Full-length, upright side views rooted on a very small narrow tuft of moss and flecks of earth. No ground outside the tuft. Fine realistic naturalist watercolor illustration, vivid translucent wet pigment washes with organic granulating texture, crisp fine dry-brush edges, soft warm light, delicately painted botanical details, true-to-life silhouettes. Isolated on transparent alpha, no stickers, absolutely no lettering.
Row ONE, left to right:
1) Lily of the valley, one elegantly arching stem of nodding small white bells over two large pointed green leaves.
2) Purple and yellow garden pansy, one large velvety face flower and one smaller, with dark violet markings, scalloped leaves.
3) Dandelion with one golden yellow full bloom and one separate spherical delicate white seed puff on a second stem, serrated basal leaves.
4) Blue cornflower, vivid cobalt fringed ragged star-shaped flower on a slender stem, with a bud and grey-green fine leaves.
Row TWO left to right, four distinct shapes of grasses:
1) Green foxtail grass with three curved dense fuzzy yellow-green cylindrical seed heads.
2) Pampas grass with two tall lovely feathery rose champagne plumes above a fountain of green blades.
3) Wild wheat grass, three golden green wheat ears with long awns and thin bent leaves.
4) A soft low tuft of fountainlike arching very fine blue-green grass blades with delicate airy branching seed sprays.
Row THREE left to right:
1) Purple oxalis triangularis, dark plum triangular butterfly leaves each comprising three triangular leaflets and small pink flowers.
2) Heavenly blue morning glory, one large sky blue funnel flower with a white throat, one smaller flower and heart shaped green leaves along a curling stem, no supporting pole.
3) Trailing green ivy climbing upward in an S shape with distinctive pointed lobed leaves and curly tendrils, no flowers.
4) Small maidenhair fern, elegant delicate black arching stems bearing fan-shaped lime green leaflets.
Keep all twelve as separate isolated paintings. No text, no extra plants, no cast shadows.
```
