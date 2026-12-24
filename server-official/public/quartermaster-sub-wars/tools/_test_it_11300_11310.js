/*
 * IT-P1 意大利前奏 11300 入侵阿尔巴尼亚 / 11310 维也纳仲裁
 *   11300: [紧张度+1] 在<巴尔干>征召陆军。[失去2分] <巴尔干>增加1个计分标记。
 *   11310: [紧张度+1] <巴尔干>增加1个计分标记。[失去2分] 在<巴尔干>征召陆军。
 * 两张与 14901 瓜分捷克斯洛伐克同构，仅换地区（东欧→巴尔干）且 11310 两段互换。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const BALKAN = 12   /* <巴尔干> */
const IT = '意大利'

function fresh(hand) {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = IT
	g.prelude.turn_phase = 'action'
	g.prelude.hands[IT] = hand || ['11300']
	g.current_nation = IT
	g.active = 'Axis'
	return g
}

function armiesIn(g, spaceId, nation) {
	return Object.keys(g.location || {}).filter(id =>
		g.location[id] === spaceId && g.piece_nation[id] === nation &&
		g.piece_type[id] === 'army').length
}
function markersIn(g, spaceId) {
	return ((g.markers || {})[spaceId] || []).length
}

ln('=== 0) EFFECTS 结构与进前奏牌堆 ===')
{
	const g = fresh()
	const itAll = (g.prelude.decks[IT] || []).concat(g.prelude.hands[IT] || []).map(String)
	for (const id of ['11300', '11310']) {
		ok(!!EFFECTS[id], id + ' 有 DSL 条目')
		ok(EFFECTS[id].seg1 && EFFECTS[id].seg2, id + ' 两段齐备')
		ok(itAll.indexOf(id) >= 0, id + ' 自动进意大利前奏牌堆')
	}
	ok(EFFECTS['11300'].seg1.effect[0].op === 'recruit' && EFFECTS['11300'].seg2.effect[0].op === 'marker',
		'11300 = seg1 征召 / seg2 标记')
	ok(EFFECTS['11310'].seg1.effect[0].op === 'marker' && EFFECTS['11310'].seg2.effect[0].op === 'recruit',
		'11310 = seg1 标记 / seg2 征召（两段互换）')
}

function checkCard(id, firstOp, secondOp) {
	ln('')
	ln('=== ' + id + ' 完整结算（seg1 ' + firstOp + ' / seg2 ' + secondOp + '）===')
	let g = fresh([id])
	const t0 = g.prelude.tension
	const a0 = armiesIn(g, BALKAN, IT)
	const m0 = markersIn(g, BALKAN)
	const s0 = g.score.axis || 0
	ln('   打出前：tension=' + t0 + '  巴尔干意大利陆军=' + a0 +
		'  巴尔干标记=' + m0 + '  轴心分=' + s0)

	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: id })
	ok(g.prelude.tension === t0 + 1, 'seg1 紧张度 +1')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'seg1_done', 'seg1 后停在 seg1_done')
	if (firstOp === 'recruit') {
		ok(armiesIn(g, BALKAN, IT) === a0 + 1, 'seg1 巴尔干征召 1 支意大利陆军')
		ok(markersIn(g, BALKAN) === m0, 'seg1 不加标记')
	} else {
		ok(markersIn(g, BALKAN) === m0 + 1, 'seg1 巴尔干增加 1 个计分标记')
		ok(armiesIn(g, BALKAN, IT) === a0, 'seg1 不征召')
	}

	g = rules.action(g, 'Axis', 'prelude_end_seg1', {})
	ok(g.prelude.pending && g.prelude.pending.kind === 'choice', '弹出「执行第二段 / 跳过」')
	ok(g.prelude.pending.options.every(o => o.enabled), '分数可为负 -> 两项都可用')

	g = rules.action(g, 'Axis', 'prelude_choose_option', { key: 'yes' })
	ok((g.score.axis || 0) === s0 - 2, 'seg2 失去 2 分')
	if (secondOp === 'marker') {
		ok(markersIn(g, BALKAN) === m0 + 1, 'seg2 巴尔干增加 1 个计分标记')
		ok(armiesIn(g, BALKAN, IT) === a0 + 1, '全程巴尔干共征召 1 支意大利陆军')
	} else {
		ok(armiesIn(g, BALKAN, IT) === a0 + 1, 'seg2 巴尔干征召 1 支意大利陆军')
		ok(markersIn(g, BALKAN) === m0 + 1, '全程巴尔干共增加 1 个计分标记')
	}
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'settled', '结算完停在 settled')

	ln('   标记归属：' + JSON.stringify(((g.markers || {})[BALKAN] || []).slice(-1)[0]))
	const mk = ((g.markers || {})[BALKAN] || []).slice(-1)[0]
	ok(mk && mk.owner === null && mk.value === 1, '通用标记（owner=null，谁占谁得，价值 1）')

	/* 跳过第二段对照 */
	let g2 = fresh([id])
	g2 = rules.action(g2, 'Axis', 'prelude_play_hand', { card: id })
	g2 = rules.action(g2, 'Axis', 'prelude_end_seg1', {})
	const s2 = g2.score.axis || 0, m2 = markersIn(g2, BALKAN), a2 = armiesIn(g2, BALKAN, IT)
	g2 = rules.action(g2, 'Axis', 'prelude_choose_option', { key: 'no' })
	ok((g2.score.axis || 0) === s2, '跳过时不扣分')
	ok(markersIn(g2, BALKAN) === m2 && armiesIn(g2, BALKAN, IT) === a2, '跳过时不执行第二段效果')
}

checkCard('11300', 'recruit', 'marker')
checkCard('11310', 'marker', 'recruit')

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
