import {labels,symbols,type Card as CardType} from '../game/engine';
export function CardFace({card,investmentMultiplier}:{card:CardType;investmentMultiplier?:number}) {
 return <><span className="card-art" aria-hidden="true"/><span className="card-top"><b>{card.value||(investmentMultiplier?`×${investmentMultiplier}`:'×')}</b><span>{symbols[card.color]}</span></span><span className="card-title">{card.value ? labels[card.color] : '투자 계약'}</span><span className="card-bottom">{card.value||'INVEST'}</span></>;
}
export function Card({card,selected=false,disabled=false,onClick,onDoubleClick,newlyDrawn=false}:{card:CardType;selected?:boolean;disabled?:boolean;onClick?:()=>void;onDoubleClick?:()=>void;newlyDrawn?:boolean}) {
 return <button type="button" className={`card illustrated ${card.color} ${!card.value?'investment':''} ${selected?'selected':''} ${newlyDrawn?'newly-drawn':''}`} data-card-id={card.id} aria-label={`${labels[card.color]} ${card.value||'투자'}`} aria-pressed={selected} disabled={disabled} onClick={onClick} onDoubleClick={onDoubleClick}><CardFace card={card}/></button>;
}
