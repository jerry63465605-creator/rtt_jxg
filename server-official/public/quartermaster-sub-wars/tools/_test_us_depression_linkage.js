/*
 * US-P5 大萧条子体系联动测试（17206 / 17204 / 17205 / 17207 + 17555）
 * 覆盖：前奏期 17206 嵌套打出[大萧条] → endPrelude 三张 persistent 明置 →
 *       正式局三张卡共享桌面[大萧条]候选池 + 17555 联动 + 白名单/阵营裁剪 + 两处引擎修复回归。
 * 真实引擎路径：rules.setup(...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const { TAGS } = require(path.join(__dirname, '..', 'prelude', 'cards.js'))

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const US = '美国'
const PH = I.PH
function poolOf(g) { return I.depression_table_cards ? I.depression_table_cards(g) : null }
function hasTable(g, face) { return (g.table[US] || []).some(x => String(x).split('#')[0] === String(face)) }
function hasHand(g, id) { return ((g.hands[US] || []).indexOf(id) >= 0) }

/* 前奏盘面：手牌含 17206 + [大萧条]17205 + 非标签15200；牌堆含 [大萧条]17204/17207 + 非标签 */
function preludeFresh() {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = US
	g.prelude.turn_phase = 'action'
	g.prelude.hands[US] = ['17206', '17205', '15200']
	g.prelude.decks[US] = ['17204', '18000', '17207']
	g.hands[US] = ['US#1', 'US#2', 'US#3']
	g.current_nation = US
	g.active = 'Allies'
	return g
}

/* 正式盘面：桌面含指定 persistent 大萧条卡 + 17555，资源阶段 */
function formalFresh(table, hand, phase) {
	let g = rules.setup(20261127, '', {})
	g.opening = null
	g.neutral[US] = false
	g.table[US] = table || ['17204', '17205', '17207', '17555']
	g.hands[US] = hand || ['USD#1', 'USD#2', 'USD#3', 'USD#4', 'USD#5', '17538#9']
	g.current_nation = US
	g.turn_phase = phase || PH.RESOURCE
	g.active = 'Allies'
	g.play_done = {}
	return g
}

ln('=== 1) 前奏期 17206 嵌套打出[大萧条] + 两处引擎修复回归 ===')
{
	let g = preludeFresh()
	const a0 = g.score.allies || 0
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17206' })
	ok((g.score.allies || 0) === a0 + 1, '17206 seg1 得 1 分')
	ok((g.prelude.played[US] || []).map(String).indexOf('17205') >= 0, 'seg1 从手牌打出[大萧条]17205')
	ok((g.markers[I.space_id_of(US)] || []).length >= 1, '17205 seg1 <美国>+1 计分标记联动生效')
	ok(g.prelude.resolving.stage === 'seg1_done', '停在 seg1_done')
	g = rules.action(g, 'Allies', 'prelude_end_seg1', {})
	g = rules.action(g, 'Allies', 'prelude_choose_option', { key: 'yes' })
	g = rules.action(g, 'Allies', 'prelude_pay_cards', { cards: ['US#1'] })
	const pd = g.prelude.pending
	ok(pd && pd.kind === 'search_deck' && pd.candidates.indexOf('17204') >= 0 && pd.candidates.indexOf('17207') >= 0,
		'【payCards 二次挂起修复】seg2 弃正式手牌后仍挂 search_deck，候选仅[大萧条]')
	g = rules.action(g, 'Allies', 'prelude_search_pick', { card: '17207' })
	ok(g.prelude.resolving.stage === 'settled', '【afterSegmentEffects 修复】嵌套打出 17207 同步完成后父帧 settled')
	ok(rules.view(g, 'allies').actions.prelude_advance_phase === 1, '白名单给 prelude_advance_phase（无卡死）')
	ok((g.table_responses || []).some(x => String(x.card_id) === '17211') === false, '17207 seg1 无 ARMAMENT 候选时跳过')
}

ln('')
ln('=== 2) endPrelude：三张[持续][大萧条] persistent 明置到桌面状态区 ===')
{
	/* 前奏三张 persistent 卡进 P.played，tension=10 后打出一张未实装牌走完行动阶段触发 endPrelude */
	let g = preludeFresh()
	g.prelude.hands[US] = ['15200']
	g.prelude.played[US] = ['17204', '17205', '17207']
	g.prelude.tension = 10
	g.prelude.pending = null
	g.prelude.resolving = null
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '15200' })
	ok(g.prelude.ended === true, '前奏结束进入正式局')
	ok(hasTable(g, '17204') && hasTable(g, '17205') && hasTable(g, '17207'),
		'【核心】三张[大萧条] persistent 卡全部明置到 game.table[美国]')
	ok(hasTable(g, '17555'), '17555 大萧盘的余波仍在桌面（开局自带）')
	const v = rules.view(g, 'allies')
	const ts = (v.table_status || []).map(x => String(x.card).split('#')[0])
	ok(['17204', '17205', '17207'].every(f => ts.indexOf(f) >= 0), 'STATUS_EFFECTS 显示条目齐全，桌面可见')
}

