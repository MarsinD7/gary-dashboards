import {esc, pad} from './helpers.js';

// Original technique drills, independent of any song or transcription.
const studies=[
  ['晨光分解练习','指弹',68,3,'基础分解','保持四根手指放松，每次拨弦的音量尽量一致。'],
  ['风中的空弦','指弹',72,2,'交替拨弦','用食指和中指交替拨相邻的空弦，慢慢找到均匀的触弦点。'],
  ['雨滴节奏游戏','弹唱',76,3,'闷音扫弦','一人念出今天的天气，另一人轻按琴弦，用扫弦回应。',true],
  ['指尖漫步','指弹',66,2,'品格练习','每根手指依次按一品，换弦时让手腕保持自然。'],
  ['小小回声','弹唱',82,2,'听辨节奏','你打一下拍子，孩子跟着拍一下。交换角色，试试谁能跟得最稳。',true],
  ['黄昏里的换把','指弹',62,3,'平移换把','用同一根手指换到相邻把位，找到手指放松和发力的时机。'],
  ['海边的四拍','弹唱',84,2,'力度控制','左手轻放在弦上，右手每四拍加一个重音，练习强弱变化。'],
  ['手心里的鼓点','弹唱',74,2,'节奏游戏','轮流做指挥，指挥抬手时一起停，放下时再从第一拍开始。',true],
];
export const demo=studies.map(([title,kind,bpm,pages,tech,note,family],i)=>({
  id:'study-'+i,title,kind,bpm,pages,artist:'原创练习',arranger:'Guitar Room',capo:0,
  progress:i===0?'练习中':i===1?'待练习':'收藏',techniques:[tech],exercise:i,note,family:!!family,
}));
const strokes = [
  [6,3,2,1,5,3,2,1],[2,1,2,1,3,2,3,2],[2,2,2,2,2,2,2,2],[1,1,1,1,2,2,2,2],
  [1,1,1,1,1,1,1,1],[3,3,3,3,3,3,3,3],[4,4,4,4,4,4,4,4],[2,2,2,2,2,2,2,2]
];
const steps=['放慢速度','交替练习','完整连奏'];
export function exerciseSheet(song,p) {
  const index=song.exercise, vocal=song.kind==='弹唱';
  const seq=strokes[index], bpm=Math.max(36,song.bpm-(song.pages-p)*10);
  const block = (b) => {
    const n=b+(p-1)*3;
    const beat = seq.map((_s,j)=>{
      const i = (j+n*2)%8,s=seq[i], x=78+j*66,y=24+(s-1)*14;
      const fret=index===3?(i%4)+1:index===5?[1,2,3,4,5,4,3,2][i]:0;
      const accent=(j+n)%4===0?'#b05220':'#292118';
      const strokes=vocal?'<path d="M'+x+' 32v53m-5-7 5 7 5-7" fill="none" stroke="'+accent+'" stroke-width="2.2"/><text x="'+x+'" y="114">'+((j+n)%4===0?'重':'轻')+'</text>'
        :'<rect x="'+(x-9)+'" y="'+(y-7)+'" width="18" height="14" fill="#fffcf4"/><text x="'+x+'" y="'+(y+5)+'" font-size="16" font-weight="bold" fill="'+accent+'">'+fret+'</text><text x="'+x+'" y="114">'+(index===0?['p','i','m','a','p','i','m','a'][i]:['i','m'][i%2])+'</text>';
      return '<text x="'+x+'" y="12" fill="#856f56">'+(j%4+1)+'</text>'+strokes;
    }).join('');
    return '<svg viewBox="0 0 600 124" role="img" aria-label="第 '+(b+1)+' 组'+(vocal?' 闷音节奏练习':' 六线指法练习')+'" font-family="Georgia,serif" font-size="11" text-anchor="middle">'+
      '<text x="17" y="50" font-weight="bold">T<tspan x="17" dy="13">A</tspan><tspan x="17" dy="13">B</tspan></text>'+
      [0,1,2,3,4,5].map(k=>'<path d="M31 '+(24+k*14)+'H588" stroke="#776b5c"/>').join('')+
      '<path d="M31 24v70M309 24v70M584 24v70M588 24v70" stroke="#352819" stroke-width="2"/>'+beat+'</svg>';
  };
  return '<article class="study"><div class="study-top"><span>GUITAR ROOM &nbsp; / &nbsp; STUDY '+pad(index+1)+'</span><span>'+pad(p)+' &nbsp; / &nbsp; '+pad(song.pages)+'</span></div>'+
    '<h2>'+esc(song.title)+'</h2><p>'+steps[p===song.pages?2:p-1]+'　·　♩ = '+bpm+'　·　4/4</p>'+
    '<section>'+[0,1,2].map(block).join('')+'</section><footer><strong>'+esc(song.techniques[0])+'</strong>　'+esc(song.note)+'<br>'+
    (vocal?'箭头表示往下轻扫闷音，每个数字一拍。':'数字代表品格，0 为空弦。p / i / m / a 分别代表拇指、食指、中指和无名指。')+'</footer></article>';
}
