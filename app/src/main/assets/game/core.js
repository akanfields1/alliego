'use strict';
// SYSTEM CORE — belt-scrolling combat. Logical x / floor depth are separate
// from elevation; attacks use generous depth tolerances rather than screen-y.
const CORE_MIN_Y=360, CORE_MAX_Y=490, CORE_CELL=4, CORE_CD=[12,18], CORE_ZOOM=1.42, CORE_FADE_OUT=.42, CORE_FADE_IN=.55, CORE_BEAM_LIFE=.52, CORE_BEAM_WIDTH=25, CORE_CONTACT_PEAK=.088, CORE_ROOT_RUSH=965, CORE_ROOT_CHARGE_TELL=.70, CORE_ROOT_SWEEP_X=148, CORE_ROOT_SWEEP_Y=54;
const coreImages=['core-allie.webp','core-betany.webp','core-enemies.webp','core-bg.webp','core-fx.webp','core-firewall-bg.webp','core-containers.webp','core-swap.webp','core-vault-bg.webp','core-bridge-bg.webp','core-root-bg.webp','core-root.webp','ending.webp','finish-look.jpg','finish-uppercut.jpg','finish-blast.jpg','core-grenades.webp'].map((name,i)=>i===4?platformPaintedArt:img(name,false));
let core=null,coreReady=false,coreFailed=false,coreAtlases=[],coreFXAtlas=null,coreContainerAtlas=null,coreSwapAtlas=null,coreRootAtlas=null,coreGrenadeAtlas=null;
const coreBackgrounds=[coreImages[3],coreImages[5],coreImages[8],coreImages[9],coreImages[10]];
const CORE_ROOMS=[
 {name:'CORRUPTED ACCESS',background:0,container:0,waves:[['process','crawler','injector'],['process','brute','crawler','injector'],['process','brute','process','injector']],crate:[.38,.87]},
 {name:'FIREWALL CROSSING',background:1,container:1,waves:[['brute','process','injector','crawler'],['brute','process','brute'],['brute','injector','process','brute']],crate:[.28,.74]},
 {name:'QUARANTINE VAULT',background:2,container:0,waves:[['crawler','crawler','process','injector'],['brute','injector','crawler','process'],['brute','process','injector','brute']],crate:[.22,.81]},
 {name:'KERNEL CONDUIT',background:3,container:1,waves:[['brute','injector','process','injector'],['process','brute','brute','crawler'],['brute','injector','brute','process']],crate:[.27,.78]},
 {name:'ROOT CHAMBER',background:4,container:1,waves:[['root']],crate:[.19,.84],final:true}
];
const CORE_TYPES={
 process:{row:0,hp:10,height:139,speed:160,wind:.48,range:79,depth:31,damage:1},
 brute:{row:1,hp:20,height:171,speed:113,wind:.73,range:101,depth:42,damage:1},
 injector:{row:2,hp:8,height:142,speed:130,wind:.88,range:390,depth:48,damage:1,ranged:true},
 crawler:{row:3,hp:6,height:67,speed:185,wind:.44,range:72,depth:35,damage:1}
};
Object.assign(STAGE_EXCHANGES,{coreOpen:[[B,"FINALLY. Feet on the ground. Let's break some shit."],[A,"Stay on the same lane as your target. Move in all four directions. They'll try to surround us."],[B,"Three hits, then I send them flying. Got it."],[A,"Tap attack three times for my burst, too. Attack while dashing to rush them, or in the air to crash down."],[B,"And our specials? Giant pink fist, giant nerd bubble?"],[A,"Exactly. Line up your Chaos Fist to hit the enemies in front. Smash the containers for hearts."],[B,"You had me at smash."]]});
function coreAssetButton(){
 const b=$('corePractice');b.disabled=!window.allieBaseReady;
 b.textContent=coreFailed?'RETRY CORE ASSETS':coreReady?'PLAY SYSTEM CORE':'LOADING SYSTEM CORE…';
}
// Trim transparent art within each measured cell, then bake native-sized
// frames so phones do not repeatedly resample huge sheets mid-fight.
function coreMakeAtlas(image,soft=false,grid=4){
 // Painted translucent VFX keep every original alpha value, including
 // wispy haze at the perimeter. Character art still uses the cleaned atlas.
 const w=image.naturalWidth,h=image.naturalHeight;
 const tex=soft?signalSurface(w,h,cx=>cx.drawImage(image,0,0)):signalCleanTexture(image);
 const cx=tex.getContext?.('2d'),frames=[];
 for(let r=0;r<grid;r++)for(let col=0;col<grid;col++){
  const x0=Math.round(col*w/grid),y0=Math.round(r*h/grid),cw=Math.round((col+1)*w/grid)-x0,ch=Math.round((r+1)*h/grid)-y0;
  let x1=cw,y1=ch,x2=-1,y2=-1;
  if(cx)try{const a=cx.getImageData(x0,y0,cw,ch).data;
   for(let y=0;y<ch;y++)for(let x=0;x<cw;x++)if(a[(y*cw+x)*4+3]>(soft?10:75)){x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y)}
  }catch{}
  if(x2<x1||y2<y1){x1=0;y1=0;x2=cw-1;y2=ch-1}
  if(soft){x1=Math.max(0,x1-4);y1=Math.max(0,y1-4);x2=Math.min(cw-1,x2+4);y2=Math.min(ch-1,y2+4)}
  frames.push({x:x0+x1,y:y0+y1,w:x2-x1+1,h:y2-y1+1});
 }
 return {tex,frames};
}
// Bake one subtly brighter, softly glowing copy of each painted frame at
// load time. It retains the original translucent brush texture, and the
// combat loop still only needs one ordinary sprite blit per effect.
function coreBakeFX(atlas,swap=false,hostile=false){
 for(let i=0;i<atlas.frames.length;i++){
  const f=atlas.frames[i],pad=18,blue=swap?i<2:[4,5,8,9,12,14].includes(i);
  f.pad=pad;f.stamp=signalSurface(f.w+2*pad,f.h+2*pad,cx=>{
   cx.imageSmoothingQuality='high';
   cx.shadowColor=hostile?'rgba(255,90,38,.65)':blue?(swap?'rgba(104,255,208,.72)':'rgba(93,203,255,.71)'):'rgba(255,89,166,.74)';
   cx.shadowBlur=16;
   cx.filter=hostile?'saturate(1.12) brightness(1.06)':'saturate(1.34) brightness(1.12)';
   cx.drawImage(atlas.tex,f.x,f.y,f.w,f.h,pad,pad,f.w,f.h);
  })
 }
}
// The platform stages share this polished atlas; bake just this one at
// base readiness. Core does not need flight's rider or enemy textures.
function coreEnsureSharedFX(){if(!coreFXAtlas&&platformPaintedArt.naturalWidth){coreFXAtlas=coreMakeAtlas(platformPaintedArt,true);coreBakeFX(coreFXAtlas)}}
window.addEventListener('allie-ready',coreEnsureSharedFX);if(window.allieBaseReady)coreEnsureSharedFX();
let coreAssetPromise=null;
function loadCoreAssets(){return coreAssetPromise??=(Promise.all(coreImages.map(cacheDecode)).then(()=>{
 if(coreImages.some(i=>!i.naturalWidth))throw Error('Core art missing');
 coreAtlases=coreImages.slice(0,3).map(i=>coreMakeAtlas(i));coreEnsureSharedFX();coreContainerAtlas=coreMakeAtlas(coreImages[6],false,2);coreSwapAtlas=coreMakeAtlas(coreImages[7],true,2);coreBakeFX(coreSwapAtlas,true);coreRootAtlas=coreMakeAtlas(coreImages[11],false,3);coreGrenadeAtlas=coreMakeAtlas(coreImages[16],true,3);coreBakeFX(coreGrenadeAtlas,false,true);[0,1,2,6,7,11,12,13,14,15,16].forEach(i=>releaseImage(coreImages[i]));coreReady=true;coreAssetButton();return true;
}).catch(e=>{console.error('Core asset load failed',e);coreFailed=true;coreAssetButton();return false}));}
function releaseCoreAssets(){if(!coreReady)return;coreReady=false;coreAssetPromise=null;core=null;coreAtlases=[];coreContainerAtlas=coreSwapAtlas=coreRootAtlas=coreGrenadeAtlas=null;coreImages.forEach((i,n)=>{if(n!==4)releaseImage(i)});coreAssetButton()}
window.addEventListener('allie-ready',coreAssetButton);coreAssetButton();
$('corePractice').onclick=()=>{if(coreFailed){location.reload();return}if(isTouch)fullScreen(true,false);startCore()};
const coreX=()=>p.x+p.w*.5,coreY=()=>p.y+p.h,coreDepth=y=>.81+.24*clamp((y-CORE_MIN_Y)/(CORE_MAX_Y-CORE_MIN_Y),0,1);
// Visual origins are raised to the hands; the floor-depth hitboxes are unchanged.
const coreAttackY=y=>y-96*coreDepth(y);
const coreEnemyAttackY=y=>y-78*coreDepth(y);
// Keep the entire depth lane playable while cropping the distant scenery.
// The camera follows player position, never the trajectory of a projectile.
function coreCamera(dt,reset=false){
 if(!core||!p)return;
 const target=dynamicCamera?(CORE_ROOMS[core.room].final?1.28:CORE_ZOOM):1;
 const ease=reset?1:1-Math.exp(-dt*7.5);
 core.viewZoom=(core.viewZoom||target)+(target-(core.viewZoom||target))*ease;
 const z=core.viewZoom,vw=W/z,vh=H/z;
 const ahead=clamp(p.vx*.10,-30,30);
 const x=clamp(coreX()+ahead-vw*.5,0,Math.max(0,W-vw));
 const high=coreY()-160*coreDepth(coreY())-p.jumpZ;
 const y=clamp(Math.min(H-vh,high-23),0,Math.max(0,H-vh));
 core.viewX=clamp((core.viewX||0)+(x-(core.viewX||0))*ease,0,Math.max(0,W-vw));
 core.viewY=clamp((core.viewY||0)+(y-(core.viewY||0))*ease,0,Math.max(0,H-vh));
 // Even a long dash or a sudden jump may not carry the player past the frame.
 const maxX=Math.max(0,W-vw),lo=clamp(coreX()-vw+66,0,maxX),hi=clamp(coreX()-66,0,maxX);
 core.viewX=clamp(core.viewX,Math.min(lo,hi),Math.max(lo,hi));
}
function coreHUD(){
 const alive=foes.filter(f=>!f.dead).length,room=CORE_ROOMS[core.room],waves=room.waves.length;
 best=(core.room+(core.cleared?1:(core.wave+(core.spawnDelay>0?0:1-alive/(core.waveCount||1)))/waves))/CORE_ROOMS.length;
 hud();$('progress').style.width=clamp(best*100,0,100)+'%';
 $('coreRoom').textContent=room.final?'ROOT PROCESS':'WAVE '+(core.wave+1)+'/'+waves;
 $('coreRemaining').textContent=core.cleared?'CLEAR':core.spawnDelay>0?'INCOMING':room.final?'FINAL BOSS':alive+' HOSTILES';
 const root=room.final?foes.find(f=>f.kind==='root'):null;
 $('bossHud').hidden=!root||root.dead;
 if(root){$('bossName').textContent='ROOT // SELF-REPLICATING MALWARE';$('bossBar').style.width=root.hp/root.max*100+'%';$('bossHP').textContent=root.hp+' / '+root.max;
  $('progress').style.width=clamp((core.room+1-root.hp/root.max)/CORE_ROOMS.length*100,0,100)+'%';
 }
}
function corePose(){
 if(p.hurtBlink>.28)return 15;if(p.special?.kind==='fist')return p.special.age<.07?8:10;if(p.special)return 14;
 if(core.action)return core.action.type==='rush'?11:core.action.type==='drop'?13:8+core.action.step-1;
 if(p.dash>0)return 11;if(p.jumpZ>0)return 12;
 if(Math.hypot(p.vx,p.vy)>22){
  const i=Math.floor(core.walk*8);
  if(Math.abs(p.vy)*1.35>Math.abs(p.vx))return (p.vy>0?4:6)+(i%2);
  return [1,2,3,2][i%4]
 }
 return 0;
}
function startCore(){
 if(!coreReady){cacheTitle();screenNote(coreFailed?'System Core artwork failed to load. Tap RETRY CORE ASSETS.':'Loading System Core artwork…');if(!coreFailed){const ticket=stageLoadRequest;loadCoreAssets().then(ok=>{if(ticket!==stageLoadRequest||state!=='title')return;if(ok)startCore();else screenNote('Core artwork could not load. Tap the stage again to retry.')})};return}
 campaignBeginStage(5);resetExchangeTiming();activeStage=5;state='play';document.documentElement.classList.remove('cachemode','memorymode','signalmode','storymode');document.documentElement.classList.add('coremode');
 exchange=null;story=null;exchangeQueue=[];exchangeSeen=new Set();chatterSeen=new Set();chatterQueue=[];dialogue=null;flags={};clearCombatInput();t=0;best=0;
 p={x:W*.13,y:390-90,w:42,h:90,vx:0,vy:0,facing:1,char:0,hp:6,energy:100,dry:0,ground:true,jumpZ:0,jumpV:0,dash:0,dashCd:0,attack:0,inv:0,hurtBlink:0,damageFlash:0,swap:0,comboT:0,specialCd:[0,0],special:null};
 platforms=[];gates=[];foes=[];shots=[];enemyShots=[];bits=[];pickups=[];checkpoints=[];boss={active:false,dead:false};
 core={room:0,wave:0,waveCount:0,cleared:false,spawnDelay:0,lead:null,secondary:null,secondaryDelay:0,strikeGap:0,action:null,buffer:0,combo:0,comboTime:0,comboRecover:0,walk:0,fx:[],crates:[],beams:[],bombs:[],finishTimer:0,hitstop:0,pulse:0,contactAge:1,contactFrom:0,contactOffsetX:0,contactOffsetY:0,fade:0,transition:0,roomStart:0,safeTalk:true,uid:0,ui:0};
 zoom=1;camera=cameraY=shake=flash=zoomPulse=0;impactCam=null;clearSwapSignal();
 for(const id of ['title','storyScene','dialog','exchangeOverlay','returnTitle','speech','bossHud','hint','cacheStats','postCounts','signalBoost'])$(id).hidden=true;
 $('hud').hidden=false;$('hud').inert=false;$('touch').hidden=!isTouch;$('coreStats').hidden=false;$('stageNumber').textContent='STAGE 05';$('stageTitle').textContent='SYSTEM CORE';
 coreBeginRoom(0,true);showStageReveal();last=performance.now();beep(380,.25,'triangle',.044,900)
}
function coreBeginRoom(i,opening=false){
 core.room=i;core.wave=0;core.cleared=false;core.spawnDelay=opening?1.35:.8;core.lead=core.secondary=null;core.secondaryDelay=1.5;core.strikeGap=0;
 core.action=null;core.buffer=core.combo=core.comboTime=core.comboRecover=0;core.fx=[];core.beams=[];core.bombs=[];core.finishTimer=0;core.safeTalk=opening||CORE_ROOMS[i].final;core.roomStart=t;core.transition=0;core.fade=opening?0:CORE_FADE_IN;core.walk=0;core.hitstop=0;core.contactAge=1;core.contactFrom=0;core.contactOffsetX=core.contactOffsetY=0;core.pulse=0;
 foes=[];shots=[];enemyShots=[];bits=[];pickups=[];
 core.crates=CORE_ROOMS[i].crate.map((x,j)=>({x:W*x,y:j%2?380:469,hp:2,broken:false,style:CORE_ROOMS[i].container}));
 Object.assign(p,{x:W*.27,y:408-p.h,vx:0,vy:0,jumpZ:0,jumpV:0,ground:true,attack:0,dash:0,special:null,hurtBlink:0,damageFlash:0,facing:1,inv:Math.max(p.inv,.8)});
 core.waveCount=CORE_ROOMS[i].waves[0].length;coreCamera(0,true);coreHUD();clearCombatInput();
 core.roomBanner=opening?0:2.25;$('hint').hidden=true;
 if(CORE_ROOMS[i].final&&!exchangeSeen.has('coreBoss')){queueExchange('coreBoss');core.spawnDelay=1.8;startQueuedExchange()}

}
function coreRespawn(){p.hp=6;p.energy=100;p.specialCd=[0,0];p.inv=1.5;clearSwapSignal();coreBeginRoom(core.room);resume()}
function coreResize(old){
 if(!core||!p||old<=0)return;
 let k=W/old;p.x*=k;if(p.special?.kind==='fist')p.special.prev=fistOrigin(5);for(const list of [foes,shots,enemyShots,bits,pickups,core.crates,core.fx,core.bombs])for(const f of list)if(Number.isFinite(f.x))f.x*=k;
 for(const b of core.beams){b.x*=k;b.end*=k}coreCamera(0,true);
}
function coreSpawn(){
 const types=CORE_ROOMS[core.room].waves[core.wave];
 if(CORE_ROOMS[core.room].final){coreRootSpawn();return}
 core.waveCount=types.length;
 // Alternate actual left/right entrances. A front pair and a rear pair
 // are separated by depth, and don't materialize on top of the player.
 const rear=p.facing>0?-1:1,first=core.wave%2===0?rear:-rear;
 foes=types.map((kind,i)=>{
  const q=CORE_TYPES[kind],side=i%2===0?first:-first, stagger=Math.floor(i/2)*54;
  return {id:++core.uid,kind,...q,max:q.hp,x:side<0?-32-stagger:W+32+stagger,y:[377,450,468,386][i],face:-side,side,entering:true,state:'idle',timer:.45+i*.16,stun:0,down:0,hit:0,kx:0,ky:0,collision:new Set(),dead:false,death:0,walk:0,moving:false,attacked:false}
 });
 core.lead=core.secondary=null;core.secondaryDelay=.74;core.strikeGap=.30;core.safeTalk=false;coreHUD();
}
function coreEffect(kind,x,y,char=0,size=1){
 const life=({slash:.29,burst:.30,ring:.67,land:.40,impact:.24,rush:.32,plasma:.48,hurt:.32,rootSweep:.48,grenadeImpact:.74})[kind]||.4;
 core.fx.push({kind,x,y,char,size,life,max:life,face:p.facing,seed:Math.random()*30});
 if(core.fx.length>26)core.fx.shift();
}
// A contact-only push-in. Ranged bolts still have a small freeze on impact,
// but they never move the camera, even when the third combo blast lands.
function coreHitStop(amount=.045,contact=false,target=null){
 core.hitstop=Math.max(core.hitstop,amount);
 if(contact){
  // Start from the current magnification, so a quick successive hit extends
  // the cinematic beat instead of snapping back to the wide view.
  core.contactFrom=coreContactZoom();core.contactAge=0;
  core.contactOffsetX=target?clamp((target.x-coreX())*.33,-48,48):0;
  core.contactOffsetY=target?clamp((target.y-coreY())*.25,-19,19):0;
  shake=Math.max(shake,2.7)
 }
}
function coreContactZoom(){
 if(!dynamicCamera||reducedBoltMotion)return 0;
 const age=core.contactAge,from=core.contactFrom||0;
 if(age>=.32)return 0;
 if(age<.055){const u=clamp(age/.055,0,1),ease=u*u*(3-2*u);return from+(CORE_CONTACT_PEAK-from)*ease}
 if(age<.095)return CORE_CONTACT_PEAK;
 return CORE_CONTACT_PEAK*Math.pow(1-clamp((age-.095)/.225,0,1),1.7)
}
function coreHurtEnemy(f,amount,knock=0,stun=.24,dir=p.facing,force=false,sourceChar=p.char){
 if(f.dead)return false;
 if(f.kind==='root')return coreRootHit(f,amount,sourceChar);
 // Firewall armor softens Allie's normal bolts, but no one is immune to a
 // well-timed finisher, dash, drop or special.
 if(f.kind==='brute'&&sourceChar===0&&!force)amount=Math.max(1,amount-1);
 f.hp-=amount;f.hit=.19;f.stun=Math.max(f.stun,stun);f.kx=dir*knock;f.knockDrag=knock>=550?4.6:6.5;f.ky=0;f.collision=new Set();f.state='stun';f.moving=false;
 if(knock>210)f.down=Math.max(f.down,.35);
 const col=sourceChar?'#cc7da3':'#7db8d5';
 particle(f.x,f.y-f.height*.49*coreDepth(f.y),col,5,142);coreEffect('impact',f.x,f.y-f.height*.45*coreDepth(f.y),sourceChar);impactSound(amount>=4||knock>=300);
 if(f.hp<=0){f.dead=true;f.death=.55;particle(f.x,f.y-f.height*.45*coreDepth(f.y),'#e1a56d',17,230);coreHUD()}
 return true
}
function coreCrateHit(q,amount){
 if(q.broken)return;q.hp-=amount;impactSound(q.hp<=0);particle(q.x,q.y-27,q.style?'#d97968':'#ffc279',8,120);
 if(q.hp<=0){q.broken=true;pickups.push({x:q.x,y:q.y,kind:'heart',age:0});particle(q.x,q.y-22,q.style?'#d67a6c':'#f1a865',25,240);}
}
function coreArea(x,y,rx,ry,damage,knock,stun,face=0,force=true){
 let hits=0,target=null;
 for(const f of foes){if(f.dead||Math.abs(f.y-y)>ry||Math.abs(f.x-x)>rx+20||(face&&face*(f.x-x)<-24))continue;
  if(coreHurtEnemy(f,damage,knock,stun,face||Math.sign(f.x-x)||1,force)){hits++;if(!target||Math.abs(f.x-x)<Math.abs(target.x-x))target=f}
 }
 for(const q of core.crates)if(!q.broken&&Math.abs(q.y-y)<ry+10&&Math.abs(q.x-x)<rx+23&&(!face||face*(q.x-x)>-22))coreCrateHit(q,damage);
 if(hits){coreHitStop(hits>1?.065:.045,true,target)}
 return hits
}
function coreHurt(dir){
 if(p.inv>0||p.special?.kind==='shield'||p.jumpZ>42)return false;
 campaignDamage(1);p.hp=Math.max(0,p.hp-1);p.inv=1.2;p.hurtBlink=.62;p.damageFlash=.53;coreEffect('hurt',coreX(),coreAttackY(coreY())-p.jumpZ,p.char,1.65);p.x=clamp(p.x+dir*35,32,W-p.w-30);p.dash=0;p.attack=0;core.action=null;core.combo=core.buffer=0;
 shake=7;flash=.13;particle(coreX(),coreY()-65-p.jumpZ,'#ff3248',24,240);particle(coreX(),coreY()-65-p.jumpZ,'#ffd4aa',9,210);damageSound();coreHUD();
 if(!p.hp){state='dead';modal('SIGNAL LOST','CONNECTION LOST','Reconnect at the start of this encounter.','RECONNECT','death')}
 return true
}
function coreStartAttack(){
 if(p.special||p.hurtBlink>.33||(p.char===1&&core.comboRecover>0))return false;
 if(core.action){if(core.action.type==='normal')core.buffer=.34;return false}
 let type=p.jumpZ>0?'drop':p.dash>0?'rush':'normal';
 if(type==='normal'){
  const step=core.comboTime>0?core.combo%3+1:1;
  const cost=step===3?26:14;
  if(p.char===0&&p.energy<cost){if(p.dry<=0){p.dry=.25;beep(100,.07,'triangle',.025,65)}return false}
  if(!p.char)p.energy-=cost;
  core.combo=step;core.comboTime=.65;
  core.action={type,step,age:0,duration:step===3?(p.char?.43:.39):.25,face:p.facing,done:false};
 }else{
  core.combo=core.comboTime=0;
  core.action={type,step:1,age:0,duration:type==='rush'?.33:1,face:p.facing,done:false,hit:new Set()};
  if(type==='drop'){p.jumpV=-650;p.dash=0}else{p.dash=Math.max(p.dash,.20);p.inv=Math.max(p.inv,.28);coreEffect('rush',coreX(),coreAttackY(coreY()),p.char,1.3);heroSound(p.char,1.14)}
 }
 p.attack=core.action.duration;return true
}
function coreBolt(step,face){
 const heavy=step===3,x=coreX()+face*36,y=coreY();
 shots.push({x,y,prev:x,vx:face*(heavy?640:720),life:1.3,damage:heavy?4:2,knock:heavy?320:65,heavy,finisher:heavy,face,age:0,seed:Math.random()*30,hit:new Set()});
 coreEffect('burst',x,coreAttackY(y),0,heavy?1.75:.82);heroSound(0,heavy?1.3:1);
}
function coreActionUpdate(dt){
 const a=core.action;if(!a)return;
 a.age+=dt;p.attack=Math.max(.001,a.duration-a.age);
 if(a.type==='drop'){
  if(!p.ground)return;
  if(!a.done){a.done=true;a.age=0;a.duration=.24;coreArea(coreX(),coreY(),118,70,4,300,.75);coreEffect('land',coreX(),coreY(),p.char,1.5);dropSound()}
 }else if(a.type==='rush'){
  for(const f of foes)if(!f.dead&&!a.hit.has(f)&&Math.abs(f.x-coreX())<90&&Math.abs(f.y-coreY())<48){a.hit.add(f);if(coreHurtEnemy(f,3,380,.85,a.face,true))coreHitStop(.06,true,f)}
  if(!a.done){a.done=true;for(const q of core.crates)if(Math.abs(q.x-coreX())<85&&Math.abs(q.y-coreY())<50)coreCrateHit(q,2)}
 }else if(!a.done&&a.age>=.07){
  a.done=true;
  if(p.char){
   const heavy=a.step===3;coreArea(coreX(),coreY(),heavy?162:127,heavy?53:42,heavy?4:2,heavy?580:100,heavy?.78:.3,a.face);
   coreEffect('slash',coreX(),coreAttackY(coreY()),1,heavy?1.38:1);heroSound(1,heavy?1.28:1);
  }else coreBolt(a.step,a.face);
 }
 if(a.age>=a.duration){
  core.action=null;p.attack=0;
  // Finishers open a short breathing window, including against a cornered foe.
  // Movement, jumping, dodging and switching remain available.
  if(p.char===1&&a.type==='normal'&&a.step===3){core.comboRecover=.34;core.combo=core.comboTime=core.buffer=0}
  else if(core.buffer>0){core.buffer=0;coreStartAttack()}
 }
}
function coreSpecial(){
 if(p.special||p.specialCd[p.char]>0||p.hurtBlink>.33)return;
 if(p.char===1){fistStart();return}
 p.specialCd[p.char]=CORE_CD[p.char];p.attack=0;core.action=null;core.combo=core.comboTime=core.buffer=0;
 p.special={kind:'shield',age:0,hit:new Set(),x:coreX(),y:coreY()};
 p.inv=Math.max(p.inv,p.char?.50:.78);
 coreEffect('ring',coreX(),coreY()-12,p.char,p.char?2.15:1.3);
 heroSound(p.char,1.35);specialHud();
}
function coreSpecialUpdate(dt){
 const s=p.special;if(!s)return;if(s.kind==='fist'){fistUpdate(dt);return}s.age+=dt;
 let rx=s.kind==='shield'?142:Math.min(232,30+s.age*480),ry=s.kind==='shield'?76:rx*.5;
 for(const f of foes)if(!f.dead&&!s.hit.has(f)&&Math.abs(f.x-coreX())<rx+20&&Math.abs(f.y-coreY())<ry){
  s.hit.add(f);if(coreHurtEnemy(f,s.kind==='shield'?2:5,s.kind==='shield'?345:430,.92,Math.sign(f.x-coreX())||p.facing,true))coreHitStop(.04,true,f)
 }
 for(const q of core.crates)if(!q.broken&&!s.hit.has(q)&&Math.abs(q.x-coreX())<rx&&Math.abs(q.y-coreY())<ry){s.hit.add(q);coreCrateHit(q,2)}
 if(s.age>(s.kind==='shield'?.72:.63))p.special=null;
}
function coreFoes(dt){
 if(CORE_ROOMS[core.room].final){coreRootUpdate(dt);return}
 core.strikeGap=Math.max(0,core.strikeGap-dt);core.secondaryDelay=Math.max(0,core.secondaryDelay-dt);
 const living=foes.filter(f=>!f.dead);
 if(!living.some(f=>f.id===core.lead)){core.lead=living.slice().sort((a,b)=>Math.hypot(a.x-coreX(),(a.y-coreY())*2)-Math.hypot(b.x-coreX(),(b.y-coreY())*2))[0]?.id??null;core.secondary=null;core.secondaryDelay=.55}
 if(core.secondaryDelay<=0&&!living.some(f=>f.id===core.secondary)&&living.length>1){
  const lead=living.find(f=>f.id===core.lead),side=Math.sign((lead?.x??coreX())-coreX());
  const candidates=living.filter(f=>f.id!==core.lead);
  core.secondary=(candidates.find(f=>Math.sign(f.x-coreX())!==side)||candidates[0])?.id??null;
 }
 for(const f of foes){
  f.hit=Math.max(0,f.hit-dt);f.stun=Math.max(0,f.stun-dt);f.down=Math.max(0,f.down-dt);f.timer-=dt;f.moving=false;
  if(f.dead){f.death=Math.max(0,f.death-dt);f.x=clamp(f.x+f.kx*dt,37,W-35);f.kx*=Math.exp(-dt*7);continue}
  if(f.entering&&(f.stun>0||f.down>0)){f.entering=false;f.x=clamp(f.x,37,W-35)}
  if(f.entering){
   // Visible ingress is movement, not a teleport. Delay aggression until the
   // enemy is inside the belt and has given the player a readable approach.
   f.face=-f.side;f.x+=f.face*f.speed*1.18*dt;f.walk+=dt;f.moving=true;
   if((f.side<0&&f.x>=37)||(f.side>0&&f.x<=W-35)){
    f.entering=false;f.x=clamp(f.x,37,W-35);f.timer=Math.max(f.timer,.32);
   }
   continue;
  }
  if(Math.abs(f.kx)>10){
   f.x=clamp(f.x+f.kx*dt,37,W-35);
   if(Math.abs(f.kx)>175)for(const other of living)if(other!==f&&!other.dead&&!f.collision.has(other.id)&&Math.abs(other.x-f.x)<47&&Math.abs(other.y-f.y)<26){f.collision.add(other.id);coreHurtEnemy(other,1,Math.sign(f.kx)*160,.4,Math.sign(f.kx),true);coreEffect('impact',other.x,other.y-50,p.char)}
   f.kx*=Math.exp(-dt*(f.knockDrag||6.5))
  }
  if(f.stun>0||f.down>0){f.state='stun';continue}
  if(f.state==='stun'){f.state='recover';f.timer=.23}
  const dx=coreX()-f.x,dy=coreY()-f.y;
  if(f.ranged&&(f.state==='wind'||f.state==='strike'))f.face=f.fireDir||f.face;else f.face=Math.sign(dx)||f.face;
  const token=f.id===core.lead||f.id===core.secondary;
  if(f.state==='wind'){
   if(f.timer<=0){
    f.state='strike';f.timer=.20;core.strikeGap=.36;
    if(f.ranged){
     // A shooter commits to exactly the direction and lane it telegraphed.
     // Crossing behind the muzzle no longer makes the bullet turn around.
     const dir=f.fireDir||f.face||1,lane=f.fireLane??f.y;
     core.beams.push({x:f.x+dir*30,end:dir>0?W:0,y:lane,dir,life:CORE_BEAM_LIFE,age:0,hit:false});enemyFireSound()
    }
    else {enemySwipeSound(f.kind==='brute');if(Math.abs(dx)<f.range+24&&Math.abs(dy)<f.depth+8)coreHurt(Math.sign(dx)||1)}
   }
   continue
  }
  if(f.state==='strike'){if(f.timer<=0){f.state='recover';f.timer=f.kind==='brute'?1.05:.80}continue}
  if(f.state==='recover'){if(f.timer>0)continue;f.state='idle'}
  const canAttack=token&&Math.abs(dx)<f.range&&Math.abs(dy)<f.depth&&core.strikeGap<=0&&!living.some(o=>o!==f&&(o.state==='wind'||o.state==='strike'));
  if(canAttack&&f.timer<=0){
   f.state='wind';f.timer=f.wind;
   if(f.ranged){f.fireDir=f.face;f.fireLane=f.y}
   continue
  }
  let goalX,goalY;
  if(token){goalX=coreX()-f.face*(f.ranged?Math.min(250,W*.29):f.range*.73);goalY=coreY()}
  else {
   // Preserve the side the foe entered from; if the player crosses it,
   // reorient to the nearer flank instead of conga-lining across the player.
   const side=Math.abs(f.x-coreX())>50?Math.sign(f.x-coreX()):f.side;
   goalX=clamp(coreX()+side*(106+f.id%3*19),42,W-42);
   goalY=clamp(coreY()+(f.id%2?-56:56),CORE_MIN_Y,CORE_MAX_Y)
  }
  let vx=goalX-f.x,vy=goalY-f.y;
  for(const o of living)if(o!==f&&Math.abs(o.x-f.x)<56&&Math.abs(o.y-f.y)<32){vx+=(f.x-o.x)*.65;vy+=(f.y-o.y)*.65}
  if(Math.hypot(vx,vy)>13){let norm=Math.max(1,Math.hypot(vx,vy*1.4)),s=f.speed*(token?1:.90);f.x=clamp(f.x+vx/norm*s*dt,37,W-35);f.y=clamp(f.y+vy/norm*s*.85*dt,CORE_MIN_Y,CORE_MAX_Y);f.moving=true;f.walk+=dt}
 }
}
function coreShots(dt){
 for(const s of shots){
  s.age+=dt;s.prev=s.x;s.x+=s.vx*dt;s.life-=dt;const pad=s.finisher?43:35;
  for(const q of core.crates)if(!q.broken&&Math.abs(q.y-s.y)<37&&Math.abs(q.x-s.x)<35&&!s.hit.has(q)){s.hit.add(q);coreCrateHit(q,s.damage);if(!s.heavy)s.life=0}
  for(const f of foes){if(s.life<=0||f.dead||f.hidden||s.hit.has(f)||Math.abs(f.y-s.y)>(s.finisher?62:s.heavy?54:39)||f.x<Math.min(s.prev,s.x)-pad||f.x>Math.max(s.prev,s.x)+pad)continue;
   s.hit.add(f);if(coreHurtEnemy(f,s.damage,s.knock,s.heavy?.82:.27,s.face,s.heavy,0))coreHitStop(s.heavy?.035:.018,false);if(!s.heavy||f.kind==='root')s.life=0
  }
 }
 for(const s of enemyShots){
  s.age+=dt;s.x+=s.vx*dt;s.life-=dt;
  if(p.special?.kind==='shield'&&Math.abs(s.x-coreX())<148&&Math.abs(s.y-coreY())<78){
   shots.push({x:s.x,prev:s.x,y:s.y,vx:-s.vx*2,life:1.4,damage:3,knock:250,heavy:true,face:-Math.sign(s.vx),age:0,seed:12,hit:new Set()});s.life=0;coreEffect('impact',s.x,coreEnemyAttackY(s.y),0);
  }else if(Math.abs(s.x-coreX())<27&&Math.abs(s.y-coreY())<28&&p.jumpZ<45){if(coreHurt(Math.sign(s.vx)))s.life=0}
 }
 shots=shots.filter(s=>s.life>0&&s.x>-130&&s.x<W+130);enemyShots=enemyShots.filter(s=>s.life>0&&s.x>-100&&s.x<W+100);
}
function coreUpdate(dt){
 if(!core||state!=='play')return;t+=dt;coreCamera(dt);
 if(core.finishTimer>0){
  core.finishTimer-=dt;for(const f of core.fx)f.life-=dt;core.fx=core.fx.filter(f=>f.life>0);
  for(const b of bits){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=160*dt;b.life-=dt}bits=bits.filter(b=>b.life>0);
  shake=Math.max(0,shake-dt*14);flash=Math.max(0,flash-dt);
  if(core.finishTimer<=0)coreEnding();return
 }core.contactAge=Math.min(1,core.contactAge+dt);
 if(stageRevealTime>0){stageRevealTime=Math.max(0,stageRevealTime-dt);const v=stageRevealTime,n=clamp(Math.min((2.7-v)/.2,v/.62),0,1);$('stageReveal').style.opacity=n;if(v<=0){$('stageReveal').hidden=true;queueExchange('coreOpen');startQueuedExchange()}return}
 if(startQueuedExchange())return;
 if(core.transition>0){
  // Hold the camera and the player still. Fade the old room completely to
  // black, change rooms only behind the black frame, then fade back in.
  core.transition=Math.max(0,core.transition-dt);
  if(core.transition<=0){
   if(core.room+1<CORE_ROOMS.length)coreBeginRoom(core.room+1);
   else coreEnding()
  }
  return
 }
 if(core.hitstop>0){core.hitstop=Math.max(0,core.hitstop-dt);return}
 core.roomBanner=Math.max(0,(core.roomBanner||0)-dt);core.fade=Math.max(0,core.fade-dt);core.pulse=Math.max(0,core.pulse-dt*3);
 // Reveal the chamber before starting the safe, pre-fight exchange.
 if(core.safeTalk&&CORE_ROOMS[core.room].final&&exchangeQueue.includes('coreBoss')){clearCombatInput();if(core.fade<=.06)startQueuedExchange();return}
 for(const k of ['dash','dashCd','inv','hurtBlink','damageFlash','swap','comboT','dry'])p[k]=Math.max(0,p[k]-dt);
 core.comboTime=Math.max(0,core.comboTime-dt);core.buffer=Math.max(0,core.buffer-dt);core.comboRecover=Math.max(0,core.comboRecover-dt);
 p.energy=Math.min(100,p.energy+21*dt);p.specialCd=p.specialCd.map(cd=>Math.max(0,cd-dt));
 if(edgeKey('switch')&&switchHero()){core.action=null;core.combo=core.comboTime=core.buffer=0;core.pulse=.72}
 let ax=(held.right?1:0)-(held.left?1:0),ay=(held.down?1:0)-(held.up?1:0);
 if(!ax)ax=signalStick.x;if(!ay)ay=signalStick.y;let norm=Math.max(1,Math.hypot(ax,ay));ax/=norm;ay/=norm;
 if(Math.abs(ax)>.16&&!core.action&&!p.special&&p.dash<=0)p.facing=Math.sign(ax);
 const dodge=edgeKey('dash'),leap=edgeKey('jump');
 // Once the punch has landed, permit a defensive cancel specifically
 // during ROOT's clearly announced counterattack.
 if((dodge&&p.dashCd<=0||leap&&p.ground)&&core.action?.type==='normal'&&core.action.done&&foes.some(f=>f.kind==='root'&&f.state==='wind')){
  core.action=null;p.attack=0;core.combo=core.comboTime=core.buffer=0
 }
 if(dodge&&p.dashCd<=0&&!p.special&&!core.action){p.dash=.24;p.dashCd=.73;p.inv=Math.max(p.inv,.27);p.dashX=ax||(!ay?p.facing:0);p.dashY=ay;let n=Math.hypot(p.dashX,p.dashY)||1;p.dashX/=n;p.dashY/=n;coreEffect('rush',coreX(),coreAttackY(coreY()),p.char);dashSound()}
 if(leap&&p.ground&&!p.special&&!core.action){p.ground=false;p.jumpV=460;p.jumpZ=1;beep(390,.09,'triangle',.025,560)}
 if(edgeKey('special'))coreSpecial();
 if(edgeKey('attack'))coreStartAttack();
 // Holding a button repeats standard attacks; fast taps intentionally chain.
 else if(held.attack&&!core.action&&!p.special)coreStartAttack();
 const sp=p.char?277:246,slow=p.special?.kind==='shield'?.42:p.special?.kind==='fist'?.62:core.action?.type==='normal'?.4:1;
 const ease=1-Math.exp(-dt*15);
 if(p.dash>0){p.vx=p.dashX*680;p.vy=p.dashY*390}
 else {p.vx+=(ax*sp*slow-p.vx)*ease;p.vy+=(ay*sp*.65*slow-p.vy)*ease}
 p.x=clamp(p.x+p.vx*dt,22,W-p.w-(core.cleared?0:26));p.y=clamp(p.y+p.vy*dt,CORE_MIN_Y-p.h,CORE_MAX_Y-p.h);
 if(!p.ground){p.jumpZ+=p.jumpV*dt;p.jumpV-=1150*dt;if(p.jumpZ<=0){p.jumpZ=p.jumpV=0;p.ground=true}}
 if(Math.hypot(p.vx,p.vy)>22)core.walk+=dt;
 coreActionUpdate(dt);coreSpecialUpdate(dt);coreFoes(dt);if(state!=='play')return;coreShots(dt);coreBeamUpdate(dt);if(state!=='play'||core.finishTimer>0)return;
 for(const q of pickups){q.age+=dt;if(!q.used&&p.hp<6&&Math.abs(q.x-coreX())<44&&Math.abs(q.y-coreY())<37&&p.jumpZ<40){q.used=true;p.hp++;coreHUD();beep(800,.14,'sine',.035,1200)}}
 pickups=pickups.filter(q=>!q.used);
 for(const b of bits){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=160*dt;b.life-=dt}bits=bits.filter(b=>b.life>0);
 for(const f of core.fx)f.life-=dt;core.fx=core.fx.filter(f=>f.life>0);
 if(core.spawnDelay>0){core.spawnDelay-=dt;if(core.spawnDelay<=0){core.spawnDelay=0;coreSpawn()}}
 else if(!core.cleared&&foes.length&&foes.every(f=>f.dead)&&foes.every(f=>f.death<=.12)&&!enemyShots.length&&!core.beams.length){
  if(core.wave+1<CORE_ROOMS[core.room].waves.length){core.wave++;core.spawnDelay=1.12;coreHUD()}
  else{core.cleared=true;coreHUD();beep(560,.23,'triangle',.05,1150)}
 }
 if(core.cleared&&p.x>W-p.w-14&&ax>.13){core.transition=CORE_FADE_OUT;p.vx=p.vy=0;core.contactAge=1;clearCombatInput()}
 shake=Math.max(0,shake-dt*22);flash=Math.max(0,flash-dt);
 core.ui+=dt;if(core.ui>.12){energyHud();specialHud();core.ui=0}
}
function coreShadow(x,y,w,alpha=.42){g.save();g.globalAlpha=alpha;g.fillStyle='#05040a';g.beginPath();g.ellipse(x,y+1,w,w*.23,0,0,Math.PI*2);g.fill();g.restore()}
function coreSprite(atlas,index,x,y,height,face=1,alpha=1,baseIndex=0){
 const a=coreAtlases[atlas];if(!a)return;
 const f=a.frames[index],base=a.frames[baseIndex],scale=height/base.h;
 const w=f.w*scale,h=f.h*scale;
 g.save();g.globalAlpha=alpha;g.translate(x,y);if(face<0)g.scale(-1,1);g.drawImage(a.tex,f.x,f.y,f.w,f.h,-w*.5,-h,w,h);g.restore()
}
function coreCrateArt(q){
 if(q.broken||!coreContainerAtlas)return;
 const z=coreDepth(q.y),a=coreContainerAtlas,index=(q.style||0)*2+(q.hp===1?1:0);
 const f=a.frames[index],ref=a.frames[(q.style||0)*2],scale=62*z/ref.h,w=f.w*scale,h=f.h*scale;
 coreShadow(q.x,q.y,w*.54);
 g.drawImage(a.tex,f.x,f.y,f.w,f.h,q.x-w*.5,q.y-h,w,h)
}
function coreHealthArt(q){
 const k=1+.08*Math.sin(t*5),y=q.y-16+Math.sin(t*3)*3;
 g.save();g.translate(q.x,y);g.scale(k,k);g.shadowColor='#ff5a9e';g.shadowBlur=12;g.fillStyle='#ff609e';g.beginPath();g.moveTo(0,14);g.bezierCurveTo(-32,-3,-14,-22,0,-10);g.bezierCurveTo(14,-22,32,-3,0,14);g.fill();g.shadowBlur=0;g.fillStyle='#fff0fa';g.fillRect(-3,-7,6,15);g.fillRect(-8,-2,16,5);g.restore()
}
function coreEnemyWarning(f){
 if(f.dead||f.state!=='wind')return;
 g.save();
 if(f.ranged){
  const dir=f.fireDir||f.face||1,lane=f.fireLane??f.y,start=f.x+dir*30;
  const end=dir>0?W:0;
  const lo=Math.min(start,end),len=Math.abs(end-start),y=coreEnemyAttackY(lane);
  const charge=1-clamp(f.timer/f.wind,0,1);
  // Floor lane and directional segmented aim line accurately match the
  // projectile's fixed lane. No proximity circle for ranged attacks.
  g.globalAlpha=.09+.10*charge;rect(lo,lane-24,len,48,'#ff5538');
  g.globalAlpha=.30+.24*charge;g.strokeStyle='#ff9460';g.lineWidth=1.6;
  g.setLineDash([12,9]);g.lineDashOffset=reducedBoltMotion?0:-dir*t*36;
  g.beginPath();g.moveTo(start,lane);g.lineTo(end,lane);g.stroke();
  g.globalAlpha=.37+.25*charge;g.lineWidth=2;g.strokeStyle='#ffac67';
  g.beginPath();g.moveTo(start,y);g.lineTo(end,y);g.stroke();g.setLineDash([]);
  g.globalAlpha=.40+.20*charge;g.strokeStyle='#ffe2a6';g.lineWidth=2;
  for(let at=48;at<len-7;at+=80){
   const xx=start+dir*at;g.beginPath();g.moveTo(xx-dir*6,y-4);g.lineTo(xx,y);g.lineTo(xx-dir*6,y+4);g.stroke()
  }
  g.globalAlpha=.43;g.fillStyle='#ff9c56';g.fillRect(start-3,y-3,6,6)
 }else{
  g.globalAlpha=.48+.14*(1-clamp((f.timer??0)/(f.wind||1),0,1));g.strokeStyle='#ffae62';g.fillStyle='#ff542222';g.lineWidth=1.8;g.beginPath();g.ellipse(f.x,f.y,f.range*.75,37,0,0,Math.PI*2);g.fill();g.stroke()
 }
 g.restore()
}
function coreEnemyArt(f){
 if(f.dead&&f.death<=0)return;
 const z=coreDepth(f.y),idx=f.row*4+(f.dead||f.down>0||f.stun>0?3:f.state==='wind'||f.state==='strike'?2:f.moving&&Math.floor(f.walk*6)%2?1:0);
 if(!f.dead)coreShadow(f.x,f.y,(f.kind==='crawler'?44:31)*z);
 const a=f.dead?f.death/.55:1;
 // Enemy sheet faces left, inverse from hero reference.
 coreSprite(2,idx,f.x,f.y,f.height*z,-f.face,a,f.row*4);
 if(!f.dead&&f.hp<f.max){let w=39*z,y=f.y-f.height*z-8;rect(f.x-w/2,y,w,3,'#170d14');rect(f.x-w/2,y,w*f.hp/f.max,3,'#ff9c55')}
 if(f.state==='wind'){g.save();g.globalAlpha=.76;g.font='900 20px Arial';g.fillStyle='#ffd68a';g.textAlign='center';g.fillText('!',f.x,f.y-f.height*z-12);g.restore()}
}
function corePlayerArt(){
 const x=coreX(),y=coreY(),z=coreDepth(y),index=corePose(),h=160*z;
 coreShadow(x,y,31*z,.43*(1-p.jumpZ/260));
 if(p.swap>0&&coreSwapAtlas){
  const age=clamp(1-p.swap/SWAP_TIME,0,1),index=p.char*2+(age>.29?1:0);
  const fr=coreSwapAtlas.frames[index],height=255*z,width=Math.min(158,height*fr.w/fr.h);
  const fade=clamp((1-age)/.46,0,1);
  corePaintFX(coreSwapAtlas,index,x-9*p.facing,y-p.jumpZ-height*.5+4,width,height,.90*fade);
 }
 if(p.dash>0)for(let i=3;i>0;i--)coreSprite(p.char,11,x-p.facing*i*19,y-p.jumpZ,h,p.facing,.09*(4-i));
 const red=p.damageFlash>0&&(reducedBoltMotion||p.damageFlash>.43||Math.floor(p.damageFlash*11)%2===0);
 g.save();
 if(red)g.filter='grayscale(1) sepia(1) saturate(8) hue-rotate(318deg) brightness(1.34)';
 coreSprite(p.char,index,x,y-p.jumpZ,h,(index>=4&&index<=7)?1:p.facing,1);
 g.restore();
 if(p.special?.kind==='shield'){
  const sy=y-p.jumpZ-h*.48;
  const age=p.special.age,fade=clamp(Math.min(age/.07,(.72-age)/.12),0,1);
  coreFXStamp(14,x,sy,252,212,.79*fade,1,0)
 }else if(p.special?.kind==='fist')fistArt(p.special);
}
// Use the original Signal Stream's pre-rendered blue / hostile bolt
// sprites. Layer a softly painted trail behind the player's bolt, rather
// than drawing hard outlines or overexposed white polygons.
function coreFXStamp(index,x,y,w,h,alpha=1,face=1,rotate=0){
 corePaintFX(coreFXAtlas,index,x,y,w,h,alpha,face,rotate);
}
function corePaintFX(a,index,x,y,w,h,alpha=1,face=1,rotate=0){
 if(!a||alpha<=0)return;
 const f=a.frames[index];if(!f)return;
 if(h==null)h=w*f.h/f.w;
 g.save();g.translate(x,y);g.scale(face,1);if(rotate)g.rotate(rotate);
 g.globalAlpha*=Math.min(1,alpha*1.13);
 if(f.stamp){
  const px=f.pad*w/f.w,py=f.pad*h/f.h;
  g.drawImage(f.stamp,-w*.5-px,-h*.5-py,w+2*px,h+2*py)
 }else g.drawImage(a.tex,f.x,f.y,f.w,f.h,-w*.5,-h*.5,w,h);
 g.restore()
}
function coreProjectile(s,enemy=false){
 const x=s.x,y=enemy?coreEnemyAttackY(s.y):coreAttackY(s.y),heavy=s.heavy&&!enemy,z=coreDepth(s.y),face=Math.sign(s.vx)||1;
 const frame=reducedBoltMotion?0:Math.floor((s.age||0)*26+(s.seed||0))%8;
 const large=heavy&&s.finisher,w=(large?124:heavy?100:62)*z;
 if(!enemy)coreFXStamp(12,x-face*w*.27,y,w,large?40*z:heavy?33*z:23*z,.80,face);
 const old=signalBoltFrames?.[enemy?1:0]?.[frame];
 if(old){
  const scale=z*(large?1.51:heavy?1.30:enemy?1.04:1.02);
  g.save();g.translate(x,y);g.scale(face*scale,scale);g.globalAlpha=enemy?.76:heavy?.76:.79;
  g.drawImage(old,-78,-43);g.restore()
 }else if(enemy)coreFXStamp(7,x,y,39*z,19*z,.72,face)
}
function coreFXArt(f){
 const a=clamp(f.life/f.max,0,1),u=1-a,alpha=clamp(a*1.6,0,1),char=f.char,face=f.face||1;
 if(f.kind==='grenadeImpact'&&coreGrenadeAtlas){
  // Six sequential painted frames: sharp contact, rising data plume,
  // expanding shockwave, then decaying corruption. Align the base on the
  // target's floor plane so each blast reads as a real grenade impact.
  const i=reducedBoltMotion?2:u<.10?0:u<.23?1:u<.40?2:u<.60?3:u<.80?4:5;
  const fr=coreGrenadeAtlas.frames[3+i],w=[89,136,170,188,180,166][i]*f.size;
  const h=Math.min(163*f.size,w*fr.h/fr.w),fade=clamp((1-u)/.25,0,1);
  corePaintFX(coreGrenadeAtlas,3+i,f.x,f.y+9-h*.5,w,h,.92*fade)
 }else if(f.kind==='hurt'){
  const w=66*f.size*(.7+u*.5);
  g.save();g.filter='sepia(1) saturate(8) hue-rotate(319deg) brightness(1.26)';coreFXStamp(u<.36?6:7,f.x,f.y,w,null,.95*alpha);g.restore();
 }else if(f.kind==='rootSweep'){
  const w=CORE_ROOT_SWEEP_X*2*(.65+u*.35);
  g.save();g.filter='sepia(1) saturate(5) hue-rotate(343deg) brightness(1.20)';
  coreFXStamp(10+(u>.45?1:0),f.x,f.y,w,CORE_ROOT_SWEEP_Y*2*(.65+u*.35),.88*alpha);g.restore()
 }else if(f.kind==='plasma'){
  const r=(27+u*84)*f.size,frame=reducedBoltMotion?0:Math.min(7,Math.floor(u*8));
  g.save();g.globalAlpha=alpha*.8;glow(f.x,f.y,r,'#ff742c9a');
  const stamp=signalBoltFrames?.[1]?.[frame];
  if(stamp){for(let i=0;i<5;i++){g.save();g.translate(f.x,f.y);g.rotate(i*Math.PI*2/5+u*.2);g.scale(r/84,r/96);g.drawImage(stamp,-78,-43);g.restore()}}
  g.restore()
 }else if(f.kind==='slash'){
  const index=Math.min(3,Math.floor(u*4));
  // Each painted crescent is a genuine successive frame. The first is
  // shorter, the middle two extend, and the last dissolves into soft data.
  const fr=coreFXAtlas.frames[index],ref=coreFXAtlas.frames[2];
  const w=123*f.size*fr.w/ref.w, h=w*fr.h/fr.w;
  coreFXStamp(index,f.x+face*(20+w*.48),f.y,w,h,.84*alpha,face);
 }else if(f.kind==='ring'||f.kind==='land'){
  const r=(24+u*(f.kind==='ring'?85:62))*f.size,w=r*2;
  const index=(char?10:8)+(u>.42?1:0);
  if(f.kind==='ring'&&char){
   // Pink nova is a dense, painted spiral; flatten it to the ground plane.
   coreFXStamp(15,f.x,f.y,w,w*.49,.77*alpha,1,reducedBoltMotion?0:u*.19);
   coreFXStamp(index,f.x,f.y,w,w*.27,.37*alpha);
  }else coreFXStamp(index,f.x,f.y,w,w*.29,.77*alpha);
 }else if(f.kind==='rush'){
  const w=128*f.size*(.84+u*.2);
  coreFXStamp(char?13:12,f.x-face*w*.28,f.y,w,w*.44,.75*alpha,face);
 }else{
  const index=(char?6:4)+(u>.38?1:0);
  const w=(f.kind==='burst'?44:35)*f.size*(.66+u*.65);
  coreFXStamp(index,f.x,f.y,w,null,.82*alpha,face)
 }
}
function coreScreenSignals(z,x0,y0){
 // Keep important direction markers in screen space when the tighter camera
 // crops out a hostile or the exit. Warnings never cover the attack buttons.
 const projectX=x=> (x-x0)*z;
 const exposed=foes.find(f=>f.kind==='root'&&!f.dead&&f.state==='recover'&&f.kernel>0);
 if(exposed){
  const sx=projectX(exposed.x),on=sx>60&&sx<W-60;
  const dir=sx<W*.5?-1:1,x=on?sx:(dir<0?43:W-43),y=on?clamp((exposed.y-exposed.height*coreDepth(exposed.y)-y0)*z-5,116,H*.48):clamp((coreEnemyAttackY(exposed.y)-y0)*z,H*.32,H*.58);
  g.save();g.translate(x,y);g.globalAlpha=reducedBoltMotion?.94:.86+.12*Math.sin(t*6);g.shadowColor='#70ffdc';g.shadowBlur=13;g.fillStyle='#a2ffed';
  g.beginPath();if(on){g.moveTo(0,15);g.lineTo(-12,-1);g.lineTo(12,-1)}else{g.moveTo(dir*20,0);g.lineTo(-dir*8,-13);g.lineTo(-dir*8,13)}g.closePath();g.fill();
  g.shadowBlur=0;g.font='900 14px Arial';g.textAlign='center';g.strokeStyle='#071827';g.lineWidth=4;g.strokeText('CORE',0,on?-13:29);g.fillText('CORE',0,on?-13:29);g.restore()
 }
 const sides=[-1,1];
 for(const side of sides){
  const outside=foes.filter(f=>!f.dead&&!f.hidden&&f!==exposed&&(side<0?projectX(f.x)<-14:projectX(f.x)>W+14));
  if(!outside.length)continue;
  const threat=outside.some(f=>f.state==='wind'||f.state==='strike');
  const x=side<0?24:W-24,y=H*.47;
  g.save();g.translate(x,y);g.globalAlpha=.83+.13*Math.sin(t*7);g.fillStyle=threat?'#fff1c2':'#ff934c';
  g.shadowColor='#ff542b';g.shadowBlur=8;g.beginPath();g.moveTo(side*14,0);g.lineTo(-side*8,-10);g.lineTo(-side*8,10);g.closePath();g.fill();
  g.shadowBlur=0;g.font='900 13px Arial';g.textAlign='center';g.fillText(String(outside.length),0,24);g.restore()
 }
 if(core.cleared&&!CORE_ROOMS[core.room].final){const a=.72+.28*Math.sin(t*5),x=W-93;g.save();g.globalAlpha=a;g.textAlign='center';g.font='900 italic 33px Arial';g.strokeStyle='#0a080e';g.lineWidth=5;g.strokeText('MOVE!',x,155);g.fillStyle='#ffd67c';g.fillText('MOVE!',x,155);g.font='900 41px Arial';g.fillText('➜',x+21,189);g.restore()}
 if(core.roomBanner>0&&!CORE_ROOMS[core.room].final){g.save();g.globalAlpha=clamp(core.roomBanner/.48,0,1);g.textAlign='center';g.fillStyle='#ffe2bf';g.font='900 italic 25px Arial';g.fillText(CORE_ROOMS[core.room].name,W*.5,H*.30);g.restore()}
 if(core.spawnDelay>0&&!core.safeTalk&&stageRevealTime<=0){g.save();g.textAlign='center';g.font='900 italic 18px Arial';g.fillStyle='#ffd8a5';g.fillText('REINFORCEMENTS',W*.5,150);g.restore()}
}
function coreDraw(){
 if(!p||!core||!coreReady)return;
 const bg=coreBackgrounds[CORE_ROOMS[core.room].background],base=core.viewZoom||CORE_ZOOM,contact=coreContactZoom(),pulse=contact+(dynamicCamera&&!reducedBoltMotion?core.pulse*.012:0),z=base*(1+pulse);
 const centerX=coreX()+(contact>0?core.contactOffsetX||0:0),centerY=coreAttackY(coreY())+(contact>0?core.contactOffsetY||0:0);
 const x0=clamp((core.viewX||0)+(centerX-(core.viewX||0))*(1-base/z),0,Math.max(0,W-W/z));
 const y0=clamp((core.viewY||0)+(centerY-(core.viewY||0))*(1-base/z),0,Math.max(0,H-H/z));
 rect(0,0,W,H,'#161220');g.save();
 g.translate(-x0*z+(shake?rnd(-shake,shake)*.35:0),-y0*z);g.scale(z,z);
 // Track the fighter smoothly within the locked world; depth and hitboxes
 // remain in world coordinates, even at the tighter magnification.
 g.drawImage(bg,0,0,W,H);

 g.save();g.globalAlpha=.16;g.strokeStyle='#ff984d';g.lineWidth=1;
 for(let i=0;i<5;i++){let y=CORE_MIN_Y+i*(CORE_MAX_Y-CORE_MIN_Y)/4;g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke()}g.restore();
 if(!core.cleared){g.save();g.fillStyle='#f6415521';g.fillRect(W-13,CORE_MIN_Y-12,13,CORE_MAX_Y-CORE_MIN_Y+33);g.strokeStyle='#ff755e8a';g.lineWidth=3;g.beginPath();g.moveTo(W-11,CORE_MIN_Y-12);g.lineTo(W-11,CORE_MAX_Y+21);g.stroke();g.restore()}
 for(const f of foes)if(f.kind==='root')coreRootWarning(f);else coreEnemyWarning(f);
 for(const b of core.bombs)coreBombWarning(b);
 const objects=[...foes.map(f=>({y:f.y,draw:()=>f.kind==='root'?coreRootArt(f):coreEnemyArt(f)})),...core.crates.map(q=>({y:q.y,draw:()=>coreCrateArt(q)})),...pickups.map(q=>({y:q.y,draw:()=>coreHealthArt(q)})),{y:coreY(),draw:corePlayerArt}];
 objects.sort((a,b)=>a.y-b.y);for(const o of objects)o.draw();
 for(const s of shots)coreProjectile(s);for(const s of enemyShots)coreProjectile(s,true);for(const b of core.beams)corePlasmaArt(b);for(const f of core.fx)coreFXArt(f);
 for(const b of bits){g.globalAlpha=.65*clamp(b.life/b.max,0,1);rect(b.x,b.y,b.s,b.s,b.col)}g.globalAlpha=1;
 g.restore();
 coreScreenSignals(z,x0,y0);
 if(flash>0)rect(0,0,W,H,'rgba(255,59,77,'+flash*.36+')');
 const fade=core.transition>0?1-core.transition/CORE_FADE_OUT:core.fade/CORE_FADE_IN;
 if(fade>0)rect(0,0,W,H,'rgba(7,5,11,'+clamp(fade,0,1)+')');
}

