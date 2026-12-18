/* B79 · 17729 卡佩里尼：候选池排除自身
 * 规则：抽牌候选池排除面 id 17729（实例 id 17729#N 经 inst_card_id 归一）。
 *       等价于"抽到就重抽"，但不会死循环；候选池空则按 empty 跳过该国。
 * 用法：node tools/_test_B79_italy_chain_skip_self.js
 *
 * 确定性做法：直接构造 delegate（照抄 17729 run 的形状），调 _internal.advance_italy_chain，
 * 不 mock Math.random —— 靠"候选池只剩一张牌"让随机结果唯一。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'server-official', 'public', 'quartermaster-sub-wars', 'rules.js'))
const I = rules._internal

let fail = 0
function ok(label, cond, extra) {
	console.log((cond ? '  PASS  ' : '  FAIL  ') + label + (extra ? '  | ' + extra : ''))
	if (!cond) fail++
}
function face(cid) { return String(I.inst_card_id ? I.inst_card_id(cid) : String(cid).split('#')[0]) }
function chainGame() {
	const g = rules.setup(20260922, 'Standard', {})
	g.discard = g.discard || {}
	g.hands = g.hands || {}
	g.active = 'Axis'
	g.current_nation = '德国'
	g.turn_phase = 'play'
	g.delegate = {
		mode: 'order', card_id: '17729#1', chain: 'italy',
		order: ['德国', '意大利', '日本'], step: 0,
		pickedNation: null, pickedCard: null, sub: null, results: [],
		return_nation: '意大利', return_active: 'Axis',
	}
	return g
}

console.log('=== 1. 弃牌堆含卡佩里尼时，候选池排除自身 ===')
{
	const g = chainGame()
	g.discard['德国'] = ['17729#1']                 // 只有自身 → 跳过德国
	g.discard['意大利'] = ['17729#1', '10200#1']    // 排除自身后只剩 10200#1
	g.discard['日本'] = ['17729#2', '10400#1']
	I.advance_italy_chain(g)
	const ch = g.delegate
	ok('[1] 德国被跳过（候选池只剩卡佩里尼）',
		ch.results[0] && ch.results[0].nation === '德国' && ch.results[0].choice === 'empty',
		JSON.stringify(ch.results[0]))
	ok('[2] 轮到意大利抽牌', ch.pickedNation === '意大利', 'pickedNation=' + ch.pickedNation)
	ok('[3] ★★ 意大利抽到的不是卡佩里尼', face(ch.pickedCard) !== '17729', 'pickedCard=' + ch.pickedCard)
	ok('[4] 意大利抽到唯一非自身候选 10200#1', ch.pickedCard === '10200#1', 'pickedCard=' + ch.pickedCard)
}

console.log('\n=== 2. 继续处置到日本，候选池同样排除自身，链正常归还 ===')
{
	const g = chainGame()
	g.discard['德国'] = ['17729#1']
	g.discard['意大利'] = ['17729#1', '10200#1']
	g.discard['日本'] = ['17729#2', '10400#1']
	I.advance_italy_chain(g)
	// 意大利选择 decktop（无需地图，最省事），推进到日本
	rules.action(g, 'Axis', 'resolve_italy_chain', { choice: 'decktop' })
	const ch = g.delegate
	ok('[1] 推进到日本抽牌', ch && ch.pickedNation === '日本', 'pickedNation=' + (ch && ch.pickedNation))
	ok('[2] ★★ 日本抽到的不是卡佩里尼', ch && face(ch.pickedCard) !== '17729', 'pickedCard=' + (ch && ch.pickedCard))
	ok('[3] 日本抽到唯一非自身候选 10400#1', ch && ch.pickedCard === '10400#1', 'pickedCard=' + (ch && ch.pickedCard))
	rules.action(g, 'Axis', 'resolve_italy_chain', { choice: 'discard' })
	ok('[4] 链结束 delegate 清空', g.delegate === null, 'delegate=' + JSON.stringify(g.delegate))
	ok('[5] 控制权归还意大利', g.current_nation === '意大利', 'cur=' + g.current_nation)
}

console.log('\n=== 3. 所有国家弃牌堆都只有卡佩里尼 → 全跳过，无重打 ===')
{
	const g = chainGame()
	g.discard['德国'] = ['17729#1']
	g.discard['意大利'] = ['17729#2']
	g.discard['日本'] = ['17729#3']
	I.advance_italy_chain(g)
	ok('[1] 链结束 delegate 清空', g.delegate === null, 'delegate=' + JSON.stringify(g.delegate))
	ok('[2] 控制权归还意大利', g.current_nation === '意大利', 'cur=' + g.current_nation)
	ok('[3] 无重打信号 italy_chain_armed 为空', !g.italy_chain_armed, 'armed=' + JSON.stringify(g.italy_chain_armed))
	const log = (g.log || []).join('\n')
	ok('[4] 日志无"回到手牌/额外打出"等重打痕迹', !/回到手牌|免费打出/.test(log), '')
}

console.log('\n' + (fail === 0 ? 'ALL PASS' : (fail + ' FAIL')))
process.exitCode = fail ? 1 : 0
