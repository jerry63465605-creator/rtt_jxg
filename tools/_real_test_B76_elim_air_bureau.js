/*
 * 【B76】直接消灭带飞机的苏联陆军时，17811 设计局应开窗 + 归还后德国国家技能续发
 *
 * 修复前 RED：eliminate_piece 只 delete 连带空军、不派发 piece_removed → armed_offers=[]
 * 修复后 GREEN：连带空军走 remove_air_with_piece_removed 三路派发 → 17811 开窗、苏联让权，
 *   处理（skip/use）归还后德国★卡 15232 的国家技能窗口仍在且可发动。
 *
 * 用法：node tools/_real_test_B76_elim_air_bureau.js
 */
const path = require('path')
const fs = require('fs')
const MOD = path.join(__dirname, '..', 'server-official', 'public', 'quartermaster-sub-wars')
const R = require(path.join(MOD, 'rules.js'))
const I = R._internal
const ROLE = { AXIS: 'Axis', ALLIES: 'Allies' }
const J = x => JSON.stringify(x)
const RULES_SRC = fs.readFileSync(path.join(MOD, 'rules.js'), 'utf8')

let pass = 0, fail = 0
const ok = (m, c, extra) => {
	if (c) { pass++; console.log('  ✓ ' + m) }
	else { fail++; console.log('  ✗ ' + m + (extra !== undefined ? '  | ' + extra : '')) }
}

function setup() {
	I.set_skip_turn_guard(true)
	const g = R.setup(1, 'Standard', {})
	g.current_nation = '德国'; g.active = 'Axis'; g.turn_phase = 'play'
	g.location = g.location || {}; g.piece_nation = g.piece_nation || {}; g.piece_type = g.piece_type || {}
	g.handoff_stack = g.handoff_stack || []
	for (const n of ['德国', '苏联']) if (!g.hands[n]) g.hands[n] = []
	g.table_responses = g.table_responses || []
	return g
}
function put(g, id, nation, type, sp) {
	g.location[id] = sp; g.piece_nation[id] = nation; g.piece_type[id] = type
	I.grant_supply(g, id, g.turn || 1); I.refresh(g)
}
const UA = () => I.id_of ? I.id_of('乌克兰') : require(path.join(MOD, 'data.js')).data.id_of('乌克兰')
function airIn(g, sp) { return Object.keys(g.location).filter(id => Number(g.location[id]) === sp && g.piece_type[id] === 'air') }
function armyIn(g, sp) { return Object.keys(g.location).filter(id => Number(g.location[id]) === sp && g.piece_type[id] === 'army') }
function buroWin(g) {
	return (g.armed_offers || []).find(w => (w.cards || []).some(c => String(c.card_id).split('#')[0] === '17811'))
}

/* 直接消灭带机苏军的完整真实路径：德国★卡 15232 两步卡 */
function elimArmyWithAir(g) {
	R.action(g, ROLE.AXIS, 'play_card', { card: '15232', spaces: [null, UA()] })
	R.action(g, ROLE.AXIS, 'event_step_next', {})
}

/* ===== A. 核心：直接消灭带机苏军 → 17811 开窗 ===== */
console.log('=== A. eliminate 连带空军派发 → 17811 开窗（修复前 armed=[]）===')
{
	const g = setup()
	const ua = UA()
	put(g, 'su_army', '苏联', 'army', ua)
	put(g, 'su_air', '苏联', 'air', ua)
	g.hands['苏联'] = ['17811']
	g.hands['德国'] = ['15232', '15244']

	elimArmyWithAir(g)
	console.log('  armed=' + J((g.armed_offers || []).map(w => ({ when: w.when, nation: w.nation, cards: (w.cards || []).map(c => String(c.card_id).split('#')[0]) }))))
	console.log('  log=' + J(g.log.slice(-5)))
	ok('★★ A1 乌克兰苏军已被消灭（陆军+连带空军都没了）',
		armyIn(g, ua).length === 0 && airIn(g, ua).length === 0,
		J({ army: armyIn(g, ua), air: airIn(g, ua) }))
	ok('★★ A2 17811 设计局窗口出现（修复前 armed=[]）', !!buroWin(g),
		J((g.armed_offers || []).map(w => w.when)))
	ok('A3 窗口 when=piece_removed、持有方=苏联',
		!!buroWin(g) && buroWin(g).when === 'piece_removed' && buroWin(g).nation === '苏联',
		J(buroWin(g) && { when: buroWin(g).when, nation: buroWin(g).nation }))
	ok('A4 日志有"连带消灭同地区 1 支同国空军"',
		g.log.some(l => l.indexOf('连带消灭同地区 1 支同国空军') >= 0))
	ok('★★ A5 德国★卡国家技能窗口也弹出（star_resolved）',
		!!g.national_skill_offer && g.national_skill_offer.trigger === 'star_resolved' && g.national_skill_offer.nation === '德国',
		J(g.national_skill_offer))
}

