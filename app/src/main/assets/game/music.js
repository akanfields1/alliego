'use strict';
// Soundtrack consists only of the five supplied tracks. Loop markers point
// at phrase-aligned overlaps baked into the MP3s; WebAudio repeats exactly
// at sample boundaries without HTMLMediaElement loop gaps.
const MUSIC_TRACKS={"story":{"file":"story.mp3","loopStart":27.644717,"loopEnd":111.334512},"platform":{"file":"platform.mp3","loopStart":29.006916,"loopEnd":132.312132},"cache":{"file":"cache-v51.mp3","fallbackFile":"cache-v51.m4a","loopStart":20.027324,"loopEnd":107.987415},"flight":{"file":"flight-v47.mp3","loopStart":15.681995,"loopEnd":133.414422},"core":{"file":"core.mp3","loopStart":11.327098,"loopEnd":146.160658}};
const MUSIC_STAGES={1:'platform',2:'cache',3:'platform',4:'flight',5:'core'};
const musicBytes=new Map();
let musicAuthorized=false,musicCurrent=null,musicMaster=null,musicDesired=null,musicToken=0,musicVolume=-1,musicFailedAt=0,musicPending=false;
function currentMusicTrack(){
 if(state==='title')return 'story';
 if(state==='story')return story?.scene?.cards?'core':'story';
 if((state==='won'||state==='results')&&activeStage===5)return 'story';
 return MUSIC_STAGES[activeStage]||null
}
function gameMusicUrl(key,fallback=false){const info=MUSIC_TRACKS[key];return 'assets/music/'+((fallback&&info.fallbackFile)||info.file)+'?v='+(key==='cache'?51:47)}
function gameMusicFetch(key){
 if(!key||!MUSIC_TRACKS[key]||typeof fetch!=='function')return Promise.resolve(null);
 let task=musicBytes.get(key);
 if(task){musicBytes.delete(key);musicBytes.set(key,task);return task}
 task=fetch(gameMusicUrl(key)).then(resp=>{
  if(!resp.ok)throw Error('Soundtrack download '+resp.status);
  return resp.arrayBuffer()
 }).catch(err=>{if(musicBytes.get(key)===task)musicBytes.delete(key);console.warn('Soundtrack unavailable:',key);return null});
 musicBytes.set(key,task);
 // Only hold compressed upcoming music; only the current playing track is
 // decoded (plus a short transition), protecting mobile memory.
 while(musicBytes.size>2)musicBytes.delete(musicBytes.keys().next().value);
 return task
}
function gameMusicNext(key){
 if(key==='story'&&state==='story'){
  if(story?.scene===INTRO_SCENE)return 'platform';
  if(story?.scene===INTERLUDE_01)return 'cache';
  if(story?.scene===INTERLUDE_02)return 'platform';
  if(story?.scene===INTERLUDE_03)return 'flight';
  if(story?.scene===INTERLUDE_04)return 'core';
 }
 return key==='story'?null:'story'
}
function gameMusicUnlock(){
 musicAuthorized=true;
 if(!sound||window.gameAppPaused)return;
 if(typeof gameSfxUnlock==='function')gameSfxUnlock();
 gameMusicSync();
 if(musicCurrent?.media?.paused)gameMusicPlayMedia(musicCurrent);
}
addEventListener('pointerdown',gameMusicUnlock,{capture:true,passive:true});
addEventListener('pointerup',gameMusicUnlock,{capture:true,passive:true});
addEventListener('keydown',gameMusicUnlock,{capture:true,passive:true});
function gameMusicSetVolume(){
 if(!musicMaster||!audio)return;
 const value=(!sound||document.hidden?0:state==='paused'?.18:state==='dead'?.28:state==='results'?.28:(state==='title'||state==='story'&&!story?.scene?.cards) ? .61:state==='talk'?.35:.51)*(typeof gameSettings==='undefined'?1:gameSettings.music);
 if(musicCurrent?.media&&musicCurrent.media.volume!==value)musicCurrent.media.volume=value;
 if(value===musicVolume)return;
 musicVolume=value;
 try{const gain=musicMaster.gain,now=audio.currentTime;gain.cancelScheduledValues(now);gain.setTargetAtTime(value,now,.06)}catch{}
}
function gameMusicFadeOut(track,seconds=.34){
 if(!track)return;
 if(track.media){track.media.pause();track.media.removeAttribute('src');track.media.load();return}
 if(!audio)return;
 try{
  const now=audio.currentTime,level=track.gain.gain;
  level.cancelScheduledValues(now);level.setValueAtTime(level.value,now);level.linearRampToValueAtTime(0,now+seconds);
  track.source.stop(now+seconds+.02)
 }catch{try{track.source.stop()}catch{}}
}
// If a mobile device cannot decode a soundtrack in WebAudio, stream the
// same supplied recording instead. The file has the loop transition baked in.
function gameMusicPlayMedia(track){
 if(!track?.media||musicCurrent!==track||!sound||document.hidden)return;
 if(track.playingRequest)return;
 track.playingRequest=true;track.lastAttempt=performance.now();
 try{Promise.resolve(track.media.play()).catch(()=>{}).finally(()=>{track.playingRequest=false})}catch{track.playingRequest=false}
}
function gameMusicMedia(key,token){
 if(token!==musicToken||typeof Audio!=='function')return false;
 const info=MUSIC_TRACKS[key],media=new Audio();
 media.preload='auto';media.src=gameMusicUrl(key);media.volume=Math.max(0,musicVolume);media.loop=false;
 const track={key,media,lastAttempt:-Infinity,lastProgress:performance.now(),lastTime:0,alternate:!!info.fallbackFile};
 if(track.alternate)media.src=gameMusicUrl(key,true);
 const rewind=()=>{try{media.currentTime=info.loopStart}catch{}};
 media.addEventListener('timeupdate',()=>{if(media.currentTime!==track.lastTime){track.lastTime=media.currentTime;track.lastProgress=performance.now()}if(media.currentTime>=Math.min(info.loopEnd,media.duration||Infinity)-.035)rewind()});
 media.addEventListener('ended',()=>{rewind();gameMusicPlayMedia(track)});
 media.addEventListener('error',()=>{
  if(musicCurrent!==track)return;
  if(track.alternate){track.alternate=false;media.src=gameMusicUrl(key);media.load();track.lastProgress=performance.now();gameMusicPlayMedia(track);return}
  gameMusicFadeOut(track);musicCurrent=null;musicFailedAt=performance.now()||1;
 });
 const old=musicCurrent;musicCurrent=track;gameMusicFadeOut(old);gameMusicPlayMedia(track);
 return true
}
function gameMusicDecode(key){
 let timer;
 const task=(async()=>{
  const bytes=await gameMusicFetch(key);
  if(!bytes)throw Error('Music data missing');
  return audio.decodeAudioData(bytes.slice(0))
 })();
 return Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Soundtrack loading timed out')),(key==='flight'||key==='cache')?7000:12000)})]).finally(()=>clearTimeout(timer));
}
async function gameMusicRequest(key){
 const token=++musicToken;
 musicPending=!!key;
 if(!key){if(musicCurrent){gameMusicFadeOut(musicCurrent);musicCurrent=null}return}
 if(musicCurrent?.key===key){musicPending=false;return}
 if(!audio||!musicMaster){musicPending=false;return}
 try{
  const buffer=await gameMusicDecode(key);
  if(token!==musicToken)return;
  const info=MUSIC_TRACKS[key],start=info.loopStart,end=Math.min(info.loopEnd,buffer.duration);
  if(!(start>=0&&start<end))throw Error('Invalid soundtrack loop');
  const source=audio.createBufferSource(),gain=audio.createGain();
  source.buffer=buffer;source.loop=true;source.loopStart=start;source.loopEnd=end;
  const now=audio.currentTime;
  gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(1,now+.35);
  source.connect(gain);gain.connect(musicMaster);
  const track={key,source,gain};source.onended=()=>{
   source.disconnect();gain.disconnect();if(musicCurrent===track)musicCurrent=null
  };
  source.start(now,0);const old=musicCurrent;musicCurrent=track;
  if(old)gameMusicFadeOut(old);
  musicFailedAt=0;
  gameMusicFetch(gameMusicNext(key))
 }catch(err){
  if(token===musicToken){
   musicBytes.delete(key);
   console.warn('Soundtrack decode failed; trying streaming:',key,err);
   if(!gameMusicMedia(key,token)){
    musicFailedAt=performance.now()||1;
    if(musicCurrent&&musicCurrent.key!==key){gameMusicFadeOut(musicCurrent);musicCurrent=null}
   }
  }
 }finally{if(token===musicToken)musicPending=false}
}
function gameMusicSync(){
 if(window.gameAppPaused||!musicAuthorized||!audio||typeof audio.createGain!=='function')return;
 if(!musicMaster){
  try{musicMaster=audio.createGain();musicMaster.gain.value=0;musicMaster.connect(audio.destination)}catch{return}
 }
 gameMusicSetVolume();
 const key=currentMusicTrack();
 if(key!==musicDesired){musicDesired=key;musicFailedAt=0;gameMusicRequest(key);gameMusicFetch(gameMusicNext(key))}
 else if(key&&sound&&!musicPending&&(!musicCurrent||musicCurrent.key!==key)&&performance.now()-musicFailedAt>3000)gameMusicRequest(key);
 // Recover media playback after an autoplay rejection or a genuine stall.
 const track=musicCurrent,now=performance.now();
 if(track?.media&&track.key===key&&sound&&!document.hidden){
  if(track.media.paused&&now-track.lastAttempt>1600)gameMusicPlayMedia(track);
  else if(!track.media.paused&&track.media.currentTime!==track.lastTime){track.lastTime=track.media.currentTime;track.lastProgress=now}
  else if(!track.media.paused&&now-track.lastProgress>6500&&now-track.lastAttempt>6500){
   // Stalled native media: reload at the same musical position, rather than restart.
   const position=track.media.currentTime;track.lastProgress=now;track.media.load();
   const restore=()=>{if(musicCurrent!==track)return;try{track.media.currentTime=position}catch{}gameMusicPlayMedia(track)};
   track.media.addEventListener('loadedmetadata',restore,{once:true});gameMusicPlayMedia(track);
  }
 }
}
document.addEventListener('visibilitychange',()=>{gameMusicSetVolume();if(!document.hidden&&musicCurrent?.media?.paused)gameMusicPlayMedia(musicCurrent)});
