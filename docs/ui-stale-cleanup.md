# UI 未及时清理（残留窗口）排查与修复指南

> 症状：玩家点了按钮，服务端**确实执行了**，但客户端窗口还在；
> 有时要硬刷新才消失。与 `ask-box-preemption.md`（窗口被别的框**覆盖**）是**两类不同问题**。
>
> 日期：2026-11-29　关联提交：`ebdb0cc`（已回退）、`6971b2a`（guard 覆盖，保留）、
> `6d0b4e5`（回退）、**当前排序框修复**（方案 A）

---

## 一、根因模型（已用实测数据坐实）

客户端面板是「三份本地状态 + 一份 DOM」：

| 层 | 变量 | 作用 |
|---|---|---|
| 本地 UI 状态 | `ask_state` | 记录当前谁占用 `#ask_box`（`claim_ask_box` / `clear_own_ask_box` 成对） |
| 本地面板缓存 | `resp_ui` / `resp_ui_sig` | 响应排序的 order/skip 与去重签名 |
| **DOM 签名缓存** | `_box_last_sig['ask_box']` | `render_box_into`（play.js:6328）内部维护，内容不变则跳过重建 |
| DOM | `#ask_box` | 正规入口 `render_ask_box(title,text,options)`（play.js:6375） |
| 服务端真值 | `view.*` | WebSocket `MESSAGE state` → `on_update()` → `update_map()` |

### 根因 A（本次事故，唯一确证）：手写 DOM 绕过 sig 登记

`render_box_into` 只在自己被调用时写 `_box_last_sig`。**响应排序框**（`play.js:9811-9863`）
旧实现完全手写 DOM：

```js
box.innerHTML = ''
box.classList.remove('hide')
// 手工 createElement 标题、提示、表格、按钮
```

既不调 `render_ask_box`，也不调 `clear_own_ask_box` → `_box_last_sig['ask_box']`
停留在上一次 `render_ask_box(null)` 留下的 **`'NULL\x01\x01'`**
（`sig = (title==null?'NULL':title) + '\x01' + text + '\x01' + options串`）。

玩家点「全部跳过」后的实测数据（关键证据）：

```json
{
  "ask_state": null,
  "resp_ui": null,
  "resp_ui_sig": null,
  "pt": null,
  "choice": null,
  "box": "响应卡结算顺序（请排序后确认）…",
  "cls": ""
}
```

此时 `update_pending_trigger_box()` 的 `!pt` 分支（play.js:9716）执行：

```js
resp_ui = null; resp_ui_sig = null
if (ask_state && kind === 'response'/'response_order') {
    ask_state = null
    render_ask_box(null, null, null)   // ← sig 又是 'NULL\x01\x01'
}
```

`render_ask_box(null)` 算出的 sig **恰好等于残留的 `'NULL\x01\x01'`** →
`render_box_into` 命中去重直接 `return`，**不写 DOM、不加 `hide`**。
之后每帧重复，窗口永久残留；硬刷新重置 `_box_last_sig={}` 才恢复。

> 实测确认：`_box_last_sig['ask_box'] === 'NULL\x01\x01'`（用户提供）。
>
> **注意**：`cls:""` 说明从未有任何 `render_box_into` 加过 hide；
> `ask_state:null` 说明状态层是干净的，问题**纯在 DOM 层**。
> 因此「提交型按钮不清本地状态」「ask_state 被别的面板抢占」等早期推断**均不成立**，
> 已回退相关提交（`ebdb0cc` / `8725a43` / `e2d0603`）。

### 根因 B（曾怀疑，已排除）：服务端 view 派生字段没清

`view.pending_trigger` 的真相源是 **`top_response_frame(game)`**（rules.js:29817-29864），
不是 `response_queue`（那只是 `sync_response_queue_view` 的派生缓存）。
`pass_response {all:true}`（rules.js:39911）清 `response_stack` 同 group 帧后
调 `sync_response_queue_view` + `response_reconcile_active`，服务端链路自洽。
实测 `pt=null`，服务端无问题。

### 根因 C（不同类问题，保留）：窗口被其他面板覆盖

