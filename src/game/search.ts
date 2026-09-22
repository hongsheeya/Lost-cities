import {applyAction,calculateExpeditionScore,shuffle,viewFor,type Action,type Card,type Game,type View} from './engine';
import {planHand,plannerAction,rankActions,unseenCards,type Weights} from './planner';

/** Sample only worlds consistent with visible cards. Actual hidden state is never supplied. */
export function sampleWorld(v:View,rng:()=>number):Game{
 const unknown=unseenCards(v),available=new Set(unknown.map(c=>c.id));
 const known=new Map<string,Card>();
 for(const event of v.events??[]){
  if(event.actor===v.me)continue;
  if(event.type==='draw'&&event.card&&available.has(event.card.id))known.set(event.card.id,event.card);
  else if(event.card)known.delete(event.card.id);
 }
 const enemyCount=v.players[1-v.me].handCount;
 const pinned=[...known.values()].slice(0,enemyCount);
 const shuffled=shuffle(unknown.filter(c=>!known.has(c.id)),rng);
 const enemy=[...pinned,...shuffled.splice(0,Math.max(0,enemyCount-pinned.length))];
 const players=v.players.map((p,i)=>({expeditions:p.expeditions,hand:i===v.me?p.hand:enemy})) as Game['players'];
 return {id:v.id,players,deck:shuffled.slice(0,v.deckCount),discards:v.discards,turn:v.turn,phase:v.phase,round:v.round,results:v.results,forbidden:v.forbidden,log:[],discarded:v.discarded,revision:v.revision,events:v.events};
}
function evaluate(g:Game,me:0|1,weights:Weights):number{
 if(g.phase==='result'||g.phase==='finished')return g.results.at(-1)!.totals[me]-g.results.at(-1)!.totals[1-me];
 return planHand(viewFor(g,me),Math.ceil(g.deck.length/2),weights).value-planHand(viewFor(g,(1-me) as 0|1),Math.ceil(g.deck.length/2),weights).value;
}
/** Expedition opening decisions are rolled out to the end, to value waiting for low cards. */
export function searchAction(v:View,weights:Weights,rng:()=>number,samples=6):Action{
 if(v.phase==='draw')return plannerAction(v,weights);
 const ranked=rankActions(v,weights);
 const lead=ranked[0].action;
 if(lead.type==='play'){
  const card=v.players[v.me].hand.find(c=>c.id===lead.cardId)!;
  const sequence=v.players[v.me].hand.filter(c=>c.color===card.color);
  // A sampled rollout must not postpone a wager in an already funded sequence.
  if(card.value===0&&sequence.reduce((n,c)=>n+c.value,0)>=20&&sequence.length<=Math.ceil(v.deckCount/2))return lead;
 }
 const seen=new Set<string>();
 const candidates=ranked.filter(x=>{
  if(x.score<ranked[0].score-7)return false;
  const action=x.action;
  const c='cardId' in action?v.players[v.me].hand.find(c=>c.id===action.cardId):undefined;
  const key=`${x.action.type}-${c?.color}-${c?.value}`;
  if(seen.has(key))return false;seen.add(key);return true;
 }).slice(0,3);
 if(candidates.length===1||v.deckCount<=1)return candidates[0].action;
 const totals=candidates.map(()=>0);
 const fullRound=v.deckCount>8&&candidates.some(x=>{
  const action=x.action;if(action.type!=='play')return false;
  const c=v.players[v.me].hand.find(c=>c.id===action.cardId)!;
  return !v.players[v.me].expeditions[c.color].length;
 });
 const sampleCount=fullRound?Math.max(samples,12):samples;
 for(let i=0;i<sampleCount;i++){
  const root=sampleWorld(v,rng);
  for(let j=0;j<candidates.length;j++){
   let g=applyAction(root,v.me,candidates[j].action);
   for(let turn=0;turn<(fullRound?160:3);turn++){
    if(g.phase==='result'||g.phase==='finished')break;
    if(g.phase==='play')g=applyAction(g,g.turn,plannerAction(viewFor(g,g.turn),weights));
    if(g.phase==='draw')g=applyAction(g,g.turn,plannerAction(viewFor(g,g.turn),weights));
   }
   totals[j]+=evaluate(g,v.me,weights);
  }
 }
 let best=0;
 const prior=fullRound?.05:.5;
 for(let i=1;i<candidates.length;i++)if(totals[i]/sampleCount+prior*candidates[i].score>totals[best]/sampleCount+prior*candidates[best].score)best=i;
 return candidates[best].action;
}
