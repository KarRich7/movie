/* Release dates and trailer sound shared by the three discovery pages. */
(() => {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const releaseTime = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
    const calendar = new Date(value + 'T12:00:00Z');
    if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0,10) !== value) return null;
    return Date.parse(value + 'T00:00:00+05:00');
  };
  const countdown = (value, now = Date.now()) => {
    const target = releaseTime(value);
    if (target === null) return null;
    const seconds = Math.max(0, Math.ceil((target-now)/1000));
    return {target, expired:seconds===0, days:Math.floor(seconds/86400), hours:Math.floor(seconds/3600)%24, minutes:Math.floor(seconds/60)%60, seconds:seconds%60};
  };
  const releaseLabel = value => new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Yekaterinburg'}).format(new Date(releaseTime(value)));
  const released = page => page==='movies'?'Уже в кино':page==='games'?'Игра вышла':'Премьера состоялась';
  const pad = value => String(value).padStart(2,'0');
  const countdownMarkup = (date, page = 'movies', now = Date.now()) => {
    const value = countdown(date,now); if (!value) return '';
    const label = page==='games'?'До релиза':'До премьеры', formatted=releaseLabel(date);
    return `<div class="kd-countdown" data-release-date="${escape(date)}" data-release-page="${escape(page)}" aria-live="off" role="group" aria-label="${escape((value.expired?released(page):label)+' '+formatted)}"><div class="kd-countdown-caption"><span data-release-label>${value.expired?released(page):label}</span><span aria-hidden="true">·</span><time datetime="${date}T00:00:00+05:00">${escape(formatted)}</time></div><div class="kd-countdown-values" ${value.expired?'hidden':''}>${[['days','дн'],['hours','ч'],['minutes','мин'],['seconds','сек']].map(([name,unit])=>`<span class="kd-countdown-part"><span class="kd-countdown-number" data-release-part="${name}">${pad(value[name])}</span><span class="kd-countdown-unit">${unit}</span></span>`).join('')}</div></div>`;
  };
  let countdownTimer;
  const updateCountdowns = () => {
    clearTimeout(countdownTimer); countdownTimer=undefined;
    if (document.hidden) return;
    let ticking=false;
    document.querySelectorAll('[data-release-date]').forEach(node=>{
      if (node.closest('[hidden],[inert]')) return;
      const value=countdown(node.dataset.releaseDate);if(!value)return;
      ticking ||= !value.expired;
      node.querySelector('.kd-countdown-values').hidden=value.expired;
      const label=node.querySelector('[data-release-label]');
      const text=value.expired?released(node.dataset.releasePage):node.dataset.releasePage==='games'?'До релиза':'До премьеры';
      if(label.textContent!==text){label.textContent=text;node.setAttribute('aria-label',text+' '+releaseLabel(node.dataset.releaseDate));}
      node.querySelectorAll('[data-release-part]').forEach(part=>{const next=pad(value[part.dataset.releasePart]);if(part.textContent!==next)part.textContent=next;});
    });
    if(ticking)countdownTimer=setTimeout(updateCountdowns,1000-Date.now()%1000);
  };
  const setCountdown = (host, date, page) => {
    host.innerHTML=countdownMarkup(date,page);host.hidden=!host.firstElementChild;updateCountdowns();
  };

  const preferenceKey='kinodrop-trailer-sound';
  let soundEnabled=true;
  try { soundEnabled=sessionStorage.getItem(preferenceKey)!=='off'; } catch {}
  const records=new Map(), blocked=new WeakSet(), listeners=new Set();
  const notify = video => listeners.forEach(listener=>listener(video));
  const remember = enabled => { soundEnabled=enabled;try { sessionStorage.setItem(preferenceKey,enabled?'on':'off'); } catch {} };
  const track = video => {
    if(records.has(video))return records.get(video);
    const record={generation:0,recovering:false};
    record.onVolume=()=>{
      if(!records.has(video))return;
      // A browser-policy fallback must not become the user's mute preference.
      if(blocked.has(video)&&!video.muted&&video.volume>0)blocked.delete(video);
      if(!blocked.has(video))remember(!video.muted&&video.volume>0);
      notify(video);
    };
    records.set(video,record);video.addEventListener('volumechange',record.onVolume);return record;
  };
  const release = video => {
    const record=records.get(video);if(!record)return;
    record.generation++;video.removeEventListener('volumechange',record.onVolume);records.delete(video);blocked.delete(video);
  };
  const abort = () => Object.assign(new Error('Trailer changed'),{name:'AbortError'});
  const playWithSound = async video => {
    const record=track(video),generation=++record.generation;
    const current=()=>records.get(video)===record&&record.generation===generation;
    video.defaultMuted=false;video.removeAttribute('muted');video.muted=!soundEnabled;
    if(soundEnabled&&video.volume===0)video.volume=1;
    blocked.delete(video);
    try {
      await video.play();
      if(!current())throw abort();
    } catch(reason) {
      if(!current())throw abort();
      if(reason.name!=='NotAllowedError'||!soundEnabled)throw reason;
      blocked.add(video);video.muted=true;notify(video);
      await video.play();
      if(!current())throw abort();
    }
    notify(video);
    return {muted:video.muted,needsGesture:blocked.has(video)};
  };
  const unmute = async video => {
    const record=records.get(video);if(!record||record.recovering)return;
    record.recovering=true;const generation=record.generation;
    video.muted=false;if(video.volume===0)video.volume=1;
    try {
      await video.play();
      if(records.get(video)!==record||generation!==record.generation)return;
      blocked.delete(video);
    } catch(reason) {
      if(records.get(video)===record&&generation===record.generation&&reason.name==='NotAllowedError'){blocked.add(video);video.muted=true;}
    } finally { record.recovering=false;if(records.get(video)===record)notify(video); }
  };
  const toggleSound = video => {
    const enabled=video.muted||video.volume===0;remember(enabled);
    if(enabled)return unmute(video);
    blocked.delete(video);video.muted=true;notify(video);
  };
  const recoverSound = event => {
    if(!event.isTrusted||!soundEnabled||document.hidden)return;
    if(event.type==='keydown'&&(event.ctrlKey||event.metaKey||event.altKey||!['Enter',' '].includes(event.key)))return;
    if(event.target?.closest?.('[data-mute],[data-video-sound],[data-game-sound],video,iframe'))return;
    records.forEach((_,video)=>{if(blocked.has(video)&&!video.paused&&!video.hidden)unmute(video);});
  };
  document.addEventListener('click',recoverSound,{capture:true});
  document.addEventListener('keydown',recoverSound,{capture:true});
  document.addEventListener('visibilitychange',updateCountdowns);
  addEventListener('pagehide',event=>{clearTimeout(countdownTimer);if(!event.persisted)[...records.keys()].forEach(release);});
  addEventListener('pageshow',updateCountdowns);
  window.KinoDropMedia={releaseTime,countdown,countdownMarkup,setCountdown,updateCountdowns,playWithSound,toggleSound,release,
    needsSoundGesture:video=>blocked.has(video),subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);}};
})();
