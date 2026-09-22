import {COLORS,canPlay,calculateExpeditionScore,createDeck,type Action,type Card,type Color,type Piles,type View} from './engine';

export type Weights={future:number;risk:number;denial:number;tempo:number;drawThreshold:number;retention?:number;sequence?:number;commitment?:number;safeProgress?:number;patience?:number;wagerOption?:number};
export const DEFAULT_WEIGHTS:Weights={future:.72,risk:.65,denial:.75,tempo:1.2,drawThreshold:1.1};
export type Plan={value:number;cards:string[];colors:Color[];turns:number};
const sum=(cards:Card[])=>cards.reduce((n,c)=>n+c.value,0);

export function unseenCards(v:View):Card[]{
 const seen=new Set([...v.players[v.me].hand,...Object.values(v.discards).flat(),...v.players.flatMap(p=>Object.values(p.expeditions).flat())].map(c=>c.id));
 return createDeck().filter(c=>!seen.has(c.id));
}
export function turnBudget(v:View):number{
 // At draw time the current play is already spent. A discard draw may save a turn.
 return Math.max(0,v.phase==='draw'?Math.floor(v.deckCount/2):Math.ceil(v.deckCount/2));
}

/** Exact subset allocation of the known hand, plus conservative unknown-card value.
 * Every color competes for the SAME remaining turns, rather than claiming all of them.
 */
export function planHand(v:View,budget=turnBudget(v),weights=DEFAULT_WEIGHTS,unknown=unseenCards(v)):Plan{
 const player=v.players[v.me],enemy=v.players[1-v.me];
 const limit=Math.min(32,Math.max(0,budget));
 let dp:(Plan|null)[]=Array(limit+1).fill(null);dp[0]={value:0,cards:[],colors:[],turns:0};
 for(const color of COLORS){
  const ex=player.expeditions[color],last=ex.at(-1)?.value??0;
  const hand=player.hand.filter(c=>c.color===color&&canPlay(ex,c)).sort((a,b)=>a.value-b.value);
  const candidates=unknown.filter(c=>c.color===color&&c.value>last);
  const opposing=enemy.expeditions[color];
  const base=calculateExpeditionScore(ex),options:Plan[]=[];
  for(let mask=0;mask<1<<hand.length;mask++){
   const chosen=hand.filter((_,i)=>mask&(1<<i)),cost=chosen.length;
   if(cost>limit)continue;
   if(!ex.length&&!cost){options.push({value:0,cards:[],colors:[],turns:0});continue;}
   const combined=[...ex,...chosen];
   const multiplier=1+combined.filter(c=>!c.value).length;
   const exact=calculateExpeditionScore(combined);
   options.push({value:exact,cards:chosen.map(c=>c.id),colors:combined.length?[color]:[],turns:cost});
   const remaining=Math.max(0,limit-cost);
   // Opponent investments/commitment make contested unseen cards harder to obtain.
   const contest=opposing.length?Math.max(.35,1-opposing.filter(c=>!c.value).length*.18-.18):1;
   const probability=Math.min(.40,remaining/Math.max(1,unknown.length)*weights.future*contest);
   const futureCount=Math.min(remaining,candidates.length*probability);
   const futureSum=sum(candidates)*(candidates.length?futureCount/candidates.length:0);
   // Before the first number, future wagers are still usable. Once a number is
   // laid, that multiplier opportunity is irreversibly lost.
   const openWagers=last===0?unknown.filter(c=>c.color===color&&c.value===0).length:0;
   const futureWagers=Math.min(Math.max(0,remaining-futureCount),openWagers*probability);
   const wagerOption=Math.max(0,sum(combined)+futureSum-20)*futureWagers*(weights.wagerOption??.8);
   const futureBonus=combined.length<8&&combined.length+futureCount>=8?12:0;
   const variance=candidates.reduce((n,c)=>n+c.value*c.value*probability*(1-probability),0);
   const exposure=Math.max(0,20-sum(combined));
   const risk=Math.min(exposure,Math.sqrt(variance))*weights.risk*multiplier;
   // A new wager without enough numbered cards is a liability, not free potential.
   // The same wager must have the same risk before and after it is laid down.
   // Previously the opening surcharge vanished after playing one wager, which
   // made keeping two wagers look worse than discarding them and playing one.
   const wagerRisk=Math.max(0,20-sum(combined)-futureSum)*Math.max(0,multiplier-1)*.55;
   const value=exact+futureSum*multiplier+futureBonus+wagerOption-risk-wagerRisk;
   const reserved=Math.min(remaining,Math.ceil(futureCount+(wagerOption>0?futureWagers:0)));
   options.push({value:Math.max(cost===0?base:-Infinity,value),cards:chosen.map(c=>c.id),colors:combined.length?[color]:[],turns:cost+reserved});
  }
  const next:(Plan|null)[]=Array(limit+1).fill(null);
  for(let t=0;t<=limit;t++)if(dp[t])for(const option of options){
   const n=t+option.turns;if(n>limit)continue;
   const value=dp[t]!.value+option.value;
   if(!next[n]||value>next[n]!.value)next[n]={value,cards:[...dp[t]!.cards,...option.cards],colors:[...dp[t]!.colors,...option.colors],turns:n};
  }
  dp=next;
 }
 return dp.filter((p):p is Plan=>!!p).sort((a,b)=>b.value-a.value)[0]??{value:0,cards:[],colors:[],turns:0};
}

