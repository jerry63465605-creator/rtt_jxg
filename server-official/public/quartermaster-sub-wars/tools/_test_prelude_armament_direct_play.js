/*
 * 前奏军备卡（ARMAMENT）直接打出必须「暗置到响应区」。
 * 覆盖：prelude_play_hand / prelude_play_top 两条直接路径、
 *       前奏结束进入正式局后 table_responses / view 仍可见、
 *       非军备卡仍走原弃牌+结算路径。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))

let pass = 0, fail = 0
function ok(c, name, extra) {
	if (c) { pass++; console.log('   PASS  ' + name) }
	else { fail++; console.log('   FAIL  ' + name + (extra ? '  | ' + extra : '')) }
}

function fresh(nation) {
	const side = (nation === '英国' || nation === '美国' || nation === '苏联') ? 'Allies' : 'Axis'
	let g = rules.setup(20261127, 'Episode 2', { preludeOnly: nation })
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = nation
	g.prelude.turn_phase = 'action'
	g.prelude.pending = null
	g.prelude.hands[nation] = []
	g.prelude.decks[nation] = []
	g.prelude.discard[nation] = []
	g.prelude.played[nation] = []
	g.prelude.placed = []
	g.prelude.play_done[nation] = false
	g.table_responses = []
	g.current_nation = nation
	g.active = side
	return g
}

console.log('=== 1) 手牌直接打出军备卡：入响应区，不进弃牌/played ===')
{
	let g = fresh('德国')
	g.prelude.hands['德国'] = ['14924'] // 曼施坦因 ARMAMENT
	g.prelude.decks['德国'] = ['14900', '14900', '14900'] // 留牌堆，避免行动后牌空直接结束前奏
	const playedBefore = g.prelude.stats.played
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '14924' })
	const tr = (g.table_responses || []).find(r => r.card_id === '14924')
	ok(!!tr, 'table_responses 出现 14924', JSON.stringify(g.table_responses))
	ok(tr && tr.owner_side === 'axis' && tr.nation === '德国',
		'owner_side=axis / nation=德国', JSON.stringify(tr))
	ok((g.prelude.placed || []).some(p =>
		p.card_id === '14924' && p.nation === '德国' && p.kind === 'response'),
		'P.placed 记 response', JSON.stringify(g.prelude.placed))
	ok((g.prelude.discard['德国'] || []).indexOf('14924') < 0,
		'14924 不在前奏弃牌堆', JSON.stringify(g.prelude.discard['德国']))
	ok((g.prelude.played['德国'] || []).indexOf('14924') < 0,
		'14924 不写 P.played', JSON.stringify(g.prelude.played['德国']))
	ok((g.prelude.hands['德国'] || []).indexOf('14924') < 0, '14924 已离手')
	ok(g.prelude.stats.played === playedBefore + 1, 'stats.played +1')
	ok(!(g.log || []).some(l => String(l).includes('效果未实装')),
		'不再记「效果未实装」')
	ok((g.log || []).some(l => String(l).includes('曼施坦因') &&
		String(l).includes('暗置于桌面')), '暗置日志存在')
	const v = rules.view(g, 'Axis')
	ok((v.table_responses || []).some(c =>
		c.card_id === '14924' && c.type === 'ARMAMENT' && c.owner_side === 'axis'),
		'view(Axis).table_responses 暴露己方军备卡', JSON.stringify(v.table_responses))
}

console.log('')
console.log('=== 2) 牌堆顶直接打出军备卡：入响应区 ===')
{
	let g = fresh('德国')
	g.prelude.decks['德国'] = ['14924', '14900']
	const playedBefore = g.prelude.stats.played
	g = rules.action(g, 'Axis', 'prelude_play_top', {})
	const tr = (g.table_responses || []).find(r => r.card_id === '14924')
	ok(!!tr, 'table_responses 出现 14924', JSON.stringify(g.table_responses))
	ok(tr && tr.owner_side === 'axis' && tr.nation === '德国',
		'owner_side=axis / nation=德国', JSON.stringify(tr))
	ok((g.prelude.placed || []).some(p =>
		p.card_id === '14924' && p.kind === 'response'),
		'P.placed 记 response', JSON.stringify(g.prelude.placed))
	ok((g.prelude.discard['德国'] || []).indexOf('14924') < 0,
		'14924 不在前奏弃牌堆', JSON.stringify(g.prelude.discard['德国']))
	ok((g.prelude.decks['德国'] || []).indexOf('14924') < 0 &&
		(g.prelude.hands['德国'] || []).indexOf('14900') >= 0,
		'14924 已离堆，余牌 14900 正常进入卡牌阶段摸牌',
		JSON.stringify({ deck: g.prelude.decks['德国'], hand: g.prelude.hands['德国'] }))
	ok(g.prelude.stats.played === playedBefore + 1, 'stats.played +1')
	ok(!(g.log || []).some(l => String(l).includes('效果未实装')),
		'不再记「效果未实装」')
}

console.log('')
console.log('=== 3) 暗置后前奏结束（紧张度10）：正式局仍保留在 table_responses ===')
{
	let g = fresh('德国')
	g.prelude.hands['德国'] = ['14924']
	g.prelude.tension = 10
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '14924' })
	ok(!!g.prelude && g.prelude.ended === true, '前奏已结束', g.prelude && g.prelude.end_reason)
	ok((g.table_responses || []).some(r => r.card_id === '14924'),
		'结束前奏后 table_responses 仍保留 14924', JSON.stringify(g.table_responses))
	ok((g.prelude.hands && Object.keys(g.prelude.hands).length === 0) ||
		(g.prelude.placed || []).length === 0,
		'前奏状态已清空/收尾', JSON.stringify(g.prelude.placed))
	const v = rules.view(g, 'Axis')
	ok((v.table_responses || []).some(c =>
		c.card_id === '14924' && c.name === '曼施坦因'),
		'正式局 view 仍能看到 14924', JSON.stringify(v.table_responses))
}

console.log('')
console.log('=== 4) 非军备卡回归：仍进弃牌/played 并结算 ===')
{
	let g = fresh('德国')
	g.prelude.hands['德国'] = ['18301'] // 不信任动议案 PRELUDE
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '18301' })
	ok((g.prelude.discard['德国'] || []).indexOf('18301') >= 0,
		'18301 进入前奏弃牌堆', JSON.stringify(g.prelude.discard['德国']))
	ok((g.prelude.played['德国'] || []).indexOf('18301') >= 0,
		'18301 写入 P.played', JSON.stringify(g.prelude.played['德国']))
	ok(!!g.prelude.resolving && g.prelude.resolving.cardId === '18301',
		'18301 正常进入结算', JSON.stringify(g.prelude.resolving && g.prelude.resolving.stage))
	ok((g.table_responses || []).every(r => r.card_id !== '18301'),
		'18301 不被放进响应区', JSON.stringify(g.table_responses))

	g = fresh('德国')
	g.prelude.decks['德国'] = ['18301']
	g = rules.action(g, 'Axis', 'prelude_play_top', {})
	ok((g.prelude.discard['德国'] || []).indexOf('18301') >= 0,
		'牌堆顶 18301 进入前奏弃牌堆', JSON.stringify(g.prelude.discard['德国']))
	ok(!!g.prelude.resolving && g.prelude.resolving.cardId === '18301',
		'牌堆顶 18301 正常进入结算', JSON.stringify(g.prelude.resolving && g.prelude.resolving.stage))
	ok((g.table_responses || []).every(r => r.card_id !== '18301'),
		'牌堆顶 18301 不被放进响应区', JSON.stringify(g.table_responses))
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
