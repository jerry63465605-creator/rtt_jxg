"use strict"
/*
 * B9 真实测试：三层拦截链中英国 15352 布莱切利园拦截，代价必须弃【英国】手牌。
 * 玩家报障：应弃 1 英国手牌，实际弃了 1 美国手牌导致卡死。
 *
 * 断言分层：
 *   S 服务端（引擎归属口径，本就正确，作对照锁定不回归）
 *     S1 三层链能搭起：游骑兵触发 -> 意大利16700拦 -> 英国15352窗
 *     S2 drop=英国牌 -> 英国手牌被弃、链正常收尾、无残留挂起
 *     S3 drop=美国牌（错误归属）-> 服务端拒绝（证明 bug 根因在客户端选牌来源）
 *   C 客户端（DOM，修复点：update_echo_discard_box 按窗口 nation 取手牌）
 *     C1 ★★ 弃牌框列出的是【英国】手牌，不是美国手牌
 *     C2 ★★ 框里能选中英国牌并派发有效 drop；服务端接受同一提交
 */
const path = require('path')
const ROOT = path.join(__dirname, '..')
const MOD = path.join(ROOT, 'server-official', 'public', 'quartermaster-sub-wars')
const R = require(path.join(MOD, 'rules.js'))
const I = R._internal
const d = I.data
const CARD_BY_ID = require(path.join(MOD, 'cards.js')).CARD_BY_ID
const faceOf = x => String(x).split('#')[0]
const inDisc = (g, n, c) => (g.discard[n] || []).indexOf(c) >= 0
const inHand = (g, n, c) => (g.hands[n] || []).indexOf(c) >= 0

let pass = 0, fail = 0
const ok = (m, c, extra) => {
	if (c) { pass++; console.log('  ✓ ' + m) }
	else { fail++; console.log('  ✗ ' + m + (extra !== undefined ? '  | ' + extra : '')) }
}

/* 搭三层链，停在【英国 15352 拦截窗】打开、等待英国弃牌表态的时刻 */
function buildChain() {
	const g = R.setup(91217)
	g.opening = null
	I.refresh(g)
	R.action(g, 'Allies', 'debug_set_phase', { nation: '美国', phase: 'play' })
	R.action(g, 'Allies', 'debug_add_card', { face: '17511', nation: '美国', dest: 'hand' })
	R.action(g, 'Allies', 'debug_add_card', { face: '15341', nation: '美国', dest: 'hand' })
	R.action(g, 'Axis', 'debug_add_card', { face: '16700', nation: '意大利', dest: 'hand' })
	R.action(g, 'Axis', 'debug_add_card', { face: '15341', nation: '意大利', dest: 'hand' })
	R.action(g, 'Allies', 'debug_add_card', { face: '15352', nation: '英国', dest: 'hand' })
	R.action(g, 'Allies', 'debug_add_card', { face: '15341', nation: '英国', dest: 'hand' })
	R.action(g, 'Axis', 'debug_place', { piece: 'de_b9', nation: '德国', type: 'army', space: d.id_of('加拿大') })
	I.refresh(g)
	I.offer_armed_effects(g, 'after_deploy_air', { nation: '美国', space: d.id_of('美国') })
	const ranger = (g.hands['美国'] || []).find(c => faceOf(c) === '17511')
	R.action(g, 'Allies', 'use_armed_offer', { card: ranger })          // 触发游骑兵 -> 意大利窗
	const lion = (g.hands['意大利'] || []).find(c => faceOf(c) === '16700')
	R.action(g, 'Axis', 'use_armed_offer', { card: lion })              // 意大利拦 -> 英国窗
	I.refresh(g)
	return g
}

console.log('\n=== S1 三层链搭起 ===')
const g1 = buildChain()
const ao = R.view(g1, 'Allies').armed_offer
ok('英国 15352 拦截窗打开', !!(ao && ao.nation === '英国' && (ao.cards || []).some(c => faceOf(c.card) === '15352')),
	JSON.stringify(ao && { nation: ao.nation, cards: (ao.cards || []).map(c => faceOf(c.card)) }))
