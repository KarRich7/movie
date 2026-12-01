/* State feedback is triggered after saving, and remains silent in reduced motion. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const active = new WeakMap();
  const poses = {
    favorite:[{transform:'scale(1)'},{transform:'scale(1.42) rotate(-8deg)',offset:.34},{transform:'scale(.93)',offset:.68},{transform:'scale(1)'}],
    watched:[{transform:'scaleY(1)'},{transform:'scaleY(.08)',offset:.31},{transform:'scaleY(1.17)',offset:.69},{transform:'scaleY(1)'}],
    planned:[{transform:'translateY(0)'},{transform:'translateY(6px) scale(.95)',offset:.33},{transform:'translateY(-3px)',offset:.72},{transform:'translateY(0)'}],
  };
  document.querySelectorAll('.film-collection-action').forEach(button=>{
    button.addEventListener('kinodrop-mark-saved',event=>{
      const icon=button.querySelector('svg');
      if(!icon || reduced.matches || !icon.animate) return;
      active.get(icon)?.cancel();
      const keys=event.detail.value ? poses[button.dataset.state] : [{transform:'scale(1)'},{transform:'scale(.79)'},{transform:'scale(1)'}];
      if(!keys) return;
      active.set(icon,icon.animate(keys,{duration:event.detail.value?460:260,easing:'cubic-bezier(.2,.8,.2,1)'}));
      if(event.detail.value){
        const flare=document.createElement('span');
        flare.className='kd-saved-flare';
        flare.setAttribute('aria-hidden','true');
        (icon.parentElement || button).append(flare);
        const burst=flare.animate([{opacity:.85,transform:'translate(-50%,-50%) scale(.3)'},{opacity:0,transform:'translate(-50%,-50%) scale(1.72)'}],{duration:420,easing:'ease-out'});
        burst.finished.then(()=>flare.remove(),()=>flare.remove());
      }
    });
  });
})();
