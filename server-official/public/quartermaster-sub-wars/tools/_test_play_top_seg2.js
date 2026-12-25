/*
 * 批次 1：search_deck 扩展 cards 白名单 + to:'top' + play_prelude_top 完整结算两段
 * 为 IT-P8 11309 西班牙政变铺路，不动 to:'play'。
 *
 * 测试进程内临时往 EFFECTS 注入 __test_top（不改产品 cards.js）：
 *   seg1: [search_deck deck:'prelude' cards:['11304','11307'] to:'top', play_prelude_top]
 * 走 searchPick 置顶 -> drainEffects 接 play_prelude_top -> nestPlayTop(hasSeg2:!!def.seg2)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS
const D = require(path.join(__dirname, '..', 'data.js')).data

/* 注入测试卡（仅本进程） */
EFFECTS['__test_top'] = {
	name: '测试检索置顶',
	seg1: {
		effect: [
			{ op: 'search_deck', deck: 'prelude', cards: ['11304', '11307'], to: 'top' },
			{ op: 'play_prelude_top', cards: ['11304', '11307'] },
		],
	},
}

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const IT = '意大利'
const SU = '苏联'

function fresh(geDeck) {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = IT
	g.prelude.turn_phase = 'action'
	g.prelude.hands[IT] = ['__test_top']
	/* 意大利前奏牌堆顶放 11304/11307/无关牌，供检索白名单过滤 */
	g.prelude.decks[IT] = ['15200', '11304', '11307', '18000']
	/* 苏联手牌清空，避免 11307 seg1 里帮苏联打 18008 挂起干扰本批断言 */
	g.prelude.hands[SU] = []
	g.current_nation = IT
	g.active = 'Axis'
	return g
}
function playedHas(g, n, card) { return ((g.prelude.played || {})[n] || []).map(String).indexOf(String(card)) >= 0 }
function deckLen(g, n) { return ((g.prelude.decks || {})[n] || []).length }
function ax(g) { return g.score.axis || 0 }

ln('=== 0) search_deck 白名单 + to:top 挂起 ===')
{
	let g = fresh()
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '__test_top' })
	const pd = g.prelude.pending
	ok(pd && pd.kind === 'search_deck' && pd.deck === 'prelude' && pd.to === 'top',
		'挂起 search_deck，to:top')
	ok(pd.candidates.length === 2 && pd.candidates.indexOf('11304') >= 0 &&
		pd.candidates.indexOf('11307') >= 0, '【核心】候选仅 11304/11307（cards 白名单过滤）')
	const logs = g.log.filter(x => String(x).indexOf('【前奏】') === 0)
	ok(logs.some(x => x.indexOf('选择 1 张置顶') >= 0), '日志标注「置顶」')
}

ln('')
ln('=== 1) 选 11307 -> 置顶 + play_prelude_top 完整结算 seg1+seg2 ===')
{
	let g = fresh()
	const suDeck0 = deckLen(g, SU)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '__test_top' })
	g = rules.action(g, 'Axis', 'prelude_search_pick', { card: '11307' })
	ok(playedHas(g, IT, '11307'), '【核心】11307 记入 P.played[意大利]（经 play_prelude_top 打出）')
	ok(deckLen(g, SU) === suDeck0 - 1, '11307 seg1 生效：苏联损耗 1 张前奏牌')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'seg1_done' &&
		g.prelude.resolving.cardId === '11307', '【核心】停在 11307 的 seg1_done（hasSeg2:true，未跳过 seg2）')
	g = rules.action(g, 'Axis', 'prelude_end_seg1', {})
	const ch = g.prelude.pending
	ok(ch && ch.kind === 'choice' && ch.cardId === '11307', '弹出 11307 的 seg2 询问')
	g = rules.action(g, 'Axis', 'prelude_choose_option', { key: 'yes' })
	ok(deckLen(g, SU) === suDeck0 - 1 - 3, '【核心】11307 seg2 生效：18008 未打出 -> 苏联再损耗 3 张')
}

ln('')
ln('=== 2) 选 11304（单段）-> 置顶 + 打顶直接 settled ===')
{
	let g = fresh()
	const suDeck0 = deckLen(g, SU)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '__test_top' })
	g = rules.action(g, 'Axis', 'prelude_search_pick', { card: '11304' })
	ok(playedHas(g, IT, '11304'), '11304 记入 P.played[意大利]')
	ok(deckLen(g, SU) === suDeck0 - 2, '11304 seg1 生效：所有敌方各损耗 2 张（苏联 -2）')
	const logs = g.log.filter(x => String(x).indexOf('【前奏】') === 0)
	ok(logs.some(x => x.indexOf('苏联 损耗 2 张前奏牌') >= 0), '日志：苏联损耗 2 张')
	ok(!g.prelude.pending && g.prelude.resolving.stage === 'settled', '单段直接 settled')
}

ln('')
ln('=== 3) 牌堆无目标卡 -> 跳过不报错、不误打无关顶牌（play_prelude_top cards 白名单）===')
{
	let g = fresh()
	g.prelude.decks[IT] = ['15200', '18000']
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '__test_top' })
	ok(!g.prelude.pending, '无 search_deck 挂起')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'settled', '直接 settled')
	ok(!playedHas(g, IT, '15200'), '【核心】未误打无关顶牌 15200')
	const logs = g.log.filter(x => String(x).indexOf('【前奏】') === 0)
	ok(logs.some(x => x.indexOf('没有符合条件的牌') >= 0), '日志记录 search_deck 跳过')
	ok(logs.some(x => x.indexOf('前奏牌堆顶不是可打出的目标牌') >= 0), '日志记录 play_prelude_top 跳过')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
