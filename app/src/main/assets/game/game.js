'use strict';
const HOME_CHARGE_SPEED=410,HOME_CHARGE_TIME=1.32;
const elementCache=new Map();
const $=id=>{let el=elementCache.get(id);if(!el){el=document.getElementById(id);if(el)elementCache.set(id,el)}return el}, c=$('screen'), g=c.getContext('2d',{alpha:false}), H=540,END=10000,ARENA_START=9020,ARENA_END=9860,BOSS_HOME=9440;let W=960;
// Stage-specific images are created without fetching until their stage is prepared.
const imagePaths=new WeakMap();
function activateImage(i){if(imagePaths.has(i)&&!i.getAttribute('src'))i.src=imagePaths.get(i);return i}
function releaseImage(i){if(imagePaths.has(i))i.removeAttribute('src')}
const img=(name,eager=false)=>{const i=new Image();imagePaths.set(i,'assets/'+name);if(eager)activateImage(i);return i}, bg=img('home.webp'), sheet=img('sprites.webp'), portraitSheet=img('portraits.webp'), runSheet=img('run.webp'), enemySheet=img('enemies.webp'), bossSheet=img('gatekeeper.webp'), titleArt=$('titleArtwork'), interludeArt=img('interlude-01.webp'), interlude2Art=img('interlude-02.webp',false), interlude3Art=img('interlude-03.webp',false), interlude4Art=img('interlude-04.webp',false);
let titleRetries=0;
titleArt.addEventListener('error',()=>{if(titleRetries++<2)setTimeout(()=>{titleArt.src='assets/title.webp?retry='+titleRetries},250*titleRetries)});
if(titleArt.complete&&!titleArt.naturalWidth)titleArt.src='assets/title.webp?retry=0';
const chaosFistTexture=img('chaos-fist.webp');
const frames=Array.from({length:2},()=>Array(4).fill(null)), runFrames=Array.from({length:2},()=>Array(4).fill(null));let runScales=[1,1], runCanvas=null;let portraits=[], talkPortraits=[], enemyAtlas=null,bossAtlas=null;
const isAndroidApp=navigator.userAgent.includes('SystemFailureAndroid/');
const isTouch=isAndroidApp||matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
if(isAndroidApp)document.documentElement.classList.add('android-app');
if(isTouch)document.documentElement.classList.add('touchmode');
const colors=['#7ef7d8','#ff55a6'], names=['ALLIE GO!','BETAny'], ENERGY_COST=20, ENERGY_REGEN=14.5, MELEE_REACH=142, SPECIAL_CD=12, SHIELD_TIME=.72, SHIELD_RADIUS=84, COMBO_TIME=.82;
const BASE_CAMERA_ZOOM=1.12, SWAP_TIME=.72;
const PLATFORM_BOLT_LIFT=12, PLATFORM_BOLT_PAD=29;
let activeStage=1;
let state='title', t=0,last=performance.now(), camera=0, zoom=1, cameraY=0, idleTime=0, zoomPulse=0, impactCam=null, dynamicCamera=!matchMedia('(prefers-reduced-motion: reduce)').matches, shake=0, flash=0, stageRevealTime=0, p, platforms, foes, gates, shots, enemyShots, bits, pickups, checkpoints, boss, dialogue, flags, sound=true, audio, musicTick=0, best=0, held={}, edge={}, mode='';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), rnd=(a,b)=>a+Math.random()*(b-a), edgeKey=k=>{let v=edge[k];delete edge[k];return v}, overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
let screenNoteTimer, stageLoadRequest=0;
const combatPointerResets=[];
function syncViewport(){
 const size=$('game').getBoundingClientRect?.();if(!size||size.width<=0||size.height<=0)return;
 const actual=Math.round(clamp(size.width/size.height*H,600,2400));
 if(actual!==W){const old=W;W=actual;c.width=W;c.height=H;if(activeStage===5&&typeof coreResize==='function')coreResize(old);else if(activeStage===4&&typeof signalResize==='function')signalResize(old);else camera=clamp(camera,0,Math.max(0,(activeStage===2?cacheViewEnd():activeStage===3?(memory?.end??END):END)-W/zoom));}
}
function inFullscreen(){return !!(document.fullscreenElement||document.webkitFullscreenElement)}
function updateFullButton(){const active=inFullscreen();$('fullscreen').textContent=active?'✕':'⛶';$('fullscreen').setAttribute('aria-label',active?'Exit fullscreen':'Enter fullscreen');$('fullscreen').setAttribute('title',active?'Exit fullscreen':'Enter fullscreen')}
function screenNote(msg){$('screenNote').textContent=msg;$('screenNote').hidden=false;clearTimeout(screenNoteTimer);screenNoteTimer=setTimeout(()=>$('screenNote').hidden=true,3800)}
async function fullScreen(quiet=false,allowExit=true){
 if(isAndroidApp)return; // The native activity owns immersive mode.
 if(inFullscreen()){if(allowExit)try{const exit=document.exitFullscreen||document.webkitExitFullscreen;if(exit)await exit.call(document)}catch{}return}
 const el=document.documentElement,request=el.requestFullscreen||el.webkitRequestFullscreen;
 if(!request){if(!quiet)screenNote('Fullscreen is unavailable here. Open in Chrome outside this app for fullscreen.');return}
 try{await request.call(el,{navigationUI:'hide'});if(isTouch&&window.screen?.orientation?.lock){try{await window.screen.orientation.lock('landscape')}catch{}}}catch{if(!quiet)screenNote('This browser blocks fullscreen. Try opening the game in Chrome.')}
 syncViewport();updateFullButton()
}
addEventListener('resize',syncViewport);addEventListener('orientationchange',syncViewport);
window.visualViewport?.addEventListener('resize',syncViewport);document.addEventListener('fullscreenchange',()=>{syncViewport();updateFullButton()});document.addEventListener('webkitfullscreenchange',()=>{syncViewport();updateFullButton()});
requestAnimationFrame(syncViewport);
const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
const keyMap={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'jump',w:'jump',' ':'jump',j:'attack',z:'attack',k:'dash',x:'dash',Shift:'dash',q:'switch',c:'switch',Tab:'switch',l:'special',v:'special'};
// Illustrated, tap-through sequences share this player so future interludes
// can provide their own art, script and destination without modifying gameplay.
const INTRO_SCENE={
 art:'assets/intro.webp',
 alt:'Allie and Betany watching an enormous black corruption consume their glowing digital home',
 label:'Opening cinematic',skip:'SKIP INTRO',finish:'START MISSION',
 beats:[
  {text:'Inside the DEVICE, every signal has a purpose. Every file has a place. And every fragment of data has a home.'},
  {text:"Until something arrived that didn't belong."},
  {text:'Entire sectors began disappearing. Programs stopped responding. Familiar places became unrecognizable.'},
  {text:'If the infection reaches the SYSTEM CORE, nothing will remain.'},
  {who:'ALLIE GO!',text:"We need to find out what's causing this."},
  {who:'BETAny',text:'We?'},
  {who:'ALLIE GO!',text:"Unless you've suddenly developed an interest in being permanently deleted."},
  {who:'BETAny',text:"…Fine. But I'm not taking orders from you."},
  {who:'ALLIE GO!',text:"Wouldn't dream of it."}
 ]
};
const INTERLUDE_01={
 art:'assets/interlude-01.webp',
 alt:'Allie examining a glowing data fragment while Betany celebrates on the wreckage of the Gatekeeper',
 label:'Interlude 01 — An Unwanted Partnership',skip:'SKIP INTERLUDE',finish:'ENTER CACHE',
 beats:[
  {who:'BETAny',text:"You're welcome, by the way."},
  {who:'ALLIE GO!',text:'For what?'},
  {who:'BETAny',text:'Saving your ass.'},
  {who:'ALLIE GO!',text:'You punched a spider.'},
  {who:'BETAny',text:'A very large spider.'},
  {who:'ALLIE GO!',text:"There's something embedded in its code. It's transmitting from the Cache."},
  {who:'BETAny',text:'Sounds like another thing I can punch.'}
 ]
};
const INTERLUDE_02={
 art:'assets/interlude-02.webp',
 alt:'Allie inspecting corrupted data and Betany celebrating on an overlook above the Cache highways',
 label:'Interlude 02 — Nothing Stays Deleted',skip:'SKIP INTERLUDE',finish:'ENTER MEMORY BANKS',
 beats:[
  {who:'BETAny',text:'I won.'},
  {who:'ALLIE GO!',text:'We were running for our lives.'},
  {who:'BETAny',text:'And I did it faster.'},
  {who:'ALLIE GO!',text:'...Remind me to never encourage you.'},
  {who:'BETAny',text:'You had fun. Admit it.'},
  {who:'ALLIE GO!',text:'Maybe a little.'},
  {text:'Allie examines the recovered data.'},
  {who:'ALLIE GO!',text:"Wait. The Cache wasn't deleting those files. It was transferring them."},
  {who:'BETAny',text:'Transferring them where?'},
  {who:'ALLIE GO!',text:"The Memory Banks. Whatever this thing is, it's feeding on everything stored inside the DEVICE."},
  {who:'BETAny',text:'Our stuff?'},
  {who:'ALLIE GO!',text:'Everything.'},
  {who:'BETAny',text:'Well, it can give it the fuck back.'},
  {who:'ALLIE GO!',text:'For once, we agree.'}
 ]
};
const INTERLUDE_03={
 art:'assets/interlude-03.webp',
 alt:'Allie and Betany beside a shattered bridge and glowing hoverboards overlooking the Signal Stream',
 label:'Interlude 03 — Taking Flight',skip:'SKIP INTERLUDE',finish:'ENTER SIGNAL STREAM',
 beats:[
  {who:'ALLIE GO!',text:'All these signals are converging on the System Core.'},
  {who:'BETAny',text:'Cool. How do we get there?'},
  {who:'ALLIE GO!',text:"Normally, there's a bridge connecting the sectors."},
  {who:'BETAny',text:'You mean that bridge?'},
  {who:'ALLIE GO!',text:'...What remains of it.'},
  {text:'Betany jumps onto a floating data board.'},
  {who:'BETAny',text:'Check this shit out!'},
  {who:'ALLIE GO!',text:'Those are experimental data transfer platforms.'},
  {who:'BETAny',text:"They're hoverboards, Allie."},
  {who:'ALLIE GO!',text:'Do you have any idea how dangerous that is?'},
  {who:'BETAny',text:'You coming or not?'},
  {who:'ALLIE GO!',text:"I genuinely hate how much fun you're having."},
  {who:'BETAny',text:'Love you too!'}
 ]
};
const INTERLUDE_04={
 art:'assets/interlude-04.webp',
 alt:'Allie and Betany reunite beside their hoverboards before the immense amber System Core, entangled in black and crimson corruption',
 label:'Interlude 04 — No One Gets Deleted',skip:'SKIP INTERLUDE',finish:'ENTER SYSTEM CORE',
 beats:[
  {text:'Beyond the Signal Stream, the stolen fragments of the DEVICE converge in one final location. The malware has wrapped itself around the very heart of their world.'},
  {who:'BETAny',text:'Well… that looks fucking awful.'},
  {who:'ALLIE GO!',text:"The Core is still transmitting. It's not dead yet."},
  {who:'BETAny',text:"So there's still a chance?"},
  {who:'ALLIE GO!',text:'Everything it stole is inside there. If we destroy the infection without damaging the Core, we might be able to restore it all.'},
  {who:'BETAny',text:'And if we screw it up?'},
  {who:'ALLIE GO!',text:'We disappear with everything else.'},
  {text:'Betany goes unusually quiet.'},
  {who:'BETAny',text:"I don't wanna disappear, Allie."},
  {who:'ALLIE GO!',text:'Neither do I.'},
  {who:'BETAny',text:'Especially not with you being the last person I talked to.'},
  {who:'ALLIE GO!',text:'There she is.'},
  {who:'BETAny',text:'Seriously, though… you got my back?'},
  {who:'ALLIE GO!',text:'Always.'},
  {who:'BETAny',text:"God, we're getting sentimental. It's disgusting."},
  {who:'ALLIE GO!',text:"Come on. Let's take our home back."},
  {text:'STAGE 05 — SYSTEM CORE'}
 ]
};
let story=null;
function showStoryBeat(){
 if(!story)return;
 const {scene,index}=story,beat=scene.beats[index],char=beat.who==='ALLIE GO!'?0:beat.who==='BETAny'?1:-1;
 const panel=$('storyPanel');panel.className='storyPanel '+(char===0?'allie':char===1?'betany':'narration');
 const art=$('storyArt'),source=beat.art||scene.art;
 if(source&&art.getAttribute('src')!==source){art.src=source}
 art.alt=beat.alt||scene.alt||'';
 panel.hidden=!!scene.cards;
 $('storySpeaker').hidden=char<0;$('storySpeaker').textContent=beat.who||'';
 $('storyPortraitWrap').hidden=char<0;
 if(char>=0)$('storyPortrait').src=talkPortraits[char]||portraits[char]||'';
 else $('storyPortrait').removeAttribute('src');
 $('storyLine').textContent=beat.text;
 $('storyProgress').setAttribute('aria-label','Story page '+(index+1)+' of '+scene.beats.length);
 $('storyProgress').innerHTML=scene.beats.map((_,i)=>'<i class="'+(i<index?'read':i===index?'current':'')+'" aria-hidden="true"></i>').join('');
 $('storyNext').innerHTML=(index===scene.beats.length-1?scene.finish:'CONTINUE')+' <span aria-hidden="true">›</span>';
 // Restart the text entrance without restarting the slow background motion.
 panel.classList.remove('storyEntered');void panel.offsetWidth;panel.classList.add('storyEntered');
}
function beginStory(scene,onComplete){
 if(!scene?.beats?.length){onComplete();return}
 if(scene===INTRO_SCENE)campaignIntro();
 // Start the next stage's download/bake during its illustrated interlude,
 // never during the prior stage's combat.
 if(scene===INTERLUDE_02)releaseCacheAssets();else if(scene===INTERLUDE_03)releaseMemoryAssets();else if(scene===INTERLUDE_04)releaseSignalAssets();
 const prep=scene===INTERLUDE_01?loadCacheAssets:scene===INTERLUDE_02?loadMemoryAssets:scene===INTERLUDE_03?loadSignalAssets:scene===INTERLUDE_04?loadCoreAssets:null;
 if(prep)prep();
 state='story';exchangeGrace=0;$('resumeCue').hidden=true;story={scene,index:0,onComplete};clearCombatInput();$('storyScene').classList.toggle('finisherCards',!!scene.cards);
 $('title').hidden=true;$('hud').hidden=true;$('speech').hidden=true;$('dialog').hidden=true;$('touch').hidden=true;$('stageReveal').hidden=true;$('hint').hidden=true;$('bossHud').hidden=true;
 document.documentElement.classList.add('storymode');
 $('storyScene').setAttribute('aria-label',scene.label);
 $('storySkip').textContent=scene.skip;
 const art=$('storyArt');if(art.getAttribute('src')!==scene.art)art.src=scene.art;art.alt=scene.alt||'';
 if(!talkPortraits[0]&&portraitSheet.complete&&portraitSheet.naturalWidth)loadPortraits();
 $('storyScene').hidden=false;showStoryBeat();syncViewport();
 $('storyNext').focus?.({preventScroll:true});
}
function finishStory(){
 if(state!=='story'||!story)return;
 const done=story.onComplete;story=null;held={};edge={};
 $('storyScene').hidden=true;$('storyScene').classList.remove('finisherCards');document.documentElement.classList.remove('storymode');
 document.activeElement?.blur?.();syncViewport();done();
}
function advanceStory(){
 if(state!=='story'||!story)return;
 if(story.index===story.scene.beats.length-1){finishStory();return}
 story.index++;showStoryBeat();
}
$('storyNext').onclick=advanceStory;
$('storySkip').onclick=finishStory;
$('storyFullscreen').onclick=()=>fullScreen(false,true);
$('storyScene').addEventListener('click',e=>{if(!e.target.closest('button'))advanceStory()});
// Scripted Stage 1 exchanges are blocking, while incidental combat chatter
// uses a separate timed queue. No simulation clock advances during an exchange.
const A='ALLIE GO!',B='BETAny';
const STAGE_EXCHANGES={
 opening:[[A,"Six corrupted posts. We'll need to clear all of them."],[B,'So basically, a demolition job?'],[A,'A purification job.'],[B,"Same thing if you're doing it right."],[A,'Tap attack while falling to slam the ground. You can still attack normally on the way up.'],[B,'Gravity-assisted punching. Nice.']],
 spiders:[[B,'Aww! Look at the little malware punching bags!'],[A,'Those things probably want to eat you.'],[B,'Get in line.']],
 relay:[[A,'The mint relays respond to my projectiles.'],[B,'Of course you get the pretty ones.'],[A,"They're color-coded, Betany."]],
 gap:[[B,"Oh, that's a big fucking hole."],[A,"I can double jump. You'll need to use the platforms."],[B,'Show-off.']],
 barrier:[[A,"My attacks aren't doing anything to this barrier."],[B,'Finally. Something that requires talent.'],[A,'It requires punching.'],[B,'Exactly.']],
 checkpoint:[[B,"I'm having a surprisingly good time."],[A,'Our home is being destroyed.'],[B,'I said surprisingly.']],
 shield:[[A,'My shield can reflect projectiles. It just needs time to recharge.'],[B,'You have a personal bubble? That explains a lot.'],[A,'And yet you keep getting inside it.']],
 combo:[[B,'Watch this. One MASSIVE punch.'],[A,'Your Chaos Fist hits anything in front of you. Give it ten seconds to recharge.'],[B,'The biggest fist in the DEVICE. Obviously.']],
 late:[[A,'The corruption is getting worse.'],[B,"You think there's anything left out there?"],[A,"I don't know."],[B,"…Right. Let's keep going."]],
 boss:[[A,"That's the Gatekeeper. It's been infected too."],[B,'Holy shit. Look at the size of that thing!'],[A,"Please don't run straight at it."],[B,'AAAAALLIE, MAKE ME A SHIELD!']]
};
let exchange=null,exchangeQueue=[],exchangeSeen=new Set(),chatterSeen=new Set(),chatterQueue=[];
const exchangeQueuedAt=new Map();let exchangeGrace=0,exchangeNextAllowed=0;
function resetExchangeTiming(){exchangeGrace=0;exchangeNextAllowed=0;exchangeQueuedAt.clear();$('resumeCue').hidden=true}
function exchangeSafe(id){
 if(!p||stageRevealTime>0||p.special||p.dash>0||p.attack>0||p.hurtBlink>0||held.jump||edge.jump||held.dash||edge.dash||held.attack||edge.attack||held.special||edge.special)return false;
 if(activeStage===5)return !!core?.safeTalk&&core.fade<=.06&&foes.every(f=>f.dead)&&!enemyShots.length&&!core.beams.length;
 if(activeStage===4)return !!signal?.safeTalk&&!boss?.active&&foes.every(f=>f.dead)&&enemyShots.every(s=>s.life<=0)&&signal.hazards.length===0;
 if(!p.ground||Math.abs(p.vy)>35)return false;
 if(['opening','cacheOpen','cacheRoutes','memoryOpen'].includes(id)&&p.x<210&&Math.abs(p.vx)<40)return true;
 if(boss?.active||activeStage===2&&cache?.purgeX!==null)return false;
 const px=p.x+p.w*.5,py=p.y+p.h*.5,dir=Math.sign(p.vx)||p.facing||1,stop=90+Math.abs(p.vx)*.28;
 if(activeStage===2){
  if(Math.abs(p.vx)>180||cache.terrain.gapList.some(([a,b])=>px> a-stop-100&&px<b+85))return false;
  const surface=cacheMainSurface(px),ahead=cacheMainSurface(px+dir*stop);
  if(!surface||!ahead||Math.abs(cacheMainY(px+dir*stop)-cacheMainY(px))>60)return false;
 }else{
  const ledge=platforms.find(b=>px>b.x+22&&px<b.x+b.w-22&&Math.abs(p.y+p.h-b.y)<5);
  if(!ledge||px+dir*stop<ledge.x+35||px+dir*stop>ledge.x+ledge.w-35)return false;
  if((activeStage===1?gaps:(memory.gaps||[]).map(q=>[q.from,q.to])).some(([a,b])=>px>a-stop-75&&px<b+75))return false;
 }
 if(foes.some(f=>!f.dead&&Math.abs(f.x+f.w/2-px)<220+Math.abs(p.vx)*.25&&Math.abs(f.y+f.h/2-py)<155))return false;
 if(enemyShots.some(q=>q.life>0&&Math.min(Math.hypot(q.x-px,q.y-py),Math.hypot(q.x+q.vx*.35-px,q.y+q.vy*.35-py))<235))return false;
 return true;
}
function deferExchangeToChatter(id){for(const [who,line] of STAGE_EXCHANGES[id])speak(who,line,2.3)}

