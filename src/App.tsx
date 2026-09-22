'use client';
import {useEffect,useRef,useState} from 'react';
import {Compass,ArrowRight,Bot,Users,Copy,Check,ArrowLeft,BookOpen,X,Globe} from 'lucide-react';
import {newGame,applyAction,viewFor,type Game,type View,type Action} from './game/engine';
import {chooseAction,type Difficulty} from './game/ai';
import AIWorker from './game/ai.worker?worker';
import {GameTable} from './components/GameTable';
import {Card} from './components/Card';
import {Dialog,DialogContent,DialogTitle} from '../components/ui/dialog';
type Session={code:string;token:string};
type RoomView={code:string;version:number;me:0|1;connected:boolean[];count:number;game:View|null;closed:boolean;canUndo?:boolean;undo?:{id:string;by:0|1}|null;unchanged?:boolean};
export default function LostCities(){
 const [screen,setScreen]=useState<'menu'|'ai'|'online'|'game'|'lobby'>('menu'),[difficulty,setDifficulty]=useState<Difficulty>('Normal'),[game,setGame]=useState<Game|null>(null),[session,setSession]=useState<Session|null>(null),[room,setRoom]=useState<RoomView|null>(null),[code,setCode]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[rules,setRules]=useState(false),[copied,setCopied]=useState(false),[offline,setOffline]=useState(false);
 const roomRef=useRef<RoomView|null>(null),localHistory=useRef<Game[]>([]);
 const [optimistic,setOptimistic]=useState<View|null>(null),[undoNotice,setUndoNotice]=useState('');
 useEffect(()=>{if(!undoNotice)return;const timer=setTimeout(()=>setUndoNotice(''),3500);return()=>clearTimeout(timer);},[undoNotice]);
 const updateRoom=(next:RoomView)=>setRoom(prev=>{
  if(prev&&prev.code===next.code&&prev.version>next.version)return prev;
  if(next.unchanged&&prev){if(prev.connected.every((c,i)=>c===next.connected[i])&&prev.count===next.count&&prev.closed===next.closed)return prev;next={...prev,connected:next.connected,count:next.count,closed:next.closed};}
  roomRef.current=next;return next;
 }); const requestRef=useRef(false); const [ready,setReady]=useState(false); useEffect(()=>setReady(true),[]);
 const api=async(payload:object,s:Session|null=session)=>{const response=await fetch('/api/room',{method:'POST',signal:AbortSignal.timeout(12000),headers:{'Content-Type':'application/json',...(s?{Authorization:`Bearer ${s.token}`}:{})},body:JSON.stringify({...payload,...(s?{code:s.code}:{})})});const data=await response.json() as RoomView & {error?:string;token:string;room:RoomView};if(!response.ok)throw new Error(data.error||'연결할 수 없습니다.');return data;};
 useEffect(()=>{try{const s=JSON.parse(localStorage.getItem('lost-cities-session')||'null');if(s?.token&&s?.code){setSession(s);setScreen('lobby');}}catch{}},[]);
 useEffect(()=>{if(!session)return;let alive=true;let timer:ReturnType<typeof setTimeout>;const poll=async()=>{try{const r=await api({type:'sync',wait:!document.hidden,sinceVersion:roomRef.current?.code===session.code?roomRef.current.version:undefined},session);if(alive){updateRoom(r);setOffline(false);if(r.game)setScreen('game');if(r.closed)setError('방이 종료되었습니다. 메인 메뉴에서 새 방을 만들어 주세요.');}}catch(e){if(alive){setOffline(true);setError((e as Error).message);}}finally{const current=roomRef.current;if(alive)timer=setTimeout(poll,document.hidden?3000:current?.game&&!current.closed?25:500);}};void poll();return()=>{alive=false;clearTimeout(timer);};},[session]);

 useEffect(()=>{
  if(!game||session||game.turn!==1||!['play','draw'].includes(game.phase))return;
  const snapshot=viewFor(game,1),started=performance.now();
  let worker:Worker|undefined,timer:ReturnType<typeof setTimeout>|undefined,cancelled=false;
  const finish=(action:Action)=>{
   if(cancelled)return;
   timer=setTimeout(()=>setGame(g=>g&&g.id===snapshot.id&&g.revision===snapshot.revision?applyAction(g,1,action):g),Math.max(0,650-(performance.now()-started)));
  };
  try{
   worker=new AIWorker();
   worker.onmessage=event=>{if(event.data.id!==snapshot.id||event.data.revision!==snapshot.revision)return;if(event.data.error)finish(chooseAction(snapshot,'Normal'));else finish(event.data.action);};
   worker.onerror=()=>finish(chooseAction(snapshot,'Normal'));
   worker.postMessage({view:snapshot,level:difficulty});
  }catch{finish(chooseAction(snapshot,'Normal'));}
  return()=>{cancelled=true;worker?.terminate();if(timer)clearTimeout(timer);};
 },[game,session,difficulty]);
 const startAI=()=>{localHistory.current=[];setUndoNotice('');setSession(null);setRoom(null);roomRef.current=null;setGame(newGame());setScreen('game');setError('');};
 const perform=async(fn:()=>Promise<void>)=>{if(requestRef.current)return;requestRef.current=true;setBusy(true);setError('');try{await fn();}catch(e){setError((e as Error).message);}finally{requestRef.current=false;setBusy(false);}};
 const enter=(type:'create'|'join')=>perform(async()=>{const data=await api({type,code:code.trim().toUpperCase()},null);const s={code:data.code,token:data.token};localStorage.setItem('lost-cities-session',JSON.stringify(s));setSession(s);updateRoom(data.room);setScreen('lobby');});
 const send=(action:Action)=>{setUndoNotice('');if(session){void perform(async()=>{
  const base=roomRef.current?.game;
  // Public card placement can render immediately; unknown draws remain server-authoritative.
  if(base&&(action.type==='play'||action.type==='discard')){
   const preview=structuredClone(base),p=preview.players[preview.me],card=p.hand.find(c=>c.id===action.cardId);
   if(card){p.hand=p.hand.filter(c=>c.id!==card.id);p.handCount--;if(action.type==='play')p.expeditions[card.color].push(card);else{preview.discards[card.color].push(card);preview.forbidden=card.color;}preview.phase='draw';setOptimistic(preview);}
  }
  try{updateRoom(await api({type:'action',action,revision:base?.revision,gameId:base?.id}));}finally{setOptimistic(null);}
 });}else{try{if(game){const next=applyAction(game,0,action);if(action.type==='next')localHistory.current=[];else if(action.type==='play'||action.type==='discard')localHistory.current=[...localHistory.current,game].slice(-8);setGame(next);}setError('');}catch(e){setError((e as Error).message);}}};
 const undo=()=>{if(session){void perform(async()=>{const g=roomRef.current?.game;updateRoom(await api({type:'undo_request',gameId:g?.id,revision:g?.revision}));});}else{const previous=localHistory.current.pop();if(previous&&game){setGame({...previous,revision:game.revision+1});setUndoNotice('내 마지막 차례 시작 전으로 되돌렸습니다.');}}};
 const respondUndo=(type:'undo_accept'|'undo_decline'|'undo_cancel')=>void perform(async()=>{updateRoom(await api({type,requestId:room?.undo?.id}));setUndoNotice(type==='undo_accept'?'요청한 차례 시작 전으로 되돌렸습니다.':type==='undo_decline'?'되돌리기 요청을 거절했습니다.':'되돌리기 요청을 취소했습니다.');});
 const leave=()=>{const departing=session;resetLocal();if(departing)void api({type:'leave'},departing).catch(()=>{});};
 const resetLocal=()=>{localStorage.removeItem('lost-cities-session');setSession(null);setRoom(null);roomRef.current=null;setGame(null);setOptimistic(null);setUndoNotice('');setError('');setOffline(false);setScreen('menu');};
 const v=session?(optimistic??room?.game):game?viewFor(game,0):null;
 const isMyTurn=!!v&&v.turn===v.me&&['play','draw'].includes(v.phase)&&!room?.closed;
 const [turnFlash,setTurnFlash]=useState(false);
 useEffect(()=>{if(!isMyTurn)return;setTurnFlash(true);const timer=setTimeout(()=>setTurnFlash(false),1400);return()=>{clearTimeout(timer);setTurnFlash(false);};},[isMyTurn,v?.id,v?.round]);
 useEffect(()=>{const ctx=(document as unknown as {modelContext?:{registerTool:(t:unknown,o:unknown)=>void}}).modelContext;if(!ctx)return;const lifecycle=new AbortController();try{ctx.registerTool({name:'read_expedition',description:'현재 플레이어에게 공개된 탐험 상태를 읽습니다.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true},execute:()=>v??{screen}}, {signal:lifecycle.signal});}catch{}return()=>lifecycle.abort();},[v,screen]);
 return <main data-ready={ready} className={screen==='game'&&v&&!['result','finished'].includes(v.phase)?`playing ${isMyTurn?'my-turn':'opponent-turn'}`:''}><header className="site-header"><button className="brand" onClick={()=>screen==='game'||screen==='lobby'?setRules(true):setScreen('menu')} aria-label="Lost Cities"><Compass/><span>LOST CITIES<small>THE EXPEDITION</small></span></button><nav>{screen==='game'&&v&&<><span role="status" className={`turn-pill ${room?.undo?'pending':v.turn===v.me?'mine':'theirs'}`}>{room?.undo?'되돌리기 대기':v.phase==='result'||v.phase==='finished'?'라운드 종료':v.turn===v.me?(busy?'처리 중…':v.phase==='draw'?'내 차례 · 가져오기':'내 차례 · 카드 놓기'):'상대 차례 · 기다리세요'}</span><button className="undo-button" disabled={busy||!!room?.undo||!!(session&&(offline||room?.closed||!room?.connected.every(Boolean)))||!(session?room?.canUndo:localHistory.current.length)} onClick={undo} title="내 마지막 차례 시작 전으로 되돌립니다">↶ 되돌리기</button></>}{v&&<span className="round-label">ROUND <b>{v.round}</b> / 3</span>}{session&&<span className="room-label">ROOM {session.code}</span>}<button className="text-button" onClick={()=>setRules(true)}><BookOpen size={17}/> 게임 방법</button>{(screen==='game'||screen==='lobby')&&<button className="text-button" onClick={leave}>나가기</button>}</nav></header>
 {error&&<div className="error" role="alert">{error}<button aria-label="오류 닫기" onClick={()=>setError('')}><X size={16}/></button>{offline&&<button onClick={resetLocal}>메인 메뉴로</button>}</div>}
 {screen==='menu'&&<section className="main-menu"><div className="menu-copy"><p className="eyebrow"><span/> YOUR NEXT ADVENTURE</p><h1>미지의 도시,<br/><em>당신의 한 수.</em></h1><p className="intro">다섯 개의 탐험대. 여덟 장의 카드.<br/>어디까지 나아갈지는 당신의 선택입니다.</p><div className="mode-options"><button onClick={()=>setScreen('ai')} className="mode-card"><span className="mode-icon"><Bot/></span><span><strong>AI와 플레이</strong><small>나만의 속도로, 새로운 전략으로</small></span><ArrowRight/></button><button onClick={()=>setScreen('online')} className="mode-card"><span className="mode-icon"><Users/></span><span><strong>친구와 온라인 플레이</strong><small>서로 다른 곳에서, 같은 탐험을</small></span><ArrowRight/></button></div><div className="menu-meta"><span>2 PLAYERS</span><i/><span>3 ROUNDS</span><i/><span>ONE GREAT JOURNEY</span></div></div><div className="menu-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><span className="north">N</span><Compass className="big-compass" strokeWidth={.6}/><div className="display-cards"><Card card={{id:'a',color:'blue',value:7}}/><Card card={{id:'b',color:'yellow',value:0}}/><Card card={{id:'c',color:'green',value:9}}/></div><p className="art-caption">FORTUNE FAVORS THE EXPLORER</p><span className="coord">25° 20′ N &nbsp; 32° 33′ E</span></div></section>}
 {screen==='ai'&&<section className="setup panel"><button className="text-button" onClick={()=>setScreen('menu')}><ArrowLeft size={17}/> 돌아가기</button><Bot className="setup-icon"/><p className="eyebrow">SOLO EXPEDITION</p><h1>어떤 탐험을 떠날까요?</h1><p>당신에게 맞는 상대를 선택하세요.</p><div className="difficulty">{(['Easy','Normal','Hard'] as Difficulty[]).map((d,i)=><button key={d} className={d===difficulty?'chosen':''} onClick={()=>setDifficulty(d)}><span>0{i+1}</span><strong>{d}</strong><small>{['가볍게 규칙 익히기','전략을 연습하는 탐험','빈틈을 읽는 도전자'][i]}</small></button>)}</div><button className="primary full" onClick={startAI}>탐험 시작 <ArrowRight size={18}/></button></section>}
 {screen==='online'&&<section className="setup panel"><button className="text-button" onClick={()=>setScreen('menu')}><ArrowLeft size={17}/> 돌아가기</button><Globe className="setup-icon"/><p className="eyebrow">A SHARED ADVENTURE</p><h1>친구와 떠나는 탐험</h1><p>방을 만들고, 여섯 자리 코드를 친구에게 보내세요.</p><button className="primary full" disabled={busy} onClick={()=>enter('create')}>{busy?'연결하는 중…':'새로운 방 만들기'} <ArrowRight size={18}/></button><div className="divider">초대받으셨나요?</div><label htmlFor="room-code">ROOM CODE</label><div className="join-row"><input id="room-code" value={code} maxLength={6} autoComplete="off" placeholder="A7K3Q9" onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''))} onKeyDown={e=>e.key==='Enter'&&code.length===6&&enter('join')}/><button className="secondary" disabled={busy||code.length!==6} onClick={()=>enter('join')}>참가하기</button></div></section>}
 {screen==='lobby'&&<section className="setup panel lobby"><p className="eyebrow">YOUR EXPEDITION ROOM</p><h1>함께할 탐험가를 기다립니다</h1><p>친구도 이 사이트에서 방 코드를 입력하면 됩니다.</p><div className="room-code">{session?.code||'······'}</div><button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(session?.code||'');setCopied(true);setTimeout(()=>setCopied(false),2000);}catch{setError('코드를 직접 선택해 복사해 주세요.');}}}>{copied?<Check size={16}/>:<Copy size={16}/>} {copied?'복사 완료':'코드 복사'}</button><div className="lobby-players">{[0,1].map(i=><div key={i}><Users/><strong>플레이어 {i+1}{i===0?' · 방장':''}</strong><span>{room?.connected[i]?'● 연결됨':i<(room?.count??0)?'재접속 대기 중':'친구를 기다리는 중…'}</span></div>)}</div>{room?.me===0?<button className="primary full" disabled={busy||!room?.connected.every(Boolean)||room.count!==2||room.closed} onClick={()=>perform(async()=>{const r=await api({type:'start'});updateRoom(r);setScreen('game');})}>게임 시작 <ArrowRight size={18}/></button>:<p>방장이 게임을 시작하면 탐험이 시작됩니다.</p>}<button className="text-button" onClick={leave}>게임 나가기</button></section>}
 {screen==='game'&&v&&<>{session&&(!room?.connected[1-v.me]||offline)&&<div className="connection-warning">{offline?'서버에 다시 연결하고 있습니다.':'상대방의 연결이 끊겼습니다. 재접속을 기다리고 있습니다.'} 방은 마지막 활동 후 24시간 유지됩니다.</div>}<GameTable v={v} send={send} busy={busy||!!room?.undo||!!(session&&(offline||room?.closed||!room?.connected.every(Boolean)))} opponent={session?'친구':`AI · ${difficulty}`} host={!session||room?.me===0} onReplay={()=>session?perform(async()=>{updateRoom(await api({type:'rematch'}));}):startAI()} onHome={leave}/></>}
 {turnFlash&&screen==='game'&&!room?.undo&&<div className="turn-arrival" role="status" aria-live="polite"><strong>내 차례입니다</strong><span>카드를 선택해 탐험을 이어가세요</span></div>}
 {undoNotice&&screen==='game'&&<div role="status" className="undo-notice" onClick={()=>setUndoNotice('')}>{undoNotice}</div>}
 <Dialog open={!!(session&&room?.undo&&!room.closed)}><DialogContent className="panel undo-dialog" showCloseButton={false} aria-describedby="undo-description"><DialogTitle>{room?.undo?.by===room?.me?'상대방의 동의를 기다립니다':'상대방이 되돌리기를 요청했습니다'}</DialogTitle><p id="undo-description">요청자의 마지막 차례 시작 전으로 돌아갑니다. 그 이후 양쪽이 놓거나 가져온 카드는 모두 취소됩니다.</p><div className="actions">{room?.undo?.by===room?.me?<button className="secondary" disabled={busy} onClick={()=>respondUndo('undo_cancel')}>요청 취소</button>:<><button className="primary" disabled={busy} onClick={()=>respondUndo('undo_accept')}>동의하고 되돌리기</button><button className="secondary" disabled={busy} onClick={()=>respondUndo('undo_decline')}>거절하고 계속</button></>}</div></DialogContent></Dialog>
 <footer><span>LOST CITIES</span><span>Explore the unknown.</span><span>독립 제작 · 비공식 팬 게임</span></footer>
 <Dialog open={rules} onOpenChange={setRules}><DialogContent className="rules panel" showCloseButton={false} aria-describedby={undefined}><button className="close secondary" onClick={()=>setRules(false)} aria-label="닫기"><X/></button><p className="eyebrow">FIELD GUIDE</p><DialogTitle>탐험가의 안내서</DialogTitle><h3>① 한 장을 놓거나 버리세요</h3><p>같은 색상의 탐험대에 숫자를 엄격한 오름차순으로 놓습니다. 투자(×)는 숫자보다 먼저, 최대 3장까지 놓을 수 있습니다.</p><h3>② 한 장을 가져오세요</h3><p>덱 또는 색상별 버림 더미의 맨 위 카드를 가져옵니다. 이번 턴에 방금 버린 카드는 바로 가져올 수 없습니다.</p><h3>탐험은 신중하게, 투자는 과감하게</h3><p>탐험 점수 = (숫자 합계 − 20) × (투자 카드 수 + 1). 8장 이상이면 추가 20점. 시작하지 않은 탐험대는 0점입니다.</p><h3>세 번의 여정</h3><p>덱의 마지막 카드를 가져오면 라운드가 끝납니다. 3라운드 누적 점수가 높으면 승리합니다. 동점은 무승부입니다.</p><button className="primary full" onClick={()=>setRules(false)}>준비됐어요</button></DialogContent></Dialog>
 </main>;
}




