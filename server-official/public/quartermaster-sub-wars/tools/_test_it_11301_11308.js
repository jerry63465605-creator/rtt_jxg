/*
 * IT-P2 意大利前奏 11301 入侵埃塞俄比亚 / 11308 罗马协定（单段征召）
 *   11301: [紧张度+1] 在<非洲东部>征召陆军。
 *   11308: [紧张度-1] 在<非洲北部>征召陆军。
 * 与 18309 波兰动员同构，仅换 tension delta 与征召地区。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const IT = '意大利'
const EAST_AFRICA = D.id_of('非洲东部')   /* 32 */
const NORTH_AFRICA = D.id_of('非洲北部')  /* 15 */

function fresh(hand, tension) {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = IT
	g.prelude.turn_phase = 'action'
	g.prelude.hands[IT] = hand || ['11301']
	if (tension != null) g.prelude.tension = tension
	g.current_nation = IT
	g.active = 'Axis'
	return g
}

function armiesIn(g, spaceId, nation) {
	return Object.keys(g.location || {}).filter(id =>
		g.location[id] === spaceId && g.piece_nation[id] === nation &&
		g.piece_type[id] === 'army').length
}

ln('=== 0) EFFECTS 结构与进前奏牌堆 ===')
{
	const g = fresh()
	const itAll = (g.prelude.decks[IT] || []).concat(g.prelude.hands[IT] || []).map(String)
	for (const id of ['11301', '11308']) {
		ok(!!EFFECTS[id], id + ' 有 DSL 条目')
		ok(EFFECTS[id].seg1 && !EFFECTS[id].seg2, id + ' 单段（无 seg2）')
		ok(itAll.indexOf(id) >= 0, id + ' 自动进意大利前奏牌堆')
	}
	ok(EFFECTS['11301'].seg1.cost[0].delta === 1 && EFFECTS['11301'].seg1.effect[0].space === '非洲东部',
		'11301 = tension+1 + 非洲东部征召')
	ok(EFFECTS['11308'].seg1.cost[0].delta === -1 && EFFECTS['11308'].seg1.effect[0].space === '非洲北部',
		'11308 = tension-1 + 非洲北部征召')
}

function checkCard(id, space, spaceName, delta) {
	ln('')
	ln('=== ' + id + ' 完整结算（tension ' + delta + ' / ' + spaceName + ' 征召）===')
	let g = fresh([id], 3)
	const t0 = g.prelude.tension
	const a0 = armiesIn(g, space, IT)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: id })
	ok(g.prelude.tension === t0 + delta, '紧张度 ' + (delta > 0 ? '+' : '') + delta)
	ok(armiesIn(g, space, IT) === a0 + 1, spaceName + ' 新增 1 支意大利陆军')
	/* 单段无 seg2：打出即直接 settled，不弹第二段选项 */
	ok(!g.prelude.pending, '无 seg2 询问')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'settled', '单段直接停在 settled')
}

checkCard('11301', EAST_AFRICA, '非洲东部', 1)
checkCard('11308', NORTH_AFRICA, '非洲北部', -1)

ln('')
ln('=== 11308 紧张度=0 时负 delta 钳位不阻断征召 ===')
{
	let g = fresh(['11308'], 0)
	const a0 = armiesIn(g, NORTH_AFRICA, IT)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11308' })
	ok(g.prelude.tension === 0, 'tension 钳到 0（不为负）')
	ok(armiesIn(g, NORTH_AFRICA, IT) === a0 + 1, '仍照常征召 1 支意大利陆军')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
