/*
 * IT-P3 意大利前奏 11302 反共产国际协定（单段双效果）
 *   [紧张度+1] 苏联损耗4张前奏牌，意大利获得1分。
 * 与 18408 天津事变 seg1 同构，+1 分作为收益放进同一段 effect 数组。
 * 真实引擎路径：rules.setup(20261127,'Episode 2',...) + rules.action(...)。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const EFFECTS = require(path.join(__dirname, '..', 'prelude', 'cards.js')).EFFECTS

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const IT = '意大利'
const SU = '苏联'

function fresh(hand) {
	let g = rules.setup(20261127, 'Episode 2', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = IT
	g.prelude.turn_phase = 'action'
	g.prelude.hands[IT] = hand || ['11302']
	g.current_nation = IT
	g.active = 'Axis'
	return g
}

ln('=== 0) EFFECTS 结构与进前奏牌堆 ===')
{
	const g = fresh()
	const itAll = (g.prelude.decks[IT] || []).concat(g.prelude.hands[IT] || []).map(String)
	ok(!!EFFECTS['11302'], '11302 有 DSL 条目')
	ok(EFFECTS['11302'].seg1 && !EFFECTS['11302'].seg2, '11302 单段（无 seg2）')
	ok(itAll.indexOf('11302') >= 0, '11302 自动进意大利前奏牌堆')
	const eff = EFFECTS['11302'].seg1.effect
	ok(eff.length === 2 && eff[0].op === 'attrition_prelude' &&
		eff[0].n === 4 && eff[0].targets[0] === SU &&
		eff[1].op === 'score' && eff[1].n === 1, 'effect = 苏联损耗4张 + 意大利得1分')
}

ln('')
ln('=== 1) 完整结算 ===')
{
	let g = fresh(['11302'])
	const t0 = g.prelude.tension
	const suDeck0 = (g.prelude.decks[SU] || []).length
	const suDisc0 = (g.prelude.discard[SU] || []).length
	const s0 = g.score.axis || 0
	ln('   打出前：tension=' + t0 + '  苏联前奏牌堆=' + suDeck0 +
		'  苏联前奏弃牌=' + suDisc0 + '  轴心分=' + s0)

	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11302' })
	ok(g.prelude.tension === t0 + 1, '紧张度 +1')
	ok((g.prelude.decks[SU] || []).length === suDeck0 - 4, '苏联前奏牌堆 -4')
	ok((g.prelude.discard[SU] || []).length === suDisc0 + 4, '苏联前奏弃牌堆 +4')
	ok((g.score.axis || 0) === s0 + 1, '意大利（轴心）获得 1 分')
	ok(!g.prelude.pending, '无 seg2 / 无挂起询问')
	ok(g.prelude.resolving && g.prelude.resolving.stage === 'settled', '单段直接停在 settled')
	const logs = g.log.filter(x => String(x).indexOf('【前奏】') === 0)
	ok(logs.some(x => String(x).indexOf(SU + ' 损耗 4 张前奏牌') >= 0), '日志记录苏联损耗 4 张')
	logs.slice(-5).forEach(x => ln('   ' + x))
}

ln('')
ln('=== 2) 苏联前奏牌堆不足 4 张：按实际张数损耗不报错 ===')
{
	let g = fresh(['11302'])
	g.prelude.decks[SU] = ['18000', '18001']
	const suDisc0 = (g.prelude.discard[SU] || []).length
	const s0 = g.score.axis || 0
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '11302' })
	ok((g.prelude.decks[SU] || []).length === 0, '苏联牌堆清空')
	ok((g.prelude.discard[SU] || []).length === suDisc0 + 2, '只损耗实际 2 张')
	ok((g.score.axis || 0) === s0 + 1, '得分照常 +1')
	const logs = g.log.filter(x => String(x).indexOf('【前奏】') === 0)
	ok(logs.some(x => String(x).indexOf('苏联 损耗 2 张前奏牌') >= 0), '日志如实记损耗 2 张')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
