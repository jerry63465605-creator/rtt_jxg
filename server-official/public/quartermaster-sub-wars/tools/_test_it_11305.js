/*
 * IT-P7 意大利前奏 11305 罗马梦
 *   <地中海>或相邻地区每有1支意大利部队，获得1分。[紧张度+1] 获得3分。
 * 相邻 = 阵营相邻：score_per_unit side:true -> count_pieces -> region_spaces opt.side -> get_connections。
 * 关键用例：强制海峡 15（地中海46<->北海17）为 axis 控制后，axis 视角地中海邻居多出北海(17)，
 * 而地理静态邻接不含 17 —— 在北海放意大利部队，得分应 +1，证明走 get_connections 而非地理相邻。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const IT = '意大利'
const MED = D.id_of('地中海')   /* 46 */
const NORTH_SEA = D.id_of('北海') /* 17 */

function fresh() {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = IT
	g.prelude.turn_phase = 'action'
	g.prelude.hands[IT] = ['11305']
	g.current_nation = IT
	g.active = 'Axis'
	return g
}
/* 清空指定格全部部队，再放 count 支 nation 的 army */
function setUnits(g, space, nation, count) {
	for (const p of Object.keys(g.location || {})) {
		if (Number(g.location[p]) === Number(space)) delete g.location[p]
	}
	for (let i = 0; i < count; i++) {
		const id = 'it_test_' + space + '_' + nation + '_' + i + '_' + Math.random().toString(36).slice(2)
		g.location[id] = Number(space)
		g.piece_nation[id] = nation
		g.piece_type[id] = 'army'
	}
}
function clearArea(g, spaces) {
	for (const sp of spaces) setUnits(g, sp, '__none__', 0)
}
function ax(g) { return g.score.axis || 0 }
/* 地中海 + axis 视角阵营相邻（从 get_connections 取，与引擎同源） */
function axisArea(g) {
	return [MED].concat(I.get_connections(g, MED, 'axis').map(Number))
}

ln('=== 0) 结构与进牌堆 ===')
{
	const g = fresh()
	const itAll = (g.prelude.decks[IT] || []).concat(g.prelude.hands[IT] || []).map(String)
	ok(!!EFFECTS['11305'], '11305 有 DSL 条目')
	ok(itAll.indexOf('11305') >= 0, '11305 自动进意大利前奏牌堆')
	const def = EFFECTS['11305']
	ok(def.seg1.effect[0].op === 'score_per_unit' && def.seg1.effect[0].side === true &&
		def.seg1.effect[0].space === '地中海' && def.seg1.effect[0].nation === IT &&
		def.seg1.effect[0].n === 1, 'seg1 = 地中海阵营相邻每支意大利部队得1分')
	ok(def.seg2.cost[0].op === 'tension' && def.seg2.cost[0].delta === 1 &&
		def.seg2.effect[0].op === 'score' && def.seg2.effect[0].n === 3, 'seg2 = 紧张度+1 得3分')
}

ln('')
ln('=== 1) seg1 按地中海 + 阵营相邻格内意大利部队数计分 ===')
{
	let g = fresh()
	clearArea(g, axisArea(g))
	/* 地中海放 2 支、意大利(13)放 1 支、巴尔干(12)放 1 支 = 4 支（均在阵营相邻范围内） */
	setUnits(g, MED, IT, 2)
	setUnits(g, D.id_of('意大利'), IT, 1)
	setUnits(g, D.id_of('巴尔干'), IT, 1)
	I.refresh(g)
	const a0 = ax(g)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11305' })
	ok(ax(g) === a0 + 4, 'seg1 得 4 分（地中海2 + 意大利1 + 巴尔干1）')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'seg1_done', '停在 seg1_done')
	const logs = g.log.filter(x => String(x).indexOf('【前奏】') === 0)
	ok(logs.some(x => x.indexOf('有 4 支意大利部队') >= 0), '日志记录 4 支意大利部队')
}

ln('')
ln('=== 2) 他国部队 / 范围外部队不计 ===')
{
	let g = fresh()
	clearArea(g, axisArea(g))
	setUnits(g, MED, IT, 1)
	setUnits(g, D.id_of('意大利'), '德国', 2)   /* 阵营相邻但非意大利部队 */
	setUnits(g, D.id_of('北欧'), IT, 3)         /* 范围外 */
	I.refresh(g)
	const a0 = ax(g)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11305' })
	ok(ax(g) === a0 + 1, '只数地中海 1 支意大利部队，他国/范围外不计')
}

ln('')
ln('=== 3) 【核心】阵营相邻：强制海峡15为axis -> 北海(17)进入axis相邻 -> 北海意大利部队计入 ===')
{
	let g = fresh()
	g.status_aura = g.status_aura || {}
	g.status_aura.strait_force_axis = { 15: '15254' }
	I.refresh(g)
	const area = axisArea(g)
	clearArea(g, area)
	ok(area.indexOf(NORTH_SEA) >= 0, 'axis 视角地中海邻居含北海(17)')
	ok(D.spaces[MED].connections.indexOf(NORTH_SEA) < 0, '地理静态邻接不含北海(17)')
	setUnits(g, NORTH_SEA, IT, 2)   /* 仅在北海放 2 支意大利部队 */
	I.refresh(g)
	const a0 = ax(g)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11305' })
	ok(ax(g) === a0 + 2, '【核心】北海 2 支计入（走 get_connections 阵营相邻，非地理相邻）')
	const logs = g.log.filter(x => String(x).indexOf('【前奏】') === 0)
	ok(logs.some(x => x.indexOf('及阵营相邻') >= 0), '日志标明阵营相邻')
}

ln('')
ln('=== 4) seg2 紧张度+1 得3分 / 跳过对照 ===')
{
	let g = fresh()
	clearArea(g, axisArea(g))
	I.refresh(g)
	const t0 = g.prelude.tension, a0 = ax(g)
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11305' })
	ok(ax(g) === a0, 'seg1 无敌军 -> 0 分')
	g = rules.action(g, 'Axis', 'prelude_end_seg1', {})
	ok(g.prelude.pending && g.prelude.pending.kind === 'choice', '弹执行/跳过')
	g = rules.action(g, 'Axis', 'prelude_choose_option', { key: 'yes' })
	ok(g.prelude.tension === t0 + 1, 'seg2 紧张度 +1')
	ok(ax(g) === a0 + 3, 'seg2 得 3 分')

	let g2 = fresh()
	clearArea(g2, axisArea(g2))
	I.refresh(g2)
	const t2 = g2.prelude.tension, a2 = ax(g2)
	g2 = rules.action(g2, 'Axis', 'prelude_play_hand', { card: '11305' })
	g2 = rules.action(g2, 'Axis', 'prelude_end_seg1', {})
	g2 = rules.action(g2, 'Axis', 'prelude_choose_option', { key: 'no' })
	ok(g2.prelude.tension === t2 && ax(g2) === a2, '跳过 seg2 时不加紧张度、不得 3 分')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