const vAllies = R.view(g1, 'Allies')
ok('复现前置：my_nation 仍是美国（客户端旧写法会列美国手牌）', vAllies.my_nation === '美国', vAllies.my_nation)
ok('服务端已下发英国手牌牌面（同阵营互见，修复可用同源数据）',
	!!(vAllies.hands['英国'] || {}).cards && (vAllies.hands['英国'].cards || []).length >= 2,
	JSON.stringify((vAllies.hands['英国'] || {}).cards || []).slice(0, 120))

console.log('\n=== S2 服务端：drop=英国牌 -> 正常收尾 ===')
{
	const g = buildChain()
	const lionBefore = (g.hands['意大利'] || []).find(c => faceOf(c) === '16700')
	const ukPay = (g.hands['英国'] || []).find(c => faceOf(c) !== '15352')
	const n0 = g.log.length
	R.action(g, 'Allies', 'use_armed_offer', { card: (g.hands['英国'] || []).find(c => faceOf(c) === '15352'), drop: [ukPay] })
	I.refresh(g)
	const lg = (g.log || []).slice(n0).join(' | ')
	ok('英国代价牌进英国弃牌堆', inDisc(g, '英国', ukPay), JSON.stringify(g.discard['英国']))
	ok('15352 自身进英国弃牌堆', (g.discard['英国'] || []).some(c => faceOf(c) === '15352'),
		JSON.stringify(g.discard['英国']))
	ok('意大利 16700 被反制进弃牌堆', !inHand(g, '意大利', lionBefore) && inDisc(g, '意大利', lionBefore), JSON.stringify(g.discard['意大利']))
	ok('美国手牌未被误弃', !inDisc(g, '美国', (g.hands['美国'] || []).find(c => faceOf(c) === '15341') || 'x'), JSON.stringify(g.discard['美国']))
	ok('链收尾：无残留 pending_armed_use', !g.pending_armed_use)
	ok('游骑兵续跑停在 need:piece（可选部队）', (g.armed_offers || []).some(w => w.pending && w.pending.need === 'piece'),
		JSON.stringify((g.armed_offers || []).map(w => w.pending && w.pending.need)))
	console.log('  log: ' + lg.slice(0, 220))
}

console.log('\n=== S3 服务端对照：drop=美国牌 -> 被拒（证明根因在客户端选牌来源）===')
{
	const g = buildChain()
	const ukCard = (g.hands['英国'] || []).find(c => faceOf(c) === '15352')
	const usPay = (g.hands['美国'] || []).find(c => faceOf(c) === '15341')
	const n0 = g.log.length
	R.action(g, 'Allies', 'use_armed_offer', { card: ukCard, drop: [usPay] })
	// eslint-disable-next-line no-unused-vars
	const lg = (g.log || []).slice(n0).join(' | ')
	ok('错误 drop（美国牌）被服务端拒绝', lg.indexOf('需先选择') >= 0, lg.slice(0, 200))
	ok('英国 15352 仍在手牌（未结算）', inHand(g, '英国', ukCard), JSON.stringify(g.hands['英国']))
}

/* ---------- 客户端 DOM：验证修复点 ---------- */
let JSDOM
try { ({ JSDOM } = require('jsdom')) } catch (e) { console.log('⚠ 需要 jsdom'); process.exit(2) }
const fs = require('fs')

