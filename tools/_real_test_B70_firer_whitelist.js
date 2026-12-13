/*
 * B70 真实测试：15346《自由法国》触发加"英/美发起"白名单后
 *   正向（英/美发起战斗）仍武装 15346、view ready=true；
 *   反向（法国/苏联/意大利/日本发起战斗）不武装、view ready=false。
 * ------------------------------------------------------------------
 * 走真实引擎 I.do_battle 发起战斗 → arm_status_instant 自然武装 →
 * R.view 判 ready；不手写 status_instant（rtt-card-bug-repro 口径）。
 * 真盘面 new_board() + 三层断言（引擎状态 / view / 日志）。
 * 用法：node tools/_real_test_B70_firer_whitelist.js
 */
const path = require('path')
const LB = require(path.join(__dirname, '_board_lib.js'))
const { R, I, d, new_board } = LB
const J = x => JSON.stringify(x)

const WEU = d.id_of('西欧')   // 6
let pass = 0, fail = 0
const ok = (m, c, e) => {
	if (c) { pass++; console.log('  ✓ ' + m) }
	else { fail++; console.log('  ✗ ' + m + (e !== undefined ? '  | ' + e : '')) }
}

/* 摆盘：目标格西欧有两支德军（一支被攻击、一支供 15346 反击），
 * 法国陆军 + 发起国陆军在西欧邻格且补给。 */
function seed(attacker) {
	const g = new_board(20261214)
	g.table['法国'] = ['15346#1']
	const axisAttacker = (I.faction_of_nation(attacker) === 'axis')
	g.active = axisAttacker ? 'Axis' : 'Allies'
	g.current_nation = attacker
	g.turn_phase = 'play'
	g.turn = 1
	for (const n of ['英国', '美国', '法国', '苏联']) {
		try { I.end_neutral(g, n, 'B70 probe') } catch (e) {}
	}
	g.location = {}; g.piece_nation = {}; g.piece_type = {}
	/* 轴心发起国打同盟目标；同盟发起国打轴心目标（都是敌对） */
	const victimNation = axisAttacker ? '英国' : '德国'
	g.location.deTarget = WEU; g.piece_nation.deTarget = victimNation; g.piece_type.deTarget = 'army'
	g.location.deTarget2 = WEU; g.piece_nation.deTarget2 = victimNation; g.piece_type.deTarget2 = 'army'
	g.location.frInit = 13; g.piece_nation.frInit = '法国'; g.piece_type.frInit = 'army'
	g.location.atkInit = 44; g.piece_nation.atkInit = attacker; g.piece_type.atkInit = 'army'
	for (const id of ['frInit', 'atkInit', 'deTarget', 'deTarget2']) I.grant_supply(g, id, g.turn)
	I.compute_supply(g)
	R.view(g, 'Allies')   // 预热（避免懒武装副作用干扰观察）
	return g
}

function frView(g) {
	return (R.view(g, 'Allies').table_status || [])
		.find(t => String(t.card).split('#')[0] === '15346') || null
}
function armed15346(g) {
	return (g.status_instant || []).find(e =>
		String(e.card_id).split('#')[0] === '15346' && e.window === 'after_ally_battle') || null
}

function runCase(attacker, expectArmed) {
	console.log('\n===== 发起国=' + attacker + '（期望' + (expectArmed ? '武装/可点' : '不武装/置灰') + '） =====')
	const g = seed(attacker)
	const r = I.do_battle(g, attacker, WEU, 'deTarget', 'land', {})
	ok(attacker + ' 战斗真实成功', !!(r && r.ok), J(r && { ok: r.ok }))
	const arm = armed15346(g)
	const fr = frView(g)
	ok('status_instant ' + (expectArmed ? '有' : '无') + ' 15346 武装',
		expectArmed ? !!arm : !arm, J(arm))
	ok('view 15346.ready=' + expectArmed, !!fr && fr.ready === expectArmed,
		fr && ('ready=' + fr.ready + ' reason=' + fr.ready_reason))
}

console.log('B70 验收 —— 15346 发起国白名单 [英国, 美国]')
console.log('配置 firer=' + J(I.STATUS_EFFECTS ? I.STATUS_EFFECTS['15346'].trigger.firer : '见 rules.js STATUS_EFFECTS'))

/* 正向：英/美发起 → 武装 + ready */
runCase('英国', true)
runCase('美国', true)
/* 反向：法国自己 / 苏联 / 意大利 / 日本发起 → 不武装 + 置灰 */
runCase('法国', false)
runCase('苏联', false)
runCase('意大利', false)
runCase('日本', false)

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAIL / ' + pass + ' PASS'))
process.exitCode = fail ? 1 : 0
