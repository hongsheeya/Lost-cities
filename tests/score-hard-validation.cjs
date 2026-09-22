const fs=require('fs');const {Worker,isMainThread,parentPort,workerData}=require('worker_threads');
const {newGame,viewFor,applyAction}=require('../.sites-runtime/ai/engine.cjs');
const {searchAction}=require('../.sites-runtime/ai/search.cjs');
const previous=require('./baselines/ai-v5.cjs');
function rng(n){return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
if(!isMainThread){
 const rows=[];
 for(let i=0;i<workerData.seeds;i++)for(let seat=0;seat<2;seat++){
  const seed=workerData.offset+i;let g=newGame(rng(seed)),steps=0;const decision=rng(seed+171);
  const row={seed,seat,score:0,opponentScore:0,openingDiscards:[0,0],plays:[0,0],wagers:[0,0],maxDecisionMs:0};const turns=[0,0],highStarts=[[],[]];
  while(g.phase!=='result'){
   const actor=g.turn,index=actor===seat?0:1,start=performance.now();
   const a=index===0?searchAction(viewFor(g,actor),workerData.weights,decision):previous.chooseAction(viewFor(g,actor),'Hard',decision);
   if(!index)row.maxDecisionMs=Math.max(row.maxDecisionMs,performance.now()-start);
   if(a.type==='play'||a.type==='discard'){
    if(turns[index]++<5)row.openingDiscards[index]+=a.type==='discard';
    if(a.type==='play'){const card=g.players[actor].hand.find(c=>c.id===a.cardId);if(card.value>=7&&!g.players[actor].expeditions[card.color].length)highStarts[index].push(card.color);row.plays[index]++;row.wagers[index]+=g.players[actor].hand.find(c=>c.id===a.cardId).value===0;}
   }
   g=applyAction(g,actor,a);if(++steps>700)throw Error('cycle '+seed);
  }
  row.highOpenLosses=highStarts.map((colors,i)=>colors.filter(c=>g.results[0].scores[i===0?seat:1-seat][c]<0).length);row.losses=[Object.values(g.results[0].scores[seat]).filter(x=>x<0).length,Object.values(g.results[0].scores[1-seat]).filter(x=>x<0).length];row.score=g.results[0].totals[seat];row.opponentScore=g.results[0].totals[1-seat];rows.push(row);
 }
 parentPort.postMessage(rows);
}else (async()=>{
 const weights=JSON.parse(fs.readFileSync(process.argv[2]||'reports/score-candidate.json','utf8'));
 const chunks=[];let cursor=0;
 await Promise.all(Array.from({length:3},async()=>{while(cursor<Number(process.argv[3]||5)){const task=cursor++;const rows=await new Promise((resolve,reject)=>{const w=new Worker(__filename,{workerData:{weights,seeds:10,offset:Number(process.argv[4]||2900000)+task*10}});w.on('message',resolve);w.on('error',reject);w.on('exit',c=>{if(c)reject(Error('worker '+c))})});chunks.push(...rows);console.log('Hard holdout',chunks.length,'rounds')}}));
 const n=chunks.length,wins=chunks.filter(r=>r.score>r.opponentScore).length,draws=chunks.filter(r=>r.score===r.opponentScore).length;
 const sum=fn=>chunks.reduce((a,r)=>a+fn(r),0),score=sum(r=>r.score)/n,opponentScore=sum(r=>r.opponentScore)/n;
 const result={weights,rounds:n,wins,draws,losses:n-wins-draws,winRate:(wins+draws*.5)/n,meanScore:score,previousMeanScore:opponentScore,meanMargin:score-opponentScore,openingDiscards:[sum(r=>r.openingDiscards[0]),sum(r=>r.openingDiscards[1])],highOpenLosses:[sum(r=>r.highOpenLosses[0]),sum(r=>r.highOpenLosses[1])],roundsAbove80:[sum(r=>r.score>=80),sum(r=>r.opponentScore>=80)],losingExpeditions:[sum(r=>r.losses[0]),sum(r=>r.losses[1])],wagersPlayed:[sum(r=>r.wagers[0]),sum(r=>r.wagers[1])],maxDecisionMs:Math.max(...chunks.map(r=>r.maxDecisionMs)),eligible:wins+draws*.5>n/2&&score>opponentScore,rows:chunks.sort((a,b)=>a.seed-b.seed||a.seat-b.seat)};
 fs.writeFileSync('reports/score-hard-'+(process.argv[5]||'holdout')+'.json',JSON.stringify(result,null,2));console.log('HARD FINAL',JSON.stringify({...result,rows:undefined}));
})().catch(e=>{console.error(e);process.exit(1)});