function queueExchange(id){
 if(!STAGE_EXCHANGES[id]||exchangeSeen.has(id))return;
 exchangeSeen.add(id);exchangeQueue.push(id);exchangeQueuedAt.set(id,t);
}
function updateExchangeTriggers(){
 if(stageRevealTime>0)return;
 const x=Math.max(p.x,best);
 for(const [at,id] of [[150,'spiders'],[350,'relay'],[575,'gap'],[1700,'barrier'],[2950,'checkpoint'],[3500,'shield'],[4750,'combo'],[7800,'late']])if(x>=at)queueExchange(id);
 if(x>=ARENA_START-350&&gates.every(q=>q.open)&&!boss.dead)queueExchange('boss');
}
function showExchangeLine(){
 const lines=STAGE_EXCHANGES[exchange.id],[who,line]=lines[exchange.index],i=who===B?1:0;
 $('exchangePanel').className='storyPanel exchangePanel '+(i?'betany':'allie');
 $('exchangeSpeaker').textContent=who;$('exchangeLine').textContent=line;
 $('exchangePortrait').src=talkPortraits[i]||portraits[i]||'';
 $('exchangePage').textContent=(exchange.index+1)+' / '+lines.length;
 $('exchangeNext').textContent=exchange.index===lines.length-1?'RESUME':'CONTINUE';
}
function clearCombatInput(){
 held={};edge={};for(const reset of combatPointerResets)reset();if(typeof signalResetStick==='function')signalResetStick();
 document.querySelectorAll('[data-key].active').forEach(b=>b.classList.remove('active'));
}
function startQueuedExchange(){
 if(state!=='play'||!exchangeQueue.length||exchangeGrace>0||t<exchangeNextAllowed)return false;
 const order=Object.keys(STAGE_EXCHANGES);exchangeQueue.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
 const id=exchangeQueue[0],age=t-(exchangeQueuedAt.get(id)??t);
 if(!exchangeSafe(id)){
  // No forced stop during an unsafe stretch. An overdue conversation plays
  // as nonblocking comms instead of stranding the player near a hazard.
  if(age>=7||['cachePurge','cacheBoss','boss','memoryFinal'].includes(id)&&boss?.active){exchangeQueue.shift();exchangeQueuedAt.delete(id);deferExchangeToChatter(id)}
  return false;
 }
 exchangeQueue.shift();exchangeQueuedAt.delete(id);return openPausedExchange(id)
}
function openPausedExchange(id){
 exchange={id,index:0};state='talk';clearCombatInput();
 shake=0;flash=0;$('speech').hidden=true;$('hint').hidden=true;$('touch').hidden=true;
 $('hud').inert=true;$('exchangeOverlay').hidden=false;showExchangeLine();
 $('exchangeNext').focus?.({preventScroll:true});
 return true;
}
function finishExchange(){
 if(state!=='talk'||!exchange)return;
 exchange=null;state='play';$('exchangeOverlay').hidden=true;$('hud').inert=false;clearCombatInput();
 document.activeElement?.blur?.();last=performance.now();
 exchangeGrace=1.05;exchangeNextAllowed=t+2.5;$('resumeCue').hidden=false;$('resumeCue').textContent='READY';
 $('touch').hidden=!isTouch;
 if(dialogue)$('speech').hidden=false;
}
function advanceExchange(){
 if(state!=='talk'||!exchange)return;
 if(exchange.index+1===STAGE_EXCHANGES[exchange.id].length){finishExchange();return}
 exchange.index++;showExchangeLine();
}
$('exchangeNext').onclick=advanceExchange;
$('exchangeSkip').onclick=finishExchange;
$('exchangePanel').addEventListener('click',advanceExchange);
function chatterOnce(id,lines){
 if(chatterSeen.has(id))return;chatterSeen.add(id);
 for(const [who,line] of lines)speak(who,line,2.1);
}
function inputKey(key){
 if(activeStage===5&&['ArrowUp','w','W'].includes(key))return 'up';
 if(activeStage===5&&['ArrowDown','s','S'].includes(key))return 'down';
 if(activeStage===4&&['ArrowUp','w','W',' '].includes(key))return 'up';
 if(activeStage===4&&['ArrowDown','s','S'].includes(key))return 'down';
 return keyMap[key]||keyMap[key.toLowerCase()];
}
function keyOn(k){if(state!=='play'||flags?.winTimer!==undefined)return;if(!held[k])edge[k]=true;held[k]=true}
function keyOff(k){held[k]=false}
addEventListener('keydown',e=>{
 if(state==='story'||state==='talk'){
  const advance=e.key==='ArrowRight'||e.key==='Enter'||e.key===' ';
  const nativeButton=e.target?.closest?.('button');
  if(advance&&e.repeat){e.preventDefault();return}
  if(advance&&!(nativeButton&&(e.key==='Enter'||e.key===' '))){e.preventDefault();if(!e.repeat)(state==='story'?advanceStory():advanceExchange())}
  return;
 }
 if(e.key==='Escape'||e.key.toLowerCase()==='p'){if(state==='play')pause();else if(state==='paused')resume();return}if(state!=='play')return;const k=inputKey(e.key);if(k){e.preventDefault();if(!e.repeat||held[k])keyOn(k)}});
addEventListener('keyup',e=>{if(state==='story'||state==='talk')return;const k=inputKey(e.key);if(k){e.preventDefault();keyOff(k)}});
document.querySelectorAll('[data-key]').forEach(b=>{let k=b.dataset.key;let ids=new Set();combatPointerResets.push(()=>{const captured=[...ids];ids.clear();for(const id of captured)if(b.hasPointerCapture?.(id))try{b.releasePointerCapture(id)}catch{};b.classList.remove('active')});b.addEventListener('pointerdown',e=>{e.preventDefault();ids.add(e.pointerId);try{b.setPointerCapture(e.pointerId)}catch{};keyOn(k);if(state==='play')b.classList.add('active')});const release=e=>{ids.delete(e.pointerId);if(!ids.size){keyOff(k);b.classList.remove('active')}};b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('lostpointercapture',release)});
addEventListener('blur',()=>{held={};edge={};if(state==='play')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='play')pause()});
function beep(freq=330,dur=.09,type='square',vol=.035,end=freq){if(!sound)return;vol*=typeof gameSettings==='undefined'?1:gameSettings.sfx;if(vol<=0)return;try{audio??=new(window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();let o=audio.createOscillator(),a=audio.createGain(),n=audio.currentTime;o.type=type;o.frequency.setValueAtTime(freq,n);o.frequency.exponentialRampToValueAtTime(Math.max(30,end),n+dur);a.gain.setValueAtTime(vol,n);a.gain.exponentialRampToValueAtTime(Math.min(.001,vol*.1),n+dur);o.connect(a);a.connect(audio.destination);o.onended=()=>{o.disconnect();a.disconnect()};o.start(n);o.stop(n+dur+.02)}catch{}}
function speak(who,txt,seconds=4){
 const line={who,txt,time:Math.max(seconds,txt.length/17+1)};
 if(dialogue){if(chatterQueue.length<10)chatterQueue.push(line);return}
 displayChatter(line);
}
function displayChatter(line){dialogue=line;const {who,txt}=line;const char=who==='BETAny'?1:who==='ALLIE GO!'?0:-1;const el=$('speech');el.className='speech '+(char===1?'betany':char===0?'allie':'system');el.style.setProperty('--talk-accent',char===1?colors[1]:char===0?colors[0]:'#a8c4e8');$('speaker').textContent=who;$('speaker').style.color=char===1?colors[1]:char===0?colors[0]:'#a8c4e8';if(char>=0){$('talkPortrait').src=talkPortraits[char]||portraits[char]||'';}else $('talkPortrait').removeAttribute('src');$('line').textContent=txt;el.hidden=false}
function modal(tag,title,info,btn,kind){$('resumeCue').hidden=true;mode=kind;if(kind==='death')campaignDeath();$('pauseVolumes').hidden=kind!=='pause';$('restart').textContent='RESTART MISSION';$('returnTitle').hidden=false;$('restart').hidden=kind==='win';$('cameraMode').hidden=kind!=='pause';updateCameraMode();$('modalTag').textContent=tag;$('modalTitle').textContent=title;$('modalInfo').textContent=info;$('resume').textContent=btn;$('dialog').hidden=false;$('touch').hidden=true;clearCombatInput()}
function updateCameraMode(){$('cameraMode').textContent='CAMERA: '+(dynamicCamera?'DYNAMIC':'WIDE');$('cameraMode').setAttribute('aria-pressed',String(dynamicCamera))}
function pause(){if(state!=='play'||flags?.winTimer!==undefined)return;state='paused';modal('SIGNAL SUSPENDED','PAUSED','Take a breath. The system can wait.','RESUME','pause')}
function resume(){state='play';$('dialog').hidden=true;$('touch').hidden=!isTouch;$('resumeCue').hidden=exchangeGrace<=0;clearCombatInput();last=performance.now()}
$('pause').onclick=pause;$('mute').onclick=()=>{sound=!sound;$('mute').textContent=sound?'♫':'×';gameSfxMute();if(typeof gameMusicSync==='function')gameMusicSync();if(sound)beep(520,.12,'sine')};
$('resume').onclick=()=>{if(mode==='pause')resume();else if(activeStage===5){if(mode==='death')coreRespawn();else if(mode==='win')cacheTitle();else startCore()}else if(activeStage===4){if(mode==='death')signalRespawn();else if(mode==='win')beginStory(INTERLUDE_04,()=>typeof startCore==='function'?startCore():cacheTitle());else startSignal()}else if(activeStage===3){if(mode==='death')memoryRespawn();else if(mode==='win')beginStory(INTERLUDE_03,()=>typeof startSignal==='function'?startSignal():cacheTitle());else startMemory()}else if(activeStage===2){if(mode==='death')cacheRespawn();else if(mode==='win'&&typeof startMemory==='function')beginStory(INTERLUDE_02,startMemory);else startCache()}else if(mode==='death')respawn();else start()};$('restart').onclick=()=>activeStage===5?startCore():activeStage===4?startSignal():activeStage===3?startMemory():activeStage===2?startCache():start();$('cameraMode').onclick=()=>{dynamicCamera=!dynamicCamera;updateCameraMode()};$('start').onclick=()=>{if(isTouch)fullScreen(true,false);beginStory(INTRO_SCENE,start);syncViewport()};$('fullscreen').onclick=()=>fullScreen(false,true);
function particle(x,y,color,count=10,speed=180){for(let i=0;i<count;i++){let a=rnd(0,Math.PI*2),v=rnd(20,speed);bits.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:rnd(.18,.55),max:.55,col:color,s:rnd(2,7)})}}
function foe(x,y,kind='ground'){return{x,y,w:kind==='fly'?44:46,h:kind==='fly'?34:44,hp:kind==='fly'?3:3,max:3,kind,home:x,base:y,dir:1,hit:0,phase:rnd(0,6),stride:rnd(0,4),fire:rnd(1,2.8),dead:false}}
// Five long data breaks. The direct route is designed for Allie's double jump;
 // the three raised footholds in each gap are a deliberate alternate route.