见 `ask-box-preemption.md` 与事故 2（`6971b2a`）。

### 根因 D（方案 A 的副作用，已修）：sig 去重 + 无条件 appendChild = 重复弹窗

方案 A 把标题/tip 交给 `render_ask_box`，但**动态表格与按钮仍 `appendChild`**。
`render_box_into` 在 sig 相同会 `return`（不清 DOM），于是每次调用都再追加一份表格：

```
第 1 次：sig 变化 → innerHTML='' → 写标题+tip → append 表格/按钮（第 1 份）
第 2 次：sig 相同 → return（DOM 没清）      → append 表格/按钮（第 2 份）
```

每次 `MESSAGE state` 会调 `update_pending_trigger_box()` **两次**
（主循环 L1146 + `update_map` 末尾兜底 L312），所以排序框必然叠加成两份
（截图里中间与左下各一个）。

对照 `response_choice` 卡片网格（L9196）用 `rc_card_grid_key` 守卫避免重复；
排序框原先没有这个守卫。

**修法**：动态部分收进专属子容器 `#resp_sort_extra`，每次渲染前
`box.querySelector('#resp_sort_extra')?.remove()` 再新建并 append。
标题/tip 仍由 `render_box_into` 用 sig 去重（不闪、sig 已登记），
动态部分每次重建（不叠加）。

> 教训：**「用 `render_ask_box` 打底 + 继续 appendChild」不是免费的**。
> 只要面板有动态 DOM，就必须自己管理去重（专属容器或 key 守卫），
> 否则 sig 去重会让 append 叠加。

---

## 二、同类面板范围（已全量盘点）

判定「绕过 sig 登记」的标准：**既不调 `render_ask_box`、也不调 `clear_own_ask_box`，
直接 `getElementById('ask_box')` + `innerHTML=''` + `appendChild`**。

`play.js` 里 `getElementById('ask_box')` 全文件只有 **3 处**：

| 位置 | 面板 | 被哪张牌 / 哪个行为用 | 是否登记 sig | 风险 |
|---|---|---|---|---|
| **9811-9863** | **响应卡结算顺序（排序框）** | **通用行为**：任意 ≥2 张响应卡同组触发；服务端注释举例 **15423《潜艇支援》+15424《海军特别陆战队》**（日本建设海军时）；game 14 实例为豫湘桂战役/亡命之计/机动舰队/舰队决战 | **否** | **本次事故点，唯一同结构** |
| 1943/1956-1980 | 卡佩里尼抽牌卡面 | **17729《卡佩里尼 UIT 24 伊 503》**（`view.italy_chain`） | 是（先 `render_ask_box` 再 append 卡图） | 安全 |
| 9196-9204 | 响应卡 `kind:'card'` 卡图网格 | **18316《英镑区》/14918《替代物资》/15328《破译恩尼格码》/7904《亡命之计》**（`view.response_choice`） | 是（同上） | 安全 |

其余 **119 条 `render_ask_box` 调用**都走正规入口，sig 已登记，清理不会撞 `'NULL\x01\x01'`：

| 类别 | 代表牌 / 行为 |
|---|---|
| 战斗 guard/defend/counter | **15410《武士道》** guard、**17837 KV-2**、**17817+17850** su_step_back；defend/counter 是通用战斗行为 |
| 雷达立刻窗口 | **17543《雷达》**（`askImmediately`） |
| 委托提示 | **17526 民主兵工厂**、**17529 摩尔曼斯克运输船队**、**17537 美国人民同情中国**、**17532 战区移动**、**16304 中国远征军**、**17553 抗日义勇军**、**17721 钢铁条约**、**16703 罗马尼亚铁卫团**、**17732 德国军事顾问**、**17535 租借法案** |
| 增强卡机会 | **15411《夜间运输》**（armed_offer + 地图高亮，不是手写 DOM）、15406、17506、17855、17805、17900、14500 |
| 预算面板 | `#event_budget_box` 独立容器，不占 `#ask_box` |

**结论：同结构风险只有排序框一个面板。**

---

## 三、排查流程（从服务端到客户端，逐层排除）

