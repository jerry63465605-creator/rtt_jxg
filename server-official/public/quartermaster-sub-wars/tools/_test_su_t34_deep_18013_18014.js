/*
 * SU-A2 苏联坦克/纵深双生：18013 T-34坦克 / 18014 大纵深作战
 * 卡面：…后，移除1支苏联陆军：在战斗地区建设1支苏联陆军。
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

const MOS = D.id_of('莫斯科'), UKR = D.id_of('乌克兰'), ROS = D.id_of('罗斯')
const CARDS = [
	{ id: '18013', name: 'T-34坦克', on: 'battle' },
	{ id: '18014', name: '大纵深作战', on: 'piece_removed' },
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

/* 保证莫斯科苏联陆军在补给中，并在罗斯补一支苏联陆军（供移除候选） */
function setupArmies(g) {
	const home = Object.keys(g.location || {}).find(p =>
		g.piece_nation[p] === '苏联' && g.piece_type[p] === 'army')
	I.set_supply_point(g, MOS, 'allies', true)
	g.location['pSU_ROS'] = ROS
	g.piece_nation['pSU_ROS'] = '苏联'
	g.piece_type['pSU_ROS'] = 'army'
	I.refresh(g)
	return home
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
		ok(I.RESPONSE_EFFECTS[c.id].trigger.on === c.on, c.id + ' 时点 = ' + c.on)
		ok(suAll.indexOf(c.id) >= 0, c.id + ' 自动进苏联前奏牌堆')
	}
}

ln('')
ln('=== 1) 18013 trigger.filter：苏联发起陆战 ===')
{
	const g = fresh()
	const f = I.RESPONSE_EFFECTS['18013'].trigger.filter
	ok(f(g, { nation: '苏联', kind: 'land', space: UKR }, 'allies') === true, '苏联发起陆战 + 同盟 -> 触发')
	ok(f(g, { nation: '苏联', kind: 'land', space: UKR }, 'axis') === false, '轴心视角 -> false')
	ok(f(g, { nation: '苏联', kind: 'sea', space: UKR }, 'allies') === false, '海战 -> false')
	ok(f(g, { nation: '德国', kind: 'land', space: UKR }, 'allies') === false, '别国发起 -> false')
	g._armamentBattling = true
	ok(f(g, { nation: '苏联', kind: 'land', space: UKR }, 'allies') === false, '_armamentBattling 防护 -> false')
	g._armamentBattling = false
}

ln('')
ln('=== 2) 18014 trigger.filter：苏联陆军战斗移除 ===')
{
	const g = fresh()
	const f = I.RESPONSE_EFFECTS['18014'].trigger.filter
	ok(f(g, { reason: 'piece_removed', piece_nation: '苏联', piece_type: 'army', space: UKR }, 'allies') === true, '苏陆军战斗移除 -> 触发')
	ok(f(g, { reason: 'piece_removed', piece_nation: '苏联', piece_type: 'army', space: UKR }, 'axis') === false, '轴心视角 -> false')
	ok(f(g, { reason: 'supply', piece_nation: '苏联', piece_type: 'army', space: UKR }, 'allies') === false, '补给移除 -> false')
	ok(f(g, { reason: 'eliminate', piece_nation: '苏联', piece_type: 'army', space: UKR }, 'allies') === false, '卡效果消灭 -> false')
	ok(f(g, { reason: 'piece_removed', piece_nation: '苏联', piece_type: 'navy', space: UKR }, 'allies') === false, '海军移除 -> false')
	ok(f(g, { reason: 'piece_removed', piece_nation: '德国', piece_type: 'army', space: UKR }, 'allies') === false, '别国陆军移除 -> false')
}

ln('')
ln('=== 3) 无 choice：返回 kind:piece 候选（全图苏联陆军）===')
for (const c of CARDS) {
	const g = fresh()
	const home = setupArmies(g)
	const r = I.RESPONSE_EFFECT_IMPL[c.id](g, 'allies', { nation: '苏联', space: UKR })
	ok(r && r.pending === true && r.kind === 'piece', c.id + ' 无 choice -> kind:piece 挂起')
	const ids = (r.candidates || []).map(x => String(x.id))
	ok(ids.indexOf(String(home)) >= 0 && ids.indexOf('pSU_ROS') >= 0, c.id + ' 候选含全图苏联陆军')
	ok(r.candidates.every(x => /苏联陆军/.test(x.name)), c.id + ' 候选名含「苏联陆军」')
}

ln('')
ln('=== 4) 有 choice：移除指定苏联陆军 + 在战斗地区建设 + 防护复位 ===')
/* 保留莫斯科的补给锚点，移除罗斯那支，战斗地区<乌克兰>邻接莫斯科的补给锚点 -> 建设合法 */
for (const c of CARDS) {
	const g = fresh()
	setupArmies(g)
	const ukrBefore = armyCount(g, UKR, '苏联')
	const r = I.RESPONSE_EFFECT_IMPL[c.id](g, 'allies', { nation: '苏联', space: UKR }, 'pSU_ROS')
	ok(r && r.ok === true, c.id + ' 执行成功：' + (r && r.desc))
	ok(g.location['pSU_ROS'] == null, c.id + ' 所选苏联陆军已移除')
	ok(armyCount(g, UKR, '苏联') === ukrBefore + 1, c.id + ' 在战斗地区<乌克兰>建设 1 支苏联陆军')
	ok(!g._armamentBuilding, c.id + ' _armamentBuilding 已复位')
	ok(String(r.desc).indexOf('乌克兰') >= 0, c.id + ' 日志含战斗地区名')
}

ln('')
ln('=== 5) 非法 choice / 无战斗地区 ===')
{
	const g = fresh()
	setupArmies(g)
	ok(I.RESPONSE_EFFECT_IMPL['18013'](g, 'allies', { space: UKR }, 'pGER_FAKE').ok === false, '非苏联陆军 choice -> 拒绝')
	ok(I.RESPONSE_EFFECT_IMPL['18014'](g, 'allies', { space: 99999 }, 'pSU_ROS').ok === false, '无效战斗地区 -> 拒绝')
}

ln('')
ln('=== 6) 无苏联陆军可移除时直接建设 ===')
{
	const g = fresh()
	for (const p of Object.keys(g.location || {})) {
		if (g.piece_nation[p] === '苏联' && g.piece_type[p] === 'army') delete g.location[p]
	}
	I.set_supply_point(g, MOS, 'allies', true)
	I.refresh(g)
	const before = armyCount(g, MOS, '苏联')
	const r = I.RESPONSE_EFFECT_IMPL['18013'](g, 'allies', { nation: '苏联', space: MOS })
	ok(r && r.ok === true && /无可移除/.test(String(r.desc)), '无苏联陆军时跳过移除、仍建设：' + (r && r.desc))
	ok(armyCount(g, MOS, '苏联') === before + 1, '建设已落地')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
