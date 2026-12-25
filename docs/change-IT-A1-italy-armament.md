# 改动文档：IT-A1 意大利军备 11311/11313/11314/11317（2026-12-26）

## 1. 玩家口径

四张意大利军备卡（`type='ARMAMENT'`，`on:'scoring'` 计分阶段开始时，固定单地区、无 choice）：

| 卡 | 卡面 | 地区（id/地形） | 动作 |
|---|---|---|---|
| `11311 维托里奥·维内托` | 计分阶段开始时：在`<地中海>`建设1支海军 | 46 / sea | `build_piece(…,'navy',46)` + `_armamentBuilding` |
| `11313 第四海岸` | 计分阶段开始时：在`<非洲北部>`征召1支陆军 | 15 / land | `recruit_piece(…,'army',15)` |
| `11314 黑衫军` | 计分阶段开始时：在`<意大利>`建设1支陆军 | 13 / land,home_base | `build_piece(…,'army',13)` + `_armamentBuilding` |
| `11317 皇家殖民地部队` | 计分阶段开始时：在`<非洲东部>`建设1支陆军 | 32 / land | `build_piece(…,'army',32)` + `_armamentBuilding` |

用户确认两条口径：① `filter` 按 `can_build_at`/`can_recruit_at` 预检（地区不可建就不触发，避免白付军备卡弃牌代价）；② build 型用 `game._armamentBuilding` try/finally 防 `build` 自触发无限递归，征召型不需要。

## 2. 架构落点（`rules.js`）

- `RESPONSE_EFFECTS` 各 1 条：`actor:'意大利'`，`trigger:{on:'scoring', filter:(g,ctx,side)=> side===AXIS && ctx && ctx.nation==='意大利' && <can_build_at/can_recruit_at 预检>}`。照抄 `14917 斯洛伐克军事化`（scoring）与 `18421 增援太平洋诸岛`（预检）。
- `RESPONSE_EFFECT_IMPL` 各 1 条，共用 `_itFixedUnitImpl(game, spaceName, type, op, cardName)`：build 型 `try/finally` 包裹 `_armamentBuilding`（照抄 `18414 赤城号`），recruit 型直接 `recruit_piece`，返回 `{ok, desc}`。
- 双表齐备后 `isCardImplemented` 为真，四张自动进意大利前奏牌堆，无需手改牌堆列表。

## 3. 复用（禁止手写遍历）

| 能力 | 复用对象 |
|---|---|
| 建设/征召合法性 | `can_build_at` / `can_recruit_at`（`rules.js:10188` / `:10657`） |
| 建设/征召执行 | `build_piece` / `recruit_piece` |
| 自触发防护 | `game._armamentBuilding` try/finally（同 `18414`/`14921`） |
| 国企/阵营 | `data.id_of`、`faction_of_nation('意大利')==='axis'` |

## 4. 真实测试（`tools/_test_it_11311_11313_11314_11317.js`，47 PASS / 0 FAIL）

真实 Episode 2 盘面 + `_internal` 原子：注册双表与自动进牌堆、filter 门禁（scoring/意大利/axis/无 ctx/预检不通过不触发）、四张 impl 实际建成/征召正确兵种、11314 清空大本营后切换可建、11317 摆补给环境后切换可建、build 型 `_armamentBuilding` 复位。

## 5. 回归

- `node --check rules.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）。
- 改 `rules.js` 后重启服务器探活 HTTP=200。
