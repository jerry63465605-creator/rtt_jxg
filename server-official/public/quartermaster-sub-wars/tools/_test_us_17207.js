/*
 * US-P5d 美国前奏 17207 民间资源保护
 *   [持续][大萧条]检视前奏牌堆，选择并打出1张[军备卡]。
 *   [军备卡][资源再分配]时，可弃置[大萧条]和手牌共2张：额外找出1张[战略卡]。
 * 口径：[战略卡]=基本卡(BASIC)；仅美国资源再分配时、随正常资源再分配一并额外找1张基本卡。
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
const I = rules._internal

/* 前奏期盘面：美国前奏手牌含 17207，前奏牌堆含 1 张 ARMAMENT(17211) */
function preludeFresh() {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = US
	g.prelude.turn_phase = 'action'
	g.prelude.hands[US] = ['17207']
	g.prelude.decks[US] = ['17211', '17203']
	g.current_nation = US
	g.active = 'Allies'
	return g
}

/* 正式局盘面：美国桌面含 17207 + 17555，资源再分配阶段 */
function formalFresh(opts) {
	opts = opts || {}
	let g = rules.setup(20261127, '', {})
	g.opening = null
	g.neutral[US] = false
	g.table[US] = opts.table || ['17207', '17555']
	g.hands[US] = opts.hand || ['USD#1', 'USD#2', 'USD#3', 'USD#4', '17538#9']
	g.current_nation = opts.nation || US
	g.turn_phase = PH.RESOURCE
	g.active = opts.active || 'Allies'
	g.play_done = {}
	return g
}
function basics(g) { return I.deck_basics(g, US) }
function hasTable(g, face) { return (g.table[US] || []).some(x => String(x).split('#')[0] === String(face)) }
function hasHand(g, id) { return ((g.hands[US] || []).indexOf(id) >= 0) }
function preludePlayed(g, face) { return ((g.prelude.played || {})[US] || []).map(String).indexOf(String(face)) >= 0 }

ln('=== 0) 结构、TAGS、STATUS_EFFECTS 显示条目 ===')
{
	preludeFresh()
	ok(JSON.stringify(TAGS['大萧条']) === JSON.stringify(['17204', '17205', '17207']), 'TAGS[大萧条] 含 17207')
	ok(!!EFFECTS['17207'] && EFFECTS['17207'].persistent === true, '17207 有 DSL 且 persistent:true')
	ok(EFFECTS['17207'].seg1.effect[0].op === 'search_deck' &&
		EFFECTS['17207'].seg1.effect[0].deck === 'prelude' &&
		EFFECTS['17207'].seg1.effect[0].type === 'ARMAMENT' &&
		EFFECTS['17207'].seg1.effect[0].to === 'table_response', 'seg1 = 检视前奏牌堆选1张[军备卡]暗置(to:table_response)')
	ok(!EFFECTS['17207'].seg2, '无前奏 seg2（第二段是正式局资源再分配触发）')
}

ln('')
ln('=== 1) 前奏 seg1：检视前奏牌堆选 ARMAMENT 暗置 + persistent 明置来源 ===')
{
	let g = preludeFresh()
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17207' })
	const pd = g.prelude.pending
	ok(pd && pd.kind === 'search_deck' && pd.deck === 'prelude' && pd.to === 'table_response' &&
		pd.candidates.indexOf('17211') >= 0, '挂起 search_deck（前奏牌堆、ARMAMENT、暗置）')
	ok(pd && pd.candidates.indexOf('17203') < 0, '非 ARMAMENT 牌 17203 不在候选')
	g = rules.action(g, 'Allies', 'prelude_search_pick', { card: '17211' })
	ok((g.table_responses || []).some(x => String(x.card_id) === '17211' && x.nation === US),
		'【核心】军备卡 17211 暗置到响应区')
	ok(preludePlayed(g, '17207'), '17207 记入 P.played（persistent 明置来源）')
	ok(g.log.some(x => String(x).indexOf('暗置于桌面') >= 0), '日志：暗置于桌面')
}

ln('')
ln('=== 2) 正式局美国资源再分配：正常弃3换1 + 额外弃2 + 额外找1基本卡 ===')
{
	let g = formalFresh()
	const b = basics(g)
	ok(b.length >= 2, '正式牌堆有 >=2 张基本卡')
	const v = rules.view(g, 'allies')
	ok(v.rs_extra_depression === true, 'view.rs_extra_depression 开启')
	ok((v.rs_depression_table_cands || []).some(c => String(c.card).split('#')[0] === '17207'),
		'view 候选含桌面[大萧条]卡 17207')
	const va = rules.view(g, 'axis')
	ok(!va.rs_extra_depression && (va.rs_depression_table_cands || []).length === 0, '轴心阵营看不到额外找牌')
	const handBefore = (g.hands[US] || []).length
	g = rules.action(g, 'Allies', 'resource_swap', {
		discard: ['USD#1', 'USD#2', 'USD#3'], take: b[0].id,
		extra_drop: ['17207', 'USD#4'], extra_take: b[1].id,
	})
	ok(hasHand(g, b[0].id) && hasHand(g, b[1].id), '【核心】正常 + 额外共 2 张基本卡入手')
	/* 正常弃 3 手牌 + 额外弃 1 桌面(17207)+1 手牌(USD#4) = 手牌弃 4 张，得 2 张基本卡，净 -2 */
	ok((g.hands[US] || []).length === handBefore - 4 + 2, '手牌弃 4 张得 2 张，净 -2')
	ok(!hasTable(g, '17207') && hasTable(g, '17555'), '【核心】桌面 17207 被弃，17555 保留')
	ok(!hasHand(g, 'USD#1') && !hasHand(g, 'USD#2') && !hasHand(g, 'USD#3') && !hasHand(g, 'USD#4'),
		'4 张手牌代价均已弃')
	ok(g.resource_swaps[US] === 1, '资源再分配次数只记 1 次')
	ok(g.log.some(x => String(x).indexOf('民间资源保护') >= 0 && String(x).indexOf('额外找出 1 张基本卡') >= 0),
		'日志：额外找出 1 张基本卡（保密，不含卡名）')
	ok(!g.log.some(x => String(x).indexOf('换取基本卡《') >= 0), '日志不含具体基本卡名（保密）')
}

