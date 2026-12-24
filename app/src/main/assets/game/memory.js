'use strict';
// MEMORY BANKS: a slower, vertical platforming mission with shared characters,
// controls and combat effects. Each section's ledges form an intentional climb.
const MEMORY_ZOOM=1.26, MEMORY_REACH=MELEE_REACH, MEMORY_BOLT_LIFT=PLATFORM_BOLT_LIFT, MEMORY_BOLT_PAD=PLATFORM_BOLT_PAD;
const memoryBg=img('memory-bg.webp',false), memoryBossArt=img('memory-warden.webp',false);
let memory=null,memoryReady=false,memoryLoadFailed=false,memoryBossAtlas=null;
const memoryNames=['ARCHIVE APPROACH','BROKEN INDEX','STACK ASCENT','LOST SECTOR','DATA VAULT','CORRUPTION SPIRE','FINAL DESCENT'];
Object.assign(STAGE_EXCHANGES,{
 memoryOpen:[[A,'These are the Memory Banks. Watch your footing.'],[B,'Seriously? We just ran across half the DEVICE, and now we have to climb it?'],[A,'Look on the bright side. Nothing is trying to delete the floor this time.'],[B,'Yet.']],
 memoryStack:[[B,'You ever wonder what all these files are?'],[A,'Photos, messages, music. Pieces of the world outside this place.'],[B,'Huh. Guess they really are worth saving.']],
 memoryLost:[[A,'Look at those empty archives. The data is already gone.'],[B,'Then we make sure it stops here.']],
 memoryFinal:[[B,'That thing is guarding the exit.'],[A,'The Archive Warden. Its core opens after it attacks. Dodge the charge, jump the shockwaves, and strike while it recovers.'],[B,'Finally. A proper fight.']]
});
function memoryAssetButton(){
 const b=$('memoryPractice');b.disabled=!window.allieBaseReady;
 b.textContent=memoryLoadFailed?'RETRY MEMORY ASSETS':memoryReady?'PLAY MEMORY BANKS':'LOADING MEMORY BANKS…';
}
let memoryAssetPromise=null;
function loadMemoryAssets(){return memoryAssetPromise??=(Promise.all([memoryBg,memoryBossArt,interlude3Art].map(cacheDecode)).then(()=>{
 if(!memoryBg.naturalWidth||!memoryBossArt.naturalWidth)throw Error('Memory artwork missing');
 // Fixed alpha bounds: consistent scale and no runtime canvas readback.
 if(memoryBossArt.naturalWidth!==1536||memoryBossArt.naturalHeight!==1024)throw Error('Memory boss atlas dimensions');
 const layout=[[[61,8,642,477],[848,4,610,480]],[[12,569,770,395],[895,569,588,420]]];
 const fs=layout.map(row=>row.map(([x,y,w,h])=>({x,y,w,h})));
 memoryBossAtlas={canvas:memoryBossArt,frames:fs,maxOverallW:Math.max(...fs.flat().map(f=>f.w)),maxOverallH:Math.max(...fs.flat().map(f=>f.h))};

 memoryReady=true;memoryAssetButton();return true;
}).catch(err=>{console.error(err);memoryLoadFailed=true;memoryAssetButton();return false}));}
function releaseMemoryAssets(){if(!memoryReady)return;memoryReady=false;memoryAssetPromise=null;memoryBossAtlas=null;memory=null;[memoryBg,memoryBossArt,interlude3Art].forEach(releaseImage);memoryAssetButton()}
window.addEventListener('allie-ready',memoryAssetButton);memoryAssetButton();

$('memoryPractice').onclick=()=>{if(memoryLoadFailed){location.reload();return}if(isTouch)fullScreen(true,false);startMemory()};

