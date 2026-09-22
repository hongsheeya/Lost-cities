import {useState,type CSSProperties} from 'react';
import {Flag,Layers,ArrowDown,Compass} from 'lucide-react';
import {COLORS,labels,symbols,calculateExpeditionScore,canPlay,type View,type Action} from '../game/engine';
import {Card,CardFace} from './Card';
import {useActionFeedback} from './useActionFeedback';
import {ExpeditionStack} from './ExpeditionStack';

export function GameTable({v,send,busy,opponent,onReplay,onHome,host=true}:{v:View;send:(a:Action)=>void;busy:boolean;opponent:string;onReplay:()=>void;onHome:()=>void;host?:boolean}) {
 const [selected,setSelected]=useState<string|null>(null);
 const me=v.players[v.me],other=v.players[1-v.me],myTurn=v.turn===v.me;
 const card=me.hand.find(c=>c.id===selected);
 const {active,message,newCards}=useActionFeedback(v,opponent);
 const act=(a:Action)=>{send(a);setSelected(null);};
 const totals=[0,1].map(i=>v.results.reduce((s,r)=>s+r.totals[i],0));
 const expeditions=(player:typeof me,mine:boolean)=>{
  const stackCount=Math.max(1,...COLORS.map(c=>player.expeditions[c].length));
  return <div className={`expeditions ${mine?'my-expeditions':'opponent-expeditions'}`} style={{'--stack-count':stackCount} as CSSProperties}>
   {COLORS.map(color=>{
    const cards=player.expeditions[color];
    const multiplier=1+cards.filter(c=>c.value===0).length;
    const possible=mine&&card&&canPlay(cards,card,color)&&myTurn&&v.phase==='play';
    return <button key={color} className={`expedition ${color} ${possible?'possible':''}`} disabled={!possible||busy} onClick={()=>card&&act({type:'play',cardId:card.id,color})} aria-label={`${mine?'내':'상대'} ${labels[color]} 탐험대`}>
     <span className="exp-label"><span>{symbols[color]} {labels[color]}{multiplier>1&&<em className="investment-badge" aria-label={`투자 배율 ${multiplier}배`}>×{multiplier}</em>}</span><b>{calculateExpeditionScore(cards)}<small> 점</small></b></span>
     <ExpeditionStack cards={cards} color={color} possible={!!possible} gameKey={v.id+'-'+v.round}/>
     <span className="exp-foot">{cards.length?`${cards.length}장 · ×${1+cards.filter(x=>!x.value).length}`:'카드를 쌓아 탐험하세요'}</span>
    </button>;
   })}
  </div>;
 };
 if(v.phase==='result'||v.phase==='finished') {
  const r=v.results.at(-1)!,finished=v.phase==='finished',win=totals[v.me]-totals[1-v.me];
  return <section className="result panel"><Compass size={36}/><p className="eyebrow">{finished?'THE JOURNEY ENDS':`ROUND ${v.round} COMPLETE`}</p><h1>{finished?(win>0?'탐험의 승리':win<0?'다음 탐험을 기약하며':'멋진 무승부'):'이번 탐험의 기록'}</h1><p>{finished?'세 번의 여정, 당신이 남긴 발자취입니다.':'새로운 손패로 다음 도시를 탐험하세요.'}</p><table><thead><tr><th>탐험대</th><th>나</th><th>{opponent}</th></tr></thead><tbody>{COLORS.map(c=><tr key={c}><td className={c}>{symbols[c]} {labels[c]}</td><td>{r.scores[v.me][c]}</td><td>{r.scores[1-v.me][c]}</td></tr>)}<tr className="sum"><th>이번 라운드</th><td>{r.totals[v.me]}</td><td>{r.totals[1-v.me]}</td></tr>{v.results.map((x,i)=><tr key={i}><td>ROUND {i+1}</td><td>{x.totals[v.me]}</td><td>{x.totals[1-v.me]}</td></tr>)}<tr className="grand"><th>누적 점수</th><td>{totals[v.me]}</td><td>{totals[1-v.me]}</td></tr></tbody></table><div className="actions">{host?<button className="primary" disabled={busy} onClick={()=>finished?onReplay():send({type:'next'})}>{finished?'다시 플레이':'다음 라운드'} →</button>:<p>방장이 {finished?'다시 플레이':'다음 라운드'}를 시작할 때까지 기다려 주세요.</p>}<button className="secondary" onClick={onHome}>메인 메뉴</button></div></section>;
 }
 return <div className="game-layout">
  <section className="table-surface">
   <div className={`player-line ${!myTurn?'active-turn':''}`}><div><span className="avatar">{opponent==='친구'?'02':'AI'}</span><strong>{opponent}</strong><span className="muted">{other.handCount}장의 비공개 손패</span></div><div className="card-backs">{Array.from({length:other.handCount},(_,i)=><i key={i}/>)}</div></div>
   {expeditions(other,false)}
   <div className="center-line"><span>공용 탐험 지도</span><div className="line"/><span>DRAW & DISCARD</span></div>
   <div className="draw-row">
    <button className={`deck ${myTurn&&v.phase==='draw'?'possible':''}`} disabled={!myTurn||v.phase!=='draw'||busy} onClick={()=>act({type:'draw',source:'deck'})} aria-label="덱에서 가져오기"><span key={v.deckCount} className="deck-face"><Compass size={33}/><strong>{v.deckCount}</strong><span>드로우 덱</span></span></button>
    <div className="discard-grid">{COLORS.map(color=>{
     const top=v.discards[color].at(-1);
     const discardHere=myTurn&&v.phase==='play'&&card?.color===color;
     const drawHere=myTurn&&v.phase==='draw'&&!!top&&v.forbidden!==color;
     return <button key={color} className={`discard ${color} ${top?'has-cards':''} ${discardHere?'possible':''}`} disabled={busy||(!discardHere&&!drawHere)} onClick={()=>discardHere&&card?act({type:'discard',cardId:card.id}):act({type:'draw',source:color})} aria-label={discardHere?`${labels[color]} 버림 더미에 선택한 카드 버리기`:`${labels[color]} 버림 더미에서 가져오기`}>
      {top?<span key={top.id} className={`discard-face illustrated ${color} ${!top.value?'investment':''}`}><CardFace card={top}/></span>:<span className="discard-empty">{symbols[color]}</span>}
      <small>{discardHere?'여기에 버리기':`${labels[color]} · ${v.discards[color].length}장`}</small>
     </button>;
    })}</div>
   </div>
   <div className="action-feedback" aria-live="polite" aria-atomic="true"><span key={`${v.round}-${active?.revision??0}`} className="action-message"><span className={`action-badge ${active?.type??''}`}>{active?.type==='play'?'탐험':active?.type==='discard'?'버리기':active?.type==='draw'?'가져오기':'준비'}</span>{message}</span></div>
   <div className={`player-line mine ${myTurn?'active-turn':''}`}><div><span className="avatar">나</span><strong>나의 탐험대</strong></div><span className="muted">현재 <b>{COLORS.reduce((s,c)=>s+calculateExpeditionScore(me.expeditions[c]),0)}</b> 점</span></div>
   {expeditions(me,true)}
   <div key={`${v.round}-${v.turn}-${v.phase}`} className={`turn-banner ${myTurn?'active':''}`} role="status"><span>{myTurn?<Flag size={18}/>:<Compass size={18}/>} {myTurn?(v.phase==='play'?'당신의 차례':'카드를 한 장 가져오세요'):`${opponent}의 차례`}</span><small>{myTurn?(v.phase==='play'?'① 놓기 또는 버리기 → ② 가져오기':'드로우 덱 또는 버림 더미를 선택하세요'):'상대방이 탐험을 이어가고 있습니다.'}</small></div>
   <div className="hand-head"><strong>나의 손패 <small>{me.handCount}</small></strong><span>{card?`${labels[card.color]} ${card.value||'투자'} 선택됨`:'카드를 선택해 탐험을 이어가세요'}</span></div>
   <div className="hand">{[...me.hand].sort((a,b)=>COLORS.indexOf(a.color)-COLORS.indexOf(b.color)||a.value-b.value).map(c=><Card key={`${v.id}-${v.round}-${c.id}`} card={c} newlyDrawn={newCards.includes(c.id)} selected={selected===c.id} disabled={!myTurn||v.phase!=='play'||busy} onClick={()=>setSelected(selected===c.id?null:c.id)}/>)}</div>
   <div className="hand-actions"><button className="primary" disabled={!card||!myTurn||busy||!canPlay(me.expeditions[card.color],card)} onClick={()=>card&&act({type:'play',cardId:card.id})}><Flag size={16}/> 탐험대에 놓기</button><button className="secondary" disabled={!card||!myTurn||busy} onClick={()=>card&&act({type:'discard',cardId:card.id})}><ArrowDown size={16}/> 카드 버리기</button></div>
  </section>
  <aside className="game-aside"><div className="aside-section"><p className="eyebrow">EXPEDITION JOURNAL</p><h2>탐험 기록</h2><div className="round-dots">{[1,2,3].map(n=><span className={n===v.round?'current':''} key={n}>0{n}</span>)}</div><div className="score-pair"><span>나<b>{totals[v.me]}</b></span><span>{opponent}<b>{totals[1-v.me]}</b></span></div><small>완료한 라운드의 누적 점수</small></div><div className="aside-section"><Layers size={22}/><h3>한 장의 선택, 새로운 탐험.</h3><p>같은 색상의 카드를 오름차순으로 쌓으세요. 투자 카드는 숫자 카드보다 먼저!</p><div className="formula">(합계 − 20) × 투자 배율<br/><small>8장 이상 탐험하면 +20점</small></div></div><div className="aside-section logs"><p className="eyebrow">최근 발자취</p>{v.log.map((l,i)=><p key={i}>{l.replace(`플레이어 ${v.me+1}`,'나').replace(`플레이어 ${2-v.me}`,opponent)}</p>)}</div></aside>
 </div>;
}
