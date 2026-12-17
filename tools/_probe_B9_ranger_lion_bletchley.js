"use strict"
/*
 * B9 只读探针（2026-12-17）
 * 玩家口径：美国回合，游骑兵17511 触发 -> 意大利16700一日之狮拦 -> 英国15352布莱切利反拦；
 *           英国打出布莱切利应弃 1 张【英国】手牌作代价，实际弃了 1 张【美国】手牌，导致卡死。
 * 本探针全程 R.action 驱动，debug_* 仅摆初始局面，不手写挂起状态。
 */
const path = require('path')
const MOD = path.join(__dirname, '..', 'server-official', 'public', 'quartermaster-sub-wars')
const R = require(path.join(MOD, 'rules.js'))
const I = R._internal
const d = I.data

const NM = id => {
	if (id == null) return '?'
	const m = String(id).match(/^(\d+)/)
	return m ? (d.name_of(Number(m[1])) || m[1]) : String(id)
}
const H = (g, n) => (g.hands[n] || []).map(NM)
const D = (g, n) => (g.discard[n] || []).map(NM)
function snap(g, label, roles) {
	console.log('\n=== ' + label + ' ===')
	console.log('  cur=' + g.current_nation + ' active=' + g.active + ' phase=' + g.turn_phase)
	console.log('  armed=' + JSON.stringify((g.armed_offers || []).map(w => ({
		when: w.when, nation: w.nation, via: w.via,
		cards: (w.cards || []).map(c => NM(c.card_id)),
		pending: w.pending && w.pending.need,
	}))))
	const pu = g.pending_armed_use
	console.log('  pending=' + JSON.stringify(pu && {
		card: NM(pu.card), owner: pu.owner, via: pu.via,
		outer: pu.outer && NM(pu.outer.card),
		orig: pu.orig && NM(pu.orig.card),
	}))
	console.log('  depth=' + g.__echo_chain_depth + ' skipEcho=' + !!g.__skip_echo_intercept +
		' echoQ=' + JSON.stringify((g.echo_intercept_queue || []).map(e => NM(e.card) + '@' + e.nation)))
	for (const n of ['美国', '意大利', '英国'])
		console.log('  ' + n + ': hand=' + JSON.stringify(H(g, n)) + ' disc=' + JSON.stringify(D(g, n)))
	for (const role of roles) {
		const v = R.view(g, role)
		console.log('  view(' + role + ') my_nation=' + v.my_nation +
			' visibleHand=' + JSON.stringify((v.hands[v.my_nation] || {}).cards
				? (v.hands[v.my_nation].cards.map(c => NM(c.id))) : '(count only)'))
		console.log('  view(' + role + ') armed=' + JSON.stringify(v.armed_offer && {
			when: v.armed_offer.when, via: v.armed_offer.via, nation: v.armed_offer.nation,
			cards: (v.armed_offer.cards || []).map(c => NM(c.card)),
		}))
		const acts = v.actions || {}
		console.log('  view(' + role + ') trueActions=' + JSON.stringify(Object.keys(acts).filter(k => acts[k])))
	}
}
function mk() {
	const g = R.setup(9)
	g.opening = null
	I.refresh(g)
	R.action(g, 'Allies', 'debug_set_phase', { nation: '美国', phase: 'play' })
	R.action(g, 'Allies', 'debug_add_card', { face: '17511', nation: '美国', dest: 'hand' })
	R.action(g, 'Allies', 'debug_add_card', { face: '15341', nation: '美国', dest: 'hand' })
	R.action(g, 'Axis', 'debug_add_card', { face: '16700', nation: '意大利', dest: 'hand' })
	R.action(g, 'Axis', 'debug_add_card', { face: '15341', nation: '意大利', dest: 'hand' })
	R.action(g, 'Allies', 'debug_add_card', { face: '15352', nation: '英国', dest: 'hand' })
	R.action(g, 'Allies', 'debug_add_card', { face: '15341', nation: '英国', dest: 'hand' })
	/* 美国相邻(加拿大)放敌方陆军，使游骑兵 ready=true */
	R.action(g, 'Axis', 'debug_place', { piece: 'de_b9', nation: '德国', type: 'army', space: d.id_of('加拿大') })
	I.refresh(g)
	return g
}
const face = (g, n, id) => (g.hands[n] || []).find(c => String(c).indexOf(String(id) + '#') === 0)

const g = mk()
snap(g, 'S0 初始', ['Allies'])
const rdy = (function () {
	try { return I.ECHO_EFFECTS['17511'].armed.ready(g, { nation: '美国', space: d.id_of('美国') }) }
	catch (e) { return 'err:' + e.message }
})()
console.log('\n17511.ready(美国本土) = ' + rdy)

I.offer_armed_effects(g, 'after_deploy_air', { nation: '美国', space: d.id_of('美国') })
snap(g, 'S1 开窗 after_deploy_air', ['Allies'])
const ranger = face(g, '美国', 17511)
if (!ranger) { console.log('\n!! 游骑兵未进候选，链无法启动'); process.exit(2) }

let n0 = g.log.length
R.action(g, 'Allies', 'use_armed_offer', { card: ranger })
console.log('\nlog(触发游骑兵): ' + (g.log || []).slice(n0).join(' | '))
snap(g, 'S2 美国触发游骑兵', ['Axis', 'Allies'])

const lion = face(g, '意大利', 16700)
if (!lion) { console.log('\n!! 意大利窗口无 16700'); process.exit(3) }
n0 = g.log.length
R.action(g, 'Axis', 'use_armed_offer', { card: lion })
console.log('\nlog(意大利一日之狮拦): ' + (g.log || []).slice(n0).join(' | '))
snap(g, 'S3 意大利一日之狮拦', ['Allies', 'Axis'])

const bl = face(g, '英国', 15352)
const pay = (g.hands['英国'] || []).find(c => c !== bl)
if (!bl) { console.log('\n!! 英国窗口无 15352'); process.exit(4) }
console.log('\n[S3-raw] armed_offers=' + JSON.stringify((g.armed_offers || []).map(w => ({
	when: w.when, nation: w.nation, kind: w.kind,
	cards: (w.cards || []).map(c => ({ card_id: c.card_id, nation: c.nation })),
}))))
console.log('[S3-raw] view(Allies).my_nation=' + R.view(g, 'Allies').my_nation)
n0 = g.log.length
R.action(g, 'Allies', 'use_armed_offer', { card: bl, drop: pay ? [pay] : [] })
console.log('\nlog(英国布莱切利反拦): ' + (g.log || []).slice(n0).join(' | '))
snap(g, 'S4 英国布莱切利反拦后', ['Allies', 'Axis'])

n0 = g.log.length
R.action(g, 'Allies', 'next_nation', {})
console.log('\nlog(尝试 next_nation 收尾): ' + (g.log || []).slice(n0).join(' | '))
snap(g, 'S5 尝试换国后', ['Allies', 'Axis'])
