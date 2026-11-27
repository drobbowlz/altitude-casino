const E=require('../src/engine.js');
let s=12345;E.setRng(n=>{s^=s<<13;s^=s>>>17;s^=s<<5;return Math.floor(((s>>>0)/4294967296)*n);});
const g=new E.Blackjack({},1e12);const c={hands:0,win:0,lose:0,push:0,bj:0,bust:0,dbl:0,split:0,sur:0};
for(let i=0;i<2e6;i++){g.start([0,100,0]);if(g.state==='insurance')g.insurance({});
 while(g.state==='playing'){const a=g.advice();if(a==='double')c.dbl++;if(a==='split')c.split++;g.act(a);}
 for(const h of g.spots[1].hands){c.hands++;const r=h.result;if(r==='win'||r==='bj'){c.win++;if(r==='bj')c.bj++;}else if(r==='push')c.push++;else{c.lose++;if(r==='bust')c.bust++;if(r==='surrender')c.sur++;}}}
for(const k in c)if(k!=='hands')console.log(k,(100*c[k]/c.hands).toFixed(2)+'%');
// UTH avg bet
const u=new E.UTH({min:1,max:1e9},1e12);let tot=0,N=60000;for(let i=0;i<N;i++){u.start(1,0);while(u.state!=='betting')u.act(u.advice().act);tot+=u.wagered;}
console.log('UTH avg total bet per hand (ante=1):',(tot/N).toFixed(3));
