/*
 * 【B73】17900《八月风暴》让权回归：newPiece 同源 + played 置位。
 *
 * 改前 RED（B61 watch:true 暴露的两处回归）：
 *   ① 第一步征召后 newPiece 存进 kind:'special' 窗口（不存在），off.arg.newPiece 丢失
 *      -> 第二步重跑第一步报「中国东北已有本国部队」，陆战永远打不出；
 *   ② refresh_armed_window 只在 kind==='special' 置 pd.played=true，17900 走 generic
 *      -> played 恒 false，finish_armed_delegate 永远报「当前没有待结束的让权委托」，
 *         current_nation 永久停在苏联。
 *
 * 用法：node tools/_real_test_B73_augstorm_delegate.js
 */
const path = require('path')
const fs = require('fs')
const MOD = path.join(__dirname, '..', 'server-official', 'public', 'quartermaster-sub-wars')
const R = require(path.join(MOD, 'rules.js'))
const I = R._internal
const D = require(path.join(MOD, 'data.js')).data
const J = x => JSON.stringify(x)
const SRC = fs.readFileSync(path.join(MOD, 'rules.js'), 'utf8')

let pass = 0, fail = 0
const ok = (m, c, extra) => {
	if (c) { pass++; console.log('  ✓ ' + m) }
	else { fail++; console.log('  ✗ ' + m + (extra !== undefined ? '  | ' + extra : '')) }
}

const NE = D.id_of('中国东北')
const CE = D.id_of('中国东部')

function seed() {
	const g = R.setup(20261217, 'Standard')
	let q = 0
	while (g.opening && q++ < 15) {
		const c = g.current_nation
		R.action(g, g.active, 'opening_discard', { cards: (g.hands[c] || []).slice(0, 3) })
	}
	g.location = {}; g.piece_nation = {}; g.piece_type = {}
	g.active = 'Allies'
	g.current_nation = '英国'          // 归还目标：英国攻击 -> 让权苏联 -> 应归还英国
	g.turn_phase = 'play'
	g.turn = g.turn || 1
	g.table['苏联'] = []
	g.hands['苏联'] = ['17900#s1', '17800#b1', '15101#h2']
	g.hands['英国'] = []
	g.hands['日本'] = []
	// 英国攻击方（<中国>与<中国东北>相邻），中国东北守军（被攻击）
	g.location.atk = D.id_of('中国'); g.piece_nation.atk = '英国'; g.piece_type.atk = 'army'
	g.location.def = NE; g.piece_nation.def = '中国'; g.piece_type.def = 'army'
	// 第二步目标<中国东部>：日本陆军 + 日本空军（触发飞机代受路径）
	g.location.jpCe = CE; g.piece_nation.jpCe = '日本'; g.piece_type.jpCe = 'army'
	g.location.jpAir = CE; g.piece_nation.jpAir = '日本'; g.piece_type.jpAir = 'air'
	// 苏联补给链（保证征召的苏军处于补给、能发起陆战）
	g.location.suSib = D.id_of('西伯利亚'); g.piece_nation.suSib = '苏联'; g.piece_type.suSib = 'army'
	g.location.suVl = D.id_of('海参崴'); g.piece_nation.suVl = '苏联'; g.piece_type.suVl = 'army'
	I.grant_supply(g, 'atk', g.turn)
	I.compute_supply(g)
	// 友方（英国）攻击中国东北 -> 武装 17900 + 让权苏联
	I.arm_after_battle_status(g, '英国', 'land', NE, {})
	I.refresh(g)
	return g
}

function win17900(g) {
	return (g.armed_offers || []).find(w =>
		(w.cards || []).some(c => String(c.card_id || '').indexOf('17900') === 0))
}

