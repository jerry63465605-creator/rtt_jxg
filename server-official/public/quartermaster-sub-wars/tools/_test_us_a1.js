/*
 * US-A1 美国军备三张：17211 北卡罗来纳级 / 17212 菲律宾侦察兵 / 17217 自由轮
 * 覆盖：
 *   · 注册（RESPONSE_EFFECTS / RESPONSE_EFFECT_IMPL / 前奏 Episode 2 入牌堆）
 *   · 17211：计分触发 → 先付代价 → 挂起选<夏威夷>相邻地区（仅可征召地）→ 非法选择不扣牌 → 合法选择征召美国海军
 *   · 17212：计分触发 → 在<菲律宾>征召美国陆军；已占满时 filter 预检不弹窗
 *   · 17217：多帧同组延迟激活（响应栈清空前不建委托）→ 英国建设 1 支陆军委托
 *            → view 字段（source/card_name/total=1）、点地建设归还美国、next_phase 守卫
 *            → 15341 澳大利亚劳管局替换建设（forgo）；无地无替换卡时 filter 预检不弹窗
 *   · 17526 民主兵工厂回归：泛化后 card_name/日志/两阶段流程不受影响
 * 真实引擎路径：rules.setup + rules.action（next_phase / trigger_response / resolve_response_choice / resolve_uk_build_delegate）。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const PH = I.PH

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const US = '美国'
const UK = '英国'

function fresh() {
	let g = rules.setup(20261227, 'Standard', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	return g
}

/* 把盘面摆成美国补给阶段（下一步 next_phase 进计分阶段），并把指定军备卡暗置在美国响应区 */
function toUsSupplyScoring(g, cards) {
	g.current_nation = US
	g.turn_owner = US
	g.active = 'Allies'
	g.turn_phase = PH.SUPPLY
	g.table_responses = (cards || []).map(id => ({
		card_id: id, owner_side: 'allies', nation: US,
	}))
	return g
}

function clearUkHome(g) {
	const home = I.space_id_of('不列颠')
	for (const p in g.location) {
		if (g.location[p] === home && g.piece_nation[p] === UK) delete g.location[p]
	}
	return g
}

function countAt(g, sp, nation, type) {
	let n = 0
	for (const p in g.location) {
		if (g.location[p] === sp && g.piece_nation[p] === nation &&
			(!type || g.piece_type[p] === type)) n++
	}
	return n
}

function ukArmies(g) {
	let n = 0
	for (const p in g.location) {
		if (g.piece_nation[p] === UK && g.piece_type[p] === 'army') n++
	}
	return n
}

ln('=== 0) 注册 / 前奏入牌堆 / 基础元数据 ===')
{
	ok(!!I.RESPONSE_EFFECTS['17211'] && !!I.RESPONSE_EFFECT_IMPL['17211'], '17211 北卡罗来纳级 已注册')
	ok(!!I.RESPONSE_EFFECTS['17212'] && !!I.RESPONSE_EFFECT_IMPL['17212'], '17212 菲律宾侦察兵 已注册')
	ok(!!I.RESPONSE_EFFECTS['17217'] && !!I.RESPONSE_EFFECT_IMPL['17217'], '17217 自由轮 已注册')
	ok(I.RESPONSE_EFFECTS['17211'].trigger.on === 'scoring' &&
		I.RESPONSE_EFFECTS['17212'].trigger.on === 'scoring' &&
		I.RESPONSE_EFFECTS['17217'].trigger.on === 'scoring', '三张时点均为 scoring')
	ok(I.inst_card('17211').name === '北卡罗来纳级' &&
		I.inst_card('17212').name === '菲律宾侦察兵' &&
		I.inst_card('17217').name === '自由轮', '卡名一致')
	const g2 = rules.setup(20261227, 'Episode 2', {})
	const all = (g2.prelude.decks[US] || []).concat(g2.prelude.hands[US] || []).map(String)
	ok(['17211', '17212', '17217'].every(x => all.indexOf(x) >= 0), 'Episode 2 美国前奏牌堆/手牌含三张军备')
}

