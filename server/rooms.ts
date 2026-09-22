import {applyAction,newGame,viewFor,type Game,type Action} from '../src/game/engine';
export interface StoredRoom {code:string;state:string|null;version:number;closed:number;expires:number}
type Member={id:string;room:string;seat:0|1;tokenHash:string;seen:number};
export type Store = {create:(code:string,m:Member)=>Promise<boolean>;get:(code:string)=>Promise<StoredRoom|null>;version?:(code:string)=>Promise<number|null>;members:(code:string)=>Promise<Member[]>;join:(code:string,m:Member)=>Promise<boolean>;save:(r:StoredRoom,state:string,version:number)=>Promise<boolean>;touch:(id:string)=>Promise<void>;close:(code:string)=>Promise<void>};
export function databaseStore(db:D1Database):Store{return {
 async create(code,m){try{await db.batch([db.prepare('INSERT INTO rooms(code, version, closed, expires) VALUES (?,0,0,?)').bind(code,Date.now()+86400000),db.prepare('INSERT INTO members(id,room,seat,token_hash,seen) VALUES (?,?,?,?,?)').bind(m.id,code,0,m.tokenHash,m.seen)]);return true;}catch(e){if(String(e).includes('UNIQUE'))return false;throw e;}},
 async get(code){return await db.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first<StoredRoom>();},
 async version(code){const r=await db.prepare('SELECT version FROM rooms WHERE code=?').bind(code).first<{version:number}>();return r?.version??null;},
 async members(code){return (await db.prepare('SELECT id,room,seat,token_hash AS tokenHash,seen FROM members WHERE room=? ORDER BY seat').bind(code).all<Member>()).results;},
 async join(code,m){try{const r=await db.prepare('INSERT INTO members(id,room,seat,token_hash,seen) SELECT ?,code,1,?,? FROM rooms WHERE code=? AND state IS NULL AND closed=0 AND expires>?').bind(m.id,m.tokenHash,m.seen,code,Date.now()).run();return r.meta.changes===1;}catch(e){if(String(e).includes('UNIQUE'))return false;throw e;}},
 async save(r,state,version){const result=await db.prepare('UPDATE rooms SET state=?,version=version+1,expires=? WHERE code=? AND version=? AND closed=0').bind(state,Date.now()+86400000,r.code,version).run();return result.meta.changes===1;},
 async touch(id){await db.prepare('UPDATE members SET seen=? WHERE id=?').bind(Date.now(),id).run();},
 async close(code){await db.prepare('UPDATE rooms SET closed=1,version=version+1 WHERE code=?').bind(code).run();},
};}
async function hash(s:string){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');}
function token(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');}
function roomCode(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>alphabet[x%32]).join('');}
function error(message:string):never{throw new Error(message);}
function validAction(a:unknown):a is Action {if(!a||typeof a!=='object')return false;const v=a as Record<string,unknown>;return v.type==='next'?Object.keys(v).length===1:v.type==='play'||v.type==='discard'?typeof v.cardId==='string'&&Object.keys(v).every(k=>['type','cardId','color'].includes(k)):v.type==='draw'?typeof v.source==='string'&&Object.keys(v).every(k=>['type','source'].includes(k)):false;}
type RoomState={game:Game|null;history:{actor:0|1;game:Game}[];undo:{id:string;by:0|1;revision:number}|null};
function unpack(state:string|null):RoomState {if(!state)return {game:null,history:[],undo:null};const parsed=JSON.parse(state);return 'history' in parsed?parsed:{game:parsed,history:[],undo:null};}
function project(r:StoredRoom,members:Member[],seat:0|1,since?:unknown){
 const common={code:r.code,version:r.version,me:seat,count:members.length,closed:!!r.closed,connected:[0,1].map(i=>members.some(m=>m.seat===i&&Date.now()-m.seen<15000))};
 if(since===r.version)return {...common,unchanged:true};
 const state=unpack(r.state);
 return {...common,game:state.game?viewFor(state.game,seat):null,canUndo:state.history.some(h=>h.actor===seat),undo:state.undo?{id:state.undo.id,by:state.undo.by}:null};
}
export async function handleRoom(store:Store,body:Record<string,unknown>,bearer:string,signal?:AbortSignal){
 const type=body.type,code=String(body.code??'').toUpperCase();
 const build=async(code:string,seat:0|1)=>{const [r,members]=await Promise.all([store.get(code),store.members(code)]);if(!r)error('존재하지 않는 게임방입니다.');return project(r,members,seat);};
 if(type==='create'||type==='join'){
  const secret=token(),m:Member={id:crypto.randomUUID(),room:code,seat:type==='create'?0:1,tokenHash:await hash(secret),seen:Date.now()};
  if(type==='create'){for(let i=0;i<10;i++){const c=roomCode();if(await store.create(c,{...m,room:c}))return {code:c,token:secret,room:await build(c,0)};}error('방을 만들지 못했습니다. 다시 시도해 주세요.');}
  if(!/^[A-Z0-9]{6}$/.test(code))error('방 코드는 영문과 숫자 6자리입니다.');
  const r=await store.get(code);if(!r||r.closed||r.expires<Date.now())error('존재하지 않는 게임방입니다.');
  if(r.state)error('이미 게임이 시작되었습니다.');
  if(!await store.join(code,m))error('이 게임방은 이미 가득 찼습니다.');
  return {code,token:secret,room:await build(code,1)};
 }
 if(!/^[A-Z0-9]{6}$/.test(code)||!bearer)error('게임방 세션이 필요합니다.');
 const [members,hashed,r]=await Promise.all([store.members(code),hash(bearer),store.get(code)]),member=members.find(m=>m.tokenHash===hashed);if(!member)error('유효하지 않은 게임방 세션입니다.');
 if(type==='leave'){if(r&&!r.closed)await store.close(code);return {ok:true};}
 if(!r||r.expires<Date.now())error('게임방이 만료되었습니다. 새 방을 만들어 주세요.');
 if(Date.now()-member.seen>=4000)await store.touch(member.id);
 member.seen=Date.now();
 if(type==='sync'){
  // Keep a request waiting for the next revision instead of paying a fresh
  // network round trip after every client polling interval. No hidden state
  // is read repeatedly: production checks only the small version column.
  if(body.wait===true&&body.sinceVersion===r.version&&!r.closed&&r.state&&store.version){
   const deadline=Date.now()+6000;
   while(Date.now()<deadline&&!signal?.aborted){
    await new Promise(resolve=>setTimeout(resolve,250));
    const version=await store.version(code);
    if(version!==r.version){const [fresh,people]=await Promise.all([store.get(code),store.members(code)]);if(!fresh)error('게임방이 종료되었습니다.');return project(fresh,people,member.seat,body.sinceVersion);}
   }
   return project(r,await store.members(code),member.seat,body.sinceVersion);
  }
  return project(r,members,member.seat,body.sinceVersion);
 }
 if(r.closed)error('종료된 게임방입니다.');
 if(members.length!==2||members.some(m=>Date.now()-m.seen>=15000))error('두 플레이어가 연결되어 있어야 합니다.');
 const state=unpack(r.state);let g=state.game;
 if(type==='undo_request'){
  if(!g||body.gameId!==g.id||body.revision!==g.revision)error('게임 상태가 갱신되었습니다. 다시 요청해 주세요.');
  if(state.undo)error('이미 되돌리기 응답을 기다리고 있습니다.');
  const target=state.history.findLast(h=>h.actor===member.seat);if(!target)error('되돌릴 차례가 없습니다.');
  state.undo={id:crypto.randomUUID(),by:member.seat,revision:target.game.revision};
 }else if(type==='undo_accept'||type==='undo_decline'||type==='undo_cancel'){
  const pending=state.undo;if(!pending||body.requestId!==pending.id)error('이미 처리된 되돌리기 요청입니다.');
  if(type==='undo_cancel'?member.seat!==pending.by:member.seat===pending.by)error('상대방만 이 요청에 응답할 수 있습니다.');
  if(type==='undo_accept'){
   const index=state.history.findIndex(h=>h.actor===pending.by&&h.game.revision===pending.revision);if(index<0||!g)error('되돌릴 상태가 없습니다.');
   g={...state.history[index].game,revision:g.revision+1};state.history=state.history.slice(0,index);
  }
  state.undo=null;
 }else {
 if(state.undo)error('되돌리기 요청에 먼저 응답해 주세요.');
 if(type==='start'||type==='rematch'){
  if(member.seat!==0)error('방장만 시작할 수 있습니다.');
  if(type==='start'&&g)error('이미 게임이 시작되었습니다.');
  if(type==='rematch'&&g?.phase!=='finished')error('게임 종료 후 다시 플레이할 수 있습니다.');
  g=newGame();
  state.history=[];
 }else if(type==='action'){
  if(!g)error('아직 게임이 시작되지 않았습니다.');
  if(!validAction(body.action))error('잘못된 행동 요청입니다.');
  if(body.gameId!==g.id||body.revision!==g.revision)error('게임 상태가 갱신되었습니다. 다시 선택해 주세요.');
  if(body.action.type==='next'&&member.seat!==0)error('방장만 다음 라운드를 시작할 수 있습니다.');
  const before=g;g=applyAction(g,member.seat,body.action);
  if(body.action.type==='next')state.history=[];
  else if(body.action.type==='play'||body.action.type==='discard')state.history=[...state.history,{actor:member.seat,game:before}].slice(-8);
 }else error('지원하지 않는 요청입니다.');
 }
 state.game=g;const serialized=JSON.stringify(state);
 if(!await store.save(r,serialized,r.version))error('다른 행동이 먼저 처리되었습니다. 다시 선택해 주세요.');
 return project({...r,state:serialized,version:r.version+1},members,member.seat);
}


