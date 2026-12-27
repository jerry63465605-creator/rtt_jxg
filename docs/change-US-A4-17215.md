# 改动文档：US-A4 美国军备 17215 国民革命军（2026-12-27）

## 1. 玩家口径

- `17215 国民革命军`：计分阶段开始时：中国发起1次陆战。

执行方为**中国**（不是美国），触发主体为美国（美国计分阶段开始时），由玩家从合法陆战目标中选择 1 处，以中国补给中的相邻陆/海军发起陆战。

## 2. 架构落点

| 文件 | 改动 |
|---|---|
| `rules.js` | `RESPONSE_EFFECTS['17215']`：`name:'国民革命军'`、`actor:'美国'`、`trigger.on:'scoring'`；filter 要求 `side===ALLIES && ctx.nation==='美国'`，并以 `step_space_candidates(g,'中国',{op:'battle',kind:'land'},{})` 预检有合法目标（无目标不弹窗，避免白付代价）。 |
| `rules.js` | `RESPONSE_EFFECT_IMPL['17215']`：照 `14922 古德里安` 骨架，候选同一原子 `step_space_candidates(...,'中国',{op:'battle',kind:'land'},...)`；无 choice 时返回 `{pending:true, kind:'space', candidates, prompt}`；有 choice 时校验并取 `battle_initiators(game,'中国',sp)[0]` 作为发起单位，调用 `do_battle(game,'中国',sp,null,'land',{from})`。 |
| `tools/_test_us_a4.js` | 新增 US-A4 编号测试（48 项）。 |
| `tools/_test_us_17202_17203.js` | 顺带修复种子脆弱断言：新增 ARMAMENT 改变前奏牌堆洗牌结果后，原「17203 自动进美国前奏牌堆」只看 `fresh()` 之后的牌堆+手牌会误报；改为以初始 `rules.setup` 的牌堆+手牌并集判定（同 US-A1 对 `_test_us_17208_17210.js` 的修复口径），修复后 17 PASS / 0 FAIL。 |

## 3. 复用点

- 军备触发/代价/挂起/选地区/消耗/入弃牌堆：复用既有 `RESPONSE_EFFECTS` + `RESPONSE_EFFECT_IMPL` 响应栈，客户端零改动。
- 候选与合法性：`step_space_candidates` 的 battle 分支（含「目标不为己方占据」「需相邻补给中本国陆/海军」判定）；发起单位取 `battle_initiators`；执行走 `do_battle`。
- 骨架参考：`14922 古德里安`（计分阶段开始时发起 1 次陆战，玩家选地区）。

## 4. 真实测试

- `tools/_test_us_a4.js`（48 PASS / 0 FAIL）：注册与 Episode 2 入牌堆；候选与 filter 真值表（美国/他国/轴心/缺 ctx/缺 nation/中国无部队/目标为己方占格被排除）；真实美国计分阶段触发 → 缺 `drop` 被拒 → 带 `drop` 弃手牌 → 返回 `kind:'space'` 候选（不含己方占格）→ 非法地区被拒且保持挂起、不扣牌不消耗 → 合法选择后中国在<中国西部>发起陆战并移除该格日本陆军、中国发起单位仍在<中国东部>、日志记录、卡进美国弃牌堆、窗口关闭；放弃不消耗不发起陆战；无合法目标预检不弹窗且不扣手牌；impl 无目标/非法地区返回失败。

## 5. 回归

- `node --check rules.js` / `node --check play.js`：OK；`tools/check_reuse.js`：A/B/C 全清（新增 43 行）。
- 模块 `tools/_test_*.js` 全部通过（含 `_test_us_a4.js` 48/0、`_test_us_a3.js` 70/0、`_test_us_a2.js` 45/0、`_test_us_a1.js` 73/0、`_test_us_17202_17203.js` 17/0）。
- `tools/test_basic_cards.js`：288/9（基线一致）；`tools/test_event_cards.js`：205/0；`tools/test_supply.js`：39/0。
- 未改客户端；按约定未重启游戏服务器。
