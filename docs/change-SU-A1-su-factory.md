# 改动文档：SU-A1 苏联工厂三连（2026-12-25）

## 1. 玩家口径

前奏卡牌分批实现，第一批 SU-A1：`18017 图拉兵工厂` / `18018 拖拉机厂` / `18019 乌拉尔工业区`，
卡面「出牌阶段开始时：在<莫斯科>/<乌克兰>/<西伯利亚>相邻地区建设1支陆军」。

## 2. 架构落点

三张均为 `type='ARMAMENT'` 军备卡，走 `rules.js` 的 `RESPONSE_EFFECTS`（触发配置）+
`RESPONSE_EFFECT_IMPL`（效果实现）双表。两者齐备后 `setup` 的 `isCardImplemented`
（`RESPONSE_EFFECTS[face] && RESPONSE_EFFECT_IMPL[face]`）为真，自动进苏联前奏牌堆，
无需改 `cards.js` / `prelude/state.js` / `play.js`。

## 3. 复用（禁止手写遍历）

| 能力 | 复用对象 |
|---|---|
| 时点 | `play_start`（`request_responses(game,'play_start',{nation})`，已存在） |
| 建设候选 | `build_candidate_spaces(game,'苏联','army',{near:base})` —— 阵营视角邻接（含海峡），与 `18312 Z舰队` 同口径；因 `opt.near` 含中心本格，显式排除 base |
| 建设执行 | `build_piece` + `_armamentBuilding` 自触发防护（照 `18313 光辉号航空母舰`） |

- 新增共用 helper `_suFactoryCands(game, anchorName)`（候选）与 `_suFactoryImpl(game, side, ctx, choice, anchorName, cardName)`（两段式 impl），
  仿 `_jpBaseImpl` 抽取，避免三份重复；三张仅换锚点地区名与卡名。
- `RESPONSE_EFFECTS` 三张 `on:'play_start'`，`filter` 校验 `side===ALLIES && ctx.nation==='苏联'` 且候选非空（免白问、白付弃牌代价）。

## 4. 真实测试（`tools/_test_su_factory_18017_18019.js`，46 PASS / 0 FAIL）

`rules.setup(20261127,'Episode 2',...)` + `opening_discard` 真实路径建盘，摆苏联补给后断言：
注册与进牌堆、filter 阵营/国家门禁、候选与 `build_candidate_spaces` 同源且排除本格、
有 choice 时 `build_piece` 真实落地 + `_armamentBuilding` 复位、日志含目标地区名、非法 choice 拒绝。

## 5. 回归

- `node --check rules.js`：OK；`tools/check_reuse.js`：A/B/C 全清（B/C 干净）。
- `tools/test_basic_cards.js`：288/9（基线一致）。
- `tools/_run_smoke_report.js`：115 脚本，唯一未登记失败 `_smoke_17535_delegate_return.js`
  为 `docs/change-17535-lend-lease-replay.md` 已登记的过期断言，**零新增失败**。
