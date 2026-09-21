import {chooseAction,type Difficulty} from './ai';
import {type View} from './engine';
self.onmessage=(event:MessageEvent<{view:View;level:Difficulty}>)=>{
 const {view,level}=event.data;
 try{self.postMessage({id:view.id,revision:view.revision,action:chooseAction(view,level)});}
 catch(e){self.postMessage({id:view.id,revision:view.revision,error:e instanceof Error?e.message:'AI error'});}
};
