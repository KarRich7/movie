/**
 * Native DOM adaptation of the user's supplied TiltedGridHero reference.
 * Each image is one rotating tile made of 16 fixed cylindrical facets.
 * The animation remains transform-only; images swap out of view on wrap.
 */
let instanceId = 0;
export class TiltedGridHero {
  constructor(root, {images = [], speed = 5, tileHeight = 38, aspectRatio = 1.6, gap = 8, axis = 57, curve = 70} = {}) {
    this.root = root;
    this.images = images;
    this.speed = speed;
    this.tileHeight = tileHeight;
    this.aspect = aspectRatio;
    this.gap = gap;
    this.axis = axis;
    this.bend = Math.min(85, Math.max(5, curve)) * Math.PI / 180;
    this.camera = 1.6;
    this.tiles = [];
    this.layout = '';
    this.loaded = false;
    this.shown = new Map();
    this.orbit = `kinodrop-reel-orbit-${++instanceId}`;
    this.style = document.createElement('style');
    root.append(this.style);
    this.band = document.createElement('div');
    this.band.className = 'tilted-grid-band';
    this.band.setAttribute('aria-hidden', 'true');
    root.append(this.band);
    this.observer = new ResizeObserver(entries => this.measure(entries[0].contentRect));
    this.observer.observe(root);
  }

  measure({width, height}) {
    if (!width || !height || !this.images.length) return;
    const arc = (this.camera - 1 + Math.cos(this.bend)) / (2 * this.camera * Math.sin(this.bend));
    const h = Math.min(this.tileHeight / 100 * height, .55 * width / this.aspect);
    const radius = width * arc;
    const unit = h / radius * 180 / Math.PI;
    const pitch = (this.aspect + this.gap / 100) * unit;
    const limit = this.bend * 180 / Math.PI + this.aspect * unit / 2;
    const columns = Math.min(60, Math.max(2, Math.ceil(2 * limit / pitch)));
    const sweep = columns * pitch / 2;
    const key = [width, height, columns].join(':');
    if (key === this.layout) return;
    this.layout = key;
    const turn = angle => `translateZ(${radius}px) rotateY(${angle}deg) translateZ(${-radius}px)`;
    this.root.style.setProperty('--reel-perspective', `${radius * this.camera}px`);
    this.root.style.setProperty('--reel-axis', `${this.axis}%`);
    this.root.style.setProperty('--reel-from', turn(-sweep));
    this.root.style.setProperty('--reel-to', turn(sweep));
    this.root.style.setProperty('--reel-duration', `${columns * this.speed}s`);
    this.root.style.setProperty('--reel-limit', String(limit));
    const duration = columns * this.speed;
    const hide = Math.max(0, (sweep - Math.min(sweep, limit)) / (2 * sweep) * 100);
    this.style.textContent = `@keyframes ${this.orbit}{from{transform:${turn(-sweep)}}to{transform:${turn(sweep)}}0%,${hide}%,${100-hide}%,100%{visibility:hidden}${hide+.001}%,${100-hide-.001}%{visibility:visible}}`;
    const share = this.aspect / 16;
    const fragment = document.createDocumentFragment();
    this.tiles = [];
    for (let t = 0; t < columns; t++) {
      const first = columns - 1 - t;
      const tile = document.createElement('div');
      tile.className = 'tilted-grid-tile';
      tile.style.cssText = `left:calc(50% - ${h * this.aspect / 2}px);top:calc(${this.axis}% - ${h / 2}px);width:${h * this.aspect}px;height:${h}px;animation-name:${this.orbit};animation-delay:${-t * this.speed}s`;
      const images = [];
      for (let k = 0; k < 16; k++) {
        const strip = document.createElement('div');
        strip.className = 'tilted-grid-strip';
        strip.style.cssText = `left:${h * (this.aspect - share) / 2}px;width:${h * share + (k < 15 ? 1 : 0)}px;height:${h}px;transform:${turn((this.aspect / 2 - (k + .5) * share) * unit)}`;
        if (!k) strip.style.borderRadius = '9px 0 0 9px';
        if (k === 15) strip.style.borderRadius = '0 9px 9px 0';
        const img = document.createElement('img');
        img.alt = '';
        img.draggable = false;
        img.decoding = 'async';
        img.style.cssText = `left:${-k * share * h}px;width:${h * this.aspect}px;height:${h}px`;
        strip.append(img);
        tile.append(strip);
        images.push(img);
      }
      const update = index => {
        const source = this.images[index % this.images.length];
        images.forEach(img => img.src = source);
      };
      if (!this.shown.has(t)) this.shown.set(t,first);
      update(this.shown.get(t));
      tile.addEventListener('animationiteration', event => {
        const next = Math.round(event.elapsedTime / duration) * columns + first;
        this.shown.set(t, next);
        update(next);
      });
      fragment.append(tile);
      this.tiles.push(tile);
    }
    this.band.replaceChildren(fragment);
    this.root.dataset.ready = 'true';
  }

  preload() {
    if (this.loaded) return;
    this.loaded = true;
    this.images.forEach(src => { const img = new Image(); img.src = src; });
  }

  destroy() {
    this.observer.disconnect();
    this.style.remove();
    this.band.remove();
  }
}
