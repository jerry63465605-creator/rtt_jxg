# 改动文档：US-A3 美国军备 17214 生产令（2026-12-27）

## 1. 玩家口径

- `17214 生产令`：摸牌阶段开始时：增加1支空军后备。部署1支空军。

已确认口径：
1. 「增加1支空军后备」= 美国空军上限永久 +1（3 → 4），照既有陆军后备 `add_army_bonus` 范式，美国封顶 +1。
2. 「部署1支空军」= 玩家从 `can_deploy_air` 合法地区中选 1 处部署美国空军；无可部署地区时仍结算后备 +1 并跳过部署。
3. 时点严格为摸牌阶段开始时：军备代价「弃1张手牌」发生在补牌到 7 张之前。

## 2. 架构落点

| 文件 | 改动 |
|---|---|
| `rules.js` | 新增空军后备基础设施：`AIR_BONUS_MAX = { '美国': 1 }`、`add_air_bonus`、`air_bonus_of`（`game.air_bonus[国]`）；`unit_cap_ok` 在 `type==='air'` 时叠加 `air_bonus_of`；`view.reserve_info` 的 `cap` 同步叠加空军后备；`_internal` 导出 `add_air_bonus` / `air_bonus_of`。 |
| `rules.js` | 新增通用候选原子 `air_deploy_candidates(game, nation)`（遍历 `data.spaces` + `can_deploy_air`），18016 的 `_suAirDeployCands` 改为委托它，17214 复用同一口径。 |
| `rules.js` | `phase_draw` 入口新增摸牌阶段开始时派发：`request_responses(game, 'draw', { nation }, false)`；若压入响应帧，记 `game.pending_draw_start = nation` 并暂不补牌。 |
| `rules.js` | `response_reconcile_active` 清空分支后新增续跑：当 `pending_draw_start` 存在且无活动帧/派生队列/延期帧/挂起或进行中战斗时，清标记并以 `{ __afterDrawStart: true }` 重入 `phase_draw` 完成补牌（及既有英国抽牌技能、`draw_phase_end` armed 窗口）。 |
| `rules.js` | `RESPONSE_EFFECTS['17214']`：`actor:'美国'`、`name:'生产令'`、`trigger.on:'draw'`，filter 限 `side===ALLIES && ctx.nation==='美国'`，且「空军后备未封顶 或 存在可部署空军的地区」。 |
| `rules.js` | `RESPONSE_EFFECT_IMPL['17214']`：首次调用 `add_air_bonus(game,'美国')` 并计算候选；无候选返回 `{ok:true}` 跳过部署；有候选返回 `{pending:true, kind:'space', candidates, extra:{step:'deploy', desc1}}` 等玩家选地区；续打帧（`extra.step==='deploy'`）仅执行部署、不重复加后备，校验候选后 `build_piece(game,'美国','air',sp)`。 |

## 3. 复用点

- 响应/军备框架：`RESPONSE_EFFECTS` + `RESPONSE_EFFECT_IMPL` 既有挂起与续打机制（`trigger_response` 收代价、`resolve_response_choice` 选地区），客户端零改动。
- 空军合法性与部署：`can_deploy_air`（`air_host_check` + `unit_slot_free`）候选 + `build_piece` 执行（内含 `after_deploy_air` armed 派发），不手写合法性遍历。
- 后备上限：照抄 `add_army_bonus` / `army_bonus_of` 范式；`view.reserve_info` 既有字段结构不变。

## 4. 真实测试

- `tools/_test_us_a3.js`（70 PASS / 0 FAIL）：注册与 Episode 2 入牌堆；空军后备上限 3→4（`unit_cap_ok` 拒绝第 5 支、`reserve_info` cap/remaining=4）；filter 真值表（美国/他国/轴心/缺 ctx/缺 nation/封顶无候选/封顶有候选）；真实进入美国摸牌阶段（`next_phase` 从弃牌阶段进入）→ 窗口先于补牌、`trigger_response` 缺 `drop` 被拒、带 `drop` 弃手牌并加后备→ 返回选地区框（候选含<美国><东太平洋>）→ 非法地区被拒不重复加后备且保持挂起 → 合法选择部署空军 → 延后补牌到 7 张 → 卡进弃牌堆、日志、窗口关闭；放弃不消耗且正常补牌；无可部署地区仍加后备并跳过部署；后备封顶且无候选不弹窗直接补牌。

## 5. 回归

- `node --check rules.js` / `node --check play.js`：OK；`tools/check_reuse.js`：A/B/C 全清（新增 125 行）。
- 模块 `tools/_test_*.js` 全部通过（含 `_test_us_a3.js` 70/0、`_test_us_a2.js` 45/0、`_test_us_a1.js` 73/0、`_test_su_18016.js` 通过）。
- `tools/test_basic_cards.js`：288/9（基线一致）；`tools/test_event_cards.js`：205/0；`tools/test_supply.js`：39/0。
- 未改客户端；按约定未重启游戏服务器。
