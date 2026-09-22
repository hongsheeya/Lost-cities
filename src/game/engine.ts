export const COLORS = ['red','blue','green','yellow','white'] as const;
export type Color = typeof COLORS[number];
export type Card = { id: string; color: Color; value: number };
export type Piles = Record<Color, Card[]>;
export type Player = { hand: Card[]; expeditions: Piles };
export type RoundResult = { scores: [Record<Color,number>, Record<Color,number>]; totals: [number,number] };
export type GameEvent = {revision:number;actor:0|1;type:'play'|'discard'|'draw';color?:Color;card?:Card;source?:'deck'|Color};
export type Game = { events?:GameEvent[]; id:string; players:[Player,Player]; deck:Card[]; discards:Piles; turn:0|1; phase:'play'|'draw'|'result'|'finished'; round:number; results:RoundResult[]; forbidden:Color|null; log:string[]; discarded:[Card[],Card[]]; revision:number };
export type Action = {type:'play'|'discard'; cardId:string; color?:Color} | {type:'draw'; source:'deck'|Color} | {type:'next'};
export const labels:Record<Color,string> = {red:'화산',blue:'해저',green:'밀림',yellow:'사막',white:'설산'};
export const symbols:Record<Color,string> = {red:'▲',blue:'≈',green:'♧',yellow:'◈',white:'❄'};
export const piles = ():Piles => Object.fromEntries(COLORS.map(c=>[c,[] as Card[]])) as Piles;
export function createDeck():Card[] { return COLORS.flatMap(color=>Array.from({length:12},(_,i)=>({id:`${color}-${i}`,color,value:i<3?0:i-1}))); }
export function random():number {const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]/4294967296;}
function uniformIndex(size:number):number {const limit=Math.floor(4294967296/size)*size,a=new Uint32Array(1);do{crypto.getRandomValues(a);}while(a[0]>=limit);return a[0]%size;}
export function shuffle(cards:Card[], rng=random):Card[] {const a=[...cards];for(let i=a.length-1;i>0;i--){const j=rng===random?uniformIndex(i+1):Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function calculateExpeditionScore(cards:Card[]):number {if(!cards.length)return 0;return (cards.reduce((s,c)=>s+c.value,0)-20)*(1+cards.filter(c=>c.value===0).length)+(cards.length>=8?20:0);}
export function canPlay(cards:Card[],card:Card,color=card.color):boolean {if(card.color!==color||cards.some(c=>c.color!==color))return false;const last=cards.at(-1)?.value??0;return card.value===0?last===0&&cards.length<3:card.value>last;}
export function newGame(rng=random):Game {return deal({id:crypto.randomUUID(),players:[] as unknown as [Player,Player],deck:[],discards:piles(),turn:0,phase:'play',round:1,results:[],forbidden:null,log:[],discarded:[[],[]],revision:0},rng);}
function deal(g:Game,rng=random):Game {const deck=shuffle(createDeck(),rng);g.players=[{hand:deck.splice(0,8),expeditions:piles()},{hand:deck.splice(0,8),expeditions:piles()}];g.deck=deck;g.discards=piles();g.turn=((g.round-1)%2) as 0|1;g.phase='play';g.forbidden=null;g.discarded=[[],[]];g.events=[];g.log=[`라운드 ${g.round} · 탐험을 시작합니다.`];return g;}
function fail(message:string):never{throw new Error(message);}
export function applyAction(state:Game,actor:number,action:Action):Game {
 const g=structuredClone(state);
 if(actor!==0&&actor!==1)fail('플레이어를 확인할 수 없습니다.');
 if(action.type==='next'){if(g.phase!=='result')fail('라운드가 끝난 후에 진행할 수 있습니다.');g.round++;g.revision++;return deal(g);}
 if(g.phase==='result'||g.phase==='finished')fail('이미 종료된 라운드입니다.');
 if(g.turn!==actor)fail('상대방의 턴입니다.');
 const p=g.players[actor];
 if(action.type==='play'||action.type==='discard'){
  if(g.phase!=='play')fail('카드를 먼저 한 장 가져오세요.');
  const index=p.hand.findIndex(c=>c.id===action.cardId);if(index<0)fail('손패에 없는 카드입니다.');
  const card=p.hand[index];
  if(action.type==='play'){
   if(!canPlay(p.expeditions[card.color],card,action.color??card.color))fail(`${labels[card.color]} 탐험대에는 마지막 숫자보다 높은 카드만 놓을 수 있습니다. 투자는 숫자보다 먼저 놓으세요.`);
   p.expeditions[card.color].push(card);
  }else{g.discards[card.color].push(card);g.forbidden=card.color;g.discarded[actor].push(card);}
  g.events=[...(g.events??[]),{revision:g.revision+1,actor:actor as 0|1,type:action.type,color:card.color,card}].slice(-8);
  p.hand.splice(index,1);g.phase='draw';g.log.unshift(`플레이어 ${actor+1} · ${labels[card.color]} ${card.value||'투자'} ${action.type==='play'?'탐험':'버림'}`);
 }else if(action.type==='draw'){
  if(g.phase!=='draw')fail('먼저 카드를 탐험대에 놓거나 버리세요.');
  if(action.source!=='deck'&&!COLORS.includes(action.source))fail('잘못된 드로우 위치입니다.');
  if(action.source===g.forbidden)fail('방금 버린 카드는 가져올 수 없습니다.');
  const source=action.source==='deck'?g.deck:g.discards[action.source];
  const card=source.pop();if(!card)fail('가져올 카드가 없습니다.');p.hand.push(card);
  g.events=[...(g.events??[]),{revision:g.revision+1,actor:actor as 0|1,type:'draw' as const,source:action.source,...(action.source==='deck'?{}:{color:card.color,card})}].slice(-8);
  g.forbidden=null;g.turn=(1-g.turn) as 0|1;g.phase='play';
  if(!g.deck.length){const scores=g.players.map(p=>Object.fromEntries(COLORS.map(c=>[c,calculateExpeditionScore(p.expeditions[c])])) as Record<Color,number>) as RoundResult['scores'];g.results.push({scores,totals:scores.map(s=>Object.values(s).reduce((a,b)=>a+b,0)) as [number,number]});g.phase=g.round===3?'finished':'result';}
 }else fail('잘못된 행동입니다.');
 g.log=g.log.slice(0,6);g.revision++;return g;
}
export type View = Omit<Game,'deck'|'players'> & {me:0|1;deckCount:number;players:[{hand:Card[];handCount:number;expeditions:Piles},{hand:Card[];handCount:number;expeditions:Piles}]};
export function viewFor(g:Game,me:0|1):View {const {deck,players,...publicState}=g;return {...publicState,me,deckCount:deck.length,players:players.map((p,i)=>({hand:i===me?p.hand:[],handCount:p.hand.length,expeditions:p.expeditions})) as View['players']};}