const gaps=[[900,1320],[2450,2880],[4000,4425],[5700,6130],[7350,7770]];
const floorSpans=[[-200,900],[1320,2450],[2880,4000],[4425,5700],[6130,7350],[7770,10150]];
function makeStage(){
 const floors=floorSpans.map(([a,b])=>({x:a,y:438,w:b-a,h:145,floor:true}));
 const bridges=gaps.flatMap(([a,b])=>[
  {x:a+28,y:350,w:102,h:20,bridge:true},
  {x:a+158,y:310,w:103,h:20,bridge:true},
  {x:b-110,y:350,w:94,h:20,bridge:true}
 ]);
 const ledges=[
  {x:270,y:326,w:205,h:20},{x:1430,y:320,w:195,h:20},
  {x:1860,y:268,w:170,h:20},{x:2100,y:318,w:140,h:20},
  {x:2990,y:325,w:190,h:20},{x:3320,y:270,w:190,h:20},
  {x:4510,y:324,w:205,h:20},{x:4850,y:273,w:178,h:20},{x:5200,y:320,w:175,h:20},
  {x:6240,y:320,w:190,h:20},{x:6595,y:270,w:200,h:20},
  {x:7860,y:320,w:210,h:20},{x:8210,y:267,w:185,h:20},{x:8620,y:322,w:186,h:20},
  {x:9160,y:342,w:155,h:20},{x:9630,y:342,w:155,h:20}
 ];
 return [...floors,...bridges,...ledges];
}
function makeGates(){return [[760,'signal'],[2040,'break'],[3690,'signal'],[5400,'break'],[6910,'signal'],[8530,'break']].map(([x,kind])=>kind==='signal'?{x,y:295,w:35,h:143,kind,hp:1,open:false,target:{x:x-102,y:386,w:27,h:26}}:{x,y:302,w:42,h:136,kind,hp:3,open:false})}
function makeFoes(){
 const list=[[260,394],[440,394],[620,245,'fly'],
 [1460,394],[1580,218,'fly'],[1710,394],[1950,215,'fly'],[2210,394],[2340,394],
 [3070,394],[3260,394],[3400,220,'fly'],[3560,394],[3870,394],
 [4510,394],[4730,394],[4830,220,'fly'],[5130,394],[5495,394],[5610,235,'fly'],
 [6280,394],[6500,225,'fly'],[6510,394],[6740,394],[7160,394],[7260,225,'fly'],
 [7920,394],[8140,394],[8260,216,'fly'],[8720,394]];
 return list.map(([x,y,k])=>{const f=foe(x,y,k);const ground=floorSpans.find(([a,b])=>x>=a&&x<b);f.minX=ground?ground[0]+6:x-75;f.maxX=ground?ground[1]-f.w-6:x+75;for(let gate of gates){if(x<gate.x)f.maxX=Math.min(f.maxX,gate.x-f.w-4);else f.minX=Math.max(f.minX,gate.x+gate.w+4)}f.knock=0;return f})
}
function showStageReveal(){stageRevealTime=2.7;const el=$('stageReveal');el.hidden=false;el.style.opacity='0';el.style.transform='translate(-50%,-50%) scale(.96)'}
function updateStageReveal(dt){if(stageRevealTime<=0)return;stageRevealTime=Math.max(0,stageRevealTime-dt);const n=stageRevealTime,visible=Math.min(1,(2.7-n)/.20,n/.62);const el=$('stageReveal');el.style.opacity=String(clamp(visible,0,1));el.style.transform='translate(-50%,-50%) scale('+(0.97+.03*clamp(visible,0,1))+')';if(n<=0){el.hidden=true;if(!exchangeSeen.has('opening')){exchangeSeen.add('opening');exchangeQueue.unshift('opening');exchangeQueuedAt.set('opening',t)}}}
function start(){campaignBeginStage(1);resetExchangeTiming();activeStage=1;document.documentElement.classList.remove('cachemode','memorymode','signalmode','coremode','storymode');$('storyScene').hidden=true;$('cacheStats').hidden=true;$('postCounts').hidden=false;$('stageNumber').textContent='STAGE 01';$('stageTitle').textContent='HOME SCREEN';$('bossName').textContent='NULL / GATEKEEPER';$('returnTitle').hidden=true;exchange=null;exchangeQueue=[];exchangeSeen=new Set();chatterSeen=new Set();chatterQueue=[];$('exchangeOverlay').hidden=true;$('hud').inert=false;state='play';camera=0;zoom=1;cameraY=0;idleTime=0;zoomPulse=0;impactCam=null;shake=0;flash=0;held={};edge={};best=0;p={x:100,y:360,w:32,h:78,vx:0,vy:0,facing:1,char:0,hp:6,energy:100,dry:0,ground:true,air:0,airdash:false,dash:0,dashCd:0,attack:0,inv:0,hurtBlink:0,swap:0,combo:0,comboT:0,run:0,checkpoint:100,coyote:0,buffer:0,specialCd:[0,0],special:null};resetCamera();platforms=makeStage();gates=makeGates();foes=makeFoes();
 shots=[];enemyShots=[];bits=[];pickups=[{x:2410,y:404,type:'heart'},{x:5020,y:242,type:'heart'},{x:8040,y:286,type:'heart'}];checkpoints=[{x:2950,active:false},{x:6210,active:false},{x:8930,active:false}];boss={x:BOSS_HOME,y:330,w:140,h:108,hp:48,max:48,active:false,dead:false,fire:1.2,hit:0,dir:-1,vx:0,phase:0,tele:0,attack:0,action:'idle',actionTime:0,chargeDir:-1,nextAttack:'charge',stride:0,moving:false,castFlash:0};flags={};$('title').hidden=true;$('dialog').hidden=true;$('hud').hidden=false;$('bossHud').hidden=true;$('touch').hidden=!isTouch;$('hint').hidden=true;hud();dialogue=null;$('speech').hidden=true;showStageReveal();beep(330,.25,'triangle',.05,660);last=performance.now()}
