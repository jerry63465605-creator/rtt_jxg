/* 只读探针：卡佩里尼打出德国电动潜艇(15217 ECON/潜艇行动)后，
 * 德国 G7e鱼雷(15212)/意大利 波尔多潜艇基地(17705) 的 armed_offer 窗口是否可打出。 */
const path=require('path');const MOD=path.join(__dirname,'..','server-official','public','quartermaster-sub-wars');
const rules=require(path.join(MOD,'rules.js'));const I=rules._internal;const data=I.data;

function base(){
 const g=rules.setup(1);g.opening=null;g.turn=3;g.turn_phase='play';g.nations_done=1;
 g.current_nation='意大利';g.active='Axis';g.play_done={};I.run_phase_entry(g,'play','意大利');
 g.hands['意大利']=['17729#1'];
 g.discard['德国']=['15217#1'];          /* 卡佩里尼捞出德国电动潜艇 */
 g.hands['德国']=['15212#1'];            /* 德国手牌有 G7e 鱼雷 */
 g.hands['意大利'].push('17705#1');      /* 意大利手牌有 波尔多潜艇基地 */
 g.status_used={};g.log=[];
 return g
}

console.log('=== 主场景：卡佩里尼打出电动潜艇后，鱼雷/潜艇基地窗口 ===');
const g=base();
rules.action(g,'Axis','play_card',{card:'17729#1'});          /* 意大利打卡佩里尼 */
rules.action(g,'Axis','resolve_italy_chain',{choice:'play'});/* 德国选打出电动潜艇 */
console.log('awaitingPlay=',JSON.stringify(g.delegate&&g.delegate.awaitingPlay));
/* 德国真实打出 15217 电动潜艇（ECON，需选敌国） */
const ec=rules.query(g,'Axis','econ_targets','电动潜艇');
console.log('econ_targets=',JSON.stringify(ec).slice(0,300));
rules.action(g,'Axis','play_card',{card:'15217#1',target:'英国'});
console.log('打出15217后 awaitingPlay=',JSON.stringify(g.delegate&&g.delegate.awaitingPlay));
const v=rules.view(g,'Axis');
console.log('armed_offers=',JSON.stringify(v.armed_offer||v.armed_offers));
console.log('view.actions=',JSON.stringify(Object.keys(v.actions||{})));
console.log('>>> 含 use_armed_offer?',Object.keys(v.actions||{}).some(a=>a.indexOf('armed_offer')>=0));

console.log('\n=== 对照A：直接打出电动潜艇（无卡佩里尼链）===');
const a=base();a.current_nation='德国';a.hands['德国']=['15217#1','15212#1'];a.hands['意大利']=['17705#1'];
rules.action(a,'Axis','play_card',{card:'15217#1',target:'英国'});
const va=rules.view(a,'Axis');
console.log('armed_offers=',JSON.stringify(va.armed_offer||va.armed_offers));
console.log('>>> 含 use_armed_offer?',Object.keys(va.actions||{}).some(x=>x.indexOf('armed_offer')>=0),
 '| 明细',JSON.stringify(Object.keys(va.actions||{}).filter(x=>x.indexOf('armed_offer')>=0)));
