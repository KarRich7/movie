import {TiltedGridHero} from './components/ui/tilted-grid-hero.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const pointer = matchMedia('(hover: hover) and (pointer: fine)');
const running = new Set();
const play = (target, options) => {
  if (reduced.matches || !window.anime?.animate) return;
  let animation;
  animation = window.anime.animate(target, {...options, onComplete:() => running.delete(animation)});
  running.add(animation);
};

// Page-owned reveals leave content visible when JS, observers or motion are unavailable.
const headings = document.querySelectorAll('.home-section[data-reveal] > .home-heading');
if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    entries.filter(entry => entry.isIntersecting).forEach(entry => {
      play(entry.target, {opacity:[.5,1],translateY:[14,0],duration:650,ease:'outCubic'});
      reveal.unobserve(entry.target);
    });
  }, {threshold:.4});
  headings.forEach(heading => reveal.observe(heading));
}
document.addEventListener('kinodrop:mood-change', event => {
  // A single short transition confirms a changed set, rather than staggering each card.
  [...running].forEach(animation => { if (animation._mood) { animation.cancel(); running.delete(animation); } });
  if (reduced.matches || !window.anime?.animate) return;
  const cards = event.detail.host.querySelector('.mood-cards');
  let animation;
  animation = window.anime.animate(cards, {opacity:[.65,1],duration:150,ease:'outCubic',onComplete:() => running.delete(animation)});
  animation._mood = true; running.add(animation);
});

// A slight camera shift follows a fine pointer; it never controls navigation.
let activeSurface = null, bounds = null, pointerFrame = 0, lastX = 0;
const resetDepth = () => {
  if (!activeSurface) return;
  activeSurface.style.removeProperty('--release-rotate');
  activeSurface.style.removeProperty('--cases-rotate');
  activeSurface = null; bounds = null;
};
document.addEventListener('pointermove', event => {
  if (reduced.matches || !pointer.matches || event.pointerType === 'touch') return;
  const surface = event.target.closest('[data-release-theater],[data-depth-surface]');
  if (!surface) { resetDepth(); return; }
  if (surface !== activeSurface) { resetDepth(); activeSurface = surface; bounds = surface.getBoundingClientRect(); }
  lastX = event.clientX;
  if (pointerFrame) return;
  pointerFrame = requestAnimationFrame(() => {
    pointerFrame = 0;
    if (!activeSurface || !bounds) return;
    const position = Math.max(-1,Math.min(1,(lastX-bounds.left)/bounds.width*2-1));
    activeSurface.style.setProperty(activeSurface.hasAttribute('data-release-theater') ? '--release-rotate' : '--cases-rotate',`${(position*3).toFixed(2)}deg`);
  });
}, {passive:true});
document.addEventListener('pointerleave',resetDepth);
document.addEventListener('focusin',resetDepth);
window.addEventListener('resize',resetDepth,{passive:true});
window.addEventListener('scroll',resetDepth,{passive:true});
pointer.addEventListener('change',resetDepth);

const root = document.querySelector('[data-cinema-reel]');
if (root) {
  const pause = root.querySelector('[data-reel-pause]');
  const label = pause.querySelector('[data-reel-pause-label]');
  let reel, visible = false, paused = false;
  const sync = () => {
    root.dataset.inView = String(visible && !document.hidden);
    root.dataset.paused = String(paused);
    root.dataset.reduced = String(reduced.matches);
    pause.hidden = reduced.matches;
    pause.setAttribute('aria-pressed',String(paused));
    pause.setAttribute('aria-label',paused ? 'Продолжить движение ленты' : 'Пауза: остановить движение ленты');
    label.textContent = paused ? 'Продолжить' : 'Пауза';
  };
  const init = () => {
    if (reel) return;
    reel = new TiltedGridHero(root,{images:window.KinoDropHomeDiscovery?.frames || [],speed:5.5,tileHeight:38,aspectRatio:1.6,curve:70,gap:8,axis:57});
    reel.preload();
  };
  if ('IntersectionObserver' in window) {
    const load = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { init(); load.disconnect(); }
    },{rootMargin:'350px'});
    load.observe(root);
    const watch = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; sync(); },{threshold:.05});
    watch.observe(root);
  } else { init(); visible = true; }
  pause.addEventListener('click',() => { paused = !paused; sync(); });
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',sync);
  sync();
}
reduced.addEventListener('change',() => {
  if (reduced.matches) { resetDepth(); [...running].forEach(animation => animation.complete()); running.clear(); }
});
