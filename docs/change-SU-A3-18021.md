# 改动文档：SU-A3 苏联军备 18021 敌后根据地（2026-12-25）

## 1. 玩家口径

`18021 敌后根据地`：计分阶段开始时：中国在`<中国>`之一征召1支陆军。

玩家确认：
1. 「中国在<中国>之一征召」= 玩家从 `<中国>` 三地中**任选一处**（`kind:'space'` 弹框自选）。
2. 触发时点 = **苏联自己的计分阶段开始时**（`ctx.nation==='苏联'`）。

## 2. 架构落点

`type='ARMAMENT'`，走 `rules.js` `RESPONSE_EFFECTS` + `RESPONSE_EFFECT_IMPL` 双表；
齐备后 `isCardImplemented` 为真，自动进苏联前奏牌堆。

## 3. 复用（禁止手写遍历）

| 能力 | 复用对象 |
|---|---|
| `<中国>` 地区泛称展开 | `space_ids_expand(['中国'])`（权威，同 `REGION_GROUPS['中国']` = 西部/东北/东部） |
| 执行主体中国征召 | `recruit_piece(game,'中国','army',sp)`（同 `18011 长征` actor 中国） |
| 候选模式 | 两段式 `kind:'space'`，不做合法性预筛，交 `recruit_piece` 报原因（同 `18421 增援太平洋诸岛` / `18316 英镑区` / `15448 泰国`） |

- `RESPONSE_EFFECTS['18021']`：`on:'scoring'`，filter `ctx.nation==='苏联' && side===ALLIES`。
- `RESPONSE_EFFECT_IMPL['18021']`：无 choice 返回 `<中国>` 三地候选；有 choice 校验在候选内后 `recruit_piece(game,'中国','army',sp)`。

## 4. 真实测试（`tools/_test_su_18021.js`，25 PASS / 0 FAIL）

真实 Episode 2 盘面：注册与进牌堆、filter 门禁（scoring/苏联/同盟）、无 choice 候选 = `space_ids_expand(['中国'])` 三地、
有 choice 时中国在所选三地各征召 1 支陆军（归属中国非苏联）、已占格不做预筛由 `recruit_piece` 如实报原因、非法 choice 拒绝。

## 5. 回归

- `node --check rules.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；SU-A1 46/0、SU-A2 39/0 无回归。
- `tools/_run_smoke_report.js`：115 脚本，唯一未登记失败 `_smoke_17535_delegate_return.js` 为已登记过期断言，**零新增失败**。
