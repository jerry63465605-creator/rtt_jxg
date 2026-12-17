/*
 * 【B75】17900《八月风暴》卡类别修正 STATUS -> EFFECT
 *
 * 改前 RED：cards.js:3089 type='STATUS'，card_effect_of('17900')=null
 *   （效果实现在 ECHO_EFFECTS，分派按 type，STATUS 取不到）。
 * 改后 GREEN：type='EFFECT'，card_effect_of('17900') 返回 ECHO_EFFECTS['17900']。
 *
 * 用法：node tools/_real_test_B75_type_effect.js
 */
const path = require('path')
const fs = require('fs')
const MOD = path.join(__dirname, '..', 'server-official', 'public', 'quartermaster-sub-wars')
const R = require(path.join(MOD, 'rules.js'))
const I = R._internal
const J = x => JSON.stringify(x)
const CARDS_SRC = fs.readFileSync(path.join(MOD, 'cards.js'), 'utf8')

let pass = 0, fail = 0
const ok = (m, c, extra) => {
	if (c) { pass++; console.log('  ✓ ' + m) }
	else { fail++; console.log('  ✗ ' + m + (extra !== undefined ? '  | ' + extra : '')) }
}

console.log('=== A. card_effect_of 分派（改前 17900 取不到效果）===')
{
	const eff = I.card_effect_of('17900')
	ok('★★ A1 card_effect_of("17900") 非 null（改前 STATUS -> null）', !!eff, J(eff))
	ok('★★ A2 取到的就是 ECHO_EFFECTS["17900"]',
		!!eff && eff === I.ECHO_EFFECTS['17900'], J(eff && eff.name))
	ok('A3 效果仍是 armed.after_battle 触发（未变）',
		!!(eff && eff.armed && eff.armed.when === 'after_battle'), J(eff && eff.armed && eff.armed.when))
}
console.log('\n=== B. 元数据 type ===')
{
	const c = I.inst_card('17900#x')
	ok('★★ B1 inst_card(17900).type === EFFECT（改前 STATUS）',
		!!c && c.type === 'EFFECT', J(c && c.type))
	ok('B2 其余元数据未变（name/deck/nation/ops）',
		!!c && c.name === '八月风暴' && c.deck === 'SUPP' && c.nation === '苏联' && c.ops === null,
		J(c && { name: c.name, deck: c.deck, nation: c.nation, ops: c.ops }))
}
console.log('\n=== C. 分派口径未被破坏（对照卡）===')
{
	ok('C1 同类 17814(EFFECT) 仍可取到效果',
		I.inst_card('17814#x').type === 'EFFECT' && !!I.card_effect_of('17814'))
	ok('C2 纯 STATUS 卡 15338 仍返回 null（分派未被泛化）',
		I.inst_card('15338#x').type === 'STATUS' && I.card_effect_of('15338') === null)
	ok('C3 EVENT 卡仍走 EVENT_EFFECTS（抽一张有实现的）',
		(() => {
			const ids = Object.keys(I.EVENT_EFFECTS || {})
			return ids.length > 0 && !!I.card_effect_of(ids[0])
		})())
}
console.log('\n=== D. 静态守卫 ===')
{
	const m = CARDS_SRC.match(/\{\s*"id":\s*17900,[\s\S]*?\n\s*\}/)
	const seg = m ? m[0] : ''
	ok('★★ D1 cards.js 里 17900 块写 "type": "EFFECT"（改前 STATUS）',
		/"type":\s*"EFFECT"/.test(seg), J(seg.slice(0, 260)))
	ok('D2 17900 块仍保留 deck SUPP / ops null',
		/"deck":\s*"SUPP"/.test(seg) && /"ops":\s*null/.test(seg))
}

console.log('\n' + (fail === 0 ? 'ALL PASS（' + pass + ' 项）' : 'FAIL ' + fail + ' 项 / PASS ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
