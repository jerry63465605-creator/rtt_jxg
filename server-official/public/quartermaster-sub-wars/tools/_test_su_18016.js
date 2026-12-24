/*
 * SU-A7 苏联军备 18016 米格设计局：
 * 空军阶段开始时：部署或调度1支空军。发起1次夺取制空权。
 *
 * 口径：①部署/调度二选一（同 15208/15408）；②两段依次结算，某段无合法目标跳过；
 *       ③夺取制空权复用 air_seize_spaces + seize_air（同 17815）。
 *
 * 真实引擎路径：rules.setup + rules.action + _internal。
 */
const path = require('path')
const rules = require(path.join(__dirname, '..', 'rules.js'))
const I = rules._internal
const D = require(path.join(__dirname, '..', 'data.js')).data

let pass = 0, fail = 0
function ok(c, name) { c ? (pass++, console.log('   PASS  ' + name)) : (fail++, console.log('   FAIL  ' + name)) }
function ln(s) { console.log(s) }

const MOS = D.id_of('莫斯科'), UKR = D.id_of('乌克兰'), ROS = D.id_of('罗斯')
const SU_CARD = { card_id: '18016', owner_side: 'allies', nation: '苏联' }

function fresh() {
	let g = rules.setup(20261127, 'Standard', {})
	for (let k = 0; k < 6; k++) {
		const n = g.current_nation
		const h = (g.hands[n] || []).slice(0, 3)
		g = rules.action(g, g.active, 'opening_discard', { cards: h })
	}
	g.current_nation = '苏联'
	g.turn_owner = '苏联'
	g.active = 'Allies'
	g.turn_phase = 'airforce'
	g.table_responses = [SU_CARD]
	g.hands['苏联'] = ['17500#901', '17501#902']
	I.set_supply_point(g, MOS, 'allies', true)
	I.refresh(g)
	return g
}

function airCount(g, sp, nat) {
	return Object.keys(g.location || {}).filter(id =>
		g.location[id] === sp && g.piece_nation[id] === nat && g.piece_type[id] === 'air').length
}

/* 摆一支苏联空军在莫斯科 + 一支日本空军在乌克兰（相邻；中立苏联可攻击日本，不可攻击德国） */
function withEnemyAir(g) {
	g.location['pSU_AIR'] = MOS
	g.piece_nation['pSU_AIR'] = '苏联'; g.piece_type['pSU_AIR'] = 'air'
	g.location['pJPN_AIR'] = UKR
	g.piece_nation['pJPN_AIR'] = '日本'; g.piece_type['pJPN_AIR'] = 'air'
	I.refresh(g)
	return g
}

const IMPL = () => I.RESPONSE_EFFECT_IMPL['18016']

ln('=== 0) 注册与进牌堆 ===')
{
	const g2 = rules.setup(20261127, 'Episode 2', {})
	const suAll = (g2.prelude.decks['苏联'] || []).concat(g2.prelude.hands['苏联'] || []).map(String)
	ok(!!I.RESPONSE_EFFECTS['18016'], '18016 有触发配置')
	ok(!!I.RESPONSE_EFFECT_IMPL['18016'], '18016 有实现')
	ok(I.RESPONSE_EFFECTS['18016'].trigger.on === 'airforce', '时点 = airforce')
	ok(suAll.indexOf('18016') >= 0, '18016 自动进苏联前奏牌堆')
}

ln('')
ln('=== 1) trigger.filter 门禁 ===')
{
	const g = fresh()
	const f = I.RESPONSE_EFFECTS['18016'].trigger.filter
	ok(f(g, { nation: '苏联' }, 'allies') === true, '苏联空军阶段 + 同盟 + 有可部署地区 -> 触发')
	ok(f(g, { nation: '苏联' }, 'axis') === false, '轴心视角 -> false')
	ok(f(g, { nation: '德国' }, 'allies') === false, '别国空军阶段 -> false')
}

ln('')
ln('=== 2) airforce 派发（phase_airforce）===')
{
	let g = fresh()
	g = withEnemyAir(g)
	const pushed = I.request_responses(g, 'airforce', { nation: '苏联' }, false)
	ok(pushed && pushed.length === 1, '苏联空军阶段压入 18016 响应帧')
	ok(g.active === 'Allies', '持有方苏联（allies）表态')
}

