/*
 * 德国军备 14909 88mm 防空炮
 * 卡面：德国陆军被攻击时：使其在本次战斗中不会被移除，然后消灭发起该陆战的敌方陆军。
 *
 * 口径：仅限敌方陆军发起单位；保护只作用该支德国陆军、只在本次战斗；
 *       保护后精确消灭记录的敌方陆军发起单位。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name, extra) {
	if (c) { pass++; console.log('   PASS  ' + name) }
	else { fail++; console.log('   FAIL  ' + name + (extra ? '  | ' + extra : '')) }
}
function ln(s) { console.log(s) }

const CARD = '14909'
const DE = '德国'
const UK = '英国'
const IT = '意大利'
const GER = D.id_of('德国')
const WEU = D.id_of('西欧')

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
function clearAt(g, sp) {
	for (const p of Object.keys(g.location)) {
		if (g.location[p] === sp) g.location[p] = null
	}
}
function give(g, face, nation) {
	rules.action(g, nation === UK || nation === '美国' || nation === '苏联' ? 'Allies' : 'Axis',
		'debug_add_card', { face: face, nation: nation, dest: 'hand' })
}
function ensureGermanHand(g) {
	if (!(g.hands[DE] || []).length) give(g, '15301', DE)
}
function setPlay(g, nation) {
	const side = nation === UK ? 'Allies' : (nation === DE ? 'Axis' : 'Allies')
	rules.action(g, side, 'debug_set_phase', { nation: nation, phase: 'play' })
	I.refresh(g)
}
function put14909(g) {
	g.table_responses = [{ card_id: CARD, owner_side: 'axis', nation: DE }]
}

/* 构造：德国陆军在<德国>，英国陆军在相邻<西欧>且已补给；英国可打出《发起陆战》 */
function setupBattle(opts) {
	opts = opts || {}
	const g = fresh()
	clearAt(g, GER)
	clearAt(g, WEU)
	place(g, 'de_victim', DE, 'army', GER)
	if (opts.germanAir) place(g, 'de_air', DE, 'air', GER)
	if (opts.attackerType === 'navy') {
		const sea = I.get_connections(g, GER, 'axis').find(sp => D.spaces[sp] && D.spaces[sp].terrain === 'sea')
		place(g, 'uk_att', UK, 'navy', sea)
	} else {
		place(g, 'uk_att', UK, 'army', WEU)
	}
	put14909(g)
	ensureGermanHand(g)
	g.neutral['美国'] = false
	g.neutral['苏联'] = false
	I.refresh(g)
	I.grant_supply(g, 'uk_att', g.turn)
	setPlay(g, UK)
	give(g, '15301', UK)
	I.refresh(g)
	return g
}
function startBattle(g) {
	const card = (g.hands[UK] || []).find(x => String(x).split('#')[0] === '15301')
	return rules.action(g, 'Allies', 'play_card', {
		card: card, space: GER, piece: 'de_victim', from: 'uk_att',
	})
}

