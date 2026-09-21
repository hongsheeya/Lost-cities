import {type Action,type View,random} from './engine';
import {chooseAction as simplePolicy} from './easy';
import {plannerAction,type Weights} from './planner';
import {searchAction} from './search';
import trained from './ai-weights.json';
export type Difficulty='Easy'|'Normal'|'Hard';
export function chooseAction(v:View,level:Difficulty,rng=random):Action{
 if(level==='Easy')return simplePolicy(v,'Normal',rng);
 const weights:Weights=trained;
 return level==='Hard'?searchAction(v,weights,rng):plannerAction(v,weights);
}
