# 改动文档：B76 直接消灭带机苏军时 17811 设计局开窗（2026-12-17）

## 1. 玩家口径（原话与更正）

- 原第 7 条「自我移除部队上的飞机，应可选撤相邻／无法撤相邻则自杀」——**描述有误**。
- 更正：飞机**不能撤离**；真正要查的是「德国用『乌克兰消灭』类卡直接消灭带飞机的苏联陆军时，苏联设计局有没有挂起和时点，归还后德国国家技能是否正常继续发动」。

## 2. 现状 / 探针证据（含代码行）

只读探针（`tools/_probe_b7_*`，结案后已删除）经真实引擎 `I.eliminate_piece` / `play_card 15232 + event_step_next` 实测：

```
eliminate 返回 = { ok:true, removed:'su_army', killed_airs:['su_air'] }
消灭后 乌克兰 陆军=[] 空军=[]
armed_offers=[]        ← 17811 设计局完全收不到窗口
response_queue=0
日志：连带消灭同地区 1 支同国空军
对照（给德国手里放状态卡）：★卡结算后 national_skill_offer={trigger:'star_resolved',nation:'德国'} 正常弹出
```

| # | 根因 | 证据 |
|---|---|---|
| ① | `eliminate_piece`（rules.js:11125）对连带空军只 `delete game.location[air]`，不走 B10/B58 已在战斗掉机路径建立的 `remove_air_with_piece_removed` 三路派发 | 修复前 `armed_offers=[]`、无任何 `piece_removed` 派发 |
| ② | 其 `piece_removed` 派发的 ctx 用 victim 陆军（`piece_type='army'`），17811 的 `ready` 要求 `piece_type==='air'`（rules.js:14993） | 即便派发也不匹配 17811 的 `ready` |

根因一句话：B10/B58 只覆盖了战斗 `do_battle` / `seize_air` 掉机路径，**漏了 `eliminate_piece` 的连带空军**。

让权链只读实证（模拟修复，两顺序均安全）：
- 先设计局(苏联/Allies)后国家技能(德国/Axis)：设计局开窗 `active=Allies`，国家技能开窗 `active=Axis`（栈 armed→national_skill），苏联 skip 后 `active` 保持 Axis、德国技能窗口仍在且可 `use_national_skill`。
- 反序：本国回合开的国家技能本就不压栈；设计局归还后 `active` 回 Axis、德国技能窗口仍可发动。

## 3. 修法（表格：位置 / 改法 / 为什么）

| 位置 | 改法 | 为什么 |
|---|---|---|
| `rules.js:11125` `eliminate_piece` 的 `for (const air of killedAirs)` | `{ delete; note_removed }` → `remove_air_with_piece_removed(game, air, space, nation)` | 该函数（24399）已含 `delete + note_removed + refresh + 三路派发`（request_responses / offer_armed_effects / arm_status_instant），一次调用完成移除并开窗，不重复计数；与战斗掉机路径对齐 |

- **唯一代码改动**，一处 8 行（含注释）。不新增动作、不动白名单、不改客户端。
- 时点按卡面「苏空军被移除**后**」= 消灭后开窗补机：陆军已死、新机只补位，**不做**战斗代受专属的「消灭前保护陆军」。
- 「飞机不能撤离」当前已成立（连带空军直接 delete，无撤离选项），无需改撤离行为。

## 4. 真实测试矩阵（`tools/_real_test_B76_elim_air_bureau.js`，19 项全过）

| 段 | 内容 | 结果 |
|---|---|---|
| A | 直接消灭带机苏军 → ★★17811 开窗（修复前 armed=[]）、when/nation 正确、德国★卡国家技能同窗 | ✓ |
| B | skip 设计局 → ★★active 归还 Axis、德国国家技能窗口仍在且可发动 | ✓ |
| C | use 设计局原地补机 → ★★新机出现、窗口关闭、德国技能续发 | ✓ |
| D | 边界：苏联无 17811 → 不开窗、德国技能照常、陆军+空军都被消灭 | ✓ |
| E | 静态守卫：改动点确为 remove_air_with_piece_removed；17811 仍 watch:true | ✓ |

## 5. 回归清单

| 测试 | 结果 |
|---|---|
| `_real_test_B76_elim_air_bureau.js` | 19/19 ALL PASS |
| `_real_test_b10_design_bureau.js` | 21/21 ALL PASS |
| `_real_test_17811_bureau_guard.js` | 21/21 ALL PASS |
| `test_basic_cards.js` | 288 通过 / 9 失败（基线一致） |
| `test_supply.js` | 39/0 |
| `test_event_cards.js` | 190/11（11 项为预存失败，临时回退旧写法逐字相同，已确认与本改动无关） |
| 全量冒烟 `_run_smoke_report.js` | 114 脚本、未登记失败：无、✅ 全绿 |
| `node --check rules.js` | OK |
| `tools/check_reuse.js` | OK（无绕过原子 / 重复原子） |

- 预存失败说明：`_real_test_air_piece_removed_dispatch.js` F 段「seize_air 走统一助手」断言写 `enemies[0]`，源码（25655）实际为 `targetAir`（2026-11-06 已改、断言未同步），与 B76 无关，不在本条范围修改。

## 6. 边界（何时仍会卡 / 何时不生效）

- 设计局只在**苏联手牌里有 17811** 时开窗；苏联无该卡 → 不开窗，德国技能照常（D 段覆盖）。
- 开窗在**消灭之后**（卡面时点），新补的空军不能再保护已被消灭的陆军；补机位置受 `su_air_deploy_spaces` 候选限制，无候选时 17811 的 `run` 返回 skip 并说明原因。
- 让权/归还为既有成熟机制（`sync_armed_handoff` / `sync_national_skill_handoff` / `rectify_active`），本条只复用，未改让权代码。
