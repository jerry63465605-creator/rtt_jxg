# 改动文档：SU-A7 苏联军备 18016 米格设计局（2026-12-25）

## 1. 玩家口径

`18016 米格设计局`：空军阶段开始时：部署或调度1支空军。发起1次夺取制空权。

玩家确认按 AI 倾向实现：
1. 「部署或调度1支空军」= 二选一，只做一次（同 15208/15408 deploy/move 分支）。
2. 两段**依次结算**：①部署/调度 → ②夺取制空权；某段无合法目标则跳过该段、仍执行另一段。
3. 夺取制空权复用 `air_seize_spaces` + `seize_air`（同 17815）。
4. 触发仅苏联空军阶段开始时派发，空军阶段无 armed 窗口，无需串行。

## 2. 架构落点

`type='ARMAMENT'`，走 `rules.js` `RESPONSE_EFFECTS` + `RESPONSE_EFFECT_IMPL` 双表；
齐备后 `isCardImplemented` 为真，自动进苏联前奏牌堆。

## 3. 复用与实现

| 能力 | 复用对象 |
|---|---|
| 新派发点 | `phase_airforce`（`rules.js`）仅 `nation==='苏联'` 时 `request_responses(game,'airforce',{nation},false)` |
| 触发 | `RESPONSE_EFFECTS['18016']`：`on:'airforce'`，filter `side===ALLIES && ctx.nation==='苏联'` 且（可部署/可调度/可夺制空权至少一真） |
| 可部署/可调度候选 | `_suAirDeployCands`（`can_deploy_air`）、`_suAirMoveCands`（`can_deploy_air` + 存在别处苏联空军） |
| 部署/调度落地 | `_suAirDeployOrMove`：deploy → `build_piece(game,'苏联','air',sp)`；move → 改 `location` + `offer_armed_effects('after_deploy_air',{...,piece_id})` + `refresh`（同 `run_sea_air_deploy` 调度分支，但不限海域） |
| 夺取制空权 | `air_seize_spaces(game,'苏联')` + `seize_air(...,{by:'card'})`（同 17815） |
| 多步 | `extra.step` 串联：`air_choice`（部署/调度二选一）/ `air_place`（选地区落地①）/ `seize`（选地区夺②），`extra.desc1` 透传①结果 |

> 修复点：`seizeCands` 必须在①部署/调度**之后**实时重算（`air_seize_spaces`）——①可能刚部署/调度出一支苏联空军才使②具备发起条件；初版在函数顶部预算导致②恒空，已改 `toSeize` 内重算。

## 4. 真实测试（`tools/_test_su_18016.js`，25 PASS / 0 FAIL）

真实 `rules.setup` + `rules.action` + `_internal`：注册与进牌堆、filter 门禁、`phase_airforce` 派发与军备代价、
完整两段（部署→夺取制空权：日本空军被移除、日志含①+②）、调度分支 + ②无目标跳过、非法 choice 拒绝。
（注：中立苏联只能攻击日本、不能攻击德国，故测试用日本空军验证 `seize_air`，符合 `neutral_attack_check` 口径。）

## 5. 回归

- `node --check rules.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；SU-A1 46/0、SU-A2 39/0、SU-A3 25/0、SU-A4 35/0、SU-A5 27/0、SU-A6 34/0 无回归。
- `tools/_run_smoke_report.js`：115 脚本，唯一未登记失败 `_smoke_17535_delegate_return.js` 为已登记过期断言，**零新增失败**。

> 至此苏联军备 10/10 全部实装（苏联 22/22 完成）。
