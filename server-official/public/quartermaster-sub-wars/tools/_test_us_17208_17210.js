/*
 * US-P1 美国前奏 17208 南京保卫战 / 17209 淞沪会战 / 17210 武汉会战（中国会战三连）
 *   seg1 三张同构：[紧张度+1] 日本损耗3张前奏牌。
 *   seg2 均 blocker(日本弃1手牌) + 惩罚：
 *     17208 紧张度+2 / 17209 日本再损耗3张前奏牌 / 17210 日本损耗3张正式牌。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const US = '美国'
const JP = '日本'

function fresh(hand, jpHand) {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = US
	g.prelude.turn_phase = 'action'
	g.prelude.hands[US] = hand || ['17208']
	if (jpHand != null) g.hands[JP] = jpHand
	g.current_nation = US
	g.active = 'Allies'
	return g
}
function preludeDeck(g, n) { return ((g.prelude.decks || {})[n] || []).length }
function formalDeck(g, n) { return ((g.decks || {})[n] || []).length }
function toBlocker(g, id) {
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: id })
	g = rules.action(g, 'Allies', 'prelude_end_seg1', {})
	const ch = (rules.view(g, 'Allies').prelude || {}).pending
	if (ch && ch.kind === 'choice') g = rules.action(g, 'Allies', 'prelude_choose_option', { key: 'yes' })
	return g
}

ln('=== 0) 结构与进牌堆 ===')
{
	const g = fresh()
	/* 牌堆/手牌合起来判"进牌堆"：fresh() 会覆写 prelude.hands[US]，故以初始 setup 为准 */
	const g0 = rules.setup(20261127, 'Episode 2', {})
	const usAll = (g0.prelude.decks[US] || []).concat(g0.prelude.hands[US] || [],
		g.prelude.decks[US] || [], g.prelude.hands[US] || []).map(String)
	for (const id of ['17208', '17209', '17210']) {
		ok(!!EFFECTS[id], id + ' 有 DSL 条目')
		ok(usAll.indexOf(id) >= 0, id + ' 自动进美国前奏牌堆')
		const def = EFFECTS[id]
		ok(def.seg1.cost[0].op === 'tension' && def.seg1.cost[0].delta === 1 &&
			def.seg1.effect[0].op === 'attrition_prelude' && def.seg1.effect[0].n === 3 &&
			def.seg1.effect[0].targets[0] === JP, id + ' seg1 = tension+1 + 日本损耗3张前奏牌')
		ok(def.seg2.blocker.targets[0] === JP, id + ' seg2 blocker 目标日本')
	}
	ok(EFFECTS['17210'].seg2.effect[0].op === 'attrition_formal', '17210 seg2 = attrition_formal（正式牌）')
}

ln('')
ln('=== 1) 17208 南京保卫战：seg2 紧张度+2，日本弃牌可阻止 ===')
{
	let g = fresh(['17208'], ['JP#CARD1'])
	const t0 = g.prelude.tension, jp0 = preludeDeck(g, JP)
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17208' })
	ok(g.prelude.tension === t0 + 1 && preludeDeck(g, JP) === jp0 - 3, 'seg1 紧张度+1、日本损耗3张前奏牌')
	g = rules.action(g, 'Allies', 'prelude_end_seg1', {})
	g = rules.action(g, 'Allies', 'prelude_choose_option', { key: 'yes' })
	ok(g.prelude.pending && g.prelude.pending.kind === 'ask_enemy' &&
		g.prelude.pending.answerer === JP, 'blocker 挂起问日本')
	g = rules.action(g, 'Axis', 'prelude_enemy_answer', { pass: true })
	ok(g.prelude.tension === t0 + 3, '【核心】日本不弃 -> 紧张度再 +2（共 +3）')

	let g2 = fresh(['17208'], ['JP#CARD1'])
	const t2 = g2.prelude.tension
	g2 = toBlocker(g2, '17208')
	g2 = rules.action(g2, 'Axis', 'prelude_enemy_answer', { drop: ['JP#CARD1'] })
	ok(g2.prelude.tension === t2 + 1, '【核心】日本弃牌 -> 阻止 +2（仅 +1）')
}

ln('')
ln('=== 2) 17209 淞沪会战：seg2 日本再损耗3张前奏牌 ===')
{
	let g = fresh(['17209'], ['JP#CARD1'])
	const jp0 = preludeDeck(g, JP)
	g = toBlocker(g, '17209')
	g = rules.action(g, 'Axis', 'prelude_enemy_answer', { pass: true })
	ok(preludeDeck(g, JP) === jp0 - 6, '【核心】日本不弃 -> 前奏牌堆共 -6（seg1 3 + seg2 3）')

	let g2 = fresh(['17209'], ['JP#CARD1'])
	const jp2 = preludeDeck(g2, JP)
	g2 = toBlocker(g2, '17209')
	g2 = rules.action(g2, 'Axis', 'prelude_enemy_answer', { drop: ['JP#CARD1'] })
	ok(preludeDeck(g2, JP) === jp2 - 3, '【核心】日本弃牌 -> 仅 seg1 的 -3')
}

ln('')
ln('=== 3) 17210 武汉会战：seg2 日本损耗3张正式牌（非前奏牌）===')
{
	let g = fresh(['17210'], ['JP#CARD1'])
	const jpP0 = preludeDeck(g, JP), jpF0 = formalDeck(g, JP)
	g = toBlocker(g, '17210')
	g = rules.action(g, 'Axis', 'prelude_enemy_answer', { pass: true })
	ok(preludeDeck(g, JP) === jpP0 - 3, '前奏牌堆仅 seg1 的 -3')
	ok(formalDeck(g, JP) === jpF0 - 3, '【核心】正式牌堆 -3（attrition_formal）')
	const logs = g.log.filter(x => String(x).indexOf('【前奏】') === 0)
	ok(logs.some(x => x.indexOf('日本 损耗 3 张牌') >= 0), '日志：日本损耗 3 张牌（正式牌）')

	let g2 = fresh(['17210'], ['JP#CARD1'])
	const jpF2 = formalDeck(g2, JP)
	g2 = toBlocker(g2, '17210')
	g2 = rules.action(g2, 'Axis', 'prelude_enemy_answer', { drop: ['JP#CARD1'] })
	ok(formalDeck(g2, JP) === jpF2, '【核心】日本弃牌 -> 正式牌堆不损耗')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
