/*
 * B70 探针（修复前复现存档 / 修复后回归）：法国人打架，自由法国(15346)状态显示可用？
 * 修复前场景 A 报告 ready=true；加 firer:['英国','美国'] 白名单后场景 A 应为 ready=false。
 * ------------------------------------------------------------------
 * 报障原话（2026-12-14 第 2 条）："法国人打架，自由法国的状态显示可用"
 *
 * 待判定：15346《自由法国》卡面 = "法国部队总是处于补给状态。英国或美国发起战斗后：
 *   法国对战斗地区发起1次战斗"。触发窗口 after_ally_battle 配置 nation='法国'。
 * 代码事实（只读梳理）：
 *   · do_battle 出口 8964：只要发起方 faction==='allies' 就 arm after_ally_battle，
 *     未排除法国自己（法国也是 allies）；
 *   · arm_status_instant 8635：按同阵营武装所有持有国桌面卡（含法国自己的 15346）；
 *   · view.table_status 31545：response_queue 非空时所有状态卡一律置灰（配给优先）。
 *
 * 本探针忠实走真实引擎（I.do_battle 发起战斗 → 引擎自然武装 → R.view 判定 ready），
 * 不手写 status_instant / response_queue 来伪造窗口。摆盘只用棋子 + 桌面卡（skill 允许）。
 *
 * 三场景：
 *   A 法国自己发起战斗 → 15346 是否武装 / ready
 *   B 英国发起战斗（正统）→ 基线对照
 *   C 英国发起战斗 + 响应窗口占位 → 配给优先是否置灰
 *
 * 用法：node tools/_real_test_B70_freefrance_ready.js
 */
const path = require('path')
const R = require(path.join(__dirname, '..', 'server-official', 'public', 'quartermaster-sub-wars', 'rules.js'))
const I = R._internal
const d = I.data
const J = x => JSON.stringify(x)

const WEU = d.id_of('西欧')   // 6  法国大本营侧
const EUE = d.id_of('东欧')   // 5
const BAL = d.id_of('巴尔干') // 12

function faceStatus(g, role, face) {
	const ts = (R.view(g, role).table_status || [])
	return ts.find(t => String(t.card).split('#')[0] === String(face)) || null
}

function dump(label, g) {
	const fr = faceStatus(g, 'Allies', '15346')
	console.log('\n===== ' + label + ' =====')
	console.log('  current_nation=' + g.current_nation + ' active=' + g.active +
		' phase=' + g.turn_phase + ' turn=' + g.turn)
	console.log('  status_instant=' + J((g.status_instant || []).map(e => ({
		card: String(e.card_id), win: e.window, by: e.by, space: e.space,
	}))))
	console.log('  response_queue=' + (g.response_queue || []).length +
		' response_stack=' + (g.response_stack || []).length)
	console.log('  VIEW Allies 15346=' + J(fr && {
		ready: fr.ready, reason: fr.ready_reason, space: fr.ready_space,
	}))
	console.log('  log.tail=' + J((g.log || []).slice(-4)))
}

/* 摆盘：某国大本营相邻有敌军，发起方与法国均相邻补给，可反击 */
function seed(attacker) {
	const g = R.setup(20261214)
	g.table['法国'] = ['15346#1']
	g.active = 'Allies'
	g.current_nation = attacker
	g.turn_phase = 'play'
	g.turn = 1
	// 让英/美/法已参战，可对轴心作战
	if (I.end_neutral) {
		try { I.end_neutral(g, '英国', 'probe') } catch (e) {}
		try { I.end_neutral(g, '美国', 'probe') } catch (e) {}
		try { I.end_neutral(g, '法国', 'probe') } catch (e) {}
	}
	g.location = {}; g.piece_nation = {}; g.piece_type = {}
	// 目标格西欧(6)：一支德国陆军（被攻击/被反击对象）
	g.location.deTarget = WEU; g.piece_nation.deTarget = '德国'; g.piece_type.deTarget = 'army'
	// 第二支德军在西欧，供 15346 反击（do_battle 移除第一支后仍有一支可打）
	g.location.deTarget2 = WEU; g.piece_nation.deTarget2 = '德国'; g.piece_type.deTarget2 = 'army'
	// 法国陆军在西欧邻格(13)，补给，作为 15346 反击发起单位
	g.location.frInit = 13; g.piece_nation.frInit = '法国'; g.piece_type.frInit = 'army'
	// 发起国陆军在西欧邻格(44)，补给，作为 do_battle 发起单位
	g.location.atkInit = 44; g.piece_nation.atkInit = attacker; g.piece_type.atkInit = 'army'
	I.grant_supply(g, 'frInit', g.turn)
	I.grant_supply(g, 'atkInit', g.turn)
	I.grant_supply(g, 'deTarget', g.turn)
	I.grant_supply(g, 'deTarget2', g.turn)
	I.compute_supply(g)
	// view 一次（参考 B69：部分卡 view 有懒武装副作用；先预热再观察）
	R.view(g, 'Allies')
	return g
}

