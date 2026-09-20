import {labels,symbols,type Card as CardType} from '../game/engine';
export function Card({card,selected=false,disabled=false,onClick}:{card:CardType;selected?:boolean;disabled?:boolean;onClick?:()=>void}){
 return <button type="button" className={`card ${card.color} ${!card.value?'investment':''} ${selected?'selected':''}`} aria-label={`${labels[card.color]} ${card.value||'투자'}`} aria-pressed={selected} disabled={disabled} onClick={onClick}><span className="corner">{card.value||'×'}</span><span className="card-symbol">{symbols[card.color]}</span><strong>{card.value||'INVEST'}</strong><span className="card-label">{labels[card.color]}</span><span className="corner bottom">{card.value||'×'}</span></button>;
}