ln('')
ln('=== 1) 17211 北卡罗来纳级：触发 → 选相邻可征召地区 → 征召美国海军 ===')
{
	let g = toUsSupplyScoring(fresh(), ['17211'])
	const hw = I.space_id_of('夏威夷')
	const nb = I.neighbors_of(g, Number(hw), 'allies').map(Number)
	ok(I.RESPONSE_EFFECTS['17211'].trigger.filter(g, { nation: US }, 'allies') === true,
		'预检：美国计分且有可征召相邻海域 -> true')
	ok(I.RESPONSE_EFFECTS['17211'].trigger.filter(g, { nation: US }, 'axis') === false,
		'轴心视角 -> false')
	ok(I.RESPONSE_EFFECTS['17211'].trigger.filter(g, { nation: '德国' }, 'allies') === false,
		'非美国计分阶段 -> false')

	g = rules.action(g, 'Allies', 'next_phase', {})
	ok(g.turn_phase === PH.SCORING, '已进入计分阶段')
	ok(!!rules.view(g, 'Allies').pending_trigger, '出现军备发动窗口 pending_trigger')

	const hand0 = g.hands[US].length
	const drop = g.hands[US][0]
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [drop] })
	ok(g.hands[US].length === hand0 - 1, '发动先弃 1 张美国手牌（' + hand0 + '->' + g.hands[US].length + '）')
	const v1 = rules.view(g, 'Allies')
	const rc = v1.response_choice
	ok(rc && rc.kind === 'space' && rc.card_id === '17211', '挂起选地区 response_choice(kind=space)')
	const cands = (rc && rc.candidates || []).map(c => Number(c.id))
	ok(cands.length === nb.filter(sp => I.can_recruit_at(g, US, sp, 'navy').ok).length && cands.length > 0,
		'候选 = <夏威夷>相邻且可征召美国海军的地区（' + cands.length + ' 处）')
	ok(cands.every(sp => nb.indexOf(sp) >= 0), '候选均在<夏威夷>相邻范围内')
	ok((g.table_responses || []).some(x => x.card_id === '17211'), '选地区前该卡仍在桌面（未消耗）')

	g = rules.action(g, 'Allies', 'resolve_response_choice', { choice: 999 })
	ok(!!rules.view(g, 'Allies').response_choice, '非法选择被拒，仍停在选择窗口')
	ok((g.table_responses || []).some(x => x.card_id === '17211'), '非法选择不消耗该卡')

	const pick = cands[0]
	g = rules.action(g, 'Allies', 'resolve_response_choice', { choice: pick })
	ok(countAt(g, pick, US, 'navy') >= 1, '在所选海域<' + I.data.name_of(pick) + '>征召 1 支美国海军')
	ok(!rules.view(g, 'Allies').response_choice, '选择完成后窗口关闭')
	ok(!(g.table_responses || []).some(x => x.card_id === '17211'), '该卡已结算离桌')
	ok((g.discard[US] || []).indexOf('17211') >= 0, '该卡进美国弃牌堆')
	ok(g.log.some(x => String(x).indexOf('北卡罗来纳级') >= 0), '日志含《北卡罗来纳级》')
}

ln('')
ln('=== 2) 17212 菲律宾侦察兵：在<菲律宾>征召美国陆军；已占满时预检不弹窗 ===')
{
	const ph = I.space_id_of('菲律宾')
	let g = toUsSupplyScoring(fresh(), ['17212'])
	ok(I.RESPONSE_EFFECTS['17212'].trigger.filter(g, { nation: US }, 'allies') === true,
		'预检：<菲律宾>可征召美国陆军 -> true')
	g = rules.action(g, 'Allies', 'next_phase', {})
	ok(!!rules.view(g, 'Allies').pending_trigger, '出现军备发动窗口')
	const hand0 = g.hands[US].length
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [g.hands[US][0]] })
	ok(g.hands[US].length === hand0 - 1, '发动弃 1 张美国手牌')
	ok(countAt(g, ph, US, 'army') === 1, '<菲律宾>美国陆军 0 -> 1')
	ok(!rules.view(g, 'Allies').response_choice, '无需选择直接结算')
	ok((g.discard[US] || []).indexOf('17212') >= 0, '该卡进美国弃牌堆')
	ok(g.log.some(x => String(x).indexOf('菲律宾侦察兵') >= 0), '日志含《菲律宾侦察兵》')

	/* 已占满：先放 1 支美国陆军在<菲律宾>，filter 应预检不弹窗（避免白付代价） */
	let g2 = fresh()
	const r = I.recruit_piece(g2, US, 'army', ph)
	ok(r && r.ok !== false, '预备：在<菲律宾>预置 1 支美国陆军')
	g2 = toUsSupplyScoring(g2, ['17212'])
	ok(I.RESPONSE_EFFECTS['17212'].trigger.filter(g2, { nation: US }, 'allies') === false,
		'<菲律宾>已占满 -> 预检 false')
	g2 = rules.action(g2, 'Allies', 'next_phase', {})
	ok(!rules.view(g2, 'Allies').pending_trigger, '已占满时不弹发动窗（不白付弃牌代价）')
	ok(countAt(g2, ph, US, 'army') === 1, '<菲律宾>陆军数保持 1')
}

