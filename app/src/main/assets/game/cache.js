'use strict';
// CAChE uses a distinct movement simulation, while the existing sprites,
// combat controls, portrait exchange player and HUD remain shared.
const CACHE_END=63000,CACHE_BOSS=33000,CACHE_PURGE=26500;
const CACHE_CUT_REACH=185,CACHE_BETANY_REACH=142,CACHE_CUT_TIME=.32,CACHE_CORE_HP=36;
const CACHE_HURT_PAD_X=12,CACHE_HURT_PAD_Y=9;
const CACHE_REAPER_CYCLE=13.2;
function cacheViewEnd(){return (cache?.end??CACHE_END)+720}
function cacheRunway(){return cache.terrain.lines.find(s=>s.route==='main4'&&s.x1===CACHE_BOSS)}
const cacheBg=img('cache-bg.webp',false),cacheEnemySheet=img('cache-enemies.webp?v=16',false),cacheBossSheet=img('cache-reaper.webp?v=16',false),cacheObstacleSheet=img('cache-obstacles.webp',false);
const CACHE_OBSTACLE_FRAMES=[[244,24,409,829],[1067,447,495,399]];
// Alpha bounds measured from the original PNGs, independent of a browser's
// canvas readback support or cached Stage 1 atlas slicer.
const CACHE_ENEMY_FRAMES=[[[37,135,286,152],[365,135,346,142],[761,134,325,150],[1086,140,341,138]],[[46,402,294,206],[409,422,293,169],[744,454,304,165],[1113,408,303,197]],[[36,746,326,174],[404,740,320,183],[746,746,333,174],[1116,746,318,173]]];
const CACHE_BOSS_FRAMES=[[[56,34,535,373],[591,51,516,355],[1215,88,507,283]],[[53,463,538,392],[591,482,542,366],[1215,520,507,316]]];
const CACHE_INTERCEPTOR_SHOT=570,CACHE_REAPER_SHOT=635;
let cacheEnemyAtlas=null,cacheBossAtlas=null,cacheReady=false,cacheLoadFailed=false,cache=null;
const cacheClamp=clamp,cacheLerp=(a,b,k)=>a+(b-a)*k;
const cacheSections=[
 [0,'DATA HIGHWAY'],[8000,'FRAGMENTED MEMORY'],[16000,'CORRUPTED ARCHIVES'],[24000,'EMERGENCY PURGE'],[CACHE_BOSS,'CACHE REAPER']
];
Object.assign(STAGE_EXCHANGES,{
 cacheOpen:[[B,'Holy shit, Allie! This place is AWESOME!'],[A,'This is a high-speed temporary storage facility.'],[B,"It's a racetrack."],[A,"It's absolutely not a racetrack."],[B,'Race you.']],
 cacheRoutes:[[A,'Build up speed on the slopes. Keep your momentum through jumps and swaps.'],[B,'You take the high route. Leave the walls to me.'],[A,'My shots are too hard to aim at this speed. I can channel that energy into a blade instead.']],
 cachePurge:[[A,'The Cache is deleting everything behind us!'],[B,'Guess we better keep going, huh?']],
 cacheBoss:[[B,'OH, COME ON. THAT THING HAS TOO MANY LEGS!'],[A,"It has two core banks. Blue is mine; pink is yours. We need to break both."],[B,'So I punch the pink ones? Got it.'],[A,'When it rises, switch to me and double jump. When it dives back down, you take over. Keep running.']]
});
function cacheFixedAtlas(sheet,layout,width,height){
 if(!sheet.complete||sheet.naturalWidth!==width||sheet.naturalHeight!==height)return null;
 const frames=layout.map(row=>row.map(([x,y,w,h])=>({x,y,w,h})));
 if(frames.some(row=>row.some(f=>f.w<=0||f.h<=0||f.x+f.w>width||f.y+f.h>height)))return null;
 return{image:sheet,frames,maxW:frames.map(row=>Math.max(...row.map(f=>f.w))),maxH:frames.map(row=>Math.max(...row.map(f=>f.h)))};
}
function cacheAssetsReady(){
 const button=$('cachePractice');
 button.disabled=!window.allieBaseReady;
 button.textContent=cacheLoadFailed?'RETRY CACHE ASSETS':cacheReady?'PLAY CACHE':'LOADING CACHE…';
}
function cacheDecode(image){
 activateImage(image);
 if(typeof image.decode==='function')return image.decode();
 if(image.complete)return image.naturalWidth?Promise.resolve():Promise.reject(new Error('Missing image'));
 return new Promise((resolve,reject)=>{image.addEventListener('load',resolve,{once:true});image.addEventListener('error',reject,{once:true})});
}
let cacheAssetPromise=null;
function loadCacheAssets(){return cacheAssetPromise??=(Promise.all([cacheBg,cacheEnemySheet,cacheBossSheet,cacheObstacleSheet,interlude2Art].map(cacheDecode)).then(()=>{
 cacheEnemyAtlas=cacheFixedAtlas(cacheEnemySheet,CACHE_ENEMY_FRAMES,1448,1086);
 cacheBossAtlas=cacheFixedAtlas(cacheBossSheet,CACHE_BOSS_FRAMES,1774,887);
 cacheReady=!!(cacheBg.naturalWidth&&cacheEnemyAtlas&&cacheBossAtlas&&cacheObstacleSheet.naturalWidth);
 if(!cacheReady)throw new Error('Invalid Cache sprite sheet');
 cacheAssetsReady();return true;
}).catch(error=>{cacheReady=false;cacheLoadFailed=true;cacheAssetsReady();console.error('Cache assets did not load',error);return false}));}
function releaseCacheAssets(){if(!cacheReady)return;cacheReady=false;cacheAssetPromise=null;cache=null;cacheEnemyAtlas=cacheBossAtlas=null;[cacheBg,cacheEnemySheet,cacheBossSheet,cacheObstacleSheet,interlude2Art].forEach(releaseImage);cacheAssetsReady()}
window.addEventListener('allie-ready',cacheAssetsReady);
cacheAssetsReady();
$('cachePractice').onclick=()=>{if(cacheLoadFailed){location.reload();return}if(isTouch)fullScreen(true,false);startCache()};
$('returnTitle').onclick=cacheTitle;
function cacheTitle(){
 stageLoadRequest++;
 campaignCloseMenus();campaignHideRank();resetExchangeTiming();state='title';activeStage=1;cache=null;clearCombatInput();story=null;exchange=null;
 document.documentElement.classList.remove('cachemode','storymode','memorymode','signalmode','coremode');
 // Returning to the menu frees the previous encounter's decoded art.
 releaseCacheAssets();releaseMemoryAssets();releaseSignalAssets();releaseCoreAssets();
 for(const id of ['dialog','hud','touch','speech','hint','stageReveal','storyScene','exchangeOverlay','bossHud','returnTitle'])$(id).hidden=true;
 $('title').hidden=false;$('hud').inert=false;
}
function cacheLine(x1,y1,x2,y2,route,kind='main'){
 return{x1,y1,x2,y2,route,kind,grade:(y2-y1)/(x2-x1)};
}
function cacheTerrain(){
 const lines=[],gapList=[],pads=[],warnings=[];
 function route(id,points,kind='main'){for(let i=1;i<points.length;i++)lines.push(cacheLine(...points[i-1],...points[i],id,kind))}
 // Four varied, connected courses rather than randomly placed platforms.
 const courses=[
 [[-180,410],[900,410],[1800,330],[2700,445],[3650,445],[4250,348],[4730,348]],
 [[5030,382],[5600,435],[6400,328],[7150,410],[8000,410],[8650,410],[9350,288],[10300,414],[11200,414],[12000,335],[12380,335]],
 [[12720,392],[13350,430],[14250,315],[15150,410],[16000,410],[16800,410],[17550,320],[18500,448],[19400,448],[20300,326],[20900,326]],
 [[21260,384],[21850,448],[22700,318],[23500,410],[24000,410],[24900,332],[25800,442],[27000,442],[27800,337],[28220,337]],
 [[28550,384],[29200,438],[30000,325],[30800,420],[31700,410],[33000,410],[CACHE_END+950,410]]
 ];
 courses.forEach((pts,i)=>route('main'+i,pts));
 for(let i=0;i<courses.length-1;i++){
  const [a,ya]=courses[i].at(-1),[b,yb]=courses[i+1][0];gapList.push([a,b]);
  // A lower emergency path for slower jumps, merging into the following road.
  const merge=courses[i+1][1];
  route('catch'+i,[[a+30,476],[b+65,476],[merge[0],merge[1]]],'lower');
  warnings.push({x:a-270,text:'GAP / JUMP',y:ya-112});
 }
 // Allie's upper shortcuts provide boost pads and bypass heavy blockers.
 // Side paths have short linked ledges; the ground route is always available.
 for(let i=0;i<4;i++){
  const x=[1560,9220,17400,25100][i],prefix='high'+i;
  route(prefix+'a',[[x,230],[x+360,212],[x+690,216]],'upper');
  route(prefix+'b',[[x+875,213],[x+1240,205],[x+1550,218]],'upper');
  route(prefix+'c',[[x+1750,225],[x+2050,232],[x+2440,322]],'upper');
  pads.push({x:x+1170,w:120,route:prefix+'b',used:0});
 }
 for(const x of [1230,3050,5960,8130,10800,13700,16400,18900,22200,24480,26850,29440,32200,34450,37300,40150,43000,45850,48700,51550,54400,57250,60100])pads.push({x,w:146,route:null,used:0});
 for(const x of [8000,16000,24000,33000])warnings.push({x:x+80,text:cacheSections.find(q=>q[0]===x)?.[1]||'',y:255});
 return {lines,gapList,pads,warnings};
}
function cacheY(s,x){return s.y1+(x-s.x1)*s.grade}
function cacheSurfaces(x){return cache.terrain.lines.filter(s=>x>=s.x1-.01&&x<=s.x2+.01)}
function cacheMainY(x){const lines=cacheSurfaces(x);const main=lines.find(s=>s.kind==='main')||lines.find(s=>s.kind==='lower');return main?cacheY(main,x):420}
function cacheMainSurface(x){const lines=cacheSurfaces(x);return lines.find(s=>s.kind==='main')||lines.find(s=>s.kind==='lower')}
function cacheFoe(x,kind){
 const dims={leech:[78,36,1],interceptor:[69,42,1],blocker:[88,62,1],wall:[38,92,2],packet:[42,44,1]}[kind];
 const [w,h,hp]=dims,base=cacheMainY(x+w/2)-h-(kind==='interceptor'?120:0);
 return{x,y:base,w,h,hp,max:hp,kind,home:x,base,dir:-1,dead:false,hit:0,phase:rnd(0,6),stride:rnd(0,4),fire:rnd(1,2.5),knock:0,minX:x-120,maxX:x+120,wind:0,charged:false};
}
function cacheFoes(){
 const list=[];
 const types=['leech','packet','interceptor','blocker','leech','wall','interceptor','blocker','packet','wall'];
 // Fixed placements, enough lead time between threats for high-speed decisions.
 for(let i=0;i<4;i++){
  const offset=i*8000;
  [1060,2050,2930,3590,4290,5900,6550,7060,7520].forEach((x,j)=>{
   const wx=offset+x;if(wx>=CACHE_BOSS-600)return;
   const surface=cacheMainSurface(wx+50);
   if(surface&&surface.kind==='main'&&Math.abs(surface.grade)<.22)list.push(cacheFoe(wx,types[(j+i*2)%types.length]));
  });
 }
 // Mandatory-looking obstacles remain jumpable, so either girl can finish.
 for(const x of [5750,7190,11400,14500,19100,23100,25600,30200]){
  if(cacheMainSurface(x))list.push(cacheFoe(x,'wall'));
 }
 // Keep the Reaper chase free of unrelated foes and blocking walls.
 return list.sort((a,b)=>a.x-b.x);
}
function cacheFreshBoss(){
 return {x:0,y:0,w:112,h:106,hp:CACHE_CORE_HP*2,max:CACHE_CORE_HP*2,channelHp:[CACHE_CORE_HP,CACHE_CORE_HP],channel:null,dead:false,active:false,kind:'reaper',hit:0,phase:0,action:'chase',actionTime:0,rel:350,altitude:168,cores:[],fire:1.1,groundClock:1.45,groundCount:0,dir:1,exposed:false};
}
function cacheResetCamera(){
 clearSwapSignal();zoom=dynamicCamera?1.02:1;camera=clamp(p.x-W*.29/zoom,0,Math.max(0,cacheViewEnd()-W/zoom));cameraY=0;shake=0;flash=0;zoomPulse=0;impactCam=null;
}
function startCache(){
 if(!cacheReady){cacheTitle();screenNote(cacheLoadFailed?'Cache artwork could not load. Tap RETRY CACHE ASSETS.':'Loading Cache artwork…');if(!cacheLoadFailed){const ticket=stageLoadRequest;loadCacheAssets().then(ok=>{if(ticket!==stageLoadRequest||state!=='title')return;if(ok)startCache();else screenNote('Cache artwork could not load. Tap the stage again to retry.')})};return}
 campaignBeginStage(2);resetExchangeTiming();activeStage=2;document.documentElement.classList.add('cachemode');document.documentElement.classList.remove('storymode','memorymode','signalmode','coremode');
 state='play';story=null;exchange=null;exchangeQueue=[];exchangeSeen=new Set();chatterQueue=[];chatterSeen=new Set();dialogue=null;flags={};held={};edge={};best=0;
 cache={terrain:cacheTerrain(),bursts:[],groundHazards:[],end:CACHE_END,elapsed:0,penalty:0,falls:0,boost:0,groundRoute:'main0',purgeX:null,section:0,sectionFlash:0,bossTriggered:false,bossApproach:false,bossBriefed:false,finishTimer:null};
 p={x:100,y:410-78,w:32,h:78,vx:0,vy:0,facing:1,char:0,hp:6,energy:100,dry:0,ground:true,air:0,airdash:false,dash:0,dashCd:0,attack:0,inv:0,hurtBlink:0,swap:0,combo:0,comboT:0,run:0,checkpoint:100,coyote:0,buffer:0,specialCd:[0,0],special:null};
 platforms=[];gates=[];foes=cacheFoes();boss=cacheFreshBoss();shots=[];enemyShots=[];bits=[];
 checkpoints=[{x:8000,active:false},{x:16000,active:false},{x:24000,active:false},{x:33000,active:false}];pickups=[{x:6800,used:false},{x:14800,used:false},{x:22200,used:false},{x:31100,used:false},{x:37100,used:false}];
 cacheResetCamera();$('title').hidden=true;$('storyScene').hidden=true;$('dialog').hidden=true;$('exchangeOverlay').hidden=true;$('returnTitle').hidden=true;$('hud').hidden=false;$('hud').inert=false;$('touch').hidden=!isTouch;$('speech').hidden=true;$('bossHud').hidden=true;$('hint').hidden=true;$('postCounts').hidden=true;$('cacheStats').hidden=false;
 $('stageNumber').textContent='STAGE 02';$('stageTitle').textContent='CACHE';$('bossName').textContent='CACHE REAPER';
 showStageReveal();hud();cacheHud();last=performance.now();beep(380,.32,'triangle',.055,780);
}
function cacheTimeString(seconds){const n=Math.floor(seconds);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
function cacheHud(){
 const v=Math.round(Math.abs(p.vx)),speed=String(v),clock=cacheTimeString(cache.elapsed+cache.penalty),fill=Math.round(clamp(v/1050,0,1)*100)+'%';if($('cacheSpeed').textContent!==speed)$('cacheSpeed').textContent=speed;if($('cacheTime').textContent!==clock)$('cacheTime').textContent=clock;if($('velocityFill').style.width!==fill)$('velocityFill').style.width=fill;progressHud(best/cache.end*100);energyHud();specialHud();
}
function cacheDamageEffect(){
 shake=7;flash=.15;p.inv=1.1;p.hurtBlink=.52;particle(p.x+p.w/2,p.y+38,'#ff6e82',14,210);damageSound();hud();
}
function cacheHurt(amount=1,dir=0,force=false){
 if(state!=='play'||cache.finishTimer!==null||(!force&&(p.inv>0||p.special?.kind==='shield')))return;
 campaignDamage(amount);p.hp=Math.max(0,p.hp-amount);cacheDamageEffect();
 if(!force){p.vx*=.32;p.vy=-220;p.ground=false;p.dash=0;cache.boost=0}
 if(p.hp<=0){state='dead';modal('SIGNAL LOST','CONNECTION LOST','Return to the last Cache checkpoint.','RECONNECT','death');$('returnTitle').hidden=false}
}
function cacheResetAtCheckpoint(full=false){
 p.x=p.checkpoint;p.y=cacheMainY(p.x+p.w/2)-p.h;p.vx=0;p.vy=0;p.ground=true;p.air=0;p.airdash=false;p.inv=1.5;p.hurtBlink=0;p.dash=0;p.dashCd=0;p.attack=0;p.cacheCut=null;p.special=null;p.buffer=0;p.coyote=0;p.energy=100;
 if(full){p.hp=6;p.specialCd=[0,0];cache.penalty+=8}
 cache.groundRoute=cacheMainSurface(p.x+p.w/2)?.route||'main0';cache.boost=0;shots=[];enemyShots=[];bits=[];cache.bursts=[];cache.groundHazards=[];clearCombatInput();
 if(p.checkpoint>=24000&&p.checkpoint<CACHE_BOSS)cache.purgeX=p.x-1400;else cache.purgeX=null;
 if(boss.active&&!boss.dead){const remaining=boss.hp,channels=boss.channelHp.slice();boss=cacheFreshBoss();if(p.checkpoint>=CACHE_BOSS){boss.hp=remaining;boss.channelHp=channels}foes=foes.filter(f=>f.kind!=='core');cache.bossTriggered=false;$('bossHud').hidden=true}
 dialogue=null;chatterQueue=[];$('speech').hidden=true;cacheResetCamera();hud();cacheHud();
}
function cacheRespawn(){cacheResetAtCheckpoint(true);$('returnTitle').hidden=true;resume()}
function cacheFall(){
 cache.falls++;cache.penalty+=3;cacheHurt(1,0,true);
 if(state==='play'){cacheResetAtCheckpoint(false);chatterOnce('cacheFall',[[B,'We absolutely never speak of that.']])}
}
function cacheHitEnemy(f,dmg,dir,contact){
 if(f.dead||f.hit>0)return false;
 if(f.kind==='wall'&&p.char===0&&!contact?.reflected){particle(f.x+f.w/2,f.y+f.h/2,'#ffbd69',7,110);return false}
 if(f.kind==='core'||f===boss){
  if(!boss.active||boss.dead)return false;
  // Distinct polarity banks: blue high cores respond to Allie, pink low
  // cores require Betany. Reflected shots always originate with Allie.
  const channel=boss.channel,attacker=contact?.reflected?0:p.char;
  if(!boss.exposed||channel===null||attacker!==channel||boss.channelHp[channel]<=0){
   if(!f.blockFx||f.blockFx<boss.phase){particle(f.x+f.w/2,f.y+f.h/2,'#b6a1dc',7,110);f.blockFx=boss.phase+.24}
   return false
  }
  if(boss.hit>0)return false;
  boss.channelHp[channel]=Math.max(0,boss.channelHp[channel]-dmg*(f.kind==='core'?3:2));
  boss.hp=boss.channelHp[0]+boss.channelHp[1];boss.hit=.14;f.hit=.14;
  const hitColor=channel?'#ff83d0':'#87e8ff';particle(f.x+f.w/2,f.y+f.h/2,hitColor,18,200);impactSound(true);
  if(!boss.channelHp[channel]){cacheGlitchBurst(f,hitColor,true);beep(280,.19,'triangle',.04,780)}
  cacheBossHud();
  if(boss.hp<=0){boss.dead=true;boss.active=false;cache.end=Math.max(CACHE_BOSS+8000,p.x+2400);cacheRunway().x2=cache.end+950;boss.cores.forEach(q=>q.dead=true);enemyShots=[];cache.groundHazards=[];shake=14;particle(boss.x+boss.w/2,boss.y+boss.h/2,'#ffb347',75,350);beep(180,.4,'triangle',.065,520);$('bossHud').hidden=true;chatterOnce('cacheBossDead',[[B,'THAT was a very large bug.'],[A,'The exit is just ahead!']])}
  return true;
 }
 f.hp-=dmg;f.hit=.16;particle(f.x+f.w/2,f.y+f.h/2,p.char?'#ff65c2':'#69c6ff',10,180);
 impactSound(f.kind==='wall'||dmg>=4);
 if(f.hp<=0){f.dead=true;cacheGlitchBurst(f,p.char?'#ff66ba':'#63d8ff')}
 return true;
}
// A short world-space data rupture, distinct from the normal impact flash.
function cacheGlitchBurst(f,accent,big=false){
 const x=f.x+f.w/2,y=f.y+f.h/2,size=Math.max(38,Math.min(75,f.w*.76));
 cache.bursts.push({x,y,age:0,duration:big?.72:.60,size:big?size*1.5:size,accent,seed:rnd(0,1000)});
 if(cache.bursts.length>24)cache.bursts.shift();
 particle(x,y,'#ffc674',big?40:28,385);particle(x,y,accent,big?38:28,440);particle(x,y,'#e9fcff',big?22:14,335);
 shake=Math.max(shake,big?4:1.5);
}
function cacheBurstArt(b){
 const k=clamp(b.age/b.duration,0,1),a=1-k,rad=b.size*(.5+1.5*k);
 const snap=Math.floor(b.age*45),seed=b.seed;
 g.save();g.translate(b.x,b.y);g.globalAlpha=a;
 glow(0,0,rad*1.42,b.accent+'72');
 // Hot white center and offset chromatic bands break apart into pixel shards.
 if(k<.38){
  g.globalAlpha=(1-k/.38)*.98;
  polys([[0,-b.size], [b.size*.24,-b.size*.22],[b.size*1.05,0],[b.size*.24,b.size*.2],[0,b.size],[-b.size*.23,b.size*.2],[-b.size*.92,0],[-b.size*.22,-b.size*.2]],'#fff5e3');
  g.globalAlpha=a;
 }
 g.shadowColor=b.accent;g.shadowBlur=14;
 for(let i=0;i<10;i++){
  const theta=i*Math.PI/5+seed*.03;
  g.beginPath();g.arc(0,0,rad+Math.sin(seed+i*2)*5,theta,theta+.39);
  g.strokeStyle=i%2?b.accent:'#ffd08f';g.lineWidth=2+4*a;g.stroke();
 }
 g.shadowBlur=0;
 for(let i=0;i<24;i++){
  const theta=i*2.399+seed*.1,dist=rad*(.55+(i%5)*.17),xx=Math.cos(theta)*dist,yy=Math.sin(theta)*dist;
  const dx=Math.sin(snap*3.1+i*8+seed)*7,w=(10+i%4*8)*(.65+a),h=2+i%4;
  rect(xx+dx,yy,w,h,i%3===0?'#fff2cb':i%3===1?b.accent:'#f16cf4');
  if(i%3===0)rect(xx+dx-10,yy+4,w*.8,2,'#599dff');
 }
 g.restore();
}
function cacheBoost(power=180){cache.boost=.7;p.vx=Math.sign(p.vx||p.facing)*Math.min(1080,Math.abs(p.vx)+power);particle(p.x+p.w/2,p.y+p.h,'#ffd77d',13,230);beep(330,.15,'triangle',.035,920)}
function cachePhysics(dt,axis){
 const oldX=p.x+p.w/2,oldFoot=p.y+p.h,wasGround=p.ground;
 let surface=cacheSurfaces(oldX).find(s=>s.route===cache.groundRoute),max=p.char?700:805;
 // Positive grade is downhill when running right.
 if(p.ground&&surface){p.vx+=surface.grade*790*dt}
 const accel=p.char?810:570;
 if(axis){
  const reversing=Math.sign(p.vx)!==axis&&Math.abs(p.vx)>10;
  if(reversing)p.vx+=axis*1300*dt;
  else if(Math.abs(p.vx)<max)p.vx=clamp(p.vx+axis*accel*(p.ground?1:.6)*dt,-max,max);
 }else{
  const drag=(p.ground?460:130)*dt;p.vx=Math.sign(p.vx)*Math.max(0,Math.abs(p.vx)-drag);
 }
 if(p.dash>0)cache.boost=Math.max(cache.boost,.15);
 else if(Math.abs(p.vx)>max&&cache.boost<=0){
  // Character swapping never instantly clamps away stored momentum.
  p.vx=Math.sign(p.vx)*Math.max(max,Math.abs(p.vx)-120*dt);
 }
 p.vx=clamp(p.vx,-1130,1130);
 p.x=clamp(p.x+p.vx*dt,8,cache.end-42);
 const cx=p.x+p.w/2;
 const nearby=cacheSurfaces(cx);
 p.ground=false;
 // Track adhesion while grounded; no artificial free bounce down a slope.
 if(wasGround&&p.vy>=0){
  const next=nearby.find(s=>s.route===cache.groundRoute)||nearby.find(s=>Math.abs(cacheY(s,cx)-oldFoot)<18);
  if(next){
   p.ground=true;p.y=cacheY(next,cx)-p.h;p.vy=0;cache.groundRoute=next.route;
  }
 }
 if(!p.ground){
  if(p.dash<=0)p.vy=Math.min(940,p.vy+1280*dt);
  const newFoot=oldFoot+p.vy*dt;let landed=null;
  if(p.vy>=0){
   for(const s of nearby){
    const y=cacheY(s,cx),prior=cacheY(s,clamp(oldX,s.x1,s.x2));
    if(oldFoot<=prior+7&&newFoot>=y&&(!landed||y<cacheY(landed,cx)))landed=s;
   }
  }
  if(landed){p.y=cacheY(landed,cx)-p.h;p.vy=0;p.ground=true;cache.groundRoute=landed.route}
  else p.y+=p.vy*dt;
 }
 if(p.ground){p.air=0;p.airdash=false;p.coyote=.11}
 else if(p.air===0&&p.coyote<=0)p.air=1;
 if(!p.ground&&p.y>650){cacheFall();return false}
 if(p.ground&&Math.abs(p.vx)>30)p.run+=Math.min(7,Math.abs(p.vx)/58)*dt;else if(p.ground)p.run=0;
 for(const pad of cache.terrain.pads){
  pad.used=Math.max(0,pad.used-dt);
  if(!pad.used&&p.ground&&p.x+p.w>pad.x&&p.x<pad.x+pad.w&&(!pad.route||pad.route===cache.groundRoute)){pad.used=2;cacheBoost(245)}
 }
 return true;
}
function cacheCamera(dt,axis){
 const speed=Math.abs(p.vx),speedFactor=clamp(speed/900,0,1);
 const target=dynamicCamera?1.10-speedFactor*.23+switchZoom():1;
 zoom+=(target-zoom)*(1-Math.exp(-dt*4.6));
 // Lead the movement instead of chasing impact locations.
 const anchor=p.vx<-150?.68:.29;
 const lead=clamp(p.vx*.1,-70,105);
 const targetX=clamp(p.x+p.w/2-W*anchor/zoom+lead,0,Math.max(0,cacheViewEnd()-W/zoom));
 camera+=(targetX-camera)*(1-Math.exp(-dt*9));camera=clamp(camera,0,Math.max(0,cacheViewEnd()-W/zoom));
 const sy=clamp((360-(p.y+p.h/2))*zoom,-65,110)+(1-zoom)*260;
 cameraY+=(sy-cameraY)*(1-Math.exp(-dt*5));
}
function cacheUpdateFoes(dt,previousPlayer){
 for(const f of foes){
  if(f.dead||f.kind==='core')continue;
  f.hit=Math.max(0,f.hit-dt);if(Math.abs(f.x-p.x)>1450)continue;
  f.phase+=dt;f.fire-=dt;
  if(f.kind==='leech'){
   f.dir=Math.sign(p.x-f.x)||-1;f.x=clamp(f.x+f.dir*42*dt,f.home-85,f.home+85);
   f.y=cacheMainY(f.x+f.w/2)-f.h;f.stride+=dt*5;
  }else if(f.kind==='interceptor'){
   const dist=p.x-f.x;f.dir=Math.sign(dist)||-1;f.x=cacheLerp(f.x,f.home+Math.sin(f.phase*.9)*82,Math.min(1,dt*2));
   f.y=f.base+Math.sin(f.phase*2.4)*44;f.stride+=dt*8;
   if(f.fire<0&&Math.abs(dist)<650){f.fire=rnd(1.75,2.45);cacheFire(f.x+f.w/2,f.y+f.h/2,CACHE_INTERCEPTOR_SHOT,.03)}
  }else if(f.kind==='blocker'){
   const dx=p.x-f.x;f.dir=Math.sign(dx)||-1;
   if(Math.abs(dx)<350&&!f.charged)f.wind+=dt;
   if(f.wind>.65&&!f.charged){f.charged=true;f.wind=0;enemyDashSound()}
   const v=f.charged&&Math.abs(f.x-f.home)<155?145:24;
   f.x=clamp(f.x+f.dir*v*dt,f.home-155,f.home+155);f.y=cacheMainY(f.x+f.w/2)-f.h;f.stride+=dt*(f.charged?6:3);
  }
  // Enemy moves after the initial sweep; check the moved target before its body can hurt us.
  if(p.cacheCut&&p.attack>0)cacheMeleeSweep(previousPlayer,[f],false);
  if(f.dead)continue;
  if(overlap(p,f)){
   if((f.kind==='wall'||f.kind==='blocker'||f.kind==='packet')&&p.char===1&&(Math.abs(p.vx)>225||p.dash>0)){if(cacheHitEnemy(f,8,p.facing))cacheBoost(50);continue}
   if(f.kind==='wall'&&!f.dead){if(p.inv>0&&p.dash>0){p.x=f.x+f.w+2;continue}const side=p.x+p.w/2<f.x+f.w/2?-1:1;p.x=side<0?f.x-p.w:f.x+f.w;p.vx*=.06;cacheHurt(1,side);continue}
   if(f.kind==='leech'&&p.special?.kind!=='shield'&&p.inv<=0){cacheHurt(1,-p.facing);p.vx*=.4}
   else cacheHurt(1,p.x<f.x?-1:1);
  }
 }
}
function cacheFire(x,y,speed,spread=0,lead=.10){
 const aimX=p.x+p.w/2+clamp(p.vx*lead,-235,235),aimY=p.y+p.h*.48;
 const a=Math.atan2(aimY-y,aimX-x)+spread;
 enemyShots.push({x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life:2.8,seed:rnd(0,99)});
 enemyFireSound();
}
function cacheBeginBoss(){
 cache.bossTriggered=true;boss.active=true;boss.x=p.x+boss.rel;boss.y=cacheMainY(p.x)-boss.h-boss.altitude;
 boss.cores=Array.from({length:4},()=>({x:boss.x,y:boss.y,w:64,h:56,kind:'core',dead:false,hit:0,max:1,hp:1}));
 foes.push(...boss.cores);$('bossHud').hidden=false;cacheBossHud();beep(95,.4,'sawtooth',.05,55);
}
function cacheUpdateBoss(dt){
 // The whole briefing plays on the clear, flat runway before the boss
 // activation. Never enqueue it for asynchronous combat chatter.
 if(!cache.bossTriggered&&(p.x>=CACHE_BOSS||cache.bossApproach)){
  cache.bossApproach=true;cache.purgeX=null;enemyShots=[];
  if(!p.ground)return; // finish the jump first; no boss or hostile shot yet
  if(!cache.bossBriefed){
   cache.bossBriefed=true;exchangeSeen.add('cacheBoss');
   exchangeQueue=[];exchangeQueuedAt.clear();
   // Leave a stable, stationary start with the standard READY / GO cue.
   p.vx=0;p.vy=0;p.dash=0;p.attack=0;p.special=null;p.cacheCut=null;p.buffer=0;cache.boost=0;
   shots=[];dialogue=null;chatterQueue=[];clearCombatInput();cacheResetCamera();
   openPausedExchange('cacheBoss');return
  }
  cacheBeginBoss();return
 }
 if(!boss.active||boss.dead)return;
 boss.hit=Math.max(0,boss.hit-dt);boss.phase+=dt;boss.actionTime+=dt;
 for(const q of boss.cores)q.hit=Math.max(0,q.hit-dt);
 // Aerial pursuit: low pink bank, then high blue bank. A single jump
 // reaches the pink cores; the blue ones require Allie's second jump.
 let phase=boss.actionTime%CACHE_REAPER_CYCLE;
 const lowStart=2.3,lowEnd=6.0,highStart=7.0,highEnd=11.8;
 // Do not make the runner spend a full attack window on a depleted bank.
 if(!boss.channelHp[1]&&phase>=lowStart&&phase<lowEnd){boss.actionTime+=lowEnd-phase;phase=lowEnd}
 if(!boss.channelHp[0]&&phase>=lowEnd&&phase<highEnd){boss.actionTime+=highEnd-phase;phase=highEnd}
 const priorAction=boss.action;
 boss.action=phase<1.4?'chase':phase<lowStart?'lunge':phase<lowEnd?'low':phase<highStart?'rise':phase<highEnd?'high':'descend';
 if(boss.action==='lunge'&&priorAction!=='lunge')enemyDashSound();
 boss.channel=boss.action==='high'?0:boss.action==='low'?1:null;
 boss.exposed=boss.channel!==null&&boss.channelHp[boss.channel]>0;
 const targetRel=(boss.action==='chase'?355:boss.action==='lunge'?180:boss.exposed?236:300)+Math.sin(boss.phase*2.2)*20;
 const speed=boss.action==='lunge'?470:boss.action==='descend'?370:300;
 boss.rel+=clamp(targetRel-boss.rel,-speed*dt,speed*dt);
 boss.x=p.x+boss.rel;
 const ground=cacheMainY(clamp(boss.x+55,0,cache.end));
 const targetAltitude=boss.action==='lunge'?96:boss.action==='low'?139:boss.action==='rise'||boss.action==='high'?255:168;
 boss.altitude=cacheLerp(boss.altitude,targetAltitude,Math.min(1,dt*5.8));
 boss.y=ground-boss.h-boss.altitude+Math.sin(boss.phase*4)*4;
 // Threats land at fixed, clearly marked locations on the fast runway.
 boss.groundClock-=dt;
 if(boss.groundClock<=0){
  boss.groundCount++;boss.groundClock=boss.groundCount%3===0?3.05:2.42;
  const dir=Math.abs(p.vx)>80?Math.sign(p.vx):p.facing,lead=clamp(Math.abs(p.vx)*.91+150,145,1080);
  const x=clamp(p.x+p.w*.5+dir*lead,CACHE_BOSS+90,cache.end-210);
  cacheGroundHazard(x,.72,176);
  // One marked strip per firing cycle. No paired strips which force Betany
  // to attempt a second jump before landing.
  beep(155,.16,'triangle',.035,300)
 }
 if(boss.action==='lunge'&&overlap(p,boss))cacheHurt(1,p.x<boss.x?-1:1);
 for(let i=0;i<boss.cores.length;i++){
  const q=boss.cores[i];q.x=boss.x+boss.w/2-(i+1)*84-q.w/2;q.y=boss.y+34+Math.sin(boss.phase*6-i*.8)*9;q.dead=boss.dead;
 }
 cacheBossHud();
}
function cacheGroundHazard(x,tell=.72,width=176){
 const y=cacheMainY(x);
 cache.groundHazards.push({x,y,w:width,age:0,tell,life:tell+1.00,hit:false,burst:false})
}
function cacheGroundUpdate(dt,prev){
 for(const q of cache.groundHazards){
  q.age+=dt;if(q.age<q.tell||q.age>=q.life)continue;
  if(!q.burst){q.burst=true;particle(q.x,q.y-15,'#ff8b40',21,230);particle(q.x,q.y-15,'#ffd48a',9,190);enemySlamSound()}
  if(q.hit||p.inv>0||p.special?.kind==='shield')continue;
  // Feet must clear the actual raised plasma curtain; a swept test avoids
  // a missed hit or tunnelling when a runner crosses the strip at 1100 px/s.
  const box={x:q.x-q.w*.5,y:q.y-61,w:q.w,h:72};
  if(cacheSegmentBox(prev.x+p.w*.5,prev.y+p.h,p.x+p.w*.5,p.y+p.h,box,p.w*.40,0)!==null){
   q.hit=true;cacheHurt(1,Math.sign(p.x-q.x)||1)
  }
 }
 cache.groundHazards=cache.groundHazards.filter(q=>q.age<q.life)
}
function cacheGroundArt(q){
 if(!cacheVisible(q.x-q.w*.5,q.w))return;
 const lo=q.x-q.w*.5,y=q.y,live=q.age>=q.tell,charge=clamp(q.age/q.tell,0,1);
 g.save();
 if(!live){
  g.globalAlpha=.35+.24*charge;rect(lo,y-12,q.w,12,'#ff6741');g.strokeStyle='#ffce86';g.lineWidth=2;g.setLineDash([13,9]);g.beginPath();g.moveTo(lo,y-4);g.lineTo(lo+q.w,y-4);g.stroke();g.setLineDash([]);
  for(let x=lo+20;x<lo+q.w-8;x+=36)polys([[x-8,y-20],[x,y-29],[x+8,y-20]],'#ffd28d');
  g.globalAlpha=.92;label('JUMP!',q.x,y-38,15,'#ffe0ad','center')
 }else{
  const u=clamp(Math.min((q.age-q.tell)/.08,(q.life-q.age)/.18),0,1);
  const frame=platformPhase(q.x*.013,17,3),height=72;
  // Anchor flames on the original 61px collision curtain, not above the
  // runner. Every sprite spans the existing hazard width.
  const painted=platformEnemyPaint(frame,q.x,y-height*.5+4,q.w,height,u*platformPulse(q.x*.01));
  if(!painted){
   const grad=g.createLinearGradient(0,y-70,0,y);
   grad.addColorStop(0,'rgba(255,65,28,0)');grad.addColorStop(.45,'rgba(255,79,29,.34)');grad.addColorStop(1,'#fff1ad');
   g.globalAlpha=u*.92;rect(lo,y-70,q.w,72,grad)
  }
  platformGlitch(q.x,y-32,q.w,54,'#ffb44e',q.x*.02,u*.88);
  g.globalAlpha=u*.9;rect(lo,y-2,q.w,2,'#fff2af');
 }g.restore()
}
function cacheBossHud(){
 const channel=boss.channel,exposed=boss.exposed;
 const phase=exposed?(channel?'BETANY • LOW CORE':'ALLIE • HIGH CORE'):boss.action==='rise'?'ASCENDING':boss.action==='lunge'||boss.action==='descend'?'DESCENDING':'ARMORED';
 const el=$('bossHud');
 const col=exposed?(channel?'#ff70c3':'#65d6ff'):'#ffc777';
 if(el.dataset.phase!==phase){el.dataset.phase=phase;$('bossName').textContent='CACHE REAPER / '+phase;el.style.setProperty('--reaper-core',col)}
 const hpText=boss.hp+' / '+boss.max;
 if($('bossHP').textContent!==hpText){$('bossHP').textContent=hpText;$('bossBar').style.width=(boss.hp/boss.max*100)+'%'}
}
function cacheExtendRunway(){
 // The player never meets an invisible stop while a living Reaper is overhead.
 if(boss.dead||p.x<cache.end-3500)return;
 const oldEnd=cache.end;cache.end+=9000;
 cacheRunway().x2=cache.end+950;
 for(let x=oldEnd+600;x<cache.end-500;x+=2850)cache.terrain.pads.push({x,w:146,route:null,used:0});
}
// Only the damage receiver grows. Contact damage keeps the original body
// rectangle, as do barriers and the Reaper's carefully placed core targets.
function cacheDamageBox(f){
 if(!['leech','interceptor','blocker'].includes(f.kind))return f;
 return{x:f.x-CACHE_HURT_PAD_X,y:f.y-CACHE_HURT_PAD_Y,w:f.w+2*CACHE_HURT_PAD_X,h:f.h+2*CACHE_HURT_PAD_Y}
}
function cacheAllieAttack(){
 if(p.attack>0||p.special)return;
 p.attack=CACHE_CUT_TIME;p.cacheCut={char:0,face:p.facing,damage:2,hits:new Set()};
 const x=p.x+p.w/2+p.facing*102,y=p.y+38;
 particle(x,y,'#2694ff',14,190);particle(x,y,'#aef6ff',7,220);
 heroSound(0);
 cacheMeleeSweep({x:p.x,y:p.y});
}
function cacheBetanyAttack(){
 if(p.attack>0||p.special)return;
 p.attack=.29;p.combo=p.comboT>0?(p.combo+1)%3:0;p.comboT=.65;
 p.cacheCut={char:1,face:p.facing,damage:p.combo===2?4:2,hits:new Set()};
 const x=p.x+p.w/2;
 particle(x+p.facing*92,p.y+35,'#ff319d',14,210);particle(x+p.facing*105,p.y+35,'#ffd0eb',7,240);
 heroSound(1,p.combo===2?1.16:1);
 cacheMeleeSweep({x:p.x,y:p.y});
}
function cacheMeleeSweep(previous={x:p.x,y:p.y},targets=[...foes,boss],clearShots=true){
 const cut=p.cacheCut;
 if(!cut||p.char!==cut.char||p.special||p.attack<=.035)return;
 // Both attacks remain active as the runner crosses the frame. Each swing
 // can hit each enemy once (and the shared boss pool once) at any speed.
 const reach=cut.char?CACHE_BETANY_REACH:CACHE_CUT_REACH;
 const up=cut.char?12:25,down=cut.char?14:18;
 const a={x:cut.face>0?previous.x+5:previous.x-reach,y:previous.y-up,w:p.w+reach,h:p.h+up+down};
 const b={x:cut.face>0?p.x+5:p.x-reach,y:p.y-up,w:a.w,h:a.h};
 const strikeArea={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:a.w+Math.abs(b.x-a.x),h:a.h+Math.abs(b.y-a.y)};
 for(const f of targets){
  if(f.dead||(f===boss&&!boss.active)||cut.hits.has(f)||((f===boss||f.kind==='core')&&cut.hits.has(boss))||!overlap(strikeArea,cacheDamageBox(f)))continue;
  if(f.kind==='wall'&&!cut.char){cacheHitEnemy(f,cut.damage,cut.face);cut.hits.add(f);continue}
  if(cacheHitEnemy(f,cut.damage,cut.face)){
   cut.hits.add(f);if(f.kind==='core')cut.hits.add(boss);
   particle(f.x+f.w/2,f.y+f.h/2,cut.char?'#ffd5ed':'#b9f7ff',7,210);
  }
 }
 if(clearShots&&cut.char)for(const s of enemyShots){
  if(s.life>0&&overlap(strikeArea,{x:s.x-8,y:s.y-8,w:16,h:16})){s.life=0;particle(s.x,s.y,colors[1],9,160)}
 }
}
function cacheAllieSlash(x,y,face){
 const remaining=p.attack,progress=clamp(1-remaining/CACHE_CUT_TIME,0,1),alpha=clamp(remaining/.19,0,1);
 const start=-1.40+progress*.32,end=1.23+progress*.23;
 const cx=27,rx=142,ry=65;
 g.save();g.translate(x,y);g.scale(face*1.19,1);g.globalAlpha=alpha;
 glow(91,0,100,'#187fff55');g.shadowColor='#269dff';g.shadowBlur=17;
 for(const [width,color] of [[20,'#1c49db'],[12,'#268fff'],[6,'#68e4ff'],[2.6,'#ecfcff']]){
  g.beginPath();g.ellipse(cx,0,rx,ry,-.035,start,end);g.strokeStyle=color;g.lineWidth=width;g.stroke();
 }
 g.shadowBlur=0;
 const snap=Math.floor(t*46);
 for(let i=0;i<18;i++){
  const a=start+(end-start)*i/17,xx=cx+Math.cos(a)*(rx+Math.sin(i*3.6+snap)*8),yy=Math.sin(a)*ry;
  rect(xx-5,yy,6+i%4*5,2+i%3,i%3?'#70cfff':'#dcfaff');
  if(i%3===0)rect(xx-23,yy+5,18,2,'#526aff');
 }
 polys([[35,-5],[119,-11],[167,0],[123,6],[64,4]],'#a9eaff9a');
 g.restore();
}
// Swept collision prevents fast bullets tunnelling through a running player
// or an exposed core at a lower mobile frame rate.
function cacheSegmentBox(x0,y0,x1,y1,box,padX,padY){
 let near=0,far=1;
 for(const [start,delta,min,max] of [[x0,x1-x0,box.x-padX,box.x+box.w+padX],[y0,y1-y0,box.y-padY,box.y+box.h+padY]]){
  if(Math.abs(delta)<1e-8){if(start<min||start>max)return null;continue}
  let a=(min-start)/delta,b=(max-start)/delta;if(a>b)[a,b]=[b,a];
  near=Math.max(near,a);far=Math.min(far,b);if(near>far)return null;
 }
 return near;
}
function cacheUpdateShots(dt,previousPlayer={x:p.x,y:p.y}){
 for(const s of shots){
  const x0=s.x,y0=s.y;s.x+=s.vx*dt;s.y+=(s.vy||0)*dt;s.life-=dt;s.age+=dt;
  if(s.life<=0)continue;
  const hits=[];
  for(const f of [...foes,boss])if(!f.dead&&(f!==boss||boss.active)){
   const u=cacheSegmentBox(x0,y0,s.x,s.y,cacheDamageBox(f),10,7);if(u!==null)hits.push([u,f]);
  }
  hits.sort((a,b)=>a[0]-b[0]);
  for(const [u,f] of hits){
   const contact={x:cacheLerp(x0,s.x,u),y:cacheLerp(y0,s.y,u),reflected:!!s.reflected};
   if(cacheHitEnemy(f,s.reflected?2:1,Math.sign(s.vx),contact)){s.life=0;break}
   if(f.kind==='wall'||f===boss||f.kind==='core'){s.life=0;break}
  }
 }
 shots=shots.filter(s=>s.life>0);
 for(const s of enemyShots){
  // Translate the start into the player's current coordinate frame.
  const x0=s.x+(p.x-previousPlayer.x),y0=s.y+(p.y-previousPlayer.y);
  s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;
  if(s.life<=0)continue;
  if(p.special?.kind==='shield'){
   const cx=p.x+p.w/2,cy=p.y+p.h*.5,dx=s.x-x0,dy=s.y-y0;
   const u=clamp(((cx-x0)*dx+(cy-y0)*dy)/(dx*dx+dy*dy||1),0,1);
   const rx=x0+dx*u,ry=y0+dy*u;
   if(Math.hypot(rx-cx,ry-cy)<=SHIELD_RADIUS+7){
    s.x=rx;s.y=ry;if(reflectShot(s))continue;
   }
  }
  const u=cacheSegmentBox(x0,y0,s.x,s.y,p,8,8);
  if(u!==null){s.life=0;cacheHurt(1,cacheLerp(x0,s.x,u)>p.x+p.w/2?-1:1)}
 }
 enemyShots=enemyShots.filter(s=>s.life>0);
}
function cacheComplete(){
 campaignFinish(()=>beginStory(INTERLUDE_02,startMemory));
}
function cacheUpdate(dt){
 if(state!=='play'||!cache)return;
 t+=dt;
 if(cache.finishTimer!==null){cache.finishTimer-=dt;if(cache.finishTimer<=0)cacheComplete();return}
 if(stageRevealTime>0){
  // Do not call Home Screen's stage-opening trigger.
  stageRevealTime=Math.max(0,stageRevealTime-dt);
  const v=stageRevealTime,n=clamp(Math.min((2.7-v)/.2,v/.62),0,1);
  $('stageReveal').style.opacity=n;$('stageReveal').style.transform='translate(-50%,-50%) scale('+(.97+.03*n)+')';
  if(v<=0){$('stageReveal').hidden=true;queueExchange('cacheOpen');queueExchange('cacheRoutes');startQueuedExchange()}
  return;
 }
 if(startQueuedExchange())return;
 cache.elapsed+=dt;cache.boost=Math.max(0,cache.boost-dt);cache.sectionFlash=Math.max(0,cache.sectionFlash-dt);
 if(dialogue){dialogue.time-=dt;if(dialogue.time<=0){dialogue=null;if(chatterQueue.length)displayChatter(chatterQueue.shift());else $('speech').hidden=true}}
 for(const k of ['attack','dashCd','dash','inv','swap','comboT','buffer','dry','hurtBlink'])p[k]=Math.max(0,p[k]-dt);
 p.coyote=p.ground?.11:Math.max(0,p.coyote-dt);p.energy=Math.min(100,p.energy+(ENERGY_REGEN+4)*dt);p.specialCd=p.specialCd.map(cd=>Math.max(0,cd-dt));
 if(edgeKey('switch'))switchHero()
 let axis=(held.right?1:0)-(held.left?1:0);if(axis&&p.special?.kind!=='fist')p.facing=axis;
 if(edgeKey('jump'))p.buffer=.15;
 if(p.buffer>0&&(p.ground||p.coyote>0||(!p.char&&p.air<2))){
  const ground=p.ground||p.coyote>0;
  p.vy=ground?(p.char?-555:-640):-490;p.air=ground?1:2;p.ground=false;p.coyote=0;p.buffer=0;p.dash=0;
  particle(p.x+p.w/2,p.y+p.h,colors[p.char],7,150);beep(280,.10,'triangle',.028,550);
 }
 if(edgeKey('dash')&&p.dashCd<=0&&(p.ground||!p.airdash)){
  p.dash=.18;p.dashCd=.64;p.airdash=!p.ground;if(!p.ground)p.vy=0;
  p.vx=p.facing*Math.min(1100,Math.max(Math.abs(p.vx)+(p.char?350:240),p.char?770:720));
  cache.boost=.8;p.inv=Math.max(p.inv,.22);particle(p.x+p.w/2,p.y+40,colors[p.char],15,220);
  dashSound();
 }
 if(edgeKey('special'))trySpecial();
 if(held.attack||edgeKey('attack')){delete edge.attack;tryAttack()}
 const previousPlayer={x:p.x,y:p.y};
 cacheExtendRunway();
 if(!cachePhysics(dt,axis)||state!=='play'){cacheHud();return}
 // Checkpoint recovery + section transitions.
 best=Math.max(best,p.x);
 for(const cp of checkpoints)if(!cp.active&&p.x>=cp.x){cp.active=true;p.checkpoint=cp.x+20;p.hp=6;p.energy=100;particle(cp.x,cacheMainY(cp.x)-35,'#adffdf',22,180);hud();beep(560,.22,'triangle',.04,980)}
 const section=cacheSections.findLastIndex(q=>p.x>=q[0]);if(section>cache.section){cache.section=section;cache.sectionFlash=2.25}
 if(p.x>CACHE_PURGE&&p.x<CACHE_BOSS&&!boss.active&&!cache.bossApproach){
  if(cache.purgeX===null){cache.purgeX=p.x-1500;chatterOnce('cachePurge',STAGE_EXCHANGES.cachePurge)}
  cache.purgeX=Math.min(p.x-60,cache.purgeX+430*dt);
  if(p.x-cache.purgeX<95&&p.inv<=0){cacheHurt(1,1,true);if(state==='play'){p.vx=Math.max(p.vx,450);cache.purgeX=p.x-650}}
 }else if(p.x>=CACHE_BOSS)cache.purgeX=null;
 // Trigger the clean runway briefing before regular enemy updates.
 if(!cache.bossTriggered&&(p.x>=CACHE_BOSS||cache.bossApproach)){
  cacheUpdateBoss(dt);if(state!=='play')return;
  if(!boss.active){cacheHud();cacheCamera(dt,axis);return}
 }else{
  cacheMeleeSweep(previousPlayer);
  cacheUpdateFoes(dt,previousPlayer);if(state!=='play')return;
  cacheUpdateBoss(dt);
 }
 if(state!=='play'||startQueuedExchange())return;
 cacheGroundUpdate(dt,previousPlayer);if(state!=='play')return;
 cacheMeleeSweep(previousPlayer);
 updateSpecial(dt);cacheUpdateShots(dt,previousPlayer);if(state!=='play')return;
 for(const q of pickups)if(!q.used&&Math.abs(p.x-q.x)<32&&Math.abs(p.y+p.h*.55-(cacheMainY(q.x)-45))<60&&p.hp<6){q.used=true;p.hp++;hud();beep(600,.15,'sine',.04,960)}
 const nextGap=cache.terrain.gapList.find(([x,y])=>p.x>x-560&&p.x<y+30);
 let hint='';if(boss.active)hint=boss.exposed?(boss.channel===1?'BETANY • JUMP + ATTACK':'ALLIE • DOUBLE JUMP + ATTACK'):boss.action==='rise'?'REAPER RISING • SWITCH TO ALLIE':boss.action==='descend'?'REAPER DESCENDING • SWITCH TO BETANY':boss.action==='lunge'?'REAPER DIVING • STAY LOW':'KEEP RUNNING • DODGE THE FIRE';
 if(boss.active&&cache.groundHazards.some(q=>!q.hit&&Math.abs(q.x-p.x)<1050&&q.age<q.tell))hint='GROUND SURGE INCOMING • JUMP THE MARKED STRIP';
 else if(!boss.active&&nextGap)hint='GAP AHEAD • JUMP';
 else if(!boss.active&&p.x<900)hint='HOLD RIGHT TO BUILD SPEED • DASH TO BOOST';
 else if(p.x<CACHE_BOSS&&foes.some(f=>!f.dead&&f.kind==='wall'&&f.x>p.x&&f.x-p.x<370))hint='BETANY • SMASH THE PINK BARRICADE';
 else if(p.x<CACHE_BOSS&&foes.some(f=>!f.dead&&f.kind==='packet'&&f.x>p.x&&f.x-p.x<290))hint='BREAK THE DATA PACKET • ATTACK';
 else if(!boss.active&&purgeWarning())hint='PURGE INCOMING • KEEP MOVING';
 else if(boss.dead&&p.x>=CACHE_BOSS)hint='RACE TO THE CACHE EXIT';
 showHint(hint);
 for(const b of bits){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=240*dt;b.life-=dt}bits=bits.filter(b=>b.life>0);
 for(const burst of cache.bursts)burst.age+=dt;cache.bursts=cache.bursts.filter(b=>b.age<b.duration);
 cacheHud();cacheCamera(dt,axis);shake=Math.max(0,shake-dt*45);flash=Math.max(0,flash-dt);
 if(p.x>=cache.end-90&&boss.dead){cache.finishTimer=.6;shots=[];enemyShots=[];p.vx=0;clearCombatInput();$('touch').hidden=true;beep(580,.35,'triangle',.05,1080)}
}
function purgeWarning(){return cache.purgeX!==null&&p.x-cache.purgeX<520}
// Cache rendering: the painted distant banks scroll much more slowly than
// the separate track and closer amber packet streaks.
function cacheBackdrop(){
 const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#271942');gr.addColorStop(1,'#100c22');rect(0,0,W,H,gr);
 if(cacheBg.naturalWidth){
  const h=H*1.1,scale=Math.max(h/cacheBg.naturalHeight,W/cacheBg.naturalWidth),w=cacheBg.naturalWidth*scale;
  const offset=clamp(camera/(CACHE_END-W),0,1)*(w-W);
  g.drawImage(cacheBg,-offset,(H-cacheBg.naturalHeight*scale)*.45,w,cacheBg.naturalHeight*scale);
 }
 const fog=g.createLinearGradient(0,0,0,H);fog.addColorStop(0,'#160d2c22');fog.addColorStop(.4,'#160d2c00');fog.addColorStop(1,'#0c071f99');rect(0,0,W,H,fog);
 // Three distinct parallax rates, no impact zoom: preserve reading distance.
 const speed=Math.abs(p.vx);
 g.save();for(let i=0;i<34;i++){
  const rate=[.14,.36,.63][i%3],x=((i*281-camera*rate+t*(i%4+1)*15)%(W+180)+W+180)%(W+180)-90,y=60+(i*91)%410;
  g.globalAlpha=.15+(i%3)*.055;rect(x,y,8+(i%4)*12+speed*.035,2,i%5?'#ffd17f':'#c5fafe');
 }g.restore();
 if(speed>680){
  const alpha=clamp((speed-680)/1000,.0,.20);
  g.save();g.globalAlpha=alpha;
  for(let i=0;i<12;i++){const x=((i*173-t*(420+i%3*160))%(W+200)+W+200)%(W+200)-100,y=(i*71)%H;rect(x,y,48+i%4*18,2,'#ffcf89')}g.restore();
 }
}
function cacheVisible(x,w=0){return x+w>=camera-230&&x<=camera+W/zoom+230}
function cacheRoad(s){
 if(!cacheVisible(s.x1,s.x2-s.x1))return;
 const a=s.x1,b=s.x2,y=s.y1,z=s.y2,upper=s.kind==='upper',low=s.kind==='lower',thick=upper?23:low?29:55;
 const edge=upper?'#8fffea':low?'#f98ab9':'#ffc16b';
 const grad=g.createLinearGradient(0,Math.min(y,z),0,Math.max(y,z)+thick);grad.addColorStop(0,'#413456');grad.addColorStop(.55,'#201831');grad.addColorStop(1,'#110b22');
 polys([[a,y],[b,z],[b,z+thick],[a,y+thick]],grad,'#231c3d',1.2);
 polys([[a,y],[b,z],[b,z+7],[a,y+7]],'#413851');
 g.save();g.shadowColor=edge;g.shadowBlur=10;g.strokeStyle=edge;g.lineWidth=3.5;g.beginPath();g.moveTo(a,y+.5);g.lineTo(b,z+.5);g.stroke();g.shadowBlur=0;
 g.strokeStyle='#fff0c3';g.lineWidth=1;g.beginPath();g.moveTo(a,y);g.lineTo(b,z);g.stroke();
 g.strokeStyle='#a86b88';g.lineWidth=1.5;g.beginPath();g.moveTo(a,y+thick-6);g.lineTo(b,z+thick-6);g.stroke();g.restore();
 const start=Math.max(a,Math.floor((camera-90)/126)*126);
 for(let x=start;x<b-18&&x<camera+W/zoom+100;x+=126){
  if(x<a+6)continue;
  const yy=cacheY(s,x),xx=Math.min(b,x+89),zz=cacheY(s,xx);
  polys([[x,yy+14],[xx,zz+14],[xx,zz+thick-11],[x,yy+thick-11]],'#191126','#4e3d6c',1.1);
  const len=Math.min(25,xx-x-8);if(len>0){g.save();g.translate(x+7,yy+18);g.rotate(Math.atan(s.grade));rect(0,0,len,3,upper?'#66cfbf':'#cb728d');rect(35,0,7,2,'#c2a5ed');g.restore()}
  if(!upper&&!low){
   polys([[x+5,yy+thick-2],[x+28,yy+thick-2],[x+43,yy+thick+37],[x+36,yy+thick+42],[x+16,yy+thick+13]],'#21182f','#443457',1);
   if(Math.floor(x/126)%4===0)polys([[x+17,yy+thick+4],[x+35,yy+thick+4],[x+35,yy+thick+110],[x+20,yy+thick+136]],'#171128','#3b2c50',1.5);
  }
 }
}
function cachePad(pad){
 if(!cacheVisible(pad.x,pad.w))return;
 const s=cacheSurfaces(pad.x+pad.w/2).find(s=>pad.route?s.route===pad.route:s.kind==='main');
 if(!s)return;
 const y=cacheY(s,pad.x),z=cacheY(s,pad.x+pad.w);
 g.save();g.shadowColor='#ffc360';g.shadowBlur=pad.used?2:12;polys([[pad.x,y-1],[pad.x+pad.w,z-1],[pad.x+pad.w,z+8],[pad.x,y+8]],'#423056','#ffbf63',1.3);
 g.shadowBlur=0;
 for(let x=pad.x+13;x<pad.x+pad.w-13;x+=22){const yy=cacheY(s,x);polys([[x-10,yy-13],[x+3,yy-5],[x-10,yy+3],[x-5,yy+3],[x+8,yy-5],[x-5,yy-13]],pad.used?'#947b59':'#fff0ab')}
 g.restore();
}
function cacheEnemyArt(f){
 if(f.dead||f.kind==='core'||!cacheVisible(f.x,f.w))return;
 const x=f.x+f.w/2,y=f.y+f.h/2;
 if(f.kind==='wall'||f.kind==='packet'){
  // Pink reinforced barricades and blue data packets have distinct,
  // painted silhouettes. The glow pulses while the physical body stays
  // fully visible. Do not alter either obstacle's collision or damage rules.
  const isWall=f.kind==='wall',col=isWall?'#ff53bc':'#70eaff';
  const fr=CACHE_OBSTACLE_FRAMES[isWall?0:1],pulse=reducedBoltMotion?.64:.55+.45*Math.sin(t*14+f.home*.013);
  const scale=Math.min((f.w+13)/fr[2],(f.h+6)/fr[3]),ww=fr[2]*scale,hh=fr[3]*scale;
  g.save();
  g.globalAlpha=.40+pulse*.6;glow(x,y,Math.max(34,f.h*.62),col+'6a');g.globalAlpha=1;
  if(cacheObstacleSheet.naturalWidth){
   g.drawImage(cacheObstacleSheet,...fr,x-ww*.5,f.y+f.h-hh,ww,hh);
   if(!reducedBoltMotion){
    g.globalCompositeOperation='screen';g.globalAlpha=.14+pulse*.52;
    g.drawImage(cacheObstacleSheet,...fr,x-ww*.5,f.y+f.h-hh,ww,hh);
    g.globalCompositeOperation='source-over';g.globalAlpha=1;
   }
  }else{rect(f.x,f.y,f.w,f.h,'#29152e');rect(f.x+5,f.y+4,f.w-10,f.h-8,col)}
  platformGlitch(x,y,ww*.9,hh*.85,col,f.home*.01,.32+pulse*.62);
  g.globalAlpha=.80+pulse*.20;label(isWall?'BREAK':'ATK',x,f.y-12,11,col,'center');g.restore();return;
 }
 const idx={leech:0,interceptor:1,blocker:2}[f.kind],col=Math.floor(f.stride)%4,atlas=cacheEnemyAtlas,fr=atlas?.frames[idx]?.[col]||atlas?.frames[idx]?.[0];
 if(fr){
  const scale=Math.min((f.w+24)/atlas.maxW[idx],(f.h+18)/atlas.maxH[idx]),ww=fr.w*scale,hh=fr.h*scale;
  g.save();g.translate(x,f.kind==='interceptor'?y:f.y+f.h);g.scale(f.dir||1,1);
  g.shadowColor=f.wind>.2?'#ff7272':'#ffcb8c';g.shadowBlur=f.wind>.2?13:5;
  if(f.hit>0)g.filter='brightness(1.65)';
  g.drawImage(atlas.image,fr.x,fr.y,fr.w,fr.h,-ww/2,f.kind==='interceptor'?-hh/2:-hh,ww,hh);g.restore();
 }
 const by=f.y-14;if(f.hp<f.max){rect(x-18,by,36,3,'#21132e');rect(x-18,by,36*f.hp/f.max,3,'#ffbd59')}
 if(f.wind>.18&&!f.charged)label('!',x,f.y-18,18,'#ffe9a8','center');
}
function cacheBossModule(module,row,x,bottom,w,h,lit=false){
 const a=cacheBossAtlas,fr=a?.frames[row]?.[module];
 if(!fr)return;
 g.save();g.shadowColor=lit?'#ffb342':'#c49bff';g.shadowBlur=lit?11:4;
 if(boss.hit>0&&lit)g.filter='brightness(1.3)';
 const scale=Math.min(w/fr.w,h/fr.h),ww=fr.w*scale,hh=fr.h*scale;
 g.drawImage(a.image,fr.x,fr.y,fr.w,fr.h,x-ww/2,bottom-hh,ww,hh);g.restore();
}
function cacheBossArt(){
 if(!boss.active||boss.dead)return;
 const row=Math.floor(boss.phase*8)%2,bottom=boss.y+boss.h,headX=boss.x+boss.w/2;
 // Repeat the middle segment behind the head with alternating leg poses.
 // All weak point locations correspond to the actual visible modules.
 const stride=84;
 cacheBossModule(2,row,headX-5.6*stride,bottom+Math.sin(boss.phase*6-5)*9,128,89,false);
 for(let i=4;i>=0;i--){
  const x=headX-(i+1)*stride;
  cacheBossModule(1,(row+i)%2,x,bottom+Math.sin(boss.phase*6-i*.8)*9,113,105,boss.exposed);
  if(i<boss.cores.length&&boss.exposed&&cacheVisible(x-32,64)){
   const q=boss.cores[i],cy=q.y+q.h*.45,col=boss.channel?'#ff76c9':'#63ddff';
   glow(x,cy,28,col+'96');
   g.save();g.strokeStyle=col;g.lineWidth=2.5;g.shadowColor=col;g.shadowBlur=11;
   for(let j=0;j<4;j++){const a=j*Math.PI/2+boss.phase*.8;g.beginPath();g.arc(x,cy,23,a,a+.85);g.stroke()}
   g.restore();
   if(i===1)label(boss.channel?'PINK CORE':'BLUE CORE',x,bottom+19,12,col,'center');
  }
 }
 cacheBossModule(0,boss.action==='lunge'?1:row,headX,bottom,150,128,boss.exposed);
 if(boss.action==='lunge')label('DIVE!',headX,boss.y-32,14,'#ff9582','center');
}
function cacheMarkers(){
 for(const w of cache.terrain.warnings)if(cacheVisible(w.x,200)){
  const y=w.y;g.save();g.globalAlpha=.9;rect(w.x-18,y-22,160,28,'#1b122bdb');rect(w.x-18,y-22,3,28,'#ffcb76');label(w.text,w.x-9,y-4,11,'#ffe9b6');g.restore();
 }
 for(const cp of checkpoints)if(cacheVisible(cp.x,20)){
  const yy=cacheMainY(cp.x);rect(cp.x-5,yy-61,10,61,'#322547');rect(cp.x-2,yy-58,4,53,cp.active?'#86fcdc':'#a387c9');glow(cp.x,yy-53,24,cp.active?'#85fcd976':'#9d83da54');label(cp.active?'SYNCED':'CHECKPOINT',cp.x,yy-72,10,cp.active?'#b8ffeb':'#e8d4fa','center');
 }
 for(const q of pickups)if(!q.used&&cacheVisible(q.x,25)){
  const yy=cacheMainY(q.x)-40+Math.sin(t*4+q.x)*4;glow(q.x,yy,22,'#9affc68b');
  g.fillStyle='#a8ffcf';g.beginPath();g.moveTo(q.x,yy+8);g.bezierCurveTo(q.x-18,yy-2,q.x-8,yy-15,q.x,yy-6);g.bezierCurveTo(q.x+8,yy-15,q.x+18,yy-2,q.x,yy+8);g.fill();
 }
 if(boss.dead&&cacheVisible(cache.end-190,190)){
  const x=cache.end-80,y=cacheMainY(x);g.save();g.shadowColor='#b6ffde';g.shadowBlur=14;rect(x-3,y-150,6,150,'#b6ffde');g.shadowBlur=0;label('EXIT',x-12,y-161,15,'#d9ffe9','right');g.restore();
 }
}
function cachePurgeArt(){
 if(cache.purgeX===null||!cacheVisible(cache.purgeX,120))return;
 const x=cache.purgeX;
 g.save();const grad=g.createLinearGradient(x-260,0,x+20,0);grad.addColorStop(0,'#10070e');grad.addColorStop(.75,'#35142bdf');grad.addColorStop(1,'#ff724955');rect(x-720,-180,740,900,grad);
 g.shadowColor='#ff4e3b';g.shadowBlur=18;rect(x-4,-180,7,850,'#ff6a3b');g.shadowBlur=0;
 for(let i=0;i<26;i++){const yy=(i*53+Math.floor(t*13)*27)%700-80,xx=x-(i%7)*12;rect(xx,yy,12+i%4*6,3,'#ffce60')}
 label('PURGE',x+13,90,22,'#ffab82');g.restore();
}
function cacheDraw(){
 if(!p||!cache)return;
 cacheBackdrop();
 g.save();g.translate(-camera*zoom+(shake?rnd(-shake,shake):0),cameraY);g.scale(zoom,zoom);
 for(const s of cache.terrain.lines)cacheRoad(s);
 for(const pad of cache.terrain.pads)cachePad(pad);
 cacheMarkers();cachePurgeArt();for(const q of cache.groundHazards)cacheGroundArt(q);
 for(const f of foes)cacheEnemyArt(f);
 cacheBossArt();
 for(const s of shots)if(worldVisible(s.x,s.y)){if(s.reflected)enemyBolt(s,true);else attackBolt(s);}
 for(const s of enemyShots)if(worldVisible(s.x,s.y))enemyBolt(s);
 if(Math.abs(p.vx)>720||p.dash>0){
  const face=Math.sign(p.vx)||p.facing,spriteCol=p.ground?1:2;
  for(let i=3;i>0;i--)sprite(p.char,spriteCol,p.x+p.w/2-face*i*18,p.y+p.h,96,p.facing,.09*(4-i));
 }
 drawPlayer();switchIdentity();
 for(const burst of cache.bursts)if(cacheVisible(burst.x-220,440))cacheBurstArt(burst);
 for(const b of bits){if(!worldVisible(b.x,b.y,20))continue;g.globalAlpha=clamp(b.life/b.max,0,1);rect(b.x,b.y,b.s,b.s,b.col)}g.globalAlpha=1;g.restore();
 if(flash>0)rect(0,0,W,H,'rgba(255,30,70,'+flash*.5+')');
 if(cache.sectionFlash>0&&cache.section!==0){g.save();g.globalAlpha=Math.min(1,cache.sectionFlash);const title=cacheSections[cache.section][1];rect(W*.34,H*.27,W*.32,29,'#1b122bd4');label(title,W/2,H*.27+19,15,'#fff0bd','center');g.restore()}
}
