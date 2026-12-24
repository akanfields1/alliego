'use strict';
// CHAOS FIST: a single extending hard-light punch across all five modes.
// The same envelope drives both the painted sprite and damage. Each target
// may be struck only once per use, including bosses with multiple hitboxes.
const FIST_COOLDOWN=10,FIST_DURATION=.56,FIST_STRIKE_START=.065,FIST_STRIKE_END=.36;
const FIST_PROFILES={
 1:{reach:224,height:110,damage:8,knock:106},
 2:{reach:270,height:120,damage:7,knock:0},
 3:{reach:224,height:110,damage:8,knock:106},
 4:{reach:252,height:130,damage:12,knock:155},
 5:{reach:224,height:115,damage:9,knock:560}
};
function fistOrigin(stage=activeStage){
 if(stage===5){const lane=coreY(),d=coreDepth(lane);return{x:coreX(),y:coreAttackY(lane)-p.jumpZ,lane,depth:d}}
 return{x:p.x+p.w*.5,y:p.y+(stage===4?p.h*.45:39),lane:0,depth:1}
}
function fistEnvelope(age){
 // A tight anticipation, explosive extension, a brief fully-extended impact,
 // then retract/dissolve. No traveling projectile detached from Betany's hand.
 const extend=clamp((age-.025)/.14,0,1),retract=clamp((age-.37)/.19,0,1);
 return (.23+.77*(1-Math.pow(1-extend,3)))*(1-.56*retract)
}
function fistShape(sp,origin,stage=activeStage){
 const profile=FIST_PROFILES[stage],u=fistEnvelope(sp.age),depth=origin.depth||1;
 const wrist=origin.x+sp.face*30*depth,width=profile.reach*u*depth,height=profile.height*(.5+.5*u)*depth;
 const x=sp.face>0?wrist-12*depth:wrist-width+12*depth;
 return{wrist,x,y:origin.y-height*.5,w:width,h:height,centerY:origin.y}
}
function fistHitBox(sp,origin,stage=activeStage){
 const r=fistShape(sp,origin,stage),d=origin.depth||1;
 // Match the energy body, excluding the faint wisps at the transparent edge.
 return{ x:r.x+4*d,y:r.y+r.h*.09,w:Math.max(1,r.w-8*d),h:r.h*.82 }
}
function fistUnion(a,b){
 const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
 return{x,y,w:Math.max(a.x+a.w,b.x+b.w)-x,h:Math.max(a.y+a.h,b.y+b.h)-y}
}
function fistStart(){
 if(p.char!==1||p.special||p.drop||p.specialCd[1]>0)return false;
 p.specialCd[1]=FIST_COOLDOWN;p.attack=0;p.comboT=0;p.homeSwing=null;p.cacheCut=null;
 if(activeStage===3&&memory)memory.swing=null;
 const origin=fistOrigin(),face=activeStage===4?1:p.facing||1;
 p.special={kind:'fist',age:0,face,hits:new Set(),prev:origin,sounded:false};
 // A tiny windup protection window prevents a charging foe from canceling
 // the move before it reaches the first active frame. Not a shield.
 p.inv=Math.max(p.inv,activeStage===5?.44:.26);
 if(activeStage===5){core.action=null;core.combo=core.comboTime=core.buffer=0;core.pulse=Math.max(core.pulse,.65)}
 if(activeStage===4){signal.hitPulse=Math.max(signal.hitPulse,.08);signal.hitSet=new Set();signal.swingSound=false}
 if(activeStage===1||activeStage===3)cameraKick(.085);
 specialHud();return true
}
function fistPlatformDamage(sp,box){
 const profile=FIST_PROFILES[activeStage];
 for(const f of [...foes,boss]){
  if(!f||f.dead||(f===boss&&!boss.active)||sp.hits.has(f))continue;
  if(activeStage===2&&(f===boss||f.kind==='core')&&sp.hits.has(boss))continue;
  const target=activeStage===2?cacheDamageBox(f):platformDamageBox(f);
  if(!overlap(box,target))continue;
  if(hitEnemy(f,profile.damage,sp.face)){
   sp.hits.add(f);
   if(activeStage===2&&(f.kind==='core'||f===boss))sp.hits.add(boss);
   if(activeStage!==2)shove(f,sp.face,profile.knock);
  }
 }
 if(activeStage===1)for(const q of gates){
  if(q.open||q.kind!=='break'||sp.hits.has(q)||!overlap(box,q))continue;
  sp.hits.add(q);q.hp-=3;impactKick(q.x+q.w*.5,p.y+39,.11);impactSound(true);
  particle(q.x+q.w*.5,q.y+q.h*.5,'#ff56ba',20,230);
  if(q.hp<=0)unlockGate(q)
 }
}
function fistFlightDamage(sp,box){
 const profile=FIST_PROFILES[4];
 for(const f of foes){
  if(f.dead||sp.hits.has(f)||!overlap(box,{x:f.x-9,y:f.y-8,w:f.w+18,h:f.h+16}))continue;
  if(signalHitFoe(f,profile.damage,1)){sp.hits.add(f);f.knock=Math.max(f.knock||0,profile.knock)}
 }
 if(boss.active&&boss.weak&&!sp.hits.has(boss)){
  const q=boss.weak;
  if(overlap(box,{x:q.x-q.r,y:q.y-q.r,w:q.r*2,h:q.r*2})&&signalHitBoss(profile.damage,1))sp.hits.add(boss)
 }
}
function fistCoreDamage(sp,box,origin){
 const profile=FIST_PROFILES[5],lane=origin.lane,depth=origin.depth||1;
 // In the belt-scroll stage the visible y coordinate is not floor depth:
 // enemies must be in front of Betany and on an adjacent lane.
 let hit=null,count=0;
 for(const f of foes){
  if(f.dead||sp.hits.has(f)||Math.abs(f.y-lane)>64*depth||f.x<box.x-18||f.x>box.x+box.w+18)continue;
  if(coreHurtEnemy(f,profile.damage,profile.knock,.95,sp.face,true,1)){
   sp.hits.add(f);hit=hit||f;count++;
  }
 }
 for(const q of core.crates){
  if(q.broken||sp.hits.has(q)||Math.abs(q.y-lane)>72*depth||q.x<box.x-18||q.x>box.x+box.w+18)continue;
  sp.hits.add(q);coreCrateHit(q,profile.damage)
 }
 if(count)coreHitStop(count>1?.075:.065,true,hit)
}
function fistClearShots(sp,box){
 // Unlike the old full-screen bomb, only projectiles inside the fist's
 // forward sweep are destroyed. Ground shockwaves and lane beams still matter.
 if(activeStage===5){
  const lane=coreY();
  for(const s of enemyShots)if(s.life>0&&Math.abs(s.y-lane)<46&&s.x>=box.x-8&&s.x<=box.x+box.w+8){s.life=0;particle(s.x,coreAttackY(s.y),'#ff9ad6',5,150)}
 }else for(const s of enemyShots){
  if(s.life<=0||s.wave||!overlap(box,{x:s.x-8,y:s.y-8,w:16,h:16}))continue;
  s.life=0;particle(s.x,s.y,'#ff9ad6',5,150)
 }
}
function fistUpdate(dt){
 const sp=p.special;if(sp?.kind!=='fist')return;
 const origin=fistOrigin(),previous=sp.prev||origin;
 sp.age+=dt;p.facing=sp.face;
 if(sp.age>=FIST_STRIKE_START&&!sp.sounded){
  sp.sounded=true;heroSound(1,1.4);shake=Math.max(shake,activeStage===2?2.5:4);
  const x=origin.x+sp.face*62;
  particle(x,origin.y,'#ff399d',19,230);particle(x,origin.y,'#ffd5f3',8,195)
 }
 if(sp.age>=FIST_STRIKE_START&&sp.age<=FIST_STRIKE_END){
  const box=fistUnion(fistHitBox(sp,previous),fistHitBox(sp,origin));
  if(activeStage===5)fistCoreDamage(sp,box,origin);
  else if(activeStage===4)fistFlightDamage(sp,box);
  else fistPlatformDamage(sp,box);
  // A finishing blow may clear p.special and the hostile list. Don't restore it.
  if(p.special===sp)fistClearShots(sp,box)
 }
 sp.prev=origin;
 if(p.special===sp&&sp.age>=FIST_DURATION)p.special=null
}
function fistArt(sp){
 if(!sp||sp.kind!=='fist'||!chaosFistTexture.complete||!chaosFistTexture.naturalWidth)return;
 const shape=fistShape(sp,fistOrigin()),age=sp.age;
 const fade=clamp(Math.min(age/.045,(FIST_DURATION-age)/.14),0,1);
 if(fade<=0)return;
 // Streaked afterimages and shifting pixel bands animate one painted sprite:
 // no expensive per-frame image processing, giant geometry or full-screen flash.
 const frame=reducedBoltMotion?0:Math.floor(age*21),pulse=reducedBoltMotion?1:.85+.15*Math.sin(age*45);
 const w=shape.w,h=shape.h,from=sp.face>0?shape.x:shape.x+w,tex=chaosFistTexture;
 g.save();g.translate(from,shape.centerY);g.scale(sp.face,1);
 if(!reducedBoltMotion&&age>.065&&age<.28){
  g.globalAlpha=.20*fade;g.drawImage(tex,-12,-h*.49,w*.87,h*.98);
  g.globalAlpha=.12*fade;g.drawImage(tex,-24,-h*.45,w*.72,h*.9)
 }
 g.globalAlpha=fade*pulse;g.drawImage(tex,0,-h*.5,w,h);
 if(!reducedBoltMotion&&age>.062&&age<.42){
  const sh=tex.naturalHeight,sw=tex.naturalWidth;
  for(let i=0;i<3;i++){
   const band=(frame*3+i*4)%13,sy=sh*band/14,bh=sh*(.045+(i%2)*.025);
   const dy=-h*.5+h*sy/sh,dir=(frame+i)%2?1:-1;
   g.globalAlpha=(i===1?.40:.26)*fade;
   g.drawImage(tex,0,sy,sw,bh,dir*(6+i*5),dy,w,h*bh/sh);
  }
  // Small trailing pixel shards, avoiding a visually jarring global flash.
  g.globalAlpha=.58*fade;g.fillStyle='#ff49ba';
  for(let i=0;i<7;i++){let k=(i*7+frame*3)%17;g.fillRect(-4+k*2.0,(-.44+(i*5%9)/9)*h,6+k*.9,1.6+(i%3))}
 }
 g.restore()
}
