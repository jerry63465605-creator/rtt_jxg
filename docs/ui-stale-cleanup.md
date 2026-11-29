# UI 未及时清理（残留窗口）排查与修复指南

> 症状：玩家点了按钮，服务端**确实执行了**，但客户端窗口还在；
> 有时要硬刷新才消失。与 `ask-box-preemption.md`（窗口被别的框**覆盖**）是**两类不同问题**。
>
> 日期：2026-11-29　关联提交：`ebdb0cc`（响应排序全部跳过）、`6971b2a`（guard 被委托框覆盖）

---

## 一、根因模型

客户端的面板状态是**三份本地数据 + 一份 DOM**：

| 层 | 变量 | 作用 |
|---|---|---|
| 本地 UI 状态 | `ask_state` | 记录当前谁占用 `#ask_box`（`claim_ask_box` / `clear_own_ask_box` 成对） |
| 本地面板缓存 | `resp_ui` / `resp_ui_sig` | 响应排序的 order/skip 与去重签名 |
| DOM | `#ask_box` | `render_ask_box(title, text, options)` 写，`render_box_into` 按 sig 去重 |
| 服务端真值 | `view.*` | 来自 WebSocket 推送 |

**残留的两类来源：**

### A. 提交型按钮只 `send_action`，不清本地状态

```js
// 错误示范（旧代码）
btn.onclick = () => send_action('pass_response', { all: true })
```

依赖服务端回包让 `view.pending_trigger` 变 null → `update_pending_trigger_box()` 的
`if (!pt)` 分支才会清 `resp_ui / resp_ui_sig / ask_state / render_ask_box(null)`。

任何一环断裂就残留：

- 回包慢 / WebSocket 未推送新 view
- `resp_ui_sig` 相同导致 `render_box_into` 跳过重绘（**旧 DOM 留在原地**）
- 主刷新循环里另一个 `update_*_box` 又 claim 了 ask_box（见 `ask-box-preemption.md`）

**修复范式（与 `finish_battle_card` 等既有按钮一致）：先清本地，再发请求**

```js
btn.onclick = () => {
    resp_ui = null
    resp_ui_sig = null
    ask_state = null
    render_ask_box(null, null, null)
    send_action('pass_response', { all: true })
}
```

### B. 服务端清了挂起，但 view 派生字段没跟着清

典型：`pass_response {all:true}` 清 `game.response_stack` 后必须调
`sync_response_queue_view(game)` + `response_reconcile_active(game)`，
否则 `view.pending_trigger`（派生自 `response_queue`）仍非 null，
客户端 `if (!pt)` 分支永远不进。

> 这类要先确认服务端：清挂起状态后有没有调用对应的 `*_sync_view` / `reconcile`。

---

## 二、排查流程（从服务端到客户端，逐层排除）

### Step 1 — 确认服务端真值（不是 UI 问题）

读 db / 用 Node 直接调 `rules.view(savedState, role)`：

```bash
node -e "const r=require('./rules.js'); const D=require('better-sqlite3');
const db=new D('C:/Users/24968/Desktop/rtt/server-official/db',{readonly:true});
const row=db.prepare('select state from game_state where game_id=?').get(14); db.close();
const s=typeof row.state==='string'?JSON.parse(row.state):row.state;
['Axis','Allies'].forEach(role=>{const v=r.view(s,role);
console.log(role, 'pending_battle=',JSON.stringify(v.pending_battle).slice(0,180),
'pending_trigger=',JSON.stringify(v.pending_trigger).slice(0,180));});"
```

- 服务端字段已 null → **客户端清理问题**（看 Step 2/3）
- 服务端字段仍非 null → **服务端清理问题**（看根因 B）

### Step 2 — 确认 view 是否正确下发到目标角色

`rules.view` 里操作权字段按阵营裁剪；非本方只给 `waiting_for` 文案。
`pending_battle` 的防守方、`pending_trigger` 的持有方才拿得到面板。

- 目标角色拿不到字段 → 不是 bug，是权限设计
- 目标角色拿得到但仍不显示 → Step 3

### Step 3 — 客户端：单独渲染 vs 完整刷新循环

用 playwright-cli（**不需登录**，手工注入 view 即可验证渲染逻辑）：

```bash
playwright-cli open "http://localhost:8091/quartermaster-sub-wars/play.html?game=14&role=Axis"
# 用 Node 导出真实 view 到 _real_view.json，再生成 _inject.js: window.__rv = <view>;
playwright-cli run-code "async page => {
  await page.addScriptTag({path:'C:/Users/24968/Desktop/rtt/_inject.js'});
  return await page.evaluate(()=>{ window.view=window.__rv;
    update_pending_battle_box();   // 或 update_pending_trigger_box()
    return document.getElementById('ask_box').innerText.slice(0,400); }); }"
```

