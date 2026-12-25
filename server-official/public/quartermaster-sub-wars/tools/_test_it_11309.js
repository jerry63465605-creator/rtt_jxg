/*
 * IT-P8 意大利前奏 11309 西班牙政变
 *   [紧张度+1] 获得1分。检视前奏牌堆，选择并打出其中的[空军军团]或[西班牙志愿军]。
 * 实现：search_deck deck:'prelude' cards:['11304','11307'] to:'top' + play_prelude_top，
 * 完整结算目标卡 seg1+seg2（含 11307 的 seg2 惩罚），不动 to:'play'。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const IT = '意大利'
const SU = '苏联'

function fresh(itDeck) {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = IT
	g.prelude.turn_phase = 'action'
	g.prelude.hands[IT] = ['11309']
	g.prelude.decks[IT] = itDeck || ['15200', '11304', '11307', '18000']
	/* 苏联手牌清空，避免 11307 seg1 帮苏联打 18008 挂起干扰 */
	g.prelude.hands[SU] = []
	g.current_nation = IT
	g.active = 'Axis'
	return g
}
function playedHas(g, n, card) { return ((g.prelude.played || {})[n] || []).map(String).indexOf(String(card)) >= 0 }
function deckLen(g, n) { return ((g.prelude.decks || {})[n] || []).length }
function ax(g) { return g.score.axis || 0 }

ln('=== 0) 结构与进牌堆 ===')
{
	const g = fresh()
	const itAll = (g.prelude.decks[IT] || []).concat(g.prelude.hands[IT] || []).map(String)
	ok(!!EFFECTS['11309'], '11309 有 DSL 条目')
	ok(itAll.indexOf('11309') >= 0, '11309 自动进意大利前奏牌堆')
	const eff = EFFECTS['11309'].seg1.effect
	ok(eff[0].op === 'score' && eff[0].n === 1, 'seg1 得 1 分')
	ok(eff[1].op === 'search_deck' && eff[1].deck === 'prelude' && eff[1].to === 'top' &&
		JSON.stringify(eff[1].cards) === JSON.stringify(['11304', '11307']), 'seg1 检索白名单置顶')
	ok(eff[2].op === 'play_prelude_top' &&
		JSON.stringify(eff[2].cards) === JSON.stringify(['11304', '11307']),
		'seg1 打出牌堆顶（限 11304/11307 白名单）')
}

ln('')
ln('=== 1) 打出 11309：tension+1 + 得1分 + 候选仅 11304/11307 ===')
{
	let g = fresh()
	const t0 = g.prelude.tension, a0 = ax(g)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11309' })
	ok(g.prelude.tension === t0 + 1, '紧张度 +1')
	ok(ax(g) === a0 + 1, '获得 1 分')
	const pd = g.prelude.pending
	ok(pd && pd.kind === 'search_deck' && pd.deck === 'prelude' && pd.to === 'top', '挂起检索置顶')
	ok(pd.candidates.length === 2 && pd.candidates.indexOf('11304') >= 0 &&
		pd.candidates.indexOf('11307') >= 0, '【核心】候选仅 11304/11307')
}

ln('')
ln('=== 2) 选 11307 -> 置顶 + 打顶完整结算 seg1+seg2 ===')
{
	let g = fresh()
	const a0 = ax(g), suDeck0 = deckLen(g, SU)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11309' })
	g = rules.action(g, 'Axis', 'prelude_search_pick', { card: '11307' })
	ok(playedHas(g, IT, '11307'), '【核心】11307 记入 P.played[意大利]')
	ok(deckLen(g, SU) === suDeck0 - 1, '11307 seg1：苏联损耗 1 张')
	ok(ax(g) === a0 + 1, '11309 自身得 1 分（11307 无得分）')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'seg1_done' &&
		g.prelude.resolving.cardId === '11307', '停在 11307 的 seg1_done（seg2 未跳过）')
	g = rules.action(g, 'Axis', 'prelude_end_seg1', {})
	g = rules.action(g, 'Axis', 'prelude_choose_option', { key: 'yes' })
	ok(deckLen(g, SU) === suDeck0 - 1 - 3, '【核心】11307 seg2：18008 未打出 -> 苏联再损耗 3 张')
}

ln('')
ln('=== 3) 选 11304（单段）-> 置顶 + 打顶完整结算 ===')
{
	let g = fresh()
	const suDeck0 = deckLen(g, SU)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11309' })
	g = rules.action(g, 'Axis', 'prelude_search_pick', { card: '11304' })
	ok(playedHas(g, IT, '11304'), '【核心】11304 记入 P.played[意大利]')
	ok(deckLen(g, SU) === suDeck0 - 2, '11304 seg1：苏联损耗 2 张')
	ok(!g.prelude.pending && g.prelude.resolving.stage === 'settled', '单段直接 settled')
}

ln('')
ln('=== 4) 牌堆无目标卡 -> 不挂起、不误打无关顶牌（play_prelude_top cards 白名单）===')
{
	let g = fresh(['15200', '18000'])
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11309' })
	ok(!g.prelude.pending, '无 search_deck 挂起')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'settled', '直接 settled，不卡死')
	ok(playedHas(g, IT, '11309') && !playedHas(g, IT, '15200'), '【核心】未误打无关顶牌 15200')
	const logs = g.log.filter(x => String(x).indexOf('【前奏】') === 0)
	ok(logs.some(x => x.indexOf('前奏牌堆顶不是可打出的目标牌') >= 0), '日志：顶牌不在白名单，跳过打出')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
