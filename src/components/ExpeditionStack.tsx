import {useEffect,useRef,type CSSProperties} from 'react';
import {type Card,type Color,labels} from '../game/engine';
import {CardFace} from './Card';
export function ExpeditionStack({cards,color,possible,gameKey}:{cards:Card[];color:Color;possible:boolean;gameKey:string}){
 const stack=useRef<HTMLSpanElement>(null);
 useEffect(()=>{if(stack.current)stack.current.scrollTop=stack.current.scrollHeight;},[cards.length,gameKey]);
 return <span ref={stack} className="expedition-stack" style={{'--stack-count':Math.max(1,cards.length)} as CSSProperties} tabIndex={0} aria-label={`${labels[color]} 카드 더미 · ${cards.map(c=>c.value||'투자').join(', ')||'비어 있음'}`}>
  {cards.length?cards.map((item,index)=><span key={`${gameKey}-${item.id}`} className={`stack-card illustrated ${color} ${!item.value?'investment':''}`} style={{'--card-index':index} as CSSProperties} data-card-id={item.id} aria-label={`${labels[color]} ${item.value||`투자 ×${1+cards.slice(0,index+1).filter(c=>!c.value).length}`}`}><CardFace card={item} investmentMultiplier={!item.value?1+cards.slice(0,index+1).filter(c=>!c.value).length:undefined}/></span>):<span className={`empty-slot illustrated ${color}`}><span className="card-art"/><span className="empty-caption">{possible?'탐험 시작 +':'미개척'}</span></span>}
 </span>;
}
