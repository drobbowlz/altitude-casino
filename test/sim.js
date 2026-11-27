const E=require('../src/engine.js');
let s0=0x9e3779b9^Date.now(),s1=0x243f6a88,s2=0xb7e15162,s3=0x12345678;
function xr(){const t=s0^(s0<<11);s0=s1;s1=s2;s2=s3;s3=(s3^(s3>>>19))^(t^(t>>>8));return (s3>>>0)/4294967296;}
E.setRng(n=>Math.floor(xr()*n));
function simBJ(rules,N){
  const g=new E.Blackjack(rules,1e12); let wag=0,net=0,sq=0; const st={bj:0,dbl:0,split:0,sur:0,bust:0};
  for(let i=0;i<N;i++){
    const b0=g.bank; let ev=g.start([0,100,0]);
    if(g.state==='insurance') ev=g.insurance({});
    while(g.state==='playing'){ const a=g.advice(); if(a==='double')st.dbl++; if(a==='split')st.split++; if(a==='surrender')st.sur++; g.act(a);}
    const d=g.bank-b0; net+=d; sq+=d*d/1e4;
    const h=g.spots[1].hands; if(h[0].result==='bj')st.bj++; for(const x of h) if(x.result==='bust')st.bust++;
  }
  const mean=net/N/100, sd=Math.sqrt(sq/N-mean*mean);
  return {edge:(-mean*100).toFixed(3)+'%', se:(100*sd/Math.sqrt(N)).toFixed(3), est:E.bjHouseEdge(g.r).edge.toFixed(2)+'%', bjRate:(100*st.bj/N).toFixed(2)+'%', dbl:(100*st.dbl/N).toFixed(2)+'%', split:(100*st.split/N).toFixed(2)+'%', sur:(100*st.sur/N).toFixed(2)+'%', sd:sd.toFixed(3)};
}
const N=+process.argv[2]||2e6;
const t=Date.now();
console.log('BJ default (6D H17 DAS LS 3:2):', simBJ({},N));
console.log('BJ 6D S17 DAS LS:', simBJ({h17:false},N));
console.log('BJ 6D H17 6:5:', simBJ({bjPays:1.2},N/2));
console.log('secs',(Date.now()-t)/1000);
// UTH
function simUTH(N,trips){
  const g=new E.UTH({trips:'A',min:1,max:1e9},1e12); let net=0,sq=0,tnet=0; const fold={pre:0,flop:0,riv:0,fold:0};
  for(let i=0;i<N;i++){ const b0=g.bank; g.start(1,0);
    while(g.state!=='betting'){ const a=g.advice().act; if(a==='bet4')fold.pre++; if(a==='bet2')fold.flop++; if(a==='bet1')fold.riv++; if(a==='fold')fold.fold++; g.act(a);}
    const d=g.bank-b0; net+=d; sq+=d*d; }
  const mean=net/N, sd=Math.sqrt(sq/N-mean*mean);
  return {edgePerAnte:(-mean*100).toFixed(3)+'%', se:(100*sd/Math.sqrt(N)).toFixed(3), raise4:(100*fold.pre/N).toFixed(1)+'%', raise2:(100*fold.flop/N).toFixed(1)+'%', raise1:(100*fold.riv/N).toFixed(1)+'%', folds:(100*fold.fold/N).toFixed(1)+'%'};
}
const t2=Date.now(); const M=+process.argv[3]||200000;
console.log('UTH', simUTH(M)); console.log('secs',(Date.now()-t2)/1000);