### Step 1 — 确认服务端真值

读 db / Node 直调 `rules.view(savedState, role)`：

```bash
node -e "const r=require('./rules.js'); const D=require('better-sqlite3');
const db=new D('C:/Users/24968/Desktop/rtt/server-official/db',{readonly:true});
const row=db.prepare('select state from game_state where game_id=?').get(14); db.close();
const s=typeof row.state==='string'?JSON.parse(row.state):row.state;
['Axis','Allies'].forEach(role=>{const v=r.view(s,role);
console.log(role,'pending_trigger=',JSON.stringify(v.pending_trigger).slice(0,180),
'pending_battle=',JSON.stringify(v.pending_battle).slice(0,180));});"
```

- 服务端字段已 null → **客户端 DOM 问题**（Step 2/3）
- 服务端字段仍非 null → 查 `response_stack` / `sync_*_view` / `reconcile`

### Step 2 — 确认 view 是否正确下发到目标角色

`rules.view` 按阵营裁剪；非本方只给 `waiting_for` 文案。
`pending_battle` 的防守方、`pending_trigger` 的持有方才拿得到面板。

### Step 3 — 取客户端残留快照（**最关键**）

在残留窗口的 Console 里执行：

```js
JSON.stringify({
  ask_state, resp_ui, resp_ui_sig,
  pt: view.pending_trigger,
  choice: view.response_choice,
  box: document.getElementById('ask_box').innerText.slice(0,120),
  cls: document.getElementById('ask_box').className,
  sig: _box_last_sig['ask_box'],          // ← 必查，本次根因就在这里
})
```

判读：

| `pt` | `ask_state` | `cls` | `sig` | 结论 |
|---|---|---|---|---|
| null | null | `""` | `'NULL\x01\x01'` | **根因 A：手写 DOM 绕过 sig 登记** |
| null | null | `hide` | 任意 | 已清理，玩家看的是别的框 |
| 非 null | 任意 | 任意 | 任意 | 服务端还有组要问（可能是正常逐张询问） |
| null | 非响应 kind | `""` | 非 NULL | 面板被抢占，看 `ask-box-preemption.md` |

### Step 4 — 客户端：单独渲染 vs 完整刷新循环

用 playwright-cli（**不需登录**，手工注入 view 即可）：

```bash
playwright-cli open "http://localhost:8091/quartermaster-sub-wars/play.html?game=14&role=Axis"
# 导出真实 view 到 _real_view.json，再生成 _inject.js: window.__rv = <view>;
playwright-cli run-code "async page => {
  await page.addScriptTag({path:'C:/Users/24968/Desktop/rtt/_inject.js'});
  return await page.evaluate(()=>{ window.view=window.__rv;
    update_pending_trigger_box();
    return document.getElementById('ask_box').innerText.slice(0,400); }); }"
```

再跑完整 `update_phase_buttons()` 看是否被覆盖。

### Step 5 — 验证清理生效（含 sig）

```js
// 渲染排序框
update_pending_trigger_box()
const before = _box_last_sig['ask_box']          // 应是排序框签名，不是 NULL…
window.view.pending_trigger = null
update_pending_trigger_box()
const b = document.getElementById('ask_box')
return { cls: b.className, text: b.innerText, sig: _box_last_sig['ask_box'] }
// 期望 cls='hide', text='', sig='NULL\x01\x01'
```

---

## 四、已发生事故与修法

