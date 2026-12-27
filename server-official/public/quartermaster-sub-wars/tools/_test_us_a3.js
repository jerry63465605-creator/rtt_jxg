/*
 * US-A3 美国军备 17214 生产令
 * 卡面：摸牌阶段开始时：增加1支空军后备。部署1支空军。
 *
 * 覆盖：注册/前奏入牌堆、空军后备基础设施（unit_cap_ok / view.reserve_info）、
 *       trigger.filter 真值表、摸牌阶段开始时真实触发（响应窗口先于补牌）、
 *       军备代价 drop、选地区部署空军、非法地区拒绝且不重复加后备、放弃不消耗、
 *       无可部署地区仍加后备并跳过部署、后备封顶后无候选不触发。
 * 真实引擎路径：rules.setup + rules.action(next_phase/trigger_response/pass_response/resolve_response_choice)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const US = '美国'
const UK = '英国'
const HOME = D.id_of('美国')
const EA = D.id_of('东太平洋')
const CARD = '17214'

function fresh() {
	let g = rules.setup(20261227, 'Standard', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	return g
}

function place(g, pid, nation, type, sp) {
	g.location[pid] = sp
	g.piece_nation[pid] = nation
	g.piece_type[pid] = type
}

function countAirOf(g, nation) {
	return I.count_pieces(g, { types: ['air'], nation: nation })
}

/* 把局面摆到：美国回合、弃牌阶段（next_phase 即进入摸牌阶段），桌上有 17214，手牌压到 5 张便于验证补牌顺序 */
function setupUsDraw(opts) {
	opts = opts || {}
	let g = fresh()
	if (opts.hand != null) g.hands[US] = g.hands[US].slice(0, opts.hand)
	if (!opts.noCard) g.table_responses = [{ card_id: CARD, owner_side: 'allies', nation: US }]
	if (opts.extraHost) {
		/* 在东太平洋摆 1 支补给中的美国海军作载体，使该格可部署空军 */
		place(g, 'pUS_EA_TEST', US, 'navy', EA)
		I.set_supply_point(g, EA, 'allies', true)
	}
	if (opts.noUsPieces) {
		for (const p in g.location) {
			if (g.piece_nation[p] === US) g.location[p] = null
		}
	}
	g.current_nation = US
	g.turn_owner = US
	g.active = 'Allies'
	g.turn_phase = 'discard'
	I.refresh(g)
	return g
}

function enterDraw(g) {
	return rules.action(g, 'Allies', 'next_phase', {})
}

ln('=== 0) 注册 / 前奏入牌堆 ===')
{
	ok(!!I.RESPONSE_EFFECTS[CARD], '17214 有触发配置 RESPONSE_EFFECTS')
	ok(!!I.RESPONSE_EFFECT_IMPL[CARD], '17214 有实现 RESPONSE_EFFECT_IMPL')
	ok(I.RESPONSE_EFFECTS[CARD].trigger.on === 'draw', '触发时点 = draw（摸牌阶段开始时）')
	ok(I.inst_card(CARD).name === '生产令', '卡名 = 生产令')
	ok(I.inst_card(CARD).text === '摸牌阶段开始时：增加1支空军后备。部署1支空军。', '卡面文案一致')
	const g2 = rules.setup(20261227, 'Episode 2', {})
	const all = (g2.prelude.decks[US] || []).concat(g2.prelude.hands[US] || []).map(String)
	ok(all.indexOf(CARD) >= 0, 'Episode 2 美国前奏牌堆/手牌含 17214（双表齐备自动入堆）')
}

ln('')
ln('=== 1) 空军后备基础设施 ===')
{
	const g = fresh()
	ok(I.air_bonus_of(g, US) === 0, '初始美国空军后备 = 0')
	const before = I.unit_cap_ok(g, US, 'air')
	ok(before.ok === true, '初始空军上限可继续部署（ok）')
	ok(I.add_air_bonus(g, US) === 1, 'add_air_bonus(美国) -> 1')
	ok(I.add_air_bonus(g, US) === 1, '空军后备封顶 +1（再次调用仍为 1）')
	ok(I.air_bonus_of(g, US) === 1, 'air_bonus_of(美国) = 1')
	const rv = rules.view(g, 'Allies').reserve_info[US]
	ok(rv.cap.air === 4, 'view.reserve_info 美国空军 cap = 4（3+1）')
	ok(rv.remaining.air === 4, 'view.reserve_info 美国空军剩余可建 = 4')

	/* 上限实际生效：放满 3 支时还能放第 4 支，放满 4 支时拒绝 */
	let g4 = fresh()
	I.add_air_bonus(g4, US)
	place(g4, 'pA1', US, 'air', D.id_of('加拿大'))
	place(g4, 'pA2', US, 'air', D.id_of('不列颠'))
	place(g4, 'pA3', US, 'air', D.id_of('西欧'))
	I.refresh(g4)
	ok(I.unit_cap_ok(g4, US, 'air').ok === true, '有后备时已部署 3 支美国空军仍可再部署（cap 4）')
	place(g4, 'pA4', US, 'air', D.id_of('东欧'))
	I.refresh(g4)
	const full = I.unit_cap_ok(g4, US, 'air')
	ok(full.ok === false && /上限（4）/.test(full.reason || ''), '已部署 4 支美国空军时拒绝（上限 4）')
}

