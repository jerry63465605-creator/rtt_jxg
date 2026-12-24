/*
 * SU-A3 苏联军备 18021 敌后根据地：计分阶段开始时：中国在<中国>之一征召1支陆军。
 * <中国> = REGION_GROUPS['中国']（中国西部/中国东北/中国东部），执行主体中国。
 *
 * 真实引擎路径：rules.setup(20261127, 'Episode 2', ...) + _internal 原子 + RESPONSE_EFFECTS/IMPL。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const CN = I.space_ids_expand(['中国'])

function fresh() {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	return g
}

function armyCount(g, sp, nat) {
	return Object.keys(g.location || {}).filter(id =>
		g.location[id] === sp && g.piece_nation[id] === nat && g.piece_type[id] === 'army').length
}

ln('=== 0) 注册与进牌堆 ===')
{
	const g = fresh()
	const suAll = (g.prelude.decks['苏联'] || []).concat(g.prelude.hands['苏联'] || []).map(String)
	ok(!!I.RESPONSE_EFFECTS['18021'], '18021 有触发配置')
	ok(!!I.RESPONSE_EFFECT_IMPL['18021'], '18021 有实现')
	ok(I.RESPONSE_EFFECTS['18021'].trigger.on === 'scoring', '时点 = scoring')
	ok(suAll.indexOf('18021') >= 0, '18021 自动进苏联前奏牌堆')
}

ln('')
ln('=== 1) trigger.filter：仅苏联自己的计分阶段 ===')
{
	const g = fresh()
	const f = I.RESPONSE_EFFECTS['18021'].trigger.filter
	ok(f(g, { nation: '苏联' }, 'allies') === true, '苏联计分阶段 + 同盟 -> 触发')
	ok(f(g, { nation: '苏联' }, 'axis') === false, '轴心视角 -> false')
	ok(f(g, { nation: '英国' }, 'allies') === false, '别国计分阶段 -> false')
}

ln('')
ln('=== 2) 无 choice：候选为<中国>三地 ===')
{
	const g = fresh()
	const r = I.RESPONSE_EFFECT_IMPL['18021'](g, 'allies', { nation: '苏联' })
	ok(r && r.pending === true && r.kind === 'space', '无 choice -> kind:space 挂起')
	const got = (r.candidates || []).map(x => Number(x.id)).sort((a, b) => a - b)
	const want = CN.slice().sort((a, b) => a - b)
	ok(JSON.stringify(got) === JSON.stringify(want), '候选 = space_ids_expand(["中国"]) 三地')
	ok(r.candidates.every(x => /中国/.test(x.name)), '候选名均含「中国」')
}

ln('')
ln('=== 3) 有 choice：中国在所选地区征召 1 支陆军（归属中国，非苏联）===')
for (const sp of CN) {
	const g = fresh()
	/* 候选不做合法性预筛：先清空目标格存量部队，构造可征召局面 */
	for (const p of Object.keys(g.location || {})) {
		if (Number(g.location[p]) === Number(sp)) delete g.location[p]
	}
	I.refresh(g)
	const cnBefore = armyCount(g, sp, '中国')
	const suBefore = armyCount(g, sp, '苏联')
	const r = I.RESPONSE_EFFECT_IMPL['18021'](g, 'allies', { nation: '苏联' }, sp)
	ln('   选<' + D.name_of(sp) + '> -> ' + (r && r.desc))
	ok(r && r.ok === true, '在<' + D.name_of(sp) + '>执行成功')
	ok(armyCount(g, sp, '中国') === cnBefore + 1, '中国在<' + D.name_of(sp) + '>征召 1 支陆军')
	ok(armyCount(g, sp, '苏联') === suBefore, '不是苏联征召')
	ok(String(r.desc).indexOf('中国') >= 0 && String(r.desc).indexOf(D.name_of(sp)) >= 0, '日志含中国与地区名')
}

ln('')
ln('=== 3b) 目标格已占 -> 不做预筛，由 recruit_piece 如实报原因 ===')
{
	const g = fresh()
	/* 中国东部开局已有中国陆军 */
	const sp = D.id_of('中国东部')
	const r = I.RESPONSE_EFFECT_IMPL['18021'](g, 'allies', { nation: '苏联' }, sp)
	ok(r && r.ok === false && /已有本国部队/.test(String(r.desc)), '已占格如实报原因：' + (r && r.desc))
}

ln('')
ln('=== 4) 非法 choice ===')
{
	const g = fresh()
	const su0 = armyCount(g, D.id_of('莫斯科'), '苏联')
	const r = I.RESPONSE_EFFECT_IMPL['18021'](g, 'allies', { nation: '苏联' }, D.id_of('莫斯科'))
	ok(r && r.ok === false && /不在<中国>/.test(String(r.desc)), '非<中国>地区 -> 拒绝')
	ok(armyCount(g, D.id_of('莫斯科'), '苏联') === su0, '拒绝后不改盘面')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