| # | 症状 | 根因 | 修法 | 提交 |
|---|---|---|---|---|
| 1 | 多响应排序点「全部跳过」，服务端执行但窗口残留 | 排序框手写 DOM 绕过 `render_box_into`，`_box_last_sig` 停在 `'NULL\x01\x01'`，清理时 sig 撞车被去重跳过 | **方案 A**：排序框改用 `render_ask_box(title, tip, [])` 登记 sig，再 append 表格/按钮（与 9196 同款） | 当前 |
| 1a | （误判尝试，已回退） | 曾以为「提交型按钮不清本地状态」「ask_state 被抢占」「DOM 文本判定」 | 全部回退 | `ebdb0cc`→回退 `6d0b4e5` |
| 1b | 方案 A 后排序框**重复两份**（截图：中间 + 左下） | 标题走 `render_ask_box` 后 sig 去重不清 DOM，动态表格/按钮每次仍 `appendChild`；每帧调本函数 2 次 → 叠加 | 动态部分收进 `#resp_sort_extra`，每次渲染前移除旧容器 | 当前 |
| 2 | 德国西墙 guard 窗口不显示（两个视角都无） | `update_su_build_box`（摩尔曼斯克委托）在 `update_pending_battle_box` 之后 claim ask_box，覆盖 guard | `claim_ask_box` 加优先级守卫 + 委托框 claim 失败即 return + 循环末尾重确认 guard | `6971b2a`（保留） |
| 3 | 响应卡发动按钮「闪一下就没了」（旧） | 17732 借用框无 `render_ask_box(null)` 兜底 | `update_map` 末尾兜底重绘 | 见 `ask-box-preemption.md` |

---

## 五、修复清单

### 场景 1：手写 DOM 面板残留（根因 A）

- [ ] 该分支是否**完全绕过** `render_box_into`？查 `getElementById('ask_box')` + `innerHTML=''`
- [ ] 改成 `render_ask_box(title, tip, [])` 打底（**`options=[]` + 有标题 = 信息框，照常显示**，见 `render_box_into` 6341-6348 注释）
- [ ] 再 `appendChild` 表格/按钮，与 `play.js:9196` 的 `response_choice` 结构一致
- [ ] **动态 DOM 用专属子容器**，每次渲染前移除旧容器（否则 sig 去重会让 append 叠加）
- [ ] 验证 `_box_last_sig['ask_box']` 渲染后是**面板签名**而非 `'NULL\x01\x01'`
- [ ] 验证**连续调用 ≥3 次**后表格/按钮仍只有 1 份（每帧本函数会被调 2 次）
- [ ] 验证 `pt=null` 后 `cls='hide'`、`text=''`
- [ ] 验证按钮仍可点、`send_action` 参数不变

**不要**用「手工同步 `_box_last_sig`」「DOM 文本匹配强清」「清空模式跳过 sig 去重」等绕过手段——
治标且会把内部缓存泄漏到业务代码。

### 场景 2：窗口被其他面板覆盖（根因 C）

- [ ] 优先级：`pending_battle` 的 guard/defend/counter > `pending_trigger` 响应框 > 委托提示框
- [ ] `claim_ask_box(kind)` 返回 bool；高优先级存在时低优先级返回 false
- [ ] 调用点改 `if (!claim_ask_box(...)) return`
- [ ] 主刷新循环末尾对最高优先级再调一次渲染（幂等兜底）

### 场景 3：服务端清了但 view 没清（根因 B）

- [ ] `view.pending_trigger` 真相源是 `top_response_frame`，不是 `response_queue`
- [ ] 清 `response_stack` 后调 `sync_response_queue_view(game)` + `response_reconcile_active(game)`
- [ ] `view.pending_*` 为 null 时客户端 `update_*_box` 的 `if (!x)` 分支必须执行清理

---

## 六、防回归

- 前端 `play.js` 改动后 **必须 bump 版本串**（`play.html` 的 `play.js?v=...`），
  否则用户浏览器缓存旧脚本，表现为「修了但没生效」。
- **不要只 bump 不验证**：本次曾连 bump 三次仍无效，原因是修错了位置。
  先按 Step 3 取 `sig`，确认根因再动手。
- 用 playwright 注入真实 view 做**完整刷新循环 + sig 前后对比**验证。
- 全量回归 + 重启 8091 后再交付。

---

## 七、与其它文档的关系

- `ask-box-preemption.md`：窗口**被覆盖**（谁最后 render 谁赢）—— 根因 C 扩展阅读
- `pending-gate-matrix.md`：哪些 action 在挂起期间被放行
- `pitfalls.md` R13/R22：响应栈 / 战斗挂起的让权与白名单
- `send-action-shim.md`：`send_action` 的 view.actions 白名单与静默失败
