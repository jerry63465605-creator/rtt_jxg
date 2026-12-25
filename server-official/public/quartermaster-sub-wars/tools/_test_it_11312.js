/*
 * IT-A2 意大利军备 11312 布雷舰
 *   敌方国家在<地中海>建设海军后：消灭该海军。
 * 照抄 18318 越南独立同盟会（build→消灭），on:'build' / navy / 地中海 / 意大利。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + _internal 原子 + RESPONSE_EFFECTS/IMPL。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const MED = D.id_of('地中海')

function fresh() {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	return g
}
function pieceExists(g, id) { return id != null && g.location[id] != null }
function naviesIn(g, sp, nat) {
	return Object.keys(g.location || {}).filter(id =>
		Number(g.location[id]) === Number(sp) && g.piece_nation[id] === nat &&
		g.piece_type[id] === 'navy').length
}

ln('=== 0) 注册双表齐备 + 自动进意大利前奏牌堆 ===')
{
	const g = fresh()
	const itAll = (g.prelude.decks['意大利'] || []).concat(g.prelude.hands['意大利'] || []).map(String)
	ok(!!I.RESPONSE_EFFECTS['11312'] && !!I.RESPONSE_EFFECT_IMPL['11312'], '11312 双表齐备')
	ok(I.RESPONSE_EFFECTS['11312'].trigger.on === 'build', '时点 = build')
	ok(itAll.indexOf('11312') >= 0, '11312 自动进意大利前奏牌堆')
}

ln('')
ln('=== 1) filter 门禁：敌方在<地中海>建海军 + axis ===')
{
	const g = fresh()
	const f = I.RESPONSE_EFFECTS['11312'].trigger.filter
	ok(f(g, { nation: '英国', space: MED, type: 'navy', piece_id: 'x' }, 'axis') === true,
		'敌方(英国)在地中海建海军 -> true')
	ok(f(g, { nation: '法国', space: MED, type: 'navy', piece_id: 'x' }, 'axis') === true,
		'敌方(法国)在地中海建海军 -> true')
	ok(f(g, { nation: '意大利', space: MED, type: 'navy', piece_id: 'x' }, 'axis') === false,
		'己方(意大利)建海军 -> false')
	ok(f(g, { nation: '德国', space: MED, type: 'navy', piece_id: 'x' }, 'axis') === false,
		'轴心盟国(德国)建海军 -> false')
	ok(f(g, { nation: '英国', space: MED, type: 'army', piece_id: 'x' }, 'axis') === false,
		'非海军(army) -> false')
	ok(f(g, { nation: '英国', space: D.id_of('北海'), type: 'navy', piece_id: 'x' }, 'axis') === false,
		'非地中海 -> false')
	ok(f(g, { nation: '英国', space: MED, type: 'navy', piece_id: 'x' }, 'allies') === false,
		'allies 视角 -> false')
	ok(f(g, null, 'axis') === false, '无 ctx -> false')
}

ln('')
ln('=== 2) impl 消灭敌方在<地中海>刚建的海军 ===')
{
	let g = fresh()
	/* 摆好英国在地中海建海军的补给环境，走真实 build_piece */
	const itSp = D.id_of('意大利')
	/* 先清掉地中海存量，并给英国建海军创造条件：相邻英国陆军 + 补给点 */
	for (const p of Object.keys(g.location || {})) {
		if (Number(g.location[p]) === Number(MED)) delete g.location[p]
	}
	const nb = D.id_of('非洲北部')
	const ukArmy = 'uk_probe_army'
	g.location[ukArmy] = nb; g.piece_nation[ukArmy] = '英国'; g.piece_type[ukArmy] = 'army'
	I.set_supply_point(g, nb, 'allies', true)
	I.compute_supply(g)
	const built = I.build_piece(g, '英国', 'navy', MED)
	ok(built && built.ok && built.id, '英国在地中海建成海军：' + (built && built.id))
	const pid = built.id
	const before = naviesIn(g, MED, '英国')
	const r = I.RESPONSE_EFFECT_IMPL['11312'](g, 'axis',
		{ nation: '英国', space: MED, type: 'navy', piece_id: pid })
	ok(r && r.ok === true, 'impl 成功：' + (r && r.desc))
	ok(!pieceExists(g, pid), '刚建的海军已不在场')
	ok(naviesIn(g, MED, '英国') === before - 1, '英国地中海海军 -1')
}

ln('')
ln('=== 3) 目标海军已不在场 -> 如实报原因不崩溃 ===')
{
	let g = fresh()
	const r = I.RESPONSE_EFFECT_IMPL['11312'](g, 'axis',
		{ nation: '英国', space: MED, type: 'navy', piece_id: 'ghost#999' })
	ok(r && r.ok === false && /已不在场/.test(String(r.desc)), '目标已不在场：' + (r && r.desc))
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
