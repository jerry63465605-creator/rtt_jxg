/*
 * 回归测试：15411《夜间运输》时点改为「出牌阶段开始时手动打出」（2026-11-29）
 *
 * 旧：armed.when='nation_turn_start'（日本回合开始时自动询问），不能主动打出。
 * 新：kind:'play_start' + CARD_TRIGGERS['15411']，与 15408《山本五十六》同款；
 *     两步交互走通用 pickUnit（event_card_needs -> need:'piece'）。
 *
 * 覆盖：
 *   A resource 阶段打不出（trigger_ready 拒绝，原因含"出牌阶段开始时"）
 *   B 出牌阶段开始时可以打出（trigger_ready ok）
 *   C query event_targets 返回 need:'piece' + 候选（客户端据此高亮部队）
 *   D 带 piece 重发 play_card -> 该部队获得本回合临时补给（supply_granted）
 *   E 场上没有日本陆/海军 -> 打出失败、牌不被吞
 *
 * 用法：node tools/_smoke_15411.js
 */
const path = require('path')
const R = require(path.join(__dirname, '..', 'rules.js'))
const I = R._internal

let fail = 0
function ok(label, cond, extra) {
	console.log((cond ? '  PASS  ' : '  FAIL  ') + label + (extra ? '  | ' + extra : ''))
	if (!cond) fail++
}

const CN_E = I.data.id_of('中国东部')

function base() {
	const g = R.setup(1)
	delete g.opening
	g.current_nation = '日本'
	g.active = 'Axis'
	g.turn_phase = 'play'
	g.turn = 1
	g.play_done = {}
	g.hands = g.hands || {}
	g.hands['日本'] = ['15411#1', '15419#1']   /* 本体 + 15419 万岁冲锋（RESPONSE）作代价 */
	g.limited_connections = I.compute_connections(g)
	return g
}

console.log('=== A. resource 阶段打不出 ===')
{
	const g = base()
	const r = I.trigger_ready(Object.assign({}, g, { turn_phase: 'resource' }), '15411#1', '日本')
	ok('拒绝', r.ok === false, JSON.stringify(r))
	ok('原因指出出牌阶段开始时', /出牌阶段开始时/.test(r.reason || ''), r.reason)
}

console.log('\n=== B. 出牌阶段开始时可以打出 ===')
{
	const g = base()
	ok('trigger_ready ok', I.trigger_ready(g, '15411#1', '日本').ok === true)
}

console.log('\n=== C. query event_targets 返回 need:piece + 候选 ===')
{
	const g = base()
	for (const p in g.location) if (g.location[p] === CN_E) delete g.location[p]
	g.location['jp1'] = CN_E; g.piece_nation['jp1'] = '日本'; g.piece_type['jp1'] = 'army'
	I.refresh(g)
	const tg = R.query(g, 'Axis', 'event_targets', { card: '15411#1' })
	ok('need=piece', !!tg && tg.need === 'piece', JSON.stringify(tg).slice(0, 160))
	ok('候选含 jp1', !!(tg && (tg.candidates || []).some(c => c.id === 'jp1')))
}

console.log('\n=== D. 带 piece 打出 -> 本回合临时补给 ===')
{
	const g = base()
	for (const p in g.location) if (g.location[p] === CN_E) delete g.location[p]
	g.location['jp1'] = CN_E; g.piece_nation['jp1'] = '日本'; g.piece_type['jp1'] = 'army'
	I.refresh(g)
	const r = R.action(g, 'Axis', 'play_card', { card: '15411#1', piece: 'jp1' })
	ok('已生效（日志）', r.log.some(l => /夜间运输/.test(l) && /总是处于补给状态/.test(l)),
		JSON.stringify(r.log.slice(-2)))
	ok('supply_granted 记录=本回合', (r.supply_granted || {})['jp1'] === r.turn,
		JSON.stringify(r.supply_granted))
	ok('手牌已清空（本体+代价各 1 张）', (r.hands['日本'] || []).length === 0,
		JSON.stringify(r.hands['日本']))
}

console.log('\n=== E. 场上无日本陆/海军 -> 空候选（客户端提示无合法目标） ===')
{
	const g = base()
	for (const p in g.location) {
		if (g.piece_nation[p] === '日本' &&
			(g.piece_type[p] === 'army' || g.piece_type[p] === 'navy')) delete g.location[p]
	}
	I.refresh(g)
	const tg = R.query(g, 'Axis', 'event_targets', { card: '15411#1' })
	ok('need=piece 且候选为空', !!tg && tg.need === 'piece' && (tg.candidates || []).length === 0,
		JSON.stringify(tg))
	const r = R.action(g, 'Axis', 'play_card', { card: '15411#1' })
	ok('本体仍在手牌（没被吞）', (r.hands['日本'] || []).indexOf('15411#1') >= 0,
		JSON.stringify(r.hands['日本']))
}

console.log('\n' + (fail === 0 ? 'ALL PASS' : fail + ' FAIL'))
process.exitCode = fail ? 1 : 0
