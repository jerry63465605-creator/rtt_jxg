/*
 * DOM 回归：前奏结束 → 正式局面板切换（无需手动刷新）
 *
 * 复现路径：前奏 settled 状态（#prelude_resolve_box 可见）→ 执行结束动作触发 endPrelude →
 * 同一个页面 on_update 切到正式局 view：
 *   1) #prelude_resolve_box / #prelude_peek_modal / #prelude_deck_list 必须隐藏；
 *   2) 前奏紧张度 / 手牌区 / 前奏牌库按钮隐藏；
 *   3) 正式阶段面板（phase_nation/name/step + 正式手牌）正常出现；
 *   4) Standard 局（view.prelude=null）调用 on_update 不报错。
 */
const path = require('path')
const fs = require('fs')
const ROOT = path.join(__dirname, '..')
const MOD = path.join(ROOT, 'server-official', 'public', 'quartermaster-sub-wars')
const R = require(path.join(MOD, 'rules.js'))

let JSDOM
try { ({ JSDOM } = require('jsdom')) } catch (e) { console.log('需要 jsdom'); process.exit(2) }

let pass = 0, fail = 0
const ok = (c, name, extra) => { if (c) { pass++; console.log('  ✓ ' + name) } else { fail++; console.log('  ✗ ' + name + (extra ? '  | ' + extra : '')) } }

/* 真实前奏局：打出无第二段牌 → settled；随后把紧张度推到上限并推进 → endPrelude */
let g = R.setup(20261127, 'Episode 2', { preludeOnly: '英国' })
for (let k = 0; k < 6; k++) {
	const n = g.current_nation
	g = R.action(g, g.active, 'opening_discard', { cards: (g.hands[n] || []).slice(0, 3) })
}
g.prelude.current_nation = '英国'
g.prelude.turn_phase = 'action'
g.prelude.hands['英国'] = ['18304']
g.current_nation = '英国'
g.active = 'Allies'
g = R.action(g, 'Allies', 'prelude_play_hand', { card: '18304' })
const vBefore = R.view(g, 'Allies')
ok(g.prelude.active === true && g.prelude.resolving && g.prelude.resolving.stage === 'settled',
	'准备：前奏处于 settled 状态')
g.prelude.tension = 10
g = R.action(g, 'Allies', 'prelude_advance_phase', {})
const vAfter = R.view(g, 'Allies')
ok(g.prelude.active === false && g.prelude.ended === true, '引擎：endPrelude 已结束前奏')
ok(vAfter.prelude && vAfter.prelude.active === false && vAfter.prelude.ended === true,
	'view：prelude.active=false / ended=true')
ok(vAfter.prelude && vAfter.prelude.currentNation === '英国', 'view：正式局从首个国家重新开始')
ok(vAfter.turn_phase === 'resource', 'view：正式局阶段 resource', vAfter.turn_phase)

const dom = new JSDOM(fs.readFileSync(path.join(MOD, 'play.html'), 'utf8'), {
	runScripts: 'dangerously',
	url: 'http://localhost/quartermaster-sub-wars/play.html',
	pretendToBeVisual: true,
	beforeParse(win) {
		Object.defineProperty(win, 'innerWidth', { value: 1400, configurable: true })
		win.player = 'Allies'; win.me = null; win.players = []; win.game_id = 0; win.view = null
		win.sent = []
		win.send_action = (a, arg) => { win.sent.push({ a, arg }) }
		win.send_query = () => {}; win.send_chat = () => {}
		win.update_log = () => {}
		win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} })
	},
})
const win = dom.window
const inject = c => { const s = win.document.createElement('script'); s.textContent = c; win.document.body.appendChild(s) }
inject(fs.readFileSync(path.join(MOD, 'data.js'), 'utf8'))
inject(fs.readFileSync(path.join(MOD, 'layout.js'), 'utf8'))
inject(fs.readFileSync(path.join(MOD, 'play.js'), 'utf8'))

