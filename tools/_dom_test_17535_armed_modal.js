/*
 * 17535 租借法案真实重打（B 续）：接手态选牌 modal 不得重弹。
 *
 * 复现的玩家现象：接手一张牌后 modal 在每次 view 更新时重新出现并被再次点击，
 * 服务端收到多条 resolve_us_lend_lease_play，日志刷「已在真实出牌流程中」。
 *
 * 断言：
 *   A 接手态 #lend_lease_modal 保持 hide、modal-box 清空、无原手牌卡片
 *   B on_update 不派发 resolve_us_lend_lease_play（真实出牌由 update_lend_lease_armed 接手）
 *   C 接手信号清空、step=done 后「结束委托（归还美国）」按钮仍正常出现
 */
const path = require('path')
const fs = require('fs')
const ROOT = path.join(__dirname, '..')
const MOD = path.join(ROOT, 'server-official', 'public', 'quartermaster-sub-wars')
const R = require(path.join(MOD, 'rules.js'))

let JSDOM
try { ({ JSDOM } = require(path.join(ROOT, 'node_modules', 'jsdom'))) }
catch (e) {
	try { ({ JSDOM } = require(path.join(ROOT, 'server-official', 'node_modules', 'jsdom'))) }
	catch (e2) { console.log('⚠ 需要 jsdom'); process.exit(2) }
}

let pass = 0, fail = 0
const ok = (m, c, extra) => {
	if (c) { pass++; console.log('  ✓ ' + m) }
	else { fail++; console.log('  ✗ ' + m + (extra !== undefined ? '  | ' + JSON.stringify(extra) : '')) }
}

/* 用真实 action 走到「已接手、尚未真实打出」的状态，再取服务端 view */
function armedGame() {
	const g = R.setup(20261219, 'Standard', {})
	g.opening = null
	if (!g.hands) g.hands = {}
	if (!g.discard) g.discard = {}
	g.active = 'Allies'
	R._internal.set_skip_turn_guard(true)
	g.current_nation = '美国'
	g.turn_phase = 'play'
	g.hands['美国'] = ['17535#1']
	g.hands['英国'] = ['15328#1', '15333#1']
	R.action(g, 'Allies', 'play_card', { card: '17535#1' })
	R.action(g, 'Allies', 'resolve_us_lend_lease_select', { nation: '英国' })
	R.action(g, 'Allies', 'resolve_us_lend_lease_play', { card: '15328#1', nation: '英国' })
	return g
}

function mount(v) {
	const dom = new JSDOM(fs.readFileSync(path.join(MOD, 'play.html'), 'utf8'), {
		runScripts: 'dangerously',
		url: 'http://localhost/quartermaster-sub-wars/play.html',
		pretendToBeVisual: true,
		beforeParse(win) {
			Object.defineProperty(win, 'innerWidth', { value: 1400, configurable: true })
			win.player = 'Allies'
			win.me = null
			win.players = []
			win.game_id = 17
			win.view = null
			win.sent = []
			win.queries = []
			win.send_action = (a, arg) => { win.sent.push({ a, arg }) }
			win.send_query = (q, arg) => { win.queries.push({ q, arg }) }
			win.send_chat = () => {}
			win.update_log = () => {}
			win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} })
		},
	})
	const win = dom.window
	const inject = src => {
		const s = win.document.createElement('script')
		s.textContent = fs.readFileSync(path.join(MOD, src), 'utf8')
		win.document.body.appendChild(s)
	}
	inject('data.js')
	inject('layout.js')
	inject('play.js')
	return win
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

;(async () => {
	const g = armedGame()
	const view = R.view(g, 'Allies')
	console.log('盘面: armed=' + JSON.stringify(view.us_lend_lease.lend_lease_armed) +
		' | step=' + view.us_lend_lease.step)

	const win = mount(view)
	await sleep(200)
	win.view = view
	win.sent = []
	win.queries = []
	win.on_update()
	await sleep(250)

	const modal = win.document.getElementById('lend_lease_modal')
	const box = modal && modal.querySelector('.modal-box')
	const modalText = (modal && modal.textContent) || ''

	console.log('\n=== A. 接手态 modal 必须隐藏 ===')
	ok('★★ lend_lease_modal 带 hide', !!modal && modal.classList.contains('hide'),
		modal && modal.className)
	ok('★★ modal-box 已清空', !!box && box.innerHTML === '', box && box.innerHTML.slice(0, 120))
	ok('★★ 不再显示原手牌《破译恩尼格码》', !/破译恩尼格码/.test(modalText), modalText.slice(0, 120))

	console.log('\n=== B. 不得重复派发 resolve_us_lend_lease_play ===')
	const dup = win.sent.filter(x => x.a === 'resolve_us_lend_lease_play')
	ok('★★ 未派发 resolve_us_lend_lease_play', dup.length === 0, JSON.stringify(win.sent))
	ok('由 update_lend_lease_armed 走真实出牌（query event_targets）',
		win.queries.some(x => x.q === 'event_targets'), JSON.stringify(win.queries))

	console.log('\n=== C. 结算后「结束委托」仍可点 ===')
	const doneView = JSON.parse(JSON.stringify(view))
	doneView.us_lend_lease.lend_lease_armed = null
	doneView.us_lend_lease.step = 'done'
	doneView.us_lend_lease.can_finish = true
	win.view = doneView
	win.on_update()
	await sleep(200)
	const finishBtn = [...win.document.querySelectorAll('button')]
		.find(b => /结束委托/.test(b.textContent || ''))
	ok('★★ 「结束委托（归还美国）」按钮出现', !!finishBtn)
	ok('结算态 modal 取消 hide', !!modal && !modal.classList.contains('hide'), modal && modal.className)
	ok('结算态 modal 走 pass-through（可点桌面状态卡）',
		!!modal && modal.classList.contains('pass-through'), modal && modal.className)

	console.log('\n' + (fail === 0 ? 'ALL PASS（' + pass + ' 项）' : fail + ' FAIL / ' + pass + ' PASS'))
	process.exitCode = fail ? 1 : 0
})()
