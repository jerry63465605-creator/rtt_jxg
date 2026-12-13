---
enabled: true
alwaysApply: true
priority: high
---

# Skill 路由表 · RTT（quartermaster-sub-wars）

**用法**：接到任务 → 在下表找症状/任务 → 用 `use_skill` **加载对应 skill 再动手**。
一条任务可命中多行（例：改卡效果 = ①②）；表里没有的，才去 `available_skills` 里搜。

## A. RTT（`quartermaster-sub-wars`）— 卡牌/规则

| 症状 / 任务 | 加载 |
|---|---|
| 写/改**任何**卡效果、战斗、目标、状态、触发器、结算 | `rtt-atomic-operations` + `rtt-event-card-framework` |
| 判断一张卡属于 事件/增强/状态/响应/经济战/前奏、该用哪套字段 | `rtt-event-card-framework` |
| 涉及**实例 id（`15430#1`）vs 面 id（`15430`）**的匹配/过滤/候选/日志 | `rtt-card-id-face` |
| 「这个效果有没有人写过？照抄哪张？」 | `rtt-effect-recipes` |
| 卡面写「本回合 / 整轮 / 本次战斗」、修饰符有效期 | `rtt-turn-system` |
| 「弃牌 vs 损耗」、选 N 张手牌的弹框 | `rtt-discard` |
| 「点了没反应 / 高亮但无效 / 客户端与服务端判定不一致」 | `rtt-client-server-contract` + `rtt-pending` |
| 挂起、让权、出牌配额、窗口凭空消失/跨 action 丢状态 | `rtt-pending`（+ 其 `references/*`） |
| 让**另一个国家**执行建设/征召/出牌/弃牌/结算 | `rtt-handoff-authority` |
| 响应栈（`request_responses`、trigger/pass/resolve、deferred 帧） | `rtt-response-stack` |
| 委托翻转（钢铁条约/铁卫团/卡佩里尼/租借法案） | `rtt-delegate-flip` |
| 国家技能（★卡结算后触发、代价/授权/额外打出） | `rtt-national-skill-framework` |
| 「这张是不是★卡」 | `rtt-starred-card-authority` |
| 新国家技能/新阶段钩子/怀疑国家名·阶段名·卡 id·地区名被硬编码 | `rtt-avoid-hardcode` |
| 地区**泛称**（`<中国>`/`<蒙古>`/`<太平洋>`）聚合与客户端传参 | `rtt-places-and-params` |
| 修 bug 的标准流程（探针→方案→最小改动→编号测试→回归→文档→单条提交） | `rtt-fix-workflow` |
| 复现某张卡/某次交互的 bug（顺序依赖、挂起被顶掉） | `rtt-card-bug-repro` |
| 用真实盘面/真实 action 做端到端测试与残留检查 | `rtt-realboard-test` |
| 起/重启服务器、端口、探活、卡牌预览 | `rtt-server-ops` |
| 出包/上线（普通版 vs full、版本串、排除清单） | `rtt-release-packaging` |
| 要把结论沉淀成文档/skill，或判断某知识该落 docs 还是 skill | `rtt-docs-to-skill` + **规则 `skill-governance`** |

## C. 三条硬约束（RTT 相关节选）

3. **同一任务可能要多份**（如「改一张响应卡」= `rtt-atomic-operations` + `rtt-event-card-framework` + `rtt-card-id-face` + `rtt-turn-system`），不要只加载一份就开工。
