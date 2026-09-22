import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRoom,type Store,type StoredRoom} from '../server/rooms';
test('undo needs opponent consent, freezes actions, preserves privacy and monotonic revisions',async()=>{
 const rooms=new Map<string,StoredRoom>(),members:any[]=[];let reads=0,touches=0;
 const store:Store={async create(code,m){rooms.set(code,{code,state:null,version:0,closed:0,expires:Date.now()+86400000});members.push(m);return true;},async get(c){reads++;return structuredClone(rooms.get(c)??null);},async members(c){reads++;return structuredClone(members.filter(m=>m.room===c));},async join(c,m){members.push(m);return true;},async save(r,state,version){const old=rooms.get(r.code)!;if(old.version!==version)return false;old.state=state;old.version++;return true;},async touch(id){touches++;members.find(m=>m.id===id).seen=Date.now();},async close(c){rooms.get(c)!.closed=1;}};
 const call=(b:any,t='')=>handleRoom(store,b,t) as Promise<any>;
 const a=await call({type:'create'}),code=a.code,b=await call({type:'join',code});
 let v=await call({type:'start',code},a.token);const initial=structuredClone(v.game);
 reads=0;const delta=await call({type:'sync',code,sinceVersion:v.version},a.token);assert.equal(delta.unchanged,true);assert.equal(delta.game,undefined);assert.equal(reads,2);assert.equal(touches,0);
 const action=async(seat:number,a2:any)=>{v=await call({type:'action',code,gameId:v.game.id,revision:v.game.revision,action:a2},seat?b.token:a.token);};
 await action(0,{type:'discard',cardId:initial.players[0].hand[0].id});await action(0,{type:'draw',source:'deck'});
 v=await call({type:'sync',code},b.token);await action(1,{type:'discard',cardId:v.game.players[1].hand[0].id});await action(1,{type:'draw',source:'deck'});
 const revision=v.game.revision;
 const request=()=>call({type:'undo_request',code,gameId:v.game.id,revision:v.game.revision},a.token);
 v=await request();const id=v.undo.id;assert.ok(v.canUndo);assert.ok(!JSON.stringify(v).includes('history'));assert.equal(v.game.players[1].hand.length,0);
 await assert.rejects(call({type:'undo_accept',code,requestId:id},a.token));
 await assert.rejects(action(0,{type:'discard',cardId:v.game.players[0].hand[0].id}));
 await assert.rejects(call({type:'undo_cancel',code,requestId:id},b.token));
 v=await call({type:'undo_decline',code,requestId:id},b.token);assert.equal(v.game.revision,revision);
 v=await request();v=await call({type:'undo_cancel',code,requestId:v.undo.id},a.token);assert.equal(v.undo,null);
 v=await request();const accepted=v.undo.id;
 v=await call({type:'undo_accept',code,requestId:accepted},b.token);
 v=await call({type:'sync',code},a.token);assert.equal(v.game.revision,revision+1);assert.equal(v.game.phase,'play');assert.equal(v.game.turn,0);assert.deepEqual(v.game.players,initial.players);assert.deepEqual(v.game.discards,initial.discards);assert.equal(v.game.deckCount,initial.deckCount);assert.equal(v.canUndo,false);
 await assert.rejects(call({type:'undo_accept',code,requestId:accepted},b.token));
 await assert.rejects(call({type:'action',code,gameId:v.game.id,revision:0,action:{type:'discard',cardId:initial.players[0].hand[0].id}},a.token));
 // Previously deployed plain Game states remain readable.
 rooms.get(code)!.state=JSON.stringify({...JSON.parse(rooms.get(code)!.state!).game});
 assert.equal((await call({type:'sync',code},a.token)).game.id,initial.id);
 await call({type:'leave',code},b.token);assert.deepEqual(await call({type:'leave',code},a.token),{ok:true});
 rooms.delete(code);assert.deepEqual(await call({type:'leave',code},a.token),{ok:true});
});
test('waiting sync returns a changed revision without another client polling delay',async()=>{
 let version=0,reads=0;const g=(await import('../src/game/engine')).newGame();
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('secret'));const tokenHash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 const store:Store={async create(){return false;},async get(){reads++;return {code:'ABCDEF',state:JSON.stringify(g),version,closed:0,expires:Date.now()+60000};},async version(){version++;return version;},async members(){return [{id:'m',room:'ABCDEF',seat:1,tokenHash,seen:Date.now()}];},async join(){return false;},async save(){return false;},async touch(){},async close(){}};
 const result:any=await handleRoom(store,{type:'sync',code:'ABCDEF',sinceVersion:0,wait:true},'secret');assert.equal(result.version,1);assert.equal(result.me,1);assert.equal(result.game.players[0].hand.length,0);assert.equal(reads,2);
});
