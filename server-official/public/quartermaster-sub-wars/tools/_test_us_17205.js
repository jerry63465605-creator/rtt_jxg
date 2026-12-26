/*
 * US-P5c 美国前奏 17205 整顿经济
 *   [持续][大萧条]<美国>增加1个计分标记。
 *   计分阶段开始时，可弃置[大萧条]和手牌共3张：弃置[大萧盘的余波]。
 * 复用 US-P5b 组合弃牌底座（follow:'discard_17555'）。
 * 真实引擎路径：rules.setup(...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const { EFFECTS, TAGS } = require(path.join(__dirname, '..', 'prelude', 'cards.js'))

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const US = '美国'
const PH = rules._internal.PH
const US_SPACE = rules._internal.space_id_of('美国')

/* 前奏期盘面：美国前奏手牌含 17205 */
function preludeFresh() {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = US
	g.prelude.turn_phase = 'action'
	g.prelude.hands[US] = ['17205']
	g.current_nation = US
	g.active = 'Allies'
	return g
}

/* 正式局盘面：美国桌面含 17205 + 17555，处于补给阶段（下一步 next_phase 进计分阶段） */
function formalFresh(opts) {
	opts = opts || {}
	let g = rules.setup(20261127, '', {})
	g.opening = null
	g.neutral[US] = false
	g.table[US] = opts.table || ['17205', '17555']
	g.hands[US] = opts.hand || ['USD#1', 'USD#2', 'USD#3', '17538#9']
	g.current_nation = US
	g.turn_phase = opts.phase || PH.SUPPLY
	g.active = opts.active || 'Allies'
	g.play_done = {}
	return g
}
/* 推进到美国计分阶段开始（真实 next_phase 动作） */
function toScoring(g) { return rules.action(g, 'Allies', 'next_phase', {}) }
function markersUS(g) { return ((g.markers || {})[US_SPACE] || []).length }
function hasTable(g, face) { return (g.table[US] || []).some(x => String(x).split('#')[0] === String(face)) }
function preludePlayed(g, face) { return ((g.prelude.played || {})[US] || []).map(String).indexOf(String(face)) >= 0 }

ln('=== 0) 结构、TAGS、STATUS_EFFECTS 显示条目 ===')
{
	preludeFresh()
	ok(JSON.stringify(TAGS['大萧条']) === JSON.stringify(['17204', '17205', '17207']), 'TAGS[大萧条] 含 17205')
	ok(!!EFFECTS['17205'] && EFFECTS['17205'].persistent === true, '17205 有 DSL 且 persistent:true')
	ok(EFFECTS['17205'].seg1.effect[0].op === 'marker' &&
		EFFECTS['17205'].seg1.effect[0].space === '美国' &&
		EFFECTS['17205'].seg1.effect[0].delta === 1, 'seg1 = <美国>增加1个计分标记')
	ok(!EFFECTS['17205'].seg2, '无前奏 seg2（第二段是正式局触发）')
}

ln('')
ln('=== 1) 前奏 seg1：<美国>+1 计分标记 + persistent 明置来源 ===')
{
	let g = preludeFresh()
	const m0 = markersUS(g)
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17205' })
	ok(markersUS(g) === m0 + 1, '【核心】<美国>计分标记 +1')
	ok(preludePlayed(g, '17205'), '17205 记入 P.played（persistent 明置来源）')
	ok(g.prelude.resolving.stage === 'settled', '无第二段，进入待推进')
	ok(g.log.some(x => String(x).indexOf('计分标记 +1') >= 0), '日志：<美国> 计分标记 +1')
}

ln('')
ln('=== 2) 正式局美国计分阶段开始：武装 offer + 白名单 + view 阵营裁剪 ===')
{
	let g = toScoring(formalFresh())
	ok(g.depression_offer && g.depression_offer.source === '17205' &&
		g.depression_offer.need === 3 && g.depression_offer.follow === 'discard_17555',
		'【核心】美国计分阶段开始武装 depression_offer(source:17205, follow:discard_17555)')
	const v = rules.view(g, 'allies')
	ok(v.actions && v.actions.depression_play === 1, '白名单含 depression_play')
	ok(v.depression_play && v.depression_play.follow === 'discard_17555' &&
		v.depression_play.source === '17205', 'view 下发 source/follow')
	ok(v.depression_play && v.depression_play.table_cands.some(c => String(c.card).split('#')[0] === '17205'),
		'view 候选含桌面[大萧条]卡 17205')
	ok(v.depression_play && v.depression_play.hand_cands.length === 4, 'view 候选含美国正式手牌')
	const va = rules.view(g, 'axis')
	ok(!va.depression_play && !(va.actions && va.actions.depression_play), '轴心阵营看不到 depression_play')
	ok((v.table_status || []).some(s => String(s.card).split('#')[0] === '17205'), 'STATUS_EFFECTS[17205] 使桌面卡可见')
}