ln('')
ln('=== 3) 17217 自由轮：多帧同组延迟激活英国建设委托 ===')
{
	let g = clearUkHome(fresh())
	ok(I.uk_build_places(g, UK, 'army').length > 0, '预备：清空<不列颠>后英国有陆军可建地')
	g = toUsSupplyScoring(g, ['17217', '17212'])
	g = rules.action(g, 'Allies', 'next_phase', {})
	const pt = rules.view(g, 'Allies').pending_trigger
	ok(!!pt && pt.order.length === 2, '两张军备同组（17217 + 17212）')
	ok(I.RESPONSE_EFFECTS['17217'].trigger.filter(g, { nation: US }, 'allies') === true,
		'17217 预检：英国有可建地 -> true')

	g = rules.action(g, 'Allies', 'response_confirm', {})
	ok(!g.uk_build_request && !g.uk_build_delegate, '仅确认顺序：尚未建立任何委托')

	/* 先触发 17217：同组还有 17212 未结算 -> 只登记 request，不立刻建委托（避免白名单死锁） */
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [g.hands[US][0]] })
	ok(g.uk_build_request && g.uk_build_request.source === '17217', '触发 17217 登记 uk_build_request')
	ok(!g.uk_build_delegate, '响应栈未清空时延迟建立 uk_build_delegate')
	const vA = rules.view(g, 'Allies')
	ok(!!vA.pending_trigger, '同组还有 17212 待表态')
	ok(!(vA.actions || {}).resolve_uk_build_delegate, '延迟期间不下发 resolve_uk_build_delegate 白名单')
	ok(g.current_nation === US, '延迟期间 current_nation 仍为美国')

	/* 再触发 17212：响应栈清空 -> response_reconcile_active 建立英国建设委托 */
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [g.hands[US][0]] })
	ok(!g.uk_build_request && !!g.uk_build_delegate, '本组响应清空后自动建立 uk_build_delegate')
	ok(g.uk_build_delegate.source === '17217' && g.uk_build_delegate.return_nation === US,
		'委托记录来源 17217、归还国 美国')
	ok(g.current_nation === UK, '操作权切到英国（current_nation=英国）')
	const vB = rules.view(g, 'Allies')
	const dg = vB.uk_build_delegate
	ok(dg && dg.source === '17217' && dg.card_name === '自由轮', 'view 透出 source=17217 / card_name=自由轮')
	ok(dg.stage === 'build' && dg.current === 'army' && dg.total === 1 && dg.order.length === 1,
		'单步委托：stage=build / current=army / total=1')
	ok(dg.candidates && dg.candidates.length > 0, '英国可见陆军建设候选')
	ok((vB.actions || {}).resolve_uk_build_delegate === 1, '英国白名单放行 resolve_uk_build_delegate')

	/* 委托期间禁止 next_phase（否则按英国误推进阶段） */
	const phBefore = g.turn_phase
	g = rules.action(g, 'Allies', 'next_phase', {})
	ok(g.turn_phase === phBefore && !!g.uk_build_delegate, '委托未完成时 next_phase 被拒，阶段不变')
	ok(g.log.some(x => String(x).indexOf('请先完成英国的建设') >= 0), '日志提示先完成英国建设')

	/* 英国点候选地区建设 1 支陆军 -> 委托收尾归还美国 */
	const spot = dg.candidates[0].id
	const before = ukArmies(g)
	g = rules.action(g, 'Allies', 'resolve_uk_build_delegate', { space: spot, build: 'army' })
	ok(ukArmies(g) === before + 1, '英国陆军数 +1')
	ok(!g.uk_build_delegate, '建设完成后委托清除')
	ok(g.current_nation === US, '操作权归还美国（current_nation=美国）')
	ok(g.log.some(x => String(x).indexOf('【自由轮】') >= 0), '日志前缀为【自由轮】')
	ok(!(rules.view(g, 'Allies').actions || {}).resolve_uk_build_delegate, '委托结束后白名单不再下发')
}

