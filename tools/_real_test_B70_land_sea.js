/*
 * B72 真实测试（B70 续查）：15346《自由法国》对【英/美发起的陆战 vs 海战】是否都能触发并反击成功，
 * 以及触发窗口的【实际清空】。
 * ------------------------------------------------------------------
 * 修复前（探针定性）：陆战→反击成功；海战→view ready=true 但反击按默认 land 打海域被拒，
 *   且窗口残留（activate_status 失败不清）。
 * 修复（B72）：arm_status_instant 记录触发战斗 kind；run_status_effect 战斗分支按
 *   ef.battle || entry.battleKind || 'land' 取 kind；发起单位校验仍走 battle_initiators
 *   （陆/海军均可、相邻、补给，不按 kind 分兵种）。
 * 全程真实引擎 I.do_battle → 自然武装 → R.view → R.action('activate_status')，
 * 不手写 status_instant。摆盘仅放棋子 + 桌面卡。
 * 用法：node tools/_real_test_B70_land_sea.js
 */
const path = require('path')
const R = require(path.join(__dirname, '..', 'server-official', 'public', 'quartermaster-sub-wars', 'rules.js'))
const I = R._internal
const d = I.data
const J = x => JSON.stringify(x)

const WEU = d.id_of('西欧')        // 6  陆地（陆战目标）
const NA = d.id_of('北大西洋')     // 53 海域（海战目标）
const ICEL = d.id_of('冰岛')       // 1  海域，邻北大西洋
const NSEA = d.id_of('北海')       // 17 海域，邻北大西洋
const AZOR = d.id_of('亚速尔')     // 3  陆地，邻北大西洋（法国陆军发起海战用）

let pass = 0, fail = 0
const ok = (m, c, e) => { if (c) { pass++; console.log('  ✓ ' + m) } else { fail++; console.log('  ✗ ' + m + (e !== undefined ? '  | ' + e : '')) } }
const armed = (g) => (g.status_instant || []).find(e => String(e.card_id).split('#')[0] === '15346' && e.window === 'after_ally_battle') || null
const frView = (g) => (R.view(g, 'Allies').table_status || []).find(t => String(t.card).split('#')[0] === '15346') || null
const logTail = (g, before, n) => J((g.log || []).slice(before).slice(-(n || 6)))

/* 陆战局面：目标西欧(6) 两支德军；发起国陆军(44) + 法国陆军(13) 相邻补给 */
function seedLand(attacker) {
	const g = R.setup(20261214)
	g.table['法国'] = ['15346#1']
	g.active = 'Allies'; g.current_nation = attacker; g.turn_phase = 'play'; g.turn = 1
	for (const n of ['英国', '美国', '法国']) { try { I.end_neutral(g, n, 'probe') } catch (e) {} }
	g.location = {}; g.piece_nation = {}; g.piece_type = {}
	g.location.deT = WEU; g.piece_nation.deT = '德国'; g.piece_type.deT = 'army'
	g.location.deT2 = WEU; g.piece_nation.deT2 = '德国'; g.piece_type.deT2 = 'army'
	g.location.frInit = 13; g.piece_nation.frInit = '法国'; g.piece_type.frInit = 'army'
	g.location.atkInit = 44; g.piece_nation.atkInit = attacker; g.piece_type.atkInit = 'army'
	for (const id of ['deT', 'deT2', 'frInit', 'atkInit']) I.grant_supply(g, id, g.turn)
	I.compute_supply(g); R.view(g, 'Allies')
	return g
}

