const E=require('../src/engine.js');
const C=s=>s.split(' ').map(x=>E.RANKS.indexOf(x[0])+13*E.SUITS.indexOf(x[1]));
const T=E.TRIPS_TABLES.A.pays; let fails=0;
function chk(name,p,d,b,h,exp){const ps=E.evalHand(C(p+' '+b)),ds=E.evalHand(C(d+' '+b));const {out,qual}=E.uthSettle(ps,ds,Object.assign({ante:10,blind:10,play:0,trips:0,folded:false},h),T);
 const ok=Object.keys(exp).every(k=>Math.abs(out[k]-exp[k])<1e-9);if(!ok)fails++;console.log(ok?'PASS':'FAIL',name,JSON.stringify(out),'qual',qual,'|',E.describe(ps),'vs',E.describe(ds));}
// player wins with flush, dealer qualifies (pair): ante 2x, play 2x, blind 3:2
chk('flush wins, blind 3:2','Ah 9h','Kc Kd','2h 5h Jh 7c 3s',{play:40},{ante:20,play:80,blind:25});
// player wins with pair, dealer no qualify: ante push, play wins, blind push
chk('dealer not qualify','Ah Ad','Kc Qd','2h 5s Jh 7c 3s',{play:40},{ante:10,play:80,blind:10});
// player loses, dealer not qualify: ante push, play+blind lose
chk('lose, no qualify -> ante push','9h 8d','Kc Qd','2h 5s Jh 7c 3s',{play:10},{ante:10,play:0,blind:0});
// tie: all push
chk('tie (board plays)','2c 3d','2d 3c','Ah Ks Qh Jc Ts',{play:30},{ante:10,blind:10,play:30});
// fold with trips: trips pays 3:1 on three of a kind
chk('fold but trips pays','7h 7d','Kc Kd','7c 2s 9h 4c Js',{folded:true,trips:5},{ante:0,blind:0,play:0,trips:20});
// royal: blind 500:1, trips 50:1
chk('royal','Ah Kh','2c 2d','Qh Jh Th 3c 4s',{play:40,trips:5},{blind:5010,trips:255,ante:20,play:80});
// straight wins: blind 1:1
chk('straight blind 1:1','9c 8d','Ac Ad','7h 6s 5c Kd 2s',{play:20},{blind:20,ante:20,play:40});
// two pair wins: blind push
chk('two pair blind push','Kc 9d','Qc Qd','Kh 9s 4c 2d 7s',{play:20},{blind:10,ante:20,play:40});
// kicker decides
chk('kicker','Ah 9d','Ac 8d','As Kd 7c 4h 2s',{play:40},{ante:20,play:80,blind:10});
console.log(fails?fails+' FAILED':'all settlement tests passed');
// strategy sanity
const pf=[['As 2d',1],['Kh 4h',1],['Kh 4d',0],['Kh 5d',1],['Qs 6s',1],['Qs 5s',0],['Qs 8d',1],['Qs 7d',0],['Js 8s',1],['Js Td',1],['Js 9d',0],['3c 3d',1],['2c 2d',0]];
let pfail=0;for(const [h,e] of pf){if(+E.uthPreflop(C(h))!==e){pfail++;console.log('preflop wrong',h)}}console.log(pfail?'preflop FAIL':'preflop chart ok');