function respawn(){p.x=p.checkpoint;p.y=340;p.vx=0;p.vy=0;p.hp=6;p.energy=100;p.dry=0;p.inv=1.6;p.hurtBlink=.7;p.dash=0;p.attack=0;p.special=null;p.specialCd=[0,0];p.air=0;p.airdash=false;p.ground=false;p.buffer=0;p.coyote=0;p.homeSwing=null;p.drop=p.dropFX=null;p.impactFX=[];resetCamera();for(const f of foes){if(!f.dead){f.x=f.home;f.y=f.base;f.hit=0;f.knock=0}}enemyShots=[];shots=[];if(boss.active&&!boss.dead){boss.hp=boss.max;boss.x=BOSS_HOME;boss.y=330;boss.hit=0;boss.stride=0;boss.moving=false;boss.castFlash=0;boss.fire=1.5;boss.tele=0;boss.attack=0;boss.action='idle';boss.actionTime=0;boss.nextAttack='charge';boss.vx=0;$('bossBar').style.width='100%';$('bossHP').textContent=boss.max+' / '+boss.max}hud();dialogue=null;chatterQueue=[];$('speech').hidden=true;resume();chatterOnce('respawn',[[A,"Let's try a different approach."],[B,'Or the same approach, but harder.']])}
function hurt(amount=1,dir=0,force=false){if(activeStage===2)return cacheHurt(amount,dir,force);if(boss?.dead)return;if(!force&&(p.inv>0||p.special?.kind==='shield'))return;campaignDamage(amount);p.hp=Math.max(0,p.hp-amount);p.inv=1.2;p.hurtBlink=1.2;shake=9;flash=.16;p.vx=dir*165;p.vy=-230;p.drop=null;particle(p.x+p.w/2,p.y+38,'#ff477e',15,210);damageSound();hud();if(p.char===1&&p.hp>0&&p.hp<=2)chatterOnce('lowHP',[[A,"You're not invincible."],[B,'Working on it.']]);if(p.hp<=0){state='dead';modal('SIGNAL LOST','CONNECTION LOST','Return to your last activated checkpoint.','RECONNECT','death')}}
function hud(){document.documentElement.style.setProperty('--accent',colors[p.char]);$('name').textContent=names[p.char];$('life').innerHTML=Array.from({length:6},(_,i)=>'<i class="'+(i>=p.hp?'dead':'')+'"></i>').join('');if(portraits[p.char])$('hudPortrait').src=portraits[p.char];$('charge').classList.toggle('inactive',p.char===1);energyHud();specialHud();gateHud();$('progress').style.width=Math.min(100,(best/(activeStage===4?SIGNAL_DURATION:activeStage===2?cache.end:activeStage===3?memory.end:END))*100)+'%'}
let lastEnergyHud='',lastSpecialHud='';
function showHint(hint){const el=$('hint');if(el.hidden!==!hint)el.hidden=!hint;if(el.textContent!==hint)el.textContent=hint}
function progressHud(value){const el=$('progress'),width=clamp(value,0,100).toFixed(1)+'%';if(el.style.width!==width)el.style.width=width}
function energyHud(){if(!p)return;const n=Math.round(p.energy),key=n+':'+(p.energy<ENERGY_COST);if(key===lastEnergyHud)return;lastEnergyHud=key;$('chargeFill').style.width=n+'%';$('chargeNumber').textContent=n+'%';$('charge').classList.toggle('low',p.energy<ENERGY_COST);$('chargeFill').parentElement?.setAttribute('aria-valuenow',String(n));}
function gateHud(){if(activeStage!==1)return;const a=gates.filter(q=>q.kind==='signal'&&q.open).length,b=gates.filter(q=>q.kind==='break'&&q.open).length;$('relayCount').textContent=a+'/3';$('breakCount').textContent=b+'/3';}
function specialCooldown(char){return char===1?FIST_COOLDOWN:activeStage===5?CORE_CD[0]:SPECIAL_CD}
function specialHud(){
 if(!p)return;const cd=p.specialCd[p.char],ready=cd<=0,ability=p.char?'CHAOS FIST':(activeStage===5?'REPULSION SHIELD':'GLITCH SHIELD'),duration=specialCooldown(p.char),fill=Math.round(clamp(1-cd/duration,0,1)*100),key=ability+':'+Math.ceil(cd)+':'+ready+':'+fill;if(key===lastSpecialHud)return;lastSpecialHud=key;
 $('specialName').textContent=ability;$('specialNumber').textContent=ready?'READY':Math.ceil(cd)+'s';$('specialFill').style.width=fill+'%';$('specialMeter').classList.toggle('ready',ready);$('specialBtn').classList.toggle('charging',!ready);$('specialBtn').style.setProperty('--special-progress',fill+'%');$('specialBtn').setAttribute('aria-label',ability+(ready?' ready':' recharging '+Math.ceil(cd)+' seconds'));$('specialBtnLabel').textContent=ready?'SPECIAL':Math.ceil(cd)+'s';
}
function resetCamera(){
 clearSwapSignal();zoom=dynamicCamera?BASE_CAMERA_ZOOM:1;idleTime=0;zoomPulse=0;impactCam=null;
 camera=clamp(p.x+p.w/2-W*.36/zoom,0,Math.max(0,END-W/zoom));
 cameraY=-(zoom-1)*clamp(p.y+p.h*.5,150,415);
}
// One shared switch feedback path keeps all platforming and speed stages
// consistent without changing when the switch takes effect or the physics.
function clearSwapSignal(){if(p)p.swap=0;$('face').classList.remove('swapSignal');$('name').classList.remove('swapSignal')}
function switchHero(){
 if(p.special||p.drop)return false;
 p.char=1-p.char;p.swap=SWAP_TIME;p.attack=0;p.comboT=0;
 p.homeSwing=null;p.cacheCut=null;if(activeStage===3&&memory)memory.swing=null;
 particle(p.x+p.w/2,p.y+p.h*.5,colors[p.char],32,240);
 particle(p.x+p.w/2,p.y+p.h*.5,p.char?'#ffd9f3':'#d5fff6',12,280);
 if(!reducedBoltMotion)shake=Math.max(shake,activeStage===2?1.8:3);
 swapSound(p.char);
 hud();
 for(const id of ['face','name']){const el=$(id);el.classList.remove('swapSignal');void el.offsetWidth;el.classList.add('swapSignal')}
 return true;
}
function switchZoom(){
 if(!dynamicCamera||reducedBoltMotion||!p||p.swap<=0)return 0;
 const u=clamp(p.swap/SWAP_TIME,0,1);
 return (activeStage===2?.052:activeStage===3?.088:.105)*Math.pow(u,.85);
}
// World-space redirection: a single colored lightning strike and release ring,
// followed by a short readable identity tag. No full-screen strobe.
function switchArt(){
 if(!p||p.swap<=0)return;
 const u=clamp(p.swap/SWAP_TIME,0,1),age=1-u,x=p.x+p.w*.5,y=p.y+p.h*.53;
 const col=colors[p.char],core=p.char?'#ffe1f5':'#e3fff9';
 const reduced=reducedBoltMotion,boltAlpha=reduced?.62:clamp((u-.46)/.54,0,1),ringAlpha=clamp(u*1.35,0,1);
 g.save();
 if(boltAlpha>0){
  const high=Math.min(y-110,(-cameraY)/zoom-18),span=y-high;
  const seed=13+p.char*7+Math.floor(age*8)*2;
  const points=[];
  for(let i=0;i<=12;i++){
   const f=i/12,offset=(i===12?0:Math.sin(i*5.41+seed)*26+Math.cos(i*2.93+seed)*12)*(1-f*.72);
   points.push([x+offset,high+span*f])
  }
  const trace=(pts)=>{g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)g.lineTo(pts[i][0],pts[i][1])};
  g.lineCap='round';g.lineJoin='round';g.globalAlpha=boltAlpha*.28;g.strokeStyle=col;g.lineWidth=18;trace(points);g.stroke();
  g.globalAlpha=boltAlpha;g.shadowColor=col;g.shadowBlur=12;g.strokeStyle=col;g.lineWidth=6.2;trace(points);g.stroke();
  g.shadowBlur=0;g.strokeStyle=core;g.lineWidth=2.2;trace(points);g.stroke();
  for(const i of [3,6,9]){
   const [bx,by]=points[i],dir=(i%2===0?-1:1);
   g.globalAlpha=boltAlpha*.8;g.strokeStyle=col;g.lineWidth=2.5;
   trace([[bx,by],[bx+dir*25,by+18],[bx+dir*15,by+36],[bx+dir*43,by+55]]);g.stroke()
  }
 }
 const r=reduced?60:34+age*76;g.globalAlpha=ringAlpha*.8;glow(x,y,82,col+'66');
 g.strokeStyle=col;g.lineWidth=2.5;g.beginPath();g.ellipse(x,y,r,r*.58,0,0,Math.PI*2);g.stroke();
 g.globalAlpha=ringAlpha*.55;g.strokeStyle=core;g.lineWidth=1.5;g.beginPath();g.ellipse(x,y,r*.82,r*.48,0,0,Math.PI*2);g.stroke();
 g.restore()
}
function switchIdentity(){
 if(!p||p.swap<=0||state!=='play')return;
 // Keep the confirmation readable on short screens and high ledges.
 const x=clamp(p.x+p.w*.5,camera+70/zoom,camera+(W-70)/zoom);
 const y=Math.max(p.y-32,(-cameraY+58)/zoom);
 const u=clamp(p.swap/SWAP_TIME,0,1),col=colors[p.char];
 g.save();g.globalAlpha=Math.min(1,u*4);
 const width=p.char?91:112;rect(x-width/2,y-19,width,24,'#090d1de8');rect(x-width/2,y+3,width,2,col);
 g.shadowColor=col;g.shadowBlur=7;label(p.char?'BETAny':'ALLIE GO!',x,y-2,14,col,'center');g.restore()
}
function cameraKick(amount=.075){if(dynamicCamera)zoomPulse=Math.max(zoomPulse,amount*.48)}
// Keep the hero as the anchor. Nearby contact adds a gentle pulse; distant
// projectiles never pull the view off the player or restart a melee pulse.
function impactKick(x,y,strength=.10,ranged=false){
 if(!dynamicCamera)return;
 const dx=x-(p.x+p.w/2),dy=y-(p.y+p.h*.5),distance=Math.hypot(dx,dy);
 if(ranged){
  const proximity=1-clamp((distance-100)/180,0,1);
  if(proximity>0)cameraKick(.055*proximity);
  return;
 }
 const focus=clamp(dx*.15,-20,20);
 if(impactCam&&impactCam.time>.26){
  impactCam.focus=impactCam.focus*.65+focus*.35;
  impactCam.strength=Math.max(impactCam.strength,strength);impactCam.time=.34;
 }else impactCam={focus,strength,time:.34};
}
function hitEnemy(f,dmg,dir,contact=null){if(activeStage===2)return cacheHitEnemy(f,dmg,dir,contact);if(activeStage===3)return memoryHit(f,dmg,dir,contact);if(f.dead||f.hit>0)return false;f.hp-=dmg;const cx=contact?.x??clamp(p.x+p.w/2,f.x+f.w*.18,f.x+f.w*.82),cy=contact?.y??clamp(p.y+p.h/2,f.y+f.h*.15,f.y+f.h*.85);platformImpact(cx,cy,contact?0:p.char,f===boss||dmg>=3);impactKick(cx,cy,p.special?.kind ? .13 : f===boss ? .115 : .10,!!contact);f.hit=.11;particle(f.x+f.w/2,f.y+f.h/2,p.char?'#ff65c2':'#52baff',14,210);particle(f.x+f.w/2,f.y+f.h/2,p.char?'#ffd3f1':'#a4eaff',6,260);shake=Math.max(shake,contact&&Math.abs(cx-(p.x+p.w/2))>180?1.5:4);impactSound(f===boss||dmg>=3);if(f!==boss){f.x=clamp(f.x+dir*12,f.minX,f.maxX);if(f.hp<=0){f.dead=true;particle(f.x+f.w/2,f.y+f.h/2,'#39dfff',24,280);particle(f.x+f.w/2,f.y+f.h/2,'#8ef5ff',9,220);}}else{if(f.hp<=0){f.dead=true;f.active=false;enemyShots=[];particle(f.x+f.w/2,f.y+f.h/2,'#23d8ff',80,430);particle(f.x+f.w/2,f.y+f.h/2,'#a2f7ff',50,360);shake=22;state='play';$('dialog').hidden=true;flags.winTimer=1.4;clearCombatInput();dialogue=null;chatterQueue=[];exchangeQueue=[];$('speech').hidden=true;$('hint').hidden=true;$('touch').hidden=true;$('progress').style.width='100%'} $('bossBar').style.width=(Math.max(0,f.hp)/f.max*100)+'%';$('bossHP').textContent=Math.max(f.hp,0)+' / '+f.max}return true}
function unlockGate(q){if(q.open)return;if(q.kind==='signal'&&q===gates[0]){queueExchange('spiders');queueExchange('relay')}if(q.kind==='break'&&q===gates[1])queueExchange('barrier');impactKick(q.kind==='signal'?q.target.x+q.target.w/2:q.x+q.w/2,q.kind==='signal'?q.target.y+q.target.h/2:p.y+p.h/2,.095,q.kind==='signal');q.open=true;q.hp=0;gateHud();particle(q.x+q.w/2,q.y+q.h/2,q.kind==='signal'?colors[0]:colors[1],34,265);const n=gates.filter(x=>x.kind===q.kind&&x.open).length;speak(q.kind==='signal'?'ALLIE GO!':'BETAny',q.kind==='signal'?'Relay purified. '+n+' of 3.':n===3?'All three barriers smashed. That felt good.':'Barrier smashed. '+n+' of 3.',2.5);beep(420,.19,'triangle',.045,850)}
function strikeRect(face,reach=MELEE_REACH){return{x:face>0?p.x+6:p.x-reach-4,y:p.y-8,w:p.w+reach,h:p.h+18}}
function shove(f,dir,power){if(activeStage===2)return;if(activeStage===3){if(f!==boss&&!f.dead){f.knock=dir*power*3.7;f.x=clamp(f.x+dir*power*.25,f.minX,f.maxX)}return;}if(f.dead)return;if(f===boss){f.x=clamp(f.x+dir*power*.38,ARENA_START+60,ARENA_END-120)}else{f.knock=dir*power*3.7;f.x=clamp(f.x+dir*power*.25,f.minX,f.maxX)}}
function strike(r,damage,face,knock=0){for(let f of [...foes,boss])if(!f.dead&&(f!==boss||boss.active)&&overlap(r,activeStage===2?cacheDamageBox(f):platformDamageBox(f))){let d=face||Math.sign(f.x+f.w/2-p.x-p.w/2)||p.facing;if(hitEnemy(f,damage,d)&&knock)shove(f,d,knock)}
 for(let q of gates)if(!q.open&&q.kind==='break'&&overlap(r,q)){q.hp--;impactKick(q.x+q.w/2,p.y+p.h/2,.095);shake=8;particle(q.x+q.w/2,q.y+q.h/2,colors[1],16,220);if(q.hp<=0)unlockGate(q)}
 for(let s of enemyShots)if(overlap(r,{x:s.x-8,y:s.y-8,w:16,h:16})){s.life=0;impactKick(s.x,s.y,.08);particle(s.x,s.y,colors[1],9,160)}
}
// Common damage-only padding for both platforming missions. Body-contact
// collision remains unchanged, including the Gatekeeper and Warden.
function platformDamageBox(f){return f===boss?f:{x:f.x-7,y:f.y-5,w:f.w+14,h:f.h+10}}
function homeBetanyAttack(){
 if(p.attack>0||p.special)return;
 p.attack=.29;p.combo=p.comboT>0?(p.combo+1)%3:0;p.comboT=.65;
 p.homeSwing={face:p.facing,damage:p.combo===2?4:2,hits:new Set()};
 particle(p.x+p.w/2+p.facing*75,p.y+35,'#ff319d',14,210);particle(p.x+p.w/2+p.facing*85,p.y+35,'#ffd0eb',7,240);
 heroSound(1,p.combo===2?1.16:1);cameraKick(.04);homeMeleeSweep();
}
function homeMeleeSweep(oldX=p.x,oldY=p.y,targets=[...foes,boss],clear=true){
 const s=p.homeSwing;if(!s||p.attack<=.04||p.char!==1||p.special){p.homeSwing=null;return}
 const r=strikeRect(s.face,MELEE_REACH);
 r.x=Math.min(r.x,r.x+oldX-p.x);r.w+=Math.abs(p.x-oldX);
 r.y=Math.min(r.y,oldY-8);r.h+=Math.abs(p.y-oldY);
 for(const f of targets)if(!f.dead&&(f!==boss||boss.active)&&!s.hits.has(f)&&overlap(r,platformDamageBox(f))){
  if(hitEnemy(f,s.damage,s.face)){s.hits.add(f);if(f!==boss)shove(f,s.face,18)}
 }
 if(!clear)return;
 // Once per swing, not once per frame. Only Betany can break the pink posts.
 for(const q of gates)if(!q.open&&q.kind==='break'&&!s.hits.has(q)&&overlap(r,q)){
  s.hits.add(q);q.hp--;impactSound(true);impactKick(q.x+q.w/2,p.y+p.h/2,.095);shake=8;particle(q.x+q.w/2,q.y+q.h/2,colors[1],16,220);if(q.hp<=0)unlockGate(q)
 }
 for(const q of enemyShots)if(q.life>0&&overlap(r,{x:q.x-8,y:q.y-8,w:16,h:16})){
  q.life=0;impactSound();impactKick(q.x,q.y,.08);particle(q.x,q.y,colors[1],9,160)
 }
}
function homeUpdateShots(dt){
 for(const s of shots){
  const ox=s.x,oy=s.y;s.x+=s.vx*dt;s.y+=(s.vy||0)*dt;s.life-=dt;s.age+=dt;
  if(s.life<=0)continue;
  const lift=s.reflected?0:PLATFORM_BOLT_LIFT,padX=s.reflected?9:12,padY=s.reflected?6:PLATFORM_BOLT_PAD;
  const hits=[];
  const intersect=b=>cacheSegmentBox(ox,oy-lift,s.x,s.y-lift,b,padX,padY);
  for(const q of gates)if(!q.open){
   if(!s.reflected&&q.kind==='signal'){const u=intersect(q.target);if(u!==null)hits.push({u,kind:'relay',q})}
   const u=intersect(q);if(u!==null)hits.push({u,kind:'wall',q})
  }
  for(const f of [...foes,boss])if(!f.dead&&(f!==boss||boss.active)){
   const u=intersect(platformDamageBox(f));if(u!==null)hits.push({u,kind:'foe',f})
  }
  hits.sort((a,b)=>a.u-b.u);
  for(const h of hits){
   if(h.kind==='relay'){unlockGate(h.q);s.life=0;break}
   if(h.kind==='wall'){if(!h.q.open){s.life=0;particle(s.x,s.y,'#a9b5e6',4,80);break}continue}
   const contact={x:ox+(s.x-ox)*h.u,y:oy+(s.y-oy)*h.u-lift,reflected:!!s.reflected};
   if(hitEnemy(h.f,s.reflected?2:1,Math.sign(s.vx),contact)){s.life=0;break}
  }
 }
 shots=shots.filter(s=>s.life>0);
}
// A fresh attack tap on the way down performs a deliberate ground pound.
 // Rising attacks still shoot/slash normally, so high platforms remain targetable.
