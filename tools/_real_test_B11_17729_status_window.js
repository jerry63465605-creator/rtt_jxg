/*
 * B11 真实测试：17729 卡佩里尼真实打出德国「建设陆军」后，
 * 15247《贵在行动》(after_build_army) 必须能发动（白名单死锁回归）。
 *
 * 断言会因 bug（awaitingPlay 分支未 register_status_actions）而失败：
 * 主场景 view.actions 缺 activate_status:15247#1。
 * 用法：node tools/_real_test_B11_17729_status_window.js
 */
const path = require('path')
const MOD = path.join(__dirname, '..', 'server-official', 'public', 'quartermaster-sub-wars')
const rules = require(path.join(MOD, 'rules.js'))
const I = rules._internal
const data = I.data

let pass = 0, fail = 0
const ok = (m, c, extra) => {
  console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : '  | ' + JSON.stringify(extra)))
  c ? pass++ : fail++
}
const section = t => console.log('\n=== ' + t + ' ===')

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
/* 走到「卡佩里尼真实打出建设陆军」之后 */
function viaChain(g) {
  rules.action(g, 'Axis', 'play_card', { card: '17729#1' })
  rules.action(g, 'Axis', 'resolve_italy_chain', { choice: 'play' })
  const t = rules.query(g, 'Axis', 'basic_targets', '建设陆军')
  rules.action(g, 'Axis', 'play_card', { card: '15200#1', space: t.spaces[0].id })
  return t.spaces[0].id
}

section('A. 主场景：卡佩里尼打出建设陆军 -> 15247 窗口可发动')
{
  const g = base()
  const builtAt = viaChain(g)
  const v = rules.view(g, 'Axis')
  const acts = Object.keys(v.actions || {})
  ok('status_instant 武装了 15247（after_build_army, by=德国）',
    (g.status_instant || []).some(e => String(e.card_id).indexOf('15247') >= 0 &&
      e.window === 'after_build_army' && e.by === '德国'), g.status_instant)
  const st = (v.table_status || []).find(s => String(s.card).indexOf('15247') >= 0)
  ok('15247 ready=true', !!(st && st.ready), st)
  ok('★ view.actions 含 activate_status:15247#1（bug 时缺失）',
    acts.indexOf('activate_status:15247#1') >= 0, acts)
  ok('awaitingPlay.played=true（免费牌已真实打出）',
    !!(g.delegate && g.delegate.awaitingPlay && g.delegate.awaitingPlay.played),
    g.delegate && g.delegate.awaitingPlay)
}

section('B. 真实走 activate_status：15247 能进入战斗选地/执行，不被链白名单吞')
{
  const g = base()
  const builtAt = viaChain(g)
  /* 在建设地相邻放一个敌陆军作战斗目标 */
  const enemySp = I.get_connections(g, builtAt, 'axis').map(Number)
    .find(s => data.spaces[s] && data.spaces[s].terrain === 'land' && s !== builtAt)
  ok('找到相邻陆地作 15247 战斗目标', enemySp != null, enemySp)
  if (enemySp != null) {
    const pid = 'b11_su_army'
    g.location[pid] = enemySp; g.piece_nation[pid] = '苏联'; g.piece_type[pid] = 'army'
    I.set_supply_point(g, enemySp, 'allies', true); I.compute_supply(g)
    rules.view(g, 'Axis')  /* 武装窗口 */
    /* 走真实 action 入口（与客户端 send_action 同路径的白名单判定由 A 覆盖） */
    rules.action(g, 'Axis', 'activate_status', { card: '15247#1', space: enemySp })
    const fired = (g.status_used || {})['15247#1'] != null ||
      g.log.some(l => String(l).indexOf('贵在行动') >= 0 && String(l).indexOf('发动') >= 0) ||
      !!g.pending_battle
    ok('★ 15247 已实际发动（status_used / 日志 / 战斗挂起 任一）', fired,
      { status_used: g.status_used, tail: g.log.slice(-4), pending_battle: !!g.pending_battle })
  }
}

section('C. 对照：直接打出建设陆军仍正常登记（旧行为未误伤）')
{
  const g = base()
  g.current_nation = '德国'; g.hands['德国'] = ['15200#1']
  const t = rules.query(g, 'Axis', 'basic_targets', '建设陆军')
  rules.action(g, 'Axis', 'play_card', { card: '15200#1', space: t.spaces[0].id })
  const acts = Object.keys(rules.view(g, 'Axis').actions || {})
  ok('直接建设也含 activate_status:15247#1',
    acts.indexOf('activate_status:15247#1') >= 0, acts)
}

section('D. 闸门：无硬挂起时 finish_italy_chain 仍可用（未误加冻结）')
{
  const g = base()
  viaChain(g)
  const acts = Object.keys(rules.view(g, 'Axis').actions || {})
  ok('finish_italy_chain 仍在白名单', acts.indexOf('finish_italy_chain') >= 0, acts)
}

console.log('\n' + (fail === 0 ? 'ALL PASS（' + pass + ' 项）' : fail + ' FAIL / ' + pass + ' PASS'))
process.exitCode = fail ? 1 : 0
