'use strict';
// SIGNAL STREAM — an independent, four-direction scrolling combat simulation.
// All rendering stays in the same canvas and reuses the original combat HUD.
const SIGNAL_DURATION=165, SIGNAL_BLUE_HP=54,SIGNAL_PINK_HP=66;
const SIGNAL_BOOST_REACH=62,SIGNAL_BOOST_SPREAD=35,SIGNAL_PICKUP_RADIUS=51;
// Cap newly emitted hostile bolts, never erase live ones to satisfy the cap.
// The limits are per flight encounter; only the flight stage uses these.
const SIGNAL_SHOT_LIMIT=26,SIGNAL_BOSS_SHOT_LIMIT=22,SIGNAL_PINK_SHOT_LIMIT=11;
const signalBg=img('signal-bg.webp',false),signalAllie=img('signal-allie.webp',false),signalBetany=img('signal-betany.webp',false),signalEnemies=img('signal-enemies.webp',false),signalRam=img('signal-ram.webp',false),signalLeviathan=img('signal-leviathan.webp',false);
let signal=null,signalReady=false,signalLoadFailed=false,signalRiders=[],signalEnemyAtlas=null,signalRamAtlas=null,signalBossTexture=null,signalBoltFrames=null,signalVisuals=null;
const SIGNAL_SECTORS=[
 {at:0,end:25,name:'TRANSMISSION LANE',interval:3.7,patterns:[['wasp',3],['manta',2],['wasp',4],['mine',2]]},
 {at:33,end:58,name:'PACKET STORM',interval:3.3,patterns:[['manta',3],['wasp',4],['mine',3],['manta',3]]},
 {at:66,end:91,name:'BROKEN RELAY',interval:3.2,bonusChipAt:18.5,patterns:[['mine',3],['wasp',4],['manta',3],['wasp',4]]},
 {at:99,end:124,name:'BLACK SIGNAL',interval:2.9,patterns:[['manta',4],['mine',3],['wasp',4],['manta',3]]},
 {at:132,end:155,name:'CORE APPROACH',interval:2.8,bonusChipAt:17.5,patterns:[['wasp',5],['manta',4],['mine',4],['wasp',4]]}
];
Object.assign(STAGE_EXCHANGES,{
 signalOpen:[[B,'OH MY GOD. I am NEVER walking again.'],[A,'Drag the thumbstick in any direction. Stay in control and keep the board under you.'],[B,'I have the situation ENTIRELY under control.'],[A,"I'll deal with the shooters. Those shielded rams are immune to my shots. They're all yours."],[B,'You worry about the shooting. I want to punch something at eighty miles an hour.'],[A,'Your Chaos Fist breaks through enemies and shots in front of you. Line it up, then let it rip.'],[B,'Giant pink fist. FINALLY, you understand me.'],[A,'Those little packet drones carry upgrade chips. Grab one to widen our attacks. Any hit will knock the upgrade out.'],[B,'So dodge the crap and hit more crap. Got it.']],
 signalRelay:[[A,'These transmission lanes lead directly to the System Core.'],[B,'And we are literally surfing the internet.'],[A,'Please never say that again.']],
 signalDark:[[A,'The infection is breaking the relays apart. Watch for the red warning beams.'],[B,'Red means dodge. Pink means me. Got it.']],
 signalBoss:[[B,'...ALLIE. WHAT THE FUCK IS THAT?'],[A,'A corrupted transmission guardian. Two independent seals. The blue core responds to my shots.'],[B,'And that pink armor?'],[A,'Yours. It alternates which seal is exposed. Get close when the pink one opens, then get clear.'],[B,'FINALLY. A dragon I can punch.']]
});
const signalStick={x:0,y:0,id:null};
const signalStickEl=$('flightStick'),signalKnob=$('flightKnob');
function signalResetStick(){
 const id=signalStick.id;signalStick.id=null;signalStick.x=signalStick.y=0;
 signalKnob.style.setProperty('--stick-x','0px');signalKnob.style.setProperty('--stick-y','0px');signalStickEl.classList.remove('active');
 if(id!==null&&signalStickEl.hasPointerCapture?.(id))signalStickEl.releasePointerCapture(id);
}
function signalSteer(e){
 const r=signalStickEl.getBoundingClientRect(),radius=Math.max(1,r.width*.32);
 const dx=(e.clientX-r.left-r.width*.5)/radius,dy=(e.clientY-r.top-r.height*.5)/radius;
 const m=Math.hypot(dx,dy),scale=m>1?1/m:1;
 signalKnob.style.setProperty('--stick-x',dx*scale*radius+'px');signalKnob.style.setProperty('--stick-y',dy*scale*radius+'px');
 const amount=Math.pow(clamp((m-.14)/.86,0,1),1.16);
 signalStick.x=m?dx/m*amount:0;signalStick.y=m?dy/m*amount:0;
}
signalStickEl.addEventListener('pointerdown',e=>{
 if(state!=='play'||![4,5].includes(activeStage)||signalStick.id!==null)return;
 e.preventDefault();signalStick.id=e.pointerId;signalStickEl.setPointerCapture(e.pointerId);signalStickEl.classList.add('active');signalSteer(e)
});
signalStickEl.addEventListener('pointermove',e=>{if(e.pointerId===signalStick.id){e.preventDefault();signalSteer(e)}});
for(const name of ['pointerup','pointercancel','lostpointercapture'])signalStickEl.addEventListener(name,e=>{if(e.pointerId===signalStick.id)signalResetStick()});
function signalAssetButton(){
 const b=$('signalPractice');b.disabled=!window.allieBaseReady;
 b.textContent=signalLoadFailed?'RETRY SIGNAL ASSETS':signalReady?'PLAY SIGNAL STREAM':'LOADING SIGNAL STREAM…';
}
// The sheets are approved RGBA art. Slice their measured cells at runtime;
// suppress only faint residual alpha fringes, preserving solid artwork.
function signalCleanTexture(image){
 const cv=document.createElement('canvas');cv.width=image.naturalWidth;cv.height=image.naturalHeight;
 const cx=cv.getContext('2d',{willReadFrequently:true});if(!cx)return image;
 cx.drawImage(image,0,0);
 try{
  const im=cx.getImageData(0,0,cv.width,cv.height),a=im.data;
  for(let i=3;i<a.length;i+=4){const v=a[i];a[i]=v<24?0:v<145?Math.round((v-24)*v/121):v}
  cx.putImageData(im,0,0);
  return cv;
 }catch{return image}
}
// Cell-relative board anchors remain fixed even when hair or an arm extends
// beyond the standing silhouette. Pose-specific bottom offsets avoid bobbing.
const SIGNAL_RIDER_BOUNDS=[
 [[54,12,190,298],[356,26,190,283],[649,36,198,272],[938,43,238,261],[18,344,286,284],[304,346,276,276],[648,348,215,259],[952,328,208,251],[48,671,226,253],[345,665,199,267],[620,656,292,278],[912,654,288,280],[41,985,214,260],[309,1007,266,243],[612,977,300,278],[912,972,281,284]],
 [[69,10,169,309],[351,9,181,310],[651,27,183,292],[939,47,215,272],[32,353,242,284],[310,366,253,271],[647,349,192,285],[943,334,197,290],[34,696,208,250],[314,719,234,226],[608,670,232,273],[899,669,286,315],[44,1019,196,252],[314,1027,257,242],[619,992,280,277],[899,984,278,301]]
];
const SIGNAL_ENEMY_BOUNDS=[
 [[46,7,330,320],[429,53,335,274],[813,99,332,228],[1197,99,290,228]],
 [[10,350,362,331],[394,391,362,291],[777,430,363,252],[1161,372,365,310]],
 [[31,683,307,326],[443,683,265,275],[834,683,246,234],[1194,683,294,325]]
];
function signalAtlas(image,bounds,cols,rows,rider=false){
 const tex=signalCleanTexture(image),w=image.naturalWidth,h=image.naturalHeight;
 const frames=bounds.map(([x,y,bw,bh],i)=>{
  const row=Math.floor(i/cols),col=i%cols,x0=Math.round(col*w/cols),x1=Math.round((col+1)*w/cols),y0=Math.round(row*h/rows),y1=Math.round((row+1)*h/rows);
  const left=Math.max(x0,x-9),top=Math.max(y0,y-7),right=Math.min(x1,x+bw+9),bottom=Math.min(y1,y+bh+8);
  let anchorX=x+bw*.51,anchorY=y+bh*(rider?.98:.50);
  // Detect the board's occupied horizontal span in the bottom strip.
  if(rider)try{
   const cx=tex.getContext('2d'),sliceTop=Math.max(top,Math.round(y+bh*.84)),height=Math.max(1,bottom-sliceTop);
   const a=cx.getImageData(left,sliceTop,right-left,height).data;let min=right,max=left;
   for(let yy=0;yy<height;yy++)for(let xx=0;xx<right-left;xx++)if(a[(yy*(right-left)+xx)*4+3]>180){min=Math.min(min,left+xx);max=Math.max(max,left+xx)}
   if(max>min)anchorX=(min+max)/2;
  }catch{}
  return{x:left,y:top,w:right-left,h:bottom-top,ax:anchorX-left,ay:anchorY-top};
 });
 return{tex,frames}
}
// Prepare small, native-size render surfaces once. Mobile canvas rendering
// otherwise rescales oversized atlases and recalculates shadows on every
// animation frame, especially expensive when several effects overlap.
function signalSurface(w,h,draw){
 const cv=document.createElement('canvas');cv.width=Math.ceil(w);cv.height=Math.ceil(h);
 const cx=cv.getContext('2d');draw(cx,cv);return cv
}
function signalStamp(tex,q,scale,ax,ay,color,blur=0){
 const sw=q.w*scale,sh=q.h*scale,pad=Math.ceil(blur*2+2);
 const cv=signalSurface(sw+pad*2,sh+pad*2,cx=>{
  cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality='high';
  if(blur){cx.shadowColor=color;cx.shadowBlur=blur}
  cx.drawImage(tex,q.x,q.y,q.w,q.h,pad,pad,sw,sh);
 });
 return{cv,x:-ax*scale-pad,y:-ay*scale-pad}
}
function signalPaint(stamp,x=0,y=0){g.drawImage(stamp.cv,x+stamp.x,y+stamp.y)}
function signalBakeArt(){
 for(let char=0;char<2;char++){
  const a=signalRiders[char];
  for(const q of a.frames){
   q.plain=signalStamp(a.tex,q,.365,q.ax,q.ay,'',0);
   q.lit=signalStamp(a.tex,q,.365,q.ax,q.ay,char?'#ff58ad':'#59f9d9',8);
  }
  a.tex=null;
 }
 for(let i=0;i<signalEnemyAtlas.frames.length;i++){
  const q=signalEnemyAtlas.frames[i],row=Math.floor(i/4),sc=[.225,.27,.22][row],ay=[183,514,766][row]-q.y;
  q.lit=signalStamp(signalEnemyAtlas.tex,q,sc,q.ax,ay,'#ff4936',8);
  q.hit=signalStamp(signalEnemyAtlas.tex,q,sc,q.ax,ay,'#ff4936',18);
 }
 signalEnemyAtlas.tex=null;
 for(let i=0;i<signalRamAtlas.frames.length;i++){
  const q=signalRamAtlas.frames[i],ax=[247,790,1324,1870][i]-q.x,ay=399-q.y;
  q.lit=signalStamp(signalRamAtlas.tex,q,.215,ax,ay,'#ff562f',8);
  q.charge=signalStamp(signalRamAtlas.tex,q,.215,ax,ay,'#ff562f',19);
 }
 signalRamAtlas.tex=null;
 const tex=signalBossTexture,bw=610,bh=bw*signalLeviathan.naturalHeight/signalLeviathan.naturalWidth;
 signalBossTexture=signalSurface(bw,bh,cx=>{cx.imageSmoothingQuality='high';cx.drawImage(tex,0,0,bw,bh)});
}
function signalBuildVisuals(){
 const h=Math.ceil(H*1.04),w=Math.round(signalBg.naturalWidth*h/signalBg.naturalHeight);
 const bgTiles=[false,true].map(flip=>signalSurface(w,h,(cx)=>{
  if(flip){cx.translate(w,0);cx.scale(-1,1)}
  cx.imageSmoothingQuality='high';cx.drawImage(signalBg,0,0,w,h)
 }));
 const gate=signalSurface(80,H,cx=>{
  const grad=cx.createLinearGradient(12,0,66,0);grad.addColorStop(0,'transparent');grad.addColorStop(.42,'#b52f56c9');grad.addColorStop(.57,'#ff7774ee');grad.addColorStop(1,'transparent');
  cx.fillStyle=grad;cx.fillRect(12,0,54,H);cx.fillStyle='#ffc4a1';cx.fillRect(32,0,8,H);
  cx.fillStyle='#ff414a';for(let yy=10;yy<H;yy+=26)cx.fillRect(20,yy,31,3)
 });
 const cap=signalSurface(78,60,cx=>{
  cx.translate(33,30);
  const grad=cx.createRadialGradient(5,0,0,5,0,24);grad.addColorStop(0,'#ff595b99');grad.addColorStop(1,'transparent');
  cx.fillStyle=grad;cx.fillRect(-19,-24,48,48);
  cx.beginPath();cx.moveTo(-16,0);cx.lineTo(3,-10);cx.lineTo(26,0);cx.lineTo(3,10);cx.closePath();cx.fillStyle='#3d1733';cx.fill();cx.strokeStyle='#ff9b85';cx.lineWidth=2;cx.stroke()
 });
 const gapLabel=signalSurface(46,20,cx=>{cx.font='800 12px Arial';cx.fillStyle='#ffdad5';cx.textAlign='center';cx.fillText('GAP',23,15)});
 const danger=signalSurface(66,20,cx=>{cx.font='800 13px Arial';cx.fillStyle='#ffcfb7';cx.textAlign='center';cx.fillText('DANGER',33,15)});
 const beamChevron=signalSurface(48,15,cx=>{cx.fillStyle='#ff9685';cx.beginPath();cx.moveTo(0,1);cx.lineTo(15,1);cx.lineTo(5,9);cx.closePath();cx.fill()});
 const trail=colors.map(col=>signalSurface(41,4,cx=>{const grad=cx.createLinearGradient(0,0,41,0);grad.addColorStop(0,'transparent');grad.addColorStop(1,col);cx.fillStyle=grad;cx.fillRect(0,0,41,4)}));
 return{bgTiles,w,h,gate,cap,gapLabel,danger,beamChevron,trail,pickups:signalBuildPickups(),extraSlash:signalBuildExtraSlash(),beamStrip:null,beamWidth:0}
}
// Two bright, equally sized pickup stamps with baked glows. No per-pickup
// shadow or gradient work while the flight stage is busy.
function signalBuildPickups(){
 const make=kind=>signalSurface(76,76,cx=>{
  cx.translate(38,38);const col=kind==='chip'?'#ffd26b':'#70ffb6';
  const halo=cx.createRadialGradient(0,0,5,0,0,36);
  halo.addColorStop(0,col+'a6');halo.addColorStop(.46,col+'50');halo.addColorStop(1,'transparent');
  cx.fillStyle=halo;cx.fillRect(-38,-38,76,76);
  cx.strokeStyle=col;cx.lineWidth=1.5;cx.beginPath();cx.arc(0,0,23,0,Math.PI*2);cx.stroke();
  cx.strokeStyle='#ffffffb0';cx.lineWidth=1.2;for(let i=0;i<4;i++){const a=i*Math.PI/2+.12;cx.beginPath();cx.arc(0,0,26,a,a+.38);cx.stroke()}
  if(kind==='heart'){
   cx.fillStyle='#68ffc0';cx.strokeStyle='#edfff6';cx.lineWidth=2;
   cx.beginPath();cx.moveTo(0,17);cx.bezierCurveTo(-30,-1,-15,-23,0,-10);cx.bezierCurveTo(15,-23,30,-1,0,17);cx.closePath();cx.fill();cx.stroke();
   cx.fillStyle='#eefff7';cx.fillRect(-10,-8,4,4);cx.fillRect(-6,-11,4,3);
  }else{
   cx.fillStyle='#fff2a7';
   for(let i=-10;i<=10;i+=10){cx.fillRect(i-2,-20,4,7);cx.fillRect(i-2,13,4,7);cx.fillRect(-20,i-2,7,4);cx.fillRect(13,i-2,7,4)}
   cx.fillStyle='#f6b942';cx.strokeStyle='#fff6cc';cx.lineWidth=1.8;cx.fillRect(-15,-15,30,30);cx.strokeRect(-15,-15,30,30);
   cx.fillStyle='#31283e';cx.fillRect(-10,-10,20,20);cx.strokeStyle='#ffdf72';cx.lineWidth=1;cx.strokeRect(-10,-10,20,20);
   cx.fillStyle='#9bffe7';cx.beginPath();cx.moveTo(2,-7);cx.lineTo(-5,1);cx.lineTo(0,1);cx.lineTo(-2,8);cx.lineTo(7,-2);cx.lineTo(2,-2);cx.closePath();cx.fill();
  }
 });
 return{heart:make('heart'),chip:make('chip')}
}
function signalBuildExtraSlash(){
 return Array.from({length:5},(_,frame)=>signalSurface(216,142,cx=>{
  cx.translate(25,71);const start=-1.32+frame*.06,end=1.26+frame*.037;
  for(let i=0;i<7;i++){
   const a=start+(end-start)*i/7,b=start+(end-start)*(i+1)/7-.045;
   for(const [w,col] of [[16,'#fa269f42'],[8,'#ff4fbbd0'],[2.7,'#ffe2f7']]){
    cx.strokeStyle=col;cx.lineWidth=w;cx.lineCap='round';cx.beginPath();cx.ellipse(35,0,115+(frame%2)*2,48,0,a,b);cx.stroke();
   }
  }
  for(let i=0;i<15;i++){const a=start+(end-start)*i/14,xx=35+Math.cos(a)*115,yy=Math.sin(a)*48;
   cx.fillStyle=i%3===0?'#fff1fa':'#ff51bcd0';cx.fillRect(xx+Math.sin(i*4+frame)*8,yy+Math.cos(i*7+frame)*6,4+i%4*3,1.6+i%2)}
 }))
}
function signalExtraSlashArt(x,y){
 const age=signal.lastAttack-p.attack,frame=reducedBoltMotion?0:Math.floor(age*24)%5;
 g.save();g.globalAlpha=.9*clamp(p.attack/.18,0,1);
 g.drawImage(signalVisuals.extraSlash[frame],x+SIGNAL_BOOST_REACH-25,y-71);g.restore()
}
function signalPickupArt(q,scale=1){
 const img=signalVisuals.pickups[q.kind==='chip'?'chip':'heart'];
 const pulse=reducedBoltMotion?1:1+.15*Math.sin(t*6+(q.seed||0)),size=76*scale*pulse;
 g.drawImage(img,q.x-size/2,q.y-size/2,size,size)
}
function signalBoostHud(){
 const el=$('signalBoost');el.hidden=!signal.boost;
}
function signalBoostSet(on){
 if(signal.boost===on)return;
 signal.boost=on;signal.boostMessage=on?'ATTACK CHIP ACTIVE':'ATTACK CHIP LOST';signal.boostMessageTime=1.65;
 const x=p.x+p.w/2,y=p.y+p.h*.5;
 particle(x,y,on?'#ffdc74':'#ff9b86',on?19:13,185);
 if(on){beep(630,.14,'triangle',.045,1180);beep(950,.12,'sine',.025,1380)}
 signalBoostHud()
}
// Prebaked neon spiral frames: one rotated, expanding blit per frame rather
// than hundreds of live gradients or shadowed strokes during crowded waves.
function signalBeamStrip(){
 if(signalVisuals.beamWidth!==W){
  signalVisuals.beamWidth=W;signalVisuals.beamStrip=signalSurface(W,46,cx=>{
   cx.fillStyle='#ff5e5b38';cx.fillRect(0,0,W,46);cx.fillStyle='#ff6663';cx.fillRect(0,21,W,2);
   for(let x=12;x<W;x+=48)cx.drawImage(signalVisuals.beamChevron,x,1);
  });
 }
 return signalVisuals.beamStrip
}
let signalAssetPromise=null;
function loadSignalAssets(){return signalAssetPromise??=(Promise.all([signalBg,signalAllie,signalBetany,signalEnemies,signalRam,signalLeviathan,interlude4Art].map(cacheDecode)).then(()=>{
 if(signalAllie.naturalWidth!==1216||signalAllie.naturalHeight!==1293||signalBetany.naturalWidth!==1199||signalBetany.naturalHeight!==1312||signalEnemies.naturalWidth!==1536||signalEnemies.naturalHeight!==1024||signalRam.naturalWidth!==2172||signalRam.naturalHeight!==724||!signalLeviathan.naturalWidth||!signalBg.naturalWidth)throw Error('Invalid Signal Stream art');
 signalRiders=[signalAtlas(signalAllie,SIGNAL_RIDER_BOUNDS[0],4,4,true),signalAtlas(signalBetany,SIGNAL_RIDER_BOUNDS[1],4,4,true)];
 signalEnemyAtlas=signalAtlas(signalEnemies,SIGNAL_ENEMY_BOUNDS.flat(),4,3);signalBossTexture=signalCleanTexture(signalLeviathan);
 signalRamAtlas=signalAtlas(signalRam,[[43,108,454,448],[587,270,440,289],[1114,173,477,382],[1654,254,462,246]],4,1);
 signalBoltFrames=signalBuildBoltFrames();signalBakeArt();signalVisuals=signalBuildVisuals();signalBeamStrip();
 [signalBg,signalAllie,signalBetany,signalEnemies,signalRam,signalLeviathan].forEach(releaseImage);
 signalReady=true;signalAssetButton();return true;
}).catch(e=>{console.error('Signal assets did not load',e);signalLoadFailed=true;signalAssetButton();return false}));}
function releaseSignalAssets(){if(!signalReady)return;signalReady=false;signalAssetPromise=null;signal=null;signalRiders=[];signalEnemyAtlas=signalRamAtlas=signalBossTexture=signalBoltFrames=signalVisuals=null;[signalBg,signalAllie,signalBetany,signalEnemies,signalRam,signalLeviathan,interlude4Art].forEach(releaseImage);signalAssetButton()}
window.addEventListener('allie-ready',signalAssetButton);signalAssetButton();
$('signalPractice').onclick=()=>{if(signalLoadFailed){location.reload();return}if(isTouch)fullScreen(true,false);startSignal()};
function signalFreshBoss(){return {active:false,dead:false,kind:'leviathan',hp:SIGNAL_BLUE_HP+SIGNAL_PINK_HP,max:SIGNAL_BLUE_HP+SIGNAL_PINK_HP,bank:[SIGNAL_BLUE_HP,SIGNAL_PINK_HP],maxBank:[SIGNAL_BLUE_HP,SIGNAL_PINK_HP],channel:null,action:'entrance',timer:2.4,phase:0,fire:1.3,hit:0,x:W*.65,y:H*.33,w:Math.min(W*.64,610),h:Math.min(W*.64,610)/3,cycle:0,weak:null}}
function startSignal(){
 if(!signalReady){cacheTitle();screenNote(signalLoadFailed?'Signal Stream artwork did not load. Tap RETRY SIGNAL ASSETS.':'Loading Signal Stream artwork…');if(!signalLoadFailed){const ticket=stageLoadRequest;loadSignalAssets().then(ok=>{if(ticket!==stageLoadRequest||state!=='title')return;if(ok)startSignal();else screenNote('Signal artwork could not load. Tap the stage again to retry.')})};return}
 campaignBeginStage(4);resetExchangeTiming();activeStage=4;state='play';document.documentElement.classList.remove('cachemode','memorymode','storymode','coremode');document.documentElement.classList.add('signalmode');
 exchange=null;story=null;exchangeQueue=[];exchangeSeen=new Set();chatterSeen=new Set();chatterQueue=[];dialogue=null;flags={};clearCombatInput();best=0;t=0;
 signal={elapsed:0,flight:0,checkpoint:0,sector:0,targetSector:-1,bonusTargetSector:-1,boost:false,boostMessage:'',boostMessageTime:0,spawnAt:3.5,wave:0,sectionFlash:0,background:0,safeTalk:true,bossPending:false,finishTimer:null,defeats:0,falls:0,bursts:[],hazards:[],trails:[],trailClock:0,pose:0,priorPose:0,poseBlend:0,glideGroup:0,glideFrame:0,glideClock:0,uiClock:0,anim:0,hitPulse:0,hitSet:new Set(),lastAttack:0,cutCount:0,waitingWave:false,renderLast:null,renderPressure:0,renderLite:false};
 p={x:W*.22,y:H*.50-35,w:42,h:72,vx:0,vy:0,ground:false,air:0,dash:0,dashCd:0,attack:0,inv:0,hurtBlink:0,swap:0,combo:0,comboT:0,facing:1,char:0,hp:6,energy:100,dry:0,specialCd:[0,0],special:null};
 platforms=[];gates=[];foes=[];shots=[];enemyShots=[];bits=[];pickups=[];checkpoints=[];boss=signalFreshBoss();
 zoom=1;camera=0;cameraY=0;shake=flash=zoomPulse=0;impactCam=null;clearSwapSignal();
 for(const id of ['title','storyScene','dialog','exchangeOverlay','returnTitle','speech','bossHud','hint','cacheStats','postCounts'])$(id).hidden=true;
 $('hud').hidden=false;$('hud').inert=false;$('touch').hidden=!isTouch;$('stageNumber').textContent='STAGE 04';$('stageTitle').textContent='SIGNAL STREAM';$('bossName').textContent='SIGNAL LEVIATHAN';
 hud();signalBoostHud();showStageReveal();last=performance.now();beep(420,.24,'triangle',.045,1040)
}
function signalResize(old){signalResetStick();if(signalVisuals)signalBeamStrip();if(!signal||!p||old<=0)return;const k=W/old;p.x=clamp(p.x*k,24,W-p.w-36);if(p.special?.kind==='fist')p.special.prev=fistOrigin(4);for(const f of [...foes,...shots,...enemyShots,...pickups,...signal.trails])f.x*=k;boss.x*=k;boss.w=Math.min(W*.64,610);boss.h=boss.w/3;for(const h of signal.hazards)if(h.x!==undefined)h.x*=k}
function signalClearLane(){return foes.every(f=>f.dead)&&enemyShots.every(s=>s.life<=0)&&signal.hazards.length===0}
function signalCheckpoint(index){
 signal.checkpoint=index;signal.sectionFlash=2.1;signal.safeTalk=signalClearLane();p.hp=6;p.energy=100;p.inv=Math.max(p.inv,1);
 particle(p.x+p.w/2,p.y+p.h*.5,'#a4ffdc',27,160);beep(520,.22,'triangle',.045,1050);hud()
}
function signalRespawn(){
 const bank=boss.active?boss.bank.slice():null,at=signal.checkpoint;signal.falls++;
 Object.assign(p,{x:W*.2,y:H*.50-35,vx:0,vy:0,hp:6,energy:100,attack:0,inv:2,hurtBlink:0,dash:0,dashCd:0,swap:0,special:null,specialCd:[0,0]});
 signal.boost=false;signal.boostMessage='';signal.boostMessageTime=0;signalBoostHud();signal.hazards=[];signal.trails=[];signal.bursts=[];foes=[];shots=[];enemyShots=[];bits=[];pickups=[];signal.hitPulse=0;signal.hitSet=new Set();signal.finishTimer=null;signal.glideGroup=signal.glideFrame=signal.glideClock=0;
 if(at>=SIGNAL_DURATION||bank){boss=signalFreshBoss();if(bank){boss.bank=bank;boss.hp=bank[0]+bank[1]}signal.flight=SIGNAL_DURATION;signalStartBoss(false);boss.timer=2.7}
 else{boss=signalFreshBoss();signal.flight=at;signal.sector=Math.max(0,SIGNAL_SECTORS.findLastIndex(q=>q.at<=at));signal.targetSector=signal.sector-1;signal.bonusTargetSector=signal.sector-1;signal.spawnAt=at+4.5;signal.wave=0;signal.waitingWave=false;signal.bossPending=false;signal.safeTalk=true;$('bossHud').hidden=true}
 exchangeQueue=[];exchange=null;resetExchangeTiming();hud();resume()
}
function signalHurt(dir=0){
 if(p.inv>0||p.special?.kind==='shield'||boss.dead)return false;
 signalBoostSet(false);campaignDamage(1);p.hp=Math.max(0,p.hp-1);p.inv=1.45;p.hurtBlink=.58;p.vx=dir*115;p.vy=-70;shake=5;flash=.13;
 particle(p.x+p.w/2,p.y+p.h/2,'#ff466e',20,200);damageSound();hud();
 if(!p.hp){state='dead';modal('SIGNAL LOST','CONNECTION LOST','Resume at your last transmission checkpoint.','RECONNECT','death')}
 return true
}
function signalFoe(kind,x,y,n=0){
 const specs={wasp:[56,48,3,176],manta:[81,45,4,152],mine:[58,65,3,100],ram:[84,62,8,137],target:[41,36,1,154]},[w,h,hp,speed]=specs[kind];
 return{kind,x,y,base:y,w,h,hp,max:hp,speed,phase:n*.85,age:0,fire:1.35+n*.38,hit:0,dead:false,knock:0,action:'cruise',chargeTime:0,charged:false,blockFx:0,seed:n*13+signal.wave*17}
}
function signalSpawn(section){
 const index=signal.wave++,ramWave=index%2===1;
 const [kind,count]=ramWave?['ram',signal.sector>=3?3:2]:section.patterns[Math.floor(index/2)%section.patterns.length];
 const mid=clamp(270+Math.sin(index*2.1+signal.sector)*114,150,370);
 for(let i=0;i<count;i++){
  const y=kind==='mine'?112+i*(300/Math.max(1,count-1)):clamp(mid+(i-(count-1)*.5)*64,105,397);
  foes.push(signalFoe(kind,W+65+i*(kind==='ram'?152:kind==='manta'?120:84),y,i))
 }
 if(signal.sector>=1&&index%3===2)signal.hazards.push({kind:'gate',x:W+140,gap:clamp(mid,148,390),gapH:signal.sector>=3?142:176,age:0,hit:false});
 if(signal.sector>=2&&index%4===1)signal.hazards.push({kind:'beam',y:clamp(p.y+35,110,410),age:0,tell:1.2,duration:.72,hit:false});
 if(index%5===4)pickups.push({kind:'heart',x:W+120,y:clamp(mid-42,128,385),seed:index,used:false})
}
// Small unarmed packet drones travel in a loose formation. The middle one
// is visibly marked as the chip carrier; it drops a pickup only if destroyed.
function signalSpawnTargets(){
 const mid=clamp(260+Math.sin((signal.sector+1)*2.25)*92,158,363);
 for(let i=0;i<3;i++){
  const f=signalFoe('target',W+62+i*90,mid+(i-1)*62,i);
  f.carrier=i===1;foes.push(f);
 }
 signal.targetSector=signal.sector;
}
// Extra solo carriers later in the flight give players another shot
// after losing an upgrade, without increasing the hostile projectile count.
function signalSpawnBonusTarget(){
 const altitude=clamp(p.y+p.h*.45-18,90,401);
 const f=signalFoe('target',W+62,altitude,1);
 f.carrier=true;foes.push(f);signal.bonusTargetSector=signal.sector;
}
function signalFire(x,y,speed=245,spread=0,angle=null){
 const limit=boss.active?(boss.channel===1?SIGNAL_PINK_SHOT_LIMIT:SIGNAL_BOSS_SHOT_LIMIT):SIGNAL_SHOT_LIMIT;
 if(enemyShots.length>=limit)return false;
 const a=(angle??Math.atan2(p.y+p.h/2-y,p.x+p.w/2-x))+spread;
 enemyShots.push({x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life:5,seed:rnd(0,99),age:0});enemyFireSound();return true
}
function signalBurst(x,y,col='#ff614f',big=false){
 signal.bursts.push({x,y,col,age:0,life:big?.9:.43,size:big?110:42});
 particle(x,y,col,big?65:22,big?400:215);particle(x,y,'#fff0d5',big?30:8,255)
}
function signalBossHud(){
 $('bossName').textContent='SIGNAL LEVIATHAN';$('bossHP').textContent='BLUE '+boss.bank[0]+' / '+boss.maxBank[0]+'    PINK '+boss.bank[1]+' / '+boss.maxBank[1];$('bossBar').style.width=(boss.hp/boss.max*100)+'%';$('bossHud').hidden=!boss.active||boss.dead;
 $('bossBar').style.setProperty('--signal-bank','linear-gradient(90deg,#7ef7d8 0%,#59c7ff '+(boss.bank[0]/Math.max(1,boss.hp)*100)+'%,#ff55a6 '+(boss.bank[0]/Math.max(1,boss.hp)*100)+'%,#ff55a6 100%)')
}
function signalStartBoss(fresh=true){
 signal.safeTalk=false;signal.bossPending=false;signal.checkpoint=SIGNAL_DURATION;foes=[];pickups=[];enemyShots=[];shots=[];signal.hazards=[];
 if(fresh)boss=signalFreshBoss();
 boss.active=true;boss.dead=false;boss.action='entrance';boss.timer=2.4;boss.phase=0;boss.fire=1.4;boss.channel=null;boss.weak=null;p.hp=6;p.energy=100;p.inv=1.6;hud();signalBossHud();
 beep(85,.5,'sawtooth',.06,40)
}
function signalBossPhase(action,seconds,channel=null){
 boss.action=action;boss.timer=seconds;boss.channel=channel;boss.fire=channel===1?1.65:channel===0?1.0:.85;boss.hit=0;
 if(channel!==null){signalBurst(boss.weak?.x??boss.x+100,boss.weak?.y??boss.y+70,colors[channel]);beep(channel?280:530,.20,'triangle',.04,channel?660:1040)}
}
function signalNextBlue(){if(boss.bank[0]>0)signalBossPhase('blue',5.5,0);else signalBossPhase('pinkTell',1.15)}
function signalNextPink(){if(boss.bank[1]>0)signalBossPhase('pink',5.0,1);else signalBossPhase('volleyTell',1.05)}
function signalBossCore(){
 const f=boss,wx=f.x+f.w*.305,wy=f.y+f.h*.42+Math.sin(f.phase*2.8+1.4)*9;
 return{x:wx,y:wy,r:f.channel===1?37:29}
}
function signalUpdateBoss(dt){
 if(!boss.active||boss.dead)return;
 const f=boss;f.phase+=dt;f.timer-=dt;f.hit=Math.max(0,f.hit-dt);f.fire-=dt;
 const width=f.w;
 let tx=W*.61,ty=170+Math.sin(f.phase*1.05)*47;
 if(f.action==='blue'){tx=W*.64;ty=105+Math.sin(f.phase*1.65)*72}
 else if(f.action==='pink'||f.action==='pinkTell'){tx=W*.44;ty=205+Math.sin(f.phase*1.55)*77}
 else if(f.action==='lunge'){tx=W*.34;ty=clamp(p.y-52,100,295)}
 else if(f.action==='retreat'){tx=W*.76;ty=145}
 f.x+=(tx-f.x)*(1-Math.exp(-dt*(f.action==='lunge'?3.7:1.9)));f.y+=(ty-f.y)*(1-Math.exp(-dt*2.3));
 f.weak=signalBossCore();
 if(f.action==='entrance'&&f.timer<=0)signalBossPhase('volleyTell',1.15);
 else if(f.action==='volleyTell'&&f.timer<=0){signalBossPhase('volley',2.25);f.fire=.05}
 else if(f.action==='volley'){
  if(f.fire<=0){f.fire=.83;for(const i of [-1.5,-.5,.5,1.5])signalFire(f.x+16,f.y+f.h*.44,258,i*.35)}
  if(f.timer<=0)signalNextBlue()
 }else if(f.action==='blue'){
  if(f.fire<=0){f.fire=1.12;for(let i=-1;i<=1;i++)signalFire(f.x+15,f.y+f.h*.37,226,i*.35)}
  if(f.timer<=0||!f.bank[0])signalBossPhase('pinkTell',1.2)
 }else if(f.action==='pinkTell'&&f.timer<=0){signalBossPhase('lunge',.85);enemyDashSound()}
 else if(f.action==='lunge'){
  const head={x:f.x+8,y:f.y+20,w:width*.21,h:f.h*.62};if(overlap(p,head))signalHurt(-1);
  if(f.timer<=0)signalNextPink()
 }else if(f.action==='pink'){
  // The melee phase opens with a clear approach window. Keep a few red
  // bolts from the rear, not a radial wall in Betany's path.
  if(f.fire<=0&&f.timer>.55){f.fire=2.05;for(const a of [Math.PI*.76,Math.PI*1.36])signalFire(f.x+width*.56,f.y+f.h*.64,164,0,a)}
  if(f.timer<=0||!f.bank[1])signalBossPhase('retreat',1.0)
 }else if(f.action==='retreat'&&f.timer<=0){f.cycle++;signalBossPhase('volleyTell',1.05)}
}
function signalHitBoss(dmg,char){
 if(!boss.active||boss.dead||boss.channel!==char||boss.bank[char]<=0||boss.hit>0)return false;
 boss.bank[char]=Math.max(0,boss.bank[char]-dmg);boss.hp=boss.bank[0]+boss.bank[1];boss.hit=.095;
 signal.hitPulse=.10;signalBurst(boss.weak.x,boss.weak.y,colors[char]);impactSound(true);
 if(!boss.bank[char]){signalBurst(boss.weak.x,boss.weak.y,colors[char],true);beep(320,.24,'triangle',.04,940)}
 signalBossHud();
 if(!boss.hp){boss.dead=true;boss.active=false;boss.channel=null;signal.finishTimer=3.3;clearCombatInput();shots=[];enemyShots=[];signal.hazards=[];p.special=null;p.attack=0;p.dash=0;shake=12;for(let i=0;i<6;i++)signalBurst(boss.x+boss.w*(.12+i*.13),boss.y+boss.h*.45,i%2?'#ff64a5':'#86f8ff',true);$('bossHud').hidden=true;$('touch').hidden=true}
 return true
}
function signalHitFoe(f,dmg,char,burst=false){
 if(f.dead)return false;
 if(f.kind==='ram'&&char!==1){
  if(f.blockFx<=0){f.blockFx=.18;particle(f.x+5,f.y+f.h*.5,'#ffd9a8',8,150);playGameSfx('crunch',.34,1.45,'block',.10)}
  return false
 }
 if(f.hit>0&&!burst)return false;
 f.hp-=dmg;f.hit=.11;f.knock=120;signal.hitPulse=.065;
 const x=f.x+f.w/2,y=f.y+f.h/2;
 impactSound(dmg>=5);if(!burst){particle(x,y,char?'#ff55ad':'#72d9ff',9,165)}
 if(f.hp<=0){f.dead=true;signal.defeats++;
  if(f.kind==='target'&&f.carrier){pickups.push({kind:'chip',x,y,seed:f.seed,used:false});f.carrier=false}
  if(burst){signal.bursts.push({x,y,col:'#ff5dc3',age:0,life:.43,size:46});particle(x,y,'#ff6dc8',8,250);particle(x,y,'#ffe4f8',3,230)}
  else signalBurst(x,y,char?'#ff5dc3':'#4bc8ff')
 }
 return true
}
function signalStrike(x,y,reach,vertical,damage,hitSet,both=false,extraReach=0){
 const box={x:both?x-reach:x-16,y:y-vertical,w:both?reach*2:reach+16+extraReach,h:vertical*2};
 for(const f of foes)if(!hitSet.has(f)&&!f.dead&&overlap(box,{x:f.x-9,y:f.y-8,w:f.w+18,h:f.h+16})){
  if(signalHitFoe(f,damage,1))hitSet.add(f)
 }
 if(boss.active&&boss.weak&&!hitSet.has(boss)&&overlap(box,{x:boss.weak.x-boss.weak.r,y:boss.weak.y-boss.weak.r,w:boss.weak.r*2,h:boss.weak.r*2})){
  if(signalHitBoss(damage,1))hitSet.add(boss)
 }
 // Regular swipes can parry a single shot close to the board; the Leviathan's
 // familiar parry window stays exactly as it was.
 const parry= boss.active?{...box,w:box.w-(both?0:extraReach)}:{x:both?x-92:x-8,y:y-34,w:both?184:100,h:68};
 for(const s of enemyShots)if(s.life>0&&(boss.active||signal.cutCount<1)&&overlap(parry,{x:s.x-8,y:s.y-8,w:16,h:16})){
  s.life=0;if(!boss.active)signal.cutCount++;particle(s.x,s.y,'#ff9ad6',6,150)
 }
}
function signalAttack(){
 if(p.attack>0||p.special)return;
 if(!p.char){
  if(p.energy<12){if(p.dry<=0){p.dry=.28;beep(110,.07,'triangle',.022,75)}return}
  p.energy-=12;p.attack=.26;signal.lastAttack=.26;signal.shotFired=false;
 }else{p.attack=.33;signal.lastAttack=.33;signal.swingSound=false;signal.hitSet=new Set();signal.cutCount=0;p.combo=p.comboT>0?(p.combo+1)%3:0;p.comboT=.7}
}
function signalCombat(dt,ox,oy){
 const x=p.x+p.w/2,y=p.y+p.h*.45;
 if(p.attack>0&&!p.special){
  const age=signal.lastAttack-p.attack;
  if(!p.char&&!signal.shotFired&&age>=.055){
   signal.shotFired=true;const bolt={x:x+45,y:y-6,vx:815,vy:0,life:2,age:0,seed:rnd(0,100),char:0};
   shots.push(bolt);
   if(signal.boost)for(const offset of [-SIGNAL_BOOST_SPREAD,SIGNAL_BOOST_SPREAD])shots.push({...bolt,x:bolt.x-9,y:bolt.y+offset,seed:rnd(0,100),small:true});
   particle(x+45,y-6,'#80ecff',9,195);heroSound(0,signal.boost?1.15:1)
  }else if(p.char&&age>=.075&&age<.29){
   signalStrike(x-Math.max(0,p.x-ox)*.3,y,152+Math.abs(p.x-ox),60+Math.abs(p.y-oy),p.combo===2?6:5,signal.hitSet,false,signal.boost?SIGNAL_BOOST_REACH:0);
   if(!signal.swingSound){signal.swingSound=true;heroSound(1,p.combo===2?1.16:1)}
  }
 }else signal.swingSound=false;
 if(p.special){
  const sp=p.special;
  if(sp.kind==='fist')fistUpdate(dt);
  else if(sp.kind==='shield'){
   sp.age+=dt;
   for(const f of foes)if(!f.dead&&!sp.hits.has(f)&&withinShield(f,x,y)){if(signalHitFoe(f,4,0))sp.hits.add(f)}
   if(sp.age>=SHIELD_TIME)p.special=null
  }
 }
 for(const s of shots){
  if(s.life<=0)continue;const ax=s.x,ay=s.y;s.x+=s.vx*dt;s.y+=(s.vy||0)*dt;s.age=(s.age||0)+dt;s.life-=dt;
  if(s.x>W+180||s.x<-120||s.y<-100||s.y>H+100){s.life=0;continue}
  const padX=s.small?12:24,padY=s.small?12:24;
  let target=null;
  for(const f of foes)if(!f.dead&&(!target||f.x<target.x)&&cacheSegmentBox(ax,ay,s.x,s.y,f,padX,padY)!==null)target=f;
  if(target){const hit=signalHitFoe(target,s.reflected?4:3,0);if(hit||target.kind==='ram'){s.life=0;continue}}
  if(boss.active&&boss.weak){
   const q=boss.weak,box={x:q.x-q.r,y:q.y-q.r,w:q.r*2,h:q.r*2};
   if(cacheSegmentBox(ax,ay,s.x,s.y,box,s.small?12:23,padY)!==null){
    if(signalHitBoss(s.reflected?5:3,0))s.life=0;
    else if(boss.channel!==0){s.life=0;particle(q.x,q.y,'#e3aaaa',5,100)}
   }
  }
 }
 shots=shots.filter(q=>q.life>0);
 for(const s of enemyShots){
  if(s.life<=0)continue;const ax=s.x,ay=s.y;s.x+=s.vx*dt;s.y+=s.vy*dt;s.age+=dt;s.life-=dt;
  if(s.x<-90||s.x>W+100||s.y<-100||s.y>H+100){s.life=0;continue}
  if(p.special?.kind==='shield'&&Math.hypot(s.x-x,s.y-y)<SHIELD_RADIUS+9){
   const target=boss.active&&boss.weak?boss.weak:{x:s.x+240,y:s.y};const a=Math.atan2(target.y-s.y,target.x-s.x);
   shots.push({x:s.x,y:s.y,vx:Math.cos(a)*650,vy:Math.sin(a)*650,life:1.8,age:0,seed:s.seed,reflected:true,char:0});s.life=0;particle(s.x,s.y,'#a3fff1',12,190);continue
  }
  if(cacheSegmentBox(ax,ay,s.x,s.y,{x:p.x+7,y:p.y+8,w:p.w-14,h:p.h-16},boss.active?5:7,boss.active?5:7)!==null){s.life=0;signalHurt(-1)}
 }
 enemyShots=enemyShots.filter(q=>q.life>0)
}
function signalRamUpdate(f,dt){
 f.chargeTime-=dt;f.blockFx=Math.max(0,f.blockFx-dt);
 if(f.action==='cruise'){
  f.x-=(f.speed+signal.sector*7)*dt;f.y=clamp(f.base+Math.sin(f.phase*2.2)*20,82,410);
  if(!f.charged&&f.x<W-60&&f.x-p.x<420&&f.x-p.x>95){
   f.action='tell';f.chargeTime=.78;f.charged=true;f.targetY=clamp(p.y+p.h*.5-f.h*.5,80,410);
   beep(100,.12,'triangle',.027,205)
  }
 }else if(f.action==='tell'){
  f.x-=22*dt;f.y+=(f.targetY-f.y)*(1-Math.exp(-dt*5));
  if(f.chargeTime<=0){f.action='charge';f.chargeTime=.78;signalBurst(f.x+f.w*.55,f.y+f.h*.5,'#ff794e');enemyDashSound()}
 }else if(f.action==='charge'){
  f.x-=(465+signal.sector*16)*dt;f.y+=(f.targetY-f.y)*(1-Math.exp(-dt*10));
  if(f.chargeTime<=0){f.action='recover';f.chargeTime=.65}
 }else{
  f.x-=(f.speed+signal.sector*7)*dt;
  if(f.chargeTime<=0){f.action='cruise';f.base=f.y}
 }
}
function signalFoeUpdate(dt){
 for(const f of foes){
  if(f.dead)continue;f.age+=dt;f.phase+=dt;f.hit=Math.max(0,f.hit-dt);f.fire-=dt;
  const speed=f.speed+(signal.sector*9);f.x+=f.knock*dt;f.knock*=Math.exp(-dt*6);
  if(f.kind==='ram')signalRamUpdate(f,dt);else{f.x-=speed*dt;
  if(f.kind==='target')f.y=clamp(f.base+Math.sin(f.phase*2.5)*13,78,420);
  else if(f.kind==='wasp')f.y=clamp(f.base+Math.sin(f.phase*3.9)*34,70,420);
  else if(f.kind==='manta')f.y=clamp(f.base+Math.sin(f.phase*1.7)*78,78,408);
  else f.y=clamp(f.base+Math.sin(f.phase*1.75)*18,76,420);
  if(f.kind!=='target'&&f.x<W-35&&f.x>p.x-100&&f.fire<=0){
   f.fire=(f.kind==='mine'?4.2:f.kind==='wasp'?2.95:3.25)+(f.seed%5)*.07;
   const x=f.x+f.w*.25,y=f.y+f.h*.46;
   if(f.kind==='mine'){for(let i=0;i<4;i++)signalFire(x,y,155+signal.sector*9,0,i*Math.PI/2+f.phase*.3)}
   else if(f.kind==='wasp')signalFire(x,y,245+signal.sector*12);
   else for(let i=-1;i<=1;i++)signalFire(x,y,205+signal.sector*13,i*.20)
  }
  }
  if(f.x+f.w<-80){f.dead=true;continue}
  if(f.kind!=='target'&&overlap({x:p.x+6,y:p.y+8,w:p.w-12,h:p.h-16},{x:f.x+9,y:f.y+8,w:f.w-18,h:f.h-14})){
   if(p.special?.kind==='shield')signalHitFoe(f,3,0);else signalHurt(-1)
  }
 }
 foes=foes.filter(f=>!f.dead)
}
function signalHazardUpdate(dt){
 for(const h of signal.hazards){
  h.age+=dt;
  if(h.kind==='gate'){
   h.x-=165*dt;
   if(!h.hit&&p.x+p.w>h.x-7&&p.x<h.x+30&&(p.y+4<h.gap-h.gapH/2||p.y+p.h-4>h.gap+h.gapH/2)){if(signalHurt(-1))h.hit=true}
  }else if(h.age>=h.tell&&h.age<h.tell+h.duration&&!h.hit&&Math.abs(p.y+p.h*.5-h.y)<34){if(signalHurt(-1))h.hit=true}
 }
 signal.hazards=signal.hazards.filter(h=>h.kind==='gate'?h.x>-70:h.age<h.tell+h.duration)
}
function signalEffects(dt){
 signal.background+=dt*(boss.active?115:190);
 signal.hitPulse=Math.max(0,signal.hitPulse-dt*.32);signal.sectionFlash=Math.max(0,signal.sectionFlash-dt);shake=Math.max(0,shake-dt*38);flash=Math.max(0,flash-dt);
 for(const b of bits){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vx*=Math.exp(-dt*1.7);b.life-=dt}
 bits=bits.filter(b=>b.life>0).slice(-360);
 for(const b of signal.bursts)b.age+=dt;signal.bursts=signal.bursts.filter(b=>b.age<b.life);
 for(const q of signal.trails){q.age+=dt;q.x-=100*dt}signal.trails=signal.trails.filter(q=>q.age<q.life).slice(-26)
}
function signalPose(dt,ax,ay){
 signal.anim+=dt;
 // Glide poses have their own timer, independent from an attack or the
 // wall clock. Keep the current axis around diagonals so tiny input changes
 // do not alternate the direction artwork back and forth.
 const vx=p.vx/Math.max(.85,W/960),vy=p.vy,mx=Math.abs(vx),my=Math.abs(vy),previous=signal.glideGroup;
 let group=previous;
 if(Math.hypot(vx,vy)<(previous===0?43:26))group=0;
 else{
  const vertical=previous===6||previous===8;
  const chooseVertical=vertical?my*1.18>=mx:my>mx*1.18;
  group=chooseVertical?(vy<0?6:8):(vx<0?4:2);
 }
 if(group!==previous){signal.glideGroup=group;signal.glideClock=0;signal.glideFrame=0}
 else{
  const delay=group===0?.44:.27;
  signal.glideClock+=dt;
  if(signal.glideClock>=delay){signal.glideClock-=delay;signal.glideFrame=1-signal.glideFrame}
 }
 let frame=signal.glideGroup+signal.glideFrame;
 if(p.hurtBlink>.19)frame=14;
 else if(p.special?.kind==='shield')frame=15;
 else if(p.special?.kind==='fist')frame=p.special.age<.07?10:11;
 else if(p.attack>0)frame=signal.lastAttack-p.attack<.075?10:11;
 else if(p.dash>0)frame=p.dash>.14?12:13;
 if(Math.floor(frame/2)!==Math.floor(signal.pose/2)&&frame!==signal.pose){signal.priorPose=signal.pose;signal.poseBlend=.085}
 signal.pose=frame;signal.poseBlend=Math.max(0,signal.poseBlend-dt);
 signal.trailClock-=dt;
 if(signal.trailClock<=0){signal.trailClock=p.dash>0?.022:.075;signal.trails.push({x:p.x+p.w*.5,y:p.y+p.h+8,char:p.char,frame,age:0,life:p.dash>0?.24:.26,dash:p.dash>0})}
}
function signalFinish(){
 signal.finishTimer=null;campaignFinish(()=>beginStory(INTERLUDE_04,startCore));
}
function signalUpdate(dt){
 if(state!=='play'||!signal)return;t+=dt;
 if(signal.finishTimer!==null){signal.finishTimer-=dt;signalEffects(dt);if(signal.finishTimer<=0)signalFinish();return}
 if(stageRevealTime>0){stageRevealTime=Math.max(0,stageRevealTime-dt);const v=stageRevealTime,n=clamp(Math.min((2.7-v)/.2,v/.62),0,1);$('stageReveal').style.opacity=n;$('stageReveal').style.transform='translate(-50%,-50%) scale('+(.97+.03*n)+')';if(v<=0){$('stageReveal').hidden=true;queueExchange('signalOpen');startQueuedExchange()}return}
 if(startQueuedExchange())return;
 signal.elapsed+=dt;signal.boostMessageTime=Math.max(0,signal.boostMessageTime-dt);
 if(dialogue){dialogue.time-=dt;if(dialogue.time<=0){dialogue=null;if(chatterQueue.length)displayChatter(chatterQueue.shift());else $('speech').hidden=true}}
 for(const k of ['attack','dash','dashCd','inv','hurtBlink','swap','comboT','dry'])p[k]=Math.max(0,p[k]-dt);
 p.energy=Math.min(100,p.energy+23*dt);p.specialCd=p.specialCd.map(cd=>Math.max(0,cd-dt));
 if(edgeKey('switch')){if(switchHero()){signal.hitSet=new Set();signal.shotFired=true;signal.poseBlend=0;signal.trails=[]}}
 let ax=(held.right?1:0)-(held.left?1:0),ay=(held.down?1:0)-(held.up||held.jump?1:0);
 if(!ax)ax=signalStick.x;if(!ay)ay=signalStick.y;
 const norm=Math.max(1,Math.hypot(ax,ay));ax/=norm;ay/=norm;p.facing=1;
 if(edgeKey('dash')&&p.dashCd<=0){p.dash=p.char?.23:.17;p.dashCd=.64;p.inv=Math.max(p.inv,.25);const a=Math.atan2(ay,ax||(!ay?1:0));p.dashX=Math.cos(a);p.dashY=Math.sin(a);particle(p.x,p.y+50,colors[p.char],19,240);dashSound()}
 if(edgeKey('special'))trySpecial();
 if(held.attack||edgeKey('attack')){delete edge.attack;signalAttack()}
 const ox=p.x,oy=p.y,speed=p.char?355:313,xScale=Math.max(.85,W/960);
 if(p.dash>0){p.vx=p.dashX*(p.char?795:650)*xScale;p.vy=p.dashY*(p.char?720:590)}
 else{const easing=1-Math.exp(-dt*(p.char?12:10));p.vx+=(ax*speed*xScale-p.vx)*easing;p.vy+=(ay*speed-p.vy)*easing}
 const minX=boss.active?19:25,maxX=W-p.w-(boss.active?25:35),minY=boss.active?62:75,maxY=H-p.h-(boss.active?43:57);
 p.x=clamp(p.x+p.vx*dt,minX,maxX);p.y=clamp(p.y+p.vy*dt,minY,maxY);
 if(p.x===minX||p.x===maxX)p.vx=0;if(p.y===minY||p.y===maxY)p.vy=0;
 if(!boss.active&&!signal.bossPending){
  signal.flight=Math.min(SIGNAL_DURATION,signal.flight+dt);best=signal.flight;
  const sec=Math.max(0,SIGNAL_SECTORS.findLastIndex(q=>q.at<=signal.flight));
  if(sec>signal.sector){
   signal.sector=sec;signalCheckpoint(SIGNAL_SECTORS[sec].at);signal.spawnAt=signal.flight+4.5;signal.wave=0;signal.waitingWave=true;
   if(sec===1)queueExchange('signalRelay');if(sec===3)queueExchange('signalDark')
  }
  const q=SIGNAL_SECTORS[sec];
  const clear=signalClearLane();
  signal.safeTalk=clear;
  if(signal.flight<q.end-1&&signal.flight>=signal.spawnAt){
   if(signal.waitingWave&&!clear)signal.spawnAt=signal.flight+.4;
   else{signal.waitingWave=false;signal.safeTalk=false;signalSpawn(q);signal.spawnAt=signal.flight+q.interval}
  }
  if(signal.targetSector<signal.sector&&signal.flight>=q.at+9.5&&signal.flight<q.end-3){
   signalSpawnTargets();signal.safeTalk=false;
  }
  if(q.bonusChipAt!==undefined&&signal.bonusTargetSector<signal.sector&&signal.flight>=q.at+q.bonusChipAt&&signal.flight<q.end-3){
   signalSpawnBonusTarget();signal.safeTalk=false;
  }
  // Nothing is teleported away at sector boundaries. Remaining enemies and
  // hazards travel offscreen naturally; the next sector gives them room.
  if(signal.flight>=SIGNAL_DURATION&&clear){signal.bossPending=true;signal.safeTalk=true;signalCheckpoint(SIGNAL_DURATION);queueExchange('signalBoss');signal.bossWait=0}
 }
 if(signal.bossPending){
  signal.bossWait+=dt;
  if(startQueuedExchange())return;
  if(!exchangeQueue.includes('signalBoss')&&signal.bossWait>1.45||signal.bossWait>10){signalStartBoss()}
 }
 signalFoeUpdate(dt);if(state!=='play')return;
 signalHazardUpdate(dt);if(state!=='play')return;
 signalUpdateBoss(dt);if(state!=='play')return;
 signalCombat(dt,ox,oy);if(state!=='play')return;
 for(const q of pickups){
  q.x-=145*dt;
  if(q.used||Math.hypot(q.x-p.x-p.w/2,q.y-p.y-p.h/2)>=SIGNAL_PICKUP_RADIUS)continue;
  if(q.kind==='chip'){if(!signal.boost){q.used=true;signalBoostSet(true)}}
  else if(p.hp<6){q.used=true;p.hp++;hud();beep(500,.15,'sine',.035,960)}
 }
 pickups=pickups.filter(q=>!q.used&&q.x>-50);
 signalPose(dt,ax,ay);signalEffects(dt);
 // HUD writes at 20 Hz rather than rebuilding text and accessibility
 // attributes on every simulation tick. Combat and steering stay unthrottled.
 signal.uiClock-=dt;
 if(signal.uiClock<=0){
  signal.uiClock=.05;energyHud();specialHud();
  $('progress').style.width=(boss.dead?100:boss.active?90+(1-boss.hp/boss.max)*10:Math.min(90,best/SIGNAL_DURATION*90))+'%';
 }
 let hint=boss.active?(boss.channel===0?'BLUE CORE EXPOSED • ALLIE: FIRE':boss.channel===1?'PINK SEAL EXPOSED • BETANY: CLOSE IN':boss.action==='pinkTell'||boss.action==='lunge'?'LEVIATHAN DIVING • DODGE THEN SWITCH':boss.action==='volleyTell'?'CHARGE DETECTED • GET CLEAR':'DODGE THE RED PROJECTILES'):signal.flight<7?'DRAG TO STEER • DASH • SWAP':signal.hazards.some(h=>h.kind==='beam'&&h.age<h.tell)?'WARNING • CHANGE ALTITUDE':signal.sectionFlash>0?'CHECKPOINT • SIGNAL RESTORED':foes.some(f=>!f.dead&&f.kind==='ram'&&f.x<W)?'FIREWALL RAM • BETANY BREAKS SHIELDS':'';
 if(signal.boostMessageTime>0&&!boss.active&&!signal.hazards.some(h=>h.kind==='beam'&&h.age<h.tell))hint=signal.boostMessage;
 const hintEl=$('hint');if(hintEl.textContent!==hint)hintEl.textContent=hint;if(hintEl.hidden!==!hint)hintEl.hidden=!hint;
 // A very limited zoom preserves the whole flight arena and telegraphs.
 const target=dynamicCamera?1+Math.min(.045,Math.max(signal.hitPulse*.4,switchZoom()*.45,p.dash>0?.024:0)):1;zoom+=(target-zoom)*(1-Math.exp(-dt*8));
}

