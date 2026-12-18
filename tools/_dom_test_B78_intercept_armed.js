/*
 * B78 真盘面×真客户端：增强卡被多层拦截反制后，客户端选地区/选部队时
 * 是否把【正确的卡】回传给 use_armed_offer（bug：回传已作废的反制卡 -> 当前没有可打出的增强卡）。
 * 分两段：
 *  段1 用真实 game 17 存档（已恢复鱼雷 pending space）注入 DOM，模拟点高亮地区 -> 看 send_action 的 card。
 *  段2 断言 card 必须是窗口里的鱼雷实例，而非反制卡 16700。
 */
const path=require('path');const fs=require('fs')
const ROOT=path.join(__dirname,'..');const MOD=path.join(ROOT,'server-official','public','quartermaster-sub-wars')
const R=require(path.join(MOD,'rules.js'))
const DB=require(path.join(ROOT,'server-official','node_modules','better-sqlite3'))
let JSDOM;try{({JSDOM}=require('jsdom'))}catch(e){try{({JSDOM}=require(ROOT+'/server-official/node_modules/jsdom'))}catch(e2){console.log('⚠ 需 jsdom');process.exit(2)}}
let pass=0,fail=0;const ok=(m,c,x)=>{if(c){pass++;console.log('  ✓ '+m)}else{fail++;console.log('  ✗ '+m+(x!==undefined?'  | '+JSON.stringify(x):''))}}

/* 构造：鱼雷触发→英国拦→意大利反制→恢复，取恢复后的 view（真实引擎） */
const g=R.setup(1);g.opening=null;g.turn=3;g.turn_phase='play';g.nations_done=1;
g.current_nation='意大利';g.active='Axis';g.play_done={};R._internal.run_phase_entry(g,'play','意大利');
g.hands['意大利']=['17729#1','16700#1'];g.discard['德国']=['15217#1'];g.hands['德国']=['15212#1'];g.hands['英国']=['15352#1','15300#1'];
const d=R._internal.data;R._internal.set_supply_point(g,d.id_of('德国'),'axis',true);
const navy='n1';g.location[navy]=d.id_of('德国');g.piece_nation[navy]='德国';g.piece_type[navy]='navy';R._internal.grant_supply(g,navy,g.turn);
R._internal.set_supply_point(g,d.id_of('波罗的海'),'allies',true);
const uk='u1';g.location[uk]=d.id_of('波罗的海');g.piece_nation[uk]='英国';g.piece_type[uk]='navy';R._internal.grant_supply(g,uk,g.turn);
R._internal.refresh(g);
R.action(g,'Axis','play_card',{card:'17729#1'});
R.action(g,'Axis','resolve_italy_chain',{choice:'play'});
R.action(g,'Axis','play_card',{card:'15217#1',target:'英国'});
/* 鱼雷触发 */
R.action(g,'Axis','use_armed_offer',{card:'15212#1'});
/* 英国 15352 拦截，带弃牌代价 */
R.action(g,'Allies','use_armed_offer',{card:'15352#1',drop:['15300#1']});
/* 意大利 16700 反制 */
R.action(g,'Axis','use_armed_offer',{card:'16700#1'});
const view=R.view(g,'Axis');
console.log('恢复后 view.armed_offer=',JSON.stringify(view.armed_offer&&{cards:(view.armed_offer.cards||[]).map(c=>c.card),pending:view.armed_offer.pending}));

function mount(v){
 const dom=new JSDOM(fs.readFileSync(path.join(MOD,'play.html'),'utf8'),{runScripts:'dangerously',url:'http://localhost/quartermaster-sub-wars/play.html',pretendToBeVisual:true,
  beforeParse(win){Object.defineProperty(win,'innerWidth',{value:1400,configurable:true});win.player='Axis';win.me=null;win.players=[];win.game_id=0;win.view=null;win.sent=[]
   win.send_action=(a,arg)=>{win.sent.push({a,arg})};win.send_query=()=>{};win.send_chat=()=>{};win.update_log=()=>{};win.matchMedia=()=>({matches:false,addListener(){},removeListener(){}})}})
 const win=dom.window;const inj=c=>{const s=win.document.createElement('script');s.textContent=c;win.document.body.appendChild(s)}
 inj(fs.readFileSync(path.join(MOD,'data.js'),'utf8'));inj(fs.readFileSync(path.join(MOD,'layout.js'),'utf8'));inj(fs.readFileSync(path.join(MOD,'play.js'),'utf8'))
 return win
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
;(async()=>{
 const win=mount(view);await sleep(250);win.view=view;win.on_update();await sleep(200)
 const doc=win.document
 console.log('\n=== A. 恢复后 pending 与高亮 ===')
 console.log('  view.pending=',JSON.stringify(view.armed_offer&&view.armed_offer.pending))
 ok('恢复后鱼雷 pending need=space',!!(view.armed_offer&&view.armed_offer.pending&&view.armed_offer.pending.need==='space'),view.armed_offer&&view.armed_offer.pending)
 const cand=view.armed_offer&&view.armed_offer.pending&&view.armed_offer.pending.candidates
 console.log('\n=== B. 模拟点高亮地区 -> send_action ===')
 win.sent=[]
 const sid=cand&&cand[0]
 /* 直接调客户端 on_click_space（与点地图同路径） */
 if(sid!=null) win.on_click_space({currentTarget:{space_id:sid}})
 await sleep(120)
 console.log('  sent=',JSON.stringify(win.sent))
 const s=win.sent.find(x=>x.a==='use_armed_offer')
 ok('★★ 回传卡是鱼雷(15212)，不是反制卡(16700)',!!s&&String(s.arg.card).indexOf('15212')===0,s&&s.arg)
 ok('★★ 带 space 参数',!!s&&s.arg.space===sid,s&&s.arg)
 console.log('\n'+(fail===0?'ALL PASS（'+pass+' 项）':fail+' FAIL / '+pass+' PASS'))
 process.exitCode=fail?1:0
})()
