'use strict';
// Six original, generated one-shots. Decode once per session and
// share the existing audio context, with no synth fallback for combat sounds.
const gameSfxNames=['swipe','electric','crunch','dash','slam','lightning','womp'];
const gameSfxBytes=new Map(),gameSfxBuffers=new Map(),gameSfxLast=new Map();
const gameSfxVoices=new Set();
let gameSfxMaster=null,gameSfxLoad=null;
if(typeof fetch==='function') for(const name of gameSfxNames){
 gameSfxBytes.set(name,fetch('assets/sfx/'+name+'.wav?v=49').then(r=>{if(!r.ok)throw Error('SFX download');return r.arrayBuffer()}).catch(()=>null))
}
function gameSfxUnlock(){
 if(!sound)return;
 try{
  audio??=new(window.AudioContext||window.webkitAudioContext)();
  if(audio.state!=='running'&&audio.state!=='closed')audio.resume().catch(()=>{});
  if(!gameSfxMaster){
   gameSfxMaster=audio.createGain();gameSfxMaster.gain.value=.84*(typeof gameSettings==='undefined'?1:gameSettings.sfx);
   // A limiter keeps a close-up hit and several enemies from clipping.
   const compressor=audio.createDynamicsCompressor();
   compressor.threshold.value=-12;compressor.knee.value=9;compressor.ratio.value=5;compressor.attack.value=.003;compressor.release.value=.12;
   gameSfxMaster.connect(compressor);compressor.connect(audio.destination);
  }
  if(!gameSfxLoad){
   gameSfxLoad=Promise.all(gameSfxNames.map(async name=>{
    try{const bytes=await gameSfxBytes.get(name);if(bytes)gameSfxBuffers.set(name,await audio.decodeAudioData(bytes.slice(0)))}catch(e){console.warn('Sound effect unavailable:',name)}
   }))
  }
 }catch{}
}
function gameSfxMute(){
 if(gameSfxMaster)gameSfxMaster.gain.value=sound?.84*(typeof gameSettings==='undefined'?1:gameSettings.sfx):0;
 if(sound)gameSfxUnlock()
}
addEventListener('pointerdown',gameSfxUnlock,{capture:true,passive:true});
addEventListener('keydown',gameSfxUnlock,{capture:true,passive:true});
function playGameSfx(name,volume=1,rate=1,group=name,gap=.055){
 if(!sound)return;
 if(!audio||audio.state!=='running'||!gameSfxMaster)gameSfxUnlock();
 const buffer=gameSfxBuffers.get(name);
 if(!buffer||!audio||audio.state!=='running'||!gameSfxMaster)return;
 const now=audio.currentTime;
 if(now-(gameSfxLast.get(group)??-10)<gap)return;
 if(gameSfxVoices.size>=12){
  // Player actions/hits take precedence over far-off enemy volleys.
  if(group.startsWith('enemy'))return;
  const oldest=gameSfxVoices.values().next().value;try{oldest.stop()}catch{}gameSfxVoices.delete(oldest);
 }
 try{
  const source=audio.createBufferSource(),gain=audio.createGain();
  source.buffer=buffer;source.playbackRate.value=rate*(.96+Math.random()*.08);
  gain.gain.value=clamp(group==='reflect'?volume*.30:volume,0,1.2);source.connect(gain);gain.connect(gameSfxMaster);
  source.onended=()=>{gameSfxVoices.delete(source);source.disconnect();gain.disconnect()};
  gameSfxVoices.add(source);gameSfxLast.set(group,now);source.start();
 }catch{}
}
// Match the two attack effects by perceived level, keeping contact crunch prominent.
function heroSound(char,power=1){playGameSfx(char?'swipe':'electric',char?.20*power:.14*power,power>1?.87:char?1.15:1.08,'heroAttack',.055)}
function impactSound(heavy=false){playGameSfx('crunch',heavy?1.03:.91,heavy?.85:1.16,'hit',.045)}
function damageSound(){playGameSfx('crunch',.75,.78,'hurt',.09)}
function dashSound(){playGameSfx('dash',.76,1.05,'dash',.08)}
function dropSound(){playGameSfx('slam',.94,.90,'drop',.08)}
function enemyFireSound(){playGameSfx('electric',.40,.73,'enemyFire',.09)}
function enemySwipeSound(heavy=false){playGameSfx('swipe',heavy?.60:.43,heavy?.72:.90,'enemySwipe',.08)}
function enemyDashSound(){playGameSfx('dash',.49,.73,'enemyRush',.10)}
function enemySlamSound(){playGameSfx('slam',.62,.77,'enemySlam',.12)}

function swapSound(char){playGameSfx('lightning',.72,char?.93:1.07,'swap',.10)}