ln('=== 0) 注册 / 卡面 / 触发筛选 ===')
{
	ok(!!I.RESPONSE_EFFECTS[CARD], '14909 有 RESPONSE_EFFECTS')
	ok(!!I.RESPONSE_EFFECT_IMPL[CARD], '14909 有 RESPONSE_EFFECT_IMPL')
	ok(I.RESPONSE_EFFECTS[CARD].suspend === true, '挂起型保护卡 suspend:true')
	ok(I.RESPONSE_EFFECTS[CARD].trigger.on === 'piece_attacked', '触发时点 piece_attacked')
	ok(I.inst_card(CARD).text === '德国陆军被攻击时：使其在本次战斗中不会被移除，然后消灭发起该陆战的敌方陆军。',
		'卡面文案已更新')

	const g = fresh()
	clearAt(g, GER)
	clearAt(g, WEU)
	place(g, 'de_victim', DE, 'army', GER)
	place(g, 'it_victim', IT, 'army', GER)
	place(g, 'de_navy', DE, 'navy', GER)
	place(g, 'uk_att', UK, 'army', WEU)
	place(g, 'it_att', IT, 'army', WEU)
	const sea = I.get_connections(g, GER, 'axis').find(sp => D.spaces[sp] && D.spaces[sp].terrain === 'sea')
	place(g, 'uk_navy', UK, 'navy', sea)
	put14909(g)
	I.refresh(g)
	const f = I.RESPONSE_EFFECTS[CARD].trigger.filter
	const base = { nation: DE, space: GER, kind: 'land', piece: 'de_victim', attacker: UK, attacker_piece: 'uk_att' }
	ok(f(g, base, 'axis') === true, '德国陆军被敌方陆军发起陆战 -> true')
	ok(f(g, base, 'allies') === false, '同盟视角 -> false')
	ok(f(g, null, 'axis') === false, '缺少 ctx -> false')
	ok(f(g, Object.assign({}, base, { kind: 'sea' }), 'axis') === false, '海战 -> false')
	ok(f(g, Object.assign({}, base, { piece: 'it_victim' }), 'axis') === false, '受击方非德国陆军 -> false')
	ok(f(g, Object.assign({}, base, { piece: 'de_navy' }), 'axis') === false, '受击方为海军 -> false')
	ok(f(g, Object.assign({}, base, { attacker_piece: null }), 'axis') === false, '未记录发起单位 -> false')
	ok(f(g, Object.assign({}, base, { attacker_piece: 'uk_navy' }), 'axis') === false, '海军发起单位 -> false')
	ok(f(g, Object.assign({}, base, { attacker_piece: 'it_att' }), 'axis') === false, '轴心陆军发起单位 -> false')
	ok(f(g, Object.assign({}, base, { attacker_piece: 'ghost' }), 'axis') === false, '发起单位已不在场 -> false')

	const c1 = I.guard_card_candidates(g, 'de_victim', UK, GER, 'land', 'uk_att')
	ok(c1.some(x => x.card_id === CARD), 'guard_card_candidates：敌方陆军发起 -> 含 14909')
	const c2 = I.guard_card_candidates(g, 'de_victim', UK, GER, 'land', 'uk_navy')
	ok(!c2.some(x => x.card_id === CARD), 'guard_card_candidates：海军发起 -> 不含 14909')
	const c3 = I.guard_card_candidates(g, 'de_victim', UK, GER, 'land', null)
	ok(!c3.some(x => x.card_id === CARD), 'guard_card_candidates：无发起单位 -> 不含 14909')
}

ln('')
ln('=== 1) 真实陆战：保护德国陆军 + 消灭敌方陆军发起单位 ===')
{
	let g = setupBattle()
	const hand0 = (g.hands[DE] || []).length
	g = startBattle(g)
	ok(!!g.pending_battle && g.pending_battle.stage === 'guard', '进入 guard 保护卡挂起')
	const gc = g.pending_battle && (g.pending_battle.guard_cards || []).find(x => String(x.card_id) === CARD)
	ok(!!gc, 'guard 候选含 14909', JSON.stringify(g.pending_battle && g.pending_battle.guard_cards))
	ok(g.location['de_victim'] === GER && g.location['uk_att'] === WEU, '挂起时双方均仍在场')

	/* 未指定弃牌代价 -> 拒绝发动、卡与局面不变 */
	g = rules.action(g, 'Axis', 'resolve_battle', { guard: CARD })
	ok((g.table_responses || []).some(x => x.card_id === CARD), '未付代价被拒：14909 留响应区')
	ok(g.location['uk_att'] === WEU && g.location['de_victim'] === GER, '未付代价被拒：双方仍存活')
	ok(!!g.pending_battle && g.pending_battle.stage === 'guard', '未付代价被拒：guard 窗口保留')
	ok((g.hands[DE] || []).length === hand0, '未付代价被拒：手牌未扣')

	const drop = g.hands[DE][0]
	const n0 = (g.log || []).length
	g = rules.action(g, 'Axis', 'resolve_battle', { guard: CARD, drop: [drop] })
	const lg = (g.log || []).slice(n0).join(' | ')
	ok(g.location['de_victim'] === GER, '★★ 受保护德国陆军仍在场')
	ok(g.location['uk_att'] == null, '★★ 敌方陆军发起单位被消灭')
	ok((g.hands[DE] || []).indexOf(drop) < 0 && (g.hands[DE] || []).length === hand0 - 1,
		'军备代价：弃 1 张德国手牌')
	ok(!(g.table_responses || []).some(x => x.card_id === CARD), '14909 结算后离开响应区')
	ok((g.discard[DE] || []).indexOf(CARD) >= 0, '14909 进入德国弃牌堆')
	ok(!g.pending_battle, '结算后无战斗挂起残留')
	ok((g.modifiers || []).filter(m => m.battleOnly).length === 0, 'battleOnly 保护已清理')
	ok(/本次战斗中不会被移除/.test(lg) && /消灭发起陆战的/.test(lg), '日志包含保护与消灭结果', lg)
}