ln('')
ln('=== 4) 17217 自由轮 + 15341 澳大利亚劳管局「替换建设陆军」 ===')
{
	let g = clearUkHome(fresh())
	g.table[UK] = g.table[UK] || []
	g.table[UK].push('15341#1')
	g = toUsSupplyScoring(g, ['17217'])
	g = rules.action(g, 'Allies', 'next_phase', {})
	g = rules.action(g, 'Allies', 'trigger_response', { drop: [g.hands[US][0]] })
	ok(!!g.uk_build_delegate && g.uk_build_delegate.source === '17217', '单帧触发直接建立 17217 委托')
	const v = rules.view(g, 'Allies')
	const fc = (v.uk_build_delegate && v.uk_build_delegate.forgo_cards) || []
	ok(fc.length === 1 && fc[0].id === '15341#1' && fc[0].name === '澳大利亚劳管局',
		'forgo_cards 下发 15341 澳大利亚劳管局')
	const before = ukArmies(g)
	const au = I.space_id_of('澳大利亚')
	const auBefore = countAt(g, au, UK, 'army')
	g = rules.action(g, 'Allies', 'resolve_uk_build_delegate', { forgo: '15341#1' })
	ok(countAt(g, au, UK, 'army') === auBefore + 1 && ukArmies(g) >= before + 1,
		'用 15341 替换：<澳大利亚>征召 1 支英国陆军')
	ok(!g.uk_build_delegate && g.current_nation === US, '替换后该步视为已建造并归还美国')
	const logs = g.log.join('\n')
	ok(logs.indexOf('【自由轮】') >= 0 && logs.indexOf('澳大利亚劳管局') >= 0,
		'日志为【自由轮】前缀并写明替换卡')
}

ln('')
ln('=== 5) 17217 无地无替换卡时不弹窗 / 已有委托时拒绝二次建立 ===')
{
	/* 默认开局：英国<不列颠>已有陆军、无处可再建陆军；桌面无 15341/15342 */
	let g = fresh()
	ok(I.uk_build_places(g, UK, 'army').length === 0, '默认开局：英国无陆军可建地')
	g = toUsSupplyScoring(g, ['17217'])
	ok(I.RESPONSE_EFFECTS['17217'].trigger.filter(g, { nation: US }, 'allies') === false,
		'无地无替换卡 -> 预检 false')
	g = rules.action(g, 'Allies', 'next_phase', {})
	ok(!rules.view(g, 'Allies').pending_trigger, '不弹 17217 发动窗（不白付代价）')

	/* 已有委托/排队时应拒绝再次登记 */
	let g2 = clearUkHome(fresh())
	I.offer_uk_build_delegate(g2, US)
	ok(!!g2.uk_build_delegate, '预备：已有 17526 委托')
	ok(I.RESPONSE_EFFECTS['17217'].trigger.filter(g2, { nation: US }, 'allies') === false,
		'已有委托 -> 17217 预检 false')
	const r = I.RESPONSE_EFFECT_IMPL['17217'](g2, 'allies', { nation: US })
	ok(r && r.ok === false, '已有委托 -> impl 拒绝登记')
}

ln('')
ln('=== 6) 17526 民主兵工厂回归：泛化后名称/两阶段流程不变 ===')
{
	let g = clearUkHome(fresh())
	g.current_nation = US
	g.turn_owner = US
	g.active = 'Allies'
	I.offer_uk_build_delegate(g, US)
	ok(!!g.uk_build_delegate && g.uk_build_delegate.source === '17526', '17526 委托建立（source=17526）')
	let v = rules.view(g, 'Allies')
	ok(v.uk_build_delegate.card_name === '民主兵工厂' && v.uk_build_delegate.total === 2,
		'view card_name=民主兵工厂 / total=2')
	ok(v.uk_build_delegate.stage === 'order', 'stage=order 先选顺序')
	g = rules.action(g, 'Allies', 'resolve_uk_build_delegate', { first: 'navy' })
	v = rules.view(g, 'Allies')
	ok(v.uk_build_delegate.stage === 'build' && v.uk_build_delegate.current === 'navy',
		'选先海军 -> 进入 navy 步')
	ok(g.log.some(x => String(x).indexOf('【民主兵工厂】') >= 0), '日志前缀仍为【民主兵工厂】')
}

ln('')
ln('总计 PASS=' + pass + ' FAIL=' + fail)
process.exit(fail ? 1 : 0)