function platformAttackInput(){
 const pressed=edgeKey('attack');
 if(p.drop)return;
 if(pressed&&!p.ground&&p.vy>25&&!p.special&&p.dash<=0){
  p.drop={char:p.char,hits:new Set()};p.attack=.32;p.vy=1080;p.dash=0;p.buffer=0;p.homeSwing=null;
  if(activeStage===3)memory.swing=null;
  particle(p.x+p.w*.5,p.y+p.h,colors[p.char],15,180);return;
 }
 if(held.attack||pressed)tryAttack()
}
function platformDropUpdate(ox,oy,dt){
 if(p.dropFX){p.dropFX.time-=dt;if(p.dropFX.time<=0)p.dropFX=null}
 const d=p.drop;if(!d)return;
 // Sweep the descending feet, then apply a wide ground shock on contact.
 const x=p.x+p.w*.5,y=p.y+p.h,oldX=ox+p.w*.5,oldY=oy+p.h;
 p.attack=Math.max(p.attack,.12);
 let hit=0;
 for(const f of [...foes,boss]){
  if(f.dead||(f===boss&&!boss.active)||d.hits.has(f))continue;
  const box=platformDamageBox(f),contact=cacheSegmentBox(oldX,oldY,x,y,box,24,12)!==null;
  const splash=p.ground&&overlap({x:x-110,y:y-72,w:220,h:100},box);
  if(!contact&&!splash)continue;
  d.hits.add(f);const dir=Math.sign(f.x+f.w*.5-x)||p.facing;
  if(hitEnemy(f,d.char?4:3,dir)){if(f!==boss)shove(f,dir,84);hit++}
 }
 if(hit)p.inv=Math.max(p.inv,.24);
 if(p.ground){
  p.drop=null;p.attack=.15;p.dropFX={x,y,char:d.char,time:.42};p.inv=Math.max(p.inv,.18);
  // Betany can still use her physical attack on pink break posts; Allie cannot.
  if(d.char===1&&activeStage===1)for(const q of gates)if(!q.open&&q.kind==='break'&&overlap({x:x-110,y:y-72,w:220,h:100},q)){q.hp--;if(q.hp<=0)unlockGate(q)}
  for(const q of enemyShots)if(Math.abs(q.x-x)<105&&Math.abs(q.y-y)<70)q.life=0;
  particle(x,y-12,d.char?'#ff43af':'#42c4ff',28,270);particle(x,y-12,d.char?'#ffd0ee':'#b8f6ff',13,230);
  shake=Math.max(shake,5);impactKick(x,y-32,.095);dropSound();
 }else{
  p.vy=Math.max(p.vy,1080);p.inv=Math.max(p.inv,.08);
  if(Math.random()<.55)particle(x+Math.random()*12-6,p.y+28,colors[d.char],2,100)
 }
}
function platformDropArt(x,y){
 // Reuse the softly painted Core VFX, with the original platform sprite poses.
 if(p.drop)platformPaint(p.drop.char?13:12,x,y-64,106,54,.92*platformPulse(3),1,Math.PI/2);
 const d=p.dropFX;if(!d)return;
 const u=1-d.time/.42,w=90+u*165;
 if(platformPaint((d.char?10:8)+(u>.48?1:0),d.x,d.y-8,w,w*.29,clamp(d.time/.30,0,1)*platformPulse(9)))platformGlitch(d.x,d.y-8,w,w*.29,d.char?'#ff70c4':'#72d4ff',9,clamp(d.time/.30,0,1))
 else{g.save();g.globalAlpha=clamp(d.time/.35,0,1)*.6;glow(d.x,d.y-5,w*.42,d.char?'#ff4ca880':'#48baff80');g.restore()}
}
function tryAttack(){
 if(activeStage===2)return p.char?cacheBetanyAttack():cacheAllieAttack();
 if(p.char)return activeStage===3?memoryBetanyAttack():homeBetanyAttack();
 if(p.attack>0||p.special)return;
 if(p.energy+0.0001<ENERGY_COST){if(p.dry<=0){p.dry=.35;beep(110,.09,'triangle',.024,75);chatterOnce('lowCharge',[[B,'Tag me in, battery girl.']])}return}
 p.energy=Math.max(0,p.energy-ENERGY_COST);energyHud();p.attack=.22;
 shots.push({x:p.facing>0?p.x+p.w+12:p.x-12,y:p.y+39,vx:p.facing*740,life:1.1,seed:Math.random()*100,age:0});
 particle(p.x+p.w/2+p.facing*32,p.y+39,'#2694ff',12,180);particle(p.x+p.w/2+p.facing*32,p.y+39,'#aef6ff',5,250);heroSound(0);cameraKick(.055)
}
function trySpecial(){
 if(p.special||p.drop||p.specialCd[p.char]>0)return false;
 if(p.char===1)return fistStart();
 p.specialCd[p.char]=specialCooldown(p.char);p.attack=0;p.comboT=0;p.homeSwing=null;
 p.special={kind:'shield',age:0,step:0,face:p.facing,hits:new Set()};
 cameraKick(.115);shake=5;const x=p.x+p.w/2,y=p.y+p.h/2;particle(x,y,p.char?'#ff4cb4':'#56d9ff',25,250);
 if(!p.char)heroSound(0,1.32);specialHud();return true;
}
function withinShield(f,x,y){const nx=clamp(x,f.x,f.x+f.w),ny=clamp(y,f.y,f.y+f.h);return Math.hypot(nx-x,ny-y)<=SHIELD_RADIUS}
function updateSpecial(dt){
 const sp=p.special;if(!sp)return;
 if(sp.kind==='fist'){fistUpdate(dt);return}
 sp.age+=dt;const x=p.x+p.w/2,y=p.y+p.h*.50;
 if(sp.kind==='shield'){
  for(let f of [...foes,boss])if(!f.dead&&(f!==boss||boss.active)&&!sp.hits.has(f)&&withinShield(f,x,y)){let dir=Math.sign(f.x+f.w/2-x)||p.facing;if(hitEnemy(f,2,dir)){sp.hits.add(f);shove(f,dir,64)}}
  if(sp.age>=SHIELD_TIME)p.special=null;
 }
}
function reflectShot(s){const x=p.x+p.w/2,y=p.y+p.h*.5;if(p.special?.kind!=='shield'||Math.hypot(s.x-x,s.y-y)>SHIELD_RADIUS+7)return false;
 let speed=Math.max(390,Math.hypot(s.vx,s.vy)*2.8),angle=Math.atan2(-s.vy,-s.vx);
 shots.push({x:s.x,y:s.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:1.6,seed:s.seed,age:0,reflected:true});
 s.life=0;impactKick(s.x,s.y,.12);particle(s.x,s.y,'#9df8ff',16,230);playGameSfx('electric',.48,1.35,'reflect',.08);return true;
}
function updateCamera(dt,axis){
 idleTime=p.ground&&!axis&&Math.abs(p.vx)<25&&p.dash<=0&&p.attack<=0&&!p.special?idleTime+dt:0;
 zoomPulse=Math.max(0,zoomPulse-dt*.15);
 const idleZoom=idleTime>.45?.035*clamp((idleTime-.45)/1.2,0,1):0;
 const actionZoom=p.special?.kind==='shield'?.035:p.special?.kind==='fist'?.045:p.dash>0?.028:!p.ground?.018:p.attack>0?(p.char?.025:.012):0;
 const px=p.x+p.w/2,py=p.y+p.h*.5;
 if(!dynamicCamera){impactCam=null;zoomPulse=0}
 let weight=0,impactZoom=0,focus=0;
 if(impactCam){
  impactCam.time=Math.max(0,impactCam.time-dt);
  if(impactCam.time<=0)impactCam=null;
  else{
   const u=clamp(impactCam.time/.23,0,1);weight=u*u*(3-2*u);
   impactZoom=impactCam.strength*weight;focus=impactCam.focus*weight;
  }
 }
 const target=dynamicCamera?BASE_CAMERA_ZOOM+Math.max(idleZoom,actionZoom,zoomPulse,impactZoom,switchZoom()):1;
 zoom+=(target-zoom)*(1-Math.exp(-dt*(target>zoom?8:5)));
 const targetX=clamp(px-W*.36/zoom+focus,0,Math.max(0,END-W/zoom));
 camera+=(targetX-camera)*(1-Math.exp(-dt*7));
 camera=clamp(camera,0,Math.max(0,END-W/zoom));
 // Zoom vertically around the hero rather than around the struck enemy.
 const targetY=-(zoom-1)*clamp(py,150,415);
 cameraY+=(targetY-cameraY)*(1-Math.exp(-dt*7));
}
function showStageOneComplete(){campaignFinish(()=>beginStory(INTERLUDE_01,startCache))}
function update(dt){
 if(activeStage===5){coreUpdate(dt);return}if(activeStage===4){signalUpdate(dt);return}if(activeStage===2){cacheUpdate(dt);return}if(activeStage===3){memoryUpdate(dt);return}
 if(state!=='play')return;
 t+=dt;
 // Finish the defeat effect safely, then show the illustrated interlude.
 // No enemies, shots, movement or other exchanges update during this transition.
 if(flags.winTimer!==undefined){
  flags.winTimer-=dt;
  shots=[];enemyShots=[];p.vx=0;p.vy=0;p.dash=0;p.attack=0;p.special=null;p.hurtBlink=0;
  for(const b of bits){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=260*dt;b.life-=dt}bits=bits.filter(b=>b.life>0);
  shake=Math.max(0,shake-dt*44);flash=Math.max(0,flash-dt);
  if(flags.winTimer<=0){delete flags.winTimer;$('bossHud').hidden=true;beep(660,.45,'triangle',.07,990);showStageOneComplete()}
  return;
 }
 updateStageReveal(dt);
 // Give the stage title and opening exchange a safe start before enemies move.
 if(stageRevealTime>0)return;
 updateExchangeTriggers();if(startQueuedExchange())return;
 if(dialogue){dialogue.time-=dt;if(dialogue.time<=0){dialogue=null;if(chatterQueue.length)displayChatter(chatterQueue.shift());else $('speech').hidden=true}}

 for(let k of ['attack','dashCd','dash','inv','swap','comboT','buffer','dry','hurtBlink'])p[k]=Math.max(0,p[k]-dt);p.coyote=p.ground?.105:Math.max(0,p.coyote-dt);p.energy=Math.min(100,p.energy+ENERGY_REGEN*dt);p.specialCd=p.specialCd.map(cd=>Math.max(0,cd-dt));energyHud();specialHud();
 if(edgeKey('switch'))switchHero()
 if(edgeKey('jump')&&!p.drop)p.buffer=.13;
 if(!p.drop&&p.buffer>0&& (p.ground||p.coyote>0||p.char===0&&p.air<2)){const ground=p.ground||p.coyote>0;p.vy=ground?-570:-510;p.air=ground?1:2;p.ground=false;p.coyote=0;p.buffer=0;p.dash=0;cameraKick(.06);particle(p.x+p.w/2,p.y+p.h,colors[p.char],7,140);beep(280,.11,'triangle',.035,550)}
 let axis=(held.right?1:0)-(held.left?1:0);if(axis&&p.special?.kind!=='fist')p.facing=axis;
 if(edgeKey('dash')&&!p.drop&&p.dashCd<=0&&(p.ground||!p.airdash)){p.dash=.155;p.dashCd=.56;p.airdash=!p.ground;p.vy=0;p.inv=Math.max(p.inv,.32);cameraKick(.08);particle(p.x+p.w/2,p.y+40,colors[p.char],12,220);dashSound()}
 if(edgeKey('special'))trySpecial();
 platformAttackInput();
 if(p.dash>0){p.vx=p.facing*(p.char===0?780:660);p.vy=0;if(Math.random()<.7)particle(p.x+p.w/2,p.y+42,colors[p.char],2,80)}
 else{let target=axis*(p.char===0?337:310);p.vx+=(target-p.vx)*Math.min(1,dt*(p.ground?17:10));p.vy=p.drop?1080:Math.min(870,p.vy+dt*1470)}
 let oldX=p.x,oldY=p.y;p.x=clamp(p.x+p.vx*dt,8,END-50);
 for(let gate of gates)if(!gate.open&&p.x+p.w>gate.x&&p.x<gate.x+gate.w){p.x=oldX<gate.x?gate.x-p.w:gate.x+gate.w;p.vx=0}
 if(boss.active&&!boss.dead){p.x=Math.max(p.x,ARENA_START);p.x=Math.min(p.x,ARENA_END)}
 p.y+=p.vy*dt;p.ground=false;for(let b of platforms){if(p.x+p.w>b.x+5&&p.x<b.x+b.w-5&&p.vy>=0&&oldY+p.h<=b.y+3&&p.y+p.h>=b.y){p.y=b.y-p.h;p.vy=0;p.ground=true;p.air=0;p.airdash=false}}
 if(!p.ground&&p.air===0&&p.coyote<=0)p.air=1;
 if(p.y>H+160){hurt(1,0,true);if(state==='play'){p.x=p.checkpoint;p.y=310;p.vy=0;p.vx=0;p.special=null;p.attack=0;p.homeSwing=null;p.drop=p.dropFX=null;p.air=0;p.airdash=false;resetCamera();enemyShots=[];chatterOnce('fall',[[B,'We never speak of that.']])}return}
 platformDropUpdate(oldX,oldY,dt);homeMeleeSweep(oldX,oldY);
 for(let cp of checkpoints){if(p.x>=cp.x&&!cp.active){cp.active=true;p.checkpoint=cp.x+32;p.hp=6;p.energy=100;particle(cp.x,365,'#7cfde5',28,220);beep(520,.23,'triangle',.04,1020);speak('SYSTEM','Checkpoint restored. Signal strength replenished.',3);hud()}}
 updateExchangeTriggers();
 if(stageRevealTime<=0&&exchangeQueue.length&&startQueuedExchange()){best=Math.max(best,p.x);updateCamera(dt,axis);return}
 let hint='';const approaching=gates.find(q=>!q.open&&p.x>q.x-270&&p.x<q.x+q.w),gap=gaps.find(([a,b])=>p.x>a-145&&p.x<b+20);
 if(approaching)hint=approaching.kind==='signal'?'ALLIE • Shoot the mint relay':'BETAny • Punch the pink post';
 else if(gap)hint=p.char===0?'ALLIE • Double jump across • Dash for extra distance':'BETAny • Follow the raised step platforms';
 else if(p.char===0&&p.energy<ENERGY_COST)hint='Allie recharging • Switch to BETAny for melee';
 else if(p.x<310)hint=isTouch?'Hold ◀ ▶ to move • JUMP • ATK • SPECIAL':'A / D move • Space jump • J attack • L special';
 showHint(hint);
 for(let f of foes){if(f.dead)continue;f.hit=Math.max(0,f.hit-dt);if(Math.abs(f.x-p.x)>980)continue;f.phase+=dt;f.fire-=dt;
 if(f.kind==='fly'){f.y=f.base+Math.sin(f.phase*1.3)*27;f.x+=((f.home+Math.sin(f.phase*.54)*42)-f.x)*Math.min(1,dt*2);f.dir=Math.sign((p.x+p.w/2)-(f.x+f.w/2))||f.dir;f.stride+=dt*7;if(f.fire<=0&&Math.abs(p.x-f.x)<400){f.fire=rnd(2.7,3.6);fireEnemy(f.x+f.w/2+f.dir*17,f.y+f.h/2,135)}}
 else{let old=f.x,dir=Math.sign(p.x-f.x);if(Math.abs(p.x-f.x)<220){f.x+=dir*42*dt;f.dir=dir||f.dir}else{f.x+=f.dir*22*dt;if(Math.abs(f.x-f.home)>75)f.dir*=-1}if(Math.abs(f.x-f.home)>135)f.x=f.home+Math.sign(f.x-f.home)*135;f.stride+=Math.abs(f.x-old)/7;f.y=394}
 f.x=clamp(f.x+f.knock*dt,f.minX,f.maxX);f.knock*=Math.exp(-dt*8);
 homeMeleeSweep(p.x,p.y,[f],false);
 if(!f.dead&&overlap(p,f))hurt(1,p.x<f.x?-1:1)}
 if(!boss.active&&!boss.dead&&p.x>ARENA_START&&gates.every(q=>q.open)){boss.active=true;boss.fire=1.7;boss.action='idle';boss.actionTime=0;$('bossHud').hidden=false;$('bossBar').style.width='100%';$('bossHP').textContent=boss.hp+' / '+boss.max;queueExchange('boss');beep(95,.55,'sawtooth',.05,50);if(startQueuedExchange())return}
 if(boss.active&&!boss.dead){
 boss.hit=Math.max(0,boss.hit-dt);boss.phase+=dt;boss.castFlash=Math.max(0,boss.castFlash-dt);boss.actionTime=Math.max(0,boss.actionTime-dt);boss.moving=false;
 if(boss.action==='idle'){
   boss.dir=Math.sign((p.x+p.w/2)-(boss.x+boss.w/2))||1;boss.fire-=dt;const dx=(p.x+p.w/2)-(boss.x+boss.w/2);if(Math.abs(dx)>235){const old=boss.x;boss.x=clamp(boss.x+boss.dir*26*dt,ARENA_START+60,ARENA_END-120);boss.moving=Math.abs(boss.x-old)>.01;boss.stride+=Math.abs(boss.x-old)/7;}
   if(boss.fire<=0){
     if(boss.nextAttack==='charge'){
       boss.action='windup';boss.actionTime=.95;boss.tele=.95;boss.chargeDir=boss.dir;boss.nextAttack='volley';beep(115,.22,'triangle',.05,220);
     }else{
       boss.action='volley';boss.actionTime=.55;boss.tele=.55;boss.nextAttack='charge';beep(190,.15,'triangle',.035,270);
     }
   }
 }else if(boss.action==='windup'){
   boss.tele=boss.actionTime;boss.dir=boss.chargeDir;
   if(boss.actionTime<=0){boss.action='charge';boss.actionTime=HOME_CHARGE_TIME;boss.tele=0;boss.vx=boss.chargeDir*HOME_CHARGE_SPEED;shake=6;enemyDashSound()}
 }else if(boss.action==='charge'){
   boss.x=clamp(boss.x+boss.vx*dt,ARENA_START+60,ARENA_END-120);boss.moving=true;boss.stride+=dt*8;
   homeMeleeSweep(p.x,p.y,[boss],false);
   if(!boss.dead&&overlap(p,boss))hurt(1,p.x<boss.x?-1:1);
   if(!boss.dead&&(boss.actionTime<=0||boss.x===ARENA_START+60||boss.x===ARENA_END-120)){boss.action='recovery';boss.actionTime=1.30;boss.vx=0;boss.tele=0}
 }else if(boss.action==='volley'){
   boss.tele=boss.actionTime;
   if(boss.actionTime<=0){boss.castFlash=.27;for(let i=-1;i<=1;i++)fireEnemy(boss.x+boss.w/2+boss.dir*49,boss.y+56,155,i*.30);boss.action='recovery';boss.actionTime=1.15;boss.tele=0}
 }else if(boss.action==='recovery'&&boss.actionTime<=0){boss.action='idle';boss.fire=1.15}
 }
 updateSpecial(dt);
 homeMeleeSweep(p.x,p.y,[boss],false);
 homeUpdateShots(dt);
 for(let s of enemyShots){s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;if(s.life>0&&reflectShot(s))continue;if(s.life>0&&overlap(p,{x:s.x-8,y:s.y-8,w:16,h:16})){s.life=0;hurt(1,p.x<s.x?-1:1)}}enemyShots=enemyShots.filter(s=>s.life>0);
 for(let q of pickups)if(!q.used&&overlap(p,{x:q.x-10,y:q.y-10,w:28,h:28})&&p.hp<6){p.hp++;q.used=true;particle(q.x,q.y,'#7dfcd2',14,150);beep(500,.15,'sine',.04,900);hud()}
 for(let b of bits){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=260*dt;b.life-=dt}bits=bits.filter(b=>b.life>0);
 best=Math.max(best,p.x);progressHud(best/END*100);updateCamera(dt,axis);shake=Math.max(0,shake-dt*44);flash=Math.max(0,flash-dt);
 if(p.ground&&p.dash<=0&&Math.abs(p.vx)>35)p.run+=Math.abs(p.vx)*dt/47;else if(p.ground&&Math.abs(p.vx)<35)p.run=0;
 if(flags.winTimer!==undefined){$('progress').style.width='100%';return}
 if(stageRevealTime<=0)startQueuedExchange();
}
function fireEnemy(x,y,speed,spread=0){let ang=Math.atan2(p.y+35-y,p.x+16-x)+spread;enemyShots.push({x,y,vx:Math.cos(ang)*speed,vy:Math.sin(ang)*speed,life:4,seed:rnd(0,99)});enemyFireSound()}
const polys=(points,fill,stroke,width=2)=>{g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}};
const glowStamps=new Map();
function glow(x,y,r,col){
 if(!(r>0))return;
 let stamp=glowStamps.get(col);
 if(!stamp){stamp=document.createElement('canvas');stamp.width=stamp.height=256;const ctx=stamp.getContext('2d'),a=ctx.createRadialGradient(128,128,0,128,128,128);a.addColorStop(0,col);a.addColorStop(1,'transparent');ctx.fillStyle=a;ctx.fillRect(0,0,256,256);if(glowStamps.size>=64)glowStamps.delete(glowStamps.keys().next().value);glowStamps.set(col,stamp)}
 g.drawImage(stamp,x-r,y-r,r*2,r*2)
}
function worldVisible(x,y,pad=180){return x+pad>=camera&&x-pad<=camera+W/zoom&&y+pad>=-cameraY/zoom&&y-pad<=(H-cameraY)/zoom}

