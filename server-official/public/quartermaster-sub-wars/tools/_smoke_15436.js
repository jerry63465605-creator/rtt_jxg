/*
 * 回归测试：15436《战舰修理》只对【补给状态】的日本海军生效。
 *
 * 玩家口径（2026-11-29）：卡面写「【补给状态】的日本海军被移除时」，
 * 因此断补的海军被移除时【不能】救回来。
 *
 * 判据来自 ctx.was_supplied —— 各移除点（断补 / 经济战 / eliminate / 战斗 / 抵消）
 * 都在删除 location 之前用 compute_supply().in_supply 算好并写进 ctx。
 *
 * 覆盖：
 *   A 补给状态（was_supplied:true）  -> 出现 15436 帧，发动后海军回到版图并受保护
 *   B 断补    （was_supplied:false） -> 不出现 15436 帧（卡不触发）
 *   C 非日本海军 / 非海军            -> 不出现 15436 帧
 *
 * 用法：node tools/_smoke_15436.js
 */
const path = require('path')
const MOD = path.resolve('server-official/public/quartermaster-sub-wars')
const rules = require(path.join(MOD, 'rules.js'))
const I = rules._internal

let fail = 0
function ok(label, cond, extra) {
	console.log((cond ? '  PASS  ' : '  FAIL  ') + label + (extra ? '  | ' + extra : ''))
	if (!cond) fail++
}

const SEA = I.data.id_of('南海')

function base() {
	const g = rules.setup(1)
	g.current_nation = '日本'
	g.active = 'Axis'
	g.turn_phase = 'play'
	g.turn = g.turn || 1
	g.table_responses = g.table_responses || []
	g.table_responses.push({
		card_id: '15436#1', card_face: '15436', nation: '日本',
		owner_side: 'axis', name: '战舰修理',
	})
	return g
}

/* 模拟"某支日本海军被移除"：先从版图删掉，再按真实 ctx 形状派发 piece_removed */
function simulateRemoved(g, opt) {
	const pid = opt.pid || 'jp_n1'
	g.location[pid] = opt.space
	g.piece_nation[pid] = '日本'
	g.piece_type[pid] = opt.type || 'navy'
	delete g.location[pid]
	const ctx = {
		nation: '日本', piece: pid, piece_id: pid,
		piece_nation: opt.nation || '日本', piece_type: opt.type || 'navy',
		space: opt.space, reason: 'piece_removed',
		was_supplied: opt.was_supplied,
	}
	I.request_responses(g, 'piece_removed', ctx, false)
	return ctx
}

function framesFor(g, face) {
	return (g.response_stack || []).filter(f => String(f.card_id || '').split('#')[0] === face)
}

console.log('=== A. 补给状态的日本海军被移除 -> 可触发 ===')
{
	const g = base()
	simulateRemoved(g, { space: SEA, was_supplied: true })
	ok('出现《战舰修理》帧', framesFor(g, '15436').length === 1,
		JSON.stringify((g.response_stack || []).map(f => f.card_id)))
	const r = rules.action(g, 'Axis', 'trigger_response', {})
	ok('发动后海军回到版图', r.location['jp_n1'] === SEA,
		'loc=' + r.location['jp_n1'] + ' log=' + JSON.stringify(r.log.slice(-2)))
	ok('并登记本回合保护', r.log.some(l => /该日本海军本回合不会被移除/.test(l)),
		JSON.stringify(r.log.slice(-1)))
}

console.log('\n=== B. 断补（was_supplied:false）的日本海军被移除 -> 不触发 ===')
{
	const g = base()
	simulateRemoved(g, { space: SEA, was_supplied: false })
	ok('没有《战舰修理》帧', framesFor(g, '15436').length === 0,
		JSON.stringify((g.response_stack || []).map(f => f.card_id)))
}

console.log('\n=== C. 其它兵种 / 他国海军 -> 不触发 ===')
{
	const g = base()
	simulateRemoved(g, { pid: 'jp_a1', space: SEA, type: 'air', was_supplied: true })
	ok('日本空军被移除不触发', framesFor(g, '15436').length === 0)
}
{
	const g = base()
	simulateRemoved(g, { pid: 'uk_n1', space: SEA, nation: '英国', was_supplied: true })
	ok('英国海军被移除不触发', framesFor(g, '15436').length === 0)
}

console.log('\n' + (fail === 0 ? 'ALL PASS' : fail + ' FAIL'))
process.exitCode = fail ? 1 : 0
