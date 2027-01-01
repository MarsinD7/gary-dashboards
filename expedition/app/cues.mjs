import {roamCues} from './roam-scenes.mjs';
import {afterwords} from './afterwords.mjs';
import {script} from './film.mjs';
import {phrases} from './station-story.mjs';
import {demos,coach} from './actions.mjs';
import {taskCue} from './engine.mjs';
import {packingClips} from './packing.mjs';
export const lines={
  again:'没关系，慢慢来。',help:'看一看，亮起来的地方。',listen:'再听一次。',ok:'你找到了！',room:'点一点发光的地方。',route:'想先去哪里呢？',
  sign:'点一下，找到这个字。',join:'按顺序，把两个字拼起来。',hear:'听一听，找一找。',pair:'听单词，把图片送回去。',
  pack:'还差多少？把它们送过去。',count:'点一点，数一数。',code:'按一下正确的数字。',shape:'沿着图形的边数一数。',compare:'比一比，哪边更多？',
  ready:'准备好了吗？出发吧！',done:'我们一起放好了。',select:'选一个想去的地方。',back:'我们下次再来。'
};
// Each sentence can pause naturally before the explanation continues.
export const facts=w=>w.fact.match(/[^。！？]+[。！？]?/g);
export const replayLines=w=>w.chapters.flatMap(([,,,,tasks])=>
 tasks.flatMap(task=>task[0]==='pack'?packingClips(task):[]));
export function spoken(worlds){
 const voices=new Set([...Object.values(lines),coach,...Object.values(afterwords),...roamCues(worlds)]);
 for(const w of worlds){
   const film=w.id==='station'?[...script(w),...Object.values(phrases)]:[...script(w),...facts(w)];
   for(const t of [...demos[w.id],...film,w.opening,w.closing,w.choice[4],...(w.results||[]),...replayLines(w)])voices.add(t);
   for(const [,,,intro,tasks] of w.chapters){
    voices.add(intro);
    for(const task of tasks)voices.add(taskCue(task));
   }
 }
 if(voices.has(undefined))throw Error('Missing cue');
 return [...voices];
}
