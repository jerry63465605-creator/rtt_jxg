/*
 * US-A4 美国军备 17215 国民革命军
 * 卡面：计分阶段开始时：中国发起1次陆战。
 *
 * 覆盖：注册/前奏入牌堆、filter 真值表（美国计分阶段/他国/轴心/无合法目标/候选排除己方占格）、
 *       真实美国计分阶段触发 → 弃手牌 → 选地区 → 中国发起陆战并移除目标敌军、
 *       非法地区被拒且保持挂起、放弃不消耗、无合法目标预检不弹窗。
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
const CN = '中国'
const JP = '日本'
const UK = '英国'
const CNW = D.id_of('中国西部')
const CNE = D.id_of('中国东部')
const CARD = '17215'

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

/* 摆到：美国回合、补给阶段（next_phase 即进入计分阶段），桌上有 17215 */
function setupUsScoring(opts) {
	opts = opts || {}
	let g = fresh()
	if (opts.hand != null) g.hands[US] = g.hands[US].slice(0, opts.hand)
	if (!opts.noCard) g.table_responses = [{ card_id: CARD, owner_side: 'allies', nation: US }]
	if (opts.enemyAtTarget) place(g, 'pJP_TARGET_TEST', JP, 'army', opts.enemyAtTarget)
	if (opts.noCnPieces) {
		for (const p in g.location) {
			if (g.piece_nation[p] === CN) g.location[p] = null
		}
	}
	g.current_nation = US
	g.turn_owner = US
	g.active = 'Allies'
	g.turn_phase = 'supply'
	I.refresh(g)
	return g
}

function enterScoring(g) {
	return rules.action(g, 'Allies', 'next_phase', {})
}

ln('=== 0) 注册 / 前奏入牌堆 ===')
{
	ok(!!I.RESPONSE_EFFECTS[CARD], '17215 有触发配置 RESPONSE_EFFECTS')
	ok(!!I.RESPONSE_EFFECT_IMPL[CARD], '17215 有实现 RESPONSE_EFFECT_IMPL')
	ok(I.RESPONSE_EFFECTS[CARD].trigger.on === 'scoring', '触发时点 = scoring（计分阶段开始时）')
	ok(I.inst_card(CARD).name === '国民革命军', '卡名 = 国民革命军')
	ok(I.inst_card(CARD).text === '计分阶段开始时：中国发起1次陆战。', '卡面文案一致')
	const g2 = rules.setup(20261227, 'Episode 2', {})
	const all = (g2.prelude.decks[US] || []).concat(g2.prelude.hands[US] || []).map(String)
	ok(all.indexOf(CARD) >= 0, 'Episode 2 美国前奏牌堆/手牌含 17215（双表齐备自动入堆）')
}

ln('')
ln('=== 1) 候选与 trigger.filter 真值表 ===')
{
	const g = fresh()
	const cands = I.step_space_candidates(g, CN, { op: 'battle', kind: 'land' }, {})
	ok(cands.indexOf(CNW) >= 0 && cands.indexOf(D.id_of('中国东北')) >= 0 && cands.indexOf(D.id_of('东南亚')) >= 0,
		'中国当前可发起陆战目标含<中国西部><中国东北><东南亚>（' + cands.map(x => D.name_of(x)).join('、') + '）')
	const f = I.RESPONSE_EFFECTS[CARD].trigger.filter
	ok(f(g, { nation: US }, 'allies') === true, '美国计分阶段 + 同盟视角 -> true')
	ok(f(g, { nation: UK }, 'allies') === false, '他国计分阶段 -> false')
	ok(f(g, { nation: US }, 'axis') === false, '轴心视角 -> false')
	ok(f(g, null, 'allies') === false, '缺少 ctx -> false')
	ok(f(g, {}, 'allies') === false, '缺少 nation -> false')

	/* 无任何中国部队 -> 无法发起陆战 -> false */
	const g2 = fresh()
	for (const p in g2.location) {
		if (g2.piece_nation[p] === CN) g2.location[p] = null
	}
	I.refresh(g2)
	ok(f(g2, { nation: US }, 'allies') === false, '中国无任何可发起部队 -> false（预检）')

	/* 候选排除己方占格：中国西部放中国陆军后不再作为目标 */
	const g3 = fresh()
	place(g3, 'pCN_CNW_TEST', CN, 'army', CNW)
	I.refresh(g3)
	const cands3 = I.step_space_candidates(g3, CN, { op: 'battle', kind: 'land' }, {})
	ok(cands3.indexOf(CNW) < 0, '目标格已有己方部队时被候选排除（中国西部）')
	ok(f(g3, { nation: US }, 'allies') === true, '仍有其它合法目标 -> true')
}

