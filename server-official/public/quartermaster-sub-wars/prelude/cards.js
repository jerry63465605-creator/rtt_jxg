'use strict'
/*
 * 前奏牌效果表（声明式 DSL）
 *
 * 结构（作者 2026-11-27 口径）：
 *   seg1 —— 打出后**必结算**：先付 cost，再执行 effect
 *   seg2 —— 之后若 when 成立，再付 cost2 / 执行 effect2
 *
 * 代价语义：
 *   · tension  —— **软代价**：钳到 [0, ∞)，0-1 仍然是 0，照常结算
 *   · score    —— 软代价，但**允许为负**（不钳位）
 *   · discard_hand / discard_prelude —— **硬代价**：付不起则【整段跳过】
 *
 * 牌面名词默认指「正式」的东西（正式手牌、正式牌堆），
 * 只有明写「前奏手牌」「前奏牌堆」时才指前奏。
 *
 * 逐张录入，不做批量生成。
 */

/* 前奏牌标签载体（US-P5a 引入，US-P5b/c/d 复用）。
 * 类似 ECON 的 tag 字段；[大萧条] 成员为 3 张 [持续][大萧条] 前奏卡。
 * 与正式局 17555「大萧条的余波」刻意区分，不复用。 */
const TAGS = {
	'大萧条': ['17204', '17205', '17207'],
}