function label(s,x,y,sz=12,col='#b9d7e8',align='left'){g.font='800 '+sz+'px Arial';g.fillStyle=col;g.textAlign=align;g.fillText(s,x,y);g.textAlign='left'}
function loadAtlas(){if(!sheet.naturalWidth)return;let tmp=document.createElement('canvas');tmp.width=sheet.naturalWidth;tmp.height=sheet.naturalHeight;let cg=tmp.getContext('2d',{willReadFrequently:true});cg.drawImage(sheet,0,0);let data=cg.getImageData(0,0,tmp.width,tmp.height).data;let cw=tmp.width/4,ch=tmp.height/2;
 for(let row=0;row<2;row++)for(let col=0;col<4;col++){let x0=Math.floor(col*cw),y0=Math.floor(row*ch),x1=Math.floor((col+1)*cw),y1=Math.floor((row+1)*ch),a=x1,b=y1,d=x0,e=y0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(data[(y*tmp.width+x)*4+3]>80){a=Math.min(a,x);b=Math.min(b,y);d=Math.max(d,x);e=Math.max(e,y)}frames[row][col]={x:a,y:b,w:d-a+1,h:e-b+1};}
 for(let row=0;row<2;row++){if(portraits[row])continue;let f=frames[row][0],portrait=document.createElement('canvas');portrait.width=portrait.height=120;let side=f.h*.33,px=f.x+f.w*.57-side/2,py=f.y+f.h*.035;portrait.getContext('2d').drawImage(sheet,px,py,side,side,0,0,120,120);portraits[row]=portrait.toDataURL()}if(p)hud();
}
sheet.onload=loadAtlas;if(sheet.complete)loadAtlas();
function loadPortraits(){if(!portraitSheet.naturalWidth)return;let w=portraitSheet.naturalWidth,h=portraitSheet.naturalHeight;const src=document.createElement('canvas');src.width=w;src.height=h;const sg=src.getContext('2d',{willReadFrequently:true});sg.drawImage(portraitSheet,0,0);const data=sg.getImageData(0,0,w,h).data;for(let i=0;i<2;i++){let l=Math.floor(i*w/2),r=Math.floor((i+1)*w/2),a=r,b=h,d=l,e=0;for(let y=0;y<h;y++)for(let x=l;x<r;x++)if(data[(y*w+x)*4+3]>100){a=Math.min(a,x);b=Math.min(b,y);d=Math.max(d,x);e=Math.max(e,y)}const bw=d-a+1,bh=e-b+1;if(bw<=0||bh<=0)continue;const pic=document.createElement('canvas');pic.width=pic.height=256;const pg=pic.getContext('2d');const scale=Math.min(256/bw,256/bh);pg.drawImage(portraitSheet,a,b,bw,bh,(256-bw*scale)/2,256-bh*scale,bw*scale,bh*scale);talkPortraits[i]=pic.toDataURL();const face=document.createElement('canvas');face.width=face.height=180;const fg=face.getContext('2d');const s=Math.min(bw,bh*.67);const fx=Math.min(d-s+1,Math.max(a,a+bw*.64-s/2)),fy=b+bh*.12;fg.drawImage(portraitSheet,fx,fy,s,s,0,0,180,180);portraits[i]=face.toDataURL()}if(p)hud();if(dialogue&&dialogue.who!=='SYSTEM')$('talkPortrait').src=talkPortraits[dialogue.who==='BETAny'?1:0]||'';}portraitSheet.onload=loadPortraits;if(portraitSheet.complete)loadPortraits();
function sprite(row,col,x,y,height,face=1,opacity=1){let f=frames[row][col];if(!f||f.w<=0)return;let w=height*f.w/f.h;g.save();g.globalAlpha*=opacity;g.translate(x,y);g.scale(face,1);g.drawImage(sheet,f.x,f.y,f.w,f.h,-w*(col===3?.42:.5),-height,w,height);g.restore()}
function loadRunAtlas(){
 if(!runSheet.naturalWidth)return;const w=runSheet.naturalWidth,h=runSheet.naturalHeight,cw=w/4,ch=h/2;
 const tmp=document.createElement('canvas');tmp.width=w;tmp.height=h;const ctx=tmp.getContext('2d',{willReadFrequently:true});ctx.drawImage(runSheet,0,0);const pixels=ctx.getImageData(0,0,w,h),data=pixels.data;for(let i=3;i<data.length;i+=4)if(data[i]<18)data[i]=0;ctx.putImageData(pixels,0,0);runCanvas=tmp;
 for(let row=0;row<2;row++){let tallest=0;for(let col=0;col<4;col++){
   const x0=Math.floor(col*cw),x1=Math.floor((col+1)*cw),y0=Math.floor(row*ch),y1=Math.floor((row+1)*ch);let a=x1,b=y1,d=x0,e=y0;
   for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(data[(y*w+x)*4+3]>100){a=Math.min(a,x);b=Math.min(b,y);d=Math.max(d,x);e=Math.max(e,y)}
   if(d<=a||e<=b)continue;const f={x:a,y:b,w:d-a+1,h:e-b+1};runFrames[row][col]=f;tallest=Math.max(tallest,f.h);
 }runScales[row]=tallest?104/tallest:1}
}
runSheet.onload=loadRunAtlas;if(runSheet.complete)loadRunAtlas();
function runSprite(row,frame,x,y,face,opacity=1){
 const f=runFrames[row][frame];if(!f){sprite(row,1,x,y,104,face,opacity);return}
 const scale=runScales[row],w=f.w*scale,h=f.h*scale;
 g.save();g.globalAlpha*=opacity;g.translate(x,y);g.scale(face,1);g.drawImage(runCanvas||runSheet,f.x,f.y,f.w,f.h,-w*.5,-h,w,h);g.restore()
}
const reducedBoltMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
// Shared painted Core atlas: loaded with the base game, not dependent on
// whether Stage 5's character/background art has finished downloading.
const platformPaintedArt=img('core-fx.webp'),platformHostileArt=img('platform-hostile-fx.webp');
const PLATFORM_PAINTED_BOUNDS=[[66,131,169,81],[329,87,279,168],[636,64,301,223],[952,55,302,237],[58,372,256,192],[314,343,313,260],[627,371,313,194],[940,336,314,265],[20,737,294,121],[314,694,313,193],[627,736,313,118],[940,690,314,195],[15,999,299,175],[314,1001,313,170],[627,965,313,257],[940,959,314,264]];
// Filled with measured alpha bounds of the three enemy animation rows.
const PLATFORM_HOSTILE_BOUNDS=[[17,140,377,187],[436,137,381,189],[859,131,379,196],[15,578,386,130],[434,566,384,143],[859,550,383,158],[35,972,351,135],[447,954,359,158],[869,964,355,149]];
const platformStage=()=>activeStage===1||activeStage===3;
function platformPhase(seed=0,rate=18,count=3){return reducedBoltMotion?0:Math.floor(t*rate+seed)%count}
function platformPulse(seed=0){return reducedBoltMotion?1:.88+.12*Math.sin(t*21+seed)}
function platformPaint(index,x,y,w,h,alpha=1,face=1,angle=0){
 if(!platformPaintedArt.naturalWidth)return false;
 const fr=PLATFORM_PAINTED_BOUNDS[index];if(!fr||alpha<=0)return false;
 if(h==null)h=w*fr[3]/fr[2];
 if(typeof coreFXAtlas!=='undefined'&&coreFXAtlas){
  coreFXStamp(index,x,y,w,h,clamp(alpha,0,1),face,angle);return true
 }
 g.save();g.translate(x,y);g.scale(face,1);if(angle)g.rotate(angle);
 g.globalAlpha*=clamp(alpha,0,1);g.drawImage(platformPaintedArt,...fr,-w*.5,-h*.5,w,h);g.restore();return true;
}
function platformEnemyPaint(index,x,y,w,h,alpha=1,face=1,angle=0){
 const fr=PLATFORM_HOSTILE_BOUNDS[index];if(!platformHostileArt.naturalWidth||!fr||alpha<=0)return false;
 g.save();g.translate(x,y);g.rotate(angle);g.scale(face,1);g.globalAlpha*=clamp(alpha,0,1);
 g.drawImage(platformHostileArt,...fr,-w*.5,-h*.5,w,h);g.restore();return true
}
// Stable geometry with brief sliced/glitch echoes and controlled luminosity.
// All changes below are presentation only; damage dimensions live elsewhere.
function platformGlitch(x,y,w,h,color,seed=0,alpha=1,face=1){
 if(reducedBoltMotion||alpha<=0)return;
 const frame=platformPhase(seed,22,11);g.save();g.translate(x,y);g.scale(face,1);g.globalAlpha*=alpha*.74;
 for(let i=0;i<6;i++){
  const k=(frame*13+i*23)%103,xx=(k/103-.5)*w,yy=Math.sin(frame*2.19+i*4.3)*h*.48;
  rect(xx,yy,4+(i*7+frame)%13,i%3===0?2.7:1.6,i%3===0?'#f1fcff':color)
 }g.restore()
}
function platformBoltArt(s,reflected=false){
 const face=Math.sign(s.vx)||1,seed=s.seed||0,y=s.y-(reflected?0:PLATFORM_BOLT_LIFT),x=s.x;
 const alpha=platformPulse(seed),angle=reflected?Math.atan2(s.vy||0,Math.abs(s.vx)):0,frame=platformPhase(seed,26,8);
 if(!platformPaint(12,x-face*12,y,reflected?68:92,reflected?33:60,.96*alpha,face,angle))return false;
 const bolt=typeof signalBoltFrames!=='undefined'&&signalBoltFrames?.[0]?.[frame];
 if(bolt){
  g.save();g.translate(x,y);g.scale(face*(reflected?.65:.87),reflected?.65:1.38);if(angle)g.rotate(angle);
  g.globalAlpha=.79*alpha;g.drawImage(bolt,-78,-43);g.restore()
 }
 platformGlitch(x-face*12,y,82,reflected?30:53,'#6bcaff',seed,.85*alpha,face);return true
}
function platformSlashArt(x,y,face){
 if(!platformPaintedArt.naturalWidth)return false;
 const rem=p.attack,prog=clamp((.29-rem)/.25,0,1),i=Math.min(3,Math.floor(prog*4));
 const special=p.special?.kind==='combo',scale=special?1.10:1;
 const w=[87,132,148,143][i]*scale,h=[48,82,106,103][i],alpha=clamp(rem/.15,0,1)*platformPulse(i+3);
 const xx=x+face*(14+w*.5);
 platformPaint(i,xx,y,w,h,.98*alpha,face);
 if(!reducedBoltMotion)platformPaint(i,xx-face*5,y+2,w,h,.22*alpha,face);
 platformGlitch(xx,y,w,h,'#ff66b7',i+5,alpha,face);return true
}
function platformImpact(x,y,char,large=false){
 if(!platformStage())return;const impacts=p.impactFX??(p.impactFX=[]);
 impacts.push({x,y,char,large,at:t});if(impacts.length>20)impacts.shift()
}
function platformDrawImpacts(){
 if(!p?.impactFX)return;
 p.impactFX=p.impactFX.filter(f=>t-f.at<.24);
 for(const f of p.impactFX){
  const u=clamp((t-f.at)/.24,0,1),w=(f.large?88:56)*(.65+u*.55),a=clamp((1-u)*1.8,0,1);
  platformPaint((f.char?6:4)+(u>.40?1:0),f.x,f.y,w,w*.78,a);
  platformGlitch(f.x,f.y,w,w*.6,f.char?'#ff72c5':'#71d9ff',f.at,a*.74)
 }
}

