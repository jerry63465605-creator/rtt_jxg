# RTT（rally-the-troops）本地工作区

## 项目概况
本地部署与二次开发目录，核心是自研模块「军需官·次要战场」（quartermaster-sub-wars）。

- server-official/：官方服务器（当前在用），自研模块在 server-official/public/quartermaster-sub-wars/
- server-mirror/：旧版第三方镜像（dukeh3/rally-the-troops），client.js 为旧版，勿套用新版结论
- Imperial-Struggle/、根目录大量 _*.js / _*.png：其他实验与调试产物，非本模块

## 核心模块：server-official/public/quartermaster-sub-wars/
- rules.js：规则引擎（卡牌效果、阶段、战斗、补给、计分、响应栈）—— 规则改动中心
- cards.js / data.js：卡牌元数据与地图、国家数据
- play.js / play.html / play.css：客户端
- prelude/：重新设计中的前奏引擎（index.js / engine.js / state.js / view.js / cards.js，声明式 ops）
- layout.js、title.sql：布局与模块注册
- db/：SQLite 存档（games / game_state / game_snap）

## 常用命令
工作目录为项目根（PowerShell）。服务器改 rules.js 后须重启，watch 不总生效。

- 启动对局服务器：cd server-official; $env:RTT_PORT='8091'; node server.js
  端口优先级 RTT_PORT > HTTP_PORT(.env) > 8080；端口一律现场判定，不要记死值
- 探活：curl.exe -s -o NUL -w "HTTP=%{http_code}\n" http://localhost:8091/
  必须用 localhost，127.0.0.1 会连接被拒（server 绑 ::，属正常现象）
- 进程判定：Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'server\.js' }
  8080 常被 Steam 占用，不要凭监听端口判定 RTT
- 复用检查：node tools/check_reuse.js（B/C 类问题；A 类行号漂移需同步 rtt-atomic-operations SKILL.md）
- 主要回归：node tools/test_basic_cards.js、node tools/test_event_cards.js、node tools/test_supply.js
- 语法检查：在模块目录下 node --check rules.js 与 node --check play.js
- 手动测试场景：node tools/setup_manual_test.js（德国回合，5 种基本卡各 2 张）

## 开发约定（动手前必读）
- 任何代码修改前先给出「问题描述 + 修改计划」，等用户明确确认再执行；待办逐条推进，不打包成批。
- 卡牌/规则改动：先加载 skill rtt-atomic-operations、rtt-event-card-framework
  （涉及实例 id 与面 id 再加 rtt-card-id-face）；复用优先，禁止手写遍历，连通性只走 get_connections。
- 服务端新增动作/字段，客户端必须同步，并把 action 登记进 build_actions 白名单，否则"点了没反应"。
- 测试阶段不考虑旧存档兼容，新字段无需兜底迁移。
- 修改既有 skill 必须先提案（文件路径 + before→after + 依据），等明确同意。
- 测试/实现细节放 docs/，不要复制进 skill 或本文件。

## 文档索引（按需读取，禁止整份加载大文件）
- 待办：**以每次任务中用户给出的待办为准**；docs/*todo*.md、docs/bug-todo-*.md
  是按日期的历史归档，不表示当前状态，需要时再看。
- 踩坑与实现细节 docs/pitfalls.md（约 8000 行）：**不要通读**。用卡号或症状词 Grep 定位，
  再只读取命中段落；通用教训在 §一，逐卡档案按日期倒序在 §三。
- 设计背景（仅供理解原理，勿当现状，行号已漂移）：
  - docs/event-step-machine.md：多步事件卡"手动下一步"执行机（pending_event_step + event_step_next），
    后续已演进为 pauseArmed 自动挂起。
  - docs/REFACTOR_RESPONSE_STACK.md：响应卡引擎从三个全局变量迁到统一 response_stack 的三期重构
    （2026-10-19 全部完成）；当前判定以 rtt-response-stack skill 与代码为准。
- 前奏：docs/prelude-rebuild-plan.md 是 **2026-11-27 清空决策的历史记录，已过时**；
  重新设计以 server-official/public/quartermaster-sub-wars/prelude/ 的实际代码为准。
- 其他专题：docs/event-cards.md、docs/connectivity.md、docs/supply.md、docs/pitfalls.md 同上按题查找。
