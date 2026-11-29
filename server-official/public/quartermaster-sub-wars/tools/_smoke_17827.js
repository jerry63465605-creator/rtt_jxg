/*
 * 回归测试：15228《高速公路》/ 17827《西伯利亚大铁路》收回陆军时【不触发】「被移除」响应。
 *
 * 玩家口径（2026-11-29）：
 *   收回 = 把部队拿回手里重建，不是"被移除"，
 *   所以 17831/17832/17833 这类「苏联陆军被移除时」的响应卡不该被弹出。
 *
 * 实现：remove_piece(game, nation, piece, { no_responses: true })
 *       railroad_recall 的两处调用（陆军 + 随陆军被消灭的空军）都带上它。
 *
 * 覆盖：
 *   A 收回（no_responses）        -> response_stack 里没有 17831 帧
 *   B 对照：普通 remove_piece     -> 17831 帧照常出现（证明 filter 本身命中）
 *   C 静态：railroad_recall 两处调用都传了 no_responses
 *
 * 用法：node tools/_smoke_17827.js
 */
const fs = require('fs')
const path = require('path')
const MOD = path.resolve('server-official/public/quartermaster-sub-wars')
const rules = require(path.join(MOD, 'rules.js'))
const I = rules._internal

let fail = 0
function ok(label, cond, extra) {
	console.log((cond ? '  PASS  ' : '  FAIL  ') + label + (extra ? '  | ' + extra : ''))
	if (!cond) fail++
}

const UA = I.data.id_of('乌克兰')

function base() {
	const g = rules.setup(1)
	g.current_nation = '苏联'
	g.active = 'Allies'
	g.turn_phase = 'play'
	g.turn = g.turn || 1
	g.table_responses = g.table_responses || []
	/* 17831：苏联陆军在<乌克兰>/<莫斯科>被移除时的响应卡 */
	g.table_responses.push({
		card_id: '17831#1', card_face: '17831', nation: '苏联',
		owner_side: 'allies', name: '（17831）',
	})
	g.location['su1'] = UA
	g.piece_nation['su1'] = '苏联'
	g.piece_type['su1'] = 'army'
	g.limited_connections = I.compute_connections(g)
	return g
}
function framesFor(g, face) {
	return (g.response_stack || []).filter(f => String(f.card_id || '').split('#')[0] === face)
}

console.log('=== A. 收回（no_responses:true）-> 不弹 17831 ===')
{
	const g = base()
	I.remove_piece(g, '苏联', 'su1', { no_responses: true })
	ok('17831 未进响应栈', framesFor(g, '17831').length === 0,
		JSON.stringify((g.response_stack || []).map(f => f.card_id)))
	ok('陆军确已离开版图', g.location['su1'] == null)
}

console.log('\n=== B. 对照：普通 remove_piece -> 17831 照常出现 ===')
{
	const g = base()
	I.remove_piece(g, '苏联', 'su1')
	ok('17831 进入响应栈', framesFor(g, '17831').length === 1,
		JSON.stringify((g.response_stack || []).map(f => f.card_id)))
}

console.log('\n=== C. 静态：railroad_recall 两处调用都传 no_responses ===')
{
	const src = fs.readFileSync(path.join(MOD, 'rules.js'), 'utf8')
	const a = src.includes('remove_piece(game, who, p, { no_responses: true })')
	const b = src.includes('remove_piece(game, who, air, { no_responses: true })')
	ok('陆军收回调用带 no_responses', a)
	ok('随陆军被消灭的空军调用带 no_responses', b)
}

console.log('\n' + (fail === 0 ? 'ALL PASS' : fail + ' FAIL'))
process.exitCode = fail ? 1 : 0
