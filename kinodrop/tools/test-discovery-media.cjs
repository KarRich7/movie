const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');

function setup() {
  const events = new Map(), storage = new Map(), timers = new Map();
  let nextTimer = 0;
  const document = {hidden:false,querySelectorAll:()=>[],addEventListener(type,callback){events.set(type,callback);}};
  const context = {window:{},document,Date,Intl,Map,Set,WeakSet,Error,
    sessionStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},
    setTimeout(callback){timers.set(++nextTimer,callback);return nextTimer;},clearTimeout(id){timers.delete(id);},
    addEventListener(type,callback){events.set(type,callback);}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../kinodrop-media.js'),'utf8'),context);
  return {api:context.window.KinoDropMedia,document,events,storage,timers};
}
class Video extends EventTarget {
  constructor(plays=[]) { super();this.plays=plays;this.calls=[];this.muted=false;this.volume=1;this.paused=true;this.hidden=false;this.defaultMuted=true; }
  removeAttribute() {}
  play() { this.calls.push(this.muted);const next=this.plays.shift();return (next?next():Promise.resolve()).then(()=>{this.paused=false;}); }
}
const denied = () => Promise.reject(Object.assign(new Error('User gesture required'),{name:'NotAllowedError'}));

test('date-only releases use Yekaterinburg midnight independently of the host timezone',()=>{
  const {api}=setup();
  assert.equal(api.releaseTime('2026-10-22'),Date.parse('2026-10-21T19:00:00Z'));
  const result=api.countdown('2026-10-22',Date.parse('2026-10-14T19:00:00Z'));
  assert.equal(result.days,7);assert.equal(result.hours,0);assert.equal(result.expired,false);
});
test('countdown handles second boundaries, month/year changes and leap days',()=>{
  const {api}=setup();
  assert.equal(api.countdown('2027-01-01',Date.parse('2026-12-31T18:59:58.001Z')).seconds,2);
  assert.equal(api.countdown('2028-03-01',Date.parse('2028-02-28T19:00:00Z')).days,1);
  assert.equal(api.countdown('2026-10-22',Date.parse('2026-10-21T18:59:59Z')).seconds,1);
});
test('elapsed, empty and malformed dates never produce negative numbers or NaN',()=>{
  const {api}=setup();
  assert.equal(api.countdown('2026-10-22',Date.parse('2026-10-21T19:00:00Z')).expired,true);
  assert.equal(api.countdown('2026-10-22',Date.parse('2027-01-01T00:00:00Z')).days,0);
  for(const value of ['','2026-02-30','2025-02-29','2026-13-01','22.10.2026','<img onerror=x>']) {
    assert.equal(api.countdown(value),null);assert.equal(api.countdownMarkup(value),'');
  }
});
test('countdown markup contains a stable date, units and no repeated live announcements',()=>{
  const {api}=setup(),now=Date.parse('2026-10-14T19:00:00Z');
  const html=api.countdownMarkup('2026-10-22','games',now);
  assert.match(html,/До релиза/);assert.match(html,/22 октября 2026/);assert.match(html,/aria-live="off"/);
  assert.match(html,/data-release-part="days">07/);assert.equal((html.match(/data-release-part=/g)||[]).length,4);
  const expired=api.countdownMarkup('2026-10-22','movies',Date.parse('2027-01-01T00:00:00Z'));
  assert.match(expired,/Уже в кино/);assert.match(expired,/kd-countdown-values" hidden/);
});
test('countdown pauses in a hidden tab and removes its pending timer',()=>{
  const {api,document,timers}=setup();
  const node={dataset:{releaseDate:'2099-01-01',releasePage:'movies'},closest:()=>null,setAttribute(){},
    querySelector:selector=>selector==='.kd-countdown-values'?{}:{textContent:''},querySelectorAll:()=>[]};
  document.querySelectorAll=()=>[node];api.updateCountdowns();assert.equal(timers.size,1);
  document.hidden=true;api.updateCountdowns();assert.equal(timers.size,0);
});
test('a trailer first requests audible playback',async()=>{
  const {api}=setup(),video=new Video();
  const state=await api.playWithSound(video);
  assert.deepEqual(video.calls,[false]);assert.equal(video.defaultMuted,false);assert.equal(state.needsGesture,false);
});
test('blocked audible autoplay falls back to muted playback and preserves the sound preference',async()=>{
  const {api,storage}=setup(),video=new Video([denied]);
  const state=await api.playWithSound(video);
  assert.deepEqual(video.calls,[false,true]);assert.equal(state.needsGesture,true);assert.notEqual(storage.get('kinodrop-trailer-sound'),'off');
  await api.toggleSound(video);assert.equal(video.muted,false);assert.equal(api.needsSoundGesture(video),false);
  const next=new Video();await api.playWithSound(next);assert.deepEqual(next.calls,[false]);
});
test('an explicit mute carries to the next trailer and can be turned back on',async()=>{
  const {api}=setup(),first=new Video();await api.playWithSound(first);await api.toggleSound(first);
  const second=new Video();await api.playWithSound(second);assert.deepEqual(second.calls,[true]);
  await api.toggleSound(second);assert.equal(second.muted,false);
});
test('ordinary media failures remain errors instead of silently retrying or skipping',async()=>{
  const {api}=setup(),video=new Video([()=>Promise.reject(Object.assign(new Error('Decode failure'),{name:'NotSupportedError'}))]);
  await assert.rejects(api.playWithSound(video),{name:'NotSupportedError'});assert.deepEqual(video.calls,[false]);
});
test('switching away during a rejected play prevents the removed trailer from restarting',async()=>{
  const {api}=setup();let reject;
  const video=new Video([()=>new Promise((_,no)=>{reject=no;})]);
  const result=api.playWithSound(video);api.release(video);reject(Object.assign(new Error(),{name:'NotAllowedError'}));
  await assert.rejects(result,{name:'AbortError'});assert.equal(video.calls.length,1);
});
test('a trusted click can enable a blocked playing trailer without seeking it',async()=>{
  const {api,events}=setup(),video=new Video([denied]);video.currentTime=12;
  await api.playWithSound(video);events.get('click')({isTrusted:true,type:'click',target:{closest:()=>null}});
  await Promise.resolve();await Promise.resolve();
  assert.equal(video.muted,false);assert.equal(video.currentTime,12);
});
