import test from 'node:test';import assert from 'node:assert/strict';
import {newGame,createDeck,viewFor,type Card} from '../src/game/engine';
import {chooseAction} from '../src/game/ai';
import {rankActions} from '../src/game/planner';
import weights from '../src/game/ai-weights.json';
import failures from '../reports/opening-failures-v5.json';
const d=createDeck(),c=(n:number,color:Card['color']='red')=>d.find(c=>c.value===n&&c.color===color)!;
function fixture(){const g=newGame();g.players[0].hand=[c(8),c(10),c(0,'blue'),c(2,'blue'),c(5,'blue'),c(7,'blue'),c(2,'white'),c(3,'green')];const ids=new Set(g.players[0].hand.map(c=>c.id)),rest=d.filter(c=>!ids.has(c.id));g.players[1].hand=rest.splice(0,8);g.deck=rest;return g;}
for(const level of ['Normal','Hard'] as const){
 test(`${level} preserves 8 and 10 for a lower start rather than buying an 18-point expedition`,()=>{
  const g=fixture(),a=chooseAction(viewFor(g,0),level,()=>.37);
  assert.ok('cardId' in a);assert.ok(![c(8).id,c(10).id].includes(a.cardId));
 });
 test(`${level} replays the three observed 8+10 failures without opening or discarding that pair`,()=>{
  for(const row of failures.filter(x=>[51011,51091,51093].includes(x.seed))){
   const v=row.v as unknown as ReturnType<typeof viewFor>,a=chooseAction(v,level,()=>.37);
   assert.ok('cardId' in a);const card=v.players[v.me].hand.find(c=>c.id===a.cardId)!;
   assert.notEqual(card.color,row.card.color,`seed ${row.seed}: ${JSON.stringify(a)}`);
  }
 });
}
test('tempo can never turn an impossible 9+10 loss into an opening candidate',()=>{
 const g=fixture();g.players[0].hand[0]=c(9);
 for(const tempo of [0,2,100])assert.ok(!rankActions(viewFor(g,0),{...weights,tempo}).some(x=>x.action.type==='play'&&[c(9).id,c(10).id].includes(x.action.cardId)));
});
