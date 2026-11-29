/*
 * 回归测试：6601《大德意志帝国》
 *
 * 玩家口径（2026-11-29）：
 *   ① 卡面「<西欧><德国><东欧>被【友方】控制时可打出」——
 *      判定按【阵营】，意大利部队占着也算（旧实现只认德军）。
 *   ② 前置不满足 → 【禁止打出】（牌留在手里、不占出牌名额），
 *      不是打出去占名额后才发现标记没加。
 *
 * 覆盖：
 *   A 西欧美军 → can_play 拒绝（敌方不算友军）
 *   B 西欧【意大利】陆军 → can_play 通过（阵营口径，旧实现会拒）
 *   C 条件不满足时 play_card：牌仍在手牌、德国没加标记
 *   D 条件满足时 play_card：牌进桌面、德国 +1 计分标记
 *
 * 用法：node tools/_smoke_6601.js
 */
const path = require('path')
const R = require(path.join(__dirname, '..', 'rules.js'))
const I = R._internal

let fail = 0
function ok(label, cond, extra) {
	console.log((cond ? '  PASS  ' : '  FAIL  ') + label + (extra ? '  | ' + extra : ''))
	if (!cond) fail++
}

const WEST = I.data.id_of('西欧')
const GER = I.data.id_of('德国')
const EAST = I.data.id_of('东欧')

function base() {
	const g = R.setup(1)
	delete g.opening
	g.current_nation = '德国'
	g.active = 'Axis'
	g.turn_phase = 'play'
	g.turn = 1
	g.play_done = {}
	g.hands = g.hands || {}
	g.hands['德国'] = ['6601#1']
	g.table = g.table || {}
	/* 清掉三地的既有棋子，避免开局布置干扰 */
	for (const p in g.location)
		if ([WEST, GER, EAST].indexOf(g.location[p]) >= 0 && g.piece_type[p] !== 'air')
			delete g.location[p]
	g.limited_connections = I.compute_connections(g)
	return g
}
function put(g, pid, nation, type, space) {
	g.location[pid] = space
	g.piece_nation[pid] = nation
	g.piece_type[pid] = type
}
function markersAt(g, sp) {
	return ((g.markers || {})[sp] || []).length
}
const cfg = I.STATUS_EFFECTS['6601']

console.log('=== A. 西欧美军 → 拒绝（敌方不算友军）===')
{
	const g = base()
	put(g, 'us1', '美国', 'army', WEST)
	put(g, 'de1', '德国', 'army', GER)
	put(g, 'de2', '德国', 'army', EAST)
	const r = cfg.can_play(g, '德国')
	ok('can_play 拒绝', r.ok === false, JSON.stringify(r))
	ok('原因里点名<西欧>', /西欧/.test(r.reason || ''), r.reason)
}

console.log('\n=== B. 西欧【意大利】陆军 → 通过（阵营口径）===')
{
	const g = base()
	put(g, 'it1', '意大利', 'army', WEST)
	put(g, 'de1', '德国', 'army', GER)
	put(g, 'de2', '德国', 'army', EAST)
	const r = cfg.can_play(g, '德国')
	ok('can_play 通过（旧实现只认德军 -> 会拒）', r.ok === true, JSON.stringify(r))
}

console.log('\n=== C. 条件不满足时 play_card：牌留手、不加标记 ===')
{
	const g = base()
	put(g, 'de1', '德国', 'army', GER)      /* 只控制德国本土，西欧/东欧空 */
	const m0 = markersAt(g, GER)
	const r = R.action(g, 'Axis', 'play_card', { card: '6601#1' })
	ok('手牌仍在（没被吞）', (r.hands['德国'] || []).indexOf('6601#1') >= 0,
		JSON.stringify(r.hands['德国']))
	ok('未进桌面', (r.table['德国'] || []).indexOf('6601#1') < 0)
	ok('未加计分标记', markersAt(r, GER) === m0, m0 + ' -> ' + markersAt(r, GER))
	ok('日志说明不能打出', r.log.some(l => /不能打出|未被友方控制/.test(l)),
		JSON.stringify(r.log.slice(-2)))
	ok('未占出牌名额', !(r.play_done || {})['德国'])
}

console.log('\n=== D. 三地都有友军 → 正常打出并 +1 标记 ===')
{
	const g = base()
	put(g, 'it1', '意大利', 'army', WEST)   /* 友军（非德军）也算 */
	put(g, 'de1', '德国', 'army', GER)
	put(g, 'de2', '德国', 'army', EAST)
	const m0 = markersAt(g, GER)
	const r = R.action(g, 'Axis', 'play_card', { card: '6601#1' })
	ok('已进桌面', (r.table['德国'] || []).indexOf('6601#1') >= 0,
		JSON.stringify(r.table['德国']))
	ok('德国 +1 计分标记', markersAt(r, GER) === m0 + 1, m0 + ' -> ' + markersAt(r, GER))
}

console.log('\n' + (fail === 0 ? 'ALL PASS' : fail + ' FAIL'))
process.exitCode = fail ? 1 : 0