const EFFECTS = {
	/* ---- L1 简单档 ---- */

	/*
	 * [紧张度+2] 检视前奏牌堆，选择并打出1张[军备卡]。
	 * [除非英国弃置2张手牌] 打出1张前奏手牌。
	 *
	 * 「打出军备卡」= 从前奏牌堆取出后【暗置到响应区】（与响应卡同处，
	 * 区别只在发动时要弃 1 张手牌 / 无牌则损耗 1，由正式局触发侧负责）。
	 * seg2 的「除非对手弃牌」需要跨玩家响应，暂未实装。
	 */
	'14903': {
		name: '进军莱茵兰',
		seg1: {
			cost: [{ op: 'tension', delta: 2 }],
			effect: [{
				op: 'search_deck', deck: 'prelude', n: 1,
				type: 'ARMAMENT', to: 'table_response',
			}],
		},
		seg2: {
			/* 阻断型：英国可弃 2 张手牌阻止本段 */
			blocker: {
				targets: ['英国'],
				cost: { op: 'discard_hand', n: 2 },
				label: '除非英国弃置 2 张手牌',
			},
			effect: [{ op: 'play_prelude_hand', n: 1 }],
		},
	},

	/*
	 * [紧张度+1] 所有敌方国家损耗1张前奏牌。打出手中和前奏牌堆顶的[军备卡]。
	 *
	 * 「手中」= 前奏手牌；两处都打；牌堆顶只打 1 次，不接续新的顶
	 * （作者口径 2026-11-28）。
	 */
	'14906': {
		name: '秃鹰军团',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [
				{ op: 'attrition_prelude', n: 1 },
				/* 原子语义：从手牌打「军备卡」，有几张打几张 */
				{ op: 'play_prelude_hand', type: 'ARMAMENT', typeZh: '军备卡', n: 'all' },
				/* 从牌堆顶打 1 张军备卡；顶不是军备卡则跳过（不掘牌堆） */
				{ op: 'play_prelude_top', type: 'ARMAMENT', typeZh: '军备卡', n: 1 },
			],
		},
	},

	/*
	 * 将1张[枪支与黄油]洗入正式牌堆。[紧张度+1] 打出1张前奏手牌。
	 *
	 * ⚠ 卡面写的「枪支与黄油」在卡库里实际叫【枪支或黄油】[15234]（EVENT/CORE）。
	 *   按实际卡名录入，否则 findCardByName 查不到。
	 */
	'14905': {
		name: '四年计划',
		seg1: {
			effect: [{ op: 'add_card_to_deck', card: '枪支或黄油' }],
		},
		seg2: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'play_prelude_hand', n: 1 }],
		},
	},

	/*
	 * 将1张[高速公路]洗入正式牌堆。[失去2分] 打出1张前奏手牌。
	 * 注意：德国起始牌堆里本来就有一张《高速公路》[15228]，这是【再加一张】。
	 */
	'14902': {
		name: '建设高速公路',
		seg1: {
			effect: [{ op: 'add_card_to_deck', card: '高速公路' }],
		},
		seg2: {
			cost: [{ op: 'score', n: -2 }],
			effect: [{ op: 'play_prelude_hand', n: 1 }],
		},
	},

	/*
	 * [紧张度+1] 在<中国东北>征召陆军。
	 * [弃置1张手牌][持续] <中国东北>的日本陆军总是处于补给状态。
	 *
	 * 「持续」两件事：
	 *   ① cards 里标 persistent -> 前奏结束时明置到正式局状态区（玩家看得见）；
	 *   ② 效果走 status_aura.supply_immune，与状态卡 15346 / 17838 同源，不新造机制。
	 * 牌面写「总是」，所以不给 untilTurn（永久）。
	 */
	'18400': {
		name: '九一八事变',
		persistent: true,
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'recruit', space: '中国东北', type: 'army' }],
		},
		seg2: {
			cost: [{ op: 'discard_hand', n: 1 }],
			effect: [{
				op: 'supply_immune',
				nations: ['日本'], type: 'army', space: '中国东北',
			}],
		},
	},

	/*
	 * [若<中国>有日本陆军] 紧张度-1。增加1支陆军后备。
	 * [否则弃置1张手牌] 增加1支陆军后备。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   条件 has_pieces <- 14913 继续战争（has_pieces(game,{space,nation,types})）
	 *   地区组 <中国>   <- space_ids_expand（REGION_GROUPS['中国'] 三地）
	 *   后备           <- 17750 意大利殖民地民兵 / 17537 / 17829（add_army_bonus）
	 *
	 * 新增：when.has_pieces + negated（把现成 has_pieces 接进 DSL）；
	 *       army_bonus op（唯一新 op，复用 add_army_bonus）。
	 */
	'18406': {
		name: '仆从国军',
		seg1: {
			when: {
				has_pieces: { space_group: '中国', nation: '日本', types: ['army'] },
			},
			cost: [{ op: 'tension', delta: -1 }],
			effect: [{ op: 'army_bonus', nation: '中国' }],
		},
		seg2: {
			when: {
				has_pieces: { space_group: '中国', nation: '日本', types: ['army'] },
				negated: true,
			},
			cost: [{ op: 'discard_hand', n: 1 }],
			effect: [{ op: 'army_bonus', nation: '中国' }],
		},
	},

	/*
	 * [紧张度-1][持续] 若日本未对苏联发起战斗，苏联对日本发起战斗后：其失去4分。
	 * [除非弃置1张手牌] 从苏联前奏牌堆打出[苏日中立条约]。（seg2 跨牌堆，后补）
	 *
	 * 与 18006（苏联视角）对称；两边共用 game.ongoing.soviet_japan_pact 标记。
	 * 参考对象：
	 *   受攻击判定 <- maybe_end_neutral_by_attack(game, victim, attacker)（苏联中立）
	 *   持续标记   <- 18305 coal_ban（game.ongoing + request_responses 开头的钩子）
	 */
	'18407': {
		name: '日苏中立条约',
		persistent: true,
		seg1: {
			cost: [{ op: 'tension', delta: -1 }],
			effect: [{ op: 'soviet_japan_pact', owner: '日本', target: '苏联', points: 4 }],
		},
		seg2: {
			/*
			 * [除非日本弃1张手牌] 从苏联前奏牌堆打出[苏日中立条约]。
			 * blocker targets 是【自己】（日本）—— 付了就阻止对方条约，
			 * 不付则对方免费打出（但 B 口径：对方自己仍付 tension-1）。
			 * 参考对象：14903 进军莱茵兰（结构相同，targets 填自己）。
			 */
			blocker: {
				targets: ['日本'],
				cost: { op: 'discard_hand', n: 1 },
				label: '除非日本弃置 1 张手牌（阻止苏联打出条约）',
			},
			effect: [{
				op: 'search_deck', deck: 'prelude',
				fromNation: '苏联', card: '18006', to: 'play',
			}],
		},
	},

	/*
	 * 中国在<中国西部>征召陆军。<中国西部>增加1个计分标记。
	 * [弃置1张手牌] <中国西部>成为对中国的补给点。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   actor:'中国'         <- engine.js:522-534 actor 参数（18406 仆从国军同款）
	 *   recruit 中国西部     <- 18400/18309
	 *   marker +1            <- 18410 伪满洲国（marker op，owner 参数）
	 *   supply_point 新 op   <- 17554 重庆国民政府 supply_point_and_markers（rules.js:4835）
	 *                           与 supply_immune（18308 光环）语义不同，不可混用
	 *   discard_hand         <- 18000/18001/18003
	 */
	'18011': {
		name: '长征',
		seg1: {
			effect: [
				{ op: 'recruit', actor: '中国', space: '中国西部', type: 'army', n: 1 },
				{ op: 'marker', space: '中国西部', delta: 1, owner: '中国' },
			],
		},
		seg2: {
			cost: [{ op: 'discard_hand', n: 1 }],
			effect: [{ op: 'supply_point', space: '中国西部', nation: '中国' }],
		},
	},

	/*
	 * 将1张[建设陆军]加入手牌。
	 * [弃置1张手牌] 从弃牌堆将1张[建设陆军]加入手牌。
	 *
	 * 严格跳过口径（用户确认）：两段都从【苏联正式牌堆/弃牌堆】找【已存在的实例】，
	 * 找不到就不加、不新建；seg2 找不到时 yes 置灰（整段不弹、不白付代价）。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   add_card_to_deck 扩展 from/dest <- engine.js:1156（原"洗入牌堆"，本次加 from:'deck'/'discard'+dest:'hand'）
	 *   when.has_card_in_deck            <- engine.js:checkWhen（本次新增，seg2 预检）
	 *   discard_hand                     <- 18000/18001/18003（普通弃牌，无 filter）
	 *   弃牌堆方向                       <- 17812 亚洲人力储备（正式局同款）
	 */
	'18010': {
		name: '征兵令',
		seg1: {
			effect: [{ op: 'add_card_to_deck', card: '建设陆军',
				from: 'deck', dest: 'hand', nation: '苏联' }],
		},
		seg2: {
			when: { has_card_in_deck: { pile: 'discard', nation: '苏联', card: '建设陆军' } },
			cost: [{ op: 'discard_hand', n: 1 }],
			effect: [{ op: 'add_card_to_deck', card: '建设陆军',
				from: 'discard', dest: 'hand', nation: '苏联' }],
		},
	},

	/*
	 * [持续] <海参崴>的苏联陆军移除后：可在相邻地区之一建设1支陆军。
	 * [弃置1张手牌] 在<海参崴>征召1支陆军。
	 *
	 * 持续机制：让权挂起（仿 16304 中国远征军）—— 不走 STATUS trigger，
	 *   在 4 个移除派发点调 offer_su_far_east_delegate，让权苏联选相邻地区建设。
	 *   （规则：别人回合移除也能触发；路径 A 的 status 窗口只在自己回合可点，故不用。）
	 * DSL 格式：仿 18007（persistent + seg2）。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   persistent + seg2 格式  <- 18007 五年计划 / 18006 苏日中立
	 *   让权挂起               <- 16304 中国远征军（offer/resolve/4 派发点/view/白名单）
	 *   discard_hand           <- 18000/18001/18003（普通弃牌，无 filter）
	 *   recruit 海参崴         <- 18309/18400（前奏 build 同款）
	 */
	'18009': {
		name: '远东方面军',
		persistent: true,
		seg2: {
			cost: [{ op: 'discard_hand', n: 1 }],
			effect: [{ op: 'recruit', space: '海参崴', type: 'army', n: 1 }],
		},
	},

	/*
	 * 西班牙志愿军（苏联版 18008 / 意大利版 11307，完全对称）：
	 * [紧张度+1] <对方>损耗1张前奏牌。<对方>可打出手牌中的[西班牙志愿军]。
	 * [若之前或此次未打出] <对方>损耗3张前奏牌。
	 *
	 * 用户口径：参考 18006「帮对方打出」——只是把扫牌堆改成扫【对方手牌】；
	 * 打出自身（18008/11307 同名）即记入 P.played[对方]，seg2 用 not_played 判定。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   tension +1            <- 18408 天津事变 seg1
	 *   attrition_prelude     <- 18408（显式 targets 他国/自损）
	 *   search_deck fromNation+to:'play' <- 18006/18407（帮对方打出，本次 deck:'hand'）
	 *   when.not_played       <- 本次新增 checkWhen（查 P.played，P.played 见 engine.js:113/139）
	 */
	'18008': {
		name: '西班牙志愿军',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [
				{ op: 'attrition_prelude', n: 1, targets: ['意大利'] },
				{ op: 'search_deck', deck: 'hand', fromNation: '意大利',
					card: '11307', to: 'play' },
			],
		},
		seg2: {
			when: { not_played: { nation: '意大利', card: '11307' } },
			effect: [{ op: 'attrition_prelude', n: 3, targets: ['意大利'] }],
		},
	},

	/*
	 * 意大利版（与 18008 完全对称） */

	'11307': {
		name: '西班牙志愿军',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [
				{ op: 'attrition_prelude', n: 1, targets: ['苏联'] },
				{ op: 'search_deck', deck: 'hand', fromNation: '苏联',
					card: '18008', to: 'play' },
			],
		},
		seg2: {
			when: { not_played: { nation: '苏联', card: '18008' } },
			effect: [{ op: 'attrition_prelude', n: 3, targets: ['苏联'] }],
		},
	},

	/*
	 * [持续] 一回合一次：在<西伯利亚><中亚>建设后：可在相邻地区之一建设陆军。
	 * [弃置1张[建设陆军]] 在<西伯利亚>建设1支陆军。
	 *
	 * 用户裁定：只改 DSL 不改牌面；前奏 seg2 直接做两次建设（不依赖持续触发）。
	 *   - 第一次：<西伯利亚>建设（space）
	 *   - 第二次：<西伯利亚>相邻地区之一建设（adjacentOf，玩家选地）
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   build space               <- 18400 九一八事变（前奏 build）
	 *   adjacentOf                <- engine.js:610-621（18402 撕毁海军条约同款）
	 *   filter:'build'            <- 18000/18001/18003 costDiscardPool
	 *   persistent + after_build  <- 17901 工业心脏（正式局路径 A，rules.js STATUS_EFFECTS 18007）
	 */
	'18007': {
		name: '五年计划',
		persistent: true,
		seg2: {
			cost: [{ op: 'discard_hand', n: 1, filter: 'build' }],
			effect: [
				{ op: 'build', space: '西伯利亚', type: 'army', n: 1 },
				{ op: 'build', adjacentOf: '西伯利亚', type: 'army', n: 1 },
			],
		},
	},

	/*
	 * [紧张度-1][持续] 若苏联未对德国发起战斗，德国对苏联发起战斗后：其失去4分。
	 *
	 * 纯单向中立条约（无德国侧对向卡）—— 与 18006/18407 同款 op，
	 * 只写苏联→德国一条，不写反向。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   tension -1             <- 18006 苏日中立条约 seg1（软代价，钳到 0）
	 *   soviet_japan_pact op   <- 18006（owner苏联/target日本）、18407（owner日本/target苏联）
	 *                             引擎按 (attacker,victim) 与 (owner,target) 比对，完全参数化
	 *   persistent:true        <- 18006/18407
	 *   规则钩子               <- rules.js:21302-21329（"中立条约"通用文案，不含国名）
	 */
	'18005': {
		name: '苏德互不侵犯条约',
		persistent: true,
		seg1: {
			cost: [{ op: 'tension', delta: -1 }],
			effect: [{ op: 'soviet_japan_pact', owner: '苏联', target: '德国', points: 4 }],
		},
	},

	/*
	 * 检视牌堆前10张牌，选择并打出1张[状态卡]。
	 * [弃置1张[建设陆军]] 选择并打出1张[响应卡]。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   seg1 topN:10 + to:'auto'       <- 14907 威廉皇帝学会（用户指定参考）
	 *   pickType:'STATUS'              <- 18412 近卫文麿的 pickType 参数（换类型）
	 *   seg2 fromPeek:true             <- 18412 近卫文麿 seg2（两次看相同的牌）
	 *   seg2 pickType:'RESPONSE'
	 *        + to:'table_response'     <- 18412 近卫文麿 seg1 原封不动
	 *   filter:'build'                 <- 18000/18001/18003 costDiscardPool
	 *
	 * 两段都可能没有目标类型 -> 客户端检视框新增「跳过（不选牌）」按钮，
	 * 发 prelude_search_pick {pass:true}（服务端不取牌、不消耗牌堆）。
	 */
	'18004': {
		name: '一国建成社会主义',
		seg1: {
			effect: [{ op: 'search_deck', n: 1, topN: 10,
				pickType: 'STATUS', to: 'auto' }],
		},
		seg2: {
			cost: [{ op: 'discard_hand', n: 1, filter: 'build' }],
			effect: [{ op: 'search_deck', fromPeek: true, n: 1,
				pickType: 'RESPONSE', to: 'table_response' }],
		},
	},

	/*
	 * [紧张度+1] 在<乌克兰><罗斯>之一征召陆军。
	 * [弃置1张[建设陆军]] 在<乌克兰><罗斯>之一征召陆军。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   recruit spaces:['A','B'] <- engine.js:598-655（presetCands + pick_space），
	 *                              同 cards.js:765 的 deploy_air spaces（17727 西班牙国）
	 *   tension +1                <- 18408 天津事变 seg1
	 *   filter:'build'            <- 18000/18001（costDiscardPool 同源）
	 *   两段式征召                <- 18408/18401
	 *
	 * 两段各自独立选地（可两次都选同一处，牌面未禁止）。
	 */
	'18003': {
		name: '斯大林防线',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'recruit', spaces: ['乌克兰', '罗斯'], type: 'army', n: 1 }],
		},
		seg2: {
			cost: [{ op: 'discard_hand', n: 1, filter: 'build' }],
			effect: [{ op: 'recruit', spaces: ['乌克兰', '罗斯'], type: 'army', n: 1 }],
		},
	},

	/*
	 * [紧张度+1] 选择 损耗1张前奏牌 或 跳过。打出前奏牌堆顶的牌。获得2分。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   tension +1                 <- 18408 天津事变 seg1
	 *   choice + options[when/effect] <- 18403 帝国陆军航空队（日本二选一同款）
	 *   when:{deck_nonempty}       <- checkWhen 现成条件（P.decks[nation]，牌堆空置灰）
	 *   attrition_prelude 自损     <- 18408 天津事变 seg2 targets:['日本']
	 *   score +2                   <- 18404 黑龙会 seg1
	 *   play_prelude_top           <- 现有 op
	 *
	 * 口径（用户裁定）：「跳过」= 整段后续都不执行（只付 tension+1）。
	 * 故把 score/attrition/play_top 全放进【损耗】分支 effect；跳过分支 effect=[]。
	 * score 提前到 play_prelude_top 之前 —— 后者可能嵌套挂起，
	 * 放在最后可避免"挂起后后续 op 丢失"（同 18411 的顺序考量）。
	 */
	'18002': {
		name: '反法西斯人民阵线',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{
				op: 'choice',
				label: '损耗 1 张前奏牌 或 跳过',
				options: [
					{
						key: 'attrit',
						label: '损耗 1 张前奏牌（然后打出牌堆顶并获得 2 分）',
						when: { deck_nonempty: true },
						effect: [
							{ op: 'score', n: 2 },
							{ op: 'attrition_prelude', n: 1, targets: ['苏联'] },
							{ op: 'play_prelude_top' },
						],
					},
					{ key: 'skip', label: '跳过', effect: [] },
				],
			}],
		},
	},

	/*
	 * [紧张度+1] 在<乌克兰>征召陆军。
	 * [紧张度+2][弃置1张[建设陆军]] 在<巴尔干>征召陆军。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   tension +1/+2       <- 18408 天津事变 seg1 / 18401
	 *   recruit space army  <- 18309 波兰动员 / 18400 九一八事变
	 *   filter:'build'      <- 正式局 cost.filter:'build'（rules.js:35766，17900 八月风暴）
	 *   同段多代价          <- 18405 卢沟桥事变 seg2
	 *   两段式征召          <- 18408 / 18401
	 */
	'18000': {
		name: '吞并比萨拉比亚',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'recruit', space: '乌克兰', type: 'army', n: 1 }],
		},
		seg2: {
			cost: [
				{ op: 'tension', delta: 2 },
				{ op: 'discard_hand', n: 1, filter: 'build' },
			],
			effect: [{ op: 'recruit', space: '巴尔干', type: 'army', n: 1 }],
		},
	},

	/*
	 * [紧张度+1] 在<罗斯>征召陆军。
	 * [紧张度+2][弃置1张[建设陆军]] 在<东欧>征召陆军。
	 *
	 * 与 18000《吞并比萨拉比亚》完全同构，只换地区（乌克兰→罗斯、巴尔干→东欧）。
	 * 复用参考同 18000：18408/18401 tension、18309/18400 recruit、
	 *   正式局 cost.filter:'build'（17900 八月风暴）、18405 同段多代价。
	 */
	'18001': {
		name: '吞并波罗的海国家',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'recruit', space: '罗斯', type: 'army', n: 1 }],
		},
		seg2: {
			cost: [
				{ op: 'tension', delta: 2 },
				{ op: 'discard_hand', n: 1, filter: 'build' },
			],
			effect: [{ op: 'recruit', space: '东欧', type: 'army', n: 1 }],
		},
	},

	/*
	 * [紧张度-1][持续] 若苏联未对日本发起战斗，日本对苏联发起战斗后：其失去4分。
	 * [除非弃置1张手牌] 从日本前奏牌堆打出[日苏中立条约]。（seg2 跨牌堆，后补）
	 *
	 * 18407 的镜像；owner/target 互换。
	 */
	'18006': {
		name: '苏日中立条约',
		persistent: true,
		seg1: {
			cost: [{ op: 'tension', delta: -1 }],
			effect: [{ op: 'soviet_japan_pact', owner: '苏联', target: '日本', points: 4 }],
		},
		seg2: {
			/* 18407 的镜像：除非苏联弃1张手牌，否则从日本牌堆打出 18407 */
			blocker: {
				targets: ['苏联'],
				cost: { op: 'discard_hand', n: 1 },
				label: '除非苏联弃置 1 张手牌（阻止日本打出条约）',
			},
			effect: [{
				op: 'search_deck', deck: 'prelude',
				fromNation: '日本', card: '18407', to: 'play',
			}],
		},
	},

	/*
	 * [紧张度-1] <中国东北>增加1个计分标记。
	 * [失去2分] 在<中国东北>征召1支陆军。
	 *
	 * 注意：这是【前奏版】18410；正式局另有同名响应卡 15434。
	 * 前奏局按卡名删除正式牌时会跳过 PRELUDE 类型（见 state.js strip_formal_cards），
	 * 所以两者不会互相误伤。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   marker            <- 现有 op（复用正式 add_marker，参与正式计分）
	 *   recruit 中国东北   <- 18400 九一八事变 seg1
	 *   tension -1 代价    <- 18406 仆从国军 seg1
	 *   score -2 代价      <- 18412 近卫文麿 seg2
	 */
	'18410': {
		name: '伪满洲国',
		seg1: {
			cost: [{ op: 'tension', delta: -1 }],
			effect: [{ op: 'marker', space: '中国东北', delta: 1 }],
		},
		seg2: {
			cost: [{ op: 'score', n: -2 }],
			effect: [{ op: 'recruit', space: '中国东北', type: 'army' }],
		},
	},

	/*
	 * [紧张度+1] 获得1分。[除非英国或美国弃置1张手牌] 获得3分。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   blocker 三字段  <- 14903 进军莱茵兰（targets/cost/label）
	 *   score +1/+3     <- 18309 波兰动员 / 18403 帝国陆军航空队
	 *   tension +1      <- 18402 / 18408
	 *   多目标队列      <- engine.askBlocker 的 answerers（首次由本牌使用）
	 *
	 * 英国/美国同属 allies，同一玩家角色连续回答，无跨玩家让权问题。
	 */
	'18409': {
		name: '天羽声明',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'score', n: 1 }],
		},
		seg2: {
			blocker: {
				targets: ['英国', '美国'],
				cost: { op: 'discard_hand', n: 1 },
				label: '除非英国或美国弃置 1 张手牌',
			},
			effect: [{ op: 'score', n: 3 }],
		},
	},

	/*
	 * 选择并弃置至多3张手牌，摸等量牌。[失去2分] 改为洗入牌堆。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   弃至多3张   <- discard_hand atMost（先验 _test_else_atmost 已验）
	 *   洗回正式牌堆 <- 17812 亚洲人力储备 step='deck'（同一实例 id 置底）
	 *   摸等量牌     <- draw nFrom:'discarded'（抽新牌，数量=弃牌数）
	 *   失去2分      <- 18412 近卫文麿 seg2（score -2）
	 *   跳过仍抽牌   <- seg2.elseEffect（先验已验）
	 *
	 * 时序：seg1 弃牌并记录 discarded -> seg2 决策：
	 *   付2分 -> discarded_to_deck 洗回 + 抽 discarded.length 张新牌
	 *   不付  -> elseEffect 直接抽 discarded.length 张新牌
	 */
	'18411': {
		name: '血盟团事件',
		seg1: {
			cost: [{ op: 'discard_hand', n: 3, atMost: true }],
			effect: [],
		},
		seg2: {
			cost: [{ op: 'score', n: -2 }],
			effect: [
				{ op: 'discarded_to_deck' },
				{ op: 'draw', nFrom: 'discarded' },
			],
			elseEffect: [
				{ op: 'draw', nFrom: 'discarded' },
			],
		},
	},

	/*
	 * [紧张度+1] 美国损耗3张前奏牌。
	 * [紧张度-1][失去2分] 日本损耗1张前奏牌。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   attrition_prelude targets <- 18305 意大利煤炭禁运 / 18401 非暴力不合作
	 *   tension ±1 代价           <- 18401 / 18406
	 *   score -2 代价             <- 18412 近卫文麿 seg2
	 *   同段多代价                <- 18405 卢沟桥事变 seg2
	 *
	 * seg2.cost 里的 tension -1 确实对日本有利，但牌面方括号一律走 cost，
	 * 引擎只做 Math.max(0, tension+delta)，负数照减（18406 已验证）。
	 */
	'18408': {
		name: '天津事变',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'attrition_prelude', n: 3, targets: ['美国'] }],
		},
		seg2: {
			cost: [{ op: 'tension', delta: -1 }, { op: 'score', n: -2 }],
			effect: [{ op: 'attrition_prelude', n: 1, targets: ['日本'] }],
		},
	},

	/*
	 * [紧张度+2] 在<中国东部>消灭1支中国陆军。
	 * [紧张度+3][弃置1张手牌] 在<中国东部>征召陆军。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   onlyNation:'中国'  <- 15433 皖南事变（pick_enemy_army_then_eliminate）
	 *   eliminate 基础结构 <- 18310 唯有荣誉（space/type + 紧张度代价）
	 *   seg2 多代价        <- 18412 近卫文麿 seg2
	 *   recruit 中国东部   <- 18400 九一八事变 seg1
	 */
	'18405': {
		name: '卢沟桥事变',
		seg1: {
			cost: [{ op: 'tension', delta: 2 }],
			effect: [{
				op: 'eliminate', space: '中国东部', type: 'army', onlyNation: '中国',
			}],
		},
		seg2: {
			cost: [{ op: 'tension', delta: 3 }, { op: 'discard_hand', n: 1 }],
			effect: [{ op: 'recruit', space: '中国东部', type: 'army' }],
		},
	},

	/*
	 * 弃置1张[响应卡]：获得2分。[紧张度+1] 打出1张[响应卡]。摸1张牌。
	 *
	 * 复用参考（每次复用都给出对象）：
	 *   弃1张响应卡  <- 15412 御前会议（正式局 cost:{discard:1, filter:'response'}）
	 *   打出响应卡   <- place_response_from_hand（前奏 op，engine.js 1031）+ 15412 jp_facedown_play
	 *   摸1张牌      <- 18301 不信任动议案 draw + 裁定⑨（没写"前奏"就是正式牌）
	 * 两段都是"弃响应卡换效果"；这里分两步提交，不做 15412 的一步式弹窗。
	 */
	'18404': {
		name: '黑龙会',
		seg1: {
			cost: [{ op: 'discard_hand', n: 1, filter: 'response' }],
			effect: [{ op: 'score', n: 2 }],
		},
		seg2: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [
				{ op: 'place_response_from_hand' },
				{ op: 'draw', n: 1 },
			],
		},
	},

	/*
	 * 获得1分 或 在陆地地区部署1支空军。
	 *
	 * 复用参考：
	 *   choice 二选一          <- 14900 德奥合并（options 的 key/label/when/effect）
	 *   “得分 or 部署空军”语义 <- 18315 英联邦空军训练计划（无可部署地区时只留得分）
	 *   deploy_air 无地区候选  <- 14908 作战指挥条令 / 18303 妇女志愿服务团
	 *
	 * 新增参数 terrain:'land'：can_deploy_air 默认允许海域（有载体即可），
	 * 牌面限定“陆地地区”必须在候选层过滤。不新增 op。
	 */
	'18403': {
		name: '帝国陆军航空队',
		seg1: {
			effect: [{ op: 'choice', options: [
				{ key: 'score', label: '获得 1 分',
				  effect: [{ op: 'score', n: 1 }] },
				{ key: 'air', label: '在陆地地区部署 1 支空军',
				  effect: [{ op: 'deploy_air', terrain: 'land', n: 1 }] },
			] }],
		},
	},

	/*
	 * [紧张度+1] 在<硫磺岛>相邻地区征召1支海军。
	 *
	 * 复用参考：18302《斯卡帕湾打捞》（adjacentOf + recruit navy），只换锚点地区。
	 * 按已定口径，recruit 不预筛：候选是<硫磺岛>的相邻地区，
	 * 实际能否征召由 recruit_piece 报原因。
	 */
	'18402': {
		name: '撕毁海军条约',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'recruit', adjacentOf: '硫磺岛', type: 'navy', n: 1 }],
		},
	},

	/*
	 * 英国损耗3张前奏牌。[除非英国弃置1张手牌] 英国损耗2张前奏牌。
	 *
	 * 两段式损耗，不是付代价改数值：
	 *   seg1 无条件损耗 3；
	 *   seg2 是独立的「除非」条款，付了就整段跳过（只损耗3），
	 *        不付就第二段生效（再损耗2，共5）。
	 *
	 * 复用参考：
	 *   blocker —— 14903《进军莱茵兰》（targets / cost / label 三字段）
	 *   attrition_prelude 带 targets —— 18305《意大利煤炭禁运》seg2
	 */
	'18401': {
		name: '非暴力不合作运动',
		seg1: {
			effect: [{ op: 'attrition_prelude', n: 3, targets: ['英国'] }],
		},
		seg2: {
			blocker: {
				targets: ['英国'],
				cost: { op: 'discard_hand', n: 1 },
				label: '除非英国弃置 1 张手牌',
			},
			effect: [{ op: 'attrition_prelude', n: 2, targets: ['英国'] }],
		},
	},

	/*
	 * [紧张度+1] 检视牌堆前10张，选择并打出1张[响应卡]。
	 * [弃置1张手牌][失去2分] 选择并将1张牌加入手牌。
	 *
	 * 「打出响应卡」= 从牌堆取出后【暗置到桌面】，正式游戏才生效。
	 */
	'18412': {
		name: '近卫文麿上台组阁',
		/*
		 * 【2026-11-28 修正】
		 * 原实现 seg1 用 type:'RESPONSE' 在候选层过滤 —— 只显示响应卡，
		 * 且 seg2 从整个牌堆重新选 —— 都不符合牌面。
		 *
		 * 新口径（仿德国 14907 威廉皇帝学会的客户端检索）：
		 *   seg1 检视前 10 张【全部显示】（pickType 不过滤候选），
		 *        但只有响应卡能确认（客户端按钮 + 服务端二次校验）；
		 *        选中的响应卡暗置桌面。
		 *   seg2 从【余下 9 张】（fromPeek，帧级传递）选 1 张入手。
		 */
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{
				op: 'search_deck', n: 1, topN: 10,
				pickType: 'RESPONSE', to: 'table_response',
			}],
		},
		seg2: {
			cost: [{ op: 'discard_hand', n: 1 }, { op: 'score', n: -2 }],
			effect: [{ op: 'search_deck', fromPeek: true, n: 1, to: 'hand' }],
		},
	},

	/*
	 * [紧张度+1] 检视牌堆前10张，选择并打出1张[状态卡] 或 将1张牌置入手牌。
	 *
	 * 「打出状态卡」需要接入正式期的 activate_status（含目标选择、响应窗口），
	 * 与 pending_script 深度耦合，暂缓 —— 该分支 disabled 置灰，先提供「置入手牌」。
	 */
	/*
	 * [紧张度+1] 检视牌堆前10张，选择并打出1张[状态卡] 或 将1张牌置入手牌。
	 *
	 * 【2026-11-28 作者口径】不再二选一：直接检视牌堆顶 10 张，
	 * 选中的牌**按类型自动分派** —— 状态卡明置到桌面，其余置入手牌。
	 * 用 to:'auto' 表达，避免为这张牌单独写一个复合 op。
	 */
	'14907': {
		name: '威廉皇帝学会',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'search_deck', n: 1, topN: 10, to: 'auto' }],
		},
	},

	/* 获得1分。部署1支空军。（未指定地区 -> 点地图选） */
	'14908': {
		name: '作战指挥条令',
		seg1: {
			effect: [
				{ op: 'score', n: 1 },
				{ op: 'deploy_air', n: 1 },
			],
		},
	},

	/* [紧张度+1] 建设1支海军。（未指定地区 -> 点地图选） */
	'14904': {
		name: '撕毁海军协定',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'build', type: 'navy', n: 1 }],
		},
	},

	/* [紧张度-1] 获得3分。 */
	'18304': {
		name: '一代人的和平',
		seg1: {
			cost: [{ op: 'tension', delta: -1 }],
			effect: [{ op: 'score', n: 3 }],
		},
	},

	/*
	 * [紧张度+1] 在<亚速尔>相邻地区征召1支海军。
	 * adjacentOf 展开成邻接格子（北海/南大西洋/北大西洋都是海域），
	 * 多候选由玩家选、单候选直接执行 —— 复用同一套 spaces 逻辑。
	 */
	'18302': {
		name: '斯卡帕湾打捞',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'recruit', adjacentOf: '亚速尔', type: 'navy', n: 1 }],
		},
	},

	/*
	 * 英国 或 法国 在<非洲南部>征召陆军。
	 * actor 数组 -> 挂起由玩家选执行国（pick_nation）。
	 */
	'18307': {
		name: '殖民帝国',
		seg1: {
			effect: [{
				op: 'recruit', space: '非洲南部', type: 'army', n: 1,
				actor: ['英国', '法国'],
			}],
		},
	},

	/*
	 * 英国 或 法国 在<非洲南部>征召陆军。
	 * [失去2分][持续] <非洲南部>的英国或法国陆军总是处于补给状态。
	 *
	 * ⚠ seg2 的「持续」尚未实装（需要挂到正式局的补给计算上），
	 *   目前只记录日志、不收 2 分代价，避免"付了钱没效果"。
	 */
	'18308': {
		name: '法国殖民地基地',
		/* 【持续】前奏结束时明置到状态区（效果本身由 status_aura 实现） */
		persistent: true,
		seg1: {
			effect: [{
				op: 'recruit', space: '非洲南部', type: 'army', n: 1,
				actor: ['英国', '法国'],
			}],
		},
		seg2: {
			/* [失去2分][持续] <非洲南部>的英国或法国陆军总是处于补给状态 */
			cost: [{ op: 'score', n: -2 }],
			effect: [{
				op: 'supply_immune',
				nations: ['英国', '法国'],
				type: 'army',
				space: '非洲南部',
			}],
		},
	},

	/*
	 * [紧张度+1][持续] 意大利发起战斗后，若为第1回合：其失去3分。
	 * [失去2分] 意大利损耗2张前奏牌。
	 *
	 * [持续] 部分走 ongoing 标记 + rules 的 battle 强制钩子（不问玩家）。
	 */
	'18305': {
		name: '意大利煤炭禁运',
		/* 【持续】前奏结束时明置到状态区（效果本身由 ongoing 标记实现） */
		persistent: true,
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'coal_ban', target: '意大利', untilTurn: 1 }],
		},
		seg2: {
			cost: [{ op: 'score', n: -2 }],
			effect: [{ op: 'attrition_prelude', n: 2, targets: ['意大利'] }],
		},
	},

	/*
	 * [紧张度+1] 摸2张前奏牌。[失去2分] 执行1个前奏行动阶段。
	 *
	 * 额外行动阶段 = 保留手牌、不摸牌、不换国，只把阶段拨回 action（方案 B）。
	 */
	'18301': {
		name: '不信任动议案',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'draw', n: 2, deck: 'prelude' }],
		},
		seg2: {
			cost: [{ op: 'score', n: -2 }],
			effect: [{ op: 'extra_action_phase', n: 1 }],
		},
	},

	/*
	 * 检视前奏牌堆顶3张牌，以任意顺序置于前奏牌堆顶或前奏牌堆底。
	 * [失去2分] 打出前奏牌堆顶的牌。
	 *
	 * 排列 UI 复用正式局 15215《卓越规划》（game.peek + view.peek + 排列框）。
	 */
	'18300': {
		name: '军情五处',
		seg1: {
			effect: [{ op: 'reorder_deck', deck: 'prelude', n: 3 }],
		},
		seg2: {
			cost: [{ op: 'score', n: -2 }],
			effect: [{ op: 'play_prelude_top', n: 1 }],
		},
	},

	/*
	 * [紧张度+1] 在<东欧>消灭1支敌方国家陆军。
	 * 多支可选时由玩家点地图自选（同 15316 佩塔尔二世即位）。
	 */
	'18310': {
		name: '唯有荣誉',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'eliminate', space: '东欧', type: 'army' }],
		},
	},

	/*
	 * [紧张度+1] 打出1张前奏手牌。[失去2分] 打出前奏牌堆顶的牌。
	 * 两段都是现成的「打出前奏牌」原子，只差来源（手牌 / 牌堆顶）。
	 */
	'18306': {
		name: '战争迫近',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'play_prelude_hand', n: 1 }],
		},
		seg2: {
			cost: [{ op: 'score', n: -2 }],
			effect: [{ op: 'play_prelude_top', n: 1 }],
		},
	},

	/*
	 * 在<不列颠><北海>部署1支空军。[失去2分] 在<北海>征召1支海军。
	 *
	 * 【2026-11-28 作者口径】两地区「之一」部署 1 支（不是各 1 支）：
	 *   · 两处都合法 -> 玩家点地图选一处
	 *   · 只有一处合法 -> 直接执行，不弹框
	 * 写法与 17727《西班牙国》同构（spaces = 候选地区列表）。
	 * 空军走 can_deploy_air 独立通道（载体 = 同格本国陆/海军）。
	 */
	'18303': {
		name: '妇女志愿服务团',
		seg1: {
			effect: [{ op: 'deploy_air', spaces: ['不列颠', '北海'], n: 1 }],
		},
		seg2: {
			cost: [{ op: 'score', n: -2 }],
			effect: [{ op: 'recruit', space: '北海', type: 'navy', n: 1 }],
		},
	},

	/* [紧张度+1] 打出1张前奏手牌 或 前奏牌堆顶的牌。
	   [弃置1张手牌] 检视牌堆，选择并将1张[战略卡]置入手牌。（seg2 待实现） */
	'14900': {
		name: '德奥合并',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{
				op: 'choice',
				label: '打出 1 张前奏手牌，或打出前奏牌堆顶',
				options: [
					{
						key: 'hand',
						label: '打出前奏手牌',
						when: { hand_nonempty: true },
						effect: [{ op: 'play_prelude_hand', n: 1 }],
					},
					{
						key: 'top',
						label: '打出前奏牌堆顶',
						when: { deck_nonempty: true },
						effect: [{ op: 'play_prelude_top', n: 1 }],
					},
				],
			}],
		},
		seg2: {
			cost: [{ op: 'discard_hand', n: 1 }],
			/* 牌面写 [战略卡]，2026-10-09 玩家口径 = 基本卡(BASIC) */
			effect: [{ op: 'search_deck', type: 'BASIC', n: 1 }],
		},
	},

	/* [紧张度+1] 在<东欧>征召1支陆军。[失去2分] <东欧>增加1个计分标记。 */
	'14901': {
		name: '瓜分捷克斯洛伐克',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'recruit', space: '东欧', type: 'army', n: 1 }],
		},
		seg2: {
			cost: [{ op: 'score', n: -2 }],
			effect: [{ op: 'marker', space: '东欧', delta: 1 }],
		},
	},

	/* [紧张度+1] 在<东欧>征召陆军。 */
	'18309': {
		name: '波兰动员',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'recruit', space: '东欧', type: 'army', n: 1 }],
		},
	},

	/* [紧张度+1] 在<巴尔干>征召陆军。[失去2分] <巴尔干>增加1个计分标记。 */
	'11300': {
		name: '入侵阿尔巴尼亚',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'recruit', space: '巴尔干', type: 'army', n: 1 }],
		},
		seg2: {
			cost: [{ op: 'score', n: -2 }],
			effect: [{ op: 'marker', space: '巴尔干', delta: 1 }],
		},
	},

	/* [紧张度+1] <巴尔干>增加1个计分标记。[失去2分] 在<巴尔干>征召陆军。 */
	'11310': {
		name: '维也纳仲裁',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'marker', space: '巴尔干', delta: 1 }],
		},
		seg2: {
			cost: [{ op: 'score', n: -2 }],
			effect: [{ op: 'recruit', space: '巴尔干', type: 'army', n: 1 }],
		},
	},

	/* [紧张度+1] 在<非洲东部>征召陆军。 */
	'11301': {
		name: '入侵埃塞俄比亚',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'recruit', space: '非洲东部', type: 'army', n: 1 }],
		},
	},

	/* [紧张度-1] 在<非洲北部>征召陆军。 */
	'11308': {
		name: '罗马协定',
		seg1: {
			cost: [{ op: 'tension', delta: -1 }],
			effect: [{ op: 'recruit', space: '非洲北部', type: 'army', n: 1 }],
		},
	},

	/* [紧张度+1] 苏联损耗4张前奏牌，意大利获得1分。 */
	'11302': {
		name: '反共产国际协定',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [
				{ op: 'attrition_prelude', n: 4, targets: ['苏联'] },
				{ op: 'score', n: 1 },
			],
		},
	},

	/* [紧张度-1] [除非美国弃置1张手牌] 获得3分。
	 * 两段分离（方案 B）：tension-1 只在 seg1 付一次，blocker 在 seg2，
	 * 避开 blocker 恢复重入 runSegment 重复 payCost 的引擎陷阱（同 18409）。 */
	'11306': {
		name: '美国优先',
		seg1: {
			cost: [{ op: 'tension', delta: -1 }],
		},
		seg2: {
			blocker: {
				targets: ['美国'],
				cost: { op: 'discard_hand', n: 1 },
				label: '除非美国弃置 1 张手牌',
			},
			effect: [{ op: 'score', n: 3 }],
		},
	},

	/* [紧张度+1] 在<地中海>征召1支海军。[若英国弃置1张手牌] 失去3分。
	 * 等效实现（用户裁定）：先 -3，再用标准 blocker「除非英国弃 1 张手牌，否则 +3」抵消，
	 * 复用 ask_enemy 实现字面「若英国弃牌 → 失3分」，零引擎改动。 */
	'11303': {
		name: '十二群岛基地',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [
				{ op: 'recruit', space: '地中海', type: 'navy', n: 1 },
				{ op: 'score', n: -3 },
			],
		},
		seg2: {
			blocker: {
				targets: ['英国'],
				cost: { op: 'discard_hand', n: 1 },
				label: '除非英国弃置 1 张手牌',
			},
			effect: [{ op: 'score', n: 3 }],
		},
	},

	/* [紧张度+1] 所有敌方国家损耗2张前奏牌。德国可打出前奏手牌中的[秃鹰军团]。 */
	'11304': {
		name: '空军军团',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [
				{ op: 'attrition_prelude', n: 2 },
				{ op: 'search_deck', deck: 'hand', fromNation: '德国',
					card: '14906', to: 'play' },
			],
		},
	},

	/* <地中海>或相邻地区每有1支意大利部队，获得1分。[紧张度+1] 获得3分。
	 * 相邻 = 阵营相邻（score_per_unit side:true -> region_spaces opt.side -> get_connections）。 */
	'11305': {
		name: '罗马梦',
		seg1: {
			effect: [{ op: 'score_per_unit', space: '地中海', side: true,
					nation: '意大利', n: 1 }],
		},
		seg2: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'score', n: 3 }],
		},
	},

	/* [紧张度+1] 获得1分。检视前奏牌堆，选择并打出其中的[空军军团]或[西班牙志愿军]。
	 * 检索置顶 + play_prelude_top：完整结算目标卡 seg1+seg2（含 11307 的 seg2 惩罚），
	 * 不动 to:'play'（只 seg1 的代打语义保持不变）。 */
	'11309': {
		name: '西班牙政变',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [
				{ op: 'score', n: 1 },
				{ op: 'search_deck', deck: 'prelude', cards: ['11304', '11307'], to: 'top' },
				{ op: 'play_prelude_top', cards: ['11304', '11307'] },
			],
		},
	},

	/* [紧张度+1] 日本损耗3张前奏牌。[除非日本弃置1张手牌] 紧张度+2。 */
	'17208': {
		name: '南京保卫战',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'attrition_prelude', n: 3, targets: ['日本'] }],
		},
		seg2: {
			blocker: {
				targets: ['日本'],
				cost: { op: 'discard_hand', n: 1 },
				label: '除非日本弃置 1 张手牌',
			},
			effect: [{ op: 'tension', delta: 2 }],
		},
	},

	/* [紧张度+1] 日本损耗3张前奏牌。[除非日本弃置1张手牌] 日本损耗3张前奏牌。 */
	'17209': {
		name: '淞沪会战',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'attrition_prelude', n: 3, targets: ['日本'] }],
		},
		seg2: {
			blocker: {
				targets: ['日本'],
				cost: { op: 'discard_hand', n: 1 },
				label: '除非日本弃置 1 张手牌',
			},
			effect: [{ op: 'attrition_prelude', n: 3, targets: ['日本'] }],
		},
	},

	/* [紧张度+1] 日本损耗3张前奏牌。[除非日本弃置1张手牌] 日本损耗3张牌（正式牌）。 */
	'17210': {
		name: '武汉会战',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'attrition_prelude', n: 3, targets: ['日本'] }],
		},
		seg2: {
			blocker: {
				targets: ['日本'],
				cost: { op: 'discard_hand', n: 1 },
				label: '除非日本弃置 1 张手牌',
			},
			effect: [{ op: 'attrition_formal', n: 3, targets: ['日本'] }],
		},
	},

	/* [紧张度+1] 建设1支海军。 */
	'17202': {
		name: '两洋海军法案',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [{ op: 'build', type: 'navy', n: 1 }],
		},
	},

	/* [紧张度-1] 获得3分。 */
	'17203': {
		name: '美国中立法案',
		seg1: {
			cost: [{ op: 'tension', delta: -1 }],
			effect: [{ op: 'score', n: 3 }],
		},
	},

	/* 打出1张前奏手牌。[英国弃置1张手牌] 打出前奏牌堆顶的牌。
	 * 用户裁定字面「若」：英国弃牌 -> 美国才执行 seg2（blocker.invert 反向模式）。 */
	'17200': {
		name: '蒂泽德使团',
		seg1: {
			effect: [{ op: 'play_prelude_hand', n: 1 }],
		},
		seg2: {
			blocker: {
				targets: ['英国'],
				cost: { op: 'discard_hand', n: 1 },
				label: '若英国弃置 1 张手牌',
				invert: true,
			},
			effect: [{ op: 'play_prelude_top', n: 1 }],
		},
	},

	/* [紧张度+1] 所有敌方国家损耗1张前奏牌。获得1分。[除非任一敌方国家弃置1张手牌] 美国结束中立。 */
	'17201': {
		name: '隔离演说',
		seg1: {
			cost: [{ op: 'tension', delta: 1 }],
			effect: [
				{ op: 'attrition_prelude', n: 1 },
				{ op: 'score', n: 1 },
			],
		},
		seg2: {
			blocker: {
				enemies: true,
				cost: { op: 'discard_hand', n: 1 },
				label: '除非任一敌方国家弃置 1 张手牌',
			},
			effect: [{ op: 'end_neutrality', nation: '美国', reason: '隔离演说' }],
		},
	},
}

