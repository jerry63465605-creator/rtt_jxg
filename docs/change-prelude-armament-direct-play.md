# 前奏军备卡直接打出丢失修复

## 症状/口径

Episode 2 前奏期玩家从手牌或牌堆顶直接点击打出军备卡（`type: ARMAMENT`，如 `14924 曼施坦因`、`14921 装甲掷弹兵`、`18317 哈肯贝格堡`）后，正式游戏「桌面响应卡」/ `game.table_responses` 中看不到这些牌。按既有口径，军备卡打出应**暗置到响应区**，正式局才能触发。

## 根因（存档证据）

- 只有卡牌效果路径（`nestPlayCard` / `nestPlayTop`）调用 `isPlaceOnPlayCard` → `placeArmament`，写入 `game.table_responses` 与 `P.placed`。
- 玩家直接点击的主路径 `playHand` / `playTop` 缺少该分支：把牌移出手牌/牌堆后直接压进 `P.discard`、`P.played`，再走 `resolveCard`（军备卡无可结算段，仅记「效果未实装」）；`endPrelude` 清空前奏牌堆后这些牌消失。
- 对局 `6886`：直接打出并丢失 14 张 ARMAMENT；快照 8 中 `14924` 在 `P.discard["德国"]`/`P.played["德国"]`，`table_responses` 为空；最终 `table_responses` 仅剩 3 张经卡牌效果放置的牌。
- 对局 `16`：直接打出并丢失 5 张 ARMAMENT（`18317`、`14918`、`18311`、`11317`、`14922`）。
- `rules.view` / 响应栏渲染本身正常：己方卡面可见，对方按设计仅下发牌背。

## 修法

文件：`server-official/public/quartermaster-sub-wars/prelude/engine.js`

- `playHand`：移出手牌后先判 `isPlaceOnPlayCard(id, deps)`；命中则 `stats.played += 1`、`play_done[n] = true`、`placeArmament(game, n, id, deps, '')`，随后 `finishActionPhase`；不再进弃牌堆/`P.played`，不再 `resolveCard`。
- `playTop`：同样在 `deck.shift()` 后判 `isPlaceOnPlayCard`；命中传 `'前奏牌堆顶的'`，其余同 `playHand`。
- 复用 `isPlaceOnPlayCard` / `placeArmament` / `finishActionPhase`；未改客户端与存档结构。

## 测试与回归

- 新增 `server-official/public/quartermaster-sub-wars/tools/_test_prelude_armament_direct_play.js`：**28 PASS / 0 FAIL**（手牌/牌堆顶直接打出军备卡入响应区、`P.placed` 记账、不写弃牌/played、`view` 可见；紧张度 10 结束前奏后 `table_responses` 保留；非军备卡 `18301` 手牌/牌堆顶原路径不回归）。
- 语法：`node --check` 通过（`rules.js` / `prelude/engine.js` / `play.js`）。
- 复用检查：`node tools/check_reuse.js` 无问题。
- 回归：模块全部 `tools/_test_*.js` 通过；`test_basic_cards` 288 通过 / 9 失败（既有基线）；`test_event_cards` 205/0；`test_supply` 39/0。

## 边界

- 仅修复修复后的新对局；旧测试局里已经丢掉的牌不会自动找回（测试阶段不做旧存档迁移）。
- 仅服务端改动，无需 bump `play.html` 版本串；手动复测需重启服务器并新开 Episode 2 对局。
