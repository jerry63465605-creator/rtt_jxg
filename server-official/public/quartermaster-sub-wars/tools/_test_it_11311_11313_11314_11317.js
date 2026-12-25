/*
 * IT-A1 意大利军备 11311 维托里奥·维内托 / 11313 第四海岸 / 11314 黑衫军 / 11317 皇家殖民地部队
 * 计分阶段开始时：固定地区 build/recruit 1 支（无 choice）。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + _internal 原子 + RESPONSE_EFFECTS/IMPL。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const CARDS = {
	'11311': { name: '维托里奥·维内托', sp: '地中海', type: 'navy', op: 'build' },
	'11313': { name: '第四海岸', sp: '非洲北部', type: 'army', op: 'recruit' },
	'11314': { name: '黑衫军', sp: '意大利', type: 'army', op: 'build' },
	'11317': { name: '皇家殖民地部队', sp: '非洲东部', type: 'army', op: 'build' },
}

function fresh() {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	return g
}
function unitsIn(g, sp, nat, type) {
	return Object.keys(g.location || {}).filter(id =>
		Number(g.location[id]) === Number(sp) && g.piece_nation[id] === nat &&
		g.piece_type[id] === type).length
}
function put(g, sp, nat, type) {
	const id = 'it_a1_' + Math.random().toString(36).slice(2)
	g.location[id] = Number(sp); g.piece_nation[id] = nat; g.piece_type[id] = type
	return id
}
function clearSpace(g, sp) {
	for (const p of Object.keys(g.location || {})) {
		if (Number(g.location[p]) === Number(sp)) delete g.location[p]
	}
}

ln('=== 0) 注册双表齐备 + 自动进意大利前奏牌堆 ===')
{
	const g = fresh()
	const itAll = (g.prelude.decks['意大利'] || []).concat(g.prelude.hands['意大利'] || []).map(String)
	for (const [id, c] of Object.entries(CARDS)) {
		ok(!!I.RESPONSE_EFFECTS[id] && !!I.RESPONSE_EFFECT_IMPL[id], id + ' ' + c.name + ' 双表齐备')
		ok(I.RESPONSE_EFFECTS[id].trigger.on === 'scoring', id + ' 时点 = scoring')
		ok(itAll.indexOf(id) >= 0, id + ' 自动进意大利前奏牌堆')
	}
}

ln('')
ln('=== 1) filter 门禁：仅意大利自己的 scoring + axis ===')
{
	const g = fresh()
	for (const id of Object.keys(CARDS)) {
		const f = I.RESPONSE_EFFECTS[id].trigger.filter
		ok(typeof f === 'function', id + ' filter 存在')
		ok(f(g, { nation: '意大利' }, 'allies') === false, id + ' allies 视角 -> false')
		ok(f(g, { nation: '德国' }, 'axis') === false, id + ' 非意大利 -> false')
		ok(f(g, null, 'axis') === false, id + ' 无 ctx -> false')
	}
}

ln('')
ln('=== 2) 11311 维托里奥·维内托：<地中海>建设1支海军（开局可建）===')
{
	let g = fresh()
	const sp = D.id_of('地中海')
	const f = I.RESPONSE_EFFECTS['11311'].trigger.filter
	const before = unitsIn(g, sp, '意大利', 'navy')
	ok(f(g, { nation: '意大利' }, 'axis') === true, '开局 filter 通过')
	const r = I.RESPONSE_EFFECT_IMPL['11311'](g, 'axis', { nation: '意大利' })
	ok(r && r.ok === true, 'impl 成功：' + (r && r.desc))
	ok(unitsIn(g, sp, '意大利', 'navy') === before + 1, '地中海新增 1 支意大利海军')
	ok(!g._armamentBuilding, '_armamentBuilding 已复位')
	/* 再建一次应因槽位满预检不通过 */
	ok(f(g, { nation: '意大利' }, 'axis') === false, '已占槽位后 filter 不通过')
}

ln('')
ln('=== 3) 11313 第四海岸：<非洲北部>征召1支陆军（开局可征召）===')
{
	let g = fresh()
	const sp = D.id_of('非洲北部')
	const f = I.RESPONSE_EFFECTS['11313'].trigger.filter
	const before = unitsIn(g, sp, '意大利', 'army')
	ok(f(g, { nation: '意大利' }, 'axis') === true, '开局 filter 通过')
	const r = I.RESPONSE_EFFECT_IMPL['11313'](g, 'axis', { nation: '意大利' })
	ok(r && r.ok === true, 'impl 成功：' + (r && r.desc))
	ok(unitsIn(g, sp, '意大利', 'army') === before + 1, '非洲北部新增 1 支意大利陆军')
	ok(f(g, { nation: '意大利' }, 'axis') === false, '已占槽位后 filter 不通过')
}

ln('')
ln('=== 4) 11314 黑衫军：<意大利>建设1支陆军（需清空大本营存量）===')
{
	let g = fresh()
	const sp = D.id_of('意大利')
	const f = I.RESPONSE_EFFECTS['11314'].trigger.filter
	ok(f(g, { nation: '意大利' }, 'axis') === false, '开局大本营已有意大利陆军 -> filter 不通过')
	clearSpace(g, sp)
	I.refresh(g)
	ok(f(g, { nation: '意大利' }, 'axis') === true, '清空后大本营可建 -> filter 通过')
	const r = I.RESPONSE_EFFECT_IMPL['11314'](g, 'axis', { nation: '意大利' })
	ok(r && r.ok === true, 'impl 成功：' + (r && r.desc))
	ok(unitsIn(g, sp, '意大利', 'army') === 1, '意大利(大本营)建成 1 支意大利陆军')
	ok(!g._armamentBuilding, '_armamentBuilding 已复位')
}

ln('')
ln('=== 5) 11317 皇家殖民地部队：<非洲东部>建设1支陆军（需摆补给环境）===')
{
	let g = fresh()
	const sp = D.id_of('非洲东部')
	const f = I.RESPONSE_EFFECTS['11317'].trigger.filter
	ok(f(g, { nation: '意大利' }, 'axis') === false, '开局无邻接补给 -> filter 不通过')
	/* 在相邻的非洲北部(15)放意大利陆军并设为补给点，构造可建局面 */
	const nb = D.id_of('非洲北部')
	put(g, nb, '意大利', 'army')
	I.set_supply_point(g, nb, 'axis', true)
	I.compute_supply(g)
	ok(f(g, { nation: '意大利' }, 'axis') === true, '摆好补给后 filter 通过')
	const r = I.RESPONSE_EFFECT_IMPL['11317'](g, 'axis', { nation: '意大利' })
	ok(r && r.ok === true, 'impl 成功：' + (r && r.desc))
	ok(unitsIn(g, sp, '意大利', 'army') === 1, '非洲东部建成 1 支意大利陆军')
	ok(!g._armamentBuilding, '_armamentBuilding 已复位')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