/* 17206 炉边谈话（US-P5a）：打出1张[大萧条]。获得1分。[弃置1张手牌] 检视前奏牌堆，选择并打出1张[大萧条]。
 * score 提前到嵌套打出之前（同 11309 先例）；seg2 两处 op 都带 tag 守卫，防牌堆无[大萧条]时误打顶牌。 */
EFFECTS['17206'] = {
	name: '炉边谈话',
	seg1: {
		effect: [
			{ op: 'score', n: 1 },
			{ op: 'play_prelude_hand', tag: '大萧条', n: 1, typeZh: '[大萧条]' },
		],
	},
	seg2: {
		cost: [{ op: 'discard_hand', n: 1 }],
		effect: [
			{ op: 'search_deck', deck: 'prelude', tag: '大萧条', to: 'top' },
			{ op: 'play_prelude_top', tag: '大萧条' },
		],
	},
}

/* 17204 振兴公共事业（US-P5b）：[持续][大萧条]检视牌堆前10张牌，选择并打出1张[状态卡]。
 * 第二段「打出[事件卡]后，可弃置[大萧条]和手牌共3张：打出1张[状态卡]」是正式局持续触发，
 * 走 rules.js 的 depression_offer + action_depression_play，非前奏 DSL。
 * seg1 照抄 18004 一国建成社会主义 seg1（topN:10 + pickType:'STATUS' + to:'auto'）。 */
