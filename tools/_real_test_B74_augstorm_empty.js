/*
 * 【B74】17900《八月风暴》续集：周边无敌军放宽可空打 + 修 skip 白嫖征召
 *
 * 改前 RED（两处缺陷）：
 *   ① 候选只认「敌占陆地」（pieces_on 有敌方棋子）——纯空地不进候选。
 *      周边全空/纯友军时 cands 空，但 recruit_piece 已在前面执行 ->
 *      白嫖一支苏军落地、代价未付、委托残留 played=false。
 *   ② 即便有「仅敌空军」格，旧判据把它当敌占（其实是空打），口径不一致。
 *
 * 改后 GREEN：候选=相邻陆地且（无棋子 或 有敌方棋子），排除纯友军格；
 *   候选判定移到征召之前，无候选不征召；第二步 do_battle(...,null,'land') 空打成立。
 *
 * 用法：node tools/_real_test_B74_augstorm_empty.js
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

const NE = D.id_of('中国东北')       // 21
const W = D.id_of('中国西部')        // 19 空地候选
const M = D.id_of('蒙古')            // 20 友军锚点（排除）
const E = D.id_of('中国东部')        // 22 空地 / 仅敌空军候选
const VL = D.id_of('海参崴')         // 24 友军锚点（排除）

/* layout: {19:'empty'|'jp_air'|'su_army', 20:'su_army', 22:..., 24:'su_army'} */
function seed(layout) {
	const g = R.setup(20261218, 'Standard')
	let q = 0
	while (g.opening && q++ < 15) {
		const c = g.current_nation
		R.action(g, g.active, 'opening_discard', { cards: (g.hands[c] || []).slice(0, 3) })
	}
	g.location = {}; g.piece_nation = {}; g.piece_type = {}
	g.active = 'Allies'; g.current_nation = '英国'; g.turn_phase = 'play'; g.turn = g.turn || 1
	g.table['苏联'] = []
	g.hands['苏联'] = ['17900#s1', '17800#b1', '15101#h2']
	g.hands['英国'] = []; g.hands['日本'] = []
	// 攻击方英国（中国）+ 中国东北守军（中国）——触发「友方攻击后」武装 17900
	g.location.atk = D.id_of('中国'); g.piece_nation.atk = '英国'; g.piece_type.atk = 'army'
	g.location.def = NE; g.piece_nation.def = '中国'; g.piece_type.def = 'army'
	// 相邻格按 layout 摆子
	let k = 0
	for (const sp of [W, M, E, VL]) {
		const v = layout[sp] || 'empty'
		if (v === 'empty') continue
		const id = 'nb' + (++k)
		g.location[id] = sp
		g.piece_nation[id] = (v === 'jp_air' ? '日本' : '苏联')
		g.piece_type[id] = (v === 'jp_air' ? 'air' : 'army')
	}
	I.arm_after_battle_status(g, '英国', 'land', NE, {})
	I.refresh(g)
	return g
}

function win17900(g) {
	return (g.armed_offers || []).find(w =>
		(w.cards || []).some(c => String(c.card_id || '').indexOf('17900') === 0))
}
function suArmiesAt(g, sp) {
	return Object.keys(g.location).filter(p =>
		g.piece_nation[p] === '苏联' && g.piece_type[p] === 'army' && g.location[p] === sp)
}
function firstStep(g) {
	const card = (g.hands['苏联'] || []).find(x => String(x).indexOf('17900') === 0)
	const drop = (g.hands['苏联'] || []).find(x => String(x).indexOf('17800') === 0)
	const n = (g.log || []).length
	R.action(g, 'Allies', 'use_armed_offer', { card, drop: [drop] })
	I.refresh(g)
	return (g.log || []).slice(n)
}

