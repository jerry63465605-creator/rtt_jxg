# 改动文档：SU-A4 苏联军备 18020 佐尔格特工（2026-12-25）

## 1. 玩家口径

`18020 佐尔格特工`：若苏联未对德国发起战斗，德国对苏联发起战斗后：在`<莫斯科>`或相邻地区征召1支陆军。

玩家确认：
1. 「若苏联未对德国发起战斗」→ **新增轻量标记**，参照 18407/18006 苏日/日苏条约的 `game.ongoing.soviet_japan_pact` 标记做法。
2. 「德国对苏联发起战斗」= `ctx.nation==='德国' && ctx.victimNation==='苏联'`。
3. 征召地区 = `<莫斯科>` 或相邻地区，玩家任选一处（`kind:'space'` 不做预筛）。

## 2. 架构落点

`type='ARMAMENT'`，走 `rules.js` `RESPONSE_EFFECTS` + `RESPONSE_EFFECT_IMPL` 双表；
齐备后 `isCardImplemented` 为真，自动进苏联前奏牌堆。

## 3. 复用与轻量标记

| 能力 | 复用对象 |
|---|---|
| 轻量标记 | `apply_ongoing_battle_effects`（`rules.js:21525`，battle 时点 5 个派发出口的唯一汇聚点、`!pre`、前奏守卫之前）新增 ③ 段：苏联攻德（`ctx.nation==='苏联' && ctx.victimNation==='德国'`）置 `game.ongoing.su_attacked_germany = true`（一次性永久，仿 ② 的 `pact.broken`） |
| 征召地区 | `[莫斯科].concat(neighbors_of(game, 莫斯科, faction_of_nation('苏联')))`（阵营视角邻接，含海峡）= 莫斯科/罗斯/中亚/西伯利亚/乌克兰 |
| 征召执行 | `recruit_piece(game,'苏联','army',sp)`，两段式 `kind:'space'` 不做预筛（同 18421/18316/15448） |

- `RESPONSE_EFFECTS['18020']`：`on:'battle'`，filter `side===ALLIES && ctx.nation==='德国' && ctx.victimNation==='苏联' && !(g.ongoing && g.ongoing.su_attacked_germany)`。
- **顺手修 ② 段 guard**：原 `if (!pacts || !ctx || !ctx.victimNation) return` 从整个函数早退，会跳过新增的 ③ 段；改为 `if (pacts && ctx && ctx.victimNation) { ... }` 包裹 ② 循环，② 语义不变、③ 得以执行（测试 1b 专验 ② 苏日条约回归）。

## 4. 真实测试（`tools/_test_su_18020.js`，35 PASS / 0 FAIL）

真实 Episode 2 盘面，经 `request_responses` 真实入口驱动：注册与进牌堆、③ 标记（德国攻苏不置位 / 苏联攻德置位）、
② 苏日中立条约 guard 包裹回归、filter 门禁（阵营/国家/受击方/空打/已置位）、无 choice 候选为莫斯科及相邻五地、
有 choice 在五地各征召 1 支苏联陆军、非法 choice 拒绝。

## 5. 回归

- `node --check rules.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；SU-A1 46/0、SU-A2 39/0、SU-A3 25/0 无回归。
- `tools/_run_smoke_report.js`：115 脚本，唯一未登记失败 `_smoke_17535_delegate_return.js` 为已登记过期断言，**零新增失败**。
