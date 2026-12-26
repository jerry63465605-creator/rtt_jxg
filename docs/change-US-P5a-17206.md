# 改动文档：US-P5a 美国前奏 17206 炉边谈话（2026-12-27）

## 1. 玩家口径与定位

`17206 炉边谈话`：`打出1张[大萧条]。获得1分。[弃置1张手牌] 检视前奏牌堆，选择并打出1张[大萧条]。`

大萧条前奏子体系**底座批**。已定口径：`[大萧条]` 是独立新载体/标签，类似 ECON 卡的 `[轰炸行动]`（`rules.js:2010` 的 `tag` 字段），**不复用**正式局 `17555 大萧条的余波`。本批引入标签载体与识别方式，供 US-P5b `17204` / US-P5c `17205` / US-P5d `17207` 复用。带 `[持续][大萧条]` 的三张卡为 `17204/17205/17207`，`17206` 本身不带该标签。

## 2. 排查与问题清单

1. **标签维度缺口**：`prelude/engine.js` 的 `play_prelude_hand` / `search_deck` / `play_prelude_top` 只支持 `type` / `cards` 白名单，无「按标签选牌」能力；无唯一标签成员真相源。
2. **【引擎通用缺陷】`payCards` 二次挂起丢后续效果**：`payCards`（`engine.js:2479`）原用局部 `restEffects` + for 循环执行，遇到再次挂起（如 17206 seg2 的 `search_deck`）直接 `return`，未把余下效果写回 `P.resolving.restEffects`，导致 `searchPick` 恢复后 `drainEffects` 队列为空、`play_prelude_top` 永不执行。
   - 全库扫描：按「硬代价 `discard_hand`/`discard_prelude` 触发 `payCards` + 同段挂起点后还有效果」筛选，仅 `17206 seg2` 命中。既有同构卡 `11309 西班牙政变`、`14906 秃鹰军团` 第一段用的是**软代价 `tension+1`**（不触发 `payCards`），走 `runSegment` → `frame.restEffects` + `drainEffects` 安全路径，故从未暴露此缺陷。属首次暴露，非既有卡回归。

## 3. 架构落点

| 文件 | 改动 |
|---|---|
| `prelude/cards.js` | 新增 `TAGS = { '大萧条': ['17204','17205','17207'] }`（声明式标签成员表，独立于 `EFFECTS`，因三张卡 DSL 在 US-P5b/c/d 才补）；新增 `17206`：seg1 `score n:1` + `play_prelude_hand tag:'大萧条' n:1`；seg2 `discard_hand n:1` + `search_deck deck:'prelude' tag:'大萧条' to:'top'` + `play_prelude_top tag:'大萧条'`（照抄 `11309` 骨架，两处 op 都带 tag 守卫防误打顶牌）；导出 `{ EFFECTS, TAGS }` |
| `prelude/index.js` | 透出 `TAGS` |
| `rules.js` | prelude deps 注入 `tags: prelude.TAGS`（`:40018` 附近） |
| `prelude/engine.js` | 新增 `isCardTagged(cardId, tag, deps)`（按面 id 匹配 `deps.tags[tag]`）；`play_prelude_hand` / `search_deck` / `play_prelude_top` 各加 `eff.tag` 分支；`payCards` 改为 `P.resolving.restEffects = (pd.restEffects||[]).slice()` + `drainEffects`（对齐 `runSegment`），先清 `P.pending` 再执行效果 |

语义核对：`打出1张[大萧条]`（未指明来源）= 前奏手牌；`[弃置1张手牌]`（未写「前奏」）= 正式手牌硬代价，遵循 `prelude/cards.js:14-15` 命名口径；`检视前奏牌堆` = `deck:'prelude'`。不新增动作/挂起类型/白名单，客户端按 `candidates` 面 id 渲名，无需改 `play.js`/`view.js`。US-P5b/c/d 的组合弃牌代价届时复用 `deps.tags['大萧条']` 扩展 `costDiscardPool`（本批不做）。

## 4. 真实测试（`tools/_test_us_17206.js`，32 PASS / 0 FAIL）

真实 Episode 2 盘面 + `rules.action` 路径：TAGS 载体与 DSL 结构、进牌堆；seg1 得分 + 只从 `[大萧条]` 选出 17205 打出（排除非标签 15200）；多张 `[大萧条]` 时 `nested_play` 候选只含标签牌；seg2 弃正式手牌 → `search_deck` 候选只含 `[大萧条]` → `to:'top'` + `play_prelude_top` 打出；正式手牌不足 yes 置灰不白付；牌堆无 `[大萧条]` 时 tag 守卫拦下真实顶牌不误打。日志三层断言。

## 5. 回归

- `node --check rules.js` / `prelude/engine.js` / `prelude/cards.js` / `prelude/index.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；25 个 `tools/_test_*.js` 编号测试全部 0 FAIL。
- 改 `rules.js` 后需按 `rtt-server-ops` 重启服务器探活 HTTP=200。
