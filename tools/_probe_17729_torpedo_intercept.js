/* 只读探针：卡佩里尼→电动潜艇→鱼雷触发→英国15352拦→意大利16700反制→选地区 全链路 */
const path=require('path');const ROOT=path.join(__dirname,'..');const MOD=path.join(ROOT,'server-official','public','quartermaster-sub-wars');
const R=require(path.join(MOD,'rules.js'));const I=R._internal;const d=I.data;
const face=x=>String(x).split('#')[0];
function base(){
 const g=R.setup(1);g.opening=null;g.turn=3;g.turn_phase='play';g.nations_done=1;
 g.current_nation='意大利';g.active='Axis';g.play_done={};I.run_phase_entry(g,'play','意大利');
 g.hands['意大利']=['17729#1','16700#1'];
 g.discard['德国']=['15217#1'];
 g.hands['德国']=['15212#1'];
 /* 英国手牌有 15352 布莱切利园（拦截触发），需弃1张代价 */
 g.hands['英国']=['15352#1','15300#1'];
 /* 给德国一艘相邻补给海军，让鱼雷 ready 且能选海域 */
 const home=d.id_of('德国');I.set_supply_point(g,home,'axis',true);
 const navy='de_navy';g.location[navy]=home;g.piece_nation[navy]='德国';g.piece_type[navy]='navy';I.grant_supply(g,navy,g.turn);
 /* 英国海军在波罗的海邻海,供海战目标 */
 const bs=d.id_of('波罗的海');I.set_supply_point(g,bs,'allies',true);
 const uk='uk_navy';g.location[uk]=bs;g.piece_nation[uk]='英国';g.piece_type[uk]='navy';I.grant_supply(g,uk,g.turn);
 g.status_used={};g.log=[];I.refresh(g);
 return g
}
const dump=(g,t)=>{console.log('\n--- '+t+' ---');
 console.log(' delegate=',JSON.stringify(g.delegate&&g.delegate.awaitingPlay));
 console.log(' armed_offers=',JSON.stringify((g.armed_offers||[]).map(w=>({when:w.when,nation:w.nation,cards:(w.cards||[]).map(c=>c.card_id||c.card),pending:w.pending}))));
 console.log(' pending_armed_use=',JSON.stringify(g.pending_armed_use&&{card:g.pending_armed_use.card,via:g.pending_armed_use.via,outer:!!g.pending_armed_use.outer}));
 console.log(' log tail:',g.log.slice(-4).join(' | '));
};
const g=base();
console.log('=== 1. 意大利打卡佩里尼 ===');
R.action(g,'Axis','play_card',{card:'17729#1'});
console.log('=== 2. 德国选打出电动潜艇 ===');
R.action(g,'Axis','resolve_italy_chain',{choice:'play'});
console.log('=== 3. 德国真实打出电动潜艇(15217) ===');
R.action(g,'Axis','play_card',{card:'15217#1',target:'英国'});
dump(g,'潜艇打出后 armed 窗口');

console.log('\n=== 4. 德国点打出鱼雷(15212) ===');
R.action(g,'Axis','use_armed_offer',{card:'15212#1'});
dump(g,'点鱼雷后');
console.log(' pending_trigger(view Axis)=',JSON.stringify((()=>{const v=R.view(g,'Axis');return v.pending_trigger&&{nation:v.pending_trigger.nation,cands:(v.pending_trigger.candidates||[]).map(c=>c.card||c)};})()));

console.log('\n=== 5. 英国打出15352拦截（先到英国视角）===');
const vUK=R.view(g,'Allies');
console.log(' UK armed_offer=',JSON.stringify(vUK.armed_offer&&{when:vUK.armed_offer.when,nation:vUK.armed_offer.nation,cards:(vUK.armed_offer.cards||[]).map(c=>c.card)}));
R.action(g,'Allies','use_armed_offer',{card:'15352#1'});
dump(g,'英国打15352后');

console.log('\n=== 6. 意大利打16700反制15352 ===');
const vAX=R.view(g,'Axis');
console.log(' IT armed_offer=',JSON.stringify(vAX.armed_offer&&{when:vAX.armed_offer.when,nation:vAX.armed_offer.nation,cards:(vAX.armed_offer.cards||[]).map(c=>c.card)}));
R.action(g,'Axis','use_armed_offer',{card:'16700#1'});
dump(g,'意大利反制后');

console.log('\n=== 7. 恢复后 view 鱼雷 pending ===');
const v7=R.view(g,'Axis');
console.log(' armed_offer=',JSON.stringify(v7.armed_offer&&{cards:(v7.armed_offer.cards||[]).map(c=>c.card),pending:v7.armed_offer.pending}));
console.log(' actions=',JSON.stringify(Object.keys(v7.actions||{}).filter(a=>a.indexOf('armed')>=0)));

console.log('\n=== 8. 尝试选地区（view给的候选）===');
const cand=v7.armed_offer&&v7.armed_offer.pending&&v7.armed_offer.pending.candidates;
console.log(' cand=',JSON.stringify(cand));
if(cand&&cand.length){
 const b4=g.log.length;
 R.action(g,'Axis','use_armed_offer',{card:'15212#1',space:cand[0]});
 console.log(' new log:',JSON.stringify(g.log.slice(b4)));
 const v8=R.view(g,'Axis');
 console.log(' after armed_offer=',JSON.stringify(v8.armed_offer&&{pending:v8.armed_offer.pending,cands:v8.armed_offer.pending&&v8.armed_offer.pending.candidates}));
}
