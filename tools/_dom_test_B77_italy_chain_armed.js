/*
 * B77 真盘面 × 真客户端：卡佩里尼免费打出电动潜艇后，
 * 「结束本步」框不得挤掉 armed_offer 的「打出鱼雷/潜艇基地」框。
 *
 * 用真实 game 17 存档（含 delegate.awaitingPlay.played + armed_offers 两张卡）。
 * 断言：
 *   A ★★ ask_box 显示「打出《G7e 鱼雷》/《波尔多潜艇基地》」而非「结束本步」
 *   B ★★ ask_state.kind === 'armed_offer'
 *   C ★★ 点鱼雷「打出」→ 派发 use_armed_offer{card:15212...}
 *   D armed_offer 消失后 italy_chain「结束本步」框恢复（让位可逆）
 */
const path=require('path');const fs=require('fs')
const ROOT=path.join(__dirname,'..');const MOD=path.join(ROOT,'server-official','public','quartermaster-sub-wars')
const R=require(path.join(MOD,'rules.js'))
const DB=require(path.join(ROOT,'server-official','node_modules','better-sqlite3'))
let JSDOM;try{({JSDOM}=require(path.join(ROOT,'server-official','node_modules','jsdom'))||require('jsdom'))}catch(e){try{({JSDOM}=require('jsdom'))}catch(e2){console.log('⚠ 需 jsdom');process.exit(2)}}
let pass=0,fail=0
const ok=(m,c,extra)=>{if(c){pass++;console.log('  ✓ '+m)}else{fail++;console.log('  ✗ '+m+(extra!==undefined?'  | '+JSON.stringify(extra):''))}}

/* 真盘面 */
const db=new DB(path.join(ROOT,'server-official','db'),{readonly:true})
const row=db.prepare('select state from game_state where game_id=17').get()
if(!row){console.log('⚠ game17 不存在');process.exit(2)}
const g=JSON.parse(row.state)
const view=R.view(g,'Axis')
console.log('盘面: awaitingPlay=',JSON.stringify(g.delegate&&g.delegate.awaitingPlay),
  '| armed cards=',JSON.stringify((view.armed_offer&&view.armed_offer.cards||[]).map(c=>c.name)),
  '| canFinish=',!!(view.italy_chain&&view.italy_chain.canFinish))

function mount(v){
 const dom=new JSDOM(fs.readFileSync(path.join(MOD,'play.html'),'utf8'),{
  runScripts:'dangerously',url:'http://localhost/quartermaster-sub-wars/play.html',pretendToBeVisual:true,
  beforeParse(win){Object.defineProperty(win,'innerWidth',{value:1400,configurable:true})
   win.player='Axis';win.me=null;win.players=[];win.game_id=17;win.view=null;win.sent=[]
   win.send_action=(a,arg)=>{win.sent.push({a,arg})};win.send_query=()=>{};win.send_chat=()=>{}
   win.update_log=()=>{};win.matchMedia=()=>({matches:false,addListener(){},removeListener(){}})}
 })
 const win=dom.window
 const inject=c=>{const s=win.document.createElement('script');s.textContent=c;win.document.body.appendChild(s)}
 inject(fs.readFileSync(path.join(MOD,'data.js'),'utf8'))
 inject(fs.readFileSync(path.join(MOD,'layout.js'),'utf8'))
 inject(fs.readFileSync(path.join(MOD,'play.js'),'utf8'))
 return win
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))

;(async()=>{
 const win=mount(view);await sleep(250);win.view=view;win.on_update();await sleep(200)
 const doc=win.document
 const btns=[...doc.querySelectorAll('button')].map(b=>(b.textContent||'').trim())
 console.log('\n=== A. ask_box 内容 ===')
 console.log('  buttons=',JSON.stringify(btns.filter(t=>t&&t.length<40).slice(0,12)))
 const torp=btns.find(t=>/鱼雷/.test(t)), base=btns.find(t=>/潜艇基地/.test(t))
 const finish=btns.find(t=>/结束本步/.test(t))
 ok('★★ 显示「打出《G7e 鱼雷》」按钮',!!torp,torp||btns.slice(0,8))
 ok('★★ 显示「打出《波尔多潜艇基地》」按钮',!!base,base||btns.slice(0,8))
 ok('★★ 不再显示「结束本步」（让位 armed_offer）',!finish,finish)
 console.log('\n=== B. ask_state ===')
 const askBox=doc.getElementById('ask_box'); const askText=(askBox&&askBox.textContent||''); console.log('  ask_box text=',JSON.stringify(askText.slice(0,120)))
 ok('★★ ask_box 由 armed_offer 占用（含打出提示、无结束本步）',/打出《|打出/.test(askText)&&!/结束本步/.test(askText),askText.slice(0,120))
 console.log('\n=== C. 点鱼雷打出 → send_action ===')
 win.sent=[];const tb=[...doc.querySelectorAll('button')].find(b=>/鱼雷/.test(b.textContent||''))
 if(tb)tb.click();await sleep(150)
 const s=win.sent.find(x=>x.a==='use_armed_offer')
 console.log('  sent=',JSON.stringify(win.sent))
 ok('★★ 派发 use_armed_offer（鱼雷）',!!s&&String(s.arg.card).indexOf('15212')===0,JSON.stringify(win.sent))
 console.log('\n=== D. armed_offer 消失后「结束本步」恢复 ===')
 win.sent=[];win.view=JSON.parse(JSON.stringify(view));win.view.armed_offer=null
 win.on_update();await sleep(150)
 const finish2=[...doc.querySelectorAll('button')].find(b=>/结束本步/.test(b.textContent||''))
 ok('armd 消失后恢复「结束本步」按钮',!!finish2,btns.slice(0,8))
 console.log('\n'+(fail===0?'ALL PASS（'+pass+' 项）':fail+' FAIL / '+pass+' PASS'))
 process.exitCode=fail?1:0
})()
