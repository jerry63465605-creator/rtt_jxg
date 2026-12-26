/*
 * US-P5b 美国前奏 17204 振兴公共事业
 *   [持续][大萧条]检视牌堆前10张牌，选择并打出1张[状态卡]。
 *   打出[事件卡]后，可弃置[大萧条]和手牌共3张：打出1张[状态卡]。
 * 底座批：引入正式局「弃[大萧条]+手牌共N张」组合代价底座，供 US-P5c/d 复用。
 * 真实引擎路径：rules.setup(...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const { EFFECTS, TAGS } = require(path.join(__dirname, '..', 'prelude', 'cards.js'))

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const US = '美国'
const PH_PLAY = rules._internal.PH.PLAY
const STATUS_IN_DECK = '17543#16'   /* 正式牌堆顶 10 内的 STATUS 卡（雷达） */

/* 前奏期盘面：美国前奏手牌含 17204；seg1 查【正式牌堆】前10选 STATUS */
function preludeFresh() {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = US
	g.prelude.turn_phase = 'action'
	g.prelude.hands[US] = ['17204']
	g.current_nation = US
	g.active = 'Allies'
	return g
}

/* 正式局盘面：美国桌面含 17204（模拟前奏持续明置），隔离 17555 前置弃牌与中立以单测 17204 */
function formalFresh(opts) {
	opts = opts || {}
	let g = rules.setup(20261127, '', {})
	g.opening = null
	g.neutral[US] = false
	g.table[US] = opts.table || ['17204']
	g.hands[US] = opts.hand || ['17525#1', 'USD#1', 'USD#2', 'USD#3', '17538#9']
	g.current_nation = US
	g.turn_phase = PH_PLAY
	g.active = 'Allies'
	g.play_done = {}
	return g
}
/* 打出一张分步 EVENT(17525) 并走完，触发正式局 event 结算完成 */
function playEvent(g) {
	g = rules.action(g, 'Allies', 'play_card', { card: '17525#1' })
	for (let i = 0; i < 4 && g.pending_event_step; i++)
		g = rules.action(g, 'Allies', 'event_step_next', {})
	return g
}
function hasTable(g, face) { return (g.table[US] || []).some(x => String(x).split('#')[0] === String(face)) }
function hasHand(g, id) { return ((g.hands[US] || []).indexOf(id) >= 0) }
function preludePlayed(g, face) { return ((g.prelude.played || {})[US] || []).map(String).indexOf(String(face)) >= 0 }
function preludeLogs(g) { return g.log.filter(x => String(x).indexOf('【前奏】') === 0) }

ln('=== 0) 结构、TAGS、STATUS_EFFECTS 显示条目 ===')
{
	preludeFresh()
	ok(JSON.stringify(TAGS['大萧条']) === JSON.stringify(['17204', '17205', '17207']), 'TAGS[大萧条] 含 17204')
	ok(!!EFFECTS['17204'] && EFFECTS['17204'].persistent === true, '17204 有 DSL 且 persistent:true')
	ok(EFFECTS['17204'].seg1.effect[0].op === 'search_deck' &&
		EFFECTS['17204'].seg1.effect[0].topN === 10 &&
		EFFECTS['17204'].seg1.effect[0].pickType === 'STATUS' &&
		EFFECTS['17204'].seg1.effect[0].to === 'auto', 'seg1 = 检视前10选1张[状态卡](to:auto)')
	ok(!EFFECTS['17204'].seg2, '无前奏 seg2（第二段是正式局触发）')
}

ln('')
ln('=== 1) 前奏 seg1：检视正式牌堆前10选 STATUS 明置桌面 + persistent 明置 ===')
{
	let g = preludeFresh()
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17204' })
	const pd = g.prelude.pending
	ok(pd && pd.kind === 'search_deck' && pd.topN === 10 && pd.pickType === 'STATUS' &&
		pd.to === 'auto' && pd.deck === 'formal' && pd.candidates.length === 10,
		'挂起 search_deck（正式牌堆前10、pickType:STATUS、to:auto）')
	ok(pd && pd.candidates.indexOf(STATUS_IN_DECK) >= 0, 'STATUS 卡 ' + STATUS_IN_DECK + ' 在候选')
	g = rules.action(g, 'Allies', 'prelude_search_pick', { card: STATUS_IN_DECK })
	ok(preludePlayed(g, '17204'), '17204 记入 P.played（persistent 明置来源）')
	ok((g.table[US] || []).some(x => String(x) === STATUS_IN_DECK), 'to:auto 将 STATUS 明置到桌面')
	ok(preludeLogs(g).some(x => x.indexOf('明置到桌面') >= 0), '日志：明置到桌面')
}

