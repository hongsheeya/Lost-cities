import {applyAction,newGame,viewFor,type Game,type Action} from '../src/game/engine';
export interface StoredRoom {code:string;state:string|null;version:number;closed:number;expires:number}
type Member={id:string;room:string;seat:0|1;tokenHash:string;seen:number};
export type Store = {create:(code:string,m:Member)=>Promise<boolean>;get:(code:string)=>Promise<StoredRoom|null>;members:(code:string)=>Promise<Member[]>;join:(code:string,m:Member)=>Promise<boolean>;save:(r:StoredRoom,state:string,version:number)=>Promise<boolean>;touch:(id:string)=>Promise<void>;close:(code:string)=>Promise<void>};
export function databaseStore(db:D1Database):Store{return {
 async create(code,m){try{await db.batch([db.prepare('INSERT INTO rooms(code, version, closed, expires) VALUES (?,0,0,?)').bind(code,Date.now()+86400000),db.prepare('INSERT INTO members(id,room,seat,token_hash,seen) VALUES (?,?,?,?,?)').bind(m.id,code,0,m.tokenHash,m.seen)]);return true;}catch(e){if(String(e).includes('UNIQUE'))return false;throw e;}},
 async get(code){return await db.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first<StoredRoom>();},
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
export async function handleRoom(store:Store,body:Record<string,unknown>,bearer:string){
 const type=body.type,code=String(body.code??'').toUpperCase();
 const build=async(code:string,seat:0|1)=>{const r=await store.get(code);if(!r)error('존재하지 않는 게임방입니다.');const members=await store.members(code);return {code,version:r!.version,me:seat,count:members.length,closed:!!r!.closed,connected:[0,1].map(i=>members.some(m=>m.seat===i&&Date.now()-m.seen<15000)),game:r!.state?viewFor(JSON.parse(r!.state),seat):null};};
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
 const members=await store.members(code),hashed=await hash(bearer),member=members.find(m=>m.tokenHash===hashed);if(!member)error('유효하지 않은 게임방 세션입니다.');
 const r=await store.get(code);if(!r||r.expires<Date.now())error('게임방이 만료되었습니다. 새 방을 만들어 주세요.');
 if(type==='sync'){await store.touch(member.id);return build(code,member.seat);}
 if(r.closed)error('종료된 게임방입니다.');
 if(type==='leave'){await store.close(code);return {ok:true};}
 if(members.length!==2||members.some(m=>Date.now()-m.seen>=15000))error('두 플레이어가 연결되어 있어야 합니다.');
 let g:Game|null=r.state?JSON.parse(r.state):null;
 if(type==='start'||type==='rematch'){
  if(member.seat!==0)error('방장만 시작할 수 있습니다.');
  if(type==='start'&&g)error('이미 게임이 시작되었습니다.');
  if(type==='rematch'&&g?.phase!=='finished')error('게임 종료 후 다시 플레이할 수 있습니다.');
  g=newGame();
 }else if(type==='action'){
  if(!g)error('아직 게임이 시작되지 않았습니다.');
  if(!validAction(body.action))error('잘못된 행동 요청입니다.');
  if(body.gameId!==g.id||body.revision!==g.revision)error('게임 상태가 갱신되었습니다. 다시 선택해 주세요.');
  if(body.action.type==='next'&&member.seat!==0)error('방장만 다음 라운드를 시작할 수 있습니다.');
  g=applyAction(g,member.seat,body.action);
 }else error('지원하지 않는 요청입니다.');
 if(!await store.save(r,JSON.stringify(g),r.version))error('다른 행동이 먼저 처리되었습니다. 다시 선택해 주세요.');
 await store.touch(member.id);return build(code,member.seat);
}


