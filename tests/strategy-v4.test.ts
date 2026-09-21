import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,createDeck,viewFor,applyAction,type Card,type Piles} from '../src/game/engine';
import {chooseAction} from '../src/game/ai';
import {opponentGift} from '../src/game/planner';
const deck=createDeck();
const c=(value:number,color:Card['color']='red',n=0)=>deck.filter(c=>c.color===color&&c.value===value)[n];
function fixture(hand:Card[],own:Partial<Piles>={},enemy:Partial<Piles>={}){
 const g=newGame();g.players[0].hand=hand;Object.assign(g.players[0].expeditions,own);Object.assign(g.players[1].expeditions,enemy);
 const used=new Set([...hand,...Object.values(own).flat(),...Object.values(enemy).flat()].map(c=>c.id));
 const rest=deck.filter(c=>!used.has(c.id));g.players[1].hand=rest.splice(0,8);g.deck=rest;return g;
}
for(const level of ['Normal','Hard'] as const){
 test(`${level} keeps and plays all three profitable wagers before numbers`,()=>{
  let g=fixture([c(0),c(0,'red',1),c(0,'red',2),c(2),c(5),c(8),c(10),c(2,'blue')]);
  for(let i=0;i<3;i++){
   const a=chooseAction(viewFor(g,0),level,()=>.37);assert.equal(a.type,'play');
   assert.ok('cardId' in a);assert.equal(g.players[0].hand.find(c=>c.id===a.cardId)?.value,0);
   g=applyAction(g,0,a);g=applyAction(g,0,{type:'draw',source:'deck'});g.turn=0;
  }
  assert.equal(g.players[0].expeditions.red.filter(c=>c.value===0).length,3);
 });
 test(`${level} develops a supported opening instead of recycling the low cards`,()=>{
  const g=fixture([c(0),c(2),c(4),c(8),c(2,'blue'),c(7,'blue'),c(3,'white'),c(4,'green')]);
  const a=chooseAction(viewFor(g,0),level,()=>.37);assert.equal(a.type,'play');assert.ok('cardId' in a);assert.ok([c(0).id,c(2).id].includes(a.cardId));
 });
 test(`${level} does not feed ten to an opponent with a wager and low sequence`,()=>{
  const g=fixture([c(10),c(2,'blue'),c(3,'green'),c(4,'white')],{blue:[c(10,'blue')]},{red:[c(0),c(2),c(5)]});
  const a=chooseAction(viewFor(g,0),level,()=>.37);assert.notDeepEqual(a,{type:'discard',cardId:c(10).id});
 });
 test(`${level} keeps low cards before a held high card on a committed expedition`,()=>{
  const g=fixture([c(3),c(5),c(10),c(2,'blue'),c(2,'white')],{red:[c(0),c(0,'red',1),c(2)]});
  assert.deepEqual(chooseAction(viewFor(g,0),level,()=>.37),{type:'play',cardId:c(3).id});
 });
 test(`${level} does not open an isolated ten just because it is the largest card`,()=>{
  const g=fixture([c(10),c(2,'blue'),c(3,'blue'),c(2,'green'),c(3,'green'),c(2,'white'),c(3,'white'),c(2,'yellow')]);
  assert.notDeepEqual(chooseAction(viewFor(g,0),level,()=>.37),{type:'play',cardId:c(10).id});
 });
 test(`${level} can open high when the remaining three turns complete a profitable 8-9-10`,()=>{
  const g=fixture([c(8),c(9),c(10),c(2,'blue')]);g.deck=g.deck.slice(0,6);
  assert.deepEqual(chooseAction(viewFor(g,0),level,()=>.37),{type:'play',cardId:c(8).id});
 });
}
test('public pickup raises inferred interest and passed cards are safe',()=>{
 const g=fixture([c(8)]);const v=viewFor(g,0);const before=opponentGift(v,c(8));
 v.events=[{revision:1,actor:1,type:'draw',source:'red',card:c(7)}];assert.ok(opponentGift(v,c(8))>before);
 v.players[1].expeditions.red=[c(9)];assert.equal(opponentGift(v,c(8)),0);
});
