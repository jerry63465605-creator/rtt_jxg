/*
 * IT-P4 意大利前奏 11306 美国优先（方案 B：两段分离避重复扣代价）
 *   [紧张度-1] [除非美国弃置1张手牌] 获得3分。
 *   seg1 = tension-1（无 effect）；seg2 = blocker(美国弃1手牌) + score+3。
 *   照抄 18409 天羽声明结构：blocker 段无 cost，恢复重入不重复付代价。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const IT = '意大利'
const US = '美国'

function fresh(hand, tension, usHand) {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = IT
	g.prelude.turn_phase = 'action'
	g.prelude.hands[IT] = hand || ['11306']
	if (tension != null) g.prelude.tension = tension
	if (usHand != null) g.hands[US] = usHand
	g.current_nation = IT
	g.active = 'Axis'
	return g
}
function toBlocker(g) {
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11306' })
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
	ok(!!EFFECTS['11306'], '11306 有 DSL 条目')
	ok(itAll.indexOf('11306') >= 0, '11306 自动进意大利前奏牌堆')
	const def = EFFECTS['11306']
	ok(def.seg1 && def.seg1.cost[0].op === 'tension' && def.seg1.cost[0].delta === -1 &&
		!def.seg1.effect, 'seg1 = tension-1 且无 effect')
	ok(def.seg2 && def.seg2.blocker && def.seg2.blocker.targets[0] === US &&
		def.seg2.effect[0].op === 'score' && def.seg2.effect[0].n === 3,
		'seg2 = blocker(美国) + score+3 且无 cost')
}

ln('')
ln('=== 1) 防重复扣：tension=3 -> seg1 后 2 -> 全程 2 ===')
{
	let g = fresh(['11306'], 3, ['US#CARD1'])
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11306' })
	ok(g.prelude.tension === 2, '仅 seg1 扣一次紧张度 3->2')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'seg1_done', '停在 seg1_done')
	g = rules.action(g, 'Axis', 'prelude_end_seg1', {})
	const pd = g.prelude.pending
	ok(pd && pd.kind === 'choice' && pd.options.every(o => o.enabled), '弹出执行/跳过两项都可用')
	g = rules.action(g, 'Axis', 'prelude_choose_option', { key: 'yes' })
	const bd = g.prelude.pending
	ok(bd && bd.kind === 'ask_enemy' && bd.answerer === US, 'blocker 挂起，先问美国')
	ok(g.prelude.tension === 2, '挂起阶段 tension 仍为 2')
	g = rules.action(g, 'Allies', 'prelude_enemy_answer', { pass: true })
	ok(g.prelude.tension === 2, '【核心】美国不弃牌后 tension 仍为 2（不重复扣）')
	ok(ax(g) === 3, '【核心】美国不弃牌 -> 意大利得 3 分')
}

ln('')
ln('=== 2) 美国弃牌阻止 -> 不得分，tension 仍只扣一次 ===')
{
	let g = fresh(['11306'], 3, ['US#CARD1'])
	const a0 = ax(g)
	g = toBlocker(g)
	const h0 = g.hands[US].length
	g = rules.action(g, 'Allies', 'prelude_enemy_answer', { drop: ['US#CARD1'] })
	ok(g.hands[US].length === h0 - 1, '美国弃置 1 张手牌')
	ok(ax(g) === a0, '【核心】阻止 -> 意大利不得分')
	ok(g.prelude.tension === 2, 'tension 仅扣一次（3->2）')
}

ln('')
ln('=== 3) 美国无手牌 -> 无人付得起，直接结算 ===')
{
	let g = fresh(['11306'], 3, [])
	const a0 = ax(g)
	g = toBlocker(g)
	ok(!g.prelude.pending, '无 ask_enemy 挂起')
	ok(ax(g) === a0 + 3, '直接得 3 分')
	ok(g.prelude.tension === 2, 'tension 仅扣一次')
}

ln('')
ln('=== 4) 跳过第二段 -> 不得分，tension 仍扣一次 ===')
{
	let g = fresh(['11306'], 3, ['US#CARD1'])
	const a0 = ax(g)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11306' })
	g = rules.action(g, 'Axis', 'prelude_end_seg1', {})
	g = rules.action(g, 'Axis', 'prelude_choose_option', { key: 'no' })
	ok(ax(g) === a0, '跳过 -> 不得分')
	ok(g.prelude.tension === 2, 'tension 仅扣一次')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
