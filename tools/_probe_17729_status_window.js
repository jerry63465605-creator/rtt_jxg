/*
 * 只读探针（2026-12-19）：卡佩里尼(17729)真实重打出德国「建设陆军」(15200)后，
 * 15247《贵在行动》(after_build_army) 窗口已武装、ready=true，
 * 但 build_actions 的 awaitingPlay 排他分支未登记 activate_status -> 客户端静默不发。
 * 用法：node tools/_probe_17729_status_window.js
 */
const path = require('path')
const MOD = path.join(__dirname, '..', 'server-official', 'public', 'quartermaster-sub-wars')
const rules = require(path.join(MOD, 'rules.js'))
const I = rules._internal
const data = I.data

function base() {
  const g = rules.setup(1)
  g.opening = null
  g.turn = 3; g.turn_phase = 'play'; g.nations_done = 1
  g.current_nation = '意大利'; g.active = 'Axis'; g.play_done = {}
  I.run_phase_entry(g, 'play', '意大利')
  g.hands['意大利'] = ['17729#1']
  g.discard['德国'] = ['15200#1']
  g.table['德国'] = ['15247#1']
  g.status_used = {}
  I.set_supply_point(g, data.id_of('德国'), 'axis', true)
  I.compute_supply(g)
  g.log = []
  return g
}

function playViaChain(g) {
  rules.action(g, 'Axis', 'play_card', { card: '17729#1' })
  rules.action(g, 'Axis', 'resolve_italy_chain', { choice: 'play' })
  const t = rules.query(g, 'Axis', 'basic_targets', '建设陆军')
  rules.action(g, 'Axis', 'play_card', { card: '15200#1', space: t.spaces[0].id })
}

console.log('=== 主场景：卡佩里尼捞出德国建设陆军并真实打出 ===')
const g = base()
playViaChain(g)
rules.view(g, 'Axis')
const v = rules.view(g, 'Axis')
const st = (v.table_status || []).find(s => String(s.card).indexOf('15247') >= 0)
console.log('status_instant 已武装:', JSON.stringify(g.status_instant))
console.log('15247 ready =', st && st.ready, '| ready_space =', st && st.ready_space)
console.log('awaitingPlay =', JSON.stringify(g.delegate && g.delegate.awaitingPlay))
console.log('view.actions =', JSON.stringify(Object.keys(v.actions || {})))
console.log('>>> 含 activate_status ?', Object.keys(v.actions || {}).some(a => a.indexOf('activate_status') >= 0))

console.log('\n=== 对照A：直接打出建设陆军（无卡佩里尼链）===')
const a = base(); a.current_nation = '德国'; a.hands['德国'] = ['15200#1']
const ta = rules.query(a, 'Axis', 'basic_targets', '建设陆军')
rules.action(a, 'Axis', 'play_card', { card: '15200#1', space: ta.spaces[0].id })
const va = rules.view(a, 'Axis')
console.log('>>> 含 activate_status ?', Object.keys(va.actions || {}).some(x => x.indexOf('activate_status') >= 0),
  '| 明细', JSON.stringify(Object.keys(va.actions || {}).filter(x => x.indexOf('activate_status') >= 0)))