ln('')
ln('=== 2) trigger.filter 真值表 ===')
{
	const g = fresh()
	const f = I.RESPONSE_EFFECTS[CARD].trigger.filter
	ok(f(g, { nation: US }, 'allies') === true, '美国摸牌阶段 + 同盟视角 -> true')
	ok(f(g, { nation: UK }, 'allies') === false, '他国摸牌阶段 -> false')
	ok(f(g, { nation: US }, 'axis') === false, '轴心视角 -> false')
	ok(f(g, null, 'allies') === false, '缺少 ctx -> false')
	ok(f(g, {}, 'allies') === false, '缺少 nation -> false')

	/* 后备已封顶（+1）且无任何可部署地区：无效果可结算 -> false */
	const g2 = fresh()
	g2.air_bonus = { [US]: 1 }
	for (const p in g2.location) {
		if (g2.piece_nation[p] === US) g2.location[p] = null
	}
	I.refresh(g2)
	ok(f(g2, { nation: US }, 'allies') === false, '后备已封顶且无可部署地区 -> false')

	/* 后备已封顶但仍有可部署地区（可延续部署）-> true */
	const g3 = fresh()
	g3.air_bonus = { [US]: 1 }
	I.refresh(g3)
	ok(f(g3, { nation: US }, 'allies') === true, '后备已封顶但存在可部署地区 -> true（仍可部署空军）')
}

ln('')
ln('=== 3) 摸牌阶段开始时触发：窗口先于补牌，放弃不消耗且正常补牌 ===')
{
	let g = setupUsDraw({ hand: 5 })
	const hand0 = g.hands[US].length
	g = enterDraw(g)
	ok(g.turn_phase === 'draw', '已推进到摸牌阶段')
	ok(!!rules.view(g, 'Allies').pending_trigger, '出现 17214 军备发动窗口')
	const v = rules.view(g, 'Allies')
	ok(!!v.pending_trigger && v.pending_trigger.current === CARD, 'view.pending_trigger.current = 17214')
	ok((v.actions || {}).trigger_response === 1 && (v.actions || {}).pass_response === 1,
		'白名单放行 trigger_response / pass_response')
	ok(g.hands[US].length === hand0, '响应窗口未结算前不补牌（手牌保持 ' + hand0 + ' 张）')
	ok(g.pending_draw_start === US, 'pending_draw_start 标记为美国')

	g = rules.action(g, 'Allies', 'pass_response', {})
	ok(I.air_bonus_of(g, US) === 0, '放弃不增加空军后备')
	ok(g.table_responses.some(r => r.card_id === CARD), '放弃不消耗该卡（仍在桌面）')
	ok(g.hands[US].length === 7, '放弃后正常补牌到 7 张（' + hand0 + '->' + g.hands[US].length + '）')
	ok(!g.pending_draw_start, '补牌后 pending_draw_start 清除')
	ok(!rules.view(g, 'Allies').pending_trigger, '放弃后发动窗口关闭')
}