ln('')
ln('=== 2) 正式局：美国打出 EVENT(17525) -> 武装 depression_offer + 白名单 + view ===')
{
	let g = playEvent(formalFresh())
	ok(g.depression_offer && g.depression_offer.source === '17204' && g.depression_offer.need === 3,
		'【核心】打出 EVENT 后武装 depression_offer(need:3)')
	const v = rules.view(g, 'allies')
	ok(v.actions && v.actions.depression_play === 1, '白名单含 depression_play（防死锁）')
	ok(v.depression_play && v.depression_play.need === 3, 'view.depression_play 下发')
	ok(v.depression_play && v.depression_play.table_cands.some(c => String(c.card).split('#')[0] === '17204'),
		'view 候选含桌面[大萧条]卡 17204')
	ok(v.depression_play && v.depression_play.hand_cands.length === 4, 'view 候选含美国正式手牌')
	const va = rules.view(g, 'axis')
	ok(!va.depression_play && !(va.actions && va.actions.depression_play), '轴心阵营看不到 depression_play')
	ok((v.table_status || []).some(s => String(s.card).split('#')[0] === '17204'), 'STATUS_EFFECTS[17204] 使桌面卡可见')
}

ln('')
ln('=== 3) 组合弃牌：桌面[大萧条]1张 + 手牌2张 = 3张，免费打出 STATUS(17538#9) ===')
{
	let g = playEvent(formalFresh())
	g = rules.action(g, 'Allies', 'depression_play', { drop: ['17204', 'USD#1', 'USD#2'], play: '17538#9' })
	ok(!g.depression_offer, 'offer 已清空')
	ok(!hasTable(g, '17204'), '【核心】桌面 17204 被弃置')
	ok(hasTable(g, '17538'), '【核心】状态卡 17538#9 免费打出到桌面')
	ok(!hasHand(g, 'USD#1') && !hasHand(g, 'USD#2') && !hasHand(g, '17538#9'), '3 张弃牌/打出牌均已离手')
	ok(hasHand(g, 'USD#3'), '未选手牌 USD#3 保留')
	ok(g.log.some(x => String(x).indexOf('振兴公共事业') >= 0 && String(x).indexOf('打出状态卡') >= 0),
		'日志：组合弃牌 + 打出状态卡')
}

ln('')
ln('=== 4) 跳过：offer 清空，桌面/手牌不变 ===')
{
	let g = playEvent(formalFresh())
	g = rules.action(g, 'Allies', 'depression_play', { skip: true })
	ok(!g.depression_offer, 'offer 清空')
	ok(hasTable(g, '17204') && hasHand(g, '17538#9'), '桌面与手牌未动')
}

ln('')
ln('=== 5) 门禁与非法参数 ===')
{
	let g = formalFresh()
	g = rules.action(g, 'Allies', 'depression_play', { drop: ['17204', 'USD#1', 'USD#2'], play: '17538#9' })
	ok(hasTable(g, '17204'), '无 offer 时动作被拒')
	let g2 = playEvent(formalFresh())
	const snap = JSON.stringify(g2.table[US])
	g2 = rules.action(g2, 'Axis', 'depression_play', { drop: ['17204', 'USD#1', 'USD#2'], play: '17538#9' })
	ok(JSON.stringify(g2.table[US]) === snap && g2.depression_offer, '轴心阵营无法代打')
	let g3 = playEvent(formalFresh())
	g3 = rules.action(g3, 'Allies', 'depression_play', { drop: ['17204', 'USD#1'], play: '17538#9' })
	ok(g3.depression_offer && hasTable(g3, '17204'), 'drop 不足 3 张被拒')
	g3 = rules.action(g3, 'Allies', 'depression_play', { drop: ['17204', 'USD#1', '17538#9'], play: '17538#9' })
	ok(g3.depression_offer && hasTable(g3, '17204'), 'play 与 drop 重叠被拒')
}

ln('')
ln('=== 6) 候选不足 / 无 STATUS / 无 17204 时不武装 ===')
{
	/* 打出 EVENT 后 17525 离手，候选池 = 桌面[17204] + 手牌[USD#1] = 2 < 3 */
	let g1 = playEvent(formalFresh({ table: ['17204'], hand: ['17525#1', 'USD#1'] }))
	ok(!g1.depression_offer, '候选池不足 3 张不武装')
	let g2 = playEvent(formalFresh({ table: ['17204'], hand: ['17525#1', 'USD#1', 'USD#2', 'USD#3'] }))
	ok(!g2.depression_offer, '无 STATUS 手牌不武装')
	let g3 = playEvent(formalFresh({ table: ['17555'], hand: ['17525#1', 'USD#1', 'USD#2', '17538#9'] }))
	ok(!g3.depression_offer, '桌面无 17204 不武装')
}

ln('')
ln('总计 PASS=' + pass + ' FAIL=' + fail)
process.exit(fail ? 1 : 0)
