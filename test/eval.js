const E=require('../src/engine.js');
// 1) exhaustive 5-card category counts
const cnt=new Array(10).fill(0);
for(let a=0;a<52;a++)for(let b=a+1;b<52;b++)for(let c=b+1;c<52;c++)for(let d=c+1;d<52;d++)for(let e=d+1;e<52;e++)cnt[E.catOf(E.evalHand([a,b,c,d,e]))]++;
console.log('5-card counts', cnt.join(','));
console.log('expected     ', [1302540,1098240,123552,54912,10200,5108,3744,624,36,4].join(','));
// 2) 7-card eval == best of 21 five-card evals
let bad=0; const N=200000; const c7=new Array(10).fill(0);
for(let i=0;i<N;i++){const d=E.shuffle([...Array(52).keys()]).slice(0,7);const s7=E.evalHand(d);let best=-1;
 for(let x=0;x<7;x++)for(let y=x+1;y<7;y++){const f=d.filter((_,k)=>k!==x&&k!==y);best=Math.max(best,E.evalHand(f));}
 if(best!==s7){bad++; if(bad<4)console.log('MISMATCH',d.map(E.cardStr),E.describe(s7),E.describe(best));}
 c7[E.catOf(s7)]++;}
console.log('7-card mismatches:',bad,'of',N);
console.log('7-card sample % vs exact %');c7.forEach((n,i)=>console.log(E.CAT_NAME[i].padEnd(16),(100*n/N).toFixed(3),(100*E.SEVEN_FREQ[i]/E.SEVEN_TOTAL).toFixed(3)));
console.log('Trips edges', Object.entries(E.TRIPS_TABLES).map(([k,t])=>k+' '+t.name+' '+(100*E.tripsEdge(t.pays)).toFixed(3)+'%').join(' | '));
console.log('describe tests:', [['As','Ks','Qs','Js','Ts','2d','3c'],['Ah','2d','3c','4s','5h','9d','Kc'],['Kh','Kd','Ks','2c','2d','9h','9s']].map(h=>E.describe(E.evalHand(h.map(x=>E.RANKS.indexOf(x[0])+13*E.SUITS.indexOf(x[1]))))).join(' / '));
console.log('dealer outcomes up=6 H17', E.dealerOutcomes(6,true).map(x=>(x*100).toFixed(2)).join(' '));
console.log('dealer outcomes up=A H17', E.dealerOutcomes(11,true).map(x=>(x*100).toFixed(2)).join(' '));
console.log('P(BJ) 6D', (E.pBlackjack(6)*100).toFixed(3), 'insurance edge 6D', (E.insuranceEdge(6)*100).toFixed(2));
console.log('house edge default', E.bjHouseEdge(E.BJ_DEFAULT));