console.log('\n=== C 客户端弃牌框（DOM）===')
;(async () => {
	const g = buildChain()
	const view = R.view(g, 'Allies')
	const dom = new JSDOM(fs.readFileSync(path.join(MOD, 'play.html'), 'utf8'), {
		runScripts: 'dangerously', url: 'http://localhost/quartermaster-sub-wars/play.html', pretendToBeVisual: true,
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
	await sleep(250)
	win.view = view
	win.on_update()
	await sleep(200)
	const doc = win.document

	/* 点拦截按钮「打出《布莱切利园》（弃 1 张）」 */
	const btn = [...doc.querySelectorAll('button')].find(b => /布莱切利园/.test(b.textContent || ''))
	ok('C0 拦截按钮存在', !!btn, btn ? btn.textContent : (doc.body.textContent || '').slice(0, 100))
	if (btn) { btn.click(); await sleep(150) }

	const modal = doc.getElementById('echo_discard_modal')
	ok('C1a 弃牌框打开', !!modal && !modal.classList.contains('hide'), modal && modal.className)
	/* 框里候选卡是 div.card，卡名在 title（图片卡无 textContent） */
	const grid = doc.getElementById('echo_discard_grid')
	const cardEls = grid ? [...grid.querySelectorAll('div.card')] : []
	const titles = cardEls.map(e => e.getAttribute('title') || '')
	console.log('  候选卡数=' + cardEls.length + '  候选名=' + JSON.stringify(titles.map(t => t.split('\n')[0])))
	const nameOfFace = f => (CARD_BY_ID[f] || CARD_BY_ID[String(f)] || {}).name || String(f)
	const ukNameSet = new Set((view.hands['英国'].cards || []).map(c => nameOfFace(faceOf(c.id))))
	const usNameSet = new Set((view.hands['美国'].cards || []).map(c => nameOfFace(faceOf(c.id))))
	ok('★★ C1b 候选卡数 = 英国手牌数（含 15352 自身，UI 会置灰不可选）',
		cardEls.length === (view.hands['英国'].cards || []).length,
		'候选=' + cardEls.length + ' 英国手牌=' + (view.hands['英国'].cards || []).length)
	/* 修复后：每个候选名都在英国手牌集合里；没有任何一个是美国手牌独有 */
	const titleNames = titles.map(t => t.split('\n')[0])
	const badNames = titleNames.filter(nm => ukNameSet.has(nm) ? false : (usNameSet.has(nm) ? true : false))
	ok('★★ C1c 候选全部来自英国手牌、无美国手牌独有卡（修复取牌来源）',
		titleNames.length > 0 && badNames.length === 0,
		'候选=' + JSON.stringify(titleNames) + ' 美国独有=' + JSON.stringify([...usNameSet]))

	/* C2 真实点一张英国牌（非 15352）-> 确认 -> 从 win.sent 取 drop -> 服务端接受 */
	win.sent = []
	const ukName = nameOfFace('15341') // 澳大利亚劳管局（英国手牌里的可弃牌）
	const ukCardEl = cardEls.find(e => (e.getAttribute('title') || '').indexOf(ukName) >= 0 &&
		!e.classList.contains('disabled'))
	ok('C2-pre 找到英国可弃牌 DOM', !!ukCardEl, ukName + ' / ' + JSON.stringify(titles.map(t => t.split('\n')[0])))
	if (ukCardEl) { ukCardEl.click(); await sleep(80) }
	console.log('  点后 .sel 数=' + [...cardEls].filter(e => e.classList.contains('sel')).length)
	const confirmBtn = doc.getElementById('echo_discard_confirm')
	if (confirmBtn) confirmBtn.click()
	await sleep(120)
	const s0 = win.sent.find(x => x.a === 'use_armed_offer')
	ok('★★ C2a 确认派发 use_armed_offer{drop:[英国牌]}',
		!!s0 && Array.isArray(s0.arg.drop) && s0.arg.drop.length === 1 && faceOf(s0.arg.drop[0]) !== '15352',
		JSON.stringify(win.sent).slice(0, 200))
	if (s0) {
		const g2 = JSON.parse(JSON.stringify(g))
		I.refresh(g2)
		R.action(g2, 'Allies', 'use_armed_offer', { card: s0.arg.card, drop: s0.arg.drop })
		const lg2 = (g2.log || []).slice(-6).join(' | ')
		ok('★★ C2b 服务端接受该 drop（无"需先选择"，代价牌进英国弃牌堆）',
			lg2.indexOf('需先选择') < 0 && inDisc(g2, '英国', s0.arg.drop[0]), lg2.slice(0, 220))
	}

	console.log('\n' + (fail === 0 ? 'ALL PASS（' + pass + ' 项）' : fail + ' FAIL / ' + pass + ' pass'))
	process.exitCode = fail ? 1 : 0
})()
