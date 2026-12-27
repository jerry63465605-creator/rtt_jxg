/*
 * 自适应 SITE_PREFIX 注入回归：
 *   - /pre/quartermaster-sub-wars/play.html 自动补 /pre；
 *   - 本地根路径 /quartermaster-sub-wars/play.html 不加前缀；
 *   - 已有 window.SITE_PREFIX（旧部署脚本先注入）时不重复包裹；
 *   - play.html 资源版本串统一为当前 tag。
 */
const path = require('path')
const fs = require('fs')
const { JSDOM } = require('jsdom')

const MOD = path.join(__dirname, '..')
const HTML = fs.readFileSync(path.join(MOD, 'play.html'), 'utf8')
const m = HTML.match(/<script data-site-prefix="1">([\s\S]*?)<\/script>/)
const SCRIPT = m ? m[1] : ''

let pass = 0, fail = 0
function ok(c, name, extra) {
	if (c) { pass++; console.log('   PASS  ' + name) }
	else { fail++; console.log('   FAIL  ' + name + (extra ? '  | ' + extra : '')) }
}

function makeDom(url) {
	const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
		url,
		runScripts: 'outside-only',
	})
	return dom
}

console.log('=== 1) play.html 静态守卫 ===')
ok(!!m, '内置 data-site-prefix 脚本')
const vers = [...HTML.matchAll(/[?&]v=([0-9a-z]+)/g)].map(x => x[1])
const uniq = [...new Set(vers)]
ok(uniq.length === 1, '所有 ?v= 版本串一致', JSON.stringify(vers))
ok(uniq[0] === '20261227d', '版本串为 20261227d', uniq[0])
ok(/var m=location\.pathname\.match\(\/\^\(\.\*\)\\\/quartermaster-sub-wars\\\/\//.test(SCRIPT),
	'脚本按路径推导前缀')
ok(!SCRIPT.includes('window.SITE_PREFIX="/pre"'), '不写死 /pre')

console.log('')
console.log('=== 2) 线上 /pre 子路径 ===')
{
	const dom = makeDom('https://test.genie-rttcn.top/pre/quartermaster-sub-wars/play.html')
	const w = dom.window
	const calls = []
	w.fetch = function (u) { calls.push(u); return Promise.resolve('ok') }
	w.eval(SCRIPT)
	ok(w.SITE_PREFIX === '/pre', 'window.SITE_PREFIX = /pre', w.SITE_PREFIX)
	w.fetch('/common/client.js')
	w.fetch('/pre/common/client.js')
	w.fetch('play.js')
	w.fetch('//cdn.example.com/x.js')
	w.fetch('https://example.com/x')
	ok(JSON.stringify(calls) === JSON.stringify([
		'/pre/common/client.js',
		'/pre/common/client.js',
		'play.js',
		'//cdn.example.com/x.js',
		'https://example.com/x',
	]), 'fetch 根路径补 /pre，已补/相对/绝对/双斜杠不变', JSON.stringify(calls))
	const img = w.document.createElement('img')
	img.setAttribute('src', '/cards/sheet183_r0_c0.webp')
	ok(img.getAttribute('src') === '/pre/cards/sheet183_r0_c0.webp',
		'setAttribute src 补 /pre', img.getAttribute('src'))
}

console.log('')
console.log('=== 3) 本地根路径 ===')
{
	const dom = makeDom('http://localhost:8091/quartermaster-sub-wars/play.html')
	const w = dom.window
	const calls = []
	w.fetch = function (u) { calls.push(u); return Promise.resolve('ok') }
	w.eval(SCRIPT)
	ok(!w.SITE_PREFIX, '不设置 SITE_PREFIX', String(w.SITE_PREFIX))
	w.fetch('/common/client.js')
	ok(calls[0] === '/common/client.js', 'fetch 路径不被改写', calls[0])
	const img = w.document.createElement('img')
	img.setAttribute('src', '/cards/sheet183_r0_c0.webp')
	ok(img.getAttribute('src') === '/cards/sheet183_r0_c0.webp',
		'setAttribute src 不被改写', img.getAttribute('src'))
}

console.log('')
console.log('=== 4) 已有旧注入脚本时幂等 ===')
{
	const dom = makeDom('https://test.genie-rttcn.top/pre/quartermaster-sub-wars/play.html')
	const w = dom.window
	w.SITE_PREFIX = '/pre'
	const sentinel = function (u) { return 'orig:' + u }
	w.fetch = sentinel
	w.eval(SCRIPT)
	ok(w.fetch === sentinel, '检测到已有 SITE_PREFIX 时不重复包裹 fetch')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
