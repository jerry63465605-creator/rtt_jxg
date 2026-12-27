# 前奏 seg2 发动询问显示第二段效果（2026-12-27）

## 1. 玩家口径

- 所有带 `seg2` 的前奏牌，在 `endSeg1` 后弹出“是否执行第二段？”时，除卡名外还要显示第二段效果（含代价/阻断/效果）。
- 不改变额外行动阶段的现有结算顺序（`18301` 嵌套触发现状保留）。

## 2. 文案来源

- 以 `cards.js` 的卡面原文 `CARD_BY_ID[id].text` 作为唯一文案来源。
- `prelude/view.js` 新增 `seg2TextOf(cardId)`：
  - 多数卡按第一个「。」后的文本作为第二段（保留第二段多句内容，如 `18404`）。
  - 7 张第一段多句/无句号分隔/带条件前缀的卡显式覆盖：
    - `11306` `[除非美国弃置1张手牌] 获得3分。`
    - `11307` `[若之前或此次未打出] 苏联损耗3张前奏牌。`
    - `17201` `[除非任一敌方国家弃置1张手牌] 美国结束中立。`
    - `17206` `[弃置1张手牌] 检视前奏牌堆，选择并打出1张[大萧条]。`
    - `18008` `[若之前或此次未打出] 意大利损耗3张前奏牌。`
    - `18011` `[弃置1张手牌] <中国西部>成为对中国的补给点。`
    - `18406` `[否则弃置1张手牌] 增加1支陆军后备。`
- 全量 44 张 seg2 卡均验证文本非空且能在卡面原文中找到。

## 3. 改动文件

| 文件 | 改动 |
|---|---|
| `prelude/view.js` | 新增/导出 `seg2TextOf(cardId)` 与 7 张覆盖表；`pending.kind==='choice'` 且 `pd.seg2Ask` 时下发 `seg2Ask:true` 与 `seg2Text`（普通 choice 不附带 `seg2Text`）。 |
| `play.js` | `update_prelude_choice_box` 对 `pd.seg2Ask` 显示标题“是否执行第二段 · 《卡名》”与正文“第二段效果：...”，保留原按钮与提交参数；普通 choice 不变。 |
| `play.html` | 资源版本串统一 `20261225a → 20261227a`（7 处），避免浏览器缓存旧 `play.js`。 |
| `tools/_test_prelude_seg2_text.js` | 新增测试 26 项。 |
| `docs/change-prelude-seg2-text.md` | 本改动文档。 |

## 4. 测试与回归

- `tools/_test_prelude_seg2_text.js` **26 PASS / 0 FAIL**：
  - 44 张 seg2 卡 `seg2TextOf` 均非空且匹配卡面原文；
  - `18301`/`18306`/`18404` 与 7 张覆盖卡精确文本；
  - 真实 `18301` `endSeg1` 后 `view.prelude.pending` 含 `seg2Ask`、`seg2Text` 且选项/白名单不变；
  - 普通 choice（`18403`）不含 `seg2Ask`/`seg2Text`；
  - `play.js`/`play.html` 静态守卫。
- 模块 `tools/_test_*.js` 全部 36 个脚本通过（含新增 26/0）。
- 前奏相关根目录测试：`_test_uk_18301.js` 18/0、`_test_uk_b1.js` 16/0、`_test_prelude_step3.js` 16/0、`_test_step5.js` 15/0、`_test_14900_seg2.js` 13/0、`_test_4c_choice.js` 12/0、`_test_4c_server.js` 17/0、`_test_resolving_sync.js` 6/0。
- 主回归：`test_basic_cards.js` 288/9（既有基线）、`test_event_cards.js` 205/0、`test_supply.js` 39/0。
- `node --check rules.js` / `prelude/view.js` / `play.js` 通过；`check_reuse.js` 无问题。
- 未改动 `rules.js` 结算逻辑、未改动额外行动阶段行为。