// Sustained plasma is a locked lane, not a slow bullet. The same floor
// corridor is telegraphed first, then a short, luminous beam fills it.
function coreBeamUpdate(dt){
 for(const b of core.beams){
  b.age+=dt;b.life-=dt;
  if(b.life<=0||b.hit)continue;
  const x=coreX(),y=coreY();
  if(x<Math.min(b.x,b.end)-15||x>Math.max(b.x,b.end)+15||Math.abs(y-b.y)>CORE_BEAM_WIDTH||p.jumpZ>46)continue;
  if(p.special?.kind==='shield'){
   b.hit=true;b.life=Math.min(b.life,.14);b.end=x;
   shots.push({x,prev:x,y:b.y,vx:-b.dir*690,life:1.4,damage:4,knock:270,heavy:true,face:-b.dir,age:0,seed:13,hit:new Set()});
   coreEffect('impact',x,coreEnemyAttackY(b.y),0,1.5);beep(620,.14,'triangle',.04,1000);
  }else if(coreHurt(b.dir))b.hit=true
 }
 core.beams=core.beams.filter(b=>b.life>0)
}
function corePlasmaArt(b){
 const len=Math.abs(b.end-b.x);if(len<2)return;
 const y=coreEnemyAttackY(b.y),x=Math.min(b.x,b.end),f=clamp(Math.min(b.age/.045,b.life/.11),0,1);
 const pulse=reducedBoltMotion?1:.88+.12*Math.sin(b.age*64);
 const h=31*pulse,glo=g.createLinearGradient(0,y-h,0,y+h);
 glo.addColorStop(0,'rgba(255,56,20,0)');glo.addColorStop(.22,'rgba(255,65,25,.25)');glo.addColorStop(.42,'#ff8b38db');glo.addColorStop(.50,'#fff3b7');glo.addColorStop(.58,'#ffba58');glo.addColorStop(.78,'rgba(255,67,28,.25)');glo.addColorStop(1,'rgba(255,56,20,0)');
 g.save();g.globalAlpha=f*.92;g.fillStyle=glo;g.fillRect(x,y-h,len,h*2);
 // Small animated pre-rendered hostile plasma fragments create a flowing
 // texture instead of a flat vector line. The number of blits is bounded.
 const frame=reducedBoltMotion?0:Math.floor(b.age*30)%8,stamp=signalBoltFrames?.[1]?.[frame];
 if(stamp){g.globalAlpha=f*.65;for(let i=0;i<Math.min(7,Math.ceil(len/115));i++){
  const u=(i+.5)/Math.ceil(len/115),xx=b.x+(b.end-b.x)*u;
  g.save();g.translate(xx,y);g.scale(b.dir*.84,.72);g.drawImage(stamp,-78,-43);g.restore()
 }}
 g.globalAlpha=f;glow(b.x,y,37,'#ff793c9c');g.restore()
}