ln('')
ln('=== 3) 三张卡共享桌面[大萧条]候选池（含 17555 前置弃牌联动） ===')
{
	let g = formalFresh()
	g.hands[US].push('17525#1')
	g.turn_phase = PH.PLAY
	/* 17555 在桌面：美国打 EVENT 先触发前置弃牌 */
	g = rules.action(g, 'Allies', 'play_card', { card: '17525#1' })
	ok(g.us_depression_discard && g.us_depression_discard.pending, '17555 前置弃牌挂起')
	g = rules.action(g, 'Allies', 'us_depression_discard', { card: 'USD#5' })
	for (let i = 0; i < 6 && g.pending_event_step; i++)
		g = rules.action(g, 'Allies', 'event_step_next', {})
	ok(g.depression_offer && g.depression_offer.source === '17204' && g.depression_offer.follow === 'play_status',
		'17555 弃牌重放 EVENT 后 17204 机会武装')
	const v1 = rules.view(g, 'allies')
	const dep1 = v1.depression_play.table_cands.map(c => String(c.card).split('#')[0])
	ok(['17204', '17205', '17207'].every(f => dep1.indexOf(f) >= 0), '候选池含全部 3 张桌面[大萧条]卡')
	/* 17204 消费：弃 17204 + USD#1 + USD#2，打出 STATUS 17538#9 */
	g = rules.action(g, 'Allies', 'depression_play', { drop: ['17204', 'USD#1', 'USD#2'], play: '17538#9' })
	ok(!hasTable(g, '17204') && hasTable(g, '17538'), '17204 被弃、奖励 STATUS 打出')
	/* 17205：进入美国计分阶段，候选池应只剩 17205/17207（少了 17204） */
	g.turn_phase = PH.SUPPLY
	g = rules.action(g, 'Allies', 'next_phase', {})
	ok(g.depression_offer && g.depression_offer.source === '17205', '17205 计分阶段机会武装')
	const v2 = rules.view(g, 'allies')
	const dep2 = v2.depression_play.table_cands.map(c => String(c.card).split('#')[0])
	ok(dep2.indexOf('17204') < 0 && dep2.indexOf('17205') >= 0 && dep2.indexOf('17207') >= 0,
		'【核心】共享候选池：17204 被弃后 17205 候选同步减少')
}

ln('')
ln('=== 4) 17205 弃置 17555 → 17555 两条效果随 table_has 门禁失效 ===')
{
	let g = formalFresh()
	g.turn_phase = PH.SUPPLY
	g = rules.action(g, 'Allies', 'next_phase', {}) /* 进入计分阶段武装 17205 */
	ok(g.depression_offer && g.depression_offer.source === '17205', '17205 机会武装')
	g = rules.action(g, 'Allies', 'depression_play', { drop: ['17205', 'USD#1', 'USD#2'] })
	ok(!hasTable(g, '17555'), '17555 被弃置')
	/* 17555 效果①：美国打 EVENT 不再触发前置弃牌 */
	g.turn_phase = PH.PLAY
	g.play_done = {}
	g.hands[US].push('17525#2')
	g = rules.action(g, 'Allies', 'play_card', { card: '17525#2' })
	ok(!g.us_depression_discard, '【核心】17555 离桌后打 EVENT 不再要求弃 1 手牌')
	/* 17555 效果②：复位中立后 end_neutral，因 17555 已离桌不再设 us_depression_offer */
	g.neutral[US] = true
	delete g.neutral_reason
	const r = I.end_neutral(g, US, '联动测试')
	ok(r === true && !g.us_depression_offer, '【核心】17555 离桌后结束中立不再给标记机会')
}

ln('')
ln('=== 5) 17207 资源再分配额外找牌 + 与 17204/17205 共享池 ===')
{
	let g = formalFresh()
	const b = I.deck_basics(g, US)
	ok(rules.view(g, 'allies').rs_extra_depression === true, '17207 额外找牌开启')
	g = rules.action(g, 'Allies', 'resource_swap', {
		discard: ['USD#1', 'USD#2', 'USD#3'], take: b[0].id,
		extra_drop: ['17207', 'USD#4'], extra_take: b[1].id,
	})
	ok(hasHand(g, b[0].id) && hasHand(g, b[1].id), '正常+额外各得 1 张基本卡')
	ok(!hasTable(g, '17207') && hasTable(g, '17204') && hasTable(g, '17205'), '17207 被弃、17204/17205 仍在桌面')
	/* 桌面[大萧条]池同步少 17207 */
	g.turn_phase = PH.SUPPLY
	g = rules.action(g, 'Allies', 'next_phase', {})
	const dep = rules.view(g, 'allies').depression_play.table_cands.map(c => String(c.card).split('#')[0])
	ok(dep.indexOf('17207') < 0 && dep.indexOf('17204') >= 0 && dep.indexOf('17205') >= 0,
		'【核心】17207 被弃后 17205 候选池同步减少')
}

ln('')
ln('=== 6) 阵营隔离 / 白名单总检 ===')
{
	let g = formalFresh()
	const va = rules.view(g, 'axis')
	ok(!va.depression_play && !va.rs_extra_depression &&
		!(va.actions && va.actions.depression_play), '轴心阵营看不到任何大萧条机会')
	const v = rules.view(g, 'allies')
	ok(v.actions.depression_play == null && v.rs_extra_depression === true,
		'仅资源再分配开放时无 offer，但额外找牌可见（互不串味）')
}

ln('')
ln('总计 PASS=' + pass + ' FAIL=' + fail)
process.exit(fail ? 1 : 0)
