/*
 * 回归测试：17529《摩尔曼斯克运输船队》建设预算期间，响应卡能表态（死锁修复）。
 *
 * 现场（玩家报障 2026-11-29）：
 *   美国打 17529 → 让权苏联建设（pending_autobahn source='su_build_delegate'）
 *   → 苏联建陆军触发意大利 17731《不可思议行动》（build 响应）
 *   → do_action 的 pending_autobahn 守卫没放行 trigger_response，
 *     轴心侧 view.actions 里明明有 trigger_response，点了却被吞
 *     （日志只写「高速公路结算中…」）；
 *   → 苏联侧 17846《坦克运输》因"响应窗口未决"恒 ready=false
 *   → 双方都无法推进 = 卡死。
 *
 * 修复：do_action 的 pending_autobahn 守卫放行响应栈五个动作
 *       （trigger_response / pass_response / resolve_response_choice /
 *         response_reorder / response_confirm），与 pending_theater 守卫同款。
 *
 * 用法：node tools/_smoke_17529_17731.js
 */
const path = require('path')
const R = require(path.join(__dirname, '..', 'rules.js'))
const I = R._internal

let fail = 0
function ok(label, cond, extra) {
	console.log((cond ? '  PASS  ' : '  FAIL  ') + label + (extra ? '  | ' + extra : ''))
	if (!cond) fail++
}

function makeGame() {
	const g = R.setup(1)
	delete g.opening
	g.current_nation = '苏联'
	g.active = 'Allies'
	g.turn_phase = 'play'
	g.turn = 1
	g.table = g.table || {}
	g.table['苏联'] = ['17846#1']            /* 桌面《坦克运输》 */
	g.hands['苏联'] = ['17800#1']             /* 付代价用的「建设陆军」 */
	g.table_responses = g.table_responses || []
	g.table_responses.push({
		card_id: '17731#1', card_face: '17731', nation: '意大利',
		owner_side: 'axis', name: '不可思议行动',
	})
	const ROSS = I.data.id_of('罗斯')
	const nbrs = I.data.spaces[ROSS].connections || []
	const US_SPACE = nbrs.find(x => I.data.spaces[x] && I.data.spaces[x].terrain === 'land')
	g.location['us1'] = US_SPACE
	g.piece_nation['us1'] = '美国'
	g.piece_type['us1'] = 'army'
	/* 17529 委托 + 建设预算（真实字段形状） */
	g.su_build_delegate = { nation: '苏联', steps: [], done: 0, return_nation: '美国', card_id: '17529' }
	g.pending_autobahn = {
		remaining: 1, total: 1, actor: '苏联', source: 'su_build_delegate',
		delegate: { return_nation: '美国', card_id: '17529' },
	}
	g.limited_connections = I.compute_connections(g)
	return { g, ROSS }
}

const { g, ROSS } = makeGame()
R.action(g, 'Allies', 'resolve_autobahn', { space: ROSS })

console.log('=== A. 建设后：17731 进响应栈，坦克运输被响应窗口挡住 ===')
ok('17731 已压栈', (g.response_stack || []).some(f => String(f.card_id).indexOf('17731') === 0),
	JSON.stringify((g.response_stack || []).map(f => f.card_id)))
{
	const v = R.view(g, 'Axis')
	ok('轴心侧 actions 含 trigger_response', !!v.actions && v.actions.trigger_response === 1)
	ok('轴心侧能看到 pending_trigger', !!v.pending_trigger)
}
{
	const v = R.view(g, 'Allies')
	const ts = (v.table_status || []).find(x => String(x.card).indexOf('17846') === 0)
	ok('苏联侧 17846 ready=false（响应未决，符合配给优先）', !!ts && ts.ready === false,
		ts ? ts.ready_reason : '(不可见)')
}

console.log('\n=== B. 轴心提交 trigger_response：必须真的结算（不被守卫吞掉）===')
{
	const before = (R.view(g, 'Axis').log || []).length
	R.action(g, 'Axis', 'trigger_response', { card: '17731#1' })
	ok('17731 已移出响应栈', (g.response_stack || []).length === 0,
		JSON.stringify((g.response_stack || []).map(f => f.card_id)))
	ok('日志出现《不可思议行动》触发', g.log.some(l => /不可思议行动.*触发/.test(l)),
		JSON.stringify(g.log.slice(-2)))
	ok('未被「高速公路结算中」吞掉', !g.log.slice(before).some(l => /高速公路结算中/.test(l)),
		JSON.stringify(g.log.slice(before)))
}

console.log('\n=== C. 响应结算后：坦克运输恢复可用，预算可收尾 ===')
{
	const v = R.view(g, 'Allies')
	const ts = (v.table_status || []).find(x => String(x.card).indexOf('17846') === 0)
	ok('17846 ready=true', !!ts && ts.ready === true, ts ? ts.ready_reason : '(不可见)')
	ok('actions 含 activate_status:17846', !!v.actions && !!v.actions['activate_status:17846#1'])
	ok('actions 含 finish_su_build_budget（可收尾）', !!v.actions && !!v.actions.finish_su_build_budget)
}

console.log('\n' + (fail === 0 ? 'ALL PASS' : fail + ' FAIL'))
process.exitCode = fail ? 1 : 0