console.log('=== A. 第一步：征召苏军，newPiece 必须落进当前窗口 arg（同源） ===')
let gA = seed()
ok('A0 有 17900 窗口', !!win17900(gA), J((gA.armed_offers || []).map(w => w.kind)))
ok('A0 已让权苏联', !!(gA.pending_armed_delegate && gA.pending_armed_delegate.nation === '苏联'))
{
	const card = (gA.hands['苏联'] || []).find(x => String(x).indexOf('17900') === 0)
	const drop = (gA.hands['苏联'] || []).find(x => String(x).indexOf('17800') === 0)
	const n = (gA.log || []).length
	R.action(gA, 'Allies', 'use_armed_offer', { card, drop: [drop] })
	I.refresh(gA)
	console.log('   第一步 log: ' + J((gA.log || []).slice(n, n + 4)))
	const w = win17900(gA)
	ok('★★ A1 newPiece 存进当前 17900 窗口 arg（改前丢失=undefined）',
		!!(w && w.arg && w.arg.newPiece != null), J(w && w.arg))
	ok('A1 征召的苏军确实在中国东北',
		Object.keys(gA.location).some(p => gA.piece_nation[p] === '苏联' &&
			gA.piece_type[p] === 'army' && gA.location[p] === NE))
	ok('A1 窗口处于 need:space 待选目标', !!(w && w.pending && w.pending.need === 'space'))
}

console.log('\n=== B. 第二步：选<中国东部>发起陆战（不再重跑征召） ===')
{
	/* 补补给：征召的新苏军是运行时 id，显式补给后才能发起陆战（隔离让权链测试） */
	const newSu = Object.keys(gA.location).find(p =>
		gA.piece_nation[p] === '苏联' && gA.piece_type[p] === 'army' && gA.location[p] === NE)
	if (newSu) { I.grant_supply(gA, newSu, gA.turn || 1); I.compute_supply(gA) }
	const card = (gA.hands['苏联'] || []).find(x => String(x).indexOf('17900') === 0)
	const n = (gA.log || []).length
	R.action(gA, 'Allies', 'use_armed_offer', { card: card || '17900#s1', space: CE })
	I.refresh(gA)
	console.log('   第二步 log: ' + J((gA.log || []).slice(n, n + 6)))
	ok('★★ B1 不再是「中国东北已有本国部队」（改前重跑第一步）',
		!(gA.log || []).slice(n).some(s => /已有本国部队/.test(s)),
		J((gA.log || []).slice(n).filter(s => /八月风暴|征召/.test(s))))
	ok('★★ B2 17900 卡已离手（发动成功）',
		!(gA.hands['苏联'] || []).some(x => String(x).indexOf('17900') === 0),
		J(gA.hands['苏联']))
	ok('★ B3 打出了八月风暴陆战日志',
		(gA.log || []).slice(n).some(s => /八月风暴/.test(s) && /发起1次陆战/.test(s)))
}

console.log('\n=== C. played 置位 + 让权归还（改前 played 恒 false） ===')
{
	ok('★★ C1 pd.played = true（改前 undefined/false）',
		!!(gA.pending_armed_delegate && gA.pending_armed_delegate.played),
		J(gA.pending_armed_delegate))
	/* 先把可能挂起的飞机代受答掉，才能 finish */
	if (gA.pending_battle) {
		R.action(gA, 'Axis', 'resolve_battle', { declined: true, retreat: null })
		I.refresh(gA)
	}
	const n = (gA.log || []).length
	R.action(gA, 'Allies', 'finish_armed_delegate', {})
	I.refresh(gA)
	console.log('   finish log: ' + J((gA.log || []).slice(n, n + 3)))
	ok('★★ C2 finish 不再报「没有待结束的让权委托」',
		!(gA.log || []).slice(n).some(s => /没有待结束的让权委托/.test(s)),
		J((gA.log || []).slice(n)))
	ok('★★ C3 current_nation 归还英国', gA.current_nation === '英国', J(gA.current_nation))
	ok('C4 让权状态已清', !gA.pending_armed_delegate)
}

console.log('\n=== D. 静态守卫 ===')
{
	ok('★ D1 17900.run 不再 find kind===special 存 newPiece',
		(() => {
			const i = SRC.indexOf("'17900': {")
			const seg = SRC.slice(i, i + 2600).replace(/\/\*[\s\S]*?\*\//g, '')
			return !/kind === 'special'/.test(seg)
		})())
	ok('★ D2 refresh_armed_window 不再仅按 special 置 played',
		(() => {
			const i = SRC.indexOf('function refresh_armed_window')
			const seg = SRC.slice(i, i + 900).replace(/\/\*[\s\S]*?\*\//g, '')
			return !/win\.kind === 'special' && game\.pending_armed_delegate/.test(seg)
		})())
}

console.log('\n' + (fail === 0 ? 'ALL PASS（' + pass + ' 项）' : 'FAIL ' + fail + ' 项 / PASS ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
