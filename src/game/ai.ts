import { type Action,type Card,type View,canPlay,COLORS,random } from './engine';
export type Difficulty='Easy'|'Normal'|'Hard';
export function chooseAction(v:View,level:Difficulty,rng=random):Action {
 const me=v.me,p=v.players[me],enemy=v.players[1-me];
 const useful=(c:Card)=>canPlay(p.expeditions[c.color],c);
 const value=(c:Card)=>{
  if(!useful(c))return -30;
  const ex=p.expeditions[c.color],same=p.hand.filter(x=>x.color===c.color),sum=ex.reduce((s,x)=>s+x.value,0)+same.reduce((s,x)=>s+x.value,0);
  const skipped=same.filter(x=>x.value<c.value&&useful(x)).length;
  const invest=ex.filter(x=>!x.value).length;
  let score=(ex.length?8:sum>=23?5:-15)+c.value*(1+invest)-skipped*10;
  if(c.value===0)score=sum>=24?18:-18;
  if(level==='Hard'){
   const roundsLeft=v.deckCount/2;
   score+=ex.length+same.length>=8?5:0;
   if(!ex.length&&sum<20)score-=Math.max(0,14-roundsLeft)*2;
   if(c.value===0&&roundsLeft<same.length)score-=20;
   score+=v.discards[c.color].some(x=>x.value>c.value)?2:0;
   score-=v.discarded[me].filter(x=>x.color===c.color&&x.value>c.value).length;
  }
  return score;
 };
 if(v.phase==='draw'){
  const options=COLORS.filter(c=>c!==v.forbidden&&v.discards[c].length).map(c=>({c,score:value(v.discards[c].at(-1)!)})).sort((a,b)=>b.score-a.score);
  if(level!=='Easy'&&options[0]?.score>8&&rng()>.18)return {type:'draw',source:options[0].c};
  return {type:'draw',source:'deck'};
 }
 if(level==='Easy'){const c=p.hand[Math.floor(rng()*p.hand.length)];return {type:useful(c)&&rng()>.3?'play':'discard',cardId:c.id};}
 const actions=p.hand.flatMap(c=>{
  let discardScore= -value(c)-5;
  if(level==='Hard'&&canPlay(enemy.expeditions[c.color],c))discardScore-=enemy.expeditions[c.color].length?c.value*2+10:3;
  return [...(useful(c)?[{type:'play' as const,cardId:c.id,score:value(c)}]:[]),{type:'discard' as const,cardId:c.id,score:discardScore}];
 }).sort((a,b)=>b.score-a.score);
 const {score,...action}=actions[0];return action;
}
