import {companion,prop} from './roam-art.mjs';
import {places} from './roam-scenes.mjs';

// Only show a voice symbol during listening. Even the narrator can be a choice.
export function speaker(id,listening=false){
 const wave='<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M7 17v6m6-12v18m7-23v28m7-21v14m6-10v6"/></svg>';
 return '<span class="guide-portrait" aria-hidden="true">'+(listening?wave:companion(id))+'</span>';
}
export const tint=id=>places[id].tint;

export const completeMark='<i class="completion-seal" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12 10 18 21 6"/></svg></i>';

// These are stage props, not additional answers or persistent rewards.
// A short physical reaction is shared by the story cut and the partner's finish.
const set={
 station:['seal','star'],castle:['ore','crystal'],mars:['sand','car'],
 ship:['bloom','leaf'],ocean:['bubbles','bubble'],dino:['canopy','leaf'],
 city:['cogs','gear'],train:['comet','star'],sky:['wind','feather'],
 ice:['splash','drop'],valley:['fireflies','bug']
};
export function flourish(id){
 const [kind,object]=set[id];
 return '<span class="flourish fx-'+kind+'" aria-hidden="true">'+
  Array.from({length:6},(_,i)=>{
   const asset=id==='ship'&&i%3===1?'flower':id==='mars'&&i!==0?'':id==='ice'&&i%2?'snow':object;
   return '<i style="--i:'+i+';--side:'+(i%2?1:-1)+';--row:'+Math.floor(i/2)+'">'+(asset?prop(asset):'')+'</i>';
  }).join('')+'</span>';
}
export function onWin(id,q,icon){
 const cart=id==='castle'&&q.action==='pair'&&q.answerWord==='gold';
 return flourish(id)+completeMark+(cart?
  '<span class="gold-ride"><img alt="" draggable="false" src="media/prop-cart.webp"><i></i></span>'+
  '<span class="send-cart">出发'+icon('arrow')+'</span>':'');
}