function memoryTerrain(){
 const list=[],cps=[],sections=[],gaps=[];
 let last={x:-180,y:438,w:760,h:64,floor:true,id:0};list.push(last);
 // Each row contains gap distance, rise/fall, ledge width. The longest gaps
 // and steepest rises are separated so even Betany can progress deliberately.
 const layouts=[
 [[90,-55,235],[100,-65,178],[105,-68,185],[128,52,340],[116,65,208],[100,-58,162],[132,-66,208],[95,6,530]],
 [[110,-67,170],[130,-55,158],[113,-70,175],[134,70,340],[98,-59,170],[142,38,153],[110,-68,225],[135,55,550]],
 [[105,-72,150],[124,-65,130],[136,-64,155],[95,-75,190],[130,54,340],[112,-70,150],[126,-68,164],[140,35,530]],
 [[136,68,166],[124,74,142],[143,62,178],[114,-64,220],[135,74,370],[125,70,180],[142,-64,180],[116,58,540]],
 [[113,-70,155],[119,-74,142],[139,-62,168],[122,55,350],[142,-68,140],[124,-69,155],[148,58,185],[135,-45,520]],
 [[125,-67,142],[132,-67,125],[141,-66,135],[120,-74,148],[144,65,190],[115,-72,312],[150,55,160],[130,-63,540]],
 [[138,88,170],[148,95,172],[131,86,150],[160,85,205],[134,-70,320],[148,85,168],[139,70,190],[124,80,580]]
 ];
 for(let j=0;j<layouts.length;j++){
  sections.push({x:last.x+last.w-40,name:memoryNames[j]});
  for(const [gap,dy,w] of layouts[j]){
   const x=last.x+last.w+gap,y=last.y+dy;
   gaps.push({from:last.x+last.w,to:x,y1:last.y,y2:y});
   last={x,y,w,h:w>300?70:28,floor:w>300,id:list.length,sector:j};list.push(last);
  }
  cps.push({x:last.x+90,y:last.y,active:false,platform:last.id});
 }
 // End is a broad, flat final platform. Approach uses the same reachable jump
 // scale as the last climb rather than an abrupt invisible transition.
 const ax=last.x+last.w+110, ay=last.y+30;
 gaps.push({from:last.x+last.w,to:ax,y1:last.y,y2:ay});
 const arena={x:ax,y:ay,w:1140,h:120,floor:true,id:list.length,sector:7};list.push(arena);
 cps.push({x:ax+60,y:ay,active:false,platform:arena.id});
 return {list,cps,sections,gaps,arena,start:ax+150,end:ax+1140,ground:ay};
}
function memoryFoes(){
 const result=[];
 for(const b of platforms){
  if(b.id===0||b===memory.arena)continue;
  // Checkpoint decks are safe on the approach, with threats at the far end.
  if(b.w>=300){
   for(const [k,off] of [['guard',b.w-102],['ground',Math.min(b.w-60,235)]]){
    if(off<140||result.some(f=>Math.abs(f.x-(b.x+off))<105))continue;
    result.push(memoryFoe(b,k,off));
   }
  }else if(b.id%3===1&&b.w>=142)result.push(memoryFoe(b,'ground',b.w*.42));
  if(b.id%3===2||b.w>=330)result.push(memoryFoe(b,'fly',b.w*.55));
 }
 return result;
}
function memoryFoe(b,kind,offset){
 let fly=kind==='fly',guard=kind==='guard',w=guard?68:fly?52:51,h=guard?60:fly?39:45;
 let x=clamp(b.x+offset,b.x+7,b.x+b.w-w-7),y=b.y-h-(fly?112:0),hp=guard?8:fly?4:5;
 return {x,y,w,h,hp,max:hp,kind,home:x,base:y,groundY:b.y,minX:b.x+5,maxX:b.x+b.w-w-5,dir:-1,fire:rnd(1.6,3.5),phase:rnd(0,6),stride:rnd(0,4),hit:0,knock:0,dead:false,wind:0,charge:0,platform:b.id};
}
function memoryFreshBoss(){
 return {x:memory.start+440,y:memory.ground-125,w:155,h:125,hp:84,max:84,kind:'warden',active:false,dead:false,hit:0,dir:-1,phase:0,action:'idle',timer:1.7,next:0,chargeDir:-1,target:0,base:memory.ground,flash:0};
}
function memoryResetCamera(){
 clearSwapSignal();zoom=dynamicCamera?MEMORY_ZOOM:1;camera=clamp(p.x+p.w/2-W*.41/zoom,0,Math.max(0,memory.end+140-W/zoom));
 cameraY=H*.58-(p.y+p.h*.5)*zoom;shake=flash=zoomPulse=0;impactCam=null;
}
function startMemory(){
 if(!memoryReady){
  cacheTitle();screenNote(memoryLoadFailed?'Memory artwork did not load. Tap RETRY MEMORY ASSETS.':'Loading Memory Banks…');
  if(!memoryLoadFailed){const ticket=stageLoadRequest;loadMemoryAssets().then(ok=>{if(ticket!==stageLoadRequest||state!=='title')return;if(ok)startMemory();else screenNote('Memory artwork could not load. Tap the stage again to retry.')})}
  return
 }
 const terrain=memoryTerrain();memory={...terrain,elapsed:0,falls:0,defeats:0,bursts:[],section:-1,sectionFlash:0,checkpoint:{x:100,y:438},swing:null,finishTimer:null};
 campaignBeginStage(3);resetExchangeTiming();activeStage=3;state='play';document.documentElement.classList.remove('cachemode','storymode','signalmode','coremode');document.documentElement.classList.add('memorymode');
 exchange=null;story=null;exchangeQueue=[];exchangeSeen=new Set();chatterSeen=new Set();chatterQueue=[];dialogue=null;flags={};held={};edge={};best=0;
 p={x:100,y:360,w:32,h:78,vx:0,vy:0,facing:1,char:0,hp:6,energy:100,dry:0,ground:true,air:0,airdash:false,dash:0,dashCd:0,attack:0,inv:0,hurtBlink:0,swap:0,combo:0,comboT:0,run:0,checkpoint:100,coyote:0,buffer:0,specialCd:[0,0],special:null};
 platforms=terrain.list;checkpoints=terrain.cps;gates=[];foes=memoryFoes();boss=memoryFreshBoss();shots=[];enemyShots=[];bits=[];
 pickups=platforms.filter(b=>[13,29,45].includes(b.id)).map(b=>({x:b.x+b.w*.5,y:b.y-35,used:false}));
 memoryResetCamera();
 for(const id of ['title','storyScene','dialog','exchangeOverlay','returnTitle','speech','bossHud','hint','cacheStats','postCounts'])$(id).hidden=true;
 $('hud').hidden=false;$('hud').inert=false;$('touch').hidden=!isTouch;
 $('stageNumber').textContent='STAGE 03';$('stageTitle').textContent='MEMORY BANKS';$('bossName').textContent='ARCHIVE WARDEN';
 hud();showStageReveal();last=performance.now();beep(330,.32,'triangle',.04,660);
}
function memoryResetAtCheckpoint(){
 const cp=memory.checkpoint;
 Object.assign(p,{x:cp.x,y:cp.y-p.h,vx:0,vy:0,ground:true,air:0,airdash:false,dash:0,dashCd:0,attack:0,buffer:0,coyote:0,special:null,inv:1.7,hurtBlink:.65});
 memory.swing=null;p.drop=p.dropFX=null;p.impactFX=[];enemyShots=[];shots=[];memoryResetCamera();
}
function memoryRespawn(){
 p.hp=6;p.energy=100;p.specialCd=[0,0];memoryResetAtCheckpoint();
 if(boss.active&&!boss.dead){boss=memoryFreshBoss();boss.active=true;memoryBossHud()}
 for(const f of foes)if(!f.dead){f.x=f.home;f.y=f.base;f.hit=0;f.knock=0;f.wind=0;f.charge=0}
 dialogue=null;chatterQueue=[];$('speech').hidden=true;hud();resume();
}
function memoryDamageBox(f){
 return platformDamageBox(f);
}
function memoryBetanyAttack(){
 if(p.attack>0||p.special)return;
 p.attack=.29;p.combo=p.comboT>0?(p.combo+1)%3:0;p.comboT=.65;
 memory.swing={face:p.facing,damage:p.combo===2?4:2,hits:new Set()};
 particle(p.x+p.w/2+p.facing*75,p.y+35,'#ff319d',14,210);particle(p.x+p.w/2+p.facing*85,p.y+35,'#ffd0eb',7,240);
 heroSound(1,p.combo===2?1.16:1);cameraKick(.04);memorySweep(p.x,p.y);
}
function memorySweep(oldX,oldY){
 const s=memory.swing;if(!s||p.attack<=.04||p.char!==1||p.special){memory.swing=null;return}
 const r=strikeRect(s.face,MEMORY_REACH);r.y=Math.min(r.y,oldY-8);r.h+=Math.abs(p.y-oldY);
 r.x=Math.min(r.x,r.x+oldX-p.x);r.w+=Math.abs(p.x-oldX);
 for(const f of [...foes,boss])if(!f.dead&&(f!==boss||boss.active)&&!s.hits.has(f)&&overlap(r,memoryDamageBox(f))){
  if(memoryHit(f,s.damage,s.face)){s.hits.add(f);shove(f,s.face,18)}
 }
 for(const q of enemyShots)if(q.life>0&&!q.wave&&overlap(r,{x:q.x-8,y:q.y-8,w:16,h:16})){q.life=0;particle(q.x,q.y,colors[1],8,160)}
}
function memoryBurst(x,y,large=false){
 memory.bursts.push({x,y,age:0,life:large?.92:.56,r:large?125:51,seed:rnd(0,99)});
 particle(x,y,'#b4ff62',large?95:35,large?490:290);
 particle(x,y,'#a26bff',large?75:22,large?420:250);
 particle(x,y,'#e6ffc7',large?24:10,large?360:205);
}
function memoryHit(f,dmg,dir,contact=null){
 if(f.dead||f.hit>0)return false;
 if(f===boss&&boss.action!=='recover'){
  particle(contact?.x??clamp(p.x+16,f.x,f.x+f.w),contact?.y??f.y+60,'#bdff6c',5,90);
  return false;
 }
 f.hit=.13;
 const x=f.x+f.w/2,y=f.y+f.h/2;
 platformImpact(contact?.x??x,contact?.y??y,contact?0:p.char,f===boss||dmg>=3);
 f.hp=Math.max(0,f.hp-(f===boss?dmg*2:dmg));
 // Nearby ranged impacts get a brief pulse without pulling the camera
 // toward remote targets. Melee strikes and boss contacts are more emphatic.
 if(contact){
  const distance=Math.hypot(contact.x-p.x-p.w*.5,contact.y-p.y-p.h*.5);
  cameraKick(.15*(1-clamp((distance-115)/220,0,1)))
 }else impactKick(x,y,f===boss?.105:.09);
 shake=Math.max(shake,contact?2:4);
 particle(x,y,p.char?'#ff65c2':'#52baff',12,195);impactSound(f===boss||dmg>=3);
 if(f!==boss){
  f.x=clamp(f.x+dir*9,f.minX,f.maxX);
  if(f.hp<=0){f.dead=true;memory.defeats++;memoryBurst(x,y)}
 }else{
  if(!f.hp){
   f.dead=true;f.active=false;enemyShots=[];shots=[];memoryBurst(x,y,true);shake=18;
   memory.finishTimer=1.4;clearCombatInput();p.attack=0;p.special=null;$('touch').hidden=true;$('speech').hidden=true;$('hint').hidden=true;
  }
  memoryBossHud();
 }
 return true;
}
function memoryBossHud(){
 $('bossBar').style.width=(boss.hp/boss.max*100)+'%';$('bossHP').textContent=boss.hp+' / '+boss.max;
 $('bossHud').hidden=!boss.active||boss.dead;
}
function memoryEnemyFire(x,y,speed,spread=0){
 const angle=Math.atan2(p.y+p.h*.5-y,p.x+p.w*.5-x)+spread;
 enemyShots.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:4.8,seed:rnd(0,99)});enemyFireSound();
}
function memoryUpdateFoes(dt){
 for(const f of foes){
  if(f.dead||Math.abs(p.x-f.x)>820)continue;
  f.hit=Math.max(0,f.hit-dt);f.phase+=dt;f.fire-=dt;
  const dx=p.x-f.x,near=Math.abs(dx)<300&&Math.abs(p.y-f.y)<170;
  const dir=Math.sign(dx)||f.dir,old=f.x;
  if(f.kind==='fly'){
   f.y=f.base+Math.sin(f.phase*1.7)*29;f.x=clamp(f.home+Math.sin(f.phase*.72)*Math.min(48,(f.maxX-f.minX)/2),f.minX,f.maxX);
   f.dir=dir;f.stride+=dt*7;
   if(f.fire<=0&&Math.abs(dx)<430&&Math.abs(p.y-f.y)<220){f.fire=rnd(2.2,3.1);memoryEnemyFire(f.x+f.w/2,f.y+f.h*.55,185)}
  }else if(f.kind==='guard'){
   f.y=f.base;
   if(f.wind>0){f.wind-=dt;if(f.wind<=0){f.charge=.38;enemyDashSound()}}
   else if(f.charge>0){f.charge-=dt;f.x+=f.dir*155*dt}
   else if(near&&f.fire<=0){f.fire=2.8;f.dir=dir;f.wind=.57}
   else{f.x+=f.dir*(near?33:18)*dt;if(f.x<=f.minX||f.x>=f.maxX)f.dir*=-1}
   f.stride+=Math.abs(f.x-old)/8;
  }else{
   f.y=f.base;if(near)f.dir=dir;f.x+=f.dir*(near?57:27)*dt;
   if(!near&&(f.x<=f.minX||f.x>=f.maxX))f.dir*=-1;
   f.stride+=Math.abs(f.x-old)/7;
  }
  f.x=clamp(f.x+f.knock*dt,f.minX,f.maxX);f.knock*=Math.exp(-dt*9);
  if(memory.swing&&!f.dead){const sw=memory.swing,r=strikeRect(sw.face,MEMORY_REACH);if(!sw.hits.has(f)&&overlap(r,memoryDamageBox(f))&&memoryHit(f,sw.damage,sw.face)){sw.hits.add(f);shove(f,sw.face,18)}}
  if(!f.dead&&overlap(p,f))hurt(1,p.x<f.x?-1:1);
  if(state!=='play')return;
 }
}
function memoryBeginBoss(){
 boss.active=true;p.checkpoint=memory.start+15;
 memory.checkpoint={x:memory.start+15,y:memory.ground};
 enemyShots=[];shots=[];p.hp=6;p.energy=100;hud();memoryBossHud();
 queueExchange('memoryFinal');
}
function memoryBossUpdate(dt){
 if(!boss.active||boss.dead)return;
 const f=boss,lo=memory.start+16,hi=memory.end-f.w-46;
 f.hit=Math.max(0,f.hit-dt);f.flash=Math.max(0,f.flash-dt);f.phase+=dt;f.timer-=dt;
 const dir=Math.sign(p.x+p.w/2-f.x-f.w/2)||f.dir,quick=f.hp<=42?1.12:1;
 const transition=(action,timer)=>{f.action=action;f.timer=timer};
 if(f.action==='idle'){
  f.dir=dir;
  if(Math.abs(p.x-f.x)>260)f.x=clamp(f.x+dir*36*dt,lo,hi);
  if(f.timer<=0){
   f.chargeDir=dir;f.dir=dir;
   let next=f.next++%3;transition(['chargeTell','slamTell','volleyTell'][next],next===1?.85:.78);
   beep(115,.24,'triangle',.035,230);
  }
 }else if(f.action==='chargeTell'){
  if(f.timer<=0){transition('charge',1.09/quick);f.dir=f.chargeDir;enemyDashSound()}
 }else if(f.action==='charge'){
  f.x=clamp(f.x+f.chargeDir*390*quick*dt,lo,hi);
  if(overlap(p,{x:f.x+9,y:f.base-75,w:f.w-18,h:75}))hurt(1,p.x<f.x?-1:1);
  if(f.timer<=0||f.x===lo||f.x===hi){transition('recover',2.15);f.flash=.2}
 }else if(f.action==='slamTell'){
  if(f.timer<=0){f.origin=f.x;f.target=clamp(p.x-50,lo,hi);transition('leap',.74)}
 }else if(f.action==='leap'){
  const u=clamp(1-f.timer/.74,0,1);
  f.x=f.origin+(f.target-f.origin)*u;f.y=f.base-f.h-Math.sin(u*Math.PI)*156;
  if(f.timer<=0){
   f.y=f.base-f.h;shake=10;enemySlamSound();
   for(const dir of [-1,1])enemyShots.push({x:f.x+f.w/2+dir*f.w*.43,y:f.base-18,vx:dir*325*quick,vy:0,life:3.1,seed:rnd(0,99),wave:true});
   if(overlap(p,{x:f.x-25,y:f.base-58,w:f.w+50,h:58}))hurt(1,p.x<f.x?-1:1);
   transition('recover',2.35);
  }
 }else if(f.action==='volleyTell'){
  if(f.timer<=0){f.flash=.35;for(let i=-1;i<=1;i++)memoryEnemyFire(f.x+f.w/2+f.dir*43,f.y+66,220*quick,i*.28);transition('recover',2.05)}
 }else if(f.action==='recover'){
  if(f.timer<=0)transition('idle',1.0/quick);
 }
 memorySweep(p.x,p.y);
}
function memoryPhysics(dt,axis){
 if(edgeKey('jump')&&!p.drop)p.buffer=.14;
 if(!p.drop&&p.buffer>0&&(p.ground||p.coyote>0||!p.char&&p.air<2)){
  const ground=p.ground||p.coyote>0;
  p.vy=ground?(p.char?-595:-612):-525;p.air=ground?1:2;p.ground=false;p.coyote=0;p.buffer=0;p.dash=0;
  particle(p.x+16,p.y+p.h,colors[p.char],7,130);beep(270,.10,'triangle',.03,550);
 }
 if(edgeKey('dash')&&!p.drop&&p.dashCd<=0&&(p.ground||!p.airdash)){
  p.dash=.155;p.dashCd=.56;p.airdash=!p.ground;p.vy=0;p.inv=Math.max(p.inv,.32);
  particle(p.x+16,p.y+40,colors[p.char],12,180);dashSound();
 }
 if(p.dash>0){p.vx=p.facing*(p.char?660:780);p.vy=0}
 else{
  const target=axis*(p.char?310:337);
  p.vx+=(target-p.vx)*Math.min(1,dt*(p.ground?17:10));p.vy=p.drop?1080:Math.min(870,p.vy+dt*1470);
 }
 const ox=p.x,oy=p.y;
 p.x=clamp(p.x+p.vx*dt,boss.active&&!boss.dead?memory.start:8,boss.active&&!boss.dead?memory.end-38:memory.end-30);
 p.y+=p.vy*dt;p.ground=false;
 let land=null;
 if(p.vy>=0)for(const b of platforms){
  if(p.x+p.w>b.x+4&&p.x<b.x+b.w-4&&oy+p.h<=b.y+3&&p.y+p.h>=b.y&&(!land||b.y<land.y))land=b
 }
 if(land){p.y=land.y-p.h;p.vy=0;p.ground=true;p.air=0;p.airdash=false}
 if(!p.ground&&p.air===0&&p.coyote<=0)p.air=1;
 // A falling player is caught relative to the nearby tower elevations, not
 // the screen boundary (the camera follows the character vertically).
 const near=platforms.filter(b=>p.x>b.x-180&&p.x<b.x+b.w+180);
 const bottom=Math.max(...near.map(b=>b.y),memory.checkpoint.y-100);
 if(p.y>bottom+205){
  memory.falls++;hurt(1,0,true);
  if(state==='play')memoryResetAtCheckpoint();
  return false
 }
 platformDropUpdate(ox,oy,dt);memorySweep(ox,oy);return true;
}
function memoryShots(dt){
 for(const s of shots){
  const ox=s.x,oy=s.y;s.x+=s.vx*dt;s.y+=(s.vy||0)*dt;s.life-=dt;s.age+=dt;
  if(s.life<=0)continue;
  // Match the taller blue plasma envelope. Slight upward bias reaches
  // the next raised ledge, but flying enemies still require aerial aim.
  const lift=s.reflected?0:MEMORY_BOLT_LIFT,padX=s.reflected?9:12,padY=s.reflected?6:MEMORY_BOLT_PAD;
  const hits=[];
  for(const f of [...foes,boss]){
   if(f.dead||(f===boss&&!boss.active))continue;
   const u=cacheSegmentBox(ox,oy-lift,s.x,s.y-lift,memoryDamageBox(f),padX,padY);
   if(u!==null)hits.push([u,f]);
  }
  hits.sort((a,b)=>a[0]-b[0]);
  for(const [u,f] of hits){
   const contact={x:ox+(s.x-ox)*u,y:oy+(s.y-oy)*u-lift,reflected:!!s.reflected};
   if(memoryHit(f,s.reflected?2:1,Math.sign(s.vx),contact)||f===boss){s.life=0;break}
  }
 }
 shots=shots.filter(s=>s.life>0);
 for(const s of enemyShots){
  let ox=s.x,oy=s.y;s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;
  if(s.life<=0)continue;
  if(!s.wave&&reflectShot(s))continue;
  if(cacheSegmentBox(ox,oy,s.x,s.y,p,s.wave?18:8,s.wave?8:8)!==null){
   s.life=0;hurt(1,p.x<s.x?-1:1)
  }
 }
 enemyShots=enemyShots.filter(s=>s.life>0);
}
function memoryCamera(dt,axis){
 const close=dynamicCamera?MEMORY_ZOOM:1;
 zoomPulse=Math.max(0,zoomPulse-dt*.19);
 if(!dynamicCamera){impactCam=null;zoomPulse=0}
 let impact=0;
 if(impactCam){
  impactCam.time=Math.max(0,impactCam.time-dt);
  if(impactCam.time<=0)impactCam=null;
  else{const u=clamp(impactCam.time/.24,0,1);impact=impactCam.strength*u*u*(3-2*u)}
 }
 const action=p.special?.kind==='fist'?.058:p.special?.kind==='shield'?.046:p.dash>0?.034:p.attack>0?(p.char?.043:.035):0;
 const pulse=dynamicCamera?Math.min(.105,Math.max(zoomPulse,impact,action,switchZoom())):0;
 let target=close+pulse;
 // Keep Warden telegraphs on screen but preserve a small impact push-in.
 if(boss.active&&!boss.dead)target=dynamicCamera?Math.min(1.23,Math.max(1.03,Math.min(1.16,W/(Math.abs(p.x-boss.x)+290)))+pulse*.62):1;
 zoom+=(target-zoom)*(1-Math.exp(-dt*(target>zoom?9:5)));
 const px=p.x+p.w/2,py=p.y+p.h*.5;
 let focus=px-W*.41/zoom;
 if(boss.active&&!boss.dead){
  const center=(px+boss.x+boss.w/2)/2;
  focus=clamp(center-W*.5/zoom,px-W*.72/zoom,px-W*.28/zoom)
 }
 const camX=clamp(focus,0,Math.max(0,memory.end+140-W/zoom));
 const camY=(boss.active&&!boss.dead?H*.77-memory.ground*zoom:H*.57-py*zoom);
 camera+=(camX-camera)*(1-Math.exp(-dt*7));cameraY+=(camY-cameraY)*(1-Math.exp(-dt*8));
}
function memoryEffects(dt){
 for(const b of bits){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=260*dt;b.life-=dt}
 bits=bits.filter(b=>b.life>0);for(const b of memory.bursts)b.age+=dt;
 memory.bursts=memory.bursts.filter(b=>b.age<b.life);
 shake=Math.max(0,shake-dt*44);flash=Math.max(0,flash-dt);
}
function memoryComplete(){
 memory.finishTimer=null;campaignFinish(()=>beginStory(INTERLUDE_03,startSignal));
}
function memoryUpdate(dt){
 if(state!=='play'||!memory)return;t+=dt;
 if(memory.finishTimer!==null){
  memory.finishTimer-=dt;memoryEffects(dt);if(memory.finishTimer<=0)memoryComplete();return
 }
 if(stageRevealTime>0){
  stageRevealTime=Math.max(0,stageRevealTime-dt);
  const v=stageRevealTime,n=clamp(Math.min((2.7-v)/.2,v/.62),0,1);
  $('stageReveal').style.opacity=n;$('stageReveal').style.transform='translate(-50%,-50%) scale('+(.97+.03*n)+')';
  if(v<=0){$('stageReveal').hidden=true;queueExchange('memoryOpen');startQueuedExchange()}return;
 }
 if(startQueuedExchange())return;
 memory.elapsed+=dt;memory.sectionFlash=Math.max(0,memory.sectionFlash-dt);
 if(dialogue){dialogue.time-=dt;if(dialogue.time<=0){dialogue=null;if(chatterQueue.length)displayChatter(chatterQueue.shift());else $('speech').hidden=true}}
 for(const k of ['attack','dashCd','dash','inv','swap','comboT','buffer','dry','hurtBlink'])p[k]=Math.max(0,p[k]-dt);
 p.coyote=p.ground?.105:Math.max(0,p.coyote-dt);p.energy=Math.min(100,p.energy+ENERGY_REGEN*dt);p.specialCd=p.specialCd.map(cd=>Math.max(0,cd-dt));
 if(edgeKey('switch'))switchHero()
 const axis=(held.right?1:0)-(held.left?1:0);if(axis&&p.special?.kind!=='fist')p.facing=axis;
 if(edgeKey('special')){memory.swing=null;trySpecial()}
 platformAttackInput();
 if(!memoryPhysics(dt,axis)||state!=='play')return;
 best=Math.max(best,p.x);
 for(const cp of checkpoints)if(!cp.active&&p.x>=cp.x-25&&Math.abs(p.y+p.h-cp.y)<105&&p.x<cp.x+200){
  cp.active=true;memory.checkpoint={x:cp.x+12,y:cp.y};p.checkpoint=cp.x+12;
  p.hp=6;p.energy=100;particle(cp.x,cp.y-40,'#c9ffad',28,180);beep(550,.23,'triangle',.04,1000);hud()
 }
 const sec=memory.sections.findLastIndex(q=>p.x>=q.x);
 if(sec>memory.section){memory.section=sec;memory.sectionFlash=2.3;if(sec===2)queueExchange('memoryStack');if(sec===4)queueExchange('memoryLost')}
 if(!boss.active&&!boss.dead&&p.x>=memory.start-370)queueExchange('memoryFinal');
 if(!boss.active&&!boss.dead&&p.x>=memory.start){memoryBeginBoss();if(startQueuedExchange())return}
 if(startQueuedExchange())return;
 memoryUpdateFoes(dt);if(state!=='play')return;
 memoryBossUpdate(dt);if(state!=='play')return;
 updateSpecial(dt);memoryShots(dt);if(state!=='play')return;
 for(const q of pickups)if(!q.used&&p.hp<6&&overlap(p,{x:q.x-13,y:q.y-13,w:26,h:26})){p.hp++;q.used=true;particle(q.x,q.y,'#a2ffc1',15,140);hud()}
 if(p.ground&&p.dash<=0&&Math.abs(p.vx)>35)p.run+=Math.abs(p.vx)*dt/47;else if(p.ground&&Math.abs(p.vx)<35)p.run=0;
 let hint='';
 if(boss.active)hint=({chargeTell:'CHARGE INCOMING • JUMP OR DASH',slamTell:'LEAP INCOMING • KEEP MOVING',leap:'JUMP THE SHOCKWAVES',volleyTell:'VOLLEY INCOMING • DODGE OR SHIELD',recover:'CORE EXPOSED • ATTACK!'})[boss.action]||'WATCH THE WARDEN';
 else if(p.x<340)hint='ALLIE CAN DOUBLE JUMP • TAP ATK WHILE FALLING TO SLAM';
 showHint(hint);
 energyHud();specialHud();progressHud(best/(memory.end-100)*100);
 memoryEffects(dt);memoryCamera(dt,axis);
}

