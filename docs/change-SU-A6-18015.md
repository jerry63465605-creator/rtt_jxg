# 改动文档：SU-A6 苏联军备 18015 反间谍总局（2026-12-25）

## 1. 玩家口径

`18015 反间谍总局`：任一国家的回合开始时：选择1张德国或意大利[军备卡]或[响应卡]，将其暗牌弃置。

玩家确认：
1. 为节约，触发时点收缩为**苏联和日本回合开始时**（`nation_turn_start`）。
2. 目标放宽为**任意敌方（轴心）暗置卡**：`RESPONSE` + `ARMAMENT` 都可选。
3. **隐藏**：苏联不是卡主人，候选只给 `{id}` 画卡背、公开日志「内容不明」（同 17530 代号Magic 保密口径）。
4. **严格串行**：永远让非本国（跨阵营）响应窗口先执行完，再开本回合国 armed 窗口（例：日本回合先问苏联军备，再问 armed） —— 两窗口零共存，不抢让权。

## 2. 架构落点

`type='ARMAMENT'`，走 `rules.js` `RESPONSE_EFFECTS` + `RESPONSE_EFFECT_IMPL` 双表；
齐备后 `isCardImplemented` 为真，自动进苏联前奏牌堆。

## 3. 复用与实现

| 能力 | 复用对象 |
|---|---|
| 候选 | `_suFacedownCands(game)`：`game.table_responses` 中 `owner_side===AXIS` 且 `type∈{RESPONSE,ARMAMENT}` 的实例 id |
| 触发 | `RESPONSE_EFFECTS['18015']`：`on:'nation_turn_start'`，filter `side===ALLIES && ctx.nation∈{'苏联','日本'}` 且候选非空 |
| 效果 | `RESPONSE_EFFECT_IMPL['18015']` 两段式：无 choice → `{pending:true, kind:'card', face_down:true, candidates:[{id}]}`；有 choice → 从 `table_responses` 移除并进对应国弃牌堆，`desc:'【反间谍总局】暗牌弃置了 1 张敌方暗置卡（内容不明）'` |
| 保密下发 | `trigger_response` pending 分支透传 `f.face_down = !!r.face_down`；`view.response_choice` 对 `pc.face_down` 只下发 `{id}` + `face_down:true`（无 name/img/text） |
| 客户端 | `play.js:update_response_choice_box` 的 `kind:'card'` 分支：`rc.face_down` 时用 `build_response_card_elt(null,false,{nation})` 画卡背（同 script_modal 的 `!st.face_up`），点卡背发 `resolve_response_choice`；资源版本串 `20261220a → 20261225a` |

### 严格串行（不抢让权，核心）

不采用「白名单共存」，改用**延迟开 armed 窗口**：
1. `phase_resource`（`rules.js`）对 苏联/日本：先 `request_responses(game,'nation_turn_start',{nation})`；若压入响应帧则记 `game._deferred_nation_turn_armed = nation`、**暂不** `offer_armed_effects`；否则立即开 armed。德国/英国维持原 armed 派发。进 `phase_resource` 开头清该标记防跨回合残留。
2. `response_reconcile_active` 空栈分支（`!top && !q.length`）：在 `reconcile_handoff('response')` + `promote_deferred_response` 之后，若 `_deferred_nation_turn_armed` 置位，清标记并 `offer_armed_effects(game,'nation_turn_start',{nation})`。
3. 效果：响应栈清空后 armed 才开，两窗口零共存；`trigger_response`/`pass_response`/`resolve_response_choice` 三条结算路径均经 `response_reconcile_active`，答完即自动开 armed。

> 现状说明：`15411 夜间运输` 已于 2026-11-29 改为 `play_start` 手动打出、不再是 `nation_turn_start` armed 窗口；当前唯一 `nation_turn_start` armed 卡是 `17805 红色管弦乐队`（苏联 `watch:true`，德国桌面有 STATUS 卡才开窗）。串行机制对 17805 同样生效，测试用 17805 验证。

## 4. 真实测试（`tools/_test_su_18015.js`，34 PASS / 0 FAIL）

真实 `rules.setup` + `rules.action`：注册与进牌堆、filter 门禁、候选仅轴心 RESPONSE+ARMAMENT 且 `face_down` 候选只 `{id}`、`view.response_choice` 保密、真实响应栈 `trigger_response`（带 `drop` 付军备代价）→ `resolve_response_choice` 暗牌弃置进对应国弃牌堆且公开日志「内容不明」不泄露卡名、pass 归还操作权、非法 choice / 无候选不压帧、**严格串行**（`phase_resource` 压帧后 armed 未开、pass 后才补开 17805 且 handoff 归还基准 Axis）。

## 5. 回归

- `node --check rules.js` / `play.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；SU-A1 46/0、SU-A2 39/0、SU-A3 25/0、SU-A4 35/0、SU-A5 27/0 无回归。
- `tools/_run_smoke_report.js`：115 脚本，唯一未登记失败 `_smoke_17535_delegate_return.js` 为已登记过期断言，**零新增失败**。