/* ===== B. skip 设计局 → 归还后德国国家技能仍在且可发动 ===== */
console.log('\n=== B. skip 设计局归还 → 德国国家技能续发 ===')
{
	const g = setup()
	const ua = UA()
	put(g, 'su_army', '苏联', 'army', ua)
	put(g, 'su_air', '苏联', 'air', ua)
	g.hands['苏联'] = ['17811']
	g.hands['德国'] = ['15232', '15244']
	elimArmyWithAir(g)
	ok('B0 前置：两窗口都在', !!buroWin(g) && !!g.national_skill_offer)

	R.action(g, ROLE.ALLIES, 'skip_armed_offer', {})
	console.log('  后 armed=' + (g.armed_offers || []).length + ' natOff=' + !!g.national_skill_offer + ' active=' + g.active)
	ok('★★ B1 skip 后设计局窗口关闭', !buroWin(g))
	ok('★★ B2 归还后 active 回 Axis（德国可操作）', g.active === 'Axis', g.active)
	ok('★★ B3 德国国家技能窗口仍在', !!g.national_skill_offer, J(g.national_skill_offer))
	R.action(g, ROLE.AXIS, 'use_national_skill', { drop: [] })
	ok('★★ B4 德国可发动国家技能（窗口清掉）', !g.national_skill_offer)
}

/* ===== C. use 设计局原地补机 → 新机出现，德国技能仍续发 ===== */
console.log('\n=== C. use 设计局补机 → 归还后德国国家技能续发 ===')
{
	const g = setup()
	const ua = UA()
	put(g, 'su_army', '苏联', 'army', ua)
	put(g, 'su_air', '苏联', 'air', ua)
	/* 给乌克兰相邻陆地布一个苏联补给点，确保能原地补机 */
	const airCands = I.su_air_deploy_spaces(g, ua)
	console.log('  补机候选=' + J(airCands))
	g.hands['苏联'] = ['17811']
	g.hands['德国'] = ['15232', '15244']
	elimArmyWithAir(g)
	ok('C0 前置：设计局窗口出现', !!buroWin(g))

	const cardA = buroWin(g).cards[0].card_id
	R.action(g, ROLE.ALLIES, 'use_armed_offer', { card: cardA })
	/* need:'space' 时窗口 pending.candidates 给出候选（17811 run 返回 need:space） */
	const win2 = buroWin(g)
	if (win2 && win2.pending && win2.pending.need === 'space') {
		const cand = (win2.pending.candidates || airCands || [])[0]
		R.action(g, ROLE.ALLIES, 'use_armed_offer', { card: cardA, space: cand })
	}
	console.log('  后 armed=' + (g.armed_offers || []).length + ' 苏空军数=' + Object.keys(g.piece_type).filter(id => g.piece_type[id] === 'air' && g.piece_nation[id] === '苏联').length)
	ok('★★ C1 设计局应用后窗口关闭', !buroWin(g))
	ok('★★ C2 补机后德国国家技能窗口仍在', !!g.national_skill_offer, J(g.national_skill_offer))
	ok('C3 active 回 Axis', g.active === 'Axis', g.active)
}

/* ===== D. 边界：苏联手里没有 17811 → 不开窗，但德国技能正常 ===== */
console.log('\n=== D. 边界：无 17811 → 不开窗、德国技能照常（回归）===')
{
	const g = setup()
	const ua = UA()
	put(g, 'su_army', '苏联', 'army', ua)
	put(g, 'su_air', '苏联', 'air', ua)
	g.hands['苏联'] = []
	g.hands['德国'] = ['15232', '15244']
	elimArmyWithAir(g)
	ok('★★ D1 无卡 → 不开设计局窗口', !buroWin(g))
	ok('D2 德国国家技能仍正常弹出', !!g.national_skill_offer)
	ok('D3 陆军+空军都被消灭', armyIn(g, ua).length === 0 && airIn(g, ua).length === 0)
}

/* ===== E. 静态守卫：改动点确为 remove_air_with_piece_removed ===== */
console.log('\n=== E. 静态守卫 ===')
{
	ok('★★ E1 eliminate_piece 里 killedAirs 改走 remove_air_with_piece_removed',
		/for \(const air of killedAirs\) remove_air_with_piece_removed\(game, air, space, nation\)/.test(RULES_SRC))
	ok('E2 17811 仍是 watch:true 的 piece_removed 增强卡',
		/when: 'piece_removed', actor: '苏联', watch: true/.test(RULES_SRC))
}

console.log('\n' + (fail === 0 ? 'ALL PASS（' + pass + ' 项）' : fail + ' FAIL / ' + pass + ' PASS'))
process.exitCode = fail ? 1 : 0
