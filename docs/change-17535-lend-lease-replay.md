# 改动文档：17535 租借法案改「真实重打」范式（2026-12-19）

> 范围：`rules.js`（服务端）+ `play.js`（客户端）。相关卡：17535《租借法案》（美国 EVENT·★）。
> 目标：委托苏/英打 1 张手牌时**响应牌也能打出**，并消除按卡型重放 `play_card` 的维护债务。
> 范式来源：17729《卡佩里尼》真实重打（2026-12-19 `d0897b4`）/ 17528《广阔的资源》。

## 一、接线点索引（文件:符号）

| 位置 | 符号 | 作用 |
|---|---|---|
| rules.js ~L7752 | `resolve_us_lend_lease_play` | 从"按卡型重放结算"改为**接手动作**：校验手牌 → grant 免费额外打出 → 记 awaitingPlay + 接手信号 |
| rules.js ~L7801 | `lend_lease_can_finish` | 已结算判据改 `(awaitingPlay.played)||dg.played` |
| rules.js ~L33778 | `play_card` extra_play 钩子 | 加 `source==='lend_lease'` → 置 `awaitingPlay.played` + 清信号 |
| rules.js ~L30449 | view `us_lend_lease` | 同步 `llSettled`；下发 `lend_lease_armed`（按阵营可见） |
| rules.js ~L33001 | `build_actions` single 分支 | 接手态追加 `acts.play_card = 1` |
| play.js ~L2523 | `update_lend_lease_armed` | 新增：新 token → 置 `lend_lease_armed_active` → `on_click_hand_card` 真实出牌 |
| play.js ~L2625 | `update_us_lend_lease` | 接手态把 `lend_lease_active` 置 null |
| play.js ~L2707 | modal 点牌循环 | 统一发接手动作，不再按卡型分流 |
| play.js ~L4205 / ~L7087 / ~L7098 | single 拦截 / submit_basic_card / lend_play_action | 接手态放行 single 拦截、短路到原生 `play_card` |

## 二、改动详解

### 服务端
1. **`resolve_us_lend_lease_play`（接手动作）**：从 ~250 行的五分支重放整体替换为 ~35 行。牌本就在被委托国手牌里（与卡佩里尼从弃牌堆抽不同），**不回手**。授予 `grant_extra_play(game, nat, 'lend_lease', '租借法案', {phase, filter:'card', cards:[card]})`，只放行这一张实例；记 `dg.awaitingPlay={nation,card,played:false}` 与 `game.lend_lease_armed={card,token}`。重复接手（`awaitingPlay && !played`）被拒，防重复授予。
2. **响应牌为何能打出**：`check_phase_for_card` 在 EFFECT 分支后有 `extra_play_allows` 放行块，对 RESPONSE 卡只要持有 `filter:'card'` 的额外打出权就返回 `{ok:true, extra:true}`，不走"响应牌不能主动打"的限制。真实 `play_card` 对 RESPONSE 走引擎原生 `facedown_response`（手牌 → `table_responses` 暗置，卡名对对手保密）。**不套用** `ITALY_CHAIN_PLAYABLE` 三型白名单——租借卡面是"任意 1 张手牌"。
3. **收尾**：`play_card` 消耗 extra_play 时按 `source==='lend_lease'` 置 `awaitingPlay.played=true` 并清接手信号。`lend_lease_can_finish` 与 view 均以 `(awaitingPlay.played)||dg.played` 判"已结算"。`finish_us_lend_lease`（摸 1 张 + `finish_delegate` 归还 + `after_card_resolved` 触发美国★技能）**未改**。
4. **白名单**：`build_actions` 的 single 分支在接手态（`extra_play.source==='lend_lease'` 且未 played）追加 `acts.play_card=1`，否则被委托国发不出真实出牌。

### 客户端（三个 single 特有障碍，卡佩里尼 order 模式没有）
- **障碍 1 · 手牌拦截**：`on_click_hand_card` 开头对 `view.delegate.mode==='single'` 整段禁点手牌。接手态必须放行，否则 `on_click_hand_card` 到不了真实 `play_card`。→ 加 `&& !lend_lease_armed_active` 例外。
- **障碍 2 · 双路由**：`lend_play_action`/`submit_basic_card` 在 `lend_lease_active` 非空时把出牌改回 `resolve_us_lend_lease_play`（接手动作）→ 会递归且牌永远打不出。→ 接手态短路到原生 `play_card`。
- **障碍 3 · modal**：`step:'play'` 的全屏 modal 手牌网格。点牌统一收起 modal 并发接手动作；选目标/暗置/时点交给真实出牌流程。`lend_lease_active` 在接手态置 null 驱动路由短路。

