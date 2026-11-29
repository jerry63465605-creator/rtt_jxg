/*
 * 回归测试：陆军建设必须让【新部队连到脚下以外的补给源】（2026-11-29 玩家口径）。
 *
 * 规则原话：「当地不是补给源，该新建部队也应该有补给，才允许建设」。
 * 旧实现判「邻接处于补给状态的同国部队」，与"新部队是否真的补给"不等价：
 *   · 夏威夷（data.supply=true 的孤岛）旁边只要有补给海军就放行；
 *   · 加拿大/拉丁美洲/新西兰 靠邻接海军放行，但陆军链只接受陆军续接。
 *
 * 现实现：can_build_at 临时放 probe 陆军 + compute_supply({ignore_root_space: 该格})，
 * 把这格自己的源摘掉，仍 in_supply 才允许建设；大本营走独立分支不受影响。
 *
 * 覆盖：
 *   A 夏威夷：脚下是补给点、周围只有补给海军 -> 拒绝
 *   B 加拿大：非补给点、只邻接补给海军 -> 拒绝
 *   C 东欧：邻接大本营的补给陆军 -> 通过（链式补给）
 *   D 本国大本营（空）-> 通过
 *   E 巴尔干：唯一的邻接陆军本身断补 -> 拒绝
 *
 * 用法：node tools/_smoke_build_supply.js
 */
const path = require('path')
const R = require(path.join(__dirname, '..', 'rules.js'))
const I = R._internal

let fail = 0
function ok(label, cond, extra) {
	console.log((cond ? '  PASS  ' : '  FAIL  ') + label + (extra ? '  | ' + extra : ''))
	if (!cond) fail++
}

const HW = I.data.id_of('夏威夷')
const CAN = I.data.id_of('加拿大')
const EAST = I.data.id_of('东欧')
const BAL = I.data.id_of('巴尔干')
const GER = I.data.id_of('德国')
const E_PAC = I.data.id_of('东太平洋')

function base() {
	const g = R.setup(1)
	delete g.opening
	g.current_nation = '德国'
	g.active = 'Axis'
	g.turn_phase = 'play'
	g.turn = 1
	g.limited_connections = I.compute_connections(g)
	return g
}
function clearAll(g) {
	for (const p of Object.keys(g.location)) {
		delete g.location[p]; delete g.piece_nation[p]; delete g.piece_type[p]
	}
}
function put(g, pid, nation, type, space) {
	g.location[pid] = space
	g.piece_nation[pid] = nation
	g.piece_type[pid] = type
}

console.log('=== A. 夏威夷：只有脚下补给点 + 邻接补给海军 -> 拒绝 ===')
{
	const g = base(); clearAll(g)
	put(g, 'jp_n', '日本', 'navy', E_PAC)
	I.grant_supply(g, 'jp_n', g.turn)          /* 海军本身补给中（但不是源） */
	I.refresh(g)
	const r = I.can_build_at(g, '日本', HW, 'army')
	ok('拒绝', r.ok === false, JSON.stringify(r))
	ok('原因提到"本格以外的补给源"', /本格以外/.test(r.reason || ''), r.reason)
}

console.log('\n=== B. 加拿大：非补给点，只邻接补给海军 -> 拒绝 ===')
{
	const g = base(); clearAll(g)
	put(g, 'jp_n', '日本', 'navy', E_PAC)
	I.grant_supply(g, 'jp_n', g.turn)
	I.refresh(g)
	const r = I.can_build_at(g, '日本', CAN, 'army')
	ok('拒绝', r.ok === false, JSON.stringify(r))
}

console.log('\n=== C. 东欧：邻接大本营的补给陆军 -> 通过 ===')
{
	const g = base(); clearAll(g)
	put(g, 'de1', '德国', 'army', GER)          /* 大本营，自带补给 */
	I.refresh(g)
	const r = I.can_build_at(g, '德国', EAST, 'army')
	ok('通过', r.ok === true, JSON.stringify(r))
}

console.log('\n=== D. 空的大本营 -> 通过 ===')
{
	const g = base(); clearAll(g)
	I.refresh(g)
	const r = I.can_build_at(g, '德国', GER, 'army')
	ok('通过', r.ok === true, JSON.stringify(r))
}

console.log('\n=== E. 巴尔干：唯一邻接陆军断补 -> 拒绝 ===')
{
	const g = base(); clearAll(g)
	put(g, 'de1', '德国', 'army', EAST)         /* 东欧非补给点、邻接的大本营为空 -> 断补 */
	I.refresh(g)
	const sup = I.compute_supply(g)
	ok('前置：东欧那支确实断补', !(sup.in_supply || {})['de1'], JSON.stringify(sup.sources && sup.sources['de1']))
	const r = I.can_build_at(g, '德国', BAL, 'army')
	ok('拒绝', r.ok === false, JSON.stringify(r))
}

console.log('\n' + (fail === 0 ? 'ALL PASS' : fail + ' FAIL'))
process.exitCode = fail ? 1 : 0