console.log('=== A. 周边纯空地：候选应含空地、排除纯友军格、第二步空打成功 ===')
let gA = seed({ [W]: 'empty', [M]: 'su_army', [E]: 'empty', [VL]: 'su_army' })
ok('A0 有 17900 窗口', !!win17900(gA), J((gA.armed_offers || []).map(w => w.kind)))
ok('A0 已让权苏联', !!(gA.pending_armed_delegate && gA.pending_armed_delegate.nation === '苏联'))
let logA1 = firstStep(gA)
console.log('   第一步 log: ' + J(logA1))
{
	const w = win17900(gA)
	ok('★★ A1 第一步进入 need:space（改前 cands 空直接 skip，无 pending）',
		!!(w && w.pending && w.pending.need === 'space'), J(w && w.pending))
	const cands = (w && w.pending && w.pending.candidates) || []
	ok('★★ A2 候选含纯空地 19/22（改前只认敌占格，不含）',
		cands.indexOf(W) >= 0 && cands.indexOf(E) >= 0, J(cands))
	ok('★★ A3 候选排除纯友军占领格 20/24（玩家口径）',
		cands.indexOf(M) < 0 && cands.indexOf(VL) < 0, J(cands))
	ok('A4 第一步征召的苏军在 NE', suArmiesAt(gA, NE).length >= 1, J(suArmiesAt(gA, NE)))
}
{
	const newSu = suArmiesAt(gA, NE)[0]
	if (newSu) { I.grant_supply(gA, newSu, gA.turn || 1); I.compute_supply(gA) }
	const card = (gA.hands['苏联'] || []).find(x => String(x).indexOf('17900') === 0)
	const n = (gA.log || []).length
	R.action(gA, 'Allies', 'use_armed_offer', { card: card || '17900#s1', space: W })
	I.refresh(gA)
	const log = (gA.log || []).slice(n)
	console.log('   第二步 log: ' + J(log))
	ok('★★ A5 空地空打后卡离手',
		!(gA.hands['苏联'] || []).some(x => String(x).indexOf('17900') === 0), J(gA.hands['苏联']))
	ok('★★ A6 打出「发起1次陆战」日志',
		log.some(s => /八月风暴/.test(s) && /发起1次陆战/.test(s)), J(log.filter(s => /八月风暴|陆战/.test(s))))
	ok('A7 last_battle 记录 target=19 / kind=land',
		!!(gA.last_battle && gA.last_battle.space === W && gA.last_battle.kind === 'land'), J(gA.last_battle))
}

console.log('\n=== B. 仅敌空军格：候选可纳入且空打成立（口径一致） ===')
let gB = seed({ [W]: 'empty', [M]: 'su_army', [E]: 'jp_air', [VL]: 'su_army' })
{
	const l = firstStep(gB)
	const w = win17900(gB)
	const cands = (w && w.pending && w.pending.candidates) || []
	ok('B1 候选含「仅敌空军」格 22', cands.indexOf(E) >= 0, J(cands) + ' | ' + J(l.slice(-3)))
	const newSu = suArmiesAt(gB, NE)[0]
	if (newSu) { I.grant_supply(gB, newSu, gB.turn || 1); I.compute_supply(gB) }
	const card = (gB.hands['苏联'] || []).find(x => String(x).indexOf('17900') === 0)
	const n = (gB.log || []).length
	R.action(gB, 'Allies', 'use_armed_offer', { card: card || '17900#s1', space: E })
	I.refresh(gB)
	const log = (gB.log || []).slice(n)
	ok('B2 仅敌空军格空打后卡离手（不因「有敌子」被误判为需指定目标）',
		!(gB.hands['苏联'] || []).some(x => String(x).indexOf('17900') === 0), J(log.slice(-4)))
}

console.log('\n=== C. 周边无候选：不征召、不白嫖、委托可收尾 ===')
let gC = seed({ [W]: 'su_army', [M]: 'su_army', [E]: 'su_army', [VL]: 'su_army' })
const beforeC = suArmiesAt(gC, NE).length
{
	const log = firstStep(gC)
	console.log('   第一步 log: ' + J(log))
	ok('★★ C1 无候选时不在 NE 白嫖征召苏军（改前先征召再 skip，NE +1）',
		suArmiesAt(gC, NE).length === beforeC,
		'before=' + beforeC + ' after=' + suArmiesAt(gC, NE).length + ' | ' + J(log))
	ok('C2 卡仍在手（skip 不消耗）',
		(gC.hands['苏联'] || []).some(x => String(x).indexOf('17900') === 0), J(gC.hands['苏联']))
}

console.log('\n=== D. 静态守卫 ===')
{
	const i = SRC.indexOf("'17900': {")
	const seg = SRC.slice(i, i + 3200).replace(/\/\*[\s\S]*?\*\//g, '')
	const iCand = seg.indexOf('const cands')
	const iRecruit = seg.indexOf('recruit_piece(game')
	ok('★ D1 候选判定在征召之前（无候选则不征召）',
		iCandsCheckBefore(seg), 'iCand=' + iCand + ' iRecruit=' + iRecruit)
	ok('★ D2 候选判据含「无棋子空地」(length === 0)', /pieces_on\(game,\s*i\)\.length\s*===\s*0/.test(seg))
	ok('★ D3 候选仍只取陆地格', /terrain\s*!==\s*'land'/.test(seg))
}
function iCandsCheckBefore(seg) {
	const a = seg.indexOf('!cands.length')
	const b = seg.indexOf('recruit_piece(game')
	return a >= 0 && b >= 0 && a < b
}

console.log('\n' + (fail === 0 ? 'ALL PASS（' + pass + ' 项）' : 'FAIL ' + fail + ' 项 / PASS ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
