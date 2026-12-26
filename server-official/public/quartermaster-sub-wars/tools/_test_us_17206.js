/*
 * US-P5a 美国前奏 17206 炉边谈话
 *   打出1张[大萧条]。获得1分。[弃置1张手牌] 检视前奏牌堆，选择并打出1张[大萧条]。
 * 底座批：引入 [大萧条] 标签载体（TAGS）与 isCardTagged 识别，不复用正式局 17555。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const { EFFECTS, TAGS } = require(path.join(__dirname, '..', 'prelude', 'cards.js'))
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const US = '美国'

/* 默认：美国前奏手牌含 17206 + 1 张[大萧条](17205) + 1 张非标签(15200)；
 * 前奏牌堆含 1 张[大萧条](17204) 顶 + 其它牌；正式手牌供 seg2 弃牌代价。 */
function fresh(opts) {
	opts = opts || {}
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = US
	g.prelude.turn_phase = 'action'
	g.prelude.hands[US] = opts.pHand || ['17206', '17205', '15200']
	g.prelude.decks[US] = opts.pDeck || ['17204', '18000', '17207']
	g.hands[US] = opts.formalHand || ['US#1', 'US#2']
	g.current_nation = US
	g.active = 'Allies'
	return g
}
function played(g, card) { return ((g.prelude.played || {})[US] || []).map(String).indexOf(String(card)) >= 0 }
function logs(g) { return g.log.filter(x => String(x).indexOf('【前奏】') === 0) }

ln('=== 0) TAGS 载体、17206 DSL、进牌堆 ===')
{
	const g = fresh()
	const usAll = (g.prelude.decks[US] || []).concat(g.prelude.hands[US] || []).map(String)
	ok(TAGS && JSON.stringify(TAGS['大萧条']) === JSON.stringify(['17204', '17205', '17207']),
		'TAGS[大萧条] = [17204,17205,17207]')
	ok(!!EFFECTS['17206'], '17206 有 DSL 条目')
	ok(usAll.indexOf('17206') >= 0, '17206 自动进美国前奏牌堆')
	const def = EFFECTS['17206']
	ok(def.seg1.effect[0].op === 'score' && def.seg1.effect[0].n === 1 &&
		def.seg1.effect[1].op === 'play_prelude_hand' && def.seg1.effect[1].tag === '大萧条',
		'seg1 = 得1分 + 打出1张[大萧条]前奏手牌')
	ok(def.seg2.cost[0].op === 'discard_hand' && def.seg2.cost[0].n === 1 &&
		def.seg2.effect[0].op === 'search_deck' && def.seg2.effect[0].deck === 'prelude' &&
		def.seg2.effect[0].tag === '大萧条' && def.seg2.effect[0].to === 'top' &&
		def.seg2.effect[1].op === 'play_prelude_top' && def.seg2.effect[1].tag === '大萧条',
		'seg2 = 弃1正式手牌 + 检视前奏牌堆[大萧条]置顶 + 打出牌堆顶[大萧条]')
}

ln('')
ln('=== 1) seg1：得 1 分 + 仅从[大萧条]中选出 17205 打出，停在 seg1_done ===')
{
	let g = fresh()
	const a0 = g.score.allies || 0
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17206' })
	ok((g.score.allies || 0) === a0 + 1, '美国得 1 分（同盟分）')
	ok(played(g, '17205'), '【核心】seg1 打出[大萧条] 17205')
	ok(!played(g, '15200'), '非标签牌 15200 未被打出')
	ok((g.prelude.hands[US] || []).indexOf('17205') < 0, '17205 已移出前奏手牌')
	ok(g.prelude.resolving.stage === 'seg1_done', '停在 seg1_done')
}

ln('')
ln('=== 2) 手牌含多张[大萧条]：nested_play 挂起且 candidates 只含[大萧条] ===')
{
	let g = fresh({ pHand: ['17206', '17204', '17205', '15200', '18000'] })
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17206' })
	const pd = g.prelude.pending
	ok(pd && pd.kind === 'nested_play' && pd.n === 1, '挂起 nested_play n:1')
	ok(pd && JSON.stringify((pd.candidates || []).slice().sort()) ===
		JSON.stringify(['17204', '17205']), '【核心】候选仅含[大萧条]（排除 15200/18000）')
	/* 选 17204 嵌套打出：US-P5b 后 17204 已实装 seg1，嵌套进入其 search_deck（非 skip） */
	g = rules.action(g, 'Allies', 'prelude_nested_play', { card: '17204' })
	ok(played(g, '17204') && !played(g, '17205'), '选出 17204 打出')
	ok(g.prelude.resolving && g.prelude.resolving.cardId === '17204' &&
		g.prelude.pending && g.prelude.pending.kind === 'search_deck' &&
		g.prelude.pending.pickType === 'STATUS',
		'17204 已实装：嵌套进入其 seg1 的 search_deck(STATUS)')
}

