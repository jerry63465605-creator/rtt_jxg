/*
 * IT-A4 意大利军备 11316 伊拉克独立运动
 *   计分阶段开始时，若<中东>没有敌方国家陆军：英国损耗4张牌。
 * 照抄 14916 佩内明德（条件+attrition_passive），不加分。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + _internal 原子 + RESPONSE_EFFECTS/IMPL。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const MID = D.id_of('中东')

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
	const id = 'it_a4_' + Math.random().toString(36).slice(2)
	g.location[id] = Number(sp); g.piece_nation[id] = nat; g.piece_type[id] = type
	return id
}
function deckLen(g, nat) { return ((g.decks || {})[nat] || []).length }
function discardLen(g, nat) { return ((g.discard || {})[nat] || []).length }

ln('=== 0) 注册双表齐备 + 自动进意大利前奏牌堆 ===')
{
	const g = fresh()
	const itAll = (g.prelude.decks['意大利'] || []).concat(g.prelude.hands['意大利'] || []).map(String)
	ok(!!I.RESPONSE_EFFECTS['11316'] && !!I.RESPONSE_EFFECT_IMPL['11316'], '11316 双表齐备')
	ok(I.RESPONSE_EFFECTS['11316'].trigger.on === 'scoring', '时点 = scoring')
	ok(itAll.indexOf('11316') >= 0, '11316 自动进意大利前奏牌堆')
}

ln('')
ln('=== 1) filter 门禁：意大利 scoring + axis + <中东>无敌方陆军 ===')
{
	let g = fresh()
	const f = I.RESPONSE_EFFECTS['11316'].trigger.filter
	ok(f(g, { nation: '意大利' }, 'axis') === true, '<中东>无敌方陆军 -> true')
	ok(f(g, { nation: '意大利' }, 'allies') === false, 'allies 视角 -> false')
	ok(f(g, { nation: '德国' }, 'axis') === false, '非意大利 -> false')
	ok(f(g, null, 'axis') === false, '无 ctx -> false')
	/* 摆 1 支英国（同盟，敌方）陆军 -> 不触发 */
	const uk = put(g, MID, '英国', 'army')
	ok(f(g, { nation: '意大利' }, 'axis') === false, '<中东>有敌方(英国)陆军 -> false')
	delete g.location[uk]
	/* 摆轴心/己方陆军 -> 非敌方，仍触发 */
	put(g, MID, '德国', 'army')
	put(g, MID, '意大利', 'army')
	ok(f(g, { nation: '意大利' }, 'axis') === true, '<中东>仅有轴心/己方陆军 -> true')
	/* 摆英国海军（非陆军）-> 不算敌方陆军，仍触发 */
	put(g, MID, '英国', 'navy')
	ok(f(g, { nation: '意大利' }, 'axis') === true, '<中东>有敌方海军但无敌方陆军 -> true')
}

ln('')
ln('=== 2) impl 英国损耗 4 张牌（不加分）===')
{
	let g = fresh()
	const d0 = deckLen(g, '英国'), c0 = discardLen(g, '英国')
	const ax0 = g.score.axis || 0, al0 = g.score.allies || 0
	const r = I.RESPONSE_EFFECT_IMPL['11316'](g, 'axis', { nation: '意大利' })
	ok(r && r.ok === true, 'impl 成功：' + (r && r.desc))
	ok(deckLen(g, '英国') === d0 - 4, '英国正式牌库 -4')
	ok(discardLen(g, '英国') === c0 + 4, '英国弃牌堆 +4')
	ok((g.score.axis || 0) === ax0 && (g.score.allies || 0) === al0, '不加分（与 14916 区别）')
}

ln('')
ln('=== 3) 英国牌库不足 4 张：按 attrition_passive 扣分口径 ===')
{
	let g = fresh()
	g.decks['英国'] = ['uk_a', 'uk_b']
	const al0 = g.score.allies || 0
	const r = I.RESPONSE_EFFECT_IMPL['11316'](g, 'axis', { nation: '意大利' })
	ok(r && r.ok === true && /损耗 2 张牌/.test(String(r.desc)), '如实记损耗 2 张：' + (r && r.desc))
	ok(deckLen(g, '英国') === 0, '英国牌库清空')
	ok((g.score.allies || 0) === al0 - 2, '不足 2 张扣同盟 2 分（attrition_passive 口径）')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
