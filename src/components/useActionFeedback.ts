import {useEffect,useRef,useState} from 'react';
import {type GameEvent,type View,labels} from '../game/engine';

export function useActionFeedback(view:View,opponent:string) {
 const last=useRef({id:view.id,round:view.round,revision:view.revision});
 const [queue,setQueue]=useState<GameEvent[]>([]);
 const [active,setActive]=useState<GameEvent|null>(null);
 const [newCards,setNewCards]=useState<string[]>([]);
 const hand=useRef(view.players[view.me].hand.map(c=>c.id));
 useEffect(()=>{
  const ids=view.players[view.me].hand.map(c=>c.id);
  if(last.current.id!==view.id||last.current.round!==view.round){
   setQueue([]);setActive(null);setNewCards([]);
  }else if(view.revision>last.current.revision){
   const events=(view.events??[]).filter(e=>e.revision>last.current.revision);
   if(!events.length){setQueue([]);setActive(null);}else setQueue(q=>[...q,...events].slice(-8));
   setNewCards(ids.filter(id=>!hand.current.includes(id)));
  }
  hand.current=ids;last.current={id:view.id,round:view.round,revision:view.revision};
 },[view.id,view.round,view.revision,view.me]);
 useEffect(()=>{
  if(!queue.length)return;
  setActive(queue[0]);
  const timer=setTimeout(()=>setQueue(q=>q.slice(1)),620);
  return()=>clearTimeout(timer);
 },[queue]);
 const name=active?.actor===view.me?'나':opponent;
 const message=!active?'탐험 준비 완료 · 카드를 선택해 주세요.':active.type==='draw'
  ?`${name} · ${active.source==='deck'?'드로우 덱':`${labels[active.source!]} 버림 더미`}에서 1장 가져옴`
  :`${name} · ${labels[active.color!]} ${active.card?.value||'투자'} ${active.type==='play'?'탐험대에 놓음':'버림 더미에 놓음'}`;
 return {active,message,newCards};
}
