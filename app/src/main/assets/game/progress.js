'use strict';
// Local campaign records and audio preferences; a new game never erases unlocked art.
const CAMPAIGN_STAGES=[
 {name:'HOME SCREEN',art:'home.webp',target:145,budget:12},
 {name:'CACHE',art:'cache-bg.webp',target:120,budget:9},
 {name:'MEMORY BANKS',art:'memory-bg.webp',target:195,budget:16},
 {name:'SIGNAL STREAM',art:'signal-bg.webp',target:245,budget:16},
 {name:'SYSTEM CORE',art:'core-bg.webp',target:330,budget:22}
];
const CAMPAIGN_SAVE='allie-go-campaign-v1', AUDIO_SAVE='allie-go-audio-v1';
function campaignRead(key,fallback){try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw):fallback}catch{return fallback}}
function campaignWrite(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
function campaignUnit(v){return Number.isFinite(v)?Math.max(0,Math.min(1,v)):1}
const savedAudio=campaignRead(AUDIO_SAVE,{})||{};
const gameSettings={music:campaignUnit(savedAudio.music),sfx:campaignUnit(savedAudio.sfx)};
const savedCampaign=campaignRead(CAMPAIGN_SAVE,{})||{};
const campaign={reached:Math.max(0,Math.min(5,Number(savedCampaign.reached)||0)),intro:!!savedCampaign.intro,records:{}};
const CAMPAIGN_GRADES=['D','C','B','A','S'];
for(let n=1;n<=5;n++){
 const r=savedCampaign.records?.[n];
 if(r&&CAMPAIGN_GRADES.includes(r.grade)&&Number.isFinite(r.time)&&Number.isFinite(r.score))campaign.records[n]=r
}
function campaignSave(){campaignWrite(CAMPAIGN_SAVE,campaign)}
function campaignUnlocked(n){return n===1||!!campaign.records[n-1]}
let campaignRun=null,rankNext=null,rankTimer=null,rankSoundTimer=null,rankControlsTimer=null,menuKind=null,viewerIndex=0;
function campaignBeginStage(n){
 // Release the other stages' decoded images and baked atlases. Shared
 // gameplay art and the next stage's interlude prefetch stay intact.
 if(typeof releaseCacheAssets==='function'&&n!==2)releaseCacheAssets();
 if(typeof releaseMemoryAssets==='function'&&n!==3)releaseMemoryAssets();
 if(typeof releaseSignalAssets==='function'&&n!==4)releaseSignalAssets();
 if(typeof releaseCoreAssets==='function'&&n!==5)releaseCoreAssets();
 campaignRun={stage:n,time:0,damage:0,deaths:0,result:null};
 campaign.reached=Math.max(campaign.reached,n);campaignSave();
 campaignCloseMenus();campaignHideRank();
}
function campaignIntro(){campaign.intro=true;campaignSave()}
function campaignTick(dt){if(campaignRun&&campaignRun.stage===activeStage&&!campaignRun.result&&state==='play'&&stageRevealTime<=0&&exchangeGrace<=0)campaignRun.time+=dt}
function campaignDamage(amount){if(campaignRun?.stage===activeStage&&!campaignRun.result)campaignRun.damage+=Math.max(0,Math.min(amount,p.hp))}
function campaignDeath(){if(campaignRun?.stage===activeStage&&!campaignRun.result)campaignRun.deaths++}
function campaignRank(stage,time,damage,deaths){
 const {target,budget}=CAMPAIGN_STAGES[stage-1];
 // Give longer missions a proportionally larger damage budget. Speed is only
 // one component, so slower, careful players can still earn good grades.
 const timePenalty=Math.min(stage===2?38:30,Math.max(0,time/target-.85)*(stage===2?45:36));
 const score=Math.max(0,Math.min(100,100-timePenalty-damage/budget*32-deaths*12));
 const grade=score>=92?'S':score>=80?'A':score>=64?'B':score>=45?'C':'D';
 return {grade,time:Math.floor(time),damage,deaths,score:Math.round(score*10)/10}
}
function campaignRecordClear(){
 if(!campaignRun||campaignRun.stage!==activeStage)campaignRun={stage:activeStage,time:0,damage:0,deaths:0,result:null};
 if(campaignRun.result)return campaignRun.result;
 const rank=campaignRank(activeStage,campaignRun.time,campaignRun.damage,campaignRun.deaths);
 const old=campaign.records[activeStage],newUnlock=!old,better=!old||rank.score>old.score||(rank.score===old.score&&rank.time<old.time);
 if(better)campaign.records[activeStage]={...rank};
 campaign.reached=Math.max(campaign.reached,activeStage);campaignSave();
 campaignRun.result={...rank,best:campaign.records[activeStage].grade,better,newUnlock};return campaignRun.result
}
function campaignClock(seconds){const n=Math.max(0,Math.floor(seconds));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
function campaignHideRank(){
 clearTimeout(rankTimer);clearTimeout(rankSoundTimer);clearTimeout(rankControlsTimer);
 const el=$('rankScreen');el.hidden=true;el.classList.remove('rankEntering','rankLanded');rankNext=null
}
function campaignFinish(onNext){
 const r=campaignRecordClear(),stage=activeStage,screen=$('rankScreen'),grade=r.grade;
 state='results';clearCombatInput();$('hud').hidden=true;$('bossHud').hidden=true;$('dialog').hidden=true;$('speech').hidden=true;$('touch').hidden=true;$('hint').hidden=true;$('stageReveal').hidden=true;$('resumeCue').hidden=true;
 campaignHideRank();rankNext=onNext;
 screen.dataset.rank=grade;$('rankStage').textContent='STAGE '+String(stage).padStart(2,'0')+' // '+CAMPAIGN_STAGES[stage-1].name;
 $('rankLetter').textContent=grade;$('rankCaption').textContent={D:'BARELY CONNECTED',C:'SIGNAL UNSTABLE',B:'SIGNAL RESTORED',A:'EXCELLENT SYNC',S:'SYSTEM PERFECTED'}[grade];
 $('rankTime').textContent=campaignClock(r.time);$('rankDamage').textContent=r.damage;$('rankDeaths').textContent=r.deaths;$('rankBest').textContent=r.best;
 $('rankUnlock').textContent=r.newUnlock?(stage<5?'STAGE '+String(stage+1).padStart(2,'0')+' UNLOCKED  •  ARCHIVE UPDATED':'ALL SECTORS RESTORED  •  ARCHIVE UPDATED'):r.better?'NEW PERSONAL BEST':'';
 $('rankContinue').textContent=stage===5?'MAIN MENU':'CONTINUE';$('rankMenu').hidden=stage===5;
 const buttons=[$('rankContinue'),$('rankRetry'),$('rankMenu')];buttons.forEach(b=>b.disabled=true);
 const N={D:5,C:8,B:24,A:42,S:64}[grade];
 $('rankFragments').replaceChildren(...Array.from({length:N},(_,i)=>{
  const el=document.createElement('i'),angle=i/N*Math.PI*2+Math.random()*.22,dist=85+Math.random()*280;
  el.style.setProperty('--x',(Math.cos(angle)*dist)+'px');el.style.setProperty('--y',(Math.sin(angle)*dist*.75)+'px');el.style.setProperty('--size',(3+Math.random()*12)+'px');el.style.setProperty('--rot',Math.round(angle*180/Math.PI)+'deg');el.style.setProperty('--delay',(Math.random()*.1)+'s');return el
 }));
 screen.hidden=false;void screen.offsetWidth;screen.classList.add('rankEntering');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 rankTimer=setTimeout(()=>{
  if(state!=='results'||screen.hidden)return;
  screen.classList.add('rankLanded');playGameSfx('slam',grade==='S'?.93:grade==='A'?.78:.61,.72,'rankImpact',.06);
  if(grade==='S'||grade==='A')playGameSfx('lightning',grade==='S'?.50:.32,.86,'rankEnergy',.08);
  if(grade==='C'||grade==='D')rankSoundTimer=setTimeout(()=>{if(state==='results')playGameSfx('womp',.70,1,'rankWomp',.05)},330);
 },reduced?80:630);
 rankControlsTimer=setTimeout(()=>{if(state!=='results')return;buttons.forEach(b=>b.disabled=false);$('rankContinue').focus?.({preventScroll:true})},reduced?210:1030);
}
function campaignLaunch(n){
 if(!campaignUnlocked(n))return;
 if(n===1&&$('start').disabled){screenNote('Loading Home Screen artwork…');return}
 campaignCloseMenus();campaignHideRank();if(isTouch)fullScreen(true,false);
 if(n===1){if(!window.allieBaseReady&&typeof artAssets[0].decode==='function'){$('start').click();return} start()}
 else $([null,null,'cachePractice','memoryPractice','signalPractice','corePractice'][n]).click();
}
function campaignRetry(){
 const stage=activeStage;campaignHideRank();[null,start,startCache,startMemory,startSignal,startCore][stage]()
}
$('rankContinue').onclick=()=>{const next=rankNext;campaignHideRank();if(next)next()};
$('rankRetry').onclick=campaignRetry;
$('rankMenu').onclick=()=>{campaignHideRank();cacheTitle()};

const ARCHIVE_ITEMS=[
 {name:'System Failure — Key Art',file:'title.webp',open:()=>true},
 {name:'The Infection',file:'intro.webp',open:()=>campaign.intro},
 {name:'Allie & Betany — Portraits',file:'portraits.webp',stage:1},
 {name:'Combat Sprite Sheet',file:'sprites.webp',stage:1},
 {name:'Running Animations',file:'run.webp',stage:1},
 {name:'Chaos Fist',file:'chaos-fist.webp',stage:1},
 {name:'Home Screen',file:'home.webp',stage:1},
 {name:'Corrupted Spiders & Bats',file:'enemies.webp',stage:1},
 {name:'Gatekeeper',file:'gatekeeper.webp',stage:1},
 {name:'An Unwanted Partnership',file:'interlude-01.webp',clear:1},
 {name:'Cache — Data Highways',file:'cache-bg.webp',stage:2},
 {name:'Cache Malware',file:'cache-enemies.webp',stage:2},
 {name:'Corrupted Barriers',file:'cache-obstacles.webp',stage:2},
 {name:'Cache Reaper',file:'cache-reaper.webp',stage:2},
 {name:'Nothing Stays Deleted',file:'interlude-02.webp',clear:2},
 {name:'Memory Banks',file:'memory-bg.webp',stage:3},
 {name:'Archive Warden',file:'memory-warden.webp',stage:3},
 {name:'Taking Flight',file:'interlude-03.webp',clear:3},
 {name:'Signal Stream',file:'signal-bg.webp',stage:4},
 {name:'Allie — Flight Animations',file:'signal-allie.webp',stage:4},
 {name:'Betany — Flight Animations',file:'signal-betany.webp',stage:4},
 {name:'Signal Malware',file:'signal-enemies.webp',stage:4},
 {name:'Signal Ram',file:'signal-ram.webp',stage:4},
 {name:'Signal Leviathan',file:'signal-leviathan.webp',stage:4},
 {name:'No One Gets Deleted',file:'interlude-04.webp',clear:4},
 {name:'System Core',file:'core-bg.webp',stage:5},
 {name:'Firewall Chamber',file:'core-firewall-bg.webp',stage:5},
 {name:'Data Bridge',file:'core-bridge-bg.webp',stage:5},
 {name:'Vault',file:'core-vault-bg.webp',stage:5},
 {name:'Root Chamber',file:'core-root-bg.webp',stage:5},
 {name:'Allie — Brawler Sprites',file:'core-allie.webp',stage:5},
 {name:'Betany — Brawler Sprites',file:'core-betany.webp',stage:5},
 {name:'Core Malware',file:'core-enemies.webp',stage:5},
 {name:'Root Corruption',file:'core-root.webp',stage:5},
 {name:'The Decision',file:'finish-look.jpg',clear:5},
 {name:'Betany — Uppercut',file:'finish-uppercut.jpg',clear:5},
 {name:'Allie — Final Blast',file:'finish-blast.jpg',clear:5},
 {name:'Connection Found',file:'ending.webp',clear:5}
];
function campaignArtOpen(item){return item.open?item.open():item.clear?!!campaign.records[item.clear]:campaign.reached>=item.stage}
function campaignStageReady(n){
 if(n===1)return !$('start').disabled;
 return !$(['','','cachePractice','memoryPractice','signalPractice','corePractice'][n]).disabled
}
function campaignRenderStages(){
 const list=$('menuStages');list.replaceChildren();
 CAMPAIGN_STAGES.forEach((st,i)=>{
  const n=i+1,unlocked=campaignUnlocked(n),ready=campaignStageReady(n),record=campaign.records[n],button=document.createElement('button');
  button.className='stageCard';button.disabled=!unlocked||!ready;
  const thumb=document.createElement('div');thumb.className='stageThumb'+(unlocked?'':' locked');
  if(unlocked){const image=document.createElement('img');image.src='assets/'+st.art;image.alt='';thumb.append(image)}else thumb.textContent='▣';
  const info=document.createElement('div');info.className='stageCardInfo';
  const label=document.createElement('small');label.textContent='STAGE '+String(n).padStart(2,'0');
  const title=document.createElement('strong');title.textContent=unlocked?st.name:'LOCKED';
  info.append(label,title);
  if(record){const best=document.createElement('span');best.className='stageBest';best.textContent=record.grade;info.append(best)}
  const sub=document.createElement('span');sub.textContent=!unlocked?'Clear stage '+String(n-1).padStart(2,'0'):!ready?'Loading assets…':record?'BEST '+campaignClock(record.time):'PLAY';
  info.append(sub);button.append(thumb,info);button.onclick=()=>campaignLaunch(n);list.append(button)
 })
}
function campaignRenderArchive(){
 const grid=$('archiveGrid');grid.replaceChildren();
 $('archiveCount').textContent=ARCHIVE_ITEMS.filter(campaignArtOpen).length+' / '+ARCHIVE_ITEMS.length+' ARTWORKS RECOVERED';
 ARCHIVE_ITEMS.forEach((item,i)=>{
  const open=campaignArtOpen(item),button=document.createElement('button');button.className='archiveTile';button.disabled=!open;
  if(open){const pic=document.createElement('img');pic.src='assets/'+item.file;pic.loading='lazy';pic.alt='';button.append(pic)}else{const locked=document.createElement('span');locked.className='lockedArt';locked.textContent='▣';button.append(locked)}
  const title=document.createElement('span');title.textContent=open?item.name:'LOCKED';button.append(title);button.onclick=()=>campaignViewArt(i);grid.append(button)
 })
}
function campaignViewArt(index){
 if(!campaignArtOpen(ARCHIVE_ITEMS[index]))return;viewerIndex=index;const item=ARCHIVE_ITEMS[index],indices=ARCHIVE_ITEMS.map((it,i)=>campaignArtOpen(it)?i:-1).filter(i=>i>=0);
 $('viewerTitle').textContent=item.name;$('viewerImage').src='assets/'+item.file;$('viewerImage').alt=item.name;$('viewerCount').textContent=(indices.indexOf(index)+1)+' / '+indices.length;
 $('viewerPrev').disabled=indices.indexOf(index)===0;$('viewerNext').disabled=indices.indexOf(index)===indices.length-1;
 $('archiveViewer').hidden=false;$('mainMenuPanel').inert=true;$('viewerClose').focus?.()
}
function campaignMoveArt(dir){const open=ARCHIVE_ITEMS.map((it,i)=>campaignArtOpen(it)?i:-1).filter(i=>i>=0),next=open[open.indexOf(viewerIndex)+dir];if(next!==undefined)campaignViewArt(next)}
function campaignCloseViewer(){$('archiveViewer').hidden=true;$('mainMenuPanel').inert=false;$('viewerImage').removeAttribute('src')}
function campaignCloseMenus(){campaignCloseViewer();$('mainMenuPanel').hidden=true;$('title').inert=false;menuKind=null}
function campaignOpenMenu(kind){
 if(state!=='title')return;
 menuKind=kind;$('title').inert=true;$('mainMenuPanel').hidden=false;
 $('menuHeading').textContent={stages:'STAGE SELECT',archive:'ARCHIVE',settings:'SETTINGS'}[kind];
 for(const [k,id] of Object.entries({stages:'menuStages',archive:'menuArchive',settings:'menuSettings'}))$(id).hidden=k!==kind;
 if(kind==='stages')campaignRenderStages();if(kind==='archive')campaignRenderArchive();if(kind==='settings'){campaignSyncSettings();campaignCameraLabel()}
 $('menuBack').focus?.()
}
function campaignCameraLabel(){$('settingsCamera').textContent='CAMERA: '+(dynamicCamera?'DYNAMIC':'WIDE')}
$('stageSelect').onclick=()=>campaignOpenMenu('stages');
$('archiveButton').onclick=()=>campaignOpenMenu('archive');
$('settingsButton').onclick=()=>campaignOpenMenu('settings');
$('menuBack').onclick=campaignCloseMenus;
$('viewerClose').onclick=campaignCloseViewer;$('viewerPrev').onclick=()=>campaignMoveArt(-1);$('viewerNext').onclick=()=>campaignMoveArt(1);
$('settingsCamera').onclick=()=>{dynamicCamera=!dynamicCamera;updateCameraMode();campaignCameraLabel()};
window.addEventListener('allie-ready',()=>{if(menuKind==='stages')campaignRenderStages()});
// Unlocked stage buttons load their own assets on demand.
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&state==='title'){if(!$('archiveViewer').hidden)campaignCloseViewer();else if(menuKind)campaignCloseMenus()}});
function campaignSyncSettings(){
 document.querySelectorAll('[data-volume]').forEach(input=>{const v=Math.round(gameSettings[input.dataset.volume]*100);input.value=v;input.parentElement.querySelector('output').textContent=v+'%'})
}
function campaignCreateSliders(){
 document.querySelectorAll('[data-volume-controls]').forEach((container,j)=>{
  for(const [key,label] of [['music','MUSIC VOLUME'],['sfx','SOUND EFFECTS']]){
   const row=document.createElement('label');row.className='volumeRow';const text=document.createElement('span');text.textContent=label;
   const out=document.createElement('output'),input=document.createElement('input');input.type='range';input.min=0;input.max=100;input.step=1;input.dataset.volume=key;input.id='volume-'+j+'-'+key;input.setAttribute('aria-label',label);
   input.oninput=()=>{gameSettings[key]=Number(input.value)/100;campaignWrite(AUDIO_SAVE,gameSettings);campaignSyncSettings();gameSfxMute();gameMusicSetVolume()};
   row.append(text,out,input);container.append(row)
  }
 });campaignSyncSettings()
}
campaignCreateSliders();