function signalBackdrop(){
 const {bgTiles,w:ww,h:hh}=signalVisuals;
 const offset=signal.background*.27,idx=Math.floor(offset/ww),shift=offset%ww;
 // The RGB background is opaque and spans the entire canvas; no underlying
 // gradient or extra offscreen tiles are necessary.
 for(let i=0,x=Math.floor(-shift);x<W;i++,x+=ww)g.drawImage(bgTiles[(idx+i)&1],x,-(hh-H)*.5);
 // Actual moving midground packets, faint far-light motes and near foreground
 // fragments, rather than a single drifting background image.
 const scroll=signal.background;
 g.save();g.globalAlpha=.37;
 for(let i=0;i<36;i+=signal.renderLite?2:1){
  const v=(i*71.3+13)%W,x=((v-scroll*.54)%W+W)%W,y=62+(i*53)%415;
  rect(x,y,5+i%4*6,1+i%2,i%3===0?'#d1b8ff':'#63dcff')
 }
 g.globalAlpha=.46;
 for(const [lane,col,sp] of [[70,'#58e9ff',.99],[116,'#f6b760',1.18],[440,'#6bbaff',.83],[487,'#eaa65f',1.24]]){
  const period=190,off=(scroll*sp)%period;
  g.strokeStyle=col+'77';g.lineWidth=1;g.beginPath();g.moveTo(0,lane);g.bezierCurveTo(W*.25,lane+19,W*.72,lane-18,W,lane);g.stroke();
  for(let x=-off;x<W;x+=signal.renderLite?period*2:period){
   const yy=lane+Math.sin(x*.007+lane)*7;rect(x,yy,38,2,col);rect(x+17,yy-3,20,8,col+'44');rect(x-35,yy+2,20,1,col+'bb')
  }
 }
 // Sector tint gradually becomes more ominous but the action lane stays clean.
 if(signal.sector>=2){g.globalAlpha=.07+signal.sector*.025;rect(0,0,W,H,signal.sector>=4?'#b51658':'#63279a')}
 g.restore()
}
function signalForeground(){
 const scroll=signal.background;
 g.save();g.globalAlpha=.62;
 for(let i=0;i<12;i+=signal.renderLite?2:1){
  const x=((i*(W/7+25)-scroll*(1.1+(i%3)*.28))%(W+190)+W+190)%(W+190)-95;
  const y=i%2?H+5-(i*19)%43:-8+(i*13)%36,sz=12+(i*17)%36;
  polys([[x-sz,y-8],[x+sz*.2,y-sz*.38],[x+sz,y+2],[x+sz*.34,y+sz*.55],[x-sz*.65,y+sz*.3]],'#16152c','#533d8599',1.4);
  rect(x-sz*.24,y,Math.max(5,sz*.42),2,i%3?'#657bcf':'#e3a35f');
 }
 g.restore()
}
function signalDrawRiderAt(char,frame,x,y,alpha=1,tilt=0){
 const atlas=signalRiders[char];if(!atlas)return;
 const f=atlas.frames[clamp(frame,0,15)];
 g.save();g.translate(x,y);g.rotate(tilt);g.globalAlpha=alpha;signalPaint(alpha>.8?f.lit:f.plain);g.restore()
}
function signalThrusters(x,y,char,age=0,dash=false){
 const col=colors[char],pulse=.72+.28*Math.sin(t*23+age*7);
 g.save();g.globalAlpha=1-age;
 const length=(dash?64:27)*pulse;
 glow(x-23,y-3,27,col+'60');
 for(let i=0;i<4;i++){
  const yy=y-6+i*3;const grad=g.createLinearGradient(x-23-length,yy,x-12,yy);grad.addColorStop(0,'transparent');grad.addColorStop(.65,col+'90');grad.addColorStop(1,'#f3ffff');
  rect(x-23-length-i*3,yy,length+11,2,grad)
 }
 g.globalAlpha*=.7;rect(x-31-length,y+3,10,2,col);g.restore()
}
function signalDrawPlayer(){
 const x=p.x+p.w*.5,y=p.y+p.h+8,mid=p.y+p.h*.45,col=colors[p.char];
 for(let i=0;i<signal.trails.length;i+=signal.renderLite?2:1){
  const q=signal.trails[i];const alpha=Math.max(0,1-q.age/q.life);
  if(q.dash)signalDrawRiderAt(q.char,q.frame,q.x,q.y,alpha*.18);
  g.save();g.globalAlpha=alpha*.55;g.drawImage(signalVisuals.trail[q.char],q.x-36,q.y-4,41,q.dash?4:2);g.restore()
 }
 if(p.swap>0)switchArt();
 const bob=reducedBoltMotion?0:Math.sin(t*4.5)*1.7;
 const tilt=reducedBoltMotion?0:clamp(p.vy/Math.max(400,Math.abs(p.vx)+400)*.15,-.16,.16);
 signalThrusters(x,y+bob,p.char,0,p.dash>0);
 const alpha=p.hurtBlink>0&&!reducedBoltMotion?(Math.floor(t*13)%2?.64:1):1;
 if(signal.poseBlend>0&&signal.priorPose!==signal.pose&&!reducedBoltMotion){const blend=clamp(signal.poseBlend/.085,0,1);signalDrawRiderAt(p.char,signal.priorPose,x,y+bob,blend*.34,tilt);signalDrawRiderAt(p.char,signal.pose,x,y+bob,alpha*(1-blend*.25),tilt)}
 else signalDrawRiderAt(p.char,signal.pose,x,y+bob,alpha,tilt);
 if(p.special?.kind==='shield')shieldArt(x,mid,p.special);
 else if(p.special?.kind==='fist')fistArt(p.special);
 else if(p.char&&p.attack>0&&signal.lastAttack-p.attack>.055){if(signal.boost)signalExtraSlashArt(x,mid);meleeFlash(x,mid,1)}
 else if(!p.char&&p.attack>0&&signal.lastAttack-p.attack>.04){
  g.save();g.globalAlpha=clamp(p.attack/.18,0,1);glow(x+45,mid-6,27,'#56ccff99');polys([[x+34,mid-6],[x+48,mid-12],[x+58,mid-6],[x+48,mid+1]],'#dffeff');g.restore()
 }
 if(p.inv>0&&p.dash>0){g.save();g.globalAlpha=.55;g.strokeStyle=col;g.lineWidth=1.8;g.beginPath();g.ellipse(x,mid,56,45,0,0,Math.PI*2);g.stroke();g.restore()}
 switchIdentity()
}
function signalRamArt(f){
 const frame=f.action==='charge'?3:f.action==='tell'?2:Math.floor(f.age*7)%2,q=signalRamAtlas.frames[frame];
 const x=f.x+f.w*.5,y=f.y+f.h*.5;
 if(f.action==='tell'){
  const pulse=.4+.6*Math.sin(f.age*28)**2,ty=f.targetY+f.h*.5;
  g.save();g.globalAlpha=.22+.35*pulse;g.strokeStyle='#ff7651';g.lineWidth=1.7;g.setLineDash([9,11]);g.beginPath();g.moveTo(Math.max(12,x-460),ty);g.lineTo(x-32,ty);g.stroke();g.setLineDash([]);
  for(let j=0;j<3;j++){const xx=x-68-j*29;polys([[xx+9,ty-7],[xx,ty],[xx+9,ty+7]],'transparent','#ffb17b',2)}
  g.restore()
 }
 g.save();g.translate(x,y);g.globalAlpha=f.hit>0?.64:1;
 if(f.action==='charge'){
  for(let k=0;k<4;k+=signal.renderLite?2:1){g.globalAlpha=.26-k*.045;signalPaint(q.charge,22+k*22,0)}
  g.globalAlpha=f.hit>0?.64:1;
 }
 signalPaint(f.action==='charge'?q.charge:q.lit);g.restore();
 // A rounded hex firewall covers the front. Its distinct gold/pink outline
 // reads against the purple scenery; Allie's blocked shots make it flash.
 g.save();g.translate(x-7,y);const pulse=f.blockFx>0?1:.63+.13*Math.sin(f.age*5);
 g.shadowColor=f.hit>0?'#ff5dc2':'#ffb56e';g.shadowBlur=signal.renderLite?0:f.blockFx>0?22:9;g.globalAlpha=pulse;
 const hex=[[-43,-10],[-24,-38],[20,-38],[40,-9],[30,28],[-12,40],[-40,18]];
 polys(hex,'#ffb35c12',f.hit>0?'#ffb2e3':'#ffd296',1.9);
 g.beginPath();g.moveTo(-43,-10);g.lineTo(-24,-38);g.lineTo(1,-38);g.strokeStyle='#fff3cf';g.lineWidth=f.blockFx>0?4:2.6;g.stroke();
 g.shadowBlur=0;g.strokeStyle='#ff77c8';g.lineWidth=2;g.beginPath();g.moveTo(-18,-24);g.lineTo(-25,-8);g.lineTo(-13,0);g.lineTo(-20,16);g.stroke();
 g.restore();
 if(f.hit>0||f.hp<f.max){rect(x-21,y-43,42,3,'#421f35');rect(x-21,y-43,42*f.hp/f.max,3,'#ff99c5')}
}
function signalEnemyArt(f){
 if(f.kind==='ram'){signalRamArt(f);return}
 const row=f.kind==='wasp'||f.kind==='target'?0:f.kind==='manta'?1:2;
 const loop=[0,1,2,3,2,1],rate=f.kind==='target'?9:f.kind==='wasp'?13:f.kind==='manta'?7:5;
 const frame=loop[Math.floor(f.age*rate+f.seed)%loop.length],q=signalEnemyAtlas.frames[row*4+frame];
 const x=f.x+f.w*.5,y=f.y+f.h*.5;
 g.save();g.translate(x,y);g.rotate(f.kind==='manta'?Math.cos(f.phase*1.7)*.16:Math.sin(f.phase*3)*.055);
 g.globalAlpha=f.hit>0?.62:1;if(f.kind==='target')g.scale(.72,.72);signalPaint(f.hit>0?q.hit:q.lit);
 g.restore();
 if(f.kind==='target'&&f.carrier)signalPickupArt({kind:'chip',x,y:y-25,seed:f.seed},.52);
 if(f.kind==='mine'){g.save();g.globalAlpha=.40+.2*Math.sin(f.phase*5);g.strokeStyle='#ff664c';g.lineWidth=1.4;g.beginPath();g.ellipse(x,y,29+Math.sin(f.phase*5)*4,31+Math.sin(f.phase*5)*4,0,0,Math.PI*2);g.stroke();g.restore()}
 if(f.hit>0||f.hp<f.max){rect(x-18,y-f.h/2-9,36,3,'#421f35');rect(x-18,y-f.h/2-9,36*f.hp/f.max,3,'#ff8d7e')}
}
// Cache the same glowing, flickering bolts as small transparent animation
// frames. The battle canvas does one rotated blit per bolt rather than
// recomputing a gradient, shadow, paths and pixel fragments every frame.
function signalBuildBoltFrames(){
 return [false,true].map(enemy=>Array.from({length:8},(_,phase)=>{
  const cv=document.createElement('canvas');cv.width=128;cv.height=86;
  const ctx=cv.getContext('2d'),length=enemy?17:34,col=enemy?'#ff493f':'#2f9bff',core=enemy?'#fff1ca':'#e3ffff';
  ctx.translate(78,43);ctx.shadowColor=col;ctx.shadowBlur=enemy?13:18;
  const r=enemy?19:28,halo=ctx.createRadialGradient(0,0,0,0,0,r);
  halo.addColorStop(0,col+'77');halo.addColorStop(1,'transparent');ctx.fillStyle=halo;ctx.fillRect(-r,-r,r*2,r*2);
  function poly(points,fill,stroke){
   ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
   ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke()}
  }
  const jitter=1.7*Math.sin(phase*3.7);
  poly([[-length,0],[-length*.45,-5-jitter],[2,-7],[12,0],[2,7],[-length*.45,5+jitter]],col,core);
  poly([[-length*.5,0],[0,-3],[9,0],[0,3]],core);
  ctx.shadowBlur=0;
  for(let i=0;i<5;i++){ctx.fillStyle=i%2?col:core;ctx.fillRect(-length-i*6,Math.sin(phase+i*4)*7,5+i%3*4,1.4)}
  return cv
 }))
}
function signalProjectileArt(s,enemy=false){
 const a=Math.atan2(s.vy||0,s.vx),phase=reducedBoltMotion?0:Math.floor((s.age||0)*32+s.seed)%8;
 const frame=signalBoltFrames[enemy?1:0][phase];
 g.save();g.translate(s.x,s.y);g.rotate(a);if(s.small)g.scale(.64,.64);g.drawImage(frame,-78,-43);g.restore()
}
function signalHazardArt(h){
 if(h.kind==='gate'){
  const x=h.x,lo=h.gap-h.gapH/2,hi=h.gap+h.gapH/2;
  // Completely offscreen walls still advance and collide using world state;
  // they simply don't spend render time. Crop the cached wall to the exact
  // opening (never change its bounds or collision geometry).
  if(x<-86||x>W+86)return;
  const {gate,cap,gapLabel}=signalVisuals;
  if(lo>0)g.drawImage(gate,0,0,80,lo,x-30,0,80,lo);
  if(hi<H)g.drawImage(gate,0,hi,80,H-hi,x-30,hi,80,H-hi);
  g.drawImage(cap,x-33,lo-30);g.drawImage(cap,x-33,hi-30);
  g.drawImage(gapLabel,x+5-23,h.gap-10);
 }else{
  const firing=h.age>=h.tell,alpha=firing?.9:.33+.25*Math.sin(t*14);
  g.save();g.globalAlpha=alpha;
  if(firing){rect(0,h.y-23,W,46,'#ff3a4c88');rect(0,h.y-2,W,5,'#fff8da')}
  else{g.drawImage(signalBeamStrip(),0,h.y-23);g.drawImage(signalVisuals.danger,W*.53-33,h.y-47)}
  g.restore()
 }
}
function signalBossArt(){
 if((!boss.active&&!boss.dead)||!signalBossTexture)return;
 const f=boss;if(f.dead&&signal.finishTimer===null)return;
 const death=f.dead?clamp(signal.finishTimer/2.8,0,1):1,tex=signalBossTexture,sw=tex.width,sh=tex.height;
 const n=22,sc=f.w/sw,hh=sh*sc;
 // Overlapping thin strips carry a smoothly travelling sine wave through
 // the original armor segments, so the Leviathan coils rather than slides.
 g.save();g.globalAlpha=death*(f.hit>0?.86:1);g.shadowBlur=0;
 for(let i=n-1;i>=0;i--){
  const left=Math.floor(i*sw/n),right=Math.min(sw,Math.ceil((i+1)*sw/n)+1),dx=f.x+left*sc,frac=i/n;
  const wave=Math.sin(f.phase*2.8+frac*7)*((f.action==='lunge'?26:17)*frac+3);
  g.drawImage(tex,left,0,right-left,sh,dx,f.y+wave,(right-left)*sc+.35,hh)
 }
 g.restore();
 if(f.dead)return;
 const q=f.weak||signalBossCore(),col=f.channel===0?'#7af4ed':f.channel===1?'#ff58b5':'#ff5b54';
 g.save();g.globalAlpha=f.channel===null?.52:1;glow(q.x,q.y,65,col+'96');
 g.lineWidth=3;g.strokeStyle=col;g.beginPath();g.arc(q.x,q.y,q.r+4+Math.sin(f.phase*8)*2,0,Math.PI*2);g.stroke();
 if(f.channel!==null){
  g.strokeStyle='#fff5fa';g.lineWidth=1.5;for(let i=0;i<4;i++){const a=f.phase*1.6+i*Math.PI/2;g.beginPath();g.arc(q.x,q.y,q.r+10,a,a+.72);g.stroke()}
  const s=f.channel===0?'BLUE CORE':'PINK SEAL';rect(q.x-47,q.y-q.r-30,94,18,'#150c25da');label(s,q.x,q.y-q.r-17,12,col,'center')
 }else if(f.action==='volleyTell'||f.action==='pinkTell'){
  const x=f.x+30,y=f.y+hh*.38;
  g.globalAlpha=.55+.3*Math.sin(f.phase*15);glow(x,y,55,'#ff5338aa');
  if(f.action==='pinkTell'){rect(0,y-31,x,62,'#ff382c25');g.strokeStyle='#ff8872';g.setLineDash([12,9]);g.beginPath();g.moveTo(0,y);g.lineTo(x,y);g.stroke();g.setLineDash([])}
 }
 g.restore()
}
function signalRenderBudget(){
 const now=performance.now(),gap=signal.renderLast===null?0:(now-signal.renderLast)/1000;
 signal.renderLast=now;
 if(state!=='play'||stageRevealTime>0||exchangeGrace>0||gap<=0||gap>1)return;
 // Hysteresis avoids flickering between quality levels. Only background
 // decoration, optional trails and explosion debris are reduced.
 const dt=Math.min(gap,.09);
 signal.renderPressure=clamp(signal.renderPressure+(gap>.032?dt:-dt*.32),0,1.4);
 if(signal.renderPressure>.44)signal.renderLite=true;
 else if(signal.renderPressure<.09)signal.renderLite=false;
}
function signalVisible(x,y,pad=80){return x>=-pad&&x<=W+pad&&y>=-pad&&y<=H+pad}
function signalDraw(){
 if(!p||!signal||!signalVisuals)return;
 signalRenderBudget();signalBackdrop();
 const zx=p.x+p.w*.5,zy=p.y+p.h*.5;
 g.save();g.translate(zx*(1-zoom)+(shake?rnd(-shake,shake):0),zy*(1-zoom)+(shake?rnd(-shake*.35,shake*.35):0));g.scale(zoom,zoom);
 for(const h of signal.hazards)signalHazardArt(h);
 for(const q of pickups)if(signalVisible(q.x,q.y,48))signalPickupArt(q);
 for(const f of foes)if(!f.dead&&f.x+f.w>-150&&f.x<W+170)signalEnemyArt(f);
 signalBossArt();
 for(const s of shots)if(signalVisible(s.x,s.y,105))signalProjectileArt(s);for(const s of enemyShots)if(signalVisible(s.x,s.y,85))signalProjectileArt(s,true);
 signalDrawPlayer();
 for(const b of signal.bursts){const u=b.age/b.life,r=b.size*(.25+u);if(!signalVisible(b.x,b.y,r+20))continue;g.save();g.globalAlpha=(1-u)*.9;if(!signal.renderLite||b.size>60)glow(b.x,b.y,r,b.col+'88');g.strokeStyle=b.col;g.lineWidth=2.3;g.beginPath();g.arc(b.x,b.y,r,0,Math.PI*2);g.stroke();for(let i=0;i<7;i+=signal.renderLite?2:1){const a=i*2.399+u;rect(b.x+Math.cos(a)*r,b.y+Math.sin(a)*r,9*(1-u)+2,2,b.col)}g.restore()}
 for(let i=0;i<bits.length;i+=signal.renderLite?2:1){const b=bits[i];if(!signalVisible(b.x,b.y,24))continue;g.globalAlpha=clamp(b.life/b.max,0,1);rect(b.x,b.y,b.s,b.s,b.col)}g.globalAlpha=1;g.restore();
 signalForeground();
 if(signal.sectionFlash>0&&!boss.active){g.save();g.globalAlpha=Math.min(1,signal.sectionFlash/.5);const sec=SIGNAL_SECTORS[signal.sector];rect(W*.33,H*.24,W*.34,27,'#100e29cb');label(sec.name,W/2,H*.24+18,15,'#d9e8ff','center');g.restore()}
 if(flash>0)rect(0,0,W,H,'rgba(255,30,92,'+flash*.44+')')
}
