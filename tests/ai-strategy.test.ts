import test from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,newGame,viewFor,piles,type Card} from '../src/game/engine.ts';
import {chooseAction} from '../src/game/ai.ts';
// Use real deck identities so public cards are excluded from unseen-card estimates.
const card=(value:number,color:Card['color']='red'):Card=>({id:`${color}-${value===0?0:value+1}`,value,color});
for(const level of ['Normal','Hard'] as const){
 test(`${level} starts a profitable sequence before recycling weak cards`,()=>{
  const g=newGame();g.players[0].hand=[card(0),card(2),card(5),card(8),card(10),card(2,'blue'),card(2,'white'),card(3,'yellow')];
  const a=chooseAction(viewFor(g,0),level,()=>.5);assert.equal(a.type,'play');assert.ok('cardId' in a);assert.equal(a.cardId,card(0).id);
 });
 test(`${level} advances active expeditions even when dead cards can be discarded`,()=>{
  const g=newGame();g.players[0].expeditions.red=[card(2),card(4)];g.players[0].expeditions.blue=[card(10,'blue')];
  g.players[0].hand=[card(5),card(8),card(2,'blue'),card(3,'white')];
  const a=chooseAction(viewFor(g,0),level,()=>.5);assert.deepEqual(a,{type:'play',cardId:card(5).id});
 });
 test(`${level} avoids opening a doomed expedition on the last turn`,()=>{
  const g=newGame();g.deck=g.deck.slice(0,1);g.players[0].hand=[card(2),card(3,'blue')];
  assert.equal(chooseAction(viewFor(g,0),level,()=>.5).type,'discard');
 });
 test(`${level} actually builds expeditions in seeded complete games`,()=>{
  let plays=0,turns=0;
  for(let seed=1;seed<=20;seed++){
   let state=seed;const rng=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
   let g=newGame(rng),steps=0;
   while(g.phase!=='result'){
    const a=g.turn===0?{type:'discard' as const,cardId:g.players[0].hand[0].id}:chooseAction(viewFor(g,1),level,rng);
    if(g.turn===1){turns++;if(a.type==='play')plays++;}
    const actor=g.turn;g=applyAction(g,actor,a);g=applyAction(g,actor,actor===1?chooseAction(viewFor(g,actor),level,rng):{type:'draw',source:'deck'});
    assert.ok(++steps<100);
   }
  }
  assert.ok(plays/turns>.45,`Only ${plays}/${turns} AI turns advanced expeditions`);
 });
}
 test('draw animation events never expose deck identities',()=>{
  let g=newGame();g=applyAction(g,0,{type:'discard',cardId:g.players[0].hand[0].id});const hidden=g.deck.at(-1)!;
  g=applyAction(g,0,{type:'draw',source:'deck'});const publicView=viewFor(g,1);
  assert.deepEqual(publicView.events?.at(-1),{revision:2,actor:0,type:'draw',source:'deck'});
  assert.ok(!JSON.stringify(publicView).includes(JSON.stringify(hidden.id)));
 });
