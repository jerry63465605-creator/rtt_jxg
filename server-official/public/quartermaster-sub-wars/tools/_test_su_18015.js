/*
 * SU-A6 苏联军备 18015 反间谍总局：
 * 任一国家的回合开始时：选择1张德国或意大利[军备卡]或[响应卡]，将其暗牌弃置。
 *
 * 口径（用户裁定）：
 *   · 苏联/日本回合开始派发 nation_turn_start 响应栈；
 *   · 目标 = 任意敌方（轴心）暗置 RESPONSE/ARMAMENT；
 *   · 隐藏：face_down 候选只给 {id}，公开日志「内容不明」；
 *   · 严格串行：非本国响应窗口先结算完，再开本回合国 armed 窗口（零共存、不抢让权）。
 *
 * 真实引擎路径：rules.setup + rules.action（trigger_response / pass_response / resolve_response_choice）。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

/* 18015 必须自己暗置在 table_responses（fire_trigger 才能扫到） */
const SU_CARD = { card_id: '18015', owner_side: 'allies', nation: '苏联' }
const AXIS_ARM = { card_id: '14912', owner_side: 'axis', nation: '德国' }   /* ARMAMENT 滑翔机突击 */
const AXIS_RESP = { card_id: '12503', owner_side: 'axis', nation: '日本' }  /* RESPONSE */
const ALLY_RESP = { card_id: '15328', owner_side: 'allies', nation: '英国' }

