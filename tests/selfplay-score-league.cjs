const fs=require('node:fs');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const {newGame,applyAction,viewFor}=require('../.sites-runtime/ai/engine.cjs');
const {plannerAction}=require('../.sites-runtime/ai/planner.cjs');
const previous=require('./baselines/ai-v5.cjs');
const old=require('./baselines/ai-v4.cjs');
function rng(seed){let x=seed>>>0;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}}
const initial={future:1.24,risk:.96,denial:2.12,tempo:1.44,drawThreshold:2.5,retention:2,sequence:3.31,commitment:.33,safeProgress:7.3,patience:1,wagerOption:.8};
const ranges={future:[.7,1.8],risk:[.15,1.2],denial:[.8,2.8],tempo:[0,4],drawThreshold:[.1,2.5],retention:[2,16],sequence:[1,3.5],safeProgress:[0,9],patience:[.4,2.2],wagerOption:[.3,1.3]};
function evaluate({weights,opponents,seeds,offset}){
 const stats={rounds:0,wins:0,draws:0,score:0,opponentScore:0,openingDiscards:0,plays:0,cycles:0,losingExpeditions:0,highOpens:0};
 for(let o=0;o<opponents.length;o++)for(let i=0;i<seeds;i++)for(let seat=0;seat<2;seat++){
  let g=newGame(rng(offset+o*1000+i)),steps=0,opening=0;const decision=rng(offset+i+98117);
  while(g.phase!=='result'){
   const actor=g.turn,v=viewFor(g,actor),op=opponents[o];
   const action=actor===seat?plannerAction(v,weights):op==='v4'?previous.chooseAction(v,'Normal',decision):op==='v3'?old.chooseAction(v,'Normal',decision):plannerAction(v,op);
   if(actor===seat&&action.type==='play'){const card=v.players[seat].hand.find(c=>c.id===action.cardId);stats.highOpens+=!v.players[seat].expeditions[card.color].length&&card.value>=7;}if(actor===seat&&(action.type==='play'||action.type==='discard')){stats.plays+=action.type==='play';if(opening++<5)stats.openingDiscards+=action.type==='discard';}
   g=applyAction(g,actor,action);if(++steps>700){stats.cycles++;break;}
  }
  stats.rounds++;
  if(g.phase!=='result'){stats.score-=100;stats.opponentScore+=100;continue;}
  const a=g.results[0].totals[seat],b=g.results[0].totals[1-seat];stats.wins+=a>b;stats.draws+=a===b;stats.score+=a;stats.opponentScore+=b;stats.losingExpeditions+=Object.values(g.results[0].scores[seat]).filter(x=>x<0).length;
 }
 const winRate=(stats.wins+stats.draws*.5)/stats.rounds,meanScore=stats.score/stats.rounds,meanMargin=(stats.score-stats.opponentScore)/stats.rounds;
 return {...stats,winRate,meanScore,meanMargin,fitness:winRate*.35+meanMargin*.002+meanScore*.012-stats.losingExpeditions/stats.rounds*.025};
}
if(!isMainThread){try{parentPort.postMessage(evaluate(workerData))}catch(e){throw e}}
else{
 async function pool(jobs){
  const results=Array(jobs.length);let cursor=0;
  await Promise.all(Array.from({length:4},async()=>{
   while(cursor<jobs.length){
    const i=cursor++;
    results[i]=await new Promise((resolve,reject)=>{
     const w=new Worker(__filename,{workerData:jobs[i]});
     w.on('message',resolve);w.on('error',reject);
     w.on('exit',code=>{if(code)reject(Error('worker '+code))});
    });
   }
  }));
  return results;
 }
 function mutate(base,random,wide=false){return Object.fromEntries(Object.entries(ranges).map(([k,[lo,hi]])=>[k,Math.round(Math.max(lo,Math.min(hi,wide?lo+random()*(hi-lo):base[k]+(random()-.5)*(hi-lo)*.55))*100)/100]))}
 (async()=>{
  const random=rng(20260922),generations=[],hall=[initial],report={method:'evolutionary league self-play; parameter learning, not a neural network',seed:20260922,initial,generations};
  let population=[initial,...Array.from({length:19},()=>mutate(initial,random,true))];
  for(let generation=0;generation<3;generation++){
   const opponents=['v4','v3',initial,hall.at(-1)];
   const jobs=population.map(weights=>({weights,opponents,seeds:30,offset:2100000+generation*10000}));
   const results=await pool(jobs),ranking=population.map((weights,i)=>({weights,...results[i]})).sort((a,b)=>b.fitness-a.fitness);
   generations.push({generation,opponents,ranking});hall.push(ranking[0].weights);
   fs.mkdirSync('reports',{recursive:true});fs.writeFileSync('reports/score-training.json',JSON.stringify(report,null,2));
   console.log('Generation',generation+1,'rounds',(generation+1)*4800,'leader',JSON.stringify(ranking[0]));
   const elite=ranking.slice(0,3).map(x=>x.weights);population=[...elite,...Array.from({length:17},(_,i)=>mutate(elite[i%3],random))];
  }
  const finalists=generations.at(-1).ranking.slice(0,3).map(x=>x.weights);
  const selection=await pool([...finalists,initial].map(weights=>({weights,opponents:['v4','v3',hall[1],hall[2]],seeds:100,offset:2300000})));
  report.selection=finalists.map((weights,i)=>({weights,...selection[i]})).sort((a,b)=>b.fitness-a.fitness);report.controlSelection=selection[3];
  const chosen=report.selection[0].weights;
  // The winner is frozen before touching this holdout. Never choose another on these results.
  report.selected=chosen;
  const holdout=await pool([chosen,initial].map(weights=>({weights,opponents:['v4','v3'],seeds:200,offset:2700000})));
  report.holdout={candidate:holdout[0],control:holdout[1],offset:2700000};
  report.trainingRounds=14400;report.selectionRounds=3200;report.holdoutRounds=1600;
  report.eligible=holdout[0].cycles===0&&holdout[0].winRate>holdout[1].winRate&&holdout[0].meanScore>holdout[1].meanScore;
  fs.writeFileSync('reports/score-training.json',JSON.stringify(report,null,2));
  fs.writeFileSync('reports/score-candidate.json',JSON.stringify(chosen,null,2));
  console.log('FINAL',JSON.stringify({chosen,eligible:report.eligible,holdout:report.holdout}));
 })().catch(e=>{console.error(e);process.exit(1)});
}