用单一全局标志 `lend_lease_armed_active` 统一表达"接手态"：`update_lend_lease_armed` 收到新 token 时置 true 并触发真实出牌，信号消失（牌已结算）时复位。

## 三、验证

- `tools/_real_test_17535_replay_response.js` **35/35**：
  - 响应牌接手 → 暗置进 `table_responses` → 离手 → extra 消耗 → played 闸门 → view done → 结束委托归还 + 摸 1 张；
  - 状态卡走的真实重打不回归；
  - 负例：未接手无专属 extra/信号/awaitingPlay、重复接手不换 token；
  - 续修 D1–D12：接手态不再下发 `resolve_us_lend_lease_play`、仍放行 `play_card`；重复接手不换 token/目标；已结算态下发 `finish_lend_lease` 且重复接手不产生第二次 `extra_play`；仍能正常归还摸牌。
- `tools/_dom_test_17535_armed_modal.js` **8/8**（jsdom）：接手态 `#lend_lease_modal` 保持 `hide`、`.modal-box` 清空、无原手牌卡片、不派发 `resolve_us_lend_lease_play`；结算后“结束委托”按钮与 `pass-through` 仍正常。
- 回归：`test_event_cards` 205/0、`test_basic_cards` 288/9（基线）、`check_reuse` OK、`node --check` rules.js/play.js OK。全量冒烟仍只有 `_smoke_17535_delegate_return.js` 1 条已登记的过期断言，零新增失败。
- 部署：改 `rules.js` → 硬重启 8091 + 探活 `HTTP=200`。

## 四、已知非回归项

- `_smoke_delegate.js` 的 17535/16703 段预存失败：`setup(20260922)` 盘面美国桌面有 17555《大萧条的余波》，打出事件/状态卡前须先弃 1 张，脚本未处理导致 17535 没真正打出（mode undefined）；16703 段与本次无关同样失败；卡佩里尼 17729 段通过。本次用 `setup(20261219)` 的专门测试覆盖，不修改该共享脚本。
- `_dom_test_B77_italy_chain_armed.js` 依赖 game 17 特定存档（含 `armed_offers` 中 G7e 鱼雷/波尔多潜艇基地 + 17535 委托）。本轮为复现“结束委托”按钮点击，已把 game 17 推进到委托归还后的美国回合，该存档前提不再存在，测试因此失败；与本次代码改动无关，快照复核亦无等同局面。

## 五、后续修改指引

- 若要把卡佩里尼也扩到响应牌：本卡是"任意手牌"故无白名单；卡佩里尼卡面限定三型，`ITALY_CHAIN_PLAYABLE` 需另按卡面裁定，勿直接照搬。
- 接手态标志 `lend_lease_armed_active` 是客户端内存态（非落盘）；刷新后靠 view 重新下发的 token 重建，属可接受行为（牌确在手牌里）。
- 状态：首次真实重打已提交；本次续修（防重复弹窗/二次授权）见第六节。

## 六、续修：接手态 modal 重弹与重复授权（2026-12-19）

玩家在 game 17 自测发现：选牌 modal 在接手后反复出现，日志连刷 6 条“这张牌已在真实出牌流程中，请先完成打出”。

| 位置 | 改法 | 为什么 |
|---|---|---|
| `play.js:2651` | `step==='play'` 且 `dg.lend_lease_armed` 存在时隐藏并清空 modal，直接 return | 接手后真实出牌由 `update_lend_lease_armed()` 自动接手；modal 重弹会让玩家再次点牌、重复发接手动作 |
| `rules.js:7774` | `if (dg.awaitingPlay)` 一律拒绝，不再只拒 `!played` | 旧守卫在牌打出后放行，重复点击会二次授予 `extra_play` |
| `rules.js:33029` | `resolve_us_lend_lease_play` 仅在 `!dg.awaitingPlay` 时在册；`play_card` 仍在接手未结算时放行 | 白名单同源收口；stale click 发不出选牌动作，但真实出牌不会被拦 |

`finish_us_lend_lease` / `lend_lease_can_finish` / `set_delegate` 原语均未改。
