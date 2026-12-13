---
enabled: true
alwaysApply: true
priority: high
---

# RTT 卡牌系统代码复用强制规则（始终生效）

适用范围：所有涉及 RTT 模块 `quartermaster-sub-wars`
（`server-official/public/quartermaster-sub-wars/`）的卡牌、效果、战斗、目标选择、
状态、触发器、结算、公共游戏系统任务。

> 本规则是对 memory 59129438「三条铁律」的 **IDE 强制层**。Skill 是按需加载、可能不触发，
> 而本规则 `alwaysApply`，每一次相关任务都会被强制套用。
>
> （服务器启动/重启/端口/探活 → 见 skill `rtt-server-ops`，本规则不再重复。）

## 强制开发流程（不可跳过检索直接实现）

动手改 / 增代码前必须按序执行：

1. 加载 skill `rtt-atomic-operations`（原子清单权威）、`rtt-event-card-framework`（事件/增强卡范式）与 `rtt-card-id-face`（实例 id `card_id` / 面 id `card_face` 区分——凡涉及卡牌按身份匹配/过滤/比较的代码必读，防止误用 `card_id` 当 `card_face` 导致的静默卡死 bug）。
2. 用代码搜索（`search_content` / `lsp`）定位候选原子函数**定义、调用方、相关测试、相似卡实现**。
3. 对每个候选判断优先级：
   1. 直接调用现有公共原子；
   2. 组合多个现成原子；
   3. 在不破坏旧行为前提下扩展现有原子（加参数 / 加分支）；
   4. 仅当现有实现确实无法合理满足需求时，才新增原子。
4. 明确复用方案后再动手。若改动会**推翻 / 纠正之前判断**（如卡片类型归类、与用户给的 CSV / 指令不一致），
   必须**先给计划、说明依据、等用户确认**再执行（memory 25723603）。
5. 改完跑 `node tools/check_reuse.js` + 相关冒烟测试 + `node --check rules.js` / `node --check play.js`。

## 铁律（来自 memory 59129438，违反即事故）

1. **复用优先，禁止自己造轮子**：涉及 `get_connections` / `compute_supply` / `pieces_on` / 补给 / 计分 / 损耗，
   一律调用已有原子，**禁止手写遍历 / 重写循环**。
2. **连通性改动只走 `get_connections` 这唯一枢纽**，禁止直接读 `data.spaces[x].connections` 那 27 处原始引用。
3. **优先照抄已有同类卡实现**，而非从零设计（典型可复用范式见 `rtt-event-card-framework`）。
4. **改动前先确认该机制客户端是否已实现**（历史教训：曾误判 15341 客户端是 TODO，实际早已实现，被用户纠正）。
5. **服务端新增动作 / 字段，客户端必须同步改**；action 必须登记进 `build_actions` 白名单，否则"点了没反应"
   （memory 91738748：不在册 = 静默不发）。
6. 不能复用时先给方案再动手；尤其推翻之前判断必须先说明依据（memory 25723603）。

## 完成前检查

- 看 `git diff` 是否引入重复逻辑。
- 跑 `tools/check_reuse.js`、相关冒烟测试、`node --check`。
- 检查原有卡行为是否受影响。
- 报告：检索过的文件、找到的复用点、采用的方案、新增能力、测试结果。
- **无法执行的搜索 / 测试必须说明原因，不得虚构执行结果。**

> 注意：`alwaysApply` 规则可能需要**新开会话**才生效（CodeBuddy 规则变更可能需新会话加载）。
> 若发现本规则未生效，请新开一个对话后再试。