function attackBolt(s){
 if(platformStage()&&platformBoltArt(s))return;
 const dir=Math.sign(s.vx)||1,seed=s.seed||0;
 // In both platforming stages the bolt uses the same fuller profile. In its local
 // frame the energy shell continuously changes, like unstable digital plasma.
 const clock=reducedBoltMotion?0:t;
 const phase=clock*17+seed,packet=Math.floor(clock*16+seed);
 const pulse=.5+.5*Math.sin(phase),riff=.5+.5*Math.sin(clock*29+seed*1.7);
 const sample=(n)=>{const a=Math.sin((packet+1)*12.9898+(n+1)*78.233+seed*.41)*43758.5453;return a-Math.floor(a)};
 const bulky=activeStage!==2,drift=(riff-.5)*3;
 g.save();g.translate(s.x,s.y-(bulky?PLATFORM_BOLT_LIFT:0));
 g.scale(dir*(bulky?1.06:1),bulky?2.1:1);
 // A pulsing corona is never switched entirely off: the shot stays readable.
 glow(-8,0,35+8*pulse,'#176dff88');glow(6,0,19+5*riff,'#58dcff99');
 // A ghosted packet duplicate and tearing scan bands precede the stable core.
 g.save();g.globalAlpha*=.20+.16*riff;g.translate(-5-sample(0)*6,(sample(1)-.5)*8);
 polys([[-42,-4],[-25,-11],[-4,-12],[23,0],[-4,12],[-26,8]],'#317bff','#a179ff',1.2);g.restore();
 g.shadowColor='#188aff';g.shadowBlur=12+7*pulse;
 const envelope=[[-45-6*riff,-3],[-28,-7-5*sample(2)],[-12,-4-4*sample(3)],[-4,-11-3*pulse],[11,-7-3*riff],[25+2*pulse,0],[11,7+3*riff],[-4,10+3*pulse],[-20,4+3*sample(4)],[-34,5+3*sample(5)]];
 polys(envelope,pulse>.55?'#296bffde':'#2466edb9','#62d9ff',1.7);
 // The luminous centre narrows and swells independently of the shell.
 const core=4+3*pulse;
 polys([[-28,-2],[-13,-core],[5,-core+drift],[23,0],[7,core+drift],[-9,core],[-25,2]],'#62d9ff');
 polys([[-14,-1.6],[8,-2.5-pulse],[22,0],[8,2.5+pulse],[-12,1.6]],'#e8fcff');
 g.shadowBlur=0;
 // Electric forks continuously reform, and broken pixels shear off the tail.
 for(let i=0;i<3;i++){
  const side=i%2?1:-1,xx=-31+i*13;
  g.beginPath();g.moveTo(xx-11,side*(5+sample(i+6)*3));
  g.lineTo(xx-3,side*(12+sample(i+9)*3));g.lineTo(xx+2,side*(5+sample(i+12)*5));g.lineTo(xx+13,side*(9+sample(i+15)*4));
  g.strokeStyle=i%2?'#9b8bff':'#b5f3ff';g.lineWidth=1.3+.4*riff;g.stroke()
 }
 g.save();
 for(let i=0;i<11;i++){
  const xx=-16-i*5-sample(i+18)*7,yy=Math.sin(phase+i*7.2)*9+(sample(i+29)-.5)*9;
  const length=3+sample(i+42)*13;
  g.globalAlpha=.32+.62*sample(i+54);
  rect(xx,yy,length,1.4+sample(i+65)*1.5,i%3===0?'#d0f2ff':i%3===1?'#438eff':'#8876ff');
 }
 g.restore();
 // Brief offset scanline shards visibly break up the outline, not the flight.
 for(let i=0;i<4;i++){
  const y=(i-1.5)*7+Math.sin(phase+i*3)*2;
  rect(-12-sample(i+77)*26,y,6+sample(i+81)*15,1.5,i%2?'#c9f6ff':'#479bff')
 }
 g.restore();
}
// Shared hot-pink digital slashes. Every frame re-forms the jagged edge
// and throws little fragmented echoes while keeping the hit shape readable.
function pinkArcPoints(cx,rx,ry,start,finish,phase,amp=1){
 const points=[];
 for(let i=0;i<=22;i++){
  const a=start+(finish-start)*i/22;
  const jag=Math.sin(i*8.73+phase*1.13)*3.5*amp+Math.sin(i*2.36+phase*.77)*2*amp;
  points.push([cx+Math.cos(a)*(rx+jag),Math.sin(a)*(ry+jag*.68)]);
 }
 return points
}
function pinkArcStroke(points,width,color){
 g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.lineWidth=width;g.strokeStyle=color;g.stroke()
}
function pinkGlitchRibbon(cx,rx,ry,start,finish,phase,pulse){
 const points=pinkArcPoints(cx,rx,ry,start,finish,phase);
 g.lineCap='round';g.lineJoin='round';
 // Offset, partially broken afterimage — same pink palette, like a signal tear.
 g.save();g.globalAlpha*=.30+.17*pulse;g.translate(-5-Math.sin(phase)*4,3*Math.cos(phase));
 pinkArcStroke(pinkArcPoints(cx,rx+7,ry+4,start+.08,finish-.07,phase+3),12,'#c438df');
 g.restore();
 g.shadowColor='#ff2095';g.shadowBlur=12+6*pulse;
 pinkArcStroke(points,15+3*pulse,'#b70e70');
 pinkArcStroke(points,9+2*pulse,'#ff36a6');
 pinkArcStroke(points,4.5,'#ff9ad7');
 g.shadowBlur=4;pinkArcStroke(points.slice(1,-1),2,'#fff2fa');
 // Fragmented electric branches form and collapse along the moving sweep.
 g.shadowBlur=0;
 for(let i=1;i<points.length-2;i+=3){
  const [x,y]=points[i],a=start+(finish-start)*i/22;
  const j=Math.sin(phase*2+i*7),ex=Math.cos(a)*(10+5*j),ey=Math.sin(a)*(10+5*j);
  g.beginPath();g.moveTo(x-6,y);g.lineTo(x+ex*.4-3,y+ey*.4+3*j);g.lineTo(x+ex*.7+4,y+ey*.6-3*j);g.lineTo(x+ex,y+ey);
  g.strokeStyle=i%2?'#ff8edb':'#ffb4ee';g.lineWidth=1.35;g.stroke();
 }
 g.save();
 for(let i=0;i<points.length;i++){
  const [px,py]=points[i],j=Math.sin(phase*1.8+i*7.1),k=Math.cos(phase*1.15+i*4.23);
  rect(px-3+j*10,py-1+k*8,4+(i%4)*3+(j+1)*2,1.8+(i%2),i%3===0?'#ffe3f4':i%3===1?'#ff459f':'#e867fb');
  if(i%3===0)rect(px-14+j*5,py+3*k,10+(k+1)*5,2,'#ff33ad');
 }
 g.restore();
}
function meleeFlash(x,y,face){
 if(platformStage()&&platformSlashArt(x,y,face))return;
 const remaining=p.attack,progress=clamp((.29-remaining)/.25,0,1),alpha=clamp(remaining/.18,0,1);if(alpha<=0)return;
 const clock=reducedBoltMotion?0:t,phase=clock*20+(p.combo||0)*2+progress*8;
 const pulse=.5+.5*Math.sin(phase*1.4);
 const start=-1.30+progress*.44,finish=1.26+progress*.22;
 const cx=26,rx=91+3*pulse,ry=46;g.save();g.translate(x,y);
 g.scale(face*(p.special?.kind==='combo'?1.52:1.36),1);g.globalAlpha=alpha;
 glow(68,0,69+8*pulse,'#f0179f66');
 pinkGlitchRibbon(cx,rx,ry,start,finish,phase,pulse);
 // Bright streaks shoot out from the cut and shift slightly with each pulse.
 polys([[22,-4],[96+7*pulse,-6],[118+2*pulse,0],[99,4],[48,3]],'#ffc1e67a');
 rect(73+Math.sin(phase)*10,-13+Math.cos(phase)*3,19,2,'#ff79ca');
 g.restore()
}

// Isolate each game sprite while keeping a shared reference scale across every animation.
function buildEnemyAtlas(sheet,flyRow=false,cols=4,rows=2){
 if(!sheet.naturalWidth)return null;
 const w=sheet.naturalWidth,h=sheet.naturalHeight,cw=w/cols,ch=h/rows;
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(sheet,0,0);
 const pixels=ctx.getImageData(0,0,w,h),data=pixels.data;
 for(let i=3;i<data.length;i+=4)if(data[i]<24)data[i]=0;
 ctx.putImageData(pixels,0,0);
 const f=Array.from({length:rows},()=>Array(cols).fill(null));
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
   const x0=Math.floor(col*cw),x1=Math.floor((col+1)*cw),y0=Math.floor(row*ch),y1=Math.floor((row+1)*ch);
   let a=x1,b=y1,d=x0,e=y0;
   for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(data[(y*w+x)*4+3]>100){a=Math.min(a,x);b=Math.min(b,y);d=Math.max(d,x);e=Math.max(e,y)}
   if(d<=a||e<=b)continue;
   a=Math.max(x0,a-2);b=Math.max(y0,b-2);d=Math.min(x1-1,d+2);e=Math.min(y1-1,e+2);
   f[row][col]={x:a,y:b,w:d-a+1,h:e-b+1,cellX:(x0+x1)/2,cellY:(y0+y1)/2};
 }
 return {canvas,frames:f,maxH:f.map(row=>Math.max(1,...row.filter(Boolean).map(p=>p.h))),maxW:f.map(row=>Math.max(1,...row.filter(Boolean).map(p=>p.w))),maxOverallH:Math.max(1,...f.flat().filter(Boolean).map(p=>p.h)),maxOverallW:Math.max(1,...f.flat().filter(Boolean).map(p=>p.w))};
}
enemySheet.onload=()=>{enemyAtlas=buildEnemyAtlas(enemySheet,true)};
bossSheet.onload=()=>{bossAtlas=buildEnemyAtlas(bossSheet)};
if(enemySheet.complete)enemySheet.onload();if(bossSheet.complete)bossSheet.onload();
function enemySprite(atlas,row,col,x,y,scale,dir,ground,hit=0,warning=false){
 if(!atlas)return false;const f=atlas.frames[row][col];if(!f)return false;
 const ww=f.w*scale,hh=f.h*scale;
 g.save();g.translate(x,y);g.scale(dir||1,1);
 // Strong enough to separate the dark carapaces from the dark skyline,
 // but deliberately avoids a large opaque neon halo.
 g.shadowColor=warning?'#ffc574d9':'#63eaffae';g.shadowBlur=warning?12:5;
 const dx=(f.x-f.cellX)*scale,dy=ground?-hh:(f.y-f.cellY)*scale;
 if(hit>0)g.filter='brightness(1.75)';
 g.drawImage(atlas.canvas,f.x,f.y,f.w,f.h,dx,dy,ww,hh);
 g.restore();return true;
}
function enemyBolt(s,reflected=false){
 if(platformStage()&&reflected&&platformBoltArt(s,true))return;
 if(activeStage===1&&!reflected&&typeof signalBoltFrames!=='undefined'&&signalBoltFrames){
  const bolt=signalBoltFrames[1][platformPhase(s.seed||0,25,8)],a=Math.atan2(s.vy,s.vx);
  if(bolt){g.save();g.translate(s.x,s.y);g.rotate(a);g.scale(.72,.72);g.globalAlpha=platformPulse(s.seed||0);g.drawImage(bolt,-78,-43);g.restore();return}
 }
 const a=Math.atan2(s.vy,s.vx),snap=Math.floor(t*25+(s.seed||0)),flicker=Math.sin(t*36+(s.seed||0));
 g.save();g.translate(s.x,s.y);g.rotate(a);
 glow(-4,0,25,(reflected?'#2497ff77':'#ff941f77'));glow(3,0,13,(reflected?'#52e6ff99':'#ffc04e99'));
 g.shadowColor=(reflected?'#36cfff':'#ff8c20');g.shadowBlur=10;
 polys([[-29,-4],[-18,-7],[-9,-6],[-3,-10],[7,-8],[14,0],[7,8],[-3,10],[-11,6],[-19,7]],(reflected?'#258fef':'#f47d14'),(reflected?'#7ceaff':'#ffcc5e'),1.3);
 polys([[-14,-3],[-4,-6],[7,-5],[12,0],[7,5],[-4,6]],(reflected?'#9eeeff':'#ffd875'));
 polys([[-3,-3],[7,-3],[11,0],[7,3],[-3,3]],(reflected?'#f0ffff':'#fff9df'));
 g.shadowBlur=0;
 for(let i=0;i<5;i++){let xx=-15-i*5,yy=Math.sin(snap*1.7+i*8.1)*8;rect(xx,yy,3+(i%3)*3,2,i%2?(reflected?'#8edfff':'#ffb34a'):(reflected?'#39a4ff':'#ff7d23'))}rect(-21,9+flicker*2,8,2,(reflected?'#a8f4ff':'#ffdb86'));
 g.restore();
}
function backdrop(cam){let grad=g.createLinearGradient(0,0,0,H);grad.addColorStop(0,'#253a6a');grad.addColorStop(1,'#080d22');rect(0,0,W,H,grad);if(bg.complete&&bg.naturalWidth){let scale=Math.max(H/bg.naturalHeight,W/bg.naturalWidth),w=bg.naturalWidth*scale,h=bg.naturalHeight*scale,x=-clamp(cam/Math.max(1,END-W),0,1)*(w-W);g.drawImage(bg,x,(H-h)/2,w,h)}let fog=g.createLinearGradient(0,H*.52,0,H);fog.addColorStop(0,'transparent');fog.addColorStop(1,'#0a1026a0');rect(0,0,W,H,fog);
 for(let i=0;i<28;i++){let x=((i*137.13-cam*.23+t*(i%3+1)*3)%W+W)%W,y=95+(i*61)%330;g.globalAlpha=.25+Math.sin(t+i)*.15;rect(x,y,i%3+1,i%2+1,i%3?'#8cf3ff':'#ff77bf')}g.globalAlpha=1;
 if(cam>3600){let amount=(cam-3600)/6400;for(let i=0;i<13;i++){let x=(i*263+Math.floor(t*4)*127)%W,y=(i*87)%410;rect(x,y,15+((i*23)%72),2,'rgba(255,65,145,'+(.06+amount*.12)+')')}}
}
function platform(b){if(b.x+b.w<camera-30||b.x>camera+W+30)return;let damaged=b.x>5000,col=b.bridge?'#f68cbd':damaged?'#f87da9':'#72edd9';let grad=g.createLinearGradient(0,b.y,0,b.y+b.h);grad.addColorStop(0,'#253b56');grad.addColorStop(.2,'#18273e');grad.addColorStop(1,'#0c1327');rect(b.x,b.y,b.w,b.h,grad);rect(b.x,b.y,b.w,6,'#56768b');rect(b.x,b.y,b.w,3,col);rect(b.x,b.y+9,b.w,2,'#0a1426');rect(b.x,b.y+b.h-4,b.w,4,'#090d1a');for(let x=b.x+8+82*Math.max(0,Math.ceil((camera-100-b.x-8)/82));x<b.x+b.w-8&&x<=camera+W+100;x+=82){if(x<camera-100||x>camera+W+100)continue;let ww=Math.min(67,b.x+b.w-x);rect(x,b.y+15,ww,Math.min(27,b.h-17),'#172c43');rect(x+3,b.y+17,ww-6,2,'#39506a');rect(x+6,b.y+21,12,2,damaged?'#ff6792aa':'#6ce4d5aa');if(b.h>35){g.strokeStyle='#30445b';g.lineWidth=1;g.beginPath();g.moveTo(x+7,b.y+42);g.lineTo(x+27,b.y+42);g.lineTo(x+38,b.y+53);g.lineTo(x+59,b.y+53);g.stroke();rect(x+15,b.y+73,ww-24,2,'#153a4a')}}}
function gapArt(a,b){if(a<camera-500||a>camera+W+500)return;const x=a-25;rect(x-142,417,142,17,'#15283e');rect(x-142,417,142,2,'#81f9d4');label('DOUBLE JUMP',x-71,429,10,'#9affdf','center');for(let j=0;j<3;j++){let xx=a+53+j*130,yy=j===1?288:328;polys([[xx-9,yy-4],[xx,yy+4],[xx+9,yy-4]],'#ff9ac9');} }
function gateArt(q){let col=q.kind==='signal'?'#7cfbd8':'#ff559d';if(q.open){rect(q.x-4,426,q.w+8,12,'#16434a');rect(q.x,427,q.w,3,'#79eed0');return}glow(q.x+q.w/2,q.y+70,85,q.kind==='signal'?'#46f6d12d':'#f7469b44');rect(q.x+q.w/2-3,0,6,q.y,q.kind==='signal'?'#68f3d254':'#ff5c9a54');let gr=g.createLinearGradient(q.x,0,q.x+q.w,0);gr.addColorStop(0,'#171f39');gr.addColorStop(.5,col);gr.addColorStop(1,'#191d36');rect(q.x,q.y,q.w,q.h,gr);for(let y=q.y;y<q.y+q.h-5;y+=24){rect(q.x+3,y+2,q.w-6,16,'#161a2a');rect(q.x+7,y+8,q.w-14,3,col)}label(q.kind==='signal'?'CLEANSE POST':'BREAK POST',q.x+q.w/2,q.y-12,12,col,'center');if(q.kind==='signal'){let a=q.target;glow(a.x+12,a.y+13,34,'#73f9d982');polys([[a.x+12,a.y-3],[a.x+25,a.y+8],[a.x+25,a.y+20],[a.x+12,a.y+31],[a.x-1,a.y+20],[a.x-1,a.y+8]],'#142f40',col,2);rect(a.x+7,a.y+8,10,11,col);label('RELAY',a.x+12,a.y-11,10,col,'center')}else for(let i=0;i<q.hp;i++)rect(q.x+i*14,q.y+q.h+6,10,3,col)}