ln('')
ln('=== 4) 真实触发：弃手牌（补牌前）→ 选地区部署美国空军 → 再补牌到 7 ===')
{
	let g = setupUsDraw({ hand: 5, extraHost: true })
	const hand0 = g.hands[US].length
	g = enterDraw(g)
	ok(!!rules.view(g, 'Allies').pending_trigger, '美国摸牌阶段开始时弹出 17214 窗口')
	ok(g.hands[US].length === hand0, '触发窗口打开时尚未补牌')

	/* 不带 drop 的 trigger_response 被拒 */
	g = rules.action(g, 'Allies', 'trigger_response', {})
	ok(g.hands[US].length === hand0 && !!rules.view(g, 'Allies').pending_trigger, '不带 drop 的 trigger_response 被拒（需先选弃 1 张手牌）')
	ok(I.air_bonus_of(g, US) === 0, '被拒时不加空军后备')

	/* 带 drop 发动 */
	const drop = g.hands[US][0]
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [drop] })
	ok(g.hands[US].length === hand0 - 1, '支付军备代价：弃 1 张美国手牌（' + hand0 + '->' + g.hands[US].length + '）')
	ok(I.air_bonus_of(g, US) === 1, '首次结算增加 1 支空军后备（air_bonus=1）')
	ok(g.pending_draw_start === US, '待选地区期间仍不补牌')
	const vc = rules.view(g, 'Allies').response_choice
	ok(!!vc && vc.card_id === CARD && vc.kind === 'space', '返回选地区挂起（response_choice kind=space）')
	const cands = (vc && vc.candidates) || []
	const candIds = cands.map(x => x.id)
	ok(candIds.indexOf(HOME) >= 0 && candIds.indexOf(EA) >= 0,
		'候选含<美国>与<东太平洋>（' + cands.map(x => x.name).join('、') + '）')
	ok((rules.view(g, 'Allies').actions || {}).resolve_response_choice === 1,
		'白名单放行 resolve_response_choice')

	/* 非法地区被拒：不部署、不再加后备、保持挂起 */
	const bonusBefore = I.air_bonus_of(g, US)
	const airBefore = countAirOf(g, US)
	g = rules.action(g, 'Allies', 'resolve_response_choice', { choice: 99999 })
	ok(I.air_bonus_of(g, US) === bonusBefore, '非法选择不重复增加后备')
	ok(countAirOf(g, US) === airBefore, '非法选择不部署空军')
	ok(g.pending_draw_start === US && !!rules.view(g, 'Allies').response_choice, '非法选择后仍保持挂起待选')
	ok(g.hands[US].length === hand0 - 1, '非法选择不补牌、不扣额外手牌')

	/* 合法选择：在东太平洋部署美国空军 */
	g = rules.action(g, 'Allies', 'resolve_response_choice', { choice: EA })
	ok(countAirOf(g, US) === airBefore + 1, '结算后在<东太平洋>部署 1 支美国空军')
	const eaAir = Object.keys(g.location).filter(p =>
		g.location[p] === EA && g.piece_nation[p] === US && g.piece_type[p] === 'air').length
	ok(eaAir === 1, '该空军确实位于所选地区<东太平洋>')
	ok(I.air_bonus_of(g, US) === 1, '续打不重复增加空军后备（仍为 1）')
	ok(g.hands[US].length === 7, '响应结算完毕后才补牌到 7 张（' + (hand0 - 1) + '->' + g.hands[US].length + '）')
	ok(!g.pending_draw_start, '补牌后 pending_draw_start 清除')
	ok(!(g.table_responses || []).some(r => r.card_id === CARD), '该卡结算后离桌')
	ok((g.discard[US] || []).indexOf(CARD) >= 0, '该卡进美国弃牌堆')
	ok(g.log.some(x => String(x).indexOf('生产令') >= 0), '日志含《生产令》')
	ok(g.log.some(x => String(x).indexOf('空军后备+1') >= 0), '日志含空军后备+1')
	ok(rules.view(g, 'Allies').reserve_info[US].cap.air === 4, '结算后 view.reserve_info 美国空军上限 = 4')
	ok(!rules.view(g, 'Allies').pending_trigger && !rules.view(g, 'Allies').response_choice, '结算后发动窗口/选地区框关闭')
}

ln('')
ln('=== 5) 无可部署地区：仍结算后备+1，跳过部署、不卡挂起 ===')
{
	let g = setupUsDraw({ hand: 5, noUsPieces: true })
	const hand0 = g.hands[US].length
	g = enterDraw(g)
	ok(!!rules.view(g, 'Allies').pending_trigger, '即使暂无可部署地区，仍弹 17214 窗口（后备+1 有效）')
	const drop = g.hands[US][0]
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [drop] })
	ok(I.air_bonus_of(g, US) === 1, '无可部署地区时仍增加 1 支空军后备')
	ok(!rules.view(g, 'Allies').response_choice, '无需选择地区（不挂起选地区框）')
	ok(countAirOf(g, US) === 0, '没有部署空军')
	ok(g.hands[US].length === 7, '卡结算后正常补牌到 7 张（' + hand0 + '->' + g.hands[US].length + '）')
	ok(!g.pending_draw_start, 'pending_draw_start 已清除')
	ok((g.discard[US] || []).indexOf(CARD) >= 0, '该卡进美国弃牌堆')
	ok(g.log.some(x => String(x).indexOf('跳过部署') >= 0), '日志说明跳过部署')
}

ln('')
ln('=== 6) 后备已封顶且无候选：预检不弹窗，直接正常补牌 ===')
{
	let g = setupUsDraw({ hand: 5, noUsPieces: true })
	g.air_bonus = { [US]: 1 }
	I.refresh(g)
	g = enterDraw(g)
	ok(!rules.view(g, 'Allies').pending_trigger, '后备已封顶且无可部署地区 -> 不弹 17214 窗口')
	ok(!g.pending_draw_start, '无响应窗口 -> 直接补牌')
	ok(g.hands[US].length === 7, '直接补牌到 7 张（5->' + g.hands[US].length + '）')
	ok(g.table_responses.some(r => r.card_id === CARD), '卡未被消耗（仍留桌面）')
}

ln('')
console.log('总计 PASS=' + pass + ' FAIL=' + fail)
process.exit(fail ? 1 : 0)