EFFECTS['17204'] = {
	name: '振兴公共事业',
	persistent: true,
	seg1: {
		effect: [{ op: 'search_deck', n: 1, topN: 10, pickType: 'STATUS', to: 'auto' }],
	},
}

/* 17205 整顿经济（US-P5c）：[持续][大萧条]<美国>增加1个计分标记。
 * 第二段「计分阶段开始时，可弃置[大萧条]和手牌共3张：弃置[大萧盘的余波]」是正式局持续触发，
 * 走 rules.js 的 depression_offer + action_depression_play（follow:'discard_17555'），非前奏 DSL。
 * seg1 marker op 复用正式原子 add_marker（参与正式计分）。 */
EFFECTS['17205'] = {
	name: '整顿经济',
	persistent: true,
	seg1: {
		effect: [{ op: 'marker', space: '美国', delta: 1 }],
	},
}

/* 17207 民间资源保护（US-P5d）：[持续][大萧条]检视前奏牌堆，选择并打出1张[军备卡]。
 * 第二段「[军备卡][资源再分配]时，可弃置[大萧条]和手牌共2张：额外找出1张[战略卡]」是正式局触发，
 * 走 rules.js 的 resource_swap 内嵌额外找牌（[战略卡]=基本卡 BASIC），非前奏 DSL。
 * seg1 照抄 14903 进军莱茵兰 seg1（deck:'prelude' + type:'ARMAMENT' + to:'table_response'）。 */
EFFECTS['17207'] = {
	name: '民间资源保护',
	persistent: true,
	seg1: {
		effect: [{ op: 'search_deck', deck: 'prelude', n: 1, type: 'ARMAMENT', to: 'table_response' }],
	},
}

module.exports = { EFFECTS, TAGS }