function memoryVisible(x,w=0){return x+w>camera-200&&x<camera+W/zoom+200}
function memoryBackdrop(){
 const bgGradient=g.createLinearGradient(0,0,0,H);bgGradient.addColorStop(0,'#2a1b43');bgGradient.addColorStop(1,'#0a071b');rect(0,0,W,H,bgGradient);
 if(memoryBg.naturalWidth){
  const height=H*1.26,scale=Math.max(height/memoryBg.naturalHeight,W/memoryBg.naturalWidth),w=memoryBg.naturalWidth*scale,h=memoryBg.naturalHeight*scale;
  g.drawImage(memoryBg,-clamp(camera/(memory.end-W),0,1)*(w-W),clamp((H-h)*.5+(p.y-120)*-.025,H-h,0),w,h)
 }
 const shade=g.createLinearGradient(0,0,0,H);shade.addColorStop(0,'#10082025');shade.addColorStop(.65,'#120a2412');shade.addColorStop(1,'#09061d84');rect(0,0,W,H,shade);
 // Slow atmospheric fragments drift behind the solid route.
 g.save();for(let i=0;i<30;i++){
  const rate=[.17,.38,.51][i%3],x=((i*281-camera*rate+t*(i%4+1)*4)%(W+160)+W+160)%(W+160)-80;
  const y=((i*99-cameraY*.07-t*3)%(H+40)+H+40)%(H+40)-20;
  g.globalAlpha=.10+(i%4)*.045;rect(x,y,4+i%3*4,2+i%2*3,i%4?'#d19eff':'#d0ff7d')
 }g.restore()
}
function memoryPlatform(b){
 if(!memoryVisible(b.x,b.w))return;
 const x=b.x,y=b.y,w=b.w,h=b.h,col=b.id===memory.arena.id?'#cbff8e':b.id%3===0?'#c6a6ff':'#aaed77';
 const under=g.createLinearGradient(0,y,0,y+h);under.addColorStop(0,'#514169');under.addColorStop(.32,'#2c233d');under.addColorStop(1,'#121022');
 // Tall archive supports, ledges cantilever from their tops.
 if(b.floor){
  const pillar=g.createLinearGradient(x,y,x+w,y);pillar.addColorStop(0,'#1a122d');pillar.addColorStop(.15,'#33254b');pillar.addColorStop(.8,'#211832');pillar.addColorStop(1,'#100b1b');
  rect(x+18,y+10,w-36,Math.max(h+70,340),pillar);
  for(let xx=x+35+67*Math.max(0,Math.floor((camera-120-x-35)/67));xx<x+w-35&&xx<camera+W/zoom+120;xx+=67){rect(xx,y+65,43,206,'#19132b');rect(xx+2,y+70,2,186,'#6b498b70');for(let yy=y+85;yy<y+250;yy+=21)rect(xx+8,yy,25,4,(Math.round(xx+yy)%4===0)?'#adf07863':'#674d885c')}
 }
 rect(x,y,w,h,under);g.strokeStyle='#8770a27c';g.lineWidth=1;g.strokeRect(x+.5,y+.5,w-1,h-1);
 g.save();g.shadowColor=col;g.shadowBlur=8;rect(x+1,y,w-2,3,col);g.shadowBlur=0;rect(x+2,y,w-4,1,'#edefe6');g.restore();
 for(let xx=x+8+44*Math.max(0,Math.floor((camera-120-x-8)/44));xx<x+w-14&&xx<camera+W/zoom+120;xx+=44){rect(xx,y+9,Math.min(31,x+w-xx-5),Math.min(13,h-12),'#1a1429');rect(xx+2,y+12,Math.min(12,x+w-xx-5),2,col+'a3')}
 if(!b.floor){rect(x+10,y+h,16,25,'#251c38');rect(x+w-26,y+h,16,25,'#251c38');rect(x+11,y+h,2,22,'#9473b2')}
}
function memoryEnemy(f){
 if(f.dead||!memoryVisible(f.x,f.w))return;
 const x=f.x+f.w/2,y=f.y+f.h/2,fly=f.kind==='fly',guard=f.kind==='guard';
 // Reuse the existing corrupted data silhouettes but re-grade them to match
 // the archive. Heavies have a larger armored silhouette and charge tell.
 const atlas=guard&&cacheEnemyAtlas?cacheEnemyAtlas:enemyAtlas;
 let row=guard&&cacheEnemyAtlas?2:fly?1:0,col=Math.floor(f.stride)%4,drawn=false;
 if(atlas?.frames[row]?.[col]){
  const fr=atlas.frames[row][col],im=atlas.image||atlas.canvas;
  const maxW=atlas.maxW[row],maxH=atlas.maxH[row],sc=Math.min((guard?114:fly?100:89)/maxW,(guard?74:fly?68:55)/maxH);
  const ww=fr.w*sc,hh=fr.h*sc;
  g.save();g.translate(x,fly?y:f.y+f.h);g.scale(f.dir||1,1);
  g.filter=(f.hit>0?'brightness(1.8) ':'')+(guard?'hue-rotate(65deg)':'hue-rotate(295deg)');
  g.shadowColor=f.wind>0?'#ffec86':'#a5ff6894';g.shadowBlur=f.wind>0?14:6;
  g.drawImage(im,fr.x,fr.y,fr.w,fr.h,-ww/2,fly?-hh*.5:-hh,ww,hh);g.restore();drawn=true;
 }
 if(!drawn){glow(x,y,32,'#a8ff6b44');polys([[x-28,y+12],[x-20,y-12],[x+20,y-12],[x+28,y+12]],'#251d3a','#b8fc6f',2)}
 const by=f.y-(fly?20:13);
 rect(x-20,by,40,3,'#1d102c');rect(x-20,by,40*f.hp/f.max,3,'#c3ff80');
 if(f.wind>0){glow(x,y,50,'#ebff8540');label('!',x,by-7,16,'#f7ffbb','center')}
}
function memoryDrawBoss(){
 const f=boss;if(!f.active||f.dead)return;
 const x=f.x+f.w/2,feet=f.y+f.h;
 g.save();g.globalAlpha=.31;g.fillStyle='#050511';g.beginPath();g.ellipse(x,memory.ground+1,83,7,0,0,Math.PI*2);g.fill();g.restore();
 if(f.action==='chargeTell'){
  const to=clamp(x+f.chargeDir*440,memory.start,memory.end);g.save();g.globalAlpha=.55+Math.sin(t*19)*.22;
  rect(Math.min(x,to),memory.ground-8,Math.abs(to-x),7,'#e1ff91');
  for(let i=1;i<6;i++){const xx=x+f.chargeDir*i*58;if(xx>memory.start&&xx<memory.end)polys([[xx-f.chargeDir*8,memory.ground-20],[xx+f.chargeDir*8,memory.ground-10],[xx-f.chargeDir*8,memory.ground]],'#f5ffc5')}g.restore()
 }else if(f.action==='slamTell'){
  glow(x,feet-60,95,'#baff6b44');g.save();g.strokeStyle='#dcff90';g.lineWidth=2;g.beginPath();g.arc(p.x+16,memory.ground,60,Math.PI,Math.PI*2);g.stroke();g.restore()
 }else if(f.action==='volleyTell')glow(x+f.dir*45,f.y+65,65,'#dbff7770');
 let row=0,col=f.action.endsWith('Tell')?1:0;
 if(f.action==='charge'||f.action==='leap'){row=1;col=0}
 if(f.action==='recover'){row=1;col=1;glow(x,feet-75,95,'#99ff7850')}
 if(memoryBossAtlas){
  const fr=memoryBossAtlas.frames[row][col],scale=Math.min(235/memoryBossAtlas.maxOverallW,177/memoryBossAtlas.maxOverallH);
  const ww=fr.w*scale,hh=fr.h*scale;
  g.save();g.translate(x,feet);g.scale(-f.dir,1);g.shadowColor=f.action==='recover'?'#adff74':'#af7aff';g.shadowBlur=f.action==='recover'?12:4;
  if(f.hit>0)g.filter='brightness(1.65)';
  g.drawImage(memoryBossAtlas.canvas,fr.x,fr.y,fr.w,fr.h,-ww*.5,-hh,ww,hh);g.restore();
 }
 if(f.action==='recover')label('CORE EXPOSED',x,feet-181,13,'#dcffc2','center')
 else if(f.action.endsWith('Tell'))label('!',x,feet-184,22,'#f7ffba','center');
 // Solid arena boundaries make the classic fight clearly contained.
 for(const bx of [memory.start-3,memory.end-8]){
  if(!memoryVisible(bx))continue;
  glow(bx,memory.ground-150,60,'#b1fe7425');rect(bx,memory.ground-340,4,340,'#9df16a88');
  for(let i=0;i<10;i++)rect(bx-4,memory.ground-17-i*32,12,3,'#cfff98')
 }
}
function memoryProjectile(s){
 const frame=platformPhase(s.seed||0,19,3),angle0=Math.atan2(s.vy,s.vx),alpha=platformPulse(s.seed||0);
 // Ground crest follows the original wave collision and remains oriented
 // upright when moving left. Volley bolts rotate in their flight direction.
 if(s.wave){
  if(platformEnemyPaint(3+frame,s.x,s.y-4,61,44,alpha,Math.sign(s.vx)||1)){
   platformGlitch(s.x,s.y-4,57,37,'#c3ff7a',s.seed||0,.85,Math.sign(s.vx)||1);return
  }
 }else if(platformEnemyPaint(6+frame,s.x-4*Math.cos(angle0),s.y-4*Math.sin(angle0),49,25,alpha,1,angle0)){
  platformGlitch(s.x,s.y,45,19,'#c9ff8c',s.seed||0,.7);return
 }
 const angle=Math.atan2(s.vy,s.vx),snap=Math.floor(t*34+s.seed);g.save();g.translate(s.x,s.y);g.rotate(angle);
 if(s.wave){
  glow(0,0,42,'#a5ff5770');g.shadowBlur=12;g.shadowColor='#bdff51';
  polys([[-27,10],[-20,0],[-6,-18],[5,-10],[19,0],[26,10]],'#a1ed44','#eeffc1',2);
  rect(-17,7,32,3,'#f5ffce')
 }else{
  glow(0,0,23,'#a5ff6570');g.shadowColor='#b6ff65';g.shadowBlur=12;
  polys([[-23,0],[-10,-6],[-2,-10],[12,0],[-2,10],[-10,6]],'#a7f055','#e5ffb8',1.7);
  polys([[-8,0],[1,-4],[10,0],[1,4]],'#f9ffda');
  g.shadowBlur=0;for(let i=0;i<5;i++)rect(-14-i*5,Math.sin(snap+i*3)*8,4+i%3*2,2,'#b3ff79')
 }
 g.restore()
}
function memoryDraw(){
 if(!memory||!p)return;
 memoryBackdrop();g.save();
 g.translate(-camera*zoom+(shake?rnd(-shake,shake):0),cameraY+(shake?rnd(-shake*.43,shake*.43):0));g.scale(zoom,zoom);
 for(const b of platforms)memoryPlatform(b);
 for(const cp of checkpoints)if(memoryVisible(cp.x)){
  const col=cp.active?'#b6ff9d':'#bb95e9';
  rect(cp.x-12,cp.y-45,24,45,'#352647');rect(cp.x-4,cp.y-70,8,60,col);
  glow(cp.x,cp.y-62,32,col+'66');polys([[cp.x,cp.y-78],[cp.x+11,cp.y-65],[cp.x,cp.y-52],[cp.x-11,cp.y-65]],'#251b36',col,2);
  label(cp.active?'RESTORED':'CHECKPOINT',cp.x,cp.y-91,11,col,'center')
 }
 for(const q of pickups)if(!q.used&&memoryVisible(q.x)){
  const yy=q.y+Math.sin(t*3+q.x)*5;glow(q.x,yy,25,'#adffad66');g.fillStyle='#c8ffb2';
  g.beginPath();g.moveTo(q.x,yy+9);g.bezierCurveTo(q.x-20,yy-3,q.x-8,yy-15,q.x,yy-6);g.bezierCurveTo(q.x+8,yy-15,q.x+20,yy-3,q.x,yy+9);g.fill()
 }
 for(const f of foes)memoryEnemy(f);memoryDrawBoss();
 for(const s of shots)if(worldVisible(s.x,s.y)){if(s.reflected)enemyBolt(s,true);else attackBolt(s);}
 for(const s of enemyShots)if(worldVisible(s.x,s.y))memoryProjectile(s);
 drawPlayer();switchIdentity();platformDrawImpacts();
 for(const b of memory.bursts){
  const u=b.age/b.life;g.save();g.globalAlpha=(1-u)*.8;glow(b.x,b.y,b.r*(.45+u),'#bcff7488');
  g.strokeStyle='#d2ff94';g.lineWidth=2;g.beginPath();g.arc(b.x,b.y,b.r*(.2+u),0,Math.PI*2);g.stroke();g.strokeStyle='#b381ff';g.beginPath();g.arc(b.x,b.y,b.r*(.15+u*.7),0,Math.PI*2);g.stroke();g.restore()
 }
 for(const b of bits){if(!worldVisible(b.x,b.y,20))continue;g.globalAlpha=clamp(b.life/b.max,0,1);rect(b.x,b.y,b.s,b.s,b.col)}g.globalAlpha=1;g.restore();
 if(memory.sectionFlash>0&&!boss.active&&memory.sections[memory.section]){g.save();g.globalAlpha=clamp(memory.sectionFlash/.55,0,1)*.85;label(memory.sections[memory.section].name,W/2,H*.19,16,'#d7c2f0','center');g.restore()}
 if(flash>0)rect(0,0,W,H,'rgba(255,30,92,'+flash*.5+')');
}
