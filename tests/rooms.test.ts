import test from 'node:test';import assert from 'node:assert/strict';
import {handleRoom,type Store,type StoredRoom} from '../server/rooms.ts';
import {chooseAction} from '../src/game/ai.ts';
function memory(){const rooms=new Map<string,StoredRoom>(),members:any[]=[];const store:Store={async create(code,m){if(rooms.has(code))return false;rooms.set(code,{code,state:null,version:0,closed:0,expires:Date.now()+86400000});members.push(m);return true;},async get(code){const r=rooms.get(code);return r?structuredClone(r):null;},async members(code){return structuredClone(members.filter(m=>m.room===code));},async join(code,m){if(members.some(x=>x.room===code&&x.seat===1))return false;members.push(m);return true;},async save(r,state,version){const x=rooms.get(r.code)!;if(x.version!==version||x.closed)return false;x.state=state;x.version++;return true;},async touch(id){members.find(m=>m.id===id).seen=Date.now();},async close(code){rooms.get(code)!.closed=1;}};return {store,members,rooms};}
test('online lifecycle, authorization, privacy, duplicate requests, reconnect, full game and fresh rematch',async()=>{
 const {store,members}=memory();const call=(b:any,t='')=>handleRoom(store,b,t) as Promise<any>;
 const a=await call({type:'create'}),code=a.code;assert.match(code,/^[A-Z0-9]{6}$/);assert.equal(a.token.length,64);
 await assert.rejects(call({type:'join',code:'bad'}));await assert.rejects(call({type:'join',code:'ZZZZZZ'}));
 const b=await call({type:'join',code});await assert.rejects(call({type:'join',code}));await assert.rejects(call({type:'start',code},b.token));
 let view=await call({type:'start',code},a.token);await assert.rejects(call({type:'join',code}));await assert.rejects(call({type:'sync',code},'forged'));
 const bv=await call({type:'sync',code},b.token);for(const c of bv.game.players[1].hand)assert.ok(!JSON.stringify(view).includes(JSON.stringify(c.id)));assert.equal(view.game.players[1].hand.length,0);assert.ok(!('deck' in view.game));
 const original=view.game.id;
 await assert.rejects(call({type:'action',code,gameId:original,revision:0,action:{type:'discard',cardId:bv.game.players[1].hand[0].id}},a.token));
 await assert.rejects(call({type:'action',code,gameId:original,revision:0,action:{type:'discard',cardId:bv.game.players[1].hand[0].id}},b.token));
 await assert.rejects(call({type:'action',code,gameId:original,revision:0,action:{type:'score',score:1000}},a.token));
 const action={type:'discard',cardId:view.game.players[0].hand[0].id},payload={type:'action',code,gameId:original,revision:0,action};
 const raced=await Promise.allSettled([call(payload,a.token),call(payload,a.token)]);assert.equal(raced.filter(x=>x.status==='fulfilled').length,1);
 await assert.rejects(call(payload,a.token));
 members[1].seen=Date.now()-20000;view=await call({type:'sync',code},a.token);assert.equal(view.connected[1],false);await assert.rejects(call({type:'action',code,gameId:original,revision:view.game.revision,action:{type:'draw',source:'deck'}},a.token));
 await call({type:'sync',code},b.token);view=await call({type:'sync',code},a.token);assert.equal(view.connected[1],true);assert.equal(view.game.phase,'draw');
 let steps=0;
 while(view.game.phase!=='finished'){
  const g=view.game,seat=g.phase==='result'?0:g.turn,secret=seat?b.token:a.token;
  const current=await call({type:'sync',code},secret);
  const action=g.phase==='result'?{type:'next'}:chooseAction(current.game,'Hard');
  view=await call({type:'action',code,gameId:g.id,revision:g.revision,action},secret);assert.ok(++steps<3000);
 }
 const final=await call({type:'sync',code},b.token);assert.deepEqual(final.game.results,view.game.results);assert.equal(final.game.results.length,3);
 const again=await call({type:'rematch',code},a.token);assert.notEqual(again.game.id,original);assert.equal(again.game.results.length,0);
 await call({type:'leave',code},b.token);assert.equal((await call({type:'sync',code},a.token)).closed,true);await assert.rejects(call({type:'rematch',code},a.token));
});

