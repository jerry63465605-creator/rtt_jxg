/* B78 第二版：在【同一个 DOM 会话】里走完 鱼雷→15352→16700→恢复→点地区，
 * 每步把真实引擎 view 灌进同一个 win.view，模拟玩家全程不刷新页面。 */
const path=require('path');const fs=require('fs')
const ROOT=path.join(__dirname,'..');const MOD=path.join(ROOT,'server-official','public','quartermaster-sub-wars')
const R=require(path.join(MOD,'rules.js'));const I=R._internal;const d=I.data
let JSDOM;try{({JSDOM}=require('jsdom'))}catch(e){({JSDOM}=require(ROOT+'/server-official/node_modules/jsdom'))}
let pass=0,fail=0;const ok=(m,c,x)=>{if(c){pass++;console.log('  ✓ '+m)}else{fail++;console.log('  ✗ '+m+(x!==undefined?'  | '+JSON.stringify(x):''))}}
const g=R.setup(1);g.opening=null;g.turn=3;g.turn_phase='play';g.nations_done=1;
g.current_nation='意大利';g.active='Axis';g.play_done={};I.run_phase_entry(g,'play','意大利');
g.hands['意大利']=['17729#1','16700#1'];g.discard['德国']=['15217#1'];g.hands['德国']=['15212#1'];g.hands['英国']=['15352#1','15300#1'];
I.set_supply_point(g,d.id_of('德国'),'axis',true);g.location['n1']=d.id_of('德国');g.piece_nation['n1']='德国';g.piece_type['n1']='navy';I.grant_supply(g,'n1',g.turn);
I.set_supply_point(g,d.id_of('波罗的海'),'allies',true);g.location['u1']=d.id_of('波罗的海');g.piece_nation['u1']='英国';g.piece_type['u1']='navy';I.grant_supply(g,'u1',g.turn);
I.refresh(g);
R.action(g,'Axis','play_card',{card:'17729#1'});
R.action(g,'Axis','resolve_italy_chain',{choice:'play'});
R.action(g,'Axis','play_card',{card:'15217#1',target:'英国'});
function mount(){const dom=new JSDOM(fs.readFileSync(path.join(MOD,'play.html'),'utf8'),{runScripts:'dangerously',url:'http://localhost/quartermaster-sub-wars/play.html',pretendToBeVisual:true,
 beforeParse(win){Object.defineProperty(win,'innerWidth',{value:1400,configurable:true});win.player='Axis';win.me=null;win.players=[];win.game_id=0;win.view=null;win.sent=[]
  win.send_action=(a,arg)=>{win.sent.push({a,arg})};win.send_query=()=>{};win.send_chat=()=>{};win.update_log=()=>{};win.matchMedia=()=>({matches:false,addListener(){},removeListener(){}})}})
 const win=dom.window;const inj=c=>{const s=win.document.createElement('script');s.textContent=c;win.document.body.appendChild(s)}
 inj(fs.readFileSync(path.join(MOD,'data.js'),'utf8'));inj(fs.readFileSync(path.join(MOD,'layout.js'),'utf8'));inj(fs.readFileSync(path.join(MOD,'play.js'),'utf8'));return win}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
;(async()=>{
 const win=mount();await sleep(250)
 const feed=async(side)=>{win.view=R.view(g,side);win.on_update();await sleep(120)}
 /* step1 鱼雷窗口（德国视角） */
 await feed('Axis')
 console.log('step1 cards=',JSON.stringify((win.view.armed_offer||{}).cards&&win.view.armed_offer.cards.map(c=>c.card)))
 /* 玩家点鱼雷 -> 我们同时驱动真实 engine + 捕获客户端派发 */
 win.sent=[];let btn=[...win.document.querySelectorAll('button')].find(b=>/鱼雷/.test(b.textContent||''))
 console.log('step1 fish btn=',!!btn)
 if(btn){btn.click();await sleep(80)}
 R.action(g,'Axis','use_armed_offer',{card:'15212#1'})
 /* step2 英国 15352 窗口（Allies 视角） -> 玩家点打出（带弃牌代价弹框，这里直接驱动 engine） */
 await feed('Allies')
 R.action(g,'Allies','use_armed_offer',{card:'15352#1',drop:['15300#1']})
 /* step3 意大利 16700 窗口（Axis 视角）—— 玩家点打出 */
 await feed('Axis')
 console.log('step3 cards=',JSON.stringify((win.view.armed_offer||{}).cards&&win.view.armed_offer.cards.map(c=>c.card)))
 btn=[...win.document.querySelectorAll('button')].find(b=>/一日之狮|16700/.test(b.textContent||''))
 console.log('step3 16700 btn=',!!btn)
 if(btn){btn.click();await sleep(80)}
 R.action(g,'Axis','use_armed_offer',{card:'16700#1'})
 /* step4 恢复鱼雷 pending space（Axis 视角） */
 await feed('Axis')
 console.log('\n=== step4 恢复后 ===')
 console.log(' view.armed_offer=',JSON.stringify(win.view.armed_offer&&{cards:win.view.armed_offer.cards.map(c=>c.card),pending:win.view.armed_offer.pending}))
 console.log(' client pending_armed=',JSON.stringify(win.pending_armed),'armed_resolving_card=',JSON.stringify(win.armed_resolving_card))
 const cand=win.view.armed_offer&&win.view.armed_offer.pending&&win.view.armed_offer.pending.candidates
 win.sent=[];if(cand&&cand.length) win.on_click_space({currentTarget:{space_id:cand[0]}});await sleep(100)
 console.log(' 点地区 sent=',JSON.stringify(win.sent))
 const s=win.sent.find(x=>x.a==='use_armed_offer')
 ok('★★ 全程不刷新后，点地区回传鱼雷(15212)',!!s&&String(s.arg.card).indexOf('15212')===0,s&&s.arg)
 console.log('\n'+(fail===0?'ALL PASS':fail+' FAIL'))
 process.exitCode=fail?1:0
})()