console.log('B70 只读探针 —— 法国人打架 × 自由法国(15346) ready')

/* ---------- 场景 A：法国自己发起战斗 ---------- */
{
	const g = seed('法国')
	dump('A0 法国回合摆盘', g)
	const r = I.do_battle(g, '法国', WEU, 'deTarget', 'land', {})
	console.log('  A do_battle(法国攻西欧) 返回=' + J(r && { ok: r.ok, removed: r.removed, space: r.space }))
	dump('A1 法国自己打完后', g)
	// 显示可用 → 真能发动？（activate_status 由法国发起，from=frInit, victim=deTarget2）
	const before = (g.log || []).length
	const act = R.action(g, 'Allies', 'activate_status', {
		card: '15346#1', space: WEU, from: 'frInit', victim: 'deTarget2',
	})
	const newLog = (act.log || []).slice(before)
	console.log('  A activate_status 返回=' + J(act && { ok: act.ok, reason: act.reason }))
	console.log('  A 反击后日志=' + J(newLog))
	console.log('  A deTarget2 是否还在=' + !!act.location.deTarget2)
}

/* ---------- 场景 B：英国发起战斗（正统触发） ---------- */
{
	const g = seed('英国')
	dump('B0 英国回合摆盘', g)
	const r = I.do_battle(g, '英国', WEU, 'deTarget', 'land', {})
	console.log('  B do_battle(英国攻西欧) 返回=' + J(r && { ok: r.ok, removed: r.removed, space: r.space }))
	dump('B1 英国打完后（基线：应武装 15346）', g)
}

/* ---------- 场景 C：英国发起战斗 + 响应窗口占位 ---------- */
{
	const g = seed('英国')
	// 先让英国战斗真实武装 15346
	I.do_battle(g, '英国', WEU, 'deTarget', 'land', {})
	// 再用引擎真实入口入队一个 piece_removed 响应（配给优先 R60 同点级联场景）
	// 暗置 15337（法国陆军被移除时还原），派发真实 ctx 让其自然入栈
	g.table_responses = [{ card_id: '15337#r1', card_face: '15337', owner_side: 'allies', nation: '法国' }]
	g.location.frVictim = WEU; g.piece_nation.frVictim = '法国'; g.piece_type.frVictim = 'army'
	try {
		I.request_responses(g, 'piece_removed', {
			nation: '德国', piece: 'frVictim', piece_nation: '法国', piece_type: 'army',
			space: WEU, reason: 'piece_removed', was_supplied: true,
		}, false)
	} catch (e) { console.log('  C request_responses 异常=' + e.message) }
	delete g.location.frVictim
	dump('C1 15346 已武装 + 响应窗口开着（配给优先应置灰）', g)
}

/* ---------------- 断言汇总 ---------------- */
console.log('\n############ 断言汇总 ############')
let pass = 0, fail = 0
const ok = (m, c, e) => { if (c) { pass++; console.log('  ✓ ' + m) } else { fail++; console.log('  ✗ ' + m + (e !== undefined ? '  | ' + e : '')) } }

{
	// A：法国自己发起战斗（修复前会武装 15346 → ready=true 的 bug；修复后应不武装）
	const g = seed('法国')
	I.do_battle(g, '法国', WEU, 'deTarget', 'land', {})
	const armed = (g.status_instant || []).find(e => String(e.card_id).split('#')[0] === '15346')
	ok('A 法国自己发起战斗 → 15346 不再被武装（B70 修复）', !armed, J(armed))
	const fr = faceStatus(g, 'Allies', '15346')
	ok('A ★ 法国打架后 view 15346.ready=false（症状已消除）', !!fr && fr.ready === false,
		fr && (String(fr.ready) + '/' + fr.ready_reason))
}

{
	// B：英国发起战斗（正统基线）
	const g = seed('英国')
	I.do_battle(g, '英国', WEU, 'deTarget', 'land', {})
	const armed = (g.status_instant || []).find(e => String(e.card_id).split('#')[0] === '15346')
	ok('B 英国发起战斗也武装 15346（by=英国，基线）', !!armed && armed.by === '英国')
	const fr = faceStatus(g, 'Allies', '15346')
	ok('B 英国打完后 15346 ready=true（正统触发，符合卡面）', !!fr && fr.ready === true)
}

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAIL / ' + pass + ' PASS'))
console.log('探针结束（只读，未改任何产品代码）')