ln('')
ln('=== 2) 真实触发：美国计分阶段 → 弃手牌 → 选地区 → 中国发起陆战移除目标敌军 ===')
{
	let g = setupUsScoring({ hand: 5, enemyAtTarget: CNW })
	const hand0 = g.hands[US].length
	g = enterScoring(g)
	ok(g.turn_phase === 'scoring', '已推进到计分阶段')
	ok(!!rules.view(g, 'Allies').pending_trigger &&
		rules.view(g, 'Allies').pending_trigger.current === CARD, '出现 17215 军备发动窗口')
	const v0 = rules.view(g, 'Allies')
	ok((v0.actions || {}).trigger_response === 1 && (v0.actions || {}).pass_response === 1,
		'白名单放行 trigger_response / pass_response')

	/* 不带 drop 被拒 */
	g = rules.action(g, 'Allies', 'trigger_response', {})
	ok(g.hands[US].length === hand0, '不带 drop 的 trigger_response 被拒（不扣手牌）')
	ok(!!rules.view(g, 'Allies').pending_trigger, '被拒后仍保持发动窗口')

	/* 带 drop 发动 → 挂起选地区 */
	const drop = g.hands[US][0]
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [drop] })
	ok(g.hands[US].length === hand0 - 1, '支付军备代价：弃 1 张美国手牌（' + hand0 + '->' + g.hands[US].length + '）')
	const vc = rules.view(g, 'Allies').response_choice
	ok(!!vc && vc.card_id === CARD && vc.kind === 'space', '返回选地区挂起（response_choice kind=space）')
	const candIds = ((vc && vc.candidates) || []).map(x => x.id)
	ok(candIds.indexOf(CNW) >= 0 && candIds.indexOf(D.id_of('中国东北')) >= 0 && candIds.indexOf(D.id_of('东南亚')) >= 0,
		'候选含<中国西部><中国东北><东南亚>')
	ok(candIds.indexOf(CNE) < 0, '候选不含中国陆军所在<中国东部>')
	ok((rules.view(g, 'Allies').actions || {}).resolve_response_choice === 1,
		'白名单放行 resolve_response_choice')
	ok(!!g.location['pJP_TARGET_TEST'], '选地区期间目标地区敌军仍在')

	/* 非法地区被拒：不结算、不移除敌军、保持挂起 */
	g = rules.action(g, 'Allies', 'resolve_response_choice', { choice: 99999 })
	ok(!!rules.view(g, 'Allies').response_choice, '非法地区被拒后仍保持挂起待选')
	ok(!!g.location['pJP_TARGET_TEST'], '非法地区不结算、不移除敌军')
	ok(g.table_responses.some(r => r.card_id === CARD), '非法地区不消耗该卡')
	ok(g.hands[US].length === hand0 - 1, '非法地区不重复扣手牌')

	/* 合法选择：中国在<中国西部>发起陆战，移除目标处日本陆军 */
	g = rules.action(g, 'Allies', 'resolve_response_choice', { choice: CNW })
	ok(!g.location['pJP_TARGET_TEST'], '中国发起陆战并移除<中国西部>的日本陆军')
	ok(g.location['p8'] === CNE, '发起单位仍是中国陆军（驻<中国东部>）')
	ok(g.log.some(x => String(x).indexOf('《国民革命军》') >= 0), '日志含《国民革命军》')
	ok(g.log.some(x => String(x).indexOf('中国在<中国西部>发起 1 次陆战') >= 0), '日志记录中国在<中国西部>发起 1 次陆战')
	ok(!(g.table_responses || []).some(r => r.card_id === CARD), '该卡结算后离桌')
	ok((g.discard[US] || []).indexOf(CARD) >= 0, '该卡进美国弃牌堆')
	ok(!rules.view(g, 'Allies').pending_trigger && !rules.view(g, 'Allies').response_choice,
		'结算后发动窗口/选地区框关闭')
}

ln('')
ln('=== 3) 放弃：不消耗、不发起陆战、窗口关闭 ===')
{
	let g = setupUsScoring({ hand: 5, enemyAtTarget: CNW })
	g = enterScoring(g)
	ok(!!rules.view(g, 'Allies').pending_trigger, '出现 17215 发动窗口')
	g = rules.action(g, 'Allies', 'pass_response', {})
	ok(!!g.location['pJP_TARGET_TEST'], '放弃后不发起陆战（敌军仍在）')
	ok(g.table_responses.some(r => r.card_id === CARD), '放弃不消耗该卡（仍在桌面）')
	ok(!rules.view(g, 'Allies').pending_trigger, '放弃后窗口关闭')
	ok(!rules.view(g, 'Allies').response_choice, '放弃后不产生选地区挂起')
}

ln('')
ln('=== 4) 无合法目标：预检不弹窗，不白付代价 ===')
{
	let g = setupUsScoring({ hand: 5, noCnPieces: true })
	const hand0 = g.hands[US].length
	g = enterScoring(g)
	ok(g.turn_phase === 'scoring', '仍正常进入计分阶段')
	ok(!rules.view(g, 'Allies').pending_trigger, '无合法陆战目标 -> 不弹 17215 窗口')
	ok(g.table_responses.some(r => r.card_id === CARD), '卡未被消耗（仍留桌面）')
	ok(g.hands[US].length === hand0, '不扣手牌')
	const r = I.RESPONSE_EFFECT_IMPL[CARD](g, 'allies', {}, undefined)
	ok(r && r.ok === false, 'impl 在无合法目标时直接返回失败（不挂起）')
	const r2 = I.RESPONSE_EFFECT_IMPL[CARD](g, 'allies', {}, CNW)
	ok(r2 && r2.ok === false, 'impl 对非法/无发起单位地区返回失败')
}

ln('')
console.log('总计 PASS=' + pass + ' FAIL=' + fail)
process.exit(fail ? 1 : 0)
