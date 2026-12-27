/*
 * US-A2 美国军备 17213 企业号航空母舰
 * 卡面：发起或被发起海战后：在战斗地区建设1支海军。
 *
 * 覆盖：注册/前奏入牌堆、filter 真值表（美国发起/被发起、陆战、他国、轴心、不可建、_armamentBattling）、
 *       真实海战触发（美国发起 / 日本攻击美国海军）、军备代价 drop、建设美国海军、放弃不消耗、
 *       陆战与不可建海域不弹窗。
 * 真实引擎路径：rules.setup + _internal.do_battle/end_neutral + rules.action(trigger_response/pass_response)。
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
const EA = D.id_of('东太平洋')
const MP = D.id_of('中太平洋')
const CAN = D.id_of('加拿大')
const CARD = '17213'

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

function countNavyAt(g, sp, nation) {
	let n = 0
	for (const p in g.location) {
		if (g.location[p] === sp && g.piece_nation[p] === nation && g.piece_type[p] === 'navy') n++
	}
	return n
}

ln('=== 0) 注册 / 前奏入牌堆 ===')
{
	ok(!!I.RESPONSE_EFFECTS[CARD], '17213 有触发配置 RESPONSE_EFFECTS')
	ok(!!I.RESPONSE_EFFECT_IMPL[CARD], '17213 有实现 RESPONSE_EFFECT_IMPL')
	ok(I.RESPONSE_EFFECTS[CARD].trigger.on === 'battle', '触发时点 = battle')
	ok(I.inst_card(CARD).name === '企业号航空母舰', '卡名 = 企业号航空母舰')
	const g2 = rules.setup(20261227, 'Episode 2', {})
	const all = (g2.prelude.decks[US] || []).concat(g2.prelude.hands[US] || []).map(String)
	ok(all.indexOf(CARD) >= 0, 'Episode 2 美国前奏牌堆/手牌含 17213（双表齐备自动入堆）')
}

ln('')
ln('=== 1) trigger.filter 真值表 ===')
{
	const g = fresh()
	const f = I.RESPONSE_EFFECTS[CARD].trigger.filter
	ok(f(g, { nation: US, kind: 'sea', space: EA }, 'allies') === true,
		'美国发起海战 + 战斗海域可建美国海军 -> true')
	ok(f(g, { nation: JP, kind: 'sea', space: EA, victimNation: US }, 'allies') === true,
		'美国被发起海战（victimNation=美国）-> true')
	ok(f(g, { nation: JP, kind: 'sea', space: EA, result: { removed_nation: US } }, 'allies') === true,
		'空军代受分支兜底（result.removed_nation=美国）-> true')
	ok(f(g, { nation: US, kind: 'land', space: CAN }, 'allies') === false,
		'陆战 -> false')
	ok(f(g, { nation: '英国', kind: 'sea', space: EA, victimNation: '英国' }, 'allies') === false,
		'非美国发起且受害非美国 -> false')
	ok(f(g, { nation: US, kind: 'sea', space: EA }, 'axis') === false,
		'轴心视角 -> false')
	ok(f(g, { nation: US, kind: 'sea', space: MP }, 'allies') === false,
		'战斗海域不可建美国海军（<中太平洋>无邻接本国陆军）-> false')
	ok(f(g, { nation: US, kind: 'sea' }, 'allies') === false,
		'缺少战斗地区 -> false')
	g._armamentBattling = true
	ok(f(g, { nation: US, kind: 'sea', space: EA }, 'allies') === false,
		'_armamentBattling 防护 -> false')
	g._armamentBattling = false
	g.location['pJP_EA'] = EA
	g.piece_nation['pJP_EA'] = JP
	g.piece_type['pJP_EA'] = 'navy'
	I.refresh(g)
	ok(f(g, { nation: JP, kind: 'sea', space: EA, victimNation: US }, 'allies') === false,
		'战斗海域仍有敌方部队（can_build_at 不满足）-> false')
}

ln('')
ln('=== 2) 真实触发：美国发起海战 -> 弃手牌 -> 在战斗海域建设美国海军 ===')
{
	let g = fresh()
	I.end_neutral(g, US, '测试', {})
	ok(I.is_neutral(g, US) === false, '预备：美国已结束中立（可发起海战）')
	place(g, 'pJP_EA', JP, 'navy', EA)
	g.table_responses = [{ card_id: CARD, owner_side: 'allies', nation: US }]
	I.refresh(g)
	const batt = I.do_battle(g, US, EA, 'pJP_EA', 'sea', {})
	ok(batt && batt.ok === true, '美国对<东太平洋>发起海战成功')
	const v = rules.view(g, 'Allies')
	ok(!!v.pending_trigger && v.pending_trigger.current === CARD, '出现 17213 军备发动窗口')
	ok((v.actions || {}).trigger_response === 1 && (v.actions || {}).pass_response === 1,
		'白名单放行 trigger_response / pass_response')
	const hand0 = g.hands[US].length
	g = rules.action(g, 'Allies', 'trigger_response', {})
	ok(g.hands[US].length === hand0 && !!rules.view(g, 'Allies').pending_trigger,
		'不带 drop 的 trigger_response 被拒（需先选弃 1 张手牌）')
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [g.hands[US][0]] })
	ok(g.hands[US].length === hand0 - 1, '发动支付军备代价：弃 1 张美国手牌（' + hand0 + '->' + g.hands[US].length + '）')
	ok(countNavyAt(g, EA, US) === 1, '结算后在<东太平洋>建设 1 支美国海军')
	ok(!(g.table_responses || []).some(x => x.card_id === CARD), '该卡结算后离桌')
	ok((g.discard[US] || []).indexOf(CARD) >= 0, '该卡进美国弃牌堆')
	ok(g.log.some(x => String(x).indexOf('企业号航空母舰') >= 0), '日志含《企业号航空母舰》')
	ok(!rules.view(g, 'Allies').pending_trigger, '结算后发动窗口关闭')
	ok(g._armamentBattling === false, '_armamentBattling 已复位')
}

ln('')
ln('=== 3) 真实触发：日本攻击美国海军（被发起海战）-> 可在战斗海域重建 ===')
{
	let g = fresh()
	place(g, 'pUS_EA', US, 'navy', EA)
	place(g, 'pJP_MP', JP, 'navy', MP)
	I.set_supply_point(g, MP, 'axis', true)
	g.table_responses = [{ card_id: CARD, owner_side: 'allies', nation: US }]
	I.refresh(g)
	const before = countNavyAt(g, EA, US)
	const batt = I.do_battle(g, JP, EA, 'pUS_EA', 'sea', {})
	ok(batt && batt.ok === true && batt.removed_nation === US, '日本海战移除美国海军（victimNation=美国）')
	ok(countNavyAt(g, EA, US) === before - 1, '美国海军被移除')
	ok(!!rules.view(g, 'Allies').pending_trigger, '美国阵营出现 17213 发动窗口')
	const hand0 = g.hands[US].length
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [g.hands[US][0]] })
	ok(g.hands[US].length === hand0 - 1, '发动弃 1 张美国手牌')
	ok(countNavyAt(g, EA, US) === before, '在战斗海域<东太平洋>重建 1 支美国海军')
	ok((g.discard[US] || []).indexOf(CARD) >= 0, '该卡进美国弃牌堆')
	ok(g.log.some(x => String(x).indexOf('企业号航空母舰') >= 0), '日志含《企业号航空母舰》')
}

ln('')
ln('=== 4) 放弃 / 陆战 / 不可建海域不触发且不消耗 ===')
{
	/* 放弃发动：不建设、卡仍在桌面 */
	let g = fresh()
	I.end_neutral(g, US, '测试', {})
	place(g, 'pJP_EA', JP, 'navy', EA)
	g.table_responses = [{ card_id: CARD, owner_side: 'allies', nation: US }]
	I.refresh(g)
	I.do_battle(g, US, EA, 'pJP_EA', 'sea', {})
	ok(!!rules.view(g, 'Allies').pending_trigger, '预备：放弃用例出现发动窗口')
	g = rules.action(g, 'Allies', 'pass_response', {})
	ok(countNavyAt(g, EA, US) === 0, 'pass_response 放弃：不在战斗海域建设海军')
	ok((g.table_responses || []).some(x => x.card_id === CARD), '放弃不消耗该卡（仍在桌面）')
	ok(!rules.view(g, 'Allies').pending_trigger, '放弃后窗口关闭')

	/* 陆战不触发 */
	let g2 = fresh()
	I.end_neutral(g2, US, '测试', {})
	place(g2, 'pJP_CAN', JP, 'army', CAN)
	g2.table_responses = [{ card_id: CARD, owner_side: 'allies', nation: US }]
	I.refresh(g2)
	const rl = I.do_battle(g2, US, CAN, 'pJP_CAN', 'land', {})
	ok(rl && rl.ok === true, '预备：美国对<加拿大>发起陆战成功')
	ok(!rules.view(g2, 'Allies').pending_trigger, '陆战后不弹 17213 窗口')
	ok((g2.table_responses || []).some(x => x.card_id === CARD), '陆战不消耗该卡')

	/* 战斗海域不可建（<中太平洋>无邻接本国陆军）：预检不弹窗 */
	let g3 = fresh()
	I.end_neutral(g3, US, '测试', {})
	place(g3, 'pUS_EA', US, 'navy', EA)
	place(g3, 'pJP_MP', JP, 'navy', MP)
	g3.table_responses = [{ card_id: CARD, owner_side: 'allies', nation: US }]
	I.refresh(g3)
	const rb = I.do_battle(g3, US, MP, 'pJP_MP', 'sea', {})
	ok(rb && rb.ok === true, '预备：美国对<中太平洋>发起海战成功')
	ok(!rules.view(g3, 'Allies').pending_trigger, '战斗海域不可建美国海军 -> 预检不弹窗（不白付代价）')
	ok((g3.table_responses || []).some(x => x.card_id === CARD), '不可建时不消耗该卡')

	/* impl 缺地区直接拒绝 */
	const r0 = I.RESPONSE_EFFECT_IMPL[CARD](fresh(), 'allies', {})
	ok(r0 && r0.ok === false, 'impl 缺少战斗地区 -> 返回失败')
}

ln('')
ln('总计 PASS=' + pass + ' FAIL=' + fail)
process.exit(fail ? 1 : 0)
