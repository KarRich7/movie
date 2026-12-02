/* Animate the state change once the mark has been saved. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const active = new WeakMap();
  const poses = {
    favorite:[{transform:'scale(.92)'},{transform:'scale(1.56) rotate(-9deg)',offset:.33},{transform:'scale(.96) rotate(4deg)',offset:.67},{transform:'scale(1)'}],
    watched:[{transform:'scaleY(1)'},{transform:'scaleY(.09)',offset:.27},{transform:'scale(1.18,1.08)',offset:.65},{transform:'scale(1)'}],
    planned:[{transform:'translateY(0)'},{transform:'translateY(7px) scale(.94)',offset:.37},{transform:'translateY(-3px) scale(1.12)',offset:.71},{transform:'translateY(0)'}],
  };
  document.querySelectorAll('.film-collection-action').forEach(button=>{
    button.addEventListener('kinodrop-mark-saved',event=>{
      const icon=button.querySelector('svg');
      if(!icon?.animate) return;
      active.get(icon)?.cancel();
      if(reduced.matches){
        active.set(icon,icon.animate([{opacity:.42},{opacity:1}],{duration:280,easing:'ease-out'}));
        return;
      }
      const keys=event.detail.value ? poses[button.dataset.state] : [{transform:'scale(1)'},{transform:'scale(.79)'},{transform:'scale(1)'}];
      if(!keys) return;
      active.set(icon,icon.animate(keys,{duration:event.detail.value?460:260,easing:'cubic-bezier(.2,.8,.2,1)'}));
      if(event.detail.value){
        const flare=document.createElement('span');
        flare.className='kd-saved-flare';
        flare.setAttribute('aria-hidden','true');
        (icon.parentElement || button).append(flare);
        const burst=flare.animate([{opacity:.9,transform:'translate(-50%,-50%) scale(.45)'},{opacity:0,transform:'translate(-50%,-50%) scale(1.6)'}],{duration:510,easing:'ease-out'});
        burst.finished.then(()=>flare.remove(),()=>flare.remove());
      }
    });
  });
})();
