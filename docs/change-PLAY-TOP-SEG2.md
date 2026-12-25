# 改动文档：search_deck 扩展 `cards` 白名单 + `to:'top'`（2026-12-26）

## 1. 背景与玩家口径

为 IT-P8 `11309 西班牙政变`（「检视前奏牌堆，选择并打出其中的[空军军团]11304 或 [西班牙志愿军]11307」）铺路。

核查发现 `searchPick` 的 `to:'play'` 分支（`engine.js:1789-1826`）写死 `hasSeg2: false`、只结算 seg1（2026-11-28「苏日条约卡死」防卡死/防循环修复）。而 `11307` 有 seg2（`when not_played 苏联18008 → 苏联损耗3张`），若走 `to:'play'` 会漏掉该惩罚段。

**玩家裁定**：现有 5 处 `to:'play'` 只 seg1 无问题、不动它；11309 改走「检索目标卡置顶 + 免费打出牌堆顶」，复用 `play_prelude_top → nestPlayTop`（`hasSeg2: !!def.seg2`，完整结算两段）。

### 现有 5 处 `to:'play'`（均为代打，零改动）

| 发起卡 | 目标卡 | `fromNation` vs 行动国 |
|---|---|---|
| `18407` seg2 | `18006` 苏日中立条约 | 苏联 ≠ 日本 |
| `18006` seg2 | `18407` 日苏中立条约 | 日本 ≠ 苏联 |
| `18008` seg1 | `11307` 西班牙志愿军 | 意大利 ≠ 苏联 |
| `11307` seg1 | `18008` 西班牙志愿军 | 苏联 ≠ 意大利 |
| `11304` seg1 | `14906` 秃鹰军团（无 seg2） | 德国 ≠ 意大利 |

### 德/日现有无「检索自己前奏牌堆并完整打牌」的卡

`14903`（德）检索自己前奏牌堆但为[军备卡] `to:'table_response'` 暗置不结算；`14907`（德）/`18412`（日）检索正式牌堆前10张；`14900`/`14906`/`18300`/`18306` 用 `play_prelude_top`/`play_prelude_hand` 完整结算两段但不检索候选。故需新增两项 `search_deck` 能力。

## 2. 架构落点（`prelude/engine.js`，两处增量扩展，与现有 `card`/`to` 完全兼容）

1. `search_deck` op 候选过滤（约 `:1052, :1063`）：新增 `cards` 白名单数组
   ```js
   const wantCards = eff.cards ? eff.cards.map(String) : (eff.card ? [String(eff.card)] : null)
   ...
   if (wantCards && wantCards.indexOf(face) < 0) return false
   ```
   `toZh` 日志补 `to === 'top' ? '置顶'`。
2. `searchPick` 的 `toMode` 分支新增 `to:'top'`：把选中牌 `deck.unshift(String(id))` 放回 `P.decks[deckNation]` 顶（上方 `deck.splice(i,1)` 已移除该牌），供紧随的 `play_prelude_top` 打出。
3. `play_prelude_top` 新增 `cards` 白名单过滤（与 `type` 并存、与 `search_deck` 的 `cards` 同构）：顶面 id 不在白名单即「跳过」，不掘牌堆；避免 11309 牌堆无目标卡时误打无关顶牌（用户裁定选 1 补修）。

复用链路：`searchPick` 选完牌 `P.pending=null; drainEffects` 继续跑同段剩余 effect → `play_prelude_top` → `nestPlayTop`（`hasSeg2: !!def.seg2`）完整结算两段并记 `P.played[nation]`。

## 3. 真实测试（`tools/_test_play_top_seg2.js`，17 PASS / 0 FAIL）

测试进程内临时往 `EFFECTS` 注入 `__test_top`（不改产品 `cards.js`）：`seg1: [search_deck deck:'prelude' cards:['11304','11307'] to:'top', play_prelude_top cards:['11304','11307']]`。
断言：候选仅 11304/11307（`cards` 白名单）、日志「置顶」、选 11307 停在 `seg1_done` 且经 `end_seg1`→choice 结算 seg2（苏联再损耗3张）、选 11304 单段直接 settled、牌堆无目标卡跳过不报错且不误打无关顶牌 15200。

## 4. 回归

- `node --check prelude/engine.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）。
- 既有 `_test_18008_11307.js`、`_test_it_11304.js`、`_test_it_11306.js`、`_test_it_11305.js` 不退化。
- 改 `prelude/engine.js` 后重启服务器探活 HTTP=200。
