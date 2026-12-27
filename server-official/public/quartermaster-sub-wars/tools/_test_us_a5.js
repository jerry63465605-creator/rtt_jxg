/*
 * US-A5 美国军备 17216 花园口决堤
 * 卡面：敌方国家在<中国东部>建设或征召陆军后：消灭该陆军。
 *
 * 覆盖：注册/前奏入牌堆、filter 真值表（build/recruit 双时点、敌方陆军、中国东部、轴心视角）、
 *       真实建设触发（build_piece）与真实征召触发（recruit_piece）→ 弃手牌 → 精确消灭本次产出的那支、
 *       同格其它敌军不误杀、放弃不消耗、同盟国建设/征召不触发、impl 缺/失效 piece_id 处理。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const US = '美国'
const JP = '日本'
const CN = '中国'
const DE = '德国'
const CNE = D.id_of('中国东部')
const CNNE = D.id_of('中国东北')
const CARD = '17216'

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

/* 清掉<中国东部>初始中国陆军；美国手牌压到 5；桌上摆 17216 */
function baseWithCard(opts) {
	opts = opts || {}
	let g = fresh()
	for (const p in g.location) {
		if (g.location[p] === CNE) g.location[p] = null
	}
	if (opts.hand != null) g.hands[US] = g.hands[US].slice(0, opts.hand)
	g.table_responses = [{ card_id: CARD, owner_side: 'allies', nation: US }]
	if (opts.buildEnv) {
		/* 日本陆军驻<中国东北>并补给，使日本可在<中国东部>建设陆军 */
		place(g, 'pJP_NE_TEST', JP, 'army', CNNE)
		I.set_supply_point(g, CNNE, 'axis', true)
	}
	if (opts.germanAtCNE) place(g, 'pDE_CNE_TEST', DE, 'army', CNE)
	I.refresh(g)
	return g
}

function countArmyAt(g, sp, nation) {
	return Object.keys(g.location).filter(p =>
		g.location[p] === sp && g.piece_nation[p] === nation && g.piece_type[p] === 'army').length
}

ln('=== 0) 注册 / 前奏入牌堆 ===')
{
	ok(!!I.RESPONSE_EFFECTS[CARD], '17216 有触发配置 RESPONSE_EFFECTS')
	ok(!!I.RESPONSE_EFFECT_IMPL[CARD], '17216 有实现 RESPONSE_EFFECT_IMPL')
	const on = I.RESPONSE_EFFECTS[CARD].trigger.on
	ok(Array.isArray(on) && on.indexOf('build') >= 0 && on.indexOf('recruit') >= 0 && on.length === 2,
		'触发时点 = [build, recruit] 双时点')
	ok(I.inst_card(CARD).name === '花园口决堤', '卡名 = 花园口决堤')
	ok(I.inst_card(CARD).text === '敌方国家在<中国东部>建设或征召陆军后：消灭该陆军。', '卡面文案一致')
	const g2 = rules.setup(20261227, 'Episode 2', {})
	const all = (g2.prelude.decks[US] || []).concat(g2.prelude.hands[US] || []).map(String)
	ok(all.indexOf(CARD) >= 0, 'Episode 2 美国前奏牌堆/手牌含 17216（双表齐备自动入堆）')
}

ln('')
ln('=== 1) trigger.filter 真值表 ===')
{
	const g = fresh()
	const f = I.RESPONSE_EFFECTS[CARD].trigger.filter
	const ctxJP = { nation: JP, space: CNE, type: 'army' }
	ok(f(g, ctxJP, 'allies') === true, '日本在<中国东部>建设/征召陆军 + 同盟视角 -> true')
	ok(f(g, { nation: DE, space: CNE, type: 'army' }, 'allies') === true, '德国在<中国东部>建设/征召陆军 -> true')
	ok(f(g, { nation: CN, space: CNE, type: 'army' }, 'allies') === false, '同盟国中国在<中国东部>建设/征召陆军 -> false')
	ok(f(g, { nation: US, space: CNE, type: 'army' }, 'allies') === false, '美国自身建设/征召陆军 -> false')
	ok(f(g, { nation: JP, space: CNE, type: 'navy' }, 'allies') === false, '非陆军（海军）-> false')
	ok(f(g, { nation: JP, space: CNE, type: 'air' }, 'allies') === false, '非陆军（空军）-> false')
	ok(f(g, { nation: JP, space: CNNE, type: 'army' }, 'allies') === false, '其它地区（<中国东北>）-> false')
	ok(f(g, { nation: JP, type: 'army' }, 'allies') === false, '缺少 space -> false')
	ok(f(g, ctxJP, 'axis') === false, '轴心视角 -> false')
	ok(f(g, null, 'allies') === false, '缺少 ctx -> false')
}