/* 构造日本回合开始（resource 阶段）盘面 */
function freshJapan(opts) {
	opts = opts || {}
	let g = rules.setup(20261127, 'Standard', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.current_nation = '日本'
	g.turn_owner = '日本'
	g.active = 'Axis'
	g.turn_phase = 'resource'
	g.table_responses = (opts.table || []).slice()
	g.hands['苏联'] = ['17500#901', '17501#902']
	/* 15411 夜间运输（日本 armed, when:'nation_turn_start'）放入日本手牌 */
	g.hands['日本'] = opts.jpHand || []
	return g
}

ln('=== 0) 注册与进牌堆 ===')
{
	const g2 = rules.setup(20261127, 'Episode 2', {})
	const suAll = (g2.prelude.decks['苏联'] || []).concat(g2.prelude.hands['苏联'] || []).map(String)
	ok(!!I.RESPONSE_EFFECTS['18015'], '18015 有触发配置')
	ok(!!I.RESPONSE_EFFECT_IMPL['18015'], '18015 有实现')
	ok(I.RESPONSE_EFFECTS['18015'].trigger.on === 'nation_turn_start', '时点 = nation_turn_start')
	ok(suAll.indexOf('18015') >= 0, '18015 自动进苏联前奏牌堆')
}

ln('')
ln('=== 1) trigger.filter 门禁 ===')
{
	const g = freshJapan({ table: [SU_CARD, AXIS_ARM] })
	const f = I.RESPONSE_EFFECTS['18015'].trigger.filter
	ok(f(g, { nation: '日本' }, 'allies') === true, '日本回合 + 同盟 + 有轴心暗置 -> 触发')
	ok(f(g, { nation: '苏联' }, 'allies') === true, '苏联回合 + 同盟 -> 触发')
	ok(f(g, { nation: '日本' }, 'axis') === false, '轴心视角 -> false')
	ok(f(g, { nation: '德国' }, 'allies') === false, '德国回合 -> false')
	ok(f(g, { nation: '英国' }, 'allies') === false, '英国回合 -> false')
	const gEmpty = freshJapan({ table: [SU_CARD] })
	ok(f(gEmpty, { nation: '日本' }, 'allies') === false, '无轴心暗置 -> 不触发')
}

ln('')
ln('=== 2) 候选：仅轴心 RESPONSE/ARMAMENT，face_down 只给 {id} ===')
{
	let g = freshJapan({ table: [SU_CARD, AXIS_ARM, AXIS_RESP, ALLY_RESP] })
	const r = I.RESPONSE_EFFECT_IMPL['18015'](g, 'allies', { nation: '日本' })
	ok(r && r.pending === true && r.kind === 'card' && r.face_down === true, '无 choice -> kind:card + face_down')
	const ids = (r.candidates || []).map(x => x.id)
	ok(ids.indexOf('14912') >= 0 && ids.indexOf('12503') >= 0, '含轴心 ARMAMENT + RESPONSE')
	ok(ids.indexOf('15328') < 0 && ids.indexOf('18015') < 0, '排除同盟暗置卡与自身')
	ok(r.candidates.every(x => Object.keys(x).length === 1 && x.id != null), '候选只含 {id}，无卡名/卡图')
	/* view 层保密（走真实 trigger_response 设置 kind/candidates）*/
	I.request_responses(g, 'nation_turn_start', { nation: '日本' })
	g = rules.action(g, 'Allies', 'trigger_response', { drop: ['17500#901'] })
	const vc = rules.view(g, 'Allies').response_choice
	ok(vc && vc.face_down === true && (vc.candidates || []).every(x => Object.keys(x).length === 1),
		'view.response_choice 只下发 {id} + face_down:true')
}

ln('')
ln('=== 3) 真实响应栈：trigger_response + resolve_response_choice 暗牌弃置 ===')
{
	let g = freshJapan({ table: [SU_CARD, AXIS_ARM] })
	const deDiscard0 = (g.discard['德国'] || []).length
	const pushed = I.request_responses(g, 'nation_turn_start', { nation: '日本' })
	ok(pushed && pushed.length === 1, '日本回合开始压入 18015 响应帧')
	ok(g.active === 'Allies', '苏联（allies）获得表态权')
	/* 军备卡发动要弃 1 张手牌代价（drop） */
	g = rules.action(g, 'Allies', 'trigger_response', { drop: ['17500#901'] })
	ok((g.hands['苏联'] || []).length === 1, '苏联弃 1 张手牌付军备代价')
	const vc = rules.view(g, 'Allies').response_choice
	ok(vc && vc.kind === 'card' && vc.face_down, '发动后进入 face_down 选卡阶段')
	g = rules.action(g, 'Allies', 'resolve_response_choice', { choice: '14912' })
	ok(!(g.table_responses || []).some(x => String(x.card_id) === '14912'), '暗置卡 14912 从响应区移除')
	ok((g.discard['德国'] || []).length === deDiscard0 + 1, '进德国弃牌堆')
	ok(g.log.some(x => String(x).indexOf('内容不明') >= 0), '公开日志「内容不明」')
	ok(!g.log.some(x => String(x).indexOf('滑翔机突击') >= 0), '公开日志不泄露被弃卡名')
}

ln('')
ln('=== 4) pass_response：不弃卡、归还操作权 ===')
{
	let g = freshJapan({ table: [SU_CARD, AXIS_ARM] })
	const deDiscard0 = (g.discard['德国'] || []).length
	I.request_responses(g, 'nation_turn_start', { nation: '日本' })
	g = rules.action(g, 'Allies', 'pass_response', {})
	ok((g.table_responses || []).some(x => String(x.card_id) === '14912'), 'pass 不弃暗置卡')
	ok((g.discard['德国'] || []).length === deDiscard0, 'pass 不改弃牌堆')
	ok(g.active === 'Axis', 'pass 后操作权归还日本（Axis）')
}

ln('')
ln('=== 5) 非法 choice / 无候选不压帧 ===')
{
	const g = freshJapan({ table: [SU_CARD, AXIS_ARM] })
	const r = I.RESPONSE_EFFECT_IMPL['18015'](g, 'allies', { nation: '日本' }, '15328')
	ok(r && r.ok === false && /不在候选/.test(String(r.desc)), '非轴心暗置卡 -> 拒绝')
	const g0 = freshJapan({ table: [SU_CARD] })
	const pushed = I.request_responses(g0, 'nation_turn_start', { nation: '日本' })
	ok(!pushed || !pushed.length, '无轴心暗置 -> 不压帧')
}

ln('')
ln('=== 6) 严格串行：非本国响应窗口先结算完，再开 armed 窗口 ===')
/* 现状说明：15411 夜间运输已于 2026-11-29 改为 play_start 手动打出（不再有 nation_turn_start armed）；
 * 当前唯一 nation_turn_start armed 卡是 17805 红色管弦乐队（苏联 watch:true，德国桌面有状态卡才开窗）。
 * 用 17805 验证「响应栈清空后才补开 armed」的串行机制。 */
{
	let g = freshJapan({ table: [SU_CARD, AXIS_ARM] })
	/* 让 17805 armed 具备开窗条件：苏联手牌含 17805 + 德国桌面有 STATUS 卡 */
	g.hands['苏联'].push('17805')
	g.table = g.table || {}
	g.table['德国'] = ['6601#1']   /* 大德意志帝国（德国 STATUS 卡，供 17805 ready 预检） */
	/* 走真实 phase_resource 入口 */
	I.phase_resource(g, '日本')
	ok(g._deferred_nation_turn_armed === '日本', '压入响应帧后标记延后开 armed（日本）')
	ok(!(g.armed_offers || []).some(w => w.when === 'nation_turn_start'),
		'此刻 armed 窗口未开（18015 先问）')
	ok(g.active === 'Allies', '先让苏联（allies）表态 18015')
	/* 苏联 pass 掉 18015 -> response_reconcile_active 空栈分支补开 armed */
	g = rules.action(g, 'Allies', 'pass_response', {})
	ok(g._deferred_nation_turn_armed == null, '延后标记已清')
	ok((g.armed_offers || []).some(w => w.when === 'nation_turn_start'),
		'18015 结算完后才补开 17805 armed 窗口')
	/* 17805 为苏联 watch:true 的跨阵营 armed 卡，sync_armed_handoff 把 active 翻给持有方 Allies，
	 * 并在 handoff_stack 记 return_active='Axis'（答完后归还日本回合）—— 与既有 17805 行为一致 */
	ok(g.active === 'Allies' && (g.handoff_stack || []).some(h => h.id === 'armed' && h.return_active === 'Axis'),
		'补开 armed 后 17805 持有方苏联获表态权，handoff 归还基准为 Axis')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
