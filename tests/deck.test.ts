import test from 'node:test';import assert from 'node:assert/strict';
import {newGame,applyAction,createDeck,shuffle} from '../src/game/engine';
test('all 44 draws follow the stored shuffled deck, without replacement or reshuffling',()=>{
 let seed=17;const rng=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 let g=newGame(rng);const expected=[...g.deck].reverse(),seen=new Set(g.players.flatMap(p=>p.hand.map(c=>c.id)));
 assert.equal(seen.size,16);
 for(const card of expected){const actor=g.turn,before=[...g.deck];g=applyAction(g,actor,{type:'discard',cardId:g.players[actor].hand[0].id});assert.deepEqual(g.deck,before);g=applyAction(g,actor,{type:'draw',source:'deck'});assert.deepEqual(g.players[actor].hand.at(-1),card);assert.deepEqual(g.deck,before.slice(0,-1));assert.ok(!seen.has(card.id));seen.add(card.id);}
 assert.equal(seen.size,60);assert.equal(g.phase,'result');
});
test('Fisher–Yates shuffles a copy and deals each card exactly once',()=>{const deck=createDeck(),copy=structuredClone(deck),shuffled=shuffle(deck,()=>0);assert.deepEqual(deck,copy);assert.equal(new Set(shuffled.map(c=>c.id)).size,60);assert.notDeepEqual(shuffled,deck);});
test('public deck draws never reveal the remaining order',()=>{let g=newGame();const original=[...g.deck];g=applyAction(g,0,{type:'discard',cardId:g.players[0].hand[0].id});g=applyAction(g,0,{type:'draw',source:'deck'});assert.deepEqual(g.deck,original.slice(0,-1));assert.equal(g.events?.at(-1)?.card,undefined);});