ln('')
ln('=== 2) 真实建设触发：敌方在中国东部建设陆军 → 弃手牌 → 精确消灭该陆军 ===')
{
	let g = baseWithCard({ hand: 5, buildEnv: true, germanAtCNE: true })
	const hand0 = g.hands[US].length
	ok(countArmyAt(g, CNE, JP) === 0, '预备：<中国东部>无日本陆军')
	ok(countArmyAt(g, CNE, DE) === 1, '预备：<中国东部>已有 1 支德国陆军（干扰项）')
	const rb = I.build_piece(g, JP, 'army', CNE)
	ok(rb && rb.ok === true && rb.id, '日本在<中国东部>建设陆军成功（' + JSON.stringify(rb) + '）')
	const pid = rb.id
	ok(!!rules.view(g, 'Allies').pending_trigger &&
		rules.view(g, 'Allies').pending_trigger.current === CARD, '出现 17216 军备发动窗口')
	const v = rules.view(g, 'Allies')
	ok((v.actions || {}).trigger_response === 1 && (v.actions || {}).pass_response === 1,
		'白名单放行 trigger_response / pass_response')

	/* 不带 drop 被拒 */
	g = rules.action(g, 'Allies', 'trigger_response', {})
	ok(g.hands[US].length === hand0, '不带 drop 的 trigger_response 被拒（不扣手牌）')
	ok(g.location[pid] === CNE, '被拒时新陆军仍在场')
	ok(!!rules.view(g, 'Allies').pending_trigger, '被拒后仍保持发动窗口')

	/* 带 drop 发动 */
	const drop = g.hands[US][0]
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [drop] })
	ok(g.hands[US].length === hand0 - 1, '支付军备代价：弃 1 张美国手牌（' + hand0 + '->' + g.hands[US].length + '）')
	ok(g.location[pid] == null && countArmyAt(g, CNE, JP) === 0, '消灭刚在中国东部建设的日本陆军（本次触发目标）')
	ok(countArmyAt(g, CNE, DE) === 1, '同格已有的德国陆军不受影响（精确按 piece_id 消灭）')
	ok(g.log.some(x => String(x).indexOf('《花园口决堤》') >= 0), '日志含《花园口决堤》')
	ok(!(g.table_responses || []).some(r => r.card_id === CARD), '该卡结算后离桌')
	ok((g.discard[US] || []).indexOf(CARD) >= 0, '该卡进美国弃牌堆')
	ok(!rules.view(g, 'Allies').pending_trigger, '结算后发动窗口关闭')
}

ln('')
ln('=== 3) 真实征召触发：敌方在中国东部征召陆军 → 弃手牌 → 精确消灭该陆军 ===')
{
	let g = baseWithCard({ hand: 5, germanAtCNE: true })
	const hand0 = g.hands[US].length
	const rr = I.recruit_piece(g, JP, 'army', CNE)
	ok(rr && rr.ok === true && rr.id, '日本在<中国东部>征召陆军成功')
	const pid = rr.id
	ok(!!rules.view(g, 'Allies').pending_trigger &&
		rules.view(g, 'Allies').pending_trigger.current === CARD, '征召后出现 17216 军备发动窗口')
	const drop = g.hands[US][0]
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [drop] })
	ok(g.hands[US].length === hand0 - 1, '支付军备代价：弃 1 张美国手牌')
	ok(g.location[pid] == null && countArmyAt(g, CNE, JP) === 0, '消灭刚在中国东部征召的日本陆军')
	ok(countArmyAt(g, CNE, DE) === 1, '同格德国陆军不被误杀')
	ok((g.discard[US] || []).indexOf(CARD) >= 0, '该卡进美国弃牌堆')
	ok(!rules.view(g, 'Allies').pending_trigger, '结算后发动窗口关闭')
}

ln('')
ln('=== 4) 放弃：不消灭、不消耗，新陆军保留 ===')
{
	let g = baseWithCard({ hand: 5 })
	const rr = I.recruit_piece(g, JP, 'army', CNE)
	const pid = rr.id
	ok(!!rules.view(g, 'Allies').pending_trigger, '出现 17216 发动窗口')
	g = rules.action(g, 'Allies', 'pass_response', {})
	ok(g.location[pid] === CNE && countArmyAt(g, CNE, JP) === 1, '放弃后日本陆军保留在<中国东部>')
	ok(g.table_responses.some(r => r.card_id === CARD), '放弃不消耗该卡（仍在桌面）')
	ok(!rules.view(g, 'Allies').pending_trigger, '放弃后窗口关闭')
}

ln('')
ln('=== 5) 非敌方 / 非陆军 / 其它地区不触发 ===')
{
	/* 同盟国中国在<中国东部>征召陆军：不触发 */
	let g = baseWithCard({ hand: 5 })
	const rc = I.recruit_piece(g, CN, 'army', CNE)
	ok(rc && rc.ok === true, '预备：中国在<中国东部>征召陆军成功')
	ok(!rules.view(g, 'Allies').pending_trigger, '同盟国陆军不触发 17216')
	ok((g.discard[US] || []).indexOf(CARD) < 0, '卡未被消耗')

	/* 敌方在其它地区（<中国东北>）征召陆军：不触发 */
	let g2 = baseWithCard({ hand: 5 })
	const rn = I.recruit_piece(g2, JP, 'army', CNNE)
	ok(rn && rn.ok === true, '预备：日本在<中国东北>征召陆军成功')
	ok(!rules.view(g2, 'Allies').pending_trigger, '其它地区陆军不触发 17216')
}

ln('')
ln('=== 6) impl 无效 piece_id 处理 ===')
{
	const g = baseWithCard({ hand: 5 })
	const r1 = I.RESPONSE_EFFECT_IMPL[CARD](g, 'allies', {})
	ok(r1 && r1.ok === false, '缺少 piece_id -> 返回失败')
	const r2 = I.RESPONSE_EFFECT_IMPL[CARD](g, 'allies', { piece_id: 'pNOPE' })
	ok(r2 && r2.ok === false, 'piece_id 已不在场 -> 返回失败')
	ok((g.discard[US] || []).indexOf(CARD) < 0, '直接调用失败不影响桌面卡')
}

ln('')
console.log('总计 PASS=' + pass + ' FAIL=' + fail)
process.exit(fail ? 1 : 0)