ln('')
ln('=== 3) seg2 正常路径：弃正式手牌 -> 检索[大萧条]置顶 -> 打出牌堆顶 ===')
{
	let g = fresh()
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17206' })
	g = rules.action(g, 'Allies', 'prelude_end_seg1', {})
	const ask = g.prelude.pending
	ok(ask && ask.kind === 'choice' && ask.seg2Ask === true &&
		ask.options.filter(o => o.key === 'yes')[0].enabled === true, '询问执行第二段，yes 可用')
	g = rules.action(g, 'Allies', 'prelude_choose_option', { key: 'yes' })
	const pdCost = g.prelude.pending
	ok(pdCost && pdCost.kind === 'discard_hand' && pdCost.n === 1, '挂起 discard_hand n:1（正式手牌）')
	ok(pdCost && pdCost.candidates.indexOf('US#1') >= 0, '候选为正式手牌 US#1/US#2')
	g = rules.action(g, 'Allies', 'prelude_pay_cards', { cards: ['US#1'] })
	ok((g.hands[US] || []).indexOf('US#1') < 0, '正式手牌 US#1 已弃')
	const pdSearch = g.prelude.pending
	ok(pdSearch && pdSearch.kind === 'search_deck' && pdSearch.to === 'top' &&
		pdSearch.deck === 'prelude', '挂起 search_deck（to:top，deck:prelude）')
	ok(pdSearch && JSON.stringify((pdSearch.candidates || []).slice().sort()) ===
		JSON.stringify(['17204', '17207']), '【核心】检索候选仅含[大萧条]（排除 18000）')
	g = rules.action(g, 'Allies', 'prelude_search_pick', { card: '17207' })
	ok(played(g, '17207'), '【核心】打出检索到的[大萧条] 17207')
	ok((g.prelude.decks[US] || []).indexOf('17207') < 0, '17207 已移出前奏牌堆')
	ok((g.prelude.decks[US] || []).indexOf('18000') >= 0, '非标签顶牌 18000 仍在牌堆')
	ok(logs(g).some(x => x.indexOf('置于前奏牌堆顶') >= 0), '日志：检索牌置顶')
	ok(g.prelude.resolving.stage === 'settled', '第二段结算完成，等待进入卡牌阶段')
}

ln('')
ln('=== 4) seg2 正式手牌不足：yes 置灰，不白付代价 ===')
{
	let g = fresh({ formalHand: [] })
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17206' })
	g = rules.action(g, 'Allies', 'prelude_end_seg1', {})
	const ask = g.prelude.pending
	ok(ask && ask.kind === 'choice' && ask.seg2Ask === true &&
		ask.options.filter(o => o.key === 'yes')[0].enabled === false, '【核心】yes 置灰（代价付不起）')
	ok((g.prelude.decks[US] || []).indexOf('17204') >= 0, '前奏牌堆未被检索')
	/* 强行选 no 也不影响牌堆 */
	g = rules.action(g, 'Allies', 'prelude_choose_option', { key: 'no' })
	ok((g.prelude.decks[US] || []).indexOf('17204') >= 0, '跳过第二段，牌堆完整')
}

ln('')
ln('=== 5) seg2 前奏牌堆无[大萧条]：tag 守卫跳过真实顶牌，不误打 ===')
{
	let g = fresh({ pDeck: ['18000', '17203'] })
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17206' })
	g = rules.action(g, 'Allies', 'prelude_end_seg1', {})
	g = rules.action(g, 'Allies', 'prelude_choose_option', { key: 'yes' })
	g = rules.action(g, 'Allies', 'prelude_pay_cards', { cards: ['US#1'] })
	ok(g.prelude.pending == null, 'search_deck 无候选，不挂起')
	ok(!played(g, '18000') && !played(g, '17203'), '【核心】tag 守卫拦下真实顶牌，未误打')
	ok((g.prelude.decks[US] || []).indexOf('18000') >= 0, '顶牌 18000 仍在牌堆')
	ok(logs(g).some(x => x.indexOf('前奏牌堆顶不是') >= 0), '日志：牌堆顶不是[大萧条]，跳过')
}

ln('')
ln('总计 PASS=' + pass + ' FAIL=' + fail)
process.exit(fail ? 1 : 0)
