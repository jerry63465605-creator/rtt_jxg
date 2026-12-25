/*
 * US-P4 美国前奏 17201 隔离演说
 *   [紧张度+1] 所有敌方国家损耗1张前奏牌。获得1分。[除非任一敌方国家弃置1张手牌] 美国结束中立。
 * 玩家口径：美国立刻结束中立，执行正式的一切结束中立效果，并触发开局自带桌面状态 17555「大萧条的余波」。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const US = '美国'
const US_SPACE = D.id_of('美国')
const BRITAIN = D.id_of('不列颠')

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
	g.prelude.hands[US] = ['17201']
	if (opts.axisHand === false) {
		for (const n of ['德国', '日本', '意大利']) g.hands[n] = []
	}
	g.current_nation = US
	g.active = 'Allies'
	return g
}
function toAsk(g) {
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17201' })
	g = rules.action(g, 'Allies', 'prelude_end_seg1', {})
	g = rules.action(g, 'Allies', 'prelude_choose_option', { key: 'yes' })
	return g
}
function markersUS(g) { return ((g.markers || {})[US_SPACE] || []).length }
function has17555(g) { return (g.table[US] || []).some(x => String(x).split('#')[0] === '17555') }

ln('=== 0) 结构、进牌堆、开局自带 17555 桌面状态 ===')
{
	const g = fresh()
	const usAll = (g.prelude.decks[US] || []).concat(g.prelude.hands[US] || []).map(String)
	ok(!!EFFECTS['17201'], '17201 有 DSL 条目')
	ok(usAll.indexOf('17201') >= 0, '17201 自动进美国前奏牌堆')
	ok(has17555(g), '开局自带桌面状态 17555 大萧条的余波')
	ok(g.neutral[US] === true && I.is_neutral(g, US), '开局美国中立')
	const def = EFFECTS['17201']
	ok(def.seg1.cost[0].delta === 1 &&
		def.seg1.effect[0].op === 'attrition_prelude' && def.seg1.effect[0].n === 1 &&
		def.seg1.effect[1].op === 'score' && def.seg1.effect[1].n === 1, 'seg1 = tension+1 + 所有敌方损耗1张 + 得1分')
	ok(def.seg2.blocker.enemies === true &&
		def.seg2.effect[0].op === 'end_neutrality', 'seg2 = 任一敌方 blocker + end_neutrality')
}

ln('')
ln('=== 1) seg1 + seg2 blocker 挂起问轴心三国 ===')
{
	let g = fresh()
	const t0 = g.prelude.tension, a0 = g.score.allies || 0
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17201' })
	ok(g.prelude.tension === t0 + 1, '紧张度 +1')
	ok((g.score.allies || 0) === a0 + 1, '美国得 1 分（同盟分）')
	ok(g.prelude.resolving.stage === 'seg1_done', '停在 seg1_done')
	g = rules.action(g, 'Allies', 'prelude_end_seg1', {})
	g = rules.action(g, 'Allies', 'prelude_choose_option', { key: 'yes' })
	const pd = g.prelude.pending
	ok(pd && pd.kind === 'ask_enemy' && pd.answerer === '德国' &&
		pd.answerers.slice().sort().join(',') === ['德国', '日本', '意大利'].sort().join(','),
		'blocker 挂起问轴心三国（德/日/意）')
	ok(g.neutral[US] === true, '此时仍中立')
}

ln('')
ln('=== 2) 任一敌方弃牌 -> 阻止，美国保持中立、17555 不触发 ===')
{
	let g = fresh()
	g = toAsk(g)
	const answerer = g.prelude.pending.answerer
	const dropCard = g.hands[answerer][0]
	g = rules.action(g, 'Axis', 'prelude_enemy_answer', { drop: [dropCard] })
	ok(I.is_neutral(g, US) === true, '【核心】任一敌方弃牌 -> 美国仍中立')
	ok(!g.us_depression_offer, '17555 未触发')
	ok((rules.view(g, 'allies').actions || {}).us_depression_use == null, '白名单无 us_depression_use')
}

ln('')
ln('=== 3) 全不弃 -> 美国立刻结束中立 + 17555 触发 + 白名单可达 + 奖励动作 ===')
{
	let g = fresh()
	g = toAsk(g)
	for (let i = 0; i < 3; i++) {
		if (!g.prelude.pending) break
		g = rules.action(g, 'Axis', 'prelude_enemy_answer', { pass: true })
	}
	ok(g.neutral[US] === false && g.neutral_reason[US] === '隔离演说', '【核心】美国立刻结束中立（原因=隔离演说）')
	ok(I.is_neutral(g, US) === false && I.has_ended_neutral(g, US) === true, 'is_neutral=false / has_ended_neutral=true')
	ok(rules.view(g, 'allies').neutral[US] === false, 'view.neutral[美国]=false')
	ok(I.neutral_attack_check(g, US, '德国').ok === true, '派生：美国可对轴心发动战斗')
	ok(I.neutral_build_check(g, US, BRITAIN).ok === true, '派生：中立禁建（不列颠）解除')
	ok(g.us_depression_offer === true, '【核心】17555 大萧条的余波发动')
	ok((rules.view(g, 'allies').actions || {}).us_depression_use === 1,
		'【核心】前奏期白名单含 us_depression_use（防死锁）')

	const mk0 = markersUS(g)
	g = rules.action(g, 'Allies', 'us_depression_use', {})
	ok(markersUS(g) === mk0 + 1, '【核心】弃 17555 -> <美国> +1 计分标记')
	ok(!g.us_depression_offer && !has17555(g), '奖励后 offer 清空、17555 已弃')
}

ln('')
ln('=== 4) 所有敌方手牌均 <1 -> 不问直接结束中立 + 17555 触发 ===')
{
	let g = fresh({ axisHand: false })
	g = toAsk(g)
	ok(!g.prelude.pending, '无 ask_enemy 挂起')
	ok(g.neutral[US] === false && g.us_depression_offer === true, '【核心】直接结束中立且 17555 触发')
	ok((rules.view(g, 'allies').actions || {}).us_depression_use === 1, '白名单可达')
}

ln('')
ln('=== 5) 幂等：重复 end_neutral 返回 false ===')
{
	let g = fresh()
	g = toAsk(g)
	for (let i = 0; i < 3; i++) {
		if (!g.prelude.pending) break
		g = rules.action(g, 'Axis', 'prelude_enemy_answer', { pass: true })
	}
	ok(I.end_neutral(g, US, '重复') === false, '重复结束中立不生效')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