ln('')
ln('=== 2) 防守方同地区有空军：保护成立后不进入代受，不损失空军 ===')
{
	let g = setupBattle({ germanAir: true })
	g = startBattle(g)
	ok(!!g.pending_battle && g.pending_battle.stage === 'guard', '有空军仍先进入 guard')
	const drop = g.hands[DE][0]
	g = rules.action(g, 'Axis', 'resolve_battle', { guard: CARD, drop: [drop] })
	ok(g.location['de_victim'] === GER, '德国陆军保住')
	ok(g.location['de_air'] === GER, '同地区德国空军原地保留（不代受/不撤离）')
	ok(g.location['uk_att'] == null, '敌方陆军发起单位被消灭')
	ok(!g.pending_battle, '保护后不产生 defend/counter 挂起')
}

ln('')
ln('=== 3) 不使用保护卡：卡不消耗、原战斗正常结算 ===')
{
	let g = setupBattle()
	const hand0 = (g.hands[DE] || []).length
	g = startBattle(g)
	g = rules.action(g, 'Axis', 'resolve_battle', {})
	ok(g.location['de_victim'] == null, '不使用保护卡 -> 德国陆军按原结果被移除')
	ok(g.location['uk_att'] === WEU, '发起单位未被消灭')
	ok((g.table_responses || []).some(x => x.card_id === CARD), '14909 仍在响应区、未消耗')
	ok((g.hands[DE] || []).length === hand0, '未扣手牌')
	ok(!g.pending_battle, '无挂起残留')
}

ln('')
ln('=== 4) 仅限敌方陆军发起单位：海军发起陆战不触发 14909 ===')
{
	let g = setupBattle({ attackerType: 'navy' })
	g = startBattle(g)
	ok(!g.pending_battle && g.pending_battle == null, '海军发起不进入 guard 挂起')
	ok(g.location['de_victim'] == null, '正常陆战消灭德国陆军')
	ok(g.location['uk_att'] != null, '海军发起单位未被 14909 消灭')
	ok((g.table_responses || []).some(x => x.card_id === CARD), '14909 未被触发/消耗')
}

ln('')
ln('=== 5) 本次战斗保护过期：同回合下一场战斗不再保护 ===')
{
	let g = setupBattle()
	g = startBattle(g)
	let drop = g.hands[DE][0]
	g = rules.action(g, 'Axis', 'resolve_battle', { guard: CARD, drop: [drop] })
	ok(g.location['de_victim'] === GER && g.location['uk_att'] == null, '第一战：保护并消灭发起单位')
	ok((g.modifiers || []).filter(m => m.battleOnly).length === 0, '第一战后 battleOnly 已清')

	place(g, 'uk_att2', UK, 'army', WEU)
	I.refresh(g)
	I.grant_supply(g, 'uk_att2', g.turn)
	setPlay(g, UK)
	give(g, '15301', UK)
	I.refresh(g)
	const card2 = (g.hands[UK] || []).find(x => String(x).split('#')[0] === '15301')
	g = rules.action(g, 'Allies', 'play_card', {
		card: card2, space: GER, piece: 'de_victim', from: 'uk_att2',
	})
	ok(g.location['de_victim'] == null, '第二战：德国陆军被正常消灭（无残留保护）')
	ok(g.location['uk_att2'] === WEU, '第二战发起单位存活')
}

ln('')
ln('=== 6) 边界：保护卡结算前发起单位已离场 -> 保护仍结算、跳过消灭 ===')
{
	let g = setupBattle()
	g = startBattle(g)
	ok(!!g.pending_battle && g.pending_battle.stage === 'guard', '进入 guard')
	/* 模拟挂起期间发起单位因其它效果离场 */
	g.location['uk_att'] = null
	const drop = g.hands[DE][0]
	const n0 = (g.log || []).length
	g = rules.action(g, 'Axis', 'resolve_battle', { guard: CARD, drop: [drop] })
	const lg = (g.log || []).slice(n0).join(' | ')
	ok(g.location['de_victim'] === GER, '发起单位离场仍完成保护，德国陆军留在场上')
	ok(!g.pending_battle, '结算完成后无挂起残留')
	ok(!(g.table_responses || []).some(x => x.card_id === CARD), '14909 正常消耗')
	ok(/已不在场，跳过消灭/.test(lg), '日志说明跳过消灭', lg)
}

ln('')
ln('=== 结果 ===')
console.log('  PASS=' + pass + ' FAIL=' + fail)
process.exit(fail ? 1 : 0)