const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
	try {
		await sleep(350)
		const doc = win.document

		/* A. 先渲染前奏 settled 视图 */
		win.view = vBefore
		win.on_update()
		await sleep(60)
		ok(!doc.getElementById('prelude_resolve_box').classList.contains('hide'),
			'前奏 settled 时 #prelude_resolve_box 可见')
		ok(/前奏/.test(doc.getElementById('phase_name').textContent || ''),
			'前奏阶段面板显示前奏阶段', doc.getElementById('phase_name').textContent)

		/* 模拟前奏过程中可能残留的其它前奏 UI */
		doc.getElementById('prelude_peek_modal').classList.remove('hide')
		doc.getElementById('prelude_deck_list').classList.remove('hide')
		if (typeof win.claim_ask_box === 'function' && typeof win.render_ask_box === 'function') {
			win.claim_ask_box('prelude_choice')
			win.render_ask_box('前奏询问', '测试', [])
		}

		/* B. 同一页面直接切到 endPrelude 后的正式局视图（模拟服务端 state 推送，不刷新） */
		win.view = vAfter
		win.on_update()
		await sleep(80)

		ok(doc.getElementById('prelude_resolve_box').classList.contains('hide'),
			'★ 前奏结束后 #prelude_resolve_box 自动隐藏（不刷新）',
			doc.getElementById('prelude_resolve_box').className)
		ok(doc.getElementById('prelude_peek_modal').classList.contains('hide'),
			'★ 前奏结束后 #prelude_peek_modal 自动隐藏')
		ok(doc.getElementById('prelude_deck_list').classList.contains('hide'),
			'★ 前奏结束后 #prelude_deck_list 自动隐藏')
		ok(doc.getElementById('prelude_tension').classList.contains('hide'),
			'前奏紧张度隐藏')
		ok(doc.getElementById('prelude_deck_toggle').classList.contains('hide'),
			'前奏牌库按钮隐藏')
		ok(doc.getElementById('prelude_hand_row').style.display === 'none',
			'前奏手牌行隐藏')
		ok(!doc.getElementById('ask_box') || doc.getElementById('ask_box').classList.contains('hide') ||
			!doc.getElementById('ask_box').textContent.includes('前奏询问'),
			'前奏占用的询问框已清理', doc.getElementById('ask_box') && doc.getElementById('ask_box').className)

		ok(doc.getElementById('phase_nation').textContent === '德国',
			'正式阶段面板国家 = 德国', doc.getElementById('phase_nation').textContent)
		ok(doc.getElementById('phase_name').textContent === '资源再分配',
			'正式阶段面板阶段 = 资源再分配', doc.getElementById('phase_name').textContent)
		ok(doc.getElementById('phase_step').textContent === '1/7',
			'正式阶段步数 = 1/7', doc.getElementById('phase_step').textContent)
		ok(doc.getElementById('phase_track').textContent.includes('1234567'),
			'正式 7 阶段进度条已渲染', doc.getElementById('phase_track').textContent)
		ok(doc.querySelectorAll('#hand_cards .card').length > 0,
			'正式手牌已渲染', String(doc.querySelectorAll('#hand_cards .card').length))

		/* 旧前奏按钮所在容器必须不在可见状态（即使元素还存在） */
		const oldBtn = doc.getElementById('btn_prelude_end_seg1')
		ok(!oldBtn || oldBtn.offsetParent === null || doc.getElementById('prelude_resolve_box').classList.contains('hide'),
			'旧“进入卡牌阶段”按钮不可见')

		/* C. Standard 局对照：view.prelude = null 时 on_update 不报错 */
		const gStd = R.setup(20261227, 'Standard', {})
		const vStd = R.view(gStd, 'Allies')
		ok(vStd.prelude == null, 'Standard view.prelude = null')
		let threw = null
		try { win.view = vStd; win.on_update(); await sleep(50) } catch (e) { threw = e }
		ok(!threw, 'Standard 局 on_update 不抛错', threw && threw.message)
		ok(doc.getElementById('prelude_resolve_box').classList.contains('hide'),
			'Standard 局不显示前奏分步框')

		/* D. 静态守卫：版本串与清理点 */
		const playJs = fs.readFileSync(path.join(MOD, 'play.js'), 'utf8')
		const playHtml = fs.readFileSync(path.join(MOD, 'play.html'), 'utf8')
		ok(/prelude_resolve_box/.test(playJs) && /prelude_resolve_box[\s\S]{0,80}classList\.add\('hide'\)/.test(playJs),
			'play.js 在非前奏分支隐藏 prelude_resolve_box')
		ok(playHtml.includes('play.js?v=20261227b'), 'play.html 版本串 = 20261227b')
	} catch (e) {
		fail++
		console.log('  ✗ 未捕获异常：' + (e && e.stack || e))
	}

	console.log('')
	console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
	process.exit(fail ? 1 : 0)
})()