function enemy(f){
 if(f.dead)return;
 const x=f.x+f.w/2,y=f.y+f.h/2,fl=f.kind==='fly',row=fl?1:0,col=Math.floor(f.stride)%4;
 const scale=enemyAtlas?(fl?Math.min(101/enemyAtlas.maxW[1],75/enemyAtlas.maxH[1]):Math.min(91/enemyAtlas.maxW[0],56/enemyAtlas.maxH[0])):1;
 if(!fl){g.save();g.globalAlpha=.30;g.fillStyle='#030913';g.beginPath();g.ellipse(x,f.y+f.h+1,34,4,0,0,Math.PI*2);g.fill();g.restore()}
 if(!enemySprite(enemyAtlas,row,col,x,fl?y:f.y+f.h,scale,fl?-f.dir:f.dir,!fl,f.hit)){
   glow(x,y,25,'#51d7ff40');rect(x-16,y-13,32,26,'#1c3150');rect(x-8,y-5,16,5,'#75efff');
 }
 const top=fl?y-39:f.y+f.h-64;
 rect(x-18,top,36,3,'#102738');rect(x-18,top,36*Math.max(0,f.hp/f.max),3,'#70eaff');
}
function bossArt(f){
 if(f.dead)return;
 const x=f.x+f.w/2,y=f.y+f.h;
 let row=0,col=f.moving?Math.floor(f.stride)%4:1;
 if(f.action==='windup'){row=1;col=0}
 else if(f.action==='charge'){row=1;col=1+(Math.floor(f.stride)%2)}
 else if(f.action==='volley'||f.castFlash>0){row=1;col=3}
 else if(f.action==='recovery'){row=0;col=1}
 const scale=bossAtlas?Math.min(244/bossAtlas.maxOverallW,153/bossAtlas.maxOverallH):1;
 g.save();g.globalAlpha=.35;g.fillStyle='#030913';g.beginPath();g.ellipse(x,y+1,83,7,0,0,Math.PI*2);g.fill();g.restore();
 if(f.action==='windup')glow(x,y-62,103,'#ffc05635');
 else if(f.action==='volley')glow(x+f.dir*46,y-56,36,'#ffb33778');
 else if(f.action==='charge'){glow(x-f.dir*55,y-45,65,'#35c9ff28');for(let i=1;i<=6;i++)rect(x-f.dir*(70+i*12),y-25-(i%3)*14,10+(i%3)*6,2,'#3dd8ff7d')}
 if(!enemySprite(bossAtlas,row,col,x,y,scale,f.dir,true,f.hit,f.tele>0)){
   glow(x,y-55,80,'#57dfff33');rect(x-53,y-110,106,109,'#142b43');rect(x-30,y-70,60,9,'#65eaff');
 }
}
function shieldArt(x,y,sp){
 const age=sp.age,fade=Math.min(1,age/.055,(SHIELD_TIME-age)/.12),rad=SHIELD_RADIUS;
 if(platformStage()&&platformPaint(14,x,y,rad*2,rad*2,clamp(fade,0,1)*platformPulse(7),1,reducedBoltMotion?0:age*.45)){
  platformGlitch(x,y,rad*1.65,rad*1.65,'#80ddff',7,clamp(fade,0,1)*.6);return
 }
 g.save();g.translate(x,y);g.globalAlpha=clamp(fade,0,1);glow(0,0,rad+13,'#42bfff55');
 const grad=g.createRadialGradient(-12,-18,12,0,0,rad);grad.addColorStop(0,'#2198ff12');grad.addColorStop(.76,'#36cfff20');grad.addColorStop(1,'#8aeaff88');
 g.beginPath();g.arc(0,0,rad,0,Math.PI*2);g.fillStyle=grad;g.fill();g.shadowColor='#41cfff';g.shadowBlur=14;
 g.strokeStyle='#61d9ff';g.lineWidth=3;g.stroke();g.shadowBlur=4;
 for(let i=0;i<7;i++){let a=age*2.4+i*Math.PI*2/7;g.beginPath();g.arc(0,0,rad-5+(i%2)*7,a,a+.49);g.lineWidth=2.5;g.strokeStyle=i%3===0?'#eefeff':'#76aaff';g.stroke()}
 g.shadowBlur=0;for(let i=0;i<18;i++){let a=i*2.399+age*2,rr=rad-8+(i%4)*3;rect(Math.cos(a)*rr-5,Math.sin(a)*rr,6+(i%4)*4,2,i%3===0?'#eefeff':'#52baff')}
 g.restore();
}
function spinArt(x,y,sp){
 const prog=clamp((sp.age-.52)/.30,0,1),alpha=1-prog,clock=reducedBoltMotion?0:t;
 if(alpha<=0)return;
 if(platformStage()&&platformPaint(15,x,y,316,134,alpha*platformPulse(4),1,reducedBoltMotion?0:prog*.22)){
  platformGlitch(x,y,300,105,'#ff7ec8',4,alpha);return
 }
 const phase=clock*20+prog*10,pulse=.5+.5*Math.sin(phase*1.3);
 g.save();g.translate(x,y);g.scale(1.18,1);g.globalAlpha=alpha;glow(0,0,140+8*pulse,'#ff309d40');g.rotate(prog*Math.PI*1.1);
 for(const side of [0,Math.PI])pinkGlitchRibbon(0,132,49,side+prog*.3,side+2.78,phase+side*2,pulse);
 g.restore()
}
function drawPlayer(){let x=p.x+p.w/2,y=p.y+p.h;let col=p.drop?2:p.attack>0||p.special?3:p.dash>0?1:!p.ground?2:Math.abs(p.vx)>35?1:0;let runFrame=Math.floor(p.run)%4;let bob=p.ground?(col===1?(runFrame%2===0?-1:1):Math.sin(t*3.6)*1.4):0;let heights=[108,104,83,102];let height=heights[col];if(p.ground){g.save();g.globalAlpha=.36;g.fillStyle='#050917';g.beginPath();g.ellipse(x,y+1,29,5,0,0,Math.PI*2);g.fill();g.restore()}if(p.swap>0)switchArt();if(!p.special&&p.hurtBlink>0&&Math.floor(t*18)%2)return;if(p.dash>0){for(let i=3;i>0;i--)sprite(p.char,1,x-p.facing*i*16,y,height,p.facing,.10*(4-i))}
 const spriteFace=p.special?.kind==='fist'?p.special.face:activeStage===2&&!p.special&&p.attack>0&&p.cacheCut?p.cacheCut.face:activeStage===3&&!p.special&&p.attack>0&&memory.swing?memory.swing.face:activeStage===1&&!p.special&&p.homeSwing?p.homeSwing.face:p.facing;
 if(col===1&&p.dash<=0&&runFrames[p.char][runFrame])runSprite(p.char,runFrame,x,y+bob,p.facing);else if(frames[p.char][col])sprite(p.char,col,x,y+bob,height,spriteFace);else{rect(x-15,y-74,30,74,p.char?'#ff65a3':'#77e2cb')}
 if((activeStage===1||activeStage===3)&&(p.drop||p.dropFX)){platformDropArt(x,y);if(p.drop||p.attack>.04)return}if(activeStage===2&&p.char===0&&!p.special&&p.attack>0)cacheAllieSlash(x,y-47,p.cacheCut?.face??p.facing);else if(p.char===0&&!p.special&&p.attack>.14){const a=clamp((p.attack-.14)/.08,0,1);g.save();g.globalAlpha=a;const beamY=p.y+39;if(!platformStage()||!platformPaint(4,x+p.facing*32,beamY,48,48,a*platformPulse(2),p.facing)){glow(x+p.facing*30,beamY,23,'#269bffa0');polys([[x+p.facing*22,beamY],[x+p.facing*38,beamY-8],[x+p.facing*45,beamY],[x+p.facing*38,beamY+8]],'#c4f7ff')}g.restore()}if(p.special?.kind==='shield')shieldArt(x,p.y+p.h*.50,p.special);else if(p.special?.kind==='fist')fistArt(p.special);else if(p.char===1&&p.attack>0)meleeFlash(x,y-47,activeStage===2&&!p.special&&p.cacheCut?p.cacheCut.face:activeStage===3&&!p.special&&memory.swing?memory.swing.face:activeStage===1&&!p.special&&p.homeSwing?p.homeSwing.face:p.facing);}
function draw(){if(state==='story'||state==='results')return;if(activeStage===5&&state!=='title'){coreDraw();return}if(activeStage===4&&state!=='title'){signalDraw();return}if(activeStage===2&&state!=='title'){cacheDraw();return}if(activeStage===3&&state!=='title'){memoryDraw();return}if(state==='title'){rect(0,0,W,H,'#14182e');return}else{g.save();let bz=1+(zoom-1)*.42;g.translate(W*(1-bz)*.42,H*(1-bz)*.6);g.scale(bz,bz);backdrop(camera);g.restore()}if(!p)return;
 g.save();g.translate(-camera*zoom+(shake?rnd(-shake,shake):0),cameraY+(shake?rnd(-shake*.45,shake*.45):0));g.scale(zoom,zoom);
 for(let b of platforms)platform(b);for(let [a,b] of gaps)gapArt(a,b);
 for(let q of gates)if(q.x>camera-250&&q.x<camera+W+250)gateArt(q);
 for(let cp of checkpoints){if(!worldVisible(cp.x,390))continue;rect(cp.x-12,395,24,43,'#1e3447');rect(cp.x-5,373,10,51,cp.active?'#a1ffe2':'#53697d');glow(cp.x,375,39,cp.active?'#82f8d998':'#79b9d244');polys([[cp.x,359],[cp.x+12,372],[cp.x,385],[cp.x-12,372]],'#152637',cp.active?'#87fce0':'#8fabc2',2);label(cp.active?'RESTORED':'CHECKPOINT',cp.x,348,11,cp.active?'#8dffdf':'#b0c9df','center')}
 for(let q of pickups){if(q.used||!worldVisible(q.x,q.y))continue;let y=q.y+Math.sin(t*3+q.x)*5;glow(q.x,y,24,'#98ffdc5c');g.fillStyle='#a7ffdc';g.beginPath();g.moveTo(q.x,y+9);g.bezierCurveTo(q.x-20,y-3,q.x-8,y-15,q.x,y-6);g.bezierCurveTo(q.x+8,y-15,q.x+20,y-3,q.x,y+9);g.fill()}
 for(let f of foes)if(f.x>camera-150&&f.x<camera+W+150)enemy(f);
 if(boss.active){if(boss.action==='windup'){const x=boss.x+boss.w/2,dir=boss.chargeDir,end=clamp(boss.x+dir*HOME_CHARGE_SPEED*HOME_CHARGE_TIME,ARENA_START+60,ARENA_END-120)+boss.w/2,len=Math.abs(end-x);g.save();g.globalAlpha=.34+Math.sin(t*17)*.12;rect(Math.min(x,end),427,len,6,'#ffe391');g.globalAlpha=.78;for(let at=44;at<len;at+=65){let xx=x+dir*at;polys([[xx-dir*8,423],[xx+dir*5,430],[xx-dir*8,437]],'#fff09a');}g.restore()}bossArt(boss);if(boss.action==='recovery'){label('RECOVERING',boss.x+boss.w/2,boss.y-52,10,'#8cf9da','center')}}
 if(boss.active&&!boss.dead){for(let x of [ARENA_START-20,ARENA_END+40]){glow(x,300,50,'#eb397b48');rect(x,100,5,338,'#ff579a60');for(let y=110;y<438;y+=26)rect(x-4,y,13,3,'#ff579a')}}
 for(let s of shots)if(worldVisible(s.x,s.y)){if(s.reflected)enemyBolt(s,true);else attackBolt(s);}
 for(let s of enemyShots)if(worldVisible(s.x,s.y))enemyBolt(s);
 drawPlayer();switchIdentity();platformDrawImpacts();for(let b of bits){if(!worldVisible(b.x,b.y,20))continue;g.globalAlpha=clamp(b.life/b.max,0,1);rect(b.x,b.y,b.s,b.s,b.col)}g.globalAlpha=1;g.restore();
 if(flash>0)rect(0,0,W,H,'rgba(255,30,92,'+flash*.6+')');
}
// Load the art before allowing the mission to begin (avoids placeholders on phones).
const artAssets=[bg,sheet,chaosFistTexture,portraitSheet,runSheet,enemySheet,bossSheet,$('storyArt'),interludeArt,platformPaintedArt,platformHostileArt];
if(artAssets.every(a=>typeof a.decode==='function')){
 const button=$('start');button.disabled=true;button.textContent='LOADING ASSETS…';
 // Prioritize key art, then decode the shared assets. A failed title file
 // never prevents launching the game.
 const titleFirst=Promise.race([titleArt.decode().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,900))]);
 titleFirst.then(()=>Promise.all(artAssets.map(a=>{activateImage(a);return a.decode()}))).then(()=>{
  if(!frames[0][0])loadAtlas();if(!runCanvas)loadRunAtlas();if(!talkPortraits[0])loadPortraits();
  if(!enemyAtlas)enemyAtlas=buildEnemyAtlas(enemySheet,true);if(!bossAtlas)bossAtlas=buildEnemyAtlas(bossSheet);
  // These original sheets are represented by complete, cleaned canvas copies
  // or derived portraits. Do not retain a duplicate decoded 6 MiB bitmap.
  for(const i of [runSheet,portraitSheet,enemySheet,bossSheet]){i.onload=null;releaseImage(i)}
  button.disabled=false;button.textContent='NEW GAME';window.allieBaseReady=true;window.dispatchEvent?.(new Event('allie-ready'))
 }).catch(error=>{console.error('Shared artwork failed',error);button.disabled=false;button.textContent='RELOAD GAME';button.onclick=()=>location.reload()})
}
let lastDrawState='',lastDrawWidth=0,nextFrame=0,lastMusicSync=-Infinity,lastMusicState='';
function loop(now){
 if(window.gameAppPaused||document.hidden){last=now;nextFrame=0;setTimeout(()=>requestAnimationFrame(loop),200);return}
 const playing=state==='play';
 if(isAndroidApp&&playing&&lastDrawState==='play'&&now+1<nextFrame){requestAnimationFrame(loop);return}
 if(isAndroidApp&&playing){const step=1000/60;nextFrame=nextFrame&&now-nextFrame<step*2?nextFrame+step:now+step}else nextFrame=0;
 const raw=Math.max(0,(now-last)/1000),dt=Math.min(.035,raw);last=now;
 if(typeof campaignTick==='function')campaignTick(Math.min(.25,raw));
 if(playing){if(exchangeGrace>0){exchangeGrace=Math.max(0,exchangeGrace-dt);const cue=exchangeGrace>.35?'READY':'GO!';if($('resumeCue').textContent!==cue)$('resumeCue').textContent=cue;if(!exchangeGrace)$('resumeCue').hidden=true}else update(dt)}
 if(typeof gameMusicSync==='function'&&(state!==lastMusicState||now-lastMusicSync>=200)){gameMusicSync();lastMusicState=state;lastMusicSync=now}
 if(state==='play'||state!==lastDrawState||W!==lastDrawWidth){draw();lastDrawState=state;lastDrawWidth=W}
 if(state==='play')requestAnimationFrame(loop);else setTimeout(()=>requestAnimationFrame(loop),state==='title'||state==='story'||state==='results'?80:20)
}
requestAnimationFrame(loop);