ln('')
ln('=== 3) 组合弃牌（桌面1+手牌2=3）→ 弃置[大萧盘的余波] ===')
{
	let g = toScoring(formalFresh())
	g = rules.action(g, 'Allies', 'depression_play', { drop: ['17205', 'USD#1', 'USD#2'] })
	ok(!g.depression_offer, 'offer 已清空')
	ok(!hasTable(g, '17205') && !hasTable(g, '17555'), '【核心】桌面 17205 被弃且 17555 被弃置')
	ok(!g.us_depression_offer, '17555 结束中立奖励 offer 一并清除')
	ok((g.hands[US] || []).indexOf('USD#1') < 0 && (g.hands[US] || []).indexOf('USD#2') < 0, '2 张手牌已弃')
	ok((g.hands[US] || []).indexOf('USD#3') >= 0, '未选手牌保留')
	ok(g.log.some(x => String(x).indexOf('整顿经济') >= 0 && String(x).indexOf('弃置[大萧盘的余波]') >= 0),
		'日志：组合弃牌 + 弃置[大萧盘的余波]')
}

ln('')
ln('=== 4) 跳过：offer 清空，桌面/手牌不变 ===')
{
	let g = toScoring(formalFresh())
	g = rules.action(g, 'Allies', 'depression_play', { skip: true })
	ok(!g.depression_offer, 'offer 清空')
	ok(hasTable(g, '17205') && hasTable(g, '17555'), '桌面 17205/17555 未动')
	ok((g.hands[US] || []).length === 4, '手牌未动')
}

ln('')
ln('=== 5) 门禁与非法参数 ===')
{
	let g = formalFresh()
	g = rules.action(g, 'Allies', 'depression_play', { drop: ['17205', 'USD#1', 'USD#2'] })
	ok(hasTable(g, '17555'), '无 offer 时动作被拒')
	let g2 = toScoring(formalFresh())
	const snap = JSON.stringify(g2.table[US])
	g2 = rules.action(g2, 'Axis', 'depression_play', { drop: ['17205', 'USD#1', 'USD#2'] })
	ok(JSON.stringify(g2.table[US]) === snap && g2.depression_offer, '轴心阵营无法代打')
	let g3 = toScoring(formalFresh())
	g3 = rules.action(g3, 'Allies', 'depression_play', { drop: ['17205', 'USD#1'], play: '17538#9' })
	ok(g3.depression_offer && hasTable(g3, '17555'), 'drop 不足 3 张被拒（且 play 参数对此 follow 无效）')
	let g4 = toScoring(formalFresh())
	g4 = rules.action(g4, 'Allies', 'depression_play', { drop: ['17205', 'USD#1', 'USD#2'], play: '17538#9' })
	ok(!g4.depression_offer && !hasTable(g4, '17555'), 'follow=discard_17555 忽略 play 参数仍成功弃置 17555')
}

ln('')
ln('=== 6) 不武装情形 ===')
{
	/* 17555 不在桌面（已被 us_depression_use 消费） */
	let g1 = toScoring(formalFresh({ table: ['17205'] }))
	ok(!g1.depression_offer, '17555 不在桌面则不武装')
	/* 无 17205 */
	let g2 = toScoring(formalFresh({ table: ['17555'] }))
	ok(!g2.depression_offer, '桌面无 17205 不武装')
	/* 候选池不足 3（桌面 17205+17555=2，手牌仅 1 张非 STATUS，进计分先不消费 17555） */
	let g3 = toScoring(formalFresh({ table: ['17205', '17555'], hand: ['USD#1'] }))
	ok(!g3.depression_offer, '候选池（桌面[大萧条]+手牌）不足 3 张不武装')
	/* 非美国计分阶段：德国计分阶段 */
	let g4 = formalFresh({ phase: PH.SUPPLY, active: 'Axis' })
	g4.current_nation = '德国'
	g4 = rules.action(g4, 'Axis', 'next_phase', {})
	ok(!g4.depression_offer, '非美国计分阶段不武装')
}

ln('')
ln('总计 PASS=' + pass + ' FAIL=' + fail)
process.exit(fail ? 1 : 0)
