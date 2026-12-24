/*
 * IT-P5 意大利前奏 11303 十二群岛基地（等效变换实现字面「若」）
 *   [紧张度+1] 在<地中海>征召1支海军。[若英国弃置1张手牌] 失去3分。
 *   等效实现：seg1 先 -3，seg2 标准 blocker「除非英国弃 1 手牌，否则 +3」抵消。
 *   英国弃牌 -> 净 -3；英国不弃 / 无手牌 -> 净 0。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const IT = '意大利'
const UK = '英国'
const MED = D.id_of('地中海')

function fresh(hand, ukHand) {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = IT
	g.prelude.turn_phase = 'action'
	g.prelude.hands[IT] = hand || ['11303']
	if (ukHand != null) g.hands[UK] = ukHand
	/* 清空地中海存量部队，确保征召海军可成功（recruit 不预筛） */
	for (const p of Object.keys(g.location || {})) {
		if (Number(g.location[p]) === Number(MED)) delete g.location[p]
	}
	g.current_nation = IT
	g.active = 'Axis'
	return g
}
function naviesIn(g, spaceId, nation) {
	return Object.keys(g.location || {}).filter(id =>
		g.location[id] === spaceId && g.piece_nation[id] === nation &&
		g.piece_type[id] === 'navy').length
}
function toBlocker(g) {
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11303' })
	g = rules.action(g, 'Axis', 'prelude_end_seg1', {})
	const ch = (rules.view(g, 'Axis').prelude || {}).pending
	if (ch && ch.kind === 'choice') g = rules.action(g, 'Axis', 'prelude_choose_option', { key: 'yes' })
	return g
}
function ax(g) { return g.score.axis || 0 }

ln('=== 0) 结构与进牌堆 ===')
{
	const g = fresh()
	const itAll = (g.prelude.decks[IT] || []).concat(g.prelude.hands[IT] || []).map(String)
	ok(!!EFFECTS['11303'], '11303 有 DSL 条目')
	ok(itAll.indexOf('11303') >= 0, '11303 自动进意大利前奏牌堆')
	const def = EFFECTS['11303']
	ok(def.seg1.cost[0].op === 'tension' && def.seg1.cost[0].delta === 1, 'seg1 tension+1')
	ok(def.seg1.effect.some(e => e.op === 'recruit' && e.space === '地中海' && e.type === 'navy'),
		'seg1 地中海征召海军')
	ok(def.seg1.effect.some(e => e.op === 'score' && e.n === -3), 'seg1 先 -3')
	ok(def.seg2.blocker.targets[0] === UK && def.seg2.effect[0].op === 'score' && def.seg2.effect[0].n === 3,
		'seg2 blocker(英国) +3')
}

ln('')
ln('=== 1) seg1 即时效果 ===')
{
	let g = fresh(['11303'], ['UK#CARD1'])
	const t0 = g.prelude.tension, a0 = ax(g), n0 = naviesIn(g, MED, IT)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11303' })
	ok(g.prelude.tension === t0 + 1, '紧张度 +1')
	ok(naviesIn(g, MED, IT) === n0 + 1, '地中海征召 1 支意大利海军')
	ok(ax(g) === a0 - 3, 'seg1 先失 3 分')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'seg1_done', '停在 seg1_done')
	g = rules.action(g, 'Axis', 'prelude_end_seg1', {})
	ok(g.prelude.pending && g.prelude.pending.kind === 'choice', '弹执行/跳过')
	g = rules.action(g, 'Axis', 'prelude_choose_option', { key: 'yes' })
	ok(g.prelude.pending && g.prelude.pending.kind === 'ask_enemy' &&
		g.prelude.pending.answerer === UK, 'blocker 挂起，先问英国')
}

ln('')
ln('=== 2) 英国弃 1 张手牌 -> 阻止 +3 -> 净 -3（等效「若英国弃牌则失3分」）===')
{
	let g = fresh(['11303'], ['UK#CARD1'])
	const a0 = ax(g), t0 = g.prelude.tension
	g = toBlocker(g)
	const h0 = g.hands[UK].length
	g = rules.action(g, 'Allies', 'prelude_enemy_answer', { drop: ['UK#CARD1'] })
	ok(g.hands[UK].length === h0 - 1, '英国弃置 1 张手牌')
	ok(ax(g) === a0 - 3, '【核心】净失 3 分')
	ok(g.prelude.tension === t0 + 1, '紧张度仍 +1')
}

ln('')
ln('=== 3) 英国不弃牌 -> +3 抵消 -> 净 0 ===')
{
	let g = fresh(['11303'], ['UK#CARD1'])
	const a0 = ax(g)
	g = toBlocker(g)
	g = rules.action(g, 'Allies', 'prelude_enemy_answer', { pass: true })
	ok(ax(g) === a0, '【核心】净 0 分（不失分）')
}

ln('')
ln('=== 4) 英国无手牌 -> 无人付得起 -> 直接 +3 抵消 -> 净 0 ===')
{
	let g = fresh(['11303'], [])
	const a0 = ax(g)
	g = toBlocker(g)
	ok(!g.prelude.pending, '无 ask_enemy 挂起')
	ok(ax(g) === a0, '【核心】净 0 分')
}

ln('')
ln('=== 5) 跳过第二段 -> 保留 -3（对照）===')
{
	let g = fresh(['11303'], ['UK#CARD1'])
	const a0 = ax(g)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11303' })
	g = rules.action(g, 'Axis', 'prelude_end_seg1', {})
	g = rules.action(g, 'Axis', 'prelude_choose_option', { key: 'no' })
	ok(ax(g) === a0 - 3, '跳过第二段时保留 seg1 的 -3')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
