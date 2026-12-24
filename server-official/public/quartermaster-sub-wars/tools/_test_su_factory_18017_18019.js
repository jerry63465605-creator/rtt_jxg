/*
 * SU-A1 苏联工厂三连：18017 图拉兵工厂 / 18018 拖拉机厂 / 18019 乌拉尔工业区
 * 卡面：出牌阶段开始时：在<莫斯科>/<乌克兰>/<西伯利亚>相邻地区建设1支陆军。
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

const CARDS = [
	{ id: '18017', name: '图拉兵工厂', anchor: '莫斯科' },
	{ id: '18018', name: '拖拉机厂', anchor: '乌克兰' },
	{ id: '18019', name: '乌拉尔工业区', anchor: '西伯利亚' },
]

function fresh() {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	return g
}

/* 给苏联在其大本营<莫斯科>摆一支补给中的陆军，并刷新连通/补给 */
function setupSovietSupply(g) {
	const MOS = D.id_of('莫斯科')
	g.location['pSU_HOME'] = MOS
	g.piece_nation['pSU_HOME'] = '苏联'
	g.piece_type['pSU_HOME'] = 'army'
	I.set_supply_point(g, MOS, 'allies', true)
	I.refresh(g)
	return MOS
}

function armyCount(g, sp, nat) {
	return Object.keys(g.location || {}).filter(id =>
		g.location[id] === sp && g.piece_nation[id] === nat && g.piece_type[id] === 'army').length
}

ln('=== 0) 注册与进牌堆 ===')
{
	const g = fresh()
	const suAll = (g.prelude.decks['苏联'] || []).concat(g.prelude.hands['苏联'] || []).map(String)
	for (const c of CARDS) {
		ok(!!I.RESPONSE_EFFECTS[c.id], c.id + ' 有触发配置')
		ok(!!I.RESPONSE_EFFECT_IMPL[c.id], c.id + ' 有实现')
		ok(I.RESPONSE_EFFECTS[c.id].trigger.on === 'play_start', c.id + ' 时点 = play_start')
		ok(suAll.indexOf(c.id) >= 0, c.id + ' 自动进苏联前奏牌堆')
	}
}

ln('')
ln('=== 1) trigger.filter 阵营/国家/候选门禁 ===')
for (const c of CARDS) {
	const g = fresh()
	setupSovietSupply(g)
	const f = I.RESPONSE_EFFECTS[c.id].trigger.filter
	ok(f(g, { nation: '苏联' }, 'allies') === true, c.id + ' 苏联自己 play_start -> 触发')
	ok(f(g, { nation: '苏联' }, 'axis') === false, c.id + ' 轴心视角 -> false')
	ok(f(g, { nation: '英国' }, 'allies') === false, c.id + ' 别国 -> false')
	ok(f(g, { nation: '苏联' }, 'allies') === true, c.id + ' 同名卡各自独立门禁')
}

ln('')
ln('=== 2) 候选：锚点相邻 ∪ 合法建设，且排除锚点本格 ===')
for (const c of CARDS) {
	const g = fresh()
	setupSovietSupply(g)
	const anchor = D.id_of(c.anchor)
	const expect = I.build_candidate_spaces(g, '苏联', 'army', { near: anchor })
		.filter(sp => Number(sp) !== Number(anchor))
	const r = I.RESPONSE_EFFECT_IMPL[c.id](g, 'allies', { nation: '苏联' })
	ln('   ' + c.id + ' 锚点<' + c.anchor + '> 候选 ' + expect.length +
		' 处：' + expect.map(sp => D.name_of(sp)).join('、'))
	ok(r && r.pending === true && r.kind === 'space', c.id + ' 无 choice -> 返回 kind:space 挂起')
	const got = (r.candidates || []).map(x => Number(x.id)).sort((a, b) => a - b)
	const want = expect.slice().sort((a, b) => a - b)
	ok(JSON.stringify(got) === JSON.stringify(want), c.id + ' 候选与 build_candidate_spaces 同源')
	ok(got.indexOf(Number(anchor)) < 0, c.id + ' 排除锚点本格')
}

ln('')
ln('=== 3) 有 choice：真实建设落地 + _armamentBuilding 复位 ===')
for (const c of CARDS) {
	const g = fresh()
	setupSovietSupply(g)
	const anchor = D.id_of(c.anchor)
	const cands = I.build_candidate_spaces(g, '苏联', 'army', { near: anchor })
		.filter(sp => Number(sp) !== Number(anchor))
	if (!cands.length) { ok(false, c.id + ' 无候选，跳过建设断言'); continue }
	const target = cands[0]
	const before = armyCount(g, target, '苏联')
	const r = I.RESPONSE_EFFECT_IMPL[c.id](g, 'allies', { nation: '苏联' }, target)
	ok(r && r.ok === true, c.id + ' 执行成功：' + (r && r.desc))
	ok(armyCount(g, target, '苏联') === before + 1, c.id + ' 在<' + D.name_of(target) + '>建设 1 支苏联陆军')
	ok(!g._armamentBuilding, c.id + ' _armamentBuilding 已复位')
	ok(String(r.desc).indexOf(D.name_of(target)) >= 0, c.id + ' 日志含目标地区名')
}

ln('')
ln('=== 4) 非法 choice / 无候选 ===')
{
	const g = fresh()
	setupSovietSupply(g)
	const r = I.RESPONSE_EFFECT_IMPL['18017'](g, 'allies', { nation: '苏联' }, 99999)
	ok(r && r.ok === false && /不合法/.test(String(r.desc)), '非法目标 -> 拒绝且不改盘面')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