ln('')
ln('=== 3) 仅正常资源再分配（不启用额外）不受影响 ===')
{
	let g = formalFresh()
	const b = basics(g)
	g = rules.action(g, 'Allies', 'resource_swap', { discard: ['USD#1', 'USD#2', 'USD#3'], take: b[0].id })
	ok(hasHand(g, b[0].id) && !hasHand(g, b[1].id), '仅换得 1 张基本卡')
	ok(hasTable(g, '17207') && hasTable(g, '17555'), '桌面 17207/17555 未动')
	ok((g.hands[US] || []).indexOf('USD#4') >= 0, 'USD#4 未弃')
}

ln('')
ln('=== 4) 额外参数非法时被拒（正常换取也不执行） ===')
{
	/* 额外弃牌不足 2 张 */
	let g1 = formalFresh()
	let b = basics(g1)
	g1 = rules.action(g1, 'Allies', 'resource_swap', {
		discard: ['USD#1', 'USD#2', 'USD#3'], take: b[0].id,
		extra_drop: ['17207'], extra_take: b[1].id,
	})
	ok(g1.resource_swaps[US] == null && hasTable(g1, '17207'), '额外弃牌不足 2 张被拒，正常换取未执行')
	/* 额外弃牌与正常代价重叠 */
	let g2 = formalFresh()
	b = basics(g2)
	g2 = rules.action(g2, 'Allies', 'resource_swap', {
		discard: ['USD#1', 'USD#2', 'USD#3'], take: b[0].id,
		extra_drop: ['USD#1', 'USD#4'], extra_take: b[1].id,
	})
	ok(g2.resource_swaps[US] == null && hasTable(g2, '17207'), '额外弃牌与正常代价重叠被拒')
	/* 额外 take 与正常 take 相同 */
	let g3 = formalFresh()
	b = basics(g3)
	g3 = rules.action(g3, 'Allies', 'resource_swap', {
		discard: ['USD#1', 'USD#2', 'USD#3'], take: b[0].id,
		extra_drop: ['17207', 'USD#4'], extra_take: b[0].id,
	})
	ok(g3.resource_swaps[US] == null && hasTable(g3, '17207'), '额外 take 与正常 take 相同被拒')
	/* 只给 extra_drop 不给 extra_take */
	let g4 = formalFresh()
	b = basics(g4)
	g4 = rules.action(g4, 'Allies', 'resource_swap', {
		discard: ['USD#1', 'USD#2', 'USD#3'], take: b[0].id,
		extra_drop: ['17207', 'USD#4'],
	})
	ok(g4.resource_swaps[US] == null && hasTable(g4, '17207'), '缺 extra_take 被拒')
}

ln('')
ln('=== 5) 不开启/条件不满足 ===')
{
	/* 无 17207：额外参数被忽略（不报错、不额外弃牌找牌） */
	let g1 = formalFresh({ table: ['17555'] })
	let b = basics(g1)
	g1 = rules.action(g1, 'Allies', 'resource_swap', {
		discard: ['USD#1', 'USD#2', 'USD#3'], take: b[0].id,
		extra_drop: ['17555', 'USD#4'], extra_take: b[1].id,
	})
	ok(g1.resource_swaps[US] === 1 && !hasHand(g1, b[1].id), '桌面无 17207 时不触发额外找牌')
	/* 桌面无 17207 时 rs_extra_depression=false */
	let g2 = formalFresh({ table: ['17555'] })
	ok(rules.view(g2, 'allies').rs_extra_depression === false, '桌面无 17207 时 rs_extra_depression=false')
	/* 牌堆 BASIC 不足 2 张（无法挑 2 张不同基本卡）时 rs_extra_depression=false */
	let g2b = formalFresh()
	g2b.decks[US] = [basics(g2b)[0].id]
	ok(rules.view(g2b, 'allies').rs_extra_depression === false, '牌堆 BASIC 不足 2 张时 rs_extra_depression=false')
	/* 非美国：view 不开启 */
	let g3 = formalFresh({ nation: '德国', active: 'Axis' })
	ok(rules.view(g3, 'axis').rs_extra_depression === false, '非美国阵营 rs_extra_depression=false')
}

ln('')
ln('总计 PASS=' + pass + ' FAIL=' + fail)
process.exit(fail ? 1 : 0)
