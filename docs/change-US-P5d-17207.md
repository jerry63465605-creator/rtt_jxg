# 改动文档：US-P5d 美国前奏 17207 民间资源保护（2026-12-27）

## 1. 玩家口径

`17207 民间资源保护`：`[持续][大萧条]检视前奏牌堆，选择并打出1张[军备卡]。[军备卡][资源再分配]时，可弃置[大萧条]和手牌共2张：额外找出1张[战略卡]。`

- `[战略卡]` = 基本卡（BASIC），与 `rules.js:14994`（16701 同款裁定）一致。
- 触发：**仅美国执行资源再分配时**；「额外找出1张基本卡」**随正常资源再分配一并找**（并入同一次 `resource_swap`，不另弹 offer 框、不额外占资源再分配次数）。

## 2. 架构落点

| 文件 | 改动 |
|---|---|
| `prelude/cards.js` | 新增 `17207`：`persistent:true`，seg1 `search_deck deck:'prelude', n:1, type:'ARMAMENT', to:'table_response'`（照抄 `14903` seg1）。无 seg2。 |
| `rules.js` | `STATUS_EFFECTS['17207']` 显示条目（`from_prelude:true`）。 |
| `rules.js` | 扩展 `resource_swap`（`:26892`）：arg 增可选 `extra_drop:[2张]`、`extra_take:<牌堆基本卡id>`，仅当 `nation==='美国' && table_has(game,'美国',17207)` 且提供二者时生效；候选复用 `depression_discard_pool`（桌面 `[大萧条]` 卡 ∪ 美国正式手牌），need=2；校验全部前置（数量/去重/不与正常代价重叠/额外 take 为 BASIC 且与正常 take 不同）；执行额外弃牌（桌面走 `discard_table_card`、手牌走 `discard_card`）+ 额外从牌堆移出入手，与正常换取共用一次 `shuffle_deck`；日志保密（只写「额外找出 1 张基本卡」，不写卡名）。 |
| `rules.js` | view 增 `rs_extra_depression`（仅美国阵营+资源阶段+桌面有 17207+本回合未用过+候选池≥2+牌堆 BASIC≥2）与 `rs_depression_table_cands`（桌面 `[大萧条]` 卡 faces）。不改 `DEPRESSION_FOLLOW` 与 `action_depression_play`。 |
| `play.html` | `resource_modal` 增默认隐藏的 `#res_extra_wrap`（勾选 + 额外找基本卡网格 + 额外弃 2 张网格）。 |
| `play.js` | `start_resource_swap` / `toggle_resource_extra`（新增）/ `update_resource_box` / `submit_resource_swap` 支持 `view.rs_extra_depression`，收集 `extra_drop`/`extra_take`，与正常 `drop`/`take` 互斥去重，提交附 `extra_drop`/`extra_take`。 |

## 3. 附带引擎修复（17207 实装暴露）

`prelude/engine.js:afterSegmentEffects`（`:2210`）开头加 `if (frame.stage === 'settled') return game`：
- 根因：17206 seg2 检索置顶后嵌套打出 17207，17207 seg1 `search_deck deck:'prelude' type:'ARMAMENT'` 无候选直接跳过、同步完成，`finishResolve` 已把父帧置 `settled`；随后 `searchPick` 仍无条件调 `afterSegmentEffects`，对 `settled` 帧落到 `markSeg1Done` 把 stage 改回 `seg1_done` → 白名单给 `prelude_end_seg1` 而非 `prelude_advance_phase` = 卡死。
- 经用户确认修复；对既有卡零影响（此前无卡在 `settled` 帧上再进本函数）。

## 4. 真实测试

- `tools/_test_us_17207.js`（31 PASS / 0 FAIL）：结构/TAGS/显示条目；前奏 seg1 检视前奏牌堆选 ARMAMENT(17211) 暗置响应区 + persistent；正式局美国资源再分配正常弃3换1 + 额外弃2（桌面17207+手牌）+ 额外找1基本卡（共得2张、次数只记1、日志保密）；仅正常换取不受影响；各类非法参数（不足/重叠/take 相同/缺参）被拒且正常换取不执行；桌面无 17207 / 牌堆 BASIC<2 / 非美国不开启。
- `tools/_test_us_17206.js`（32 PASS / 0 FAIL）：引擎修复后嵌套打出 17207 可正常推进，无回归。

## 5. 回归

- `node --check rules.js / play.js / prelude/cards.js / prelude/engine.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；全部 28 个 `tools/_test_*.js` 编号测试通过。
- 改 `rules.js` 后需按 `rtt-server-ops` 重启服务器探活 HTTP=200（需用户授权）。
