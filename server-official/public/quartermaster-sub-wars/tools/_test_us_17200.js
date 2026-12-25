/*
 * US-P3 美国前奏 17200 蒂泽德使团
 *   打出1张前奏手牌。[英国弃置1张手牌] 打出前奏牌堆顶的牌。
 * 用户裁定字面「若」：英国弃牌 -> 美国才执行 seg2（blocker.invert 反向模式）。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const US = '美国'
const UK = '英国'

function fresh(jpHand) {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = US
	g.prelude.turn_phase = 'action'
	g.prelude.hands[US] = ['17200', '15200']   /* 打出 17200 后剩 1 张，seg1 直接打出 */
	g.prelude.decks[US] = ['18000', '17203']   /* 牌堆顶 18000 */
	g.hands[UK] = jpHand
	g.current_nation = US
	g.active = 'Allies'
	return g
}
function played(g, card) { return ((g.prelude.played || {})[US] || []).map(String).indexOf(String(card)) >= 0 }
function toAsk(g) {
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17200' })
	g = rules.action(g, 'Allies', 'prelude_end_seg1', {})
	g = rules.action(g, 'Allies', 'prelude_choose_option', { key: 'yes' })
	return g
}

ln('=== 0) 结构与进牌堆 ===')
{
	const g = fresh(['UK#1'])
	const usAll = (g.prelude.decks[US] || []).concat(g.prelude.hands[US] || []).map(String)
	ok(!!EFFECTS['17200'], '17200 有 DSL 条目')
	ok(usAll.indexOf('17200') >= 0, '17200 自动进美国前奏牌堆')
	const def = EFFECTS['17200']
	ok(def.seg1.effect[0].op === 'play_prelude_hand' && def.seg1.effect[0].n === 1, 'seg1 打出 1 张前奏手牌')
	ok(def.seg2.blocker.targets[0] === UK && def.seg2.blocker.invert === true &&
		def.seg2.effect[0].op === 'play_prelude_top', 'seg2 = blocker(英国, invert) + 打出牌堆顶')
}

ln('')
ln('=== 1) seg1 打出 1 张前奏手牌 + seg2 挂起 ask_enemy(英国, invert) ===')
{
	let g = fresh(['UK#1'])
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17200' })
	/* 打出 17200 后前奏手牌仅剩 15200 一张，play_prelude_hand n:1 直接打出不挂起 */
	ok(played(g, '15200'), 'seg1 直接打出 1 张前奏手牌 15200')
	ok(g.prelude.resolving.stage === 'seg1_done', '停在 seg1_done')
	g = rules.action(g, 'Allies', 'prelude_end_seg1', {})
	g = rules.action(g, 'Allies', 'prelude_choose_option', { key: 'yes' })
	const pd = g.prelude.pending
	ok(pd && pd.kind === 'ask_enemy' && pd.answerer === UK && pd.invert === true,
		'【核心】seg2 挂起 ask_enemy(英国, invert:true)')
}

ln('')
ln('=== 2) 英国弃 1 张手牌 -> 美国打出前奏牌堆顶 ===')
{
	let g = fresh(['UK#1'])
	g = toAsk(g)
	g = rules.action(g, 'Allies', 'prelude_enemy_answer', { drop: ['UK#1'] })
	ok((g.hands[UK] || []).indexOf('UK#1') < 0, '英国弃置 1 张手牌')
	ok(played(g, '18000'), '【核心】美国打出前奏牌堆顶 18000')
	const logs = g.log.filter(x => String(x).indexOf('【前奏】') === 0)
	ok(logs.some(x => x.indexOf('触发了本段效果') >= 0), '日志：英国弃牌触发了本段效果')
}

ln('')
ln('=== 3) 英国不弃牌 -> 美国不打牌堆顶 ===')
{
	let g = fresh(['UK#1'])
	g = toAsk(g)
	g = rules.action(g, 'Allies', 'prelude_enemy_answer', { pass: true })
	ok(!played(g, '18000'), '【核心】未打出牌堆顶')
	ok((g.prelude.decks[US] || []).indexOf('18000') >= 0, '18000 仍在前奏牌堆顶')
}

ln('')
ln('=== 4) 英国无手牌 -> 无人付得起，本段不结算不卡死 ===')
{
	let g = fresh([])
	g = toAsk(g)
	ok(!g.prelude.pending, '无 ask_enemy 挂起')
	ok(!played(g, '18000'), '【核心】未打出牌堆顶')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'settled', '直接 settled')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