export function opponentGift(v:View,c:Card):number{
 const ex=v.players[1-v.me].expeditions[c.color];
 if(!canPlay(ex,c)||v.deckCount<=1)return 0;
 const multiplier=1+ex.filter(x=>!x.value).length;
 if(!c.value)return ex.length?8+ex.length*3:3;
 if(ex.length)return c.value*multiplier+(ex.length===7?20:0)+4;
 const collected=(v.events??[]).filter(e=>e.actor!==v.me&&e.type==='draw'&&e.source===c.color).length;
 return Math.max(0,c.value-4)*.7+collected*(c.value||6)*.8;
}

function afterPlay(v:View,action:Action):View{
 if(action.type!=='play'&&action.type!=='discard')throw new Error('Expected card action');
 const card=v.players[v.me].hand.find(c=>c.id===action.cardId)!;
 const self=v.players[v.me];
 const next={...v,players:[...v.players] as View['players'],discards:{...v.discards},phase:'draw' as const,forbidden:action.type==='discard'?card.color:null};
 next.players[v.me]={...self,hand:self.hand.filter(c=>c.id!==card.id),handCount:self.hand.length-1,expeditions:{...self.expeditions}};
 if(action.type==='play')next.players[v.me].expeditions[card.color]=[...self.expeditions[card.color],card];
 else next.discards[card.color]=[...v.discards[card.color],card];
 return next;
}
export function rankActions(v:View,weights=DEFAULT_WEIGHTS):{action:Action;score:number}[]{
 const budget=turnBudget(v),unknown=unseenCards(v),self=v.players[v.me];
 const target=planHand(v,budget,weights,unknown);
 const planned=new Set(target.cards);
 const result:{action:Action;score:number}[]=[];
 for(const card of self.hand){
  if(canPlay(self.expeditions[card.color],card)){
   const ex=self.expeditions[card.color];
   // Do not buy an expedition whose BEST attainable finish still loses points.
   // Unseen cards include the opponent's hidden hand, so this is an upper bound.
   const reachable=[card,...self.hand.filter(c=>c.id!==card.id&&c.color===card.color&&c.value>card.value),...unknown.filter(c=>c.color===card.color&&c.value>card.value)];
   const ceiling=reachable.sort((a,b)=>b.value-a.value).slice(0,budget).reduce((n,c)=>n+c.value,0);
   const firstNumber=(ex.at(-1)?.value??0)===0;
   const secured=card.value+self.hand.filter(c=>c.id!==card.id&&c.color===card.color&&c.value>card.value).reduce((n,c)=>n+c.value,0);
   const speculativeHigh=firstNumber&&card.value>=7&&secured<20&&(!ex.length||budget>3);
   if(!speculativeHigh&&(ex.length||card.value===0||ceiling>=20)){
   const action:Action={type:'play',cardId:card.id};
   const next=afterPlay(v,action);
   const plan=planHand(next,Math.max(0,budget-1),weights,unknown);
   const gain=calculateExpeditionScore([...ex,card])-calculateExpeditionScore(ex);
   // Rewards only break near-ties; they must not purchase a negative expedition.
   const progress=Math.min(.35,weights.tempo*.08)+(budget<4?Math.max(0,gain)*.01:0);
   const lower=self.hand.filter(c=>c.color===card.color&&c.id!==card.id&&canPlay(ex,c)&&((c.value<card.value)||(!c.value&&card.value>0)));
   const skipped=lower.filter(c=>planned.has(c.id));
   const sequenceCost=budget>lower.length+1?skipped.reduce((n,c)=>n+(c.value||8),0)*(weights.sequence??2):0;
   const missingLower=unknown.some(c=>c.color===card.color&&c.value>(ex.at(-1)?.value??0)&&c.value<card.value);
   const supported=ex.length>0||sum(self.hand.filter(c=>c.color===card.color))>=20;
   const safeProgress=supported&&planned.has(card.id)&&(!card.value||!missingLower)?Math.min(.65,(weights.safeProgress??6)*.08):0;
   const slack=Math.max(0,budget-target.cards.length);
   const acquisition=Math.min(.45,slack/Math.max(1,unknown.length));
   const multiplier=1+ex.filter(c=>!c.value).length;
   const lostLow=unknown.filter(c=>c.color===card.color&&c.value>(ex.at(-1)?.value??0)&&c.value<card.value);
   const visibleLow=v.discards[card.color].at(-1);
   const visibleValue=visibleLow&&canPlay(ex,visibleLow)&&visibleLow.value<card.value?visibleLow.value:0;
   const waitingValue=(sum(lostLow)*acquisition+visibleValue)*multiplier*(weights.patience??1);
   result.push({action,score:plan.value+progress-sequenceCost+safeProgress-waitingValue});
   }
  }
  const action:Action={type:'discard',cardId:card.id};
  const next=afterPlay(v,action);
  const retention=planned.has(card.id)?(weights.retention??12):0;
  result.push({action,score:planHand(next,Math.max(0,budget-1),weights,unknown).value-opponentGift(v,card)*Math.max(.8,weights.denial)-retention});
 }
 return result.sort((a,b)=>b.score-a.score);
}
function addDraw(v:View,c:Card,source:'deck'|Color):View{
 const self=v.players[v.me],players=[...v.players] as View['players'];
 players[v.me]={...self,hand:[...self.hand,c],handCount:self.handCount+1};
 return {...v,players,deckCount:v.deckCount-(source==='deck'?1:0),discards:source==='deck'?v.discards:{...v.discards,[source]:v.discards[source].slice(0,-1)}};
}
export function chooseDraw(v:View,weights=DEFAULT_WEIGHTS):Action{
 const unknown=unseenCards(v);
 const deckBudget=Math.floor(Math.max(0,v.deckCount-1)/2);
 const pileBudget=Math.floor(v.deckCount/2);
 const base=planHand(v,deckBudget,weights,unknown).value;
 let deckValue=base;
 if(deckBudget>0&&unknown.length)deckValue=unknown.reduce((n,c)=>n+planHand(addDraw(v,c,'deck'),deckBudget,weights,unknown.filter(x=>x.id!==c.id)).value,0)/unknown.length;
 // Depleting the final card ends the round immediately; future cards have zero value.
 if(v.deckCount===1)return {type:'draw',source:'deck'};
 let best=deckValue+weights.drawThreshold,source:'deck'|Color='deck';
 for(const color of COLORS){
  const card=v.discards[color].at(-1);if(!card||v.forbidden===color)continue;
  const next=addDraw(v,card,color);
  const plan=planHand(next,pileBudget,weights,unknown);
  const value=plan.value;
  const without=planHand(v,pileBudget,weights,unknown);
  const useful=plan.cards.includes(card.id)&&value>without.value+.25;
  const extendsPlan=v.deckCount<=8&&without.cards.length>deckBudget&&without.value>base+weights.drawThreshold&&!v.discarded[v.me].some(c=>c.id===card.id);
  if(!useful&&!extendsPlan)continue;
  const denial=opponentGift(v,card)*weights.denial*.22;
  if(value+denial>best){best=value+denial;source=color;}
 }
 return {type:'draw',source};
}
export function plannerAction(v:View,weights=DEFAULT_WEIGHTS):Action{return v.phase==='draw'?chooseDraw(v,weights):rankActions(v,weights)[0].action;}
