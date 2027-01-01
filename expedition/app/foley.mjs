// Original, short physical effects. No downloads, music, speech or device synth.
// A strike is a damped resonator with a pitch slide and/or a band of filtered
// noise. Millisecond offsets keep the transients aligned on the audio clock.
const materials={
 station(hit,finish){ // catch, then pressure seal
  hit(0,44,1530,590,.45,.52);
  hit(44,108,530,165,.65,.33);
  if(finish)hit(140,365,4600,660,.23,1,44);
 },
 castle(hit,finish){ // ore clink and two pairs of wheels crossing the track
  hit(0,188,1820,1710,.28,.06);
  hit(10,140,625,294,.51,.32);
  if(finish)for(const t of [159,203,329,369,475,513,609,641])hit(t,85,245,116,.6-t*.00067,.59);
 },
 mars(hit,finish){ // tyres on loose sand
  hit(0,148,520,121,.52,.7);
  hit(12,finish?598:188,4600,630,.48,1,27);
  if(finish)hit(110,418,88,265,.26,.34,98);
 },
 ship(hit,finish){ // droplet landing, then leaves rustling
  hit(0,123,440,1340,.42,.04);
  hit(62,100,820,1620,.21,.04);
  if(finish)hit(205,425,2450,970,.36,1,80);
 },
 ocean(hit,finish){ // a little column of bubbles
  hit(0,170,210,663,.49,.03);
  hit(102,136,373,1163,.31,.01);
  if(finish){
   hit(215,440,1780,457,.24,1,85);
   hit(258,162,292,761,.32,.04);
   hit(409,145,585,1530,.24,.01);
  }
 },
 dino(hit,finish){ // a hollow wooden knock, then soft footsteps
  hit(0,137,385,210,.69,.17);
  hit(6,75,1170,864,.33,.22);
  for(const t of finish?[172,366]:[162])hit(t,140,167,78,.62,.47,9);
 },
 city(hit,finish){ // teeth engaging in a ratchet
  for(const t of finish?[0,47,91,137,196,266,357]:[0,51,103])hit(t,36,1170,430,.54,.44);
  if(finish)hit(385,210,413,235,.32,.45);
 },
 train(hit,finish){ // rail joint and a short steam release
  for(const t of finish?[0,72,228,291,419,476]:[0,72])hit(t,84,365,100,.49,.38);
  if(finish)hit(177,591,5100,1223,.24,1,48);
 },
 sky(hit,finish){ // a gust catching fabric
  hit(0,finish?692:273,490,2920,.52,1,finish?170:45);
  hit(52,190,810,431,.37,.89,23);
  if(finish)hit(237,346,508,870,.13,.4,73);
 },
 ice(hit,finish){ // ice skate, then a splash
  hit(0,249,4570,1340,.43,.95,28);
  hit(7,186,2662,2234,.18,.06);
  if(finish){
   hit(194,342,4150,410,.51,1,11);
   hit(212,158,220,92,.48,.15);
   hit(340,177,398,964,.24,.03);
  }
 },
 valley(hit,finish){ // soft wings settling, breath fading
  hit(0,223,2160,990,.24,.94,42);
  hit(78,235,775,531,.12,.04,25);
  if(finish)hit(245,568,650,180,.28,.97,120);
 }
};
export function printEffect(world,kind,rate=24000){
 const finish=kind==='land';
 const data=new Float32Array(Math.ceil(rate*.85));
 let end=0,seed=137;
 function hit(delay,ms,from,to,level,noise,attack=3){
  const at=Math.round(delay*rate/1000),n=Math.round(ms*rate/1000);
  let phase=0,low=0,base=0;
  for(let i=0;i<n;i++){
   const t=i/n,f=from+(to-from)*t;
   phase+=2*Math.PI*f/rate;
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   low+=(seed/2147483648-1-low)*Math.min(.96,6*f/rate);
   base+=(low-base)*1.55*f/rate;
   const wave=Math.sin(phase)*(1-noise)+(low-base)*1.9*noise;
   const env=Math.min(1,t*ms/attack)*(1-t)**2;
   data[at+i]+=level*env*wave;
  }
  end=Math.max(end,at+n);
 }
 if(kind==='undo')hit(0,119,700,250,.41,.12);
 else if(kind==='retry')hit(0,158,240,306,.3,.32,14);
 else if(Object.hasOwn(materials,world))materials[world](hit,finish);
 else hit(0,finish?280:120,340,680,.4,.08);
 // Leave room for the spoken word, including a replay during the tail.
 for(let i=0;i<end;i++)data[i]=.145*Math.tanh(data[i]*1.24);
 return data.slice(0,end);
}