Object.assign(STAGE_EXCHANGES,{coreBoss:[
 [B,'Okay. That is one ugly-ass file.'],
 [A,"It's the source. The shell is protecting the malware inside."],
 [B,"So I break the shell. You fry whatever's in there?"],
 [A,"Exactly. Use your melee on its armor, then switch to me when the blue core is exposed. Watch the lanes when it vanishes."],
 [B,"No more running away. Time to delete this bastard."]
]});
const CORE_FINISHER={art:'assets/finish-look.jpg',alt:'Allie and Betany face each other in determination before the staggered ROOT',label:'Finishing strike',skip:'SKIP FINISHER',finish:'CONTINUE',cards:true,beats:[
 {art:'assets/finish-look.jpg',alt:'Allie and Betany lock eyes, determined to finish the weakened ROOT.',text:''},
 {art:'assets/finish-uppercut.jpg',alt:'Betany launches ROOT into the air with a glitch-powered pink uppercut.',text:''},
 {art:'assets/finish-blast.jpg',alt:'Allie fires a blue data blast into the airborne ROOT, purging it in a brilliant explosion.',text:''}
]};
const CORE_ENDING={art:'assets/ending.webp',alt:'Allie and Betany rest together overlooking the restored digital DEVICE',label:'Epilogue — Signal Restored',skip:'SKIP EPILOGUE',finish:'MISSION COMPLETE',beats:[
 {text:'With the malware purged, stolen fragments return to the DEVICE. One by one, the lights of their world come back on.'},
 {who:A,text:'The Core is stable. Everything is coming back.'},
 {who:B,text:'Including my playlists?'},
 {who:A,text:'Unfortunately.'},
 {who:B,text:'Hell yeah.'},
 {text:'For the first time since the infection began, neither of them needs to run.'},
 {who:B,text:'Hey, Allie? Thanks for not letting me get deleted.'},
 {who:A,text:'Same to you.'},
 {who:B,text:'So… friends?'},
 {who:A,text:"Don't make it weird."},
 {who:B,text:'Too late.'},
 {text:'SYSTEM RESTORED. CONNECTION FOUND.'}
]};
function coreEnding(){
 if(state==='story'||state==='won')return;
 campaignRecordClear();clearCombatInput();$('bossHud').hidden=true;$('hint').hidden=true;$('progress').style.width='100%';
 beginStory(CORE_FINISHER,()=>beginStory(CORE_ENDING,()=>campaignFinish(cacheTitle)))
}
function coreRootSpawn(){
 core.safeTalk=false;core.spawnDelay=0;core.waveCount=1;
 const f={kind:'root',id:++core.uid,x:W*.71,y:420,hp:104,max:104,shell:48,kernel:56,
  height:222,face:-1,phase:'brawl',state:'brawl',timer:1.65,brawlLeft:9.2,hit:0,stagger:0,hidden:false,dead:false,death:0,
  moving:false,walk:0,passes:0,chargeDir:1,chargeLane:420,chargeHit:false,cycles:0,bombWave:0};
 foes=[f];core.lead=f.id;core.bombs=[];core.beams=[];coreHUD();beep(85,.45,'triangle',.06,45)
}
function coreRootHit(f,amount,source){
 if(f.dead||f.hidden||f.hit>0||['chargeTell','charge','bombTell','bombGap','vanish'].includes(f.state))return false;
 const shell=['brawl','brawlRecover'].includes(f.state)&&f.shell>0&&source===1;
 const kernel=f.state==='recover'&&f.kernel>0&&source===0;
 if(!shell&&!kernel){
  particle(f.x,f.y-f.height*.5*coreDepth(f.y),'#ffad69',3,70);return false
 }
 if(shell)f.shell=Math.max(0,f.shell-amount);else f.kernel=Math.max(0,f.kernel-amount);
 f.hp=f.shell+f.kernel;f.hit=.105;if(shell)f.stagger=Math.max(f.stagger,amount>=4?.26:.14);
 const x=f.x,y=f.y-f.height*.5*coreDepth(f.y);
 coreEffect('impact',x,y,source,1.6);particle(x,y,source?'#ff59b4':'#61d6ff',13,220);
 impactSound(true);coreHUD();
 if(!f.hp){
  f.dead=true;f.state='dead';f.hidden=false;f.death=1.8;core.cleared=true;
  core.beams=[];core.bombs=[];enemyShots=[];shots=[];core.action=null;p.attack=0;p.special=null;p.inv=999;
  // The boss staggers, then the illustrated team finisher delivers
  // the actual kill. Don't explode him twice.
  core.finishTimer=1.25;clearCombatInput();$('hint').hidden=true;$('touch').hidden=true;
  coreEffect('impact',x,y,source,2.2);
  particle(x,y,'#ffad6c',26,200);particle(x,y,'#b3ffff',18,180);shake=6;flash=.09;coreHUD();
  return true
 }
 // Breaking the armor triggers the chase phase instead of letting the
 // player mash into an empty armor pool.
 if(shell&&!f.shell){f.brawlLeft=0;f.timer=0;f.state='brawl'}
 return true
}
function coreRootSet(f,state,time){f.state=state;f.timer=time;f.moving=false}
function coreRootVanish(f){
 f.passes=0;f.cycles++;f.hidden=true;coreRootSet(f,'vanish',.62);
 particle(f.x,f.y-105,'#ff7b57',22,190)
}
function coreRootChargeTell(f){
 f.chargeDir=f.passes%2===0?(coreX()<W*.5?1:-1):-f.chargeDir;
 f.chargeLane=clamp(coreY(),CORE_MIN_Y,CORE_MAX_Y);
 f.x=f.chargeDir>0?-92:W+92;f.y=f.chargeLane;f.face=f.chargeDir;
 f.hidden=false;f.chargeHit=false;coreRootSet(f,'chargeTell',CORE_ROOT_CHARGE_TELL);
 beep(128,.23,'triangle',.045,260)
}
function coreRootBombs(f,wave=1){
 f.hidden=false;f.x=clamp(f.x,110,W-110);f.y=405;f.face=Math.sign(coreX()-f.x)||-1;
 const cx=coreX(),cy=coreY();
 const side=cx<W*.5?1:-1;
 f.bombWave=wave;
 // The second barrage makes a fresh, fixed pattern around the player's
 // new location. Mirror the depth lanes rather than simply replay wave 1.
 const spread=wave===1?[0,side*135,-side*135,side*260,side*390,-side*260,-side*390]:[0,-side*142,side*142,side*275,-side*275,side*405,-side*405];
 core.bombs=[];
 for(let i=0;i<spread.length&&core.bombs.length<5;i++){
  const x=clamp(cx+spread[i],62,W-62),y=clamp(cy+(i===0?0:(i%2?-48:48)*(wave===1?1:-1)),CORE_MIN_Y,CORE_MAX_Y);
  if(core.bombs.some(q=>Math.abs(q.x-x)<85&&Math.abs(q.y-y)<35))continue;
  const timer=.94+core.bombs.length*.22;core.bombs.push({x,y,timer,max:timer,rx:i===0?67:59,ry:i===0?37:33,wave,seed:core.bombs.length*.73})
 }
 coreRootSet(f,'bombTell',2.04);beep(165,.24,'triangle',.045,330);
}
function coreRootUpdate(dt){
 const f=foes.find(q=>q.kind==='root');if(!f||f.dead)return;
 f.hit=Math.max(0,f.hit-dt);f.stagger=Math.max(0,(f.stagger||0)-dt);f.timer-=dt;
 const dx=coreX()-f.x,dy=coreY()-f.y;
 const quick=f.hp<=52?1.12:1;
 let hint='';
 if(['brawl','wind','strike','brawlRecover'].includes(f.state)){
  f.brawlLeft-=dt;
  hint=f.state==='wind'?'COUNTER INCOMING • JUMP OR DASH CLEAR':f.state==='strike'?'STAY CLEAR':f.shell>0?'BETANY • BREAK THE ARMOR':'ARMOR BROKEN • EVADE';
  if(f.brawlLeft<=0&&f.state==='brawl'){coreRootVanish(f);return}
  if(f.state==='brawl'){
   f.face=Math.sign(dx)||f.face;
   const mx=dx-f.face*86,my=dy,n=Math.max(1,Math.hypot(mx,my*1.6)),near=Math.abs(dx)<158&&Math.abs(dy)<56;
   // Hits briefly arrest the boss's movement, but the counter clock never
   // resets. A flurry is rewarding without permitting a permanent stun lock.
   if(n>17&&f.stagger<=0){f.x=clamp(f.x+mx/n*145*quick*dt,72,W-72);f.y=clamp(f.y+my/n*118*dt,CORE_MIN_Y,CORE_MAX_Y);f.walk+=dt;f.moving=true}else f.moving=false;
   if(!near)f.timer=Math.max(f.timer,1.0);
   if(f.timer<=0&&near){f.windDir=f.face;coreRootSet(f,'wind',.94);beep(115,.19,'triangle',.044,260)}
  }else if(f.state==='wind'){
   f.face=f.windDir;
   if(f.timer<=0){
    coreRootSet(f,'strike',.31);coreEffect('rootSweep',f.x,f.y-7,0,1);
    particle(f.x,f.y-20,'#ff9257',22,260);shake=Math.max(shake,4);
    if(Math.hypot(dx/CORE_ROOT_SWEEP_X,dy/CORE_ROOT_SWEEP_Y)<1&&p.jumpZ<52)coreHurt(Math.sign(dx)||f.face);
    enemySwipeSound(true)
   }
  }else if(f.state==='strike'&&f.timer<=0)coreRootSet(f,'brawlRecover',1.20);
  else if(f.state==='brawlRecover'&&f.timer<=0)coreRootSet(f,'brawl',1.62)
 }else if(f.state==='vanish'){
  hint='CHARGE INCOMING • CHANGE LANES';
  if(f.timer<=0)coreRootChargeTell(f);
 }else if(f.state==='chargeTell'){
  hint='CHARGE INCOMING • CHANGE LANES';
  if(f.timer<=0){coreRootSet(f,'charge',(W+200)/(CORE_ROOT_RUSH*quick));enemyDashSound()}
 }else if(f.state==='charge'){
  hint='DODGE!';
  const ox=f.x;f.x+=f.chargeDir*CORE_ROOT_RUSH*quick*dt;f.walk+=dt*2;
  if(!f.chargeHit&&Math.abs(dy)<35&&p.jumpZ<52&&coreX()>=Math.min(ox,f.x)-86&&coreX()<=Math.max(ox,f.x)+86){if(coreHurt(f.chargeDir))f.chargeHit=true}
  if(f.timer<=0||f.x<-104||f.x>W+104){
   f.passes++;
   if(f.passes<(quick>1?3:2))coreRootChargeTell(f);
   else coreRootBombs(f)
  }
 }else if(f.state==='bombTell'){
  hint='PLASMA BOMBARDMENT '+f.bombWave+'/2 • LEAVE THE MARKED ZONES';
  for(const b of core.bombs){
   b.timer-=dt;if(b.timer>0||b.done)continue;b.done=true;
   const x=b.x,y=b.y;
   particle(x,y-12,'#ff693d',16,265);particle(x,y-22,'#ffe2a0',7,200);
   coreEffect('grenadeImpact',x,y,0,b.rx/67);shake=Math.max(shake,4);
   enemySlamSound();
   if(Math.hypot((coreX()-x)/b.rx,(coreY()-y)/b.ry)<1&&p.jumpZ<65)coreHurt(Math.sign(coreX()-x)||1)
  }
  core.bombs=core.bombs.filter(b=>!b.done);
  if(f.timer<=0&&!core.bombs.length){
   if(f.bombWave===1)coreRootSet(f,'bombGap',.38);
   else{coreRootSet(f,'recover',4.8);f.face=Math.sign(dx)||f.face;beep(410,.24,'triangle',.045,790)}
  }
 }else if(f.state==='bombGap'){
  hint='SECOND BARRAGE INCOMING • KEEP MOVING';
  if(f.timer<=0)coreRootBombs(f,2)
 }else if(f.state==='recover'){
  hint=f.kernel>0?'ALLIE • EXPOSED CORE — FIRE!':'CORE PURGED • GET READY FOR THE SHELL';
  if(f.timer<=0){f.brawlLeft=f.shell>0?9.2:1.4;coreRootSet(f,'brawl',1.65)}
 }
 $('hint').textContent=hint;$('hint').hidden=!hint;
}
function coreRootWarning(f){
 if(f.dead||f.hidden)return;
 if(f.state==='chargeTell'){
  const y=f.chargeLane,dir=f.chargeDir;
  g.save();g.globalAlpha=.24+.12*(1-clamp(f.timer/CORE_ROOT_CHARGE_TELL,0,1));rect(0,y-36,W,72,'#ff582f');
  g.strokeStyle='#ffcd78';g.lineWidth=2;g.setLineDash([24,18]);g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();g.setLineDash([]);
  for(let x=38;x<W;x+=92){g.beginPath();g.moveTo(x-dir*11,y-10);g.lineTo(x,y);g.lineTo(x-dir*11,y+10);g.stroke()}g.restore()
 }else if(f.state==='wind'){
  const u=1-clamp(f.timer/.94,0,1);
  g.save();g.globalAlpha=.48+.12*u;g.strokeStyle='#ffc179';g.fillStyle='#ff542234';g.lineWidth=2.3;g.beginPath();g.ellipse(f.x,f.y,CORE_ROOT_SWEEP_X,CORE_ROOT_SWEEP_Y,0,0,Math.PI*2);g.fill();g.stroke();
  g.globalAlpha=.48;g.beginPath();g.ellipse(f.x,f.y,CORE_ROOT_SWEEP_X*(1-u),CORE_ROOT_SWEEP_Y*(1-u),0,0,Math.PI*2);g.stroke();g.restore()
 }
}
function coreBombWarning(b){
 const k=clamp(1-b.timer/(b.max||1.36),0,1);g.save();
 // Transparent locked impact footprint plus shrinking countdown ring:
 // never obscure the nearby player or pretend the larger visual blast
 // has a larger collision area.
 g.globalAlpha=.26+k*.22;g.fillStyle='#fa561c30';g.strokeStyle='#ffbb73';g.lineWidth=2;g.beginPath();g.ellipse(b.x,b.y,b.rx,b.ry,0,0,Math.PI*2);g.fill();g.stroke();
 g.globalAlpha=.55+k*.25;g.strokeStyle='#ffdcaa';g.beginPath();g.ellipse(b.x,b.y,b.rx*(1-k),b.ry*(1-k),0,0,Math.PI*2);g.stroke();
 g.restore();
 if(coreGrenadeAtlas){
  const index=reducedBoltMotion?1:Math.floor((k*10+(b.seed||0))*1.7)%3,fr=coreGrenadeAtlas.frames[index];
  const h=50+8*k,w=h*fr.w/fr.h,height=12+174*(1-k*k);
  corePaintFX(coreGrenadeAtlas,index,b.x,b.y-height,w,h,.89);
 }else glow(b.x,b.y-80,18,'#ff772bb0')
}
function coreRootArt(f){
 if(f.hidden||!coreRootAtlas)return;
 const index=f.dead||f.state==='recover'||f.state==='brawlRecover'?7:f.state==='bombTell'?6:f.state==='charge'||f.state==='chargeTell'?5:f.state==='wind'?3:f.state==='strike'?4:f.moving?1+Math.floor(f.walk*7)%2:0;
 const a=coreRootAtlas,fr=a.frames[index],base=a.frames[0],z=coreDepth(f.y),scale=222*z/base.h;
 const w=fr.w*scale,h=fr.h*scale;
 coreShadow(f.x,f.y,58*z,.55);
 if(f.state==='recover'&&f.kernel>0)glow(f.x,f.y-h*.55,51,'#33bbff90');
 g.save();g.translate(f.x,f.y);g.scale(-f.face,1);g.globalAlpha=1;if(f.state==='wind'&&(reducedBoltMotion||Math.floor(t*5)%2===0))g.filter='brightness(1.72) saturate(1.18)';else if(f.hit>.035)g.filter='brightness(1.34)';
 g.drawImage(a.tex,fr.x,fr.y,fr.w,fr.h,-w*.5,-h,w,h);g.restore();
 if(f.state==='recover'&&f.kernel>0){g.save();g.globalAlpha=.55+.18*Math.sin(t*7);glow(f.x,f.y-h*.52,35,'#4acfff8a');g.restore()}
}