ln('')
ln('=== 3) 第一段①：仅可部署 -> 直接选地区部署 -> 转第二段②夺取制空权 ===')
{
	let g = fresh()
	g = withEnemyAir(g)
	/* 入口：苏联已有空军在莫斯科 -> depCands 有莫斯科? 莫斯科已有苏联空军 -> 不可部署；
	 * 移走苏联空军到罗斯，让莫斯科可部署，且乌克兰德国空军与莫斯科苏联空军相邻 */
	delete g.location['pSU_AIR']
	g.location['pSU_AIR_ROS'] = ROS
	g.piece_nation['pSU_AIR_ROS'] = '苏联'; g.piece_type['pSU_AIR_ROS'] = 'air'
	I.refresh(g)
	/* 此刻：可部署=莫斯科（苏联陆军载体，无本国空军），可调度=莫斯科，可夺取=乌克兰（苏联空军在罗斯与乌克兰相邻?） */
	const r0 = IMPL()(g, 'allies', { nation: '苏联' })
	ln('   入口：kind=' + r0.kind + ' step=' + (r0.extra && r0.extra.step) +
		' cands=' + (r0.candidates || []).map(x => x.name || x.id).join(','))
	ok(r0 && r0.pending === true, '入口返回挂起')
	/* 走真实 trigger_response 设置 kind/candidates */
	I.request_responses(g, 'airforce', { nation: '苏联' }, false)
	g = rules.action(g, 'Allies', 'trigger_response', { drop: ['17500#901'] })
	ok((g.hands['苏联'] || []).length === 1, '苏联弃 1 张手牌付军备代价')
	const vc = rules.view(g, 'Allies').response_choice
	ok(vc && vc.pending !== true, '发动后进入选目标/选项阶段：kind=' + (vc && vc.kind))
}

ln('')
ln('=== 4) 完整两段：部署 -> 夺取制空权（直接驱动 impl 状态机）===')
{
	let g = fresh()
	g = withEnemyAir(g)
	/* 保证只有部署一条路（无苏联空军 -> 不可调度），且乌克兰有日本空军待夺取（中立苏联可打日本） */
	delete g.location['pSU_AIR']
	g.location['pJPN_AIR'] = UKR
	g.piece_nation['pJPN_AIR'] = '日本'; g.piece_type['pJPN_AIR'] = 'air'
	I.refresh(g)
	/* 入口：depCands=[莫斯科]，movCands=[]，seizeCands=[]（苏联尚无空军） */
	const r0 = IMPL()(g, 'allies', { nation: '苏联' })
	ok(r0 && r0.pending && r0.extra.step === 'air_place' && r0.extra.mode === 'deploy',
		'仅可部署 -> 直接进入 air_place(deploy)')
	ok((r0.candidates || []).some(x => Number(x.id) === MOS), '部署候选含莫斯科')
	/* 选莫斯科部署 */
	const r1 = IMPL()(g, 'allies', { nation: '苏联' }, MOS, r0.extra)
	ok(airCount(g, MOS, '苏联') === 1, '在莫斯科部署 1 支苏联空军')
	/* 部署后苏联空军在莫斯科，与乌克兰相邻 -> 应转②夺取制空权 */
	ok(r1 && r1.pending && r1.extra.step === 'seize', '转②：seize 挂起')
	ok((r1.candidates || []).some(x => Number(x.id) === UKR), '夺取制空权候选含乌克兰')
	/* 选乌克兰夺取制空权 */
	const r2 = IMPL()(g, 'allies', { nation: '苏联' }, UKR, r1.extra)
	ok(r2 && r2.ok === true, '夺取制空权执行成功：' + (r2 && r2.desc))
	ok(g.location['pJPN_AIR'] == null, '日本空军被移除')
	ok(String(r2.desc).indexOf('部署') >= 0 && String(r2.desc).indexOf('夺取制空权') >= 0,
		'日志含①部署 + ②夺取制空权')
}

ln('')
ln('=== 5) 第一段①调度分支 + 第二段②无目标跳过 ===')
{
	let g = fresh()
	/* 苏联空军在罗斯，无敌方空军 -> movCands 含莫斯科，seizeCands=[] */
	g.location['pSU_AIR'] = ROS
	g.piece_nation['pSU_AIR'] = '苏联'; g.piece_type['pSU_AIR'] = 'air'
	I.refresh(g)
	/* depCands=[莫斯科]，movCands=[莫斯科] -> option 二选一 */
	const r0 = IMPL()(g, 'allies', { nation: '苏联' })
	ok(r0 && r0.kind === 'option' && r0.extra.step === 'air_choice', '部署/调度二选一')
	const r1 = IMPL()(g, 'allies', { nation: '苏联' }, 'move', r0.extra)
	ok(r1 && r1.pending && r1.extra.step === 'air_place' && r1.extra.mode === 'move', '选调度 -> air_place(move)')
	const r2 = IMPL()(g, 'allies', { nation: '苏联' }, MOS, r1.extra)
	ok(Number(g.location['pSU_AIR']) === MOS, '空军从罗斯调度到莫斯科')
	ok(r2 && r2.ok === true && /无相邻敌方空军可夺取制空权/.test(String(r2.desc)),
		'②无夺取制空权目标 -> 跳过并说明：' + (r2 && r2.desc))
}

ln('')
ln('=== 6) 非法 choice ===')
{
	let g = fresh()
	delete g.location['pSU_AIR']
	const r0 = IMPL()(g, 'allies', { nation: '苏联' })
	const bad = IMPL()(g, 'allies', { nation: '苏联' }, ROS, r0.extra)
	ok(bad && bad.ok === false && /不在候选/.test(String(bad.desc)), '非候选地区 -> 拒绝')
}

console.log('')
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL')
process.exit(fail ? 1 : 0)
