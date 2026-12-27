/*
 * 前奏 seg2 发动询问：除卡名外显示第二段效果文本。
 * 覆盖：所有带 seg2 的卡都有非空第二段文本、7 张特殊覆盖卡、真实 endSeg1 → view.pending.choice、
 *       普通 choice 不被误加 seg2Text、客户端/版本串静态守卫。
 */
const path = require('path')
const fs = require('fs')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const { EFFECTS } = require(path.join(__dirname, '..', 'prelude', 'cards.js'))
const { seg2TextOf } = require(path.join(__dirname, '..', 'prelude', 'view.js'))
const { CARD_BY_ID } = require(path.join(__dirname, '..', 'cards.js'))

let pass = 0, fail = 0
function ok(c, name, extra) {
	if (c) { pass++; console.log('   PASS  ' + name) }
	else { fail++; console.log('   FAIL  ' + name + (extra ? '  | ' + extra : '')) }
}
function fresh(nation, hand) {
	const side = nation === '英国' ? 'Allies' : (nation === '日本' ? 'Axis' : 'Axis')
	let g = rules.setup(20261127, 'Episode 2', { preludeOnly: nation })
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.prelude.current_nation = nation
	g.prelude.turn_phase = 'action'
	g.prelude.hands[nation] = hand.slice()
	g.current_nation = nation
	g.active = side
	return g
}

console.log('=== 1) 全部 seg2 卡都有第二段文本 ===')
{
	const ids = Object.keys(EFFECTS).filter(id => EFFECTS[id].seg2)
	ok(ids.length === 44, 'seg2 卡数量 = 44', 'actual=' + ids.length)
	const bad = ids.filter(id => !seg2TextOf(id))
	ok(bad.length === 0, '44 张 seg2 卡 seg2TextOf 均非空', JSON.stringify(bad))
	const notInFace = ids.filter(id => {
		const faceText = (CARD_BY_ID[id] && CARD_BY_ID[id].text) || ''
		return faceText.indexOf(seg2TextOf(id)) < 0
	})
	ok(notInFace.length === 0, '第二段文本均能在卡面原文中找到（显式覆盖未偏离卡面）', JSON.stringify(notInFace))

	ok(seg2TextOf('18301') === '[失去2分] 执行1个前奏行动阶段。', '18301 第二段文本', seg2TextOf('18301'))
	ok(seg2TextOf('18306') === '[失去2分] 打出前奏牌堆顶的牌。', '18306 第二段文本', seg2TextOf('18306'))
	ok(seg2TextOf('18404').indexOf('打出1张[响应卡]。') >= 0 &&
		seg2TextOf('18404').indexOf('摸1张牌。') >= 0,
		'18404 多句第二段完整保留', seg2TextOf('18404'))
	const overrides = {
		'11306': '[除非美国弃置1张手牌] 获得3分。',
		'11307': '[若之前或此次未打出] 苏联损耗3张前奏牌。',
		'17201': '[除非任一敌方国家弃置1张手牌] 美国结束中立。',
		'17206': '[弃置1张手牌] 检视前奏牌堆，选择并打出1张[大萧条]。',
		'18008': '[若之前或此次未打出] 意大利损耗3张前奏牌。',
		'18011': '[弃置1张手牌] <中国西部>成为对中国的补给点。',
		'18406': '[否则弃置1张手牌] 增加1支陆军后备。',
	}
	for (const id of Object.keys(overrides)) {
		ok(seg2TextOf(id) === overrides[id], id + ' 覆盖文本正确', seg2TextOf(id))
	}
}

console.log('')
console.log('=== 2) 真实 endSeg1 → view.pending.choice 带第二段效果 ===')
{
	let g = fresh('英国', ['18301', '18304'])
	g = rules.action(g, 'Allies', 'prelude_play_hand', { card: '18301' })
	ok(!!g.prelude.resolving && g.prelude.resolving.stage === 'seg1_done', '18301 第一段完成后停在 seg1_done')
	g = rules.action(g, 'Allies', 'prelude_end_seg1', {})
	const v = rules.view(g, 'Allies')
	const pd = v.prelude && v.prelude.pending
	ok(!!pd && pd.kind === 'choice', '弹出 choice 询问')
	ok(pd && pd.cardId === '18301', 'pending.cardId = 18301', JSON.stringify(pd))
	ok(pd && pd.name === '不信任动议案', '保留卡名', pd && pd.name)
	ok(pd && pd.seg2Ask === true, 'seg2Ask = true')
	ok(pd && pd.seg2Text === '[失去2分] 执行1个前奏行动阶段。', 'seg2Text 为第二段效果', pd && pd.seg2Text)
	ok(pd && Array.isArray(pd.options) &&
		pd.options.some(o => o.key === 'yes' && o.label === '执行第二段' && o.enabled) &&
		pd.options.some(o => o.key === 'no' && o.label === '跳过'),
		'选项仍为执行第二段 / 跳过')
	ok(v.actions && v.actions.prelude_choose_option === 1, '白名单仍放行 prelude_choose_option')
}

console.log('')
console.log('=== 3) 普通 choice 不附带 seg2Text ===')
{
	let g = fresh('日本', ['18403'])
	g = rules.action(g, 'Axis', 'prelude_play_hand', { card: '18403' })
	const v = rules.view(g, 'Axis')
	const pd = v.prelude && v.prelude.pending
	ok(!!pd && pd.kind === 'choice', '18403 弹出普通 choice')
	ok(pd && pd.seg2Ask == null, '普通 choice 无 seg2Ask')
	ok(pd && !Object.prototype.hasOwnProperty.call(pd, 'seg2Text'), '普通 choice 无 seg2Text 字段', JSON.stringify(pd))
}

console.log('')
console.log('=== 4) 客户端与版本串静态守卫 ===')
{
	const mod = path.join(__dirname, '..')
	const playJs = fs.readFileSync(path.join(mod, 'play.js'), 'utf8')
	const playHtml = fs.readFileSync(path.join(mod, 'play.html'), 'utf8')
	ok(playJs.indexOf('pd.seg2Text') >= 0 && playJs.indexOf('第二段效果：') >= 0,
		'play.js 渲染第二段效果文本')
	const vm = playHtml.match(/play\.js\?v=([0-9a-z]+)/)
	ok(!!vm && /^20\d{6}[a-z]$/.test(vm[1]),
		'play.html 版本串格式正确', vm && vm[1])
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
