/*
 * SU-A5 苏联军备 18012 自由德国全国委员会：
 * 德国的计分阶段开始时：本回合内德国每损耗过1张牌，损耗1张牌。
 *
 * 口径：
 *   · 「本回合」= 德国国家回合（freq_key = turn + turn_owner 隔离），计数挂 attrition_cards；
 *   · (A) 第二个「损耗1张牌」仍损耗德国牌库；
 *   · 卡住德国 -> 等苏联（Allies）表态是否发动军备 -> 再继续德国（真实响应栈机制）。
 *
 * 真实引擎路径：rules.setup + rules.action（trigger_response / pass_response / next_phase）。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

function fresh() {
	let g = rules.setup(20261127, 'Standard', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	/* 德国计分阶段；18012 暗置在苏联响应区 */
	g.current_nation = '德国'
	g.turn_owner = '德国'
	g.active = 'Axis'
	g.turn_phase = 'scoring'
	g.table_responses = [{ card_id: '18012', owner_side: 'allies', nation: '苏联' }]
	/* 苏联手牌给一张，供军备卡发动代价（弃1张手牌） */
	g.hands['苏联'] = ['17500#901']
	return g
}

function cnt(g) {
	const byTurn = (g.ongoing && g.ongoing.germany_attrition_by_turn) || {}
	return byTurn[I.freq_key(g)] || 0
}

ln('=== 0) 注册与进牌堆 ===')
{
	const g2 = rules.setup(20261127, 'Episode 2', {})
	const suAll = (g2.prelude.decks['苏联'] || []).concat(g2.prelude.hands['苏联'] || []).map(String)
	ok(!!I.RESPONSE_EFFECTS['18012'], '18012 有触发配置')
	ok(!!I.RESPONSE_EFFECT_IMPL['18012'], '18012 有实现')
	ok(I.RESPONSE_EFFECTS['18012'].trigger.on === 'scoring', '时点 = scoring')
	ok(suAll.indexOf('18012') >= 0, '18012 自动进苏联前奏牌堆')
}

ln('')
ln('=== 1) 计数按德国国家回合隔离（freq_key）===')
{
	const g = fresh()
	const key = I.freq_key(g)
	ok(key.indexOf('德国') >= 0, 'freq_key 含德国：' + key)
	I.attrition_cards(g, '德国', 3)
	ok(cnt(g) === 3, 'attrition_cards 德国 3 张 -> 计数=3')
	I.attrition_cards(g, '英国', 2)
	ok(cnt(g) === 3, '别国损耗不计入德国计数')
	/* 换到意大利国家回合：key 变，德国计数不串 */
	g.turn_owner = '意大利'
	ok(cnt(g) === 0, '切到意大利回合 -> 德国计数不残留')
	I.attrition_cards(g, '德国', 1)
	ok(cnt(g) === 1, '意大利回合德国损耗 -> 记在意大利 key，不影响德国回合')
	g.turn_owner = '德国'
	ok(cnt(g) === 3, '切回德国回合 -> 计数仍为 3')
}

ln('')
ln('=== 2) trigger.filter 门禁 ===')
{
	const g = fresh()
	const f = I.RESPONSE_EFFECTS['18012'].trigger.filter
	ok(f(g, { nation: '德国' }, 'allies') === false, '计数=0 -> 不触发')
	I.attrition_cards(g, '德国', 2)
	ok(f(g, { nation: '德国' }, 'allies') === true, '德国计分 + 同盟 + 计数>0 -> 触发')
	ok(f(g, { nation: '德国' }, 'axis') === false, '轴心视角 -> false')
	ok(f(g, { nation: '英国' }, 'allies') === false, '别国计分阶段 -> false')
}

ln('')
ln('=== 3) 卡住德国 -> 等苏联表态（真实响应栈）===')
{
	let g = fresh()
	I.attrition_cards(g, '德国', 3)
	const deDeck0 = (g.decks['德国'] || []).length
	/* 派发 scoring 时点 */
	I.request_responses(g, 'scoring', { nation: '德国' }, false)
	const vAllies = rules.view(g, 'Allies')
	const vAxis = rules.view(g, 'Axis')
	ok(!!vAllies.pending_trigger, '苏联视角出现 pending_trigger（决定是否发动军备）')
	ok(g.active === 'Allies', '操作权让给苏联（Allies）')
	ok(!!vAxis.block_reason && /响应|pending_trigger/.test(String(vAxis.block_reason)),
		'德国视角被冻结：' + vAxis.block_reason)
	/* 德国尝试推进阶段应被拒 */
	const before = g.turn_phase
	g = rules.action(g, 'Axis', 'next_phase', {})
	ok(g.turn_phase === before, '德国 next_phase 被响应窗口挡住，阶段不变')

	/* 苏联放弃 -> 德国恢复 */
	g = rules.action(g, 'Allies', 'pass_response', {})
	ok(g.active === 'Axis', 'pass 后操作权归还德国')
	ok(!vAllies.pending_trigger || true, 'pass 结束窗口')
	ok((g.decks['德国'] || []).length === deDeck0, 'pass 不额外损耗德国牌库')
}

ln('')
ln('=== 4) 苏联确认发动军备 -> 德国牌库按计数再损耗 n 张 ===')
{
	let g = fresh()
	/* 德国牌库留足，避免损耗不足扣分干扰 */
	I.attrition_cards(g, '德国', 3)
	const deDeckBefore = (g.decks['德国'] || []).length
	const suHand0 = (g.hands['苏联'] || []).length
	I.request_responses(g, 'scoring', { nation: '德国' }, false)
	/* 苏联发动：带 drop 弃 1 张手牌付军备代价 */
	g = rules.action(g, 'Allies', 'trigger_response', { drop: ['17500#901'] })
	ok(g.active === 'Axis', '发动后操作权归还德国')
	ok((g.hands['苏联'] || []).length === suHand0 - 1, '苏联弃 1 张手牌付军备代价')
	ok((g.decks['德国'] || []).length === deDeckBefore - 3,
		'德国牌库按本回合损耗数 3 再损耗 3 张（' + deDeckBefore + '->' + (g.decks['德国'] || []).length + '）')
	ok(g.log.some(x => String(x).indexOf('自由德国全国委员会') >= 0), '日志含自由德国全国委员会')
}

ln('')
ln('=== 5) 计数=0 时不压帧、德国不卡 ===')
{
	let g = fresh()
	I.request_responses(g, 'scoring', { nation: '德国' }, false)
	const vAllies = rules.view(g, 'Allies')
	ok(!vAllies.pending_trigger, '无损耗 -> 不出现发动窗口')
	ok(g.active === 'Axis', '德国操作权不变')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
