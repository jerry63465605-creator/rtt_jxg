# 改动文档：B79 卡佩里尼候选池排除自身（2026-12-19）

## 1. 玩家口径（原话）

> 卡佩里尼不应该能抽到卡佩里尼本身，若抽到重抽，若弃牌堆只有1卡佩里尼，则直接跳过意大利的重打。

## 2. 现状 / 根因

`17729 卡佩里尼`打出后进入意大利弃牌堆；`advance_italy_chain`（`rules.js:13268`）直接
`dis[Math.floor(Math.random()*dis.length)]` 从弃牌堆抽牌，未排除卡佩里尼本身。

- 若意大利抽到刚打出的 `17729#1`：2026-12-19 的"真实重打"会把它捡回手牌再次免费打出，形成自我循环；
- 原"弃牌堆为空"跳过分支只认 `dis.length`，因此弃牌堆里只有卡佩里尼时不会跳过。

## 3. 修法（表格）

| # | 位置 | 改法 | 为什么 |
|---|---|---|---|
| 1 | `rules.js` `advance_italy_chain` 抽牌处 | `const pool = dis.filter(x => String(inst_card_id(x)) !== '17729')`，池空走原 `empty` 跳过分支，`cid` 从 `pool` 抽 | 等价"抽到就重抽"但一次性排除、不死循环；用面 id 归一（`17729#1` 一并排除）；池空自然跳过该国 |

- 单一落点，服务端改动；客户端无需改（抽牌在服务端，`pickedCard` 照常下发）。
- 保密口径沿用原 `empty` 汇总文案"弃牌堆为空（跳过）"，不暴露"还有牌但被排除"。

## 4. 真实测试（`tools/_test_B79_italy_chain_skip_self.js`，13 项全过）

确定性构造（候选池只留一张牌，不 mock 随机数）：
1. 意大利弃牌堆 `[17729#1, 10200#1]` → 必抽 `10200#1`，不是卡佩里尼；
2. 继续处置到日本 `[17729#2, 10400#1]` → 必抽 `10400#1`，链正常归还意大利；
3. 各国弃牌堆都只有卡佩里尼 → 全跳过，delegate 清空、无 `italy_chain_armed` 重打痕迹。

## 5. 回归

- `node --check rules.js`、`tools/check_reuse.js`：OK。
- `tools/test_event_cards.js`：205 通过 / 0 失败。
- `tools/_smoke_delegate.js`：17729 段 7/7 PASS（17535/16703 段的 FAIL 为脚本读旧字段的预存问题，与本次无关）。
- `tools/_smoke_italy_event.js` 的 17729 段 FAIL 为脚本读旧字段 `g.italy_chain`（代码已无该字段）的预存问题，与本次无关。

## 6. 部署

改了 `rules.js`，已硬重启对局服务器并探活：`HTTP=200`，日志确认加载 `quartermaster-sub-wars`。
