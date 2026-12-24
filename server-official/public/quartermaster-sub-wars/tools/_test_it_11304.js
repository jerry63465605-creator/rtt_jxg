/*
 * IT-P6 意大利前奏 11304 空军军团
 *   [紧张度+1] 所有敌方国家损耗2张前奏牌。德国可打出前奏手牌中的[秃鹰军团]。
 * 与 11307/18008 同构，但 attrition_prelude 无 targets（所有敌方）、无 seg2。
 * 帮德国打出 14906 秃鹰军团 = search_deck deck:'hand' fromNation:'德国' card:'14906' to:'play'，
 * 不涉及让权（意大利玩家代选 + 引擎以德国名义自动结算 14906.seg1）。
 * 前奏仅六国（ORDER_OF_NATIONS），意大利属轴心，敌方 = 英国/苏联/美国。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const IT = '意大利'
const GE = '德国'
const ALLIES = ['英国', '苏联', '美国']   /* 前奏六国中的同盟国 = 意大利的敌方 */
const AXIS = ['德国', '意大利', '日本']

function fresh(itHand, geHand) {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = IT
	g.prelude.turn_phase = 'action'
	g.prelude.hands[IT] = itHand || ['11304']
	if (geHand != null) g.prelude.hands[GE] = geHand
	g.current_nation = IT
	g.active = 'Axis'
	return g
}
function deckLen(g, n) { return ((g.prelude.decks || {})[n] || []).length }
function playedHas(g, n, card) { return ((g.prelude.played || {})[n] || []).map(String).indexOf(String(card)) >= 0 }
function preludeLogs(g) { return g.log.filter(x => String(x).indexOf('【前奏】') === 0).map(String) }

ln('=== 0) 结构与进牌堆 ===')
{
	const g = fresh()
	const itAll = (g.prelude.decks[IT] || []).concat(g.prelude.hands[IT] || []).map(String)
	ok(!!EFFECTS['11304'], '11304 有 DSL 条目')
	ok(itAll.indexOf('11304') >= 0, '11304 自动进意大利前奏牌堆')
	const def = EFFECTS['11304']
	ok(def.seg1 && !def.seg2, '11304 单段（无 seg2 惩罚）')
	ok(def.seg1.cost[0].op === 'tension' && def.seg1.cost[0].delta === 1, 'seg1 tension+1')
	ok(def.seg1.effect[0].op === 'attrition_prelude' && def.seg1.effect[0].n === 2 &&
		!def.seg1.effect[0].targets, 'seg1 所有敌方损耗2张（无 targets）')
	ok(JSON.stringify(def.seg1.effect[1]) ===
		JSON.stringify({ op: 'search_deck', deck: 'hand', fromNation: GE, card: '14906', to: 'play' }),
		'seg1 扫德国手牌打 14906 秃鹰军团')
}

ln('')
ln('=== 1) 德国手牌有 14906 -> 所有敌方损耗2张 + 帮德国打出14906（嵌套结算）===')
{
	let g = fresh(['11304'], ['14906'])
	const t0 = g.prelude.tension
	const before = {}
	for (const n of ALLIES.concat(AXIS)) before[n] = deckLen(g, n)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11304' })
	ok(g.prelude.tension === t0 + 1, '紧张度 +1')
	/* 第一段先挂起 search_deck（扫德国手牌） */
	const pd = g.prelude.pending
	ok(pd && pd.kind === 'search_deck' && pd.deck === 'hand' && pd.fromNation === GE &&
		pd.candidates.indexOf('14906') >= 0, '【核心】挂起扫德国手牌，候选含 14906')
	ok(g.prelude.current_nation === IT, '操作权仍在意大利（不让权德国）')
	/* 意大利玩家代选 14906 */
	g = rules.action(g, 'Axis', 'prelude_search_pick', { card: '14906' })
	ok(playedHas(g, GE, '14906'), '【核心】P.played[德国] 记了 14906（帮德国打出）')
	ok(g.prelude.current_nation === IT, '嵌套结算后 current_nation 仍为意大利')
	/* 所有敌方（同盟三国）各损耗 2 张（11304） + 1 张（14906.seg1）= 3 张 */
	for (const n of ALLIES) {
		ok(deckLen(g, n) === before[n] - 3, '敌方 ' + n + ' 前奏牌堆 -3（11304 的 2 + 14906 的 1）')
	}
	/* 轴心：意大利/日本不变；德国牌堆顶被 14906 的 play_prelude_top 打出 1 张（非损耗） */
	ok(deckLen(g, IT) === before[IT] && deckLen(g, '日本') === before['日本'], '轴心 意大利/日本 牌堆不损耗')
	ok(deckLen(g, GE) === before[GE] - 1, '德国牌堆顶被 14906 打出 1 张军备卡（非损耗）')
	const logs = preludeLogs(g)
	ok(logs.some(x => x.indexOf('德国 打出前奏牌堆顶') >= 0), '日志：14906 打出德国牌堆顶军备卡')
	ok(!logs.some(x => x.indexOf('德国 损耗') >= 0), '轴心德国未被损耗')
	ok(!g.prelude.pending, '无遗留挂起')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'settled', '单段直接 settled')
}

ln('')
ln('=== 2) 德国手牌无 14906 -> 跳过打出，仅所有敌方损耗2张 ===')
{
	let g = fresh(['11304'], ['15200'])
	const before = {}
	for (const n of ALLIES.concat(AXIS)) before[n] = deckLen(g, n)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11304' })
	ok(playedHas(g, GE, '14906') === false, '未打出 14906')
	for (const n of ALLIES) {
		ok(deckLen(g, n) === before[n] - 2, '敌方 ' + n + ' 仅损耗 2 张')
	}
	for (const n of AXIS) {
		ok(deckLen(g, n) === before[n], '轴心 ' + n + ' 不损耗')
	}
	ok(!g.prelude.pending, '无 search_deck 挂起')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'settled', '单段直接 settled')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