/* 海战局面：目标北大西洋(53) 两支德国海军；发起国海军(1) + 法国海军(17) + 法国陆军(4) 相邻补给 */
function seedSea(attacker) {
	const g = R.setup(20261214)
	g.table['法国'] = ['15346#1']
	g.active = 'Allies'; g.current_nation = attacker; g.turn_phase = 'play'; g.turn = 1
	for (const n of ['英国', '美国', '法国']) { try { I.end_neutral(g, n, 'probe') } catch (e) {} }
	g.location = {}; g.piece_nation = {}; g.piece_type = {}
	g.location.deN = NA; g.piece_nation.deN = '德国'; g.piece_type.deN = 'navy'
	g.location.deN2 = NA; g.piece_nation.deN2 = '德国'; g.piece_type.deN2 = 'navy'
	g.location.atkN = ICEL; g.piece_nation.atkN = attacker; g.piece_type.atkN = 'navy'
	g.location.frN = NSEA; g.piece_nation.frN = '法国'; g.piece_type.frN = 'navy'
	g.location.frArmy = AZOR; g.piece_nation.frArmy = '法国'; g.piece_type.frArmy = 'army'
	for (const id of ['deN', 'deN2', 'atkN', 'frN', 'frArmy']) I.grant_supply(g, id, g.turn)
	I.compute_supply(g); R.view(g, 'Allies')
	return g
}

/* 一组完整断言：英/美 × 陆/海 都须 真武装 → view ready → 真打中 → 窗口清空
 * firstVictim=首战打掉的那支；victim=留给 15346 反击打的第二支 */
function caseIt(label, attacker, kind, seedFn, target, firstVictim, victim, frFrom) {
	console.log('\n===== ' + label + '（' + attacker + ' 发起' + (kind === 'sea' ? '海战' : '陆战') + '） =====')
	const g = seedFn(attacker)
	const r = I.do_battle(g, attacker, target, firstVictim, kind, {})
	console.log('  do_battle=' + J(r && { ok: r.ok, removed: r.removed, space: r.space, reason: r.reason }))
	ok(label + ' · 战斗真实成功', !!(r && r.ok))
	const a = armed(g)
	console.log('  15346 entry=' + J(a && { by: a.by, space: a.space, battleKind: a.battleKind }))
	ok(label + ' · 15346 被武装', !!a)
	ok(label + ' · entry.battleKind=' + kind, !!a && a.battleKind === kind,
		a && ('实际=' + a.battleKind))
	const v = frView(g)
	console.log('  view 15346=' + J(v && { ready: v.ready, reason: v.ready_reason, space: v.ready_space }))
	ok(label + ' · view ready=true', !!v && v.ready === true, v && v.ready_reason)
	const before = g.log.length
	R.action(g, 'Allies', 'activate_status', { card: '15346#1', space: target, from: frFrom, victim: victim })
	console.log('  activate 新日志=' + logTail(g, before))
	ok(label + ' · 真发动反击（victim 被移除）', !g.location[victim])
	ok(label + ' · 发动后窗口已清空', !armed(g), J(armed(g)))
}

console.log('B72 验收 —— 15346 陆/海战都触发 + 反击成功 + 窗口清空（只读探针改断言）')

/* 4 组：英/美 × 陆/海（首战各打掉第一支，15346 反击打第二支） */
caseIt('S1 英·陆', '英国', 'land', seedLand, WEU, 'deT', 'deT2', 'frInit')
caseIt('S2 美·陆', '美国', 'land', seedLand, WEU, 'deT', 'deT2', 'frInit')
caseIt('S3 英·海', '英国', 'sea', seedSea, NA, 'deN', 'deN2', 'frN')
caseIt('S4 美·海', '美国', 'sea', seedSea, NA, 'deN', 'deN2', 'frN')

/* 5. 法国【陆军】发起海战——验证发起单位不按 kind 分兵种 */
caseIt('S5 英·海→法国陆军反击', '英国', 'sea', seedSea, NA, 'deN', 'deN2', 'frArmy')

console.log('\n' + (fail === 0 ? 'ALL ASSERT PASS (' + pass + ')' : fail + ' FAIL / ' + pass + ' PASS'))
console.log('探针结束（只读，未改任何产品代码）')
process.exitCode = fail ? 1 : 0