然后跑**完整刷新循环**（函数名 `update_phase_buttons()`）：

```bash
playwright-cli eval "(()=>{ update_phase_buttons();
  const b=document.getElementById('ask_box');
  return {text:b.innerText.slice(0,400),cls:b.className,ask:JSON.stringify(ask_state)}; })()"
```

判读：

| 单独渲染 | 完整循环 | 结论 |
|---|---|---|
| 正常 | 正常 | 不是 UI 问题，查 Step 1/2 |
| 正常 | **变成别的面板** | **抢占覆盖** → 看 `ask-box-preemption.md` |
| 正常 | **窗口还在（点后）** | **未及时清理** → 本文根因 A |
| 都不显示 | — | 客户端 JS 报错，查 `playwright-cli console` |

### Step 4 — 点击后检查本地状态

拦截 `send_action`，点击目标按钮，立即检查：

```js
window.__sent = null
window.send_action = function(){ window.__sent = Array.prototype.slice.call(arguments) }
// 点击按钮…
return {
  text: document.getElementById('ask_box').innerText,
  cls: document.getElementById('ask_box').className,
  ask: JSON.stringify(ask_state),
  sent: JSON.stringify(window.__sent)
}
```

期望：`cls='hide'`、`text=''`、`ask_state=null`、`sent` 含正确的 action+arg。

---

## 三、已发生事故与修法

| # | 症状 | 根因 | 修法 | 提交 |
|---|---|---|---|---|
| 1 | 多响应排序点「全部跳过」，服务端执行但窗口残留 | `skipAll.onclick` 只 `send_action`，不清 `resp_ui/resp_ui_sig/ask_state` | 提交型按钮先清本地再 send（含单卡发动/不发动） | `ebdb0cc` |
| 2 | 德国西墙 guard 窗口不显示（两个视角都无） | `update_su_build_box`（摩尔曼斯克委托）在 `update_pending_battle_box` 之后 claim ask_box，覆盖 guard | `claim_ask_box` 加优先级守卫 + 委托框 claim 失败即 return + 循环末尾重确认 guard | `6971b2a` |
| 3 | 响应卡发动按钮“闪一下就没了”（旧） | 17732 借用框无 `render_ask_box(null)` 兜底 | `update_map` 末尾兜底重绘 | 见 `ask-box-preemption.md` |

---

## 四、修复清单（按场景选用）

### 场景 1：提交型按钮残留

- [ ] 按钮 `onclick` 里，`send_action` **之前**清 `ask_state = null`
- [ ] 若面板有本地缓存（如 `resp_ui` / `resp_ui_sig`），一并清 null
- [ ] 调 `render_ask_box(null, null, null)`（**显式收起**）
- [ ] 仍在服务端白名单内的 action 才发；不要在客户端替服务端判合法性

**例外**：`response_reorder`（上下移、逐行跳过/恢复）**不清窗**——服务端保留排序窗口，
清了反而要重新点开。

### 场景 2：窗口被其他面板覆盖

- [ ] 优先级：`pending_battle` 的 guard/defend/counter > `pending_trigger` 的响应框 > 委托提示框
- [ ] `claim_ask_box(kind)` 应返回 bool；高优先级存在时低优先级返回 false
- [ ] 所有 `claim_ask_box(...)` 的调用点改成 `if (!claim_ask_box(...)) return`
- [ ] 主刷新循环末尾对最高优先级再调一次渲染（幂等兜底）
- [ ] 服务端 `view.*` 操作权字段按阵营裁剪，非本方只给 `waiting_for`

### 场景 3：服务端清了但客户端还在

- [ ] 清 `response_stack` 后调 `sync_response_queue_view(game)`
- [ ] 清挂起后调对应的 `reconcile`（`response_reconcile_active` / `battle_reconcile_active` / `maybe_resume_autobahn` …）
- [ ] `view.pending_*` 为 null 时客户端 `update_*_box` 的 `if (!x)` 分支必须执行清理

---

## 五、防回归

- 前端 `play.js` 改动后 **必须 bump 版本串**（`play.html` 的 `play.js?v=...`），
  否则用户浏览器缓存旧脚本，表现为“修了但没生效”。
- 用 playwright 注入真实 view 做 **完整刷新循环** 验证，不只测单个渲染函数。
- 客户端源码可加静态断言（参考 `tools/_smoke_17732_borrow_visibility.js` 的 C 段）。
- 每次修完跑全量回归 + 重启 8091。

---

## 六、与其它文档的关系

- `ask-box-preemption.md`：窗口**被覆盖**（谁最后 render 谁赢）—— 本文场景 2 的扩展阅读
- `pending-gate-matrix.md`：哪些 action 在挂起期间被放行
- `pitfalls.md` R13/R22：响应栈 / 战斗挂起的让权与白名单
- `send-action-shim.md`：`send_action` 的 view.actions 白名单与静默失败
