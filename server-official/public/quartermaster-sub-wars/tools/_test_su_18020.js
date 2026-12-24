/*
 * SU-A4 苏联军备 18020 佐尔格特工：
 * 若苏联未对德国发起战斗，德国对苏联发起战斗后：在<莫斯科>或相邻地区征召1支陆军。
 *
 * 轻量标记 game.ongoing.su_attacked_germany 由 apply_ongoing_battle_effects ③ 段维护
 * （经 request_responses 真实入口驱动）。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const MOS = D.id_of('莫斯科')
let EXPECT = []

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
	EXPECT = [MOS].concat(I.neighbors_of(g, MOS, 'allies').map(Number))
	const suAll = (g.prelude.decks['苏联'] || []).concat(g.prelude.hands['苏联'] || []).map(String)
	ok(!!I.RESPONSE_EFFECTS['18020'], '18020 有触发配置')
	ok(!!I.RESPONSE_EFFECT_IMPL['18020'], '18020 有实现')
	ok(I.RESPONSE_EFFECTS['18020'].trigger.on === 'battle', '时点 = battle')
	ok(suAll.indexOf('18020') >= 0, '18020 自动进苏联前奏牌堆')
}

ln('')
ln('=== 1) 轻量标记：苏联攻德置位，德国攻苏不置位 ===')
{
	const g = fresh()
	ok(!(g.ongoing && g.ongoing.su_attacked_germany), '初始无标记')
	/* 德国攻苏：不置位 */
	I.request_responses(g, 'battle', { nation: '德国', victimNation: '苏联', kind: 'land', space: MOS })
	ok(!(g.ongoing && g.ongoing.su_attacked_germany), '德国攻苏 -> 不置位')
	/* 苏联攻德：置位 */
	I.request_responses(g, 'battle', { nation: '苏联', victimNation: '德国', kind: 'land', space: D.id_of('东欧') })
	ok(!!(g.ongoing && g.ongoing.su_attacked_germany), '苏联攻德 -> 置 su_attacked_germany=true')
	ok(g.log.some(x => String(x).indexOf('佐尔格特工') >= 0), '日志含佐尔格特工提示')
}

ln('')
ln('=== 1b) ② 苏日中立条约回归（guard 包裹后仍生效）===')
{
	const g = fresh()
	g.ongoing = g.ongoing || {}
	g.ongoing.soviet_japan_pact = { '18006': { owner: '苏联', target: '日本', points: 4, broken: false } }
	const axis0 = g.score['axis']
	/* 日本（目标方，axis）对苏联（持有方）发起战斗 -> 按攻击方阵营失分、条约作废 */
	I.request_responses(g, 'battle', { nation: '日本', victimNation: '苏联', kind: 'land', space: MOS })
	ok(g.ongoing.soviet_japan_pact['18006'].broken === true, '目标方先动手 -> 条约作废')
	ok(g.score['axis'] === axis0 - 4, '目标方失 4 分（axis 阵营）')
	ok(g.log.some(x => String(x).indexOf('中立条约') >= 0), '日志含中立条约')
}

ln('')
ln('=== 2) trigger.filter 门禁 ===')
{
	const g = fresh()
	const f = I.RESPONSE_EFFECTS['18020'].trigger.filter
	ok(f(g, { nation: '德国', victimNation: '苏联' }, 'allies') === true, '德国攻苏 + 未置位 + 同盟 -> 触发')
	ok(f(g, { nation: '德国', victimNation: '苏联' }, 'axis') === false, '轴心视角 -> false')
	ok(f(g, { nation: '苏联', victimNation: '德国' }, 'allies') === false, '苏联攻德 -> false')
	ok(f(g, { nation: '德国', victimNation: '英国' }, 'allies') === false, '德国攻非苏 -> false')
	ok(f(g, { nation: '德国', victimNation: null }, 'allies') === false, '空打 -> false')
	g.ongoing = { su_attacked_germany: true }
	ok(f(g, { nation: '德国', victimNation: '苏联' }, 'allies') === false, '已置位（苏联曾攻德）-> false')
}

ln('')
ln('=== 3) 无 choice：候选为<莫斯科>及相邻五地 ===')
{
	const g = fresh()
	const r = I.RESPONSE_EFFECT_IMPL['18020'](g, 'allies', { nation: '德国', victimNation: '苏联' })
	ok(r && r.pending === true && r.kind === 'space', '无 choice -> kind:space 挂起')
	const got = (r.candidates || []).map(x => Number(x.id)).sort((a, b) => a - b)
	const want = EXPECT.slice().sort((a, b) => a - b)
	ln('   候选：' + r.candidates.map(x => x.name).join('、'))
	ok(JSON.stringify(got) === JSON.stringify(want), '候选 = <莫斯科>及相邻（苏联阵营视角）')
}

ln('')
ln('=== 4) 有 choice：在所选地区征召 1 支苏联陆军 ===')
for (const sp of EXPECT) {
	const g = fresh()
	for (const p of Object.keys(g.location || {})) {
		if (Number(g.location[p]) === Number(sp)) delete g.location[p]
	}
	I.refresh(g)
	const suBefore = armyCount(g, sp, '苏联')
	const r = I.RESPONSE_EFFECT_IMPL['18020'](g, 'allies', { nation: '德国', victimNation: '苏联' }, sp)
	ok(r && r.ok === true, '在<' + D.name_of(sp) + '>执行成功：' + (r && r.desc))
	ok(armyCount(g, sp, '苏联') === suBefore + 1, '在<' + D.name_of(sp) + '>征召 1 支苏联陆军')
	ok(String(r.desc).indexOf(D.name_of(sp)) >= 0, '日志含地区名')
}

ln('')
ln('=== 5) 非法 choice ===')
{
	const g = fresh()
	const r = I.RESPONSE_EFFECT_IMPL['18020'](g, 'allies', { nation: '德国', victimNation: '苏联' }, D.id_of('中国东部'))
	ok(r && r.ok === false && /不在<莫斯科>/.test(String(r.desc)), '非候选地区 -> 拒绝')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
