# 改动文档：SU-A2 苏联坦克/纵深双生（2026-12-25）

## 1. 玩家口径

第二批 SU-A2：`18013 T-34坦克` / `18014 大纵深作战`。

| id | 卡面 |
|---|---|
| 18013 | 发起陆战后，移除1支苏联陆军：在战斗地区建设1支苏联陆军。 |
| 18014 | 苏联陆军被攻击移除后，移除1支苏联陆军：在战斗地区建设1支苏联陆军。 |

玩家确认口径：
1. 「移除1支苏联陆军」= 玩家任选全图一支苏联陆军（`kind:'piece'` 弹框）；无候选则跳过移除、仍尝试建设。
2. `18013`「发起陆战后」= 苏联自己发起陆战（`ctx.nation==='苏联'`）；`18014`「被攻击移除」= 战斗移除（`reason==='piece_removed'`）。

## 2. 架构落点

两张均 `type='ARMAMENT'`，走 `rules.js` 的 `RESPONSE_EFFECTS` + `RESPONSE_EFFECT_IMPL` 双表；
两者齐备后 `isCardImplemented` 为真，自动进苏联前奏牌堆。

## 3. 复用（禁止手写遍历）

| 能力 | 复用对象 |
|---|---|
| 移除苏联陆军 | `remove_piece(game,'苏联',choice,{no_responses:true})`（同 14913 继续战争，避免移除再派发 `piece_removed` 链） |
| 候选 | `pick_unit_candidates(game,{nation:'苏联',types:['army']})` |
| 战斗地区建设 | `build_piece(game,'苏联','army',Number(ctx.space))` + `_armamentBuilding`（同 14921 装甲掷弹兵，try/finally 复位） |
| 战斗移除白名单 | `ctx.reason==='piece_removed'`（同 17730 神射手，排除 supply/eliminate/econ） |

- 新增共用两段式 impl `_suArmyTradeImpl(game, side, ctx, choice, cardName)`，两张仅换触发配置与卡名。
- `18013`：`on:'battle'`，filter `!g._armamentBattling && ctx.nation==='苏联' && ctx.kind==='land' && side===ALLIES`。
- `18014`：`on:'piece_removed'`，filter `ctx.reason==='piece_removed' && ctx.piece_nation==='苏联' && ctx.piece_type==='army' && side===ALLIES`。

## 4. 真实测试（`tools/_test_su_t34_deep_18013_18014.js`，39 PASS / 0 FAIL）

真实 Episode 2 盘面：注册与进牌堆、两 filter 门禁（时点/国家/兵种/reason/阵营/`_armamentBattling`）、
无 choice 返回 `kind:'piece'` 候选、有 choice 时 `remove_piece`+`build_piece` 真实落地与 `_armamentBuilding` 复位、
非法 choice / 无效战斗地区拒绝、无苏联陆军时跳过移除仍在大本营建设。

## 5. 回归

- `node --check rules.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；SU-A1 测试 46/0 无回归。
- `tools/_run_smoke_report.js`：115 脚本，唯一未登记失败 `_smoke_17535_delegate_return.js` 为已登记过期断言，**零新增失败**。
