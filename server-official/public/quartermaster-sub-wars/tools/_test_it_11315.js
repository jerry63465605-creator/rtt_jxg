/*
 * IT-A3 意大利军备 11315 罗马尼亚军团国
 *   计分阶段开始时：在<巴尔干>消灭1支敌方国家陆军。
 * 照抄 18314 我们决不投降，仅换意大利/巴尔干/AXIS。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + _internal 原子 + RESPONSE_EFFECTS/IMPL。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const BALKAN = D.id_of('巴尔干')

function fresh() {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	return g
}
function put(g, sp, nat, type) {
	const id = 'it_a3_' + Math.random().toString(36).slice(2)
	g.location[id] = Number(sp); g.piece_nation[id] = nat; g.piece_type[id] = type
	return id
}
function armiesIn(g, sp, nat) {
	return Object.keys(g.location || {}).filter(id =>
		Number(g.location[id]) === Number(sp) && g.piece_nation[id] === nat &&
		g.piece_type[id] === 'army').length
}
function pieceExists(g, id) { return id != null && g.location[id] != null }

ln('=== 0) 注册双表齐备 + 自动进意大利前奏牌堆 ===')
{
	const g = fresh()
	const itAll = (g.prelude.decks['意大利'] || []).concat(g.prelude.hands['意大利'] || []).map(String)
	ok(!!I.RESPONSE_EFFECTS['11315'] && !!I.RESPONSE_EFFECT_IMPL['11315'], '11315 双表齐备')
	ok(I.RESPONSE_EFFECTS['11315'].trigger.on === 'scoring', '时点 = scoring')
	ok(itAll.indexOf('11315') >= 0, '11315 自动进意大利前奏牌堆')
}

ln('')
ln('=== 1) filter 门禁：仅意大利自己的 scoring + axis + 巴尔干有敌方陆军 ===')
{
	let g = fresh()
	const f = I.RESPONSE_EFFECTS['11315'].trigger.filter
	ok(f(g, { nation: '意大利' }, 'axis') === false, '巴尔干无敌方陆军 -> false')
	ok(f(g, { nation: '意大利' }, 'allies') === false, 'allies 视角 -> false')
	ok(f(g, { nation: '英国' }, 'axis') === false, '非意大利 -> false')
	ok(f(g, null, 'axis') === false, '无 ctx -> false')
	/* 摆 1 支英国（同盟，敌方）陆军 */
	const uk = put(g, BALKAN, '英国', 'army')
	ok(f(g, { nation: '意大利' }, 'axis') === true, '巴尔干有敌方陆军 -> true')
	/* 换己方陆军 -> 无敌军，不应触发 */
	delete g.location[uk]
	put(g, BALKAN, '意大利', 'army')
	ok(f(g, { nation: '意大利' }, 'axis') === false, '仅己方陆军 -> false')
}

ln('')
ln('=== 2) impl 消灭巴尔干 1 支敌方陆军，不误伤己方/轴心 ===')
{
	let g = fresh()
	const uk = put(g, BALKAN, '英国', 'army')
	const ge = put(g, BALKAN, '德国', 'army')   /* 轴心盟友，不应被当敌方 */
	const it = put(g, BALKAN, '意大利', 'army') /* 己方，不应被当敌方 */
	const r = I.RESPONSE_EFFECT_IMPL['11315'](g, 'axis', { nation: '意大利' })
	ok(r && r.ok === true, 'impl 成功：' + (r && r.desc))
	ok(!pieceExists(g, uk), '敌方英国陆军已消灭')
	ok(pieceExists(g, ge) && pieceExists(g, it), '德国(轴心)与意大利(己方)陆军未误伤')
	ok(armiesIn(g, BALKAN, '英国') === 0, '巴尔干英国陆军 0')
}

ln('')
ln('=== 3) 联军同格（多支敌方）按 choice 选目标 ===')
{
	let g = fresh()
	const uk = put(g, BALKAN, '英国', 'army')
	const fr = put(g, BALKAN, '法国', 'army')
	const r = I.RESPONSE_EFFECT_IMPL['11315'](g, 'axis', { nation: '意大利' }, fr)
	ok(r && r.ok === true, 'impl 成功：' + (r && r.desc))
	ok(!pieceExists(g, fr) && pieceExists(g, uk), '按 choice 消灭了法国陆军，英国保留')
}

ln('')
ln('=== 4) 无敌方陆军时 impl 如实报原因 ===')
{
	let g = fresh()
	const r = I.RESPONSE_EFFECT_IMPL['11315'](g, 'axis', { nation: '意大利' })
	ok(r && r.ok === false && /没有敌方陆军/.test(String(r.desc)), '无敌军：' + (r && r.desc))
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
