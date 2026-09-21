const fs=require('node:fs');
const {newGame,applyAction,viewFor}=require('../.sites-runtime/ai/engine.cjs');
const {plannerAction,DEFAULT_WEIGHTS}=require('../.sites-runtime/ai/planner.cjs');
const {chooseAction:old}=require('../.sites-runtime/ai/baseline.cjs');
function random(seed){let x=seed>>>0;return()=>{x=(x*1664525+1013904223)>>>0;return x/4294967296}}
function duel(seed,seat,weights,opponent='baseline'){
 const rng=random(seed),decision=random(seed^0x52ac),g0=newGame(rng);let g=g0,steps=0,ms=0,maxMs=0;
 while(g.phase!=='result'){
  const v=viewFor(g,g.turn),start=performance.now();
  const a=g.turn===seat?plannerAction(v,weights):opponent==='baseline'?old(v,'Hard',decision):plannerAction(v,opponent);
  const time=performance.now()-start;if(g.turn===seat){ms+=time;maxMs=Math.max(maxMs,time)}
  g=applyAction(g,g.turn,a);if(++steps>800)throw Error(`Cycle ${seed} ${seat}`);
 }
 const diff=g.results[0].totals[seat]-g.results[0].totals[1-seat];
 return {win:diff>0?1:diff===0?.5:0,diff,score:g.results[0].totals[seat],steps,ms,maxMs};
}
function evaluate(weights,seeds,offset=1,opponent='baseline'){
 const rows=[];for(let i=0;i<seeds;i++)for(let seat=0;seat<2;seat++)rows.push(duel(offset+i,seat,weights,opponent));
 return {rounds:rows.length,winRate:rows.reduce((n,x)=>n+x.win,0)/rows.length,meanMargin:rows.reduce((n,x)=>n+x.diff,0)/rows.length,meanScore:rows.reduce((n,x)=>n+x.score,0)/rows.length,maxDecisionMs:Math.max(...rows.map(x=>x.maxMs))};
}
const mode=process.argv[2]||'train';
if(mode==='train'){
 const rng=random(98117),candidates=[DEFAULT_WEIGHTS];
 for(let i=0;i<15;i++)candidates.push({future:[.4,.65,.9,1.1][Math.floor(rng()*4)],risk:[.3,.65,1][Math.floor(rng()*3)],denial:[.45,.8,1.1][Math.floor(rng()*3)],tempo:[.5,1.2,2][Math.floor(rng()*3)],drawThreshold:[.6,1.1,1.8][Math.floor(rng()*3)]});
 const results=[];
 for(let i=0;i<candidates.length;i++){
  const weights=candidates[i],baseline=evaluate(weights,16),selfPlay=evaluate(weights,8,501,DEFAULT_WEIGHTS);
  const fitness=baseline.winRate*.65+selfPlay.winRate*.35;
  results.push({weights,baseline,selfPlay,fitness});console.log('candidate',i,JSON.stringify(results.at(-1)));
 }
 results.sort((a,b)=>b.fitness-a.fitness);
 fs.mkdirSync('reports',{recursive:true});fs.writeFileSync('reports/ai-training.json',JSON.stringify({method:'seeded policy weight search with baseline and planner self-play',seed:98117,trainingRounds:results.length*48,results},null,2));
 fs.writeFileSync('src/game/ai-weights.json',JSON.stringify(results[0].weights,null,2));console.log('Selected',JSON.stringify(results[0]));
}else{
 const weights=JSON.parse(fs.readFileSync('src/game/ai-weights.json','utf8'));
 const result={weights,baseline:evaluate(weights,100,10001),selfPlay:evaluate(weights,50,20001,DEFAULT_WEIGHTS)};
 fs.writeFileSync('reports/ai-validation.json',JSON.stringify(result,null,2));console.log('UNSEEN VALIDATION',JSON.stringify(result));
}
