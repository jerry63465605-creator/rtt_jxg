/* 【2026-12-19】17535 租借法案改真实重打后，被委托国能打出【响应牌】。
 * 旧实现 resolve_us_lend_lease_play 按卡型重放五个分支、漏 RESPONSE -> 响应牌打不出。
 * 新实现：接手 -> grant_extra_play(filter:'card') -> 客户端真实 play_card -> 引擎原生
 * facedown_response 暗置。本测试全走 rules.action 真实路径。
 * 用法：node tools/_real_test_17535_replay_response.js
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'server-official', 'public', 'quartermaster-sub-wars', 'rules.js'))
const I = rules._internal

let fail = 0
function ok(label, cond, extra) {
	console.log((cond ? '  PASS  ' : '  FAIL  ') + label + (extra ? '  | ' + extra : ''))
	if (!cond) fail++
}
function baseGame() {
	const g = rules.setup(20261219, 'Standard', {})
	g.opening = null // 与真实对局一致：否则 build_actions 仍走前奏开局分支
	if (!g.hands) g.hands = {}
	if (!g.discard) g.discard = {}
	g.active = 'Allies'
	I.set_skip_turn_guard(true)
	return g
}

console.log('=== 17535 租借法案真实重打 · 响应牌 ===')
{
	const g = baseGame()
	g.current_nation = '美国'
	g.turn_phase = 'play'
	g.hands['美国'] = ['17535#1']
	g.hands['英国'] = ['15328#1', '15333#1'] // 破译恩尼格码(RESPONSE) + 配给(RESPONSE)
	g.hands['苏联'] = ['15338#1']

	// 1. 美国打出 17535
	rules.action(g, '美国', 'play_card', { card: '17535#1' })
	ok('[1] 打出17535后 delegate.mode=single', g.delegate && g.delegate.mode === 'single',
		'mode=' + (g.delegate && g.delegate.mode))

	// 2. 美国选英国
	rules.action(g, 'Allies', 'resolve_us_lend_lease_select', { nation: '英国' })
	ok('[2] 控制权翻给英国', g.current_nation === '英国', 'cur=' + g.current_nation)
	ok('[2b] 英国手牌含响应牌 15328#1', (g.hands['英国'] || []).indexOf('15328#1') >= 0)

	// 3. 英国点响应牌 -> 接手动作（不再是旧的重放结算）
	rules.action(g, 'Allies', 'resolve_us_lend_lease_play', { card: '15328#1', nation: '英国' })
	ok('[3] 授予额外打出 filter=card 且只限这张', g.extra_play && g.extra_play.source === 'lend_lease' &&
		g.extra_play.filter === 'card' && (g.extra_play.cards || []).indexOf('15328#1') >= 0,
		'ep=' + JSON.stringify(g.extra_play))
	ok('[3b] 下发接手信号 lend_lease_armed', !!(g.lend_lease_armed && g.lend_lease_armed.card === '15328#1'),
		'armed=' + JSON.stringify(g.lend_lease_armed))
	ok('[3c] 牌仍在英国手牌（未结算、等真实打出）', (g.hands['英国'] || []).indexOf('15328#1') >= 0)
	ok('[3d] awaitingPlay.played=false', !!(g.delegate && g.delegate.awaitingPlay && !g.delegate.awaitingPlay.played),
		'ap=' + JSON.stringify(g.delegate && g.delegate.awaitingPlay))

	// 4. 客户端据 token 走真实 play_card 打出响应牌（nation=英国，current_nation 已翻英国）
	const tr0 = (g.table_responses || []).length
	rules.action(g, 'Allies', 'play_card', { card: '15328#1' })
	ok('[4] 响应牌暗置进 table_responses', (g.table_responses || []).length === tr0 + 1 &&
		(g.table_responses || []).some(r => r.card_id === '15328#1'),
		'tr=' + JSON.stringify(g.table_responses))
	ok('[4b] 响应牌从英国手牌移除', (g.hands['英国'] || []).indexOf('15328#1') < 0)
	ok('[4c] 额外打出权已消耗', !g.extra_play, 'ep=' + JSON.stringify(g.extra_play))
	ok('[4d] 接手信号已清', !g.lend_lease_armed, 'armed=' + JSON.stringify(g.lend_lease_armed))
	ok('[4e] awaitingPlay.played=true', !!(g.delegate && g.delegate.awaitingPlay && g.delegate.awaitingPlay.played),
		'ap=' + JSON.stringify(g.delegate && g.delegate.awaitingPlay))

	// 5. view 应下发 step='done' 且 can_finish（无硬挂起时）
	const view = rules.view(g, 'Allies')
	ok('[5] view.us_lend_lease.step=done', view.us_lend_lease && view.us_lend_lease.step === 'done',
		'll=' + JSON.stringify(view.us_lend_lease))

	// 6. 结束委托 -> 摸1张 + 归还美国 + delegate 清空
	const ukBefore = (g.hands['英国'] || []).length
	rules.action(g, 'Allies', 'finish_lend_lease', {})
	ok('[6] 控制权归还美国', g.current_nation === '美国', 'cur=' + g.current_nation)
	ok('[6b] delegate 清空', g.delegate === null, 'dg=' + JSON.stringify(g.delegate))
	ok('[6c] 英国摸1张（打1摸1）', (g.hands['英国'] || []).length === ukBefore + 1,
		'before=' + ukBefore + ' after=' + (g.hands['英国'] || []).length)
}

console.log('\n=== 负例：未接手时不应有 lend_lease 专属接手态（防抢跑/防递归）===')
{
	const g = baseGame()
	g.current_nation = '美国'
	g.turn_phase = 'play'
	g.hands['美国'] = ['17535#1']
	g.hands['英国'] = ['15328#1']
	rules.action(g, '美国', 'play_card', { card: '17535#1' })
	rules.action(g, 'Allies', 'resolve_us_lend_lease_select', { nation: '英国' })
	// 尚未 resolve_us_lend_lease_play：不应有 extra_play / 接手信号 / awaitingPlay
	ok('[N1] 未接手时无 lend_lease 额外打出权',
		!(g.extra_play && g.extra_play.source === 'lend_lease'), 'ep=' + JSON.stringify(g.extra_play))
	ok('[N2] 未接手时无接手信号', !g.lend_lease_armed, 'armed=' + JSON.stringify(g.lend_lease_armed))
	ok('[N3] 未接手时无 awaitingPlay', !(g.delegate && g.delegate.awaitingPlay),
		'ap=' + JSON.stringify(g.delegate && g.delegate.awaitingPlay))
	// 重复接手同一张不应重复授予（防刷新/重复点击）
	rules.action(g, 'Allies', 'resolve_us_lend_lease_play', { card: '15328#1', nation: '英国' })
	const tok1 = g.lend_lease_armed && g.lend_lease_armed.token
	rules.action(g, 'Allies', 'resolve_us_lend_lease_play', { card: '15328#1', nation: '英国' })
	ok('[N4] 重复接手不换 token（不重复授予）',
		(g.lend_lease_armed && g.lend_lease_armed.token) === tok1,
		'tok=' + tok1 + ' -> ' + (g.lend_lease_armed && g.lend_lease_armed.token))
}

console.log('\n=== 状态卡也走真实重打（非响应牌不回归）===')
{
	const g = baseGame()
	g.current_nation = '美国'
	g.turn_phase = 'play'
	g.hands['美国'] = ['17535#1']
	g.hands['英国'] = ['15338#1'] // 反法西斯抵抗运动 STATUS
	rules.action(g, '美国', 'play_card', { card: '17535#1' })
	rules.action(g, 'Allies', 'resolve_us_lend_lease_select', { nation: '英国' })
	rules.action(g, 'Allies', 'resolve_us_lend_lease_play', { card: '15338#1', nation: '英国' })
	ok('[S1] STATUS 接手授予免费打出', !!(g.extra_play && g.extra_play.source === 'lend_lease'))
	// 真实出牌：STATUS 走 play_status_card_impl 置桌
	const tblBefore = ((g.table_status && g.table_status['英国']) || []).length
	rules.action(g, 'Allies', 'play_card', { card: '15338#1' })
	ok('[S2] STATUS 真实打出后离手', (g.hands['英国'] || []).indexOf('15338#1') < 0)
	ok('[S3] awaitingPlay.played=true', !!(g.delegate && g.delegate.awaitingPlay && g.delegate.awaitingPlay.played))
}

console.log('\n=== 防重复接手 / 防二次授权（B 续）===')
{
	const g = baseGame()
	g.current_nation = '美国'
	g.turn_phase = 'play'
	g.hands['美国'] = ['17535#1']
	g.hands['英国'] = ['15328#1', '15333#1'] // 响应牌 + 另一张可误选的响应牌
	rules.action(g, '美国', 'play_card', { card: '17535#1' })
	rules.action(g, 'Allies', 'resolve_us_lend_lease_select', { nation: '英国' })
	rules.action(g, 'Allies', 'resolve_us_lend_lease_play', { card: '15328#1', nation: '英国' })
	const tok = g.lend_lease_armed && g.lend_lease_armed.token
	const vArmed = rules.view(g, 'Allies')
	ok('[D1] 接手态不再下发 resolve_us_lend_lease_play', vArmed.actions.resolve_us_lend_lease_play !== 1,
		vArmed.actions)
	ok('[D2] 接手态仍放行 play_card', vArmed.actions.play_card === 1, vArmed.actions)
	rules.action(g, 'Allies', 'resolve_us_lend_lease_play', { card: '15333#1', nation: '英国' })
	ok('[D3] 接手态重复选牌不换 token', (g.lend_lease_armed && g.lend_lease_armed.token) === tok)
	ok('[D4] 接手态重复选牌不换目标牌', g.delegate.awaitingPlay.card === '15328#1',
		JSON.stringify(g.delegate.awaitingPlay))
	ok('[D5] 另一张牌仍在手牌', (g.hands['英国'] || []).indexOf('15333#1') >= 0)
	rules.action(g, 'Allies', 'play_card', { card: '15328#1' })
	ok('[D6] 真实打出后 extra_play / 接手信号均清空', !g.extra_play && !g.lend_lease_armed)
	const vDone = rules.view(g, 'Allies')
	ok('[D7] 已结算态不再下发 resolve_us_lend_lease_play', vDone.actions.resolve_us_lend_lease_play !== 1,
		vDone.actions)
	ok('[D8] 已结算态下发 finish_lend_lease', vDone.actions.finish_lend_lease === 1, vDone.actions)
	rules.action(g, 'Allies', 'resolve_us_lend_lease_play', { card: '15333#1', nation: '英国' })
	ok('[D9] 已结算后重复选牌不产生第二次额外打出', !g.extra_play && !g.lend_lease_armed)
	ok('[D10] 已结算后目标牌仍未动', g.delegate.awaitingPlay.card === '15328#1' &&
		(g.hands['英国'] || []).indexOf('15333#1') >= 0)
	const n0 = (g.hands['英国'] || []).length
	rules.action(g, 'Allies', 'finish_lend_lease', {})
	ok('[D11] 仍能正常结束委托归还美国', g.current_nation === '美国' && !g.delegate)
	ok('[D12] 归还时被委托国摸 1 张', (g.hands['英国'] || []).length === n0 + 1,
		'before=' + n0 + ' after=' + (g.hands['英国'] || []).length)
}

console.log('\n结果：' + (fail === 0 ? 'ALL PASS' : (fail + ' FAIL')))
process.exit(fail === 0 ? 0 : 1)
