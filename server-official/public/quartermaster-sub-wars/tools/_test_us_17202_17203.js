/*
 * US-P2 美国前奏 17202 两洋海军法案 / 17203 美国中立法案（单段简单档）
 *   17202: [紧张度+1] 建设1支海军。（同 14904 撕毁海军协定）
 *   17203: [紧张度-1] 获得3分。（同 18304 一代人的和平）
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const US = '美国'

function fresh(hand, tension) {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = US
	g.prelude.turn_phase = 'action'
	g.prelude.hands[US] = hand || ['17202']
	if (tension != null) g.prelude.tension = tension
	g.current_nation = US
	g.active = 'Allies'
	return g
}
function naviesIn(g, sp, nat) {
	return Object.keys(g.location || {}).filter(id =>
		Number(g.location[id]) === Number(sp) && g.piece_nation[id] === nat &&
		g.piece_type[id] === 'navy').length
}
function allies(g) { return g.score.allies || 0 }

ln('=== 0) 结构与进牌堆 ===')
{
	const g = fresh()
	/* 牌堆/手牌合起来判"进牌堆"：fresh() 会覆写 prelude.hands[US]，故以初始 setup 为准
	 * （新增 ARMAMENT 会改变前奏牌堆洗牌结果，原断言只看 fresh() 之后的牌堆+手牌会误报） */
	const g0 = rules.setup(20261127, 'Episode 2', {})
	const usAll = (g0.prelude.decks[US] || []).concat(g0.prelude.hands[US] || [],
		g.prelude.decks[US] || [], g.prelude.hands[US] || []).map(String)
	for (const id of ['17202', '17203']) {
		ok(!!EFFECTS[id], id + ' 有 DSL 条目')
		ok(EFFECTS[id].seg1 && !EFFECTS[id].seg2, id + ' 单段（无 seg2）')
		ok(usAll.indexOf(id) >= 0, id + ' 自动进美国前奏牌堆')
	}
	ok(EFFECTS['17202'].seg1.cost[0].delta === 1 &&
		EFFECTS['17202'].seg1.effect[0].op === 'build' &&
		EFFECTS['17202'].seg1.effect[0].type === 'navy', '17202 = tension+1 + 建海军')
	ok(EFFECTS['17203'].seg1.cost[0].delta === -1 &&
		EFFECTS['17203'].seg1.effect[0].op === 'score' &&
		EFFECTS['17203'].seg1.effect[0].n === 3, '17203 = tension-1 + 得3分')
}

ln('')
ln('=== 1) 17202 两洋海军法案：tension+1 挂起选海域，建成 1 支美国海军 ===')
{
	let g = fresh(['17202'])
	const t0 = g.prelude.tension
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17202' })
	ok(g.prelude.tension === t0 + 1, '紧张度 +1')
	const pd = g.prelude.pending
	ok(pd && pd.kind === 'pick_space' && pd.spaces.length > 0 &&
		pd.spaces.every(sp => D.spaces[sp].terrain === 'sea'), '挂起选海域（候选均为海格）')
	const sp = pd.spaces[0]
	g = rules.action(g, 'Allies', 'prelude_pick_space', { space: sp })
	ok(naviesIn(g, sp, US) === 1, '在<' + D.name_of(sp) + '>建成 1 支美国海军')
	ok(!g.prelude.pending && g.prelude.resolving.stage === 'settled', '单段直接 settled')
}

ln('')
ln('=== 2) 17203 美国中立法案：tension-1 得 3 分 ===')
{
	let g = fresh(['17203'], 3)
	const t0 = g.prelude.tension, a0 = allies(g)
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17203' })
	ok(g.prelude.tension === t0 - 1, '紧张度 -1（3->2）')
	ok(allies(g) === a0 + 3, '获得 3 分')
	ok(!g.prelude.pending && g.prelude.resolving.stage === 'settled', '单段直接 settled')
}

ln('')
ln('=== 3) 17203 tension=0 时钳位不影响得分 ===')
{
	let g = fresh(['17203'], 0)
	const a0 = allies(g)
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '17203' })
	ok(g.prelude.tension === 0, 'tension 钳到 0（不为负）')
	ok(allies(g) === a0 + 3, '仍照常得 3 分')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
