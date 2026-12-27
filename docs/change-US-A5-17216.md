# 改动文档：US-A5 美国军备 17216 花园口决堤（2026-12-27）

## 1. 玩家口径

- `17216 花园口决堤`：敌方国家在<中国东部>建设或征召陆军后：消灭该陆军。

口径：
- 触发主体 = 美国（军备卡，位于桌面响应区）；时点 = 敌方国家在<中国东部>**建设或征召陆军**（`trigger.on:['build','recruit']`）。
- 消灭对象 = 本次触发产出的那一支陆军（`ctx.piece_id`），不选目标、不误杀同格已有其它敌军。
- 与 EVENT 卡 `16804 花园口决堤`（手牌 armed 机会卡，需损耗2张）相互独立：本卡走军备卡标准代价（发动弃 1 张手牌），不触发 `16804` 的 armed 逻辑。

## 2. 架构落点

| 文件 | 改动 |
|---|---|
| `rules.js` | `RESPONSE_EFFECTS['17216']`：`name:'花园口决堤'`、`actor:'美国'`、`trigger.on:['build','recruit']`；filter 要求 `side===ALLIES`、`ctx.type==='army'`、`ctx.space===space_id_of('中国东部')`、`faction_of_nation(ctx.nation) !== ALLIES`。 |
| `rules.js` | `RESPONSE_EFFECT_IMPL['17216']`：照 `18318 越南独立同盟会`，取 `ctx.piece_id`，校验在场后 `eliminate_piece(game,'美国',space_id_of('中国东部'),pid,{ type:'army' })`；缺/失效 `piece_id` 返回失败描述。 |
| `tools/_test_us_a5.js` | 新增 US-A5 编号测试（50 项）。 |

## 3. 复用点

- 触发/代价/消耗/入弃牌堆：既有 `RESPONSE_EFFECTS` + `RESPONSE_EFFECT_IMPL` 军备响应栈；`build_piece` / `recruit_piece` 派发 ctx 已带 `piece_id`。
- 消灭：`eliminate_piece` 原子 + `piece_candidate_label` 日志名，不手写遍历。
- 骨架参考：`18318`（英国军备，敌方在<东南亚>建设或征召时消灭该陆军）。

## 4. 真实测试

- `tools/_test_us_a5.js`（50 PASS / 0 FAIL）：注册与 Episode 2 入牌堆、双时点；filter 真值表（敌方日本/德国陆军在中国东部为真；同盟国中国、美国自身、海军/空军、其它地区、缺 space、轴心视角、缺 ctx 为假）；真实 `build_piece` 触发（日本在中国东北有补给陆军，使建设合法）→ 弹窗 → 缺 `drop` 被拒 → 带 `drop` 弃手牌 → 精确消灭本次建设的日本陆军，同格已有德国陆军不受影响；真实 `recruit_piece` 触发同理；放弃不消灭不消耗；同盟国中国建设/征召及日本在<中国东北>征召不触发；impl 缺 `piece_id`/已离场返回失败。

## 5. 回归

- `node --check rules.js` / `node --check play.js`：OK；`tools/check_reuse.js`：A/B/C 全清（新增 40 行）。
- 模块 `tools/_test_*.js` 全部通过（含 `_test_us_a5.js` 50/0、`_test_us_a4.js` 48/0、`_test_us_a3.js` 70/0、`_test_us_a2.js` 45/0、`_test_us_a1.js` 73/0）。
- `tools/test_basic_cards.js`：288/9（基线一致）；`tools/test_event_cards.js`：205/0；`tools/test_supply.js`：39/0。
- 未改客户端；按约定未重启游戏服务器。
