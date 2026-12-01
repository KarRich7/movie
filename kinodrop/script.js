function createPosterFallback(title, index) {
  const c = document.createElement('canvas');
  c.width = 300;
  c.height = 450;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const colors = [
    ['#f26d5b', '#5a2257'],
    ['#3f8cb8', '#142d71'],
    ['#d39048', '#5a263c'],
    ['#8d6bcf', '#263575'],
    ['#d35e92', '#3a245e'],
    ['#38a596', '#15465d'],
    ['#d75346', '#4b2268']
  ];
  const [c1, c2] = colors[index % colors.length];
  const g = ctx.createLinearGradient(0, 0, 0, 450);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 300, 450);

  const flare = ctx.createRadialGradient(216, 120, 0, 216, 120, 220);
  flare.addColorStop(0, 'rgba(255,255,255,0.28)');
  flare.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = flare;
  ctx.fillRect(0, 0, 300, 450);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, 280, 430);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.font = '600 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KINODROP · CINEMA', 150, 44);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title || 'KINODROP', 150, 225, 260);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.font = '11px sans-serif';
  ctx.fillText('ORIGINAL POSTER', 150, 412);

  return c;
}

const collections = {
  films: [
    { title: 'Дюна', meta: '2021 · Научная фантастика', image: 'assets/home/ff7c77337009049c.jpg' },
    { title: 'Паразиты', meta: '2019 · Триллер', image: 'assets/home/14522e1a02153078.jpg' },
    { title: 'Оппенгеймер', meta: '2023 · Драма', image: 'assets/home/75c8b3f425fdfed6.jpg' },
    { title: 'Интерстеллар', meta: '2014 · Фантастика', image: 'assets/home/952be7f4aed325de.jpg' },
    { title: 'Ла-Ла Ленд', meta: '2016 · Мюзикл', image: 'assets/home/874f303cba6b32d0.jpg' },
    { title: 'Бегущий по лезвию 2049', meta: '2017 · Киберпанк', image: 'assets/home/fe8412ed00e7218f.jpg' },
    { title: 'Одержимость', meta: '2014 · Драма', image: 'assets/home/20cc07e3d3112001.jpg' },
    { title: 'Бойцовский клуб', meta: '1999 · Триллер', image: 'assets/home/cb2f6317b83c6565.jpg' },
    { title: 'Джокер', meta: '2019 · Драма', image: 'assets/home/0674bdf782f4d520.jpg' },
    { title: 'Матрица', meta: '1999 · Фантастика', image: 'assets/home/a921354acbf479a8.jpg' },
    { title: 'Начало', meta: '2010 · Фантастика', image: 'assets/home/1e379fc8d38ae29c.jpg' },
    { title: 'Криминальное чтиво', meta: '1994 · Криминал', image: 'assets/home/8d54f5003443aa61.jpg' },
    { title: 'Унесённые призраками', meta: '2001 · Аниме', image: 'assets/home/05a39c9eafdd14c4.jpg' },
    { title: 'Гладиатор', meta: '2000 · Исторический боевик', image: 'assets/home/4d4e2ad9059124a2.jpg' },
    { title: 'Бэтмен', meta: '2022 · Нео-нуар', image: 'assets/home/0cf34582156132fb.jpg' },
    { title: 'Драйв', meta: '2011 · Нео-нуар', image: 'assets/home/5863a713f4c321fe.jpg' },
    { title: 'Безумный Макс: Дорога ярости', meta: '2015 · Экшен', image: 'assets/home/25c446a65e091174.jpg' },
    { title: 'Леон', meta: '1994 · Драма / Триллер', image: 'assets/home/7ffacdc514d3664f.jpg' },
    { title: 'Престиж', meta: '2006 · Детектив', image: 'assets/home/ac458cfa36a4fa60.jpg' },
    { title: 'Вечное сияние чистого разума', meta: '2004 · Мелодрама', image: 'assets/home/e93fbabe07bd700b.jpg' }
  ],
  series: [
    { title: 'Во все тяжкие', meta: '2008 · Криминальная драма', image: 'assets/home/38012e39b4e3e3ff.jpg' },
    { title: 'Очень странные дела', meta: '2016 · Фантастика', image: 'assets/home/32256dc416b680be.jpg' },
    { title: 'Тьма', meta: '2017 · Мистика', image: 'assets/home/b93ab5ac086b661f.jpg' },
    { title: 'Одни из нас', meta: '2023 · Драма', image: 'assets/home/9ed1f16029897b5c.jpg' }
  ],
  games: [
    { title: 'Elden Ring', meta: '2022 · Action RPG', image: 'assets/home/343932b573d127fe.jpg' },
    { title: 'Cyberpunk 2077', meta: '2020 · Ролевая игра', image: 'assets/home/44e9ce23043a255a.jpg' },
    { title: 'Hades', meta: '2020 · Roguelike', image: 'assets/home/31cda4d4ff96abb4.jpg' },
    { title: 'Hollow Knight', meta: '2017 · Приключение', image: 'assets/home/1c066037b964c06b.jpg' },
    { title: 'Red Dead Redemption 2', meta: '2018 · Приключение', image: 'assets/home/16f177376b45652d.jpg' },
    { title: 'Ведьмак 3', meta: '2015 · Action RPG', image: 'assets/home/df462df8172f5b64.jpg' },
    { title: 'Baldur’s Gate 3', meta: '2023 · Ролевая игра', image: 'assets/home/c8769f5e2b9781b4.jpg' },
    { title: 'God of War', meta: '2018 · Приключенческий экшен', image: 'assets/home/4a5056397e6a09eb.jpg' },
    { title: 'Death Stranding', meta: '2019 · Приключение', image: 'assets/home/ea2978f2226a8a76.jpg' },
    { title: 'Ghost of Tsushima', meta: '2020 · Приключенческий экшен', image: 'assets/home/d695fa0f6680bb36.jpg' },
    { title: 'The Last of Us Part I', meta: '2023 · Приключенческий экшен', image: 'assets/home/7eb5eb843020d840.jpg' },
    { title: 'Sekiro: Shadows Die Twice', meta: '2019 · Souls-like', image: 'assets/home/ed3561b6a3033407.jpg' },
    { title: 'Dark Souls III', meta: '2016 · Action RPG', image: 'assets/home/ad6f4dff0bb26be8.jpg' },
    { title: 'Resident Evil 4', meta: '2023 · Survival Horror', image: 'assets/home/ea69f20deabada41.jpg' },
    { title: 'Horizon Zero Dawn', meta: '2020 · Открытый мир', image: 'assets/home/55c186705d4b2856.jpg' },
    { title: 'Mass Effect Legendary', meta: '2021 · Космическая RPG', image: 'assets/home/db7bcfa68199bd4d.jpg' }
  ]
};

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const sectionConfig = [
  { key: 'films', section: document.querySelector('#films'), container: document.querySelector('#film-rail'), index: document.querySelector('#film-index'), title: document.querySelector('#film-title'), meta: document.querySelector('#film-meta'), progress: document.querySelector('#film-progress') },
  { key: 'series', section: document.querySelector('#series'), container: document.querySelector('#series-gallery'), index: document.querySelector('#series-index'), title: document.querySelector('#series-title'), meta: document.querySelector('#series-meta'), progress: document.querySelector('#series-progress') },
  { key: 'games', section: document.querySelector('#games'), container: document.querySelector('#game-shelf'), index: document.querySelector('#game-count'), title: document.querySelector('#game-title'), meta: document.querySelector('#game-meta'), progress: document.querySelector('#game-progress') }
];

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
function lerp(start, end, t) { return start * (1 - t) + end * t; }
function wrappedDistance(index, position, count) {
  return ((index - position + count * 1.5) % count + count) % count - count / 2;
}

function scrollToFilmIndex(index) {
  const filmSection = document.querySelector('#films');
  if (!filmSection) return;
  const viewportHeight = window.innerHeight;
  const range = Math.max(1, filmSection.offsetHeight - viewportHeight);
  const total = collections.films.length;
  const rotateFrac = total > 1 ? index / (total - 1) : 0;
  const targetProgress = 0.10 + rotateFrac * 0.90;
  const targetY = filmSection.offsetTop + targetProgress * range;
  window.scrollTo({
    top: targetY,
    behavior: reduceMotion.matches ? 'instant' : 'smooth'
  });
}

sectionConfig.forEach(config => {
  if (config.key === 'films') {
    config.cards = collections.films.map((item, index) => {
      const card = document.createElement('div');
      card.className = 'film-flip-card';
      card.setAttribute('aria-label', item.title);
      card.dataset.index = String(index);
      const safeTitle = item.title.replace(/'/g, "\\'");
      card.innerHTML = `<img src="${item.image}" alt="${item.title}" loading="eager" onerror="this.onerror=null;this.parentNode.appendChild(createPosterFallback('${safeTitle}', ${index}));this.style.display='none';">`;
      card.addEventListener('click', () => {
        scrollToFilmIndex(index);
      });
      config.container.appendChild(card);
      return card;
    });
  } else {
    config.cards = collections[config.key].map((item, index) => {
      const card = document.createElement('div');
      card.className = `media-card ${config.key === 'series' ? 'series-card' : 'game-card'}`;
      card.setAttribute('aria-label', item.title);
      card.innerHTML = `${config.key === 'series' ? '<span class="card-topline">СЕРИАЛ / KINODROP</span>' : ''}<img src="${item.image}" alt="${item.title}" loading="eager">`;
      card.dataset.index = String(index);
      card.addEventListener('click', () => {
        const range = Math.max(1, config.section.offsetHeight - window.innerHeight);
        const targetProgress = index / (collections[config.key].length - 1);
        window.scrollTo({
          top: config.section.offsetTop + targetProgress * range,
          behavior: 'smooth'
        });
      });
      config.container.appendChild(card);
      return card;
    });
  }
  config.activeIndex = -1;
  config.eased = 0;
});

let mouseParallax = 0;
let smoothParallax = 0;
const filmStageWrap = document.querySelector('#film-stage-wrap');
if (filmStageWrap) {
  filmStageWrap.addEventListener('mousemove', (e) => {
    const rect = filmStageWrap.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    mouseParallax = relX * 55;
  });
  filmStageWrap.addEventListener('mouseleave', () => {
    mouseParallax = 0;
  });
}

function renderFilmScrollMorph(config, progress, dt) {
  const container = config.container;
  if (!container) return;
  const rect = container.getBoundingClientRect();
  const width = rect.width || window.innerWidth;
  const height = rect.height || window.innerHeight;
  const total = config.cards.length;
  if (!total) return;

  const isMobile = width < 768;

  // 1. Morph Progress: Circle -> Rainbow Arc (happens in the first 10% of scroll runway)
  const morphT = clamp(progress / 0.10, 0, 1);
  const morphProgress = morphT * morphT * (3 - 2 * morphT);

  // 2. Scroll Rotation: slow, calm, cinematic rotation over the remaining 90% of scroll runway
  const rotateT = clamp((progress - 0.10) / 0.90, 0, 1);
  const rotateEase = rotateT / 0.08;
  const rotateProgress = rotateT < 0.08
    ? 0.08 * (2 * rotateEase * rotateEase - rotateEase * rotateEase * rotateEase)
    : rotateT;

  smoothParallax += (mouseParallax - smoothParallax) * (1 - Math.exp(-8 * dt));

  // A. Circle Phase
  const minDim = Math.min(width, height);
  const circleRadius = Math.min(minDim * 0.35, isMobile ? 180 : 300);

  // B. Rainbow Arch Phase
  const baseRadius = Math.max(width * 0.90, height * 1.30);
  const arcRadius = baseRadius * (isMobile ? 1.25 : 1.08);
  // Positioned directly in the middle: apex offset -2% to -3% of height from center (top: 50%):
  const arcApexY = -height * (isMobile ? 0.02 : 0.03);
  const arcCenterY = arcApexY + arcRadius;

  // Card geometry:
  const cardBaseWidth = isMobile ? 80 : clamp(width * 0.072, 82, 108);
  const cardVisualScale = isMobile ? 1.15 : 1.26;
  const cardVisualWidth = cardBaseWidth * cardVisualScale;

  // Overlap calculation: cards should be "чуть-чуть друг на друге" (slightly overlapping).
  // Center distance along the arc is 82% of visual card width (~18% overlap, ~22-26px):
  const centerDistance = cardVisualWidth * 0.82;
  const step = (centerDistance / arcRadius) * (180 / Math.PI);
  const totalAngle = total * step;

  // Continuous smooth rotation across the films:
  const scrollRotation = rotateProgress * (total - 1) * step;

  let bestIndex = 0;
  let minDiffAbs = Infinity;

  config.cards.forEach((card, i) => {
    // Circle pos (upright static posters):
    const circleAngle = (i / total) * 360;
    const circleRad = (circleAngle * Math.PI) / 180;
    const circlePos = {
      x: Math.cos(circleRad) * circleRadius + (isMobile ? 0 : width * 0.045),
      y: Math.sin(circleRad) * circleRadius,
      scale: 1
    };

    // Arc pos with continuous seamless wrap-around and gentle overlap:
    const baseAngle = i * step;
    let rawAngle = baseAngle - scrollRotation;

    // Wrap around apex (-90 deg) into range [-totalAngle/2, totalAngle/2]:
    let diff = rawAngle - (-90);
    diff = ((diff + totalAngle / 2) % totalAngle + totalAngle) % totalAngle - totalAngle / 2;
    const currentArcAngle = -90 + diff;
    const arcRad = (currentArcAngle * Math.PI) / 180;

    const arcPos = {
      x: Math.cos(arcRad) * arcRadius + smoothParallax,
      y: Math.sin(arcRad) * arcRadius + arcCenterY,
      scale: cardVisualScale
    };

    const diffAbs = Math.abs(diff);
    if (diffAbs < minDiffAbs) {
      minDiffAbs = diffAbs;
      bestIndex = i;
    }

    const targetX = lerp(circlePos.x, arcPos.x, morphProgress);
    const targetY = lerp(circlePos.y, arcPos.y, morphProgress);
    let targetScale = lerp(circlePos.scale, arcPos.scale, morphProgress);

    const isApex = (i === bestIndex && morphProgress > 0.4);
    if (isApex) {
      targetScale *= 1.10;
    }

    // Fade cards gently at the far edges of the arc before wrap-around:
    let cardOpacity = 1;
    if (morphProgress > 0.4) {
      const maxHalfAngle = totalAngle / 2;
      const fadeStart = Math.max(12, maxHalfAngle - 7.5);
      const fadeSpan = maxHalfAngle - fadeStart;
      const edgeDist = Math.max(0, diffAbs - fadeStart) / Math.max(1, fadeSpan);
      cardOpacity = clamp(1 - edgeDist, 0, 1);
    }

    // Layering ("чуть чуть друг на друге" fanned deck):
    const maxHalfAngle = totalAngle / 2;
    const zIndex = Math.max(1, Math.round(100 - (diffAbs / Math.max(1, maxHalfAngle)) * 80));
    card.style.zIndex = String(zIndex);
    card.style.opacity = String(cardOpacity);
    card.style.transform = `translate(-50%, -50%) translate3d(${targetX.toFixed(2)}px, ${targetY.toFixed(2)}px, 0px) scale(${targetScale.toFixed(3)})`;
    card.classList.toggle('is-active', i === bestIndex);
  });

  setActive(config, bestIndex);
}

const seriesTicks = document.querySelector('#series-ticks');
collections.series.forEach(() => seriesTicks.appendChild(document.createElement('i')));

function animateDetail(element) {
  if (reduceMotion.matches || !window.anime?.animate) return;
  window.anime.animate(element, { opacity: [0.25, 1], translateY: [9, 0], duration: 460, ease: 'outCubic' });
}

function setActive(config, index) {
  if (index === config.activeIndex) return;
  config.activeIndex = index;
  const item = collections[config.key][index];
  if (!item) return;
  const counter = `${String(index + 1).padStart(2, '0')} / ${String(collections[config.key].length).padStart(2, '0')}`;
  if (config.index) config.index.textContent = counter;
  if (config.title) {
    config.title.textContent = item.title;
    animateDetail(config.title);
  }
  if (config.meta) config.meta.textContent = item.meta;
  if (config.key === 'films') document.querySelector('#film-backdrop').style.backgroundImage = `url("${item.image}")`;
  if (config.key === 'series') [...seriesTicks.children].forEach((tick, tickIndex) => tick.classList.toggle('active', tickIndex === index));
}

function renderCards(config, position) {
  const width = window.innerWidth;
  const key = config.key;
  const count = config.cards.length;

  if (key === 'games') {
    const compact = width < 760;
    const activeOffset = compact ? -20 : -clamp(width * 0.04, 35, 75);
    const firstStepRight = compact ? 84 : clamp(width * 0.088, 125, 155);
    const stackStepRight = compact ? 32 : clamp(width * 0.038, 54, 68);
    const firstStepLeft = compact ? 65 : clamp(width * 0.075, 100, 130);
    const stackStepLeft = compact ? 20 : clamp(width * 0.024, 32, 44);

    config.cards.forEach((card, index) => {
      const distance = wrappedDistance(index, position, count);
      const absolute = Math.abs(distance);
      let x;
      let rotate;
      let scale;

      if (distance >= 0) {
        x = activeOffset + Math.min(distance, 1) * firstStepRight + Math.max(0, distance - 1) * stackStepRight;
        rotate = -Math.min(distance, 1) * (compact ? 56 : 62);
        scale = distance === 0 ? 1.08 : (1 - Math.min(absolute * 0.035, 0.24));
      } else {
        x = activeOffset + Math.max(distance, -1) * firstStepLeft + Math.min(0, distance + 1) * stackStepLeft;
        rotate = Math.min(absolute, 1) * (compact ? 52 : 58);
        scale = 1 - Math.min(absolute * 0.048, 0.26);
      }

      const y = Math.min(absolute, 6) * (compact ? 2 : 3.5);
      const z = -absolute * (compact ? 28 : 42);
      card.style.transform = `translate(-50%,-50%) translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${z.toFixed(2)}px) rotateY(${rotate.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      card.style.opacity = String(clamp(1 - absolute * (compact ? 0.09 : 0.055), 0.22, 1));
      card.style.zIndex = String(200 - Math.round(absolute * 12));
      card.classList.toggle('is-active', index === config.activeIndex);
    });
    return;
  }

  const spacing = key === 'series'
    ? clamp(width * .145, width < 600 ? 85 : 125, 205)
    : clamp(width * .145, width < 600 ? 85 : 125, 195);

  config.cards.forEach((card, index) => {
    const distance = wrappedDistance(index, position, count);
    const absolute = Math.abs(distance);
    const x = distance * spacing;
    let y, z, rotate, scale;
    if (key === 'series') {
      y = absolute * 20;
      z = -absolute * 55;
      rotate = distance * -8;
      scale = 1 - absolute * .10;
      card.style.transform = `translate(-50%,-50%) translate3d(${x}px,${y}px,${z}px) rotateY(${rotate}deg) scale(${scale})`;
    } else {
      y = absolute * 13;
      z = -absolute * 60;
      rotate = distance * -9;
      scale = 1 - absolute * .08;
      card.style.transform = `translate(-50%,-50%) translate3d(${x}px,${y}px,${z}px) rotateY(${rotate}deg) scale(${scale})`;
    }
    card.style.opacity = String(clamp(1 - absolute * (key === 'films' ? .20 : .24), .26, 1));
    card.style.zIndex = String(100 - Math.round(absolute * 10));
    card.classList.toggle('is-active', index === config.activeIndex);
  });
}

let frameScheduled = false;
let lastRenderAt = performance.now();
let easedIntroProgress = 0;
function render() {
  frameScheduled = false;
  const now = performance.now();
  const dt = Math.min(.05, Math.max(.001, (now - lastRenderAt) / 1000));
  lastRenderAt = now;
  const scrollY = window.scrollY;
  const viewportHeight = window.innerHeight;
  const intro = document.querySelector('#top');
  const introRange = Math.max(1, intro.offsetHeight - viewportHeight);
  const introTarget = clamp((scrollY - intro.offsetTop) / introRange, 0, 1);
  easedIntroProgress += (introTarget - easedIntroProgress) * (reduceMotion.matches ? 1 : 1 - Math.exp(-9 * dt));
  const introProgress = easedIntroProgress;
  intro.style.setProperty('--intro-progress', introProgress.toFixed(3));
  window.__kinodropIntroProgress = introProgress;

  let settling = Math.abs(introTarget - introProgress) > .0005;
  sectionConfig.forEach(config => {
    const range = Math.max(1, config.section.offsetHeight - viewportHeight);
    const target = clamp((scrollY - config.section.offsetTop) / range, 0, 1);
    const followSpeed = config.key === 'films' ? 8.5 : config.key === 'games' ? 10 : 11;
    const follow = reduceMotion.matches ? 1 : 1 - Math.exp(-followSpeed * dt);
    config.eased += (target - config.eased) * follow;
    if (Math.abs(target - config.eased) > .0005) settling = true;
    const progress = config.eased;
    if (config.key === 'films') {
      renderFilmScrollMorph(config, progress, dt);
    } else {
      const position = progress * (config.cards.length - 1);
      setActive(config, clamp(Math.round(position), 0, config.cards.length - 1));
      renderCards(config, position);
    }
    config.progress.style.transform = `scaleX(${progress})`;
  });
  if (settling || Math.abs(smoothParallax - mouseParallax) > 0.1) requestRender();
}
function requestRender() {
  if (frameScheduled) return;
  frameScheduled = true;
  requestAnimationFrame(render);
}
window.addEventListener('scroll', requestRender, { passive: true });
window.addEventListener('resize', requestRender);
reduceMotion.addEventListener('change', requestRender);
requestRender();

const header = document.querySelector('#site-header');
if (header) {
  window.addEventListener('scroll', () => header.classList.toggle('scrolled', window.scrollY > 20), { passive: true });
}

const authBtn = document.querySelector('#header-auth-btn');
const profileWrap = document.querySelector('#profile-dropdown-wrap');
const profileTrigger = document.querySelector('#profile-trigger');
const profileMenu = document.querySelector('#profile-menu');
const profileSignout = document.querySelector('#profile-signout');

let isLoggedIn = localStorage.getItem('kinodrop_logged_in') !== 'false';

function updateAuthState() {
  if (authBtn) authBtn.hidden = isLoggedIn;
  if (profileWrap) profileWrap.hidden = !isLoggedIn;
  if (!isLoggedIn && profileMenu) {
    profileMenu.hidden = true;
    profileTrigger?.classList.remove('is-open');
    profileTrigger?.setAttribute('aria-expanded', 'false');
  }
}

if (authBtn) {
  authBtn.addEventListener('click', () => {
    isLoggedIn = true;
    localStorage.setItem('kinodrop_logged_in', 'true');
    updateAuthState();
  });
}

if (profileTrigger && profileMenu) {
  profileTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpening = profileMenu.hidden;
    closeNavDropdowns();
    closeSearch();
    profileMenu.hidden = !isOpening;
    profileTrigger.classList.toggle('is-open', isOpening);
    profileTrigger.setAttribute('aria-expanded', String(isOpening));
  });

  document.addEventListener('click', (e) => {
    if (!profileWrap?.contains(e.target)) {
      profileMenu.hidden = true;
      profileTrigger.classList.remove('is-open');
      profileTrigger.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !profileMenu.hidden) {
      profileMenu.hidden = true;
      profileTrigger.classList.remove('is-open');
      profileTrigger.setAttribute('aria-expanded', 'false');
    }
  });
}

if (profileSignout) {
  profileSignout.addEventListener('click', (e) => {
    e.stopPropagation();
    isLoggedIn = false;
    localStorage.setItem('kinodrop_logged_in', 'false');
    updateAuthState();
  });
}

document.querySelectorAll('.profile-menu-item').forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    if (profileMenu) {
      profileMenu.hidden = true;
      profileTrigger?.classList.remove('is-open');
      profileTrigger?.setAttribute('aria-expanded', 'false');
    }
  });
});

updateAuthState();

/* ==========================================================================
   Header Nav Dropdowns (Categories & Tier-lists)
   ========================================================================== */
const categoriesTrigger = document.querySelector('#categories-trigger');
const categoriesMenu = document.querySelector('#categories-menu');
const categoriesWrap = document.querySelector('#categories-dropdown-wrap');

const tierlistsTrigger = document.querySelector('#tierlists-trigger');
const tierlistsMenu = document.querySelector('#tierlists-menu');
const tierlistsWrap = document.querySelector('#tierlists-dropdown-wrap');

function closeNavDropdowns() {
  if (categoriesMenu) {
    categoriesMenu.hidden = true;
    categoriesTrigger?.classList.remove('is-open');
    categoriesTrigger?.setAttribute('aria-expanded', 'false');
  }
  if (tierlistsMenu) {
    tierlistsMenu.hidden = true;
    tierlistsTrigger?.classList.remove('is-open');
    tierlistsTrigger?.setAttribute('aria-expanded', 'false');
  }
}

if (categoriesTrigger && categoriesMenu) {
  categoriesTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpening = categoriesMenu.hidden;
    closeNavDropdowns();
    closeSearch();
    if (profileMenu) {
      profileMenu.hidden = true;
      profileTrigger?.classList.remove('is-open');
      profileTrigger?.setAttribute('aria-expanded', 'false');
    }
    if (isOpening) {
      categoriesMenu.hidden = false;
      categoriesTrigger.classList.add('is-open');
      categoriesTrigger.setAttribute('aria-expanded', 'true');
    }
  });
}

if (tierlistsTrigger && tierlistsMenu) {
  tierlistsTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpening = tierlistsMenu.hidden;
    closeNavDropdowns();
    closeSearch();
    if (profileMenu) {
      profileMenu.hidden = true;
      profileTrigger?.classList.remove('is-open');
      profileTrigger?.setAttribute('aria-expanded', 'false');
    }
    if (isOpening) {
      tierlistsMenu.hidden = false;
      tierlistsTrigger.classList.add('is-open');
      tierlistsTrigger.setAttribute('aria-expanded', 'true');
    }
  });
}

document.querySelectorAll('.nav-dropdown-item').forEach(item => {
  item.addEventListener('click', (e) => {
    const href = item.getAttribute('href');
    if (href?.startsWith('#')) {
      e.preventDefault();
      document.querySelector(href)?.scrollIntoView({ behavior: reduceMotion.matches ? 'instant' : 'smooth' });
    }
    closeNavDropdowns();
  });
});


/* ==========================================================================
   ActionSearchBar (KokonutUI style)
   ========================================================================== */
const actionIcons = {
  film: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect width="20" height="15" x="2" y="7" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/></svg>`,
  series: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect width="20" height="15" x="2" y="7" rx="2"/><polyline points="7 2 12 7 17 2"/></svg>`,
  game: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="6" x2="10" y1="12" y2="12"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="15" x2="15.01" y1="13" y2="13"/><line x1="18" x2="18.01" y1="11" y2="11"/><rect width="20" height="12" x="2" y="6" rx="6"/></svg>`,
  random: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>`,
  top: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`
};

const defaultActions = [
  ...collections.films.map((item, index) => ({
    id: `film-${index}`,
    label: item.title,
    description: item.meta,
    short: `${String(index + 1).padStart(2, '0')}/${String(collections.films.length).padStart(2, '0')}`,
    end: 'Фильм',
    color: 'blue',
    icon: actionIcons.film,
    section: 'films',
    index
  })),
  ...collections.series.map((item, index) => ({
    id: `series-${index}`,
    label: item.title,
    description: item.meta,
    short: `0${index + 1}/04`,
    end: 'Сериал',
    color: 'purple',
    icon: actionIcons.series,
    section: 'series',
    index
  })),
  ...collections.games.map((item, index) => ({
    id: `game-${index}`,
    label: item.title,
    description: item.meta,
    short: `${String(index + 1).padStart(2, '0')}/${String(collections.games.length).padStart(2, '0')}`,
    end: 'Игра',
    color: 'orange',
    icon: actionIcons.game,
    section: 'games',
    index
  })),
  {
    id: 'cmd-random',
    label: 'Случайный выбор',
    description: 'Открыть случайный фильм, сериал или игру',
    short: '⌘R',
    end: 'Команда',
    color: 'green',
    icon: actionIcons.random,
    action: 'random'
  },
  {
    id: 'cmd-top',
    label: 'В начало архива',
    description: 'Вернуться на главную страницу',
    short: '⌘Home',
    end: 'Раздел',
    color: 'cyan',
    icon: actionIcons.top,
    action: 'top'
  }
];

const searchWrap = document.querySelector('#action-search-wrap');
const searchInput = document.querySelector('#action-search-input');
const searchBtn = document.querySelector('#action-search-btn');
const searchDropdown = document.querySelector('#action-search-dropdown');
const searchList = document.querySelector('#action-search-list');
const searchIconSvg = searchBtn?.querySelector('.search-icon-svg');

let searchActiveIndex = -1;
let currentResults = [];

function openSearch() {
  if (!searchDropdown) return;
  searchDropdown.hidden = false;
  searchInput?.setAttribute('aria-expanded', 'true');
  renderActionResults();
}

function closeSearch() {
  if (!searchDropdown) return;
  searchDropdown.hidden = true;
  searchInput?.setAttribute('aria-expanded', 'false');
  searchActiveIndex = -1;
}

function filterActions(query) {
  const q = query.trim().toLocaleLowerCase('ru');
  if (!q) return defaultActions;
  return defaultActions.filter(action =>
    action.label.toLocaleLowerCase('ru').includes(q) ||
    action.description.toLocaleLowerCase('ru').includes(q) ||
    action.end.toLocaleLowerCase('ru').includes(q)
  );
}

function executeAction(action) {
  if (!action) return;
  closeSearch();
  searchInput?.blur();

  if (action.section !== undefined && action.index !== undefined) {
    if (action.section === 'films') {
      scrollToFilmIndex(action.index);
    } else {
      const config = sectionConfig.find(entry => entry.section.id === action.section);
      if (config) {
        const range = Math.max(1, config.section.offsetHeight - window.innerHeight);
        const position = action.index / (collections[config.key].length - 1);
        window.scrollTo({
          top: config.section.offsetTop + range * position,
          behavior: reduceMotion.matches ? 'instant' : 'smooth'
        });
      }
    }
  } else if (action.action === 'random') {
    const all = [
      ...collections.films.map((_, i) => ({ section: 'films', index: i })),
      ...collections.series.map((_, i) => ({ section: 'series', index: i })),
      ...collections.games.map((_, i) => ({ section: 'games', index: i }))
    ];
    const picked = all[Math.floor(Math.random() * all.length)];
    const config = sectionConfig.find(entry => entry.section.id === picked.section);
    if (config) {
      const range = Math.max(1, config.section.offsetHeight - window.innerHeight);
      const position = picked.index / (collections[config.key].length - 1);
      window.scrollTo({
        top: config.section.offsetTop + range * position,
        behavior: reduceMotion.matches ? 'instant' : 'smooth'
      });
    }
  } else if (action.action === 'top') {
    window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
  }
}

function renderActionResults() {
  if (!searchList) return;
  const query = searchInput?.value || '';
  currentResults = filterActions(query);
  searchList.replaceChildren();



  if (!currentResults.length) {
    const empty = document.createElement('li');
    empty.className = 'action-empty';
    empty.textContent = 'Ничего не найдено в архиве';
    searchList.appendChild(empty);
    return;
  }

  currentResults.forEach((action, index) => {
    const li = document.createElement('li');
    li.className = `action-item ${index === searchActiveIndex ? 'is-selected' : ''}`;
    li.setAttribute('role', 'option');
    li.id = `action-opt-${action.id}`;
    li.innerHTML = `
      <div class="action-left">
        <div class="action-icon-wrap ${action.color || 'blue'}">${action.icon}</div>
        <div class="action-text">
          <span class="action-label">${action.label}</span>
          <span class="action-desc">${action.description}</span>
        </div>
      </div>
      <div class="action-right">
        ${action.short ? `<span class="action-short">${action.short}</span>` : ''}
        ${action.end ? `<span class="action-end">${action.end}</span>` : ''}
      </div>
    `;
    li.addEventListener('click', () => executeAction(action));
    searchList.appendChild(li);
  });
}

if (searchInput) {
  searchInput.addEventListener('focus', openSearch);
  let debounceTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      searchActiveIndex = -1;
      renderActionResults();
      if (searchDropdown?.hidden) openSearch();
    }, 150);
  });

  searchInput.addEventListener('keydown', (e) => {
    if (searchDropdown?.hidden) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        openSearch();
        return;
      }
    }
    if (!currentResults.length) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      searchActiveIndex = (searchActiveIndex + 1) % currentResults.length;
      renderActionResults();
      const el = searchList?.children[searchActiveIndex];
      el?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      searchActiveIndex = (searchActiveIndex - 1 + currentResults.length) % currentResults.length;
      renderActionResults();
      const el = searchList?.children[searchActiveIndex];
      el?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selected = searchActiveIndex >= 0 ? currentResults[searchActiveIndex] : currentResults[0];
      if (selected) executeAction(selected);
    } else if (e.key === 'Escape') {
      closeSearch();
      searchInput.blur();
    }
  });
}

if (searchBtn) {
  searchBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (searchInput?.value.trim() && currentResults.length) {
      const selected = searchActiveIndex >= 0 ? currentResults[searchActiveIndex] : currentResults[0];
      executeAction(selected);
    } else {
      searchInput?.focus();
      openSearch();
    }
  });
}

document.addEventListener('click', (e) => {
  if (!categoriesWrap?.contains(e.target) && !tierlistsWrap?.contains(e.target)) {
    closeNavDropdowns();
  }
  if (!searchWrap?.contains(e.target)) {
    closeSearch();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeNavDropdowns();
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    closeNavDropdowns();
    searchInput?.focus();
    openSearch();
  }
});

/* ==========================================================================
   Sphere Gallery 3D (Originkit) — Hero Section Fibonacci Sphere
   ========================================================================== */
function initSphereGallery3D() {
  const canvas = document.querySelector('#sphere-gallery-canvas');
  const host = document.querySelector('#sphere-gallery-host');
  if (!canvas || !host) return;

  const items = [
    // Фильмы
    { image: 'assets/home/ff7c77337009049c.jpg', title: 'Дюна', link: '#films' },
    { image: 'assets/home/14522e1a02153078.jpg', title: 'Паразиты', link: '#films' },
    { image: 'assets/home/75c8b3f425fdfed6.jpg', title: 'Оппенгеймер', link: '#films' },
    { image: 'assets/home/952be7f4aed325de.jpg', title: 'Интерстеллар', link: '#films' },
    { image: 'assets/home/874f303cba6b32d0.jpg', title: 'Ла-Ла Ленд', link: '#films' },
    { image: 'assets/home/fe8412ed00e7218f.jpg', title: 'Бегущий по лезвию 2049', link: '#films' },
    { image: 'assets/home/20cc07e3d3112001.jpg', title: 'Одержимость', link: '#films' },
    { image: 'assets/home/cb2f6317b83c6565.jpg', title: 'Бойцовский клуб', link: '#films' },
    { image: 'assets/home/0674bdf782f4d520.jpg', title: 'Джокер', link: '#films' },
    { image: 'assets/home/a921354acbf479a8.jpg', title: 'Матрица', link: '#films' },

    // Сериалы
    { image: 'assets/home/38012e39b4e3e3ff.jpg', title: 'Во все тяжкие', link: '#series' },
    { image: 'assets/home/32256dc416b680be.jpg', title: 'Очень странные дела', link: '#series' },
    { image: 'assets/home/b93ab5ac086b661f.jpg', title: 'Тьма', link: '#series' },
    { image: 'assets/home/9ed1f16029897b5c.jpg', title: 'Одни из нас', link: '#series' },
    { image: 'assets/home/84049895a388e58d.jpg', title: 'Чернобыль', link: '#series' },
    { image: 'assets/home/9bb4746c0944945f.jpg', title: 'Настоящий детектив', link: '#series' },
    { image: 'assets/home/5d6931acec7f60d8.jpg', title: 'Игра престолов', link: '#series' },
    { image: 'assets/home/4a079bbe65485716.jpg', title: 'Аркейн', link: '#series' },
    { image: 'assets/home/b35c8841b4cfa5e6.jpg', title: 'Мандалорец', link: '#series' },

    // Игры
    { image: 'assets/home/343932b573d127fe.jpg', title: 'Elden Ring', link: '#games' },
    { image: 'assets/home/44e9ce23043a255a.jpg', title: 'Cyberpunk 2077', link: '#games' },
    { image: 'assets/home/31cda4d4ff96abb4.jpg', title: 'Hades', link: '#games' },
    { image: 'assets/home/1c066037b964c06b.jpg', title: 'Hollow Knight', link: '#games' },
    { image: 'assets/home/16f177376b45652d.jpg', title: 'Red Dead Redemption 2', link: '#games' },
    { image: 'assets/home/df462df8172f5b64.jpg', title: 'Ведьмак 3', link: '#games' },
    { image: 'assets/home/c8769f5e2b9781b4.jpg', title: 'Baldur’s Gate 3', link: '#games' },
    { image: 'assets/home/4a5056397e6a09eb.jpg', title: 'God of War', link: '#games' },
    { image: 'assets/home/ea2978f2226a8a76.jpg', title: 'Death Stranding', link: '#games' },
    { image: 'assets/home/d695fa0f6680bb36.jpg', title: 'Ghost of Tsushima', link: '#games' }
  ];

  const preset = {
    branches: 29,
    scale: 70,
    size: 47,
    scatter: 0,
    speed: 14,
    direction: 'counterclockwise',
    hover: 210,
    rounded: 18,
    core: {
      coreSize: 28,
      coreColor: '#091322',
      haloColor: '#9bb4ff',
      coreGlow: 0.11,
      lineColor: '#8da9e978'
    }
  };

  const QUAD_VERT = `
precision highp float;
attribute vec2 aCorner;
uniform mat4 uMVP;
varying vec2 vUv;
void main() {
    vUv = aCorner + 0.5;
    gl_Position = uMVP * vec4(aCorner, 0.0, 1.0);
}
`;

  const QUAD_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uMap;
uniform float uHasTex;
uniform vec2 uHalf;
uniform float uRadius;
uniform float uAA;
uniform float uOpacity;
uniform float uDim;
uniform vec3 uPlaceholder;

float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
    vec2 p = (vUv - 0.5) * 2.0 * uHalf;
    float sHalf = min(uHalf.x, uHalf.y);
    float t = sHalf > 0.0 ? clamp(uRadius / sHalf, 0.0, 1.0) : 0.0;
    vec2 box = mix(uHalf, vec2(sHalf), t);
    float d = sdRoundBox(p, box, uRadius);
    float aa = max(uAA, 1e-5);
    float mask = 1.0 - smoothstep(-aa, aa, d);
    if (mask <= 0.002) discard;

    vec3 source = mix(uPlaceholder, texture2D(uMap, vUv).rgb, uHasTex);
    vec3 col = pow(source, vec3(0.82));
    col = min(col * (1.06 * uDim) + vec3(0.012), vec3(1.0));
    float a = mask * uOpacity;
    if (a <= 0.002) discard;

    gl_FragColor = vec4(col * a, a);
}
`;

  const SOLID_VERT = `
precision highp float;
attribute vec3 aPos;
uniform mat4 uMVP;
uniform float uScale;
uniform float uTime;
uniform float uGlass;
varying vec3 vPos;
varying float vWave;
void main() {
    float liquid = step(0.5, uGlass);
    float waveA = sin(aPos.y * 5.4 + uTime * 0.62) * sin(aPos.x * 4.2 - uTime * 0.31);
    float waveB = sin(aPos.z * 6.0 - uTime * 0.48) * 0.55;
    float displacement = (waveA + waveB) * 0.026 * liquid;
    vec3 p = aPos * (1.0 + displacement);
    p.x += liquid * sin(aPos.y * 3.1 + uTime * 0.38) * 0.018;
    p.y += liquid * cos(aPos.x * 3.7 - uTime * 0.29) * 0.012;
    vPos = normalize(p);
    vWave = displacement;
    gl_Position = uMVP * vec4(p * uScale, 1.0);
}
`;

  const SOLID_FRAG = `
precision highp float;
uniform vec4 uColor;
uniform float uLit;
uniform float uTime;
uniform float uGlass;
varying vec3 vPos;
varying float vWave;
void main() {
    vec3 normal = normalize(vPos);
    float diffuse = 0.58 + 0.42 * max(dot(normal, normalize(vec3(-0.35, 0.5, 0.8))), 0.0);
    float rim = pow(1.0 - abs(normal.z), 2.2);
    vec3 shaded = uColor.rgb * diffuse + vec3(0.05, 0.065, 0.11) * rim;
    float glass = step(0.5, uGlass);
    float fresnel = pow(1.0 - max(normal.z, 0.0), 2.9);
    float keyLight = pow(max(dot(normal, normalize(vec3(-0.45, 0.62, 0.64))), 0.0), 35.0);
    float softLight = pow(max(dot(normal, normalize(vec3(-0.52, 0.64, 0.56))), 0.0), 5.0);
    float lowerBounce = pow(max(dot(normal, normalize(vec3(0.45, -0.73, 0.52))), 0.0), 10.0);
    float optic = normal.y * 0.72 + normal.x * 0.42
      + 0.035 * sin(normal.x * 7.0 + normal.z * 3.5 - uTime * 0.24);
    float silverRibbon = exp(-pow((optic + 0.14) * 22.0, 2.0));
    float blueRibbon = exp(-pow((optic - 0.15) * 12.0, 2.0));
    float fineCaustic = pow(max(0.0, sin(normal.y * 13.0 + normal.x * 8.0 + normal.z * 4.0 - uTime * 0.28)), 28.0);
    vec3 darkGlass = mix(vec3(0.025, 0.042, 0.069), vec3(0.07, 0.12, 0.18), softLight);
    vec3 glassColor = darkGlass
      + vec3(0.50, 0.66, 0.91) * fresnel * 0.56
      + vec3(0.87, 0.93, 1.0) * keyLight * 0.87
      + vec3(0.57, 0.72, 0.86) * silverRibbon * 0.44
      + vec3(0.13, 0.39, 0.70) * blueRibbon * 0.45
      + vec3(0.57, 0.76, 0.94) * fineCaustic * 0.12
      + vec3(0.45, 0.32, 0.24) * lowerBounce * 0.28;
    float shell = step(1.5, uGlass);
    vec3 shellColor = vec3(0.32, 0.43, 0.61) * fresnel
      + vec3(0.75, 0.87, 1.0) * keyLight * 0.28;
    float shellAlpha = uColor.a * (0.025 + fresnel * 0.48 + keyLight * 0.15);
    vec3 color = mix(mix(uColor.rgb, shaded, uLit), glassColor, glass);
    color = mix(color, shellColor, shell);
    float alpha = mix(uColor.a, shellAlpha, shell);
    gl_FragColor = vec4(color * alpha, alpha);
}
`;

  const STRING_VERT = `
precision highp float;
attribute vec3 aPos;
attribute float aT;
uniform mat4 uMVP;
varying float vT;
void main() {
  vT = aT;
  gl_Position = uMVP * vec4(aPos, 1.0);
}
`;
  const STRING_FRAG = `
precision highp float;
uniform vec4 uColor;
varying float vT;
void main() {
  float alpha = uColor.a * mix(1.0, 0.43, vT);
  vec3 color = uColor.rgb * mix(1.0, 0.72, vT);
  gl_FragColor = vec4(color * alpha, alpha);
}
`;

  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  const BASE_SPIN = 0.22;
  const SPRING_STIFFNESS = 70;
  const HOVER_POP = 0.3;
  const BILLBOARD_BLEND = 0.75;
  const RADIUS = 12;
  const DAMPING = 0.6;
  const FOV = 45;
  const MIN_DIST = 18;
  const MAX_DIST = 70;
  const REST_DIST_MUL = 2.58;
  const MAX_BRANCHES = 60;
  const ZOOM_GAIN = 1;
  const ORBIT_SPEED = 0.25;
  const ORBIT_DAMPING = 0.6;
  const ORBIT_LIMIT = 70;
  const DEPTH_FLOOR = 0.68;
  const ZOOM_RATE = 7;
  const CLICK_SLOP_PX = 5;
  const CLICK_MS = 450;
  const PLACEHOLDER = '#1b1b20';
  const SPHERE_W = 48;
  const SPHERE_H = 32;
  const NEAR = 0.1;
  const FAR = 2000;

  function hash01(i) {
    const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  function parseColor(input, fallback) {
    if (!input) return fallback.slice();
    const s = String(input).trim();
    const m = s.match(/^rgba?\(([^)]+)\)$/i);
    if (m) {
      const parts = m[1].split(/[,\s/]+/).filter(Boolean);
      const ch = (t) => t.indexOf('%') >= 0 ? parseFloat(t) / 100 : parseFloat(t) / 255;
      const r = ch(parts[0] ?? '0');
      const g = ch(parts[1] ?? '0');
      const b = ch(parts[2] ?? '0');
      const a = parts[3] === undefined ? 1 : parseFloat(parts[3]);
      if ([r, g, b, a].some((v) => !isFinite(v))) return fallback.slice();
      return [clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1), clamp(a, 0, 1)];
    }
    let h = s.replace(/^#/, '');
    if (h.length === 3 || h.length === 4) {
      h = h.split('').map((c) => c + c).join('');
    }
    if (h.length !== 6 && h.length !== 8) return fallback.slice();
    const n = parseInt(h, 16);
    if (!isFinite(n)) return fallback.slice();
    if (h.length === 6) {
      return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
    }
    return [((n >>> 24) & 255) / 255, ((n >>> 16) & 255) / 255, ((n >>> 8) & 255) / 255, (n & 255) / 255];
  }

  function mat4() {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  }

  function perspective(out, fovyRad, aspect) {
    const f = 1 / Math.tan(fovyRad / 2);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (FAR + NEAR) / (NEAR - FAR);
    out[11] = -1;
    out[14] = (2 * FAR * NEAR) / (NEAR - FAR);
    return out;
  }

  function mul(out, a, b) {
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  function rigView(out, yaw, pitch, camZ) {
    const a = Math.cos(pitch), b = Math.sin(pitch);
    const c = Math.cos(yaw), d = Math.sin(yaw);
    out[0] = c;
    out[1] = 0;
    out[2] = -d;
    out[3] = 0;
    out[4] = d * b;
    out[5] = a;
    out[6] = c * b;
    out[7] = 0;
    out[8] = a * d;
    out[9] = -b;
    out[10] = a * c;
    out[11] = 0;
    out[12] = 0;
    out[13] = 0;
    out[14] = -camZ;
    out[15] = 1;
    return out;
  }

  function rigBasis(yaw, pitch) {
    const a = Math.cos(pitch), b = Math.sin(pitch);
    const c = Math.cos(yaw), d = Math.sin(yaw);
    return [c, d * b, a * d, 0, a, -b, -d, c * b, a * c];
  }

  function applyBasis(R, x, y, z, out) {
    out[0] = R[0] * x + R[1] * y + R[2] * z;
    out[1] = R[3] * x + R[4] * y + R[5] * z;
    out[2] = R[6] * x + R[7] * y + R[8] * z;
  }

  function applyBasisT(R, x, y, z, out) {
    out[0] = R[0] * x + R[3] * y + R[6] * z;
    out[1] = R[1] * x + R[4] * y + R[7] * z;
    out[2] = R[2] * x + R[5] * y + R[8] * z;
  }

  function quatFromYawPitch(yaw, pitch, out) {
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2);
    const cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2);
    out[0] = cy * sx;
    out[1] = sy * cx;
    out[2] = -sy * sx;
    out[3] = cy * cx;
    return out;
  }

  function quatFromZTo(dx, dy, dz, out) {
    let r = dz + 1;
    let x, y, z, w;
    if (r < 1e-6) {
      x = 0; y = -1; z = 0; w = 0;
    } else {
      x = -dy; y = dx; z = 0; w = r;
    }
    const len = Math.hypot(x, y, z, w) || 1;
    out[0] = x / len;
    out[1] = y / len;
    out[2] = z / len;
    out[3] = w / len;
    return out;
  }

  function quatSlerp(a, b, t, out) {
    if (t <= 0) { out[0] = a[0]; out[1] = a[1]; out[2] = a[2]; out[3] = a[3]; return out; }
    if (t >= 1) { out[0] = b[0]; out[1] = b[1]; out[2] = b[2]; out[3] = b[3]; return out; }
    const ax = a[0], ay = a[1], az = a[2], aw = a[3];
    let bx = b[0], by = b[1], bz = b[2], bw = b[3];
    let cosHalf = aw * bw + ax * bx + ay * by + az * bz;
    if (cosHalf < 0) { cosHalf = -cosHalf; bx = -bx; by = -by; bz = -bz; bw = -bw; }
    if (cosHalf >= 1) { out[0] = ax; out[1] = ay; out[2] = az; out[3] = aw; return out; }
    const sqrSin = 1 - cosHalf * cosHalf;
    if (sqrSin <= Number.EPSILON) {
      const s = 1 - t;
      out[0] = s * ax + t * bx;
      out[1] = s * ay + t * by;
      out[2] = s * az + t * bz;
      out[3] = s * aw + t * bw;
      const len = Math.hypot(out[0], out[1], out[2], out[3]) || 1;
      out[0] /= len; out[1] /= len; out[2] /= len; out[3] /= len;
      return out;
    }
    const sinHalf = Math.sqrt(sqrSin);
    const half = Math.atan2(sinHalf, cosHalf);
    const ra = Math.sin((1 - t) * half) / sinHalf;
    const rb = Math.sin(t * half) / sinHalf;
    out[0] = ax * ra + bx * rb;
    out[1] = ay * ra + by * rb;
    out[2] = az * ra + bz * rb;
    out[3] = aw * ra + bw * rb;
    return out;
  }

  function compose(out, px, py, pz, q, sx, sy, sz) {
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    out[0] = (1 - (yy + zz)) * sx;
    out[1] = (xy + wz) * sx;
    out[2] = (xz - wy) * sx;
    out[3] = 0;
    out[4] = (xy - wz) * sy;
    out[5] = (1 - (xx + zz)) * sy;
    out[6] = (yz + wx) * sy;
    out[7] = 0;
    out[8] = (xz + wy) * sz;
    out[9] = (yz - wx) * sz;
    out[10] = (1 - (xx + yy)) * sz;
    out[11] = 0;
    out[12] = px;
    out[13] = py;
    out[14] = pz;
    out[15] = 1;
    return out;
  }

  function quatAxes(q, right, up, normal) {
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    right[0] = 1 - (yy + zz);
    right[1] = xy + wz;
    right[2] = xz - wy;
    up[0] = xy - wz;
    up[1] = 1 - (xx + zz);
    up[2] = yz + wx;
    normal[0] = xz + wy;
    normal[1] = yz - wx;
    normal[2] = 1 - (xx + yy);
  }

  function buildSphere(widthSeg, heightSeg) {
    const pos = [];
    const grid = [];
    let index = 0;
    for (let iy = 0; iy <= heightSeg; iy++) {
      const row = [];
      const v = iy / heightSeg;
      const theta = v * Math.PI;
      for (let ix = 0; ix <= widthSeg; ix++) {
        const u = ix / widthSeg;
        const phi = u * Math.PI * 2;
        pos.push(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
        row.push(index++);
      }
      grid.push(row);
    }
    const tris = [];
    for (let iy = 0; iy < heightSeg; iy++) {
      for (let ix = 0; ix < widthSeg; ix++) {
        const a = grid[iy][ix + 1], b = grid[iy][ix], c = grid[iy + 1][ix], d = grid[iy + 1][ix + 1];
        if (iy !== 0) tris.push(a, b, d);
        if (iy !== heightSeg - 1) tris.push(b, c, d);
      }
    }
    const edges = [];
    const edgeSet = new Set();
    const addEdge = (a, b) => {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const key = `${lo}:${hi}`;
      if (edgeSet.has(key)) return;
      edgeSet.add(key);
      edges.push(a, b);
    };
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i], b = tris[i + 1], c = tris[i + 2];
      addEdge(a, b);
      addEdge(b, c);
      addEdge(c, a);
    }
    return {
      positions: new Float32Array(pos),
      tris: new Uint16Array(tris),
      edges: new Uint16Array(edges)
    };
  }

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function link(gl, vertSrc, fragSrc) {
    const v = compile(gl, gl.VERTEX_SHADER, vertSrc);
    const f = compile(gl, gl.FRAGMENT_SHADER, fragSrc);
    if (!v || !f) return null;
    const p = gl.createProgram();
    if (!p) return null;
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    gl.deleteShader(v);
    gl.deleteShader(f);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      gl.deleteProgram(p);
      return null;
    }
    return p;
  }

  const branches = clamp(Math.round(preset.branches), 1, MAX_BRANCHES);
  const coreColor = preset.core.coreColor ?? '#7ab8ffff';
  const lineColor = preset.core.lineColor ?? '#4a6a9959';
  const coreAlpha = parseColor(coreColor, [0.48, 0.72, 1, 1])[3];
  const lineAlpha = parseColor(lineColor, [0.29, 0.42, 0.6, 0.35])[3];
  const spinSign = preset.direction === 'clockwise' ? -1 : 1;

  const live = {
    count: branches,
    radius: RADIUS,
    depthRand: clamp(preset.scatter / 100, 0, 1),
    itemSize: RADIUS * clamp(preset.size / 100, 0.01, 2),
    coreColor: coreColor,
    coreSize: RADIUS * clamp((preset.core.coreSize ?? 16) / 100, 0, 1),
    coreGlow: preset.core.coreGlow ?? coreAlpha,
    haloColor: preset.core.haloColor ?? coreColor,
    lineColor: lineColor,
    lineOpacity: lineAlpha,
    rounded: clamp(preset.rounded / 100, 0, 1),
    spin: (BASE_SPIN * preset.speed * spinSign) / 50,
    force: clamp(preset.hover / 100, 0, 3),
    hoverDist: RADIUS * clamp((preset.hover / 100) * 0.35, 0, 3),
    scale: clamp(preset.scale / 100, 0.2, 4),
    minZoom: MIN_DIST,
    maxZoom: MAX_DIST,
    zoomGain: ZOOM_GAIN,
    orbitSpeed: ORBIT_SPEED,
    orbitDamping: ORBIT_DAMPING,
    orbitLimit: ORBIT_LIMIT
  };

  const attrs = {
    antialias: true,
    alpha: true,
    premultipliedAlpha: true,
    depth: true,
    powerPreference: 'high-performance'
  };
  const gl = canvas.getContext('webgl2', attrs) ||
             canvas.getContext('webgl', attrs) ||
             canvas.getContext('experimental-webgl', attrs);
  if (!gl) return;

  const isGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic') ||
                gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');

  const quadProg = link(gl, QUAD_VERT, QUAD_FRAG);
  const solidProg = link(gl, SOLID_VERT, SOLID_FRAG);
  const stringProg = link(gl, STRING_VERT, STRING_FRAG);
  if (!quadProg || !solidProg || !stringProg) return;

  const qLoc = {
    aCorner: gl.getAttribLocation(quadProg, 'aCorner'),
    uMVP: gl.getUniformLocation(quadProg, 'uMVP'),
    uMap: gl.getUniformLocation(quadProg, 'uMap'),
    uHasTex: gl.getUniformLocation(quadProg, 'uHasTex'),
    uHalf: gl.getUniformLocation(quadProg, 'uHalf'),
    uRadius: gl.getUniformLocation(quadProg, 'uRadius'),
    uAA: gl.getUniformLocation(quadProg, 'uAA'),
    uOpacity: gl.getUniformLocation(quadProg, 'uOpacity'),
    uDim: gl.getUniformLocation(quadProg, 'uDim'),
    uPlaceholder: gl.getUniformLocation(quadProg, 'uPlaceholder')
  };
  const sLoc = {
    aPos: gl.getAttribLocation(solidProg, 'aPos'),
    uMVP: gl.getUniformLocation(solidProg, 'uMVP'),
    uScale: gl.getUniformLocation(solidProg, 'uScale'),
    uColor: gl.getUniformLocation(solidProg, 'uColor'),
    uLit: gl.getUniformLocation(solidProg, 'uLit'),
    uTime: gl.getUniformLocation(solidProg, 'uTime'),
    uGlass: gl.getUniformLocation(solidProg, 'uGlass')
  };
  const stringLoc = {
    aPos: gl.getAttribLocation(stringProg, 'aPos'),
    aT: gl.getAttribLocation(stringProg, 'aT'),
    uMVP: gl.getUniformLocation(stringProg, 'uMVP'),
    uColor: gl.getUniformLocation(stringProg, 'uColor')
  };

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -0.5, -0.5, 0.5, -0.5, 0.5, 0.5,
    -0.5, -0.5, 0.5, 0.5, -0.5, 0.5
  ]), gl.STATIC_DRAW);

  const ball = buildSphere(SPHERE_W, SPHERE_H);
  const ballBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ballBuf);
  gl.bufferData(gl.ARRAY_BUFFER, ball.positions, gl.STATIC_DRAW);
  const ballTri = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ballTri);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ball.tris, gl.STATIC_DRAW);
  const ballEdge = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ballEdge);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ball.edges, gl.STATIC_DRAW);

  const lineBuf = gl.createBuffer();
  let lineData = new Float32Array(0);
  const ensureLines = (n) => {
    if (lineData.length === n * 8) return;
    lineData = new Float32Array(n * 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, lineData, gl.DYNAMIC_DRAW);
  };

  const white = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, white);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const isPOT = (v) => (v & (v - 1)) === 0 && v > 0;

  const upload = (img) => {
    try {
      const tex = gl.createTexture();
      if (!tex) return null;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, isGL2 ? gl.SRGB8_ALPHA8 : gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      const w = img.naturalWidth || img.width || 1;
      const h = img.naturalHeight || img.height || 1;
      const mip = isGL2 || (isPOT(w) && isPOT(h));
      if (mip) {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
        if (aniso) {
          const max = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
          gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, max || 1));
        }
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      }
      return tex;
    } catch (_) {
      return null;
    }
  };

  canvas.dataset.posterCount = String(items.length);
  canvas.dataset.loadedPosters = '0';
  canvas.dataset.failedPosters = '0';
  canvas.dataset.uploadedPosters = '0';
  let loadedPosters = 0, failedPosters = 0;
  const loadedMedia = items.map((it, i) => {
    const itemObj = { image: null, aspect: 0.67, texture: null };
    const img = new Image();
    // file:// images have opaque origins: even a neighbouring JPEG cannot be
    // used as a WebGL texture. A classic script embeds origin-clean data URLs.
    const embedded = window.KinoDropSpherePosters?.[it.image];
    const textureSource = embedded || it.image;
    if (!embedded && location.protocol !== 'file:') img.crossOrigin = 'anonymous';
    img.onload = () => {
      itemObj.image = img;
      itemObj.aspect = (img.naturalWidth || 1) / Math.max(1, img.naturalHeight || 1);
      canvas.dataset.loadedPosters = String(++loadedPosters);
    };
    img.onerror = () => {
      canvas.dataset.failedPosters = String(++failedPosters);
      const fallback = createPosterFallback(it.title, i);
      itemObj.image = fallback;
      itemObj.aspect = fallback.width / fallback.height;
    };
    img.src = textureSource;
    return itemObj;
  });

  let vw = 1, vh = 1;
  const resize = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    vw = Math.max(1, Math.round(w * dpr));
    vh = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== vw) canvas.width = vw;
    if (canvas.height !== vh) canvas.height = vh;
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  const pointer = {
    nx: 0,
    ny: 0,
    inside: false,
    dragging: false,
    lastX: 0,
    lastY: 0,
    downX: 0,
    downY: 0,
    downAt: 0
  };

  const orbit = {
    yaw: 0,
    pitch: 0,
    yawVel: 0,
    pitchVel: 0,
    spin: 0,
    zoom: clamp(live.radius * REST_DIST_MUL, live.minZoom, live.maxZoom),
    zoomTarget: 0
  };
  orbit.zoomTarget = orbit.zoom;
  let camDist = orbit.zoom / live.scale;

  const nodes = [];
  const makeNode = () => ({
    ox: 0, oy: 0, oz: 0,
    vx: 0, vy: 0, vz: 0,
    px: 0, py: 0, pz: 0,
    q: [0, 0, 0, 1],
    hx: 0, hy: 0
  });

  const setNdc = (e) => {
    const r = host.getBoundingClientRect();
    pointer.nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    pointer.ny = -((e.clientY - r.top) / Math.max(1, r.height)) * 2 + 1;
  };

  const rayO = [0, 0, 0];
  const rayD = [0, 0, -1];
  const rayOL = [0, 0, 0];
  const rayDL = [0, 0, -1];
  const tmpA = [0, 0, 0];
  const axR = [0, 0, 0];
  const axU = [0, 0, 0];
  const axN = [0, 0, 0];

  const buildRay = (camZ, fovRad, aspect) => {
    const th = Math.tan(fovRad / 2);
    const dx = pointer.nx * th * aspect;
    const dy = pointer.ny * th;
    const dz = -1;
    const len = Math.hypot(dx, dy, dz) || 1;
    rayO[0] = 0; rayO[1] = 0; rayO[2] = camZ;
    rayD[0] = dx / len; rayD[1] = dy / len; rayD[2] = dz / len;
  };

  const hitTest = (R) => {
    applyBasisT(R, rayO[0], rayO[1], rayO[2], rayOL);
    applyBasisT(R, rayD[0], rayD[1], rayD[2], rayDL);
    let best = -1;
    let bestT = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      quatAxes(nd.q, axR, axU, axN);
      const denom = rayDL[0] * axN[0] + rayDL[1] * axN[1] + rayDL[2] * axN[2];
      if (Math.abs(denom) < 1e-8) continue;
      const ox = nd.px - rayOL[0];
      const oy = nd.py - rayOL[1];
      const oz = nd.pz - rayOL[2];
      const t = (ox * axN[0] + oy * axN[1] + oz * axN[2]) / denom;
      if (t <= 0 || t >= bestT) continue;
      const hx = rayOL[0] + rayDL[0] * t - nd.px;
      const hy = rayOL[1] + rayDL[1] * t - nd.py;
      const hz = rayOL[2] + rayDL[2] * t - nd.pz;
      const u = hx * axR[0] + hy * axR[1] + hz * axR[2];
      const v = hx * axU[0] + hy * axU[1] + hz * axU[2];
      if (Math.abs(u) > nd.hx || Math.abs(v) > nd.hy) continue;
      bestT = t;
      best = i;
    }
    return best;
  };

  let frameBasis = rigBasis(0, 0);

  const onPointerDown = (e) => {
    setNdc(e);
    pointer.inside = true;
    pointer.dragging = true;
    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;
    pointer.downX = e.clientX;
    pointer.downY = e.clientY;
    pointer.downAt = performance.now();
    orbit.yawVel = 0;
    orbit.pitchVel = 0;
    canvas.style.cursor = 'grabbing';
  };

  const onPointerMove = (e) => {
    const r = host.getBoundingClientRect();
    const inBox = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    pointer.inside = inBox || pointer.dragging;
    if (pointer.inside) setNdc(e);

    if (!pointer.dragging) {
      if (inBox) {
        buildRay(camDist, (FOV * Math.PI) / 180, vw / vh);
        const idx = hitTest(frameBasis);
        canvas.style.cursor = idx >= 0 ? 'pointer' : 'grab';
      }
      return;
    }

    const dx = e.clientX - pointer.lastX;
    const dy = e.clientY - pointer.lastY;
    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;

    const L = live;
    orbit.yaw += (dx * L.orbitSpeed * Math.PI) / 180;
    orbit.pitch += (dy * L.orbitSpeed * Math.PI) / 180;
    const lim = (L.orbitLimit * Math.PI) / 180;
    orbit.pitch = clamp(orbit.pitch, -lim, lim);
    orbit.yawVel = dx * L.orbitSpeed * 60;
    orbit.pitchVel = dy * L.orbitSpeed * 60;
  };

  const release = (e) => {
    if (!pointer.dragging) return;
    pointer.dragging = false;
    canvas.style.cursor = 'grab';

    const dt = performance.now() - pointer.downAt;
    const dist = Math.abs(e.clientX - pointer.downX) + Math.abs(e.clientY - pointer.downY);

    if (dist <= CLICK_SLOP_PX && dt <= CLICK_MS) {
      orbit.yawVel = 0;
      orbit.pitchVel = 0;
      setNdc(e);
      buildRay(camDist, (FOV * Math.PI) / 180, vw / vh);
      const idx = hitTest(frameBasis);
      if (idx >= 0) {
        const item = items[idx % items.length];
        if (item && item.link) {
          if (item.link.startsWith('#')) {
            const targetSection = document.querySelector(item.link);
            if (targetSection) {
              targetSection.scrollIntoView({ behavior: reduceMotion.matches ? 'instant' : 'smooth' });
            }
          } else {
            window.open(item.link, '_blank', 'noopener,noreferrer');
          }
        }
      }
    }
  };

  const onLeave = () => {
    if (!pointer.dragging) pointer.inside = false;
  };

  canvas.style.cursor = 'grab';
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerleave', onLeave);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  const proj = mat4();
  const view = mat4();
  const viewProj = mat4();
  const model = mat4();
  const mvp = mat4();
  const qRig = [0, 0, 0, 1];
  const qCamLocal = [0, 0, 0, 1];
  const qRadial = [0, 0, 0, 1];
  const forwardLocal = [0, 0, -1];
  const placeholderRGB = parseColor(PLACEHOLDER, [0, 0, 0, 1]);
  const order = [];

  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.DEPTH_TEST);

  let prevTime = performance.now();
  let introGather = 0;

  const frame = () => {
    requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(0.05, (now - prevTime) / 1000);
    prevTime = now;

    const L = live;
    const gatherTarget = clamp(Number(window.__kinodropIntroProgress) || 0, 0, 1);
    introGather += (gatherTarget - introGather) * (1 - Math.exp(-8.2 * dt));
    const gather = introGather * introGather * (3 - 2 * introGather);
    const compactHero = window.innerWidth < 760;
    L.radius = lerp(18.2, 11.7, gather);
    L.itemSize = lerp(6.6, 6.8, gather);
    L.coreSize = lerp(compactHero ? 3.75 : 3.25, compactHero ? 3.35 : 3.0, gather);
    L.hoverDist = L.radius * clamp((preset.hover / 100) * 0.35, 0, 3);
    if (!pointer.dragging) orbit.zoomTarget = lerp(42, 37, gather);
    const n = Math.max(0, L.count | 0);

    while (nodes.length < n) nodes.push(makeNode());
    if (nodes.length > n) nodes.length = n;
    ensureLines(n);

    gl.viewport(0, 0, vw, vh);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const lo = Math.min(L.minZoom, L.maxZoom);
    const hi = Math.max(L.minZoom, L.maxZoom);
    orbit.zoomTarget = clamp(orbit.zoomTarget, lo, hi);
    orbit.zoom += (orbit.zoomTarget - orbit.zoom) * (1 - Math.exp(-ZOOM_RATE * dt));

    camDist = orbit.zoom / Math.max(0.001, L.scale);

    const fovRad = (FOV * Math.PI) / 180;
    const aspect = vw / vh;
    perspective(proj, fovRad, aspect);

    if (!pointer.dragging) {
      const keep = L.orbitDamping <= 0 ? 0 : Math.exp((-6 / Math.max(0.001, L.orbitDamping)) * dt);
      orbit.yaw += ((orbit.yawVel * dt * Math.PI) / 180) * keep;
      orbit.pitch += ((orbit.pitchVel * dt * Math.PI) / 180) * keep;
      orbit.yawVel *= keep;
      orbit.pitchVel *= keep;
      const lim = (L.orbitLimit * Math.PI) / 180;
      orbit.pitch = clamp(orbit.pitch, -lim, lim);
    }
    orbit.spin += L.spin * dt;
    if (orbit.spin > Math.PI * 2) orbit.spin -= Math.PI * 2;

    const yaw = orbit.spin + orbit.yaw;
    const pitch = orbit.pitch;
    rigView(view, yaw, pitch, camDist);
    mul(viewProj, proj, view);

    const R = rigBasis(yaw, pitch);
    frameBasis = R;
    quatFromYawPitch(yaw, pitch, qRig);

    qCamLocal[0] = -qRig[0];
    qCamLocal[1] = -qRig[1];
    qCamLocal[2] = -qRig[2];
    qCamLocal[3] = qRig[3];

    applyBasisT(R, 0, 0, -1, forwardLocal);

    const coreR = Math.max(0.001, L.coreSize);

    // Draw central core
    gl.useProgram(solidProg);
    gl.uniformMatrix4fv(sLoc.uMVP, false, viewProj);
    gl.bindBuffer(gl.ARRAY_BUFFER, ballBuf);
    gl.enableVertexAttribArray(sLoc.aPos);
    gl.vertexAttribPointer(sLoc.aPos, 3, gl.FLOAT, false, 0, 0);

    if (L.coreSize > 0.001) {
      const c = parseColor(L.coreColor, [0.06, 0.08, 0.13, 1]);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.depthMask(true);
      gl.uniform1f(sLoc.uScale, coreR);
      gl.uniform1f(sLoc.uLit, 1);
      gl.uniform1f(sLoc.uTime, now / 1000);
      gl.uniform1f(sLoc.uGlass, 1);
      gl.uniform4f(sLoc.uColor, c[0], c[1], c[2], 1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ballTri);
      gl.drawElements(gl.TRIANGLES, ball.tris.length, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.CULL_FACE);
    }
    gl.disableVertexAttribArray(sLoc.aPos);

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const drawHalo = () => {
      if (L.coreGlow <= 0.002) return;
      const c = parseColor(L.haloColor, [0.51, 0.6, 0.93, 1]);
      gl.useProgram(solidProg);
      gl.uniformMatrix4fv(sLoc.uMVP, false, viewProj);
      gl.bindBuffer(gl.ARRAY_BUFFER, ballBuf);
      gl.enableVertexAttribArray(sLoc.aPos);
      gl.vertexAttribPointer(sLoc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(sLoc.uScale, coreR * 1.12);
      gl.uniform1f(sLoc.uLit, 0);
      gl.uniform1f(sLoc.uTime, now / 1000);
      gl.uniform1f(sLoc.uGlass, 2);
      gl.uniform4f(sLoc.uColor, c[0], c[1], c[2], 0.47);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ballTri);
      gl.drawElements(gl.TRIANGLES, ball.tris.length, gl.UNSIGNED_SHORT, 0);
      gl.uniform1f(sLoc.uScale, coreR * 1.48);
      gl.uniform4f(sLoc.uColor, c[0], c[1], c[2], L.coreGlow);
      gl.drawElements(gl.TRIANGLES, ball.tris.length, gl.UNSIGNED_SHORT, 0);
      gl.disableVertexAttribArray(sLoc.aPos);
    };

    if (!n) {
      drawHalo();
      return;
    }

    const hovering = pointer.inside && L.force > 0 && L.hoverDist > 0;
    if (hovering) buildRay(camDist, fovRad, aspect);

    const worldPerPixel = (2 * Math.tan(fovRad / 2)) / vh;

    for (let i = 0; i < n; i++) {
      const nd = nodes[i];
      const y = 1 - (2 * (i + 0.5)) / n;
      const rr = Math.sqrt(Math.max(0, 1 - y * y));
      const th = GOLDEN_ANGLE * i;
      const jitter = 1 + (hash01(i) - 0.5) * L.depthRand;
      const Rr = L.radius * jitter;
      const bx = Math.cos(th) * rr * Rr;
      const by = y * Rr;
      const bz = Math.sin(th) * rr * Rr;

      let capture = 0;
      let tx = 0, ty = 0, tz = 0;
      if (hovering) {
        applyBasis(R, bx, by, bz, tmpA);
        const wx = tmpA[0], wy = tmpA[1], wz = tmpA[2];
        const t = Math.max(0, (wx - rayO[0]) * rayD[0] + (wy - rayO[1]) * rayD[1] + (wz - rayO[2]) * rayD[2]);
        const cx = rayO[0] + rayD[0] * t;
        const cy = rayO[1] + rayD[1] * t;
        const cz = rayO[2] + rayD[2] * t;
        const d = Math.hypot(cx - wx, cy - wy, cz - wz);
        if (d < L.hoverDist) {
          const u = 1 - d / L.hoverDist;
          capture = u * u * (3 - 2 * u);
          applyBasisT(R, cx - wx, cy - wy, cz - wz, tmpA);
          const k = capture * L.force;
          tx = tmpA[0] * k; ty = tmpA[1] * k; tz = tmpA[2] * k;
          const pop = -k * L.radius * 0.12;
          tx += forwardLocal[0] * pop;
          ty += forwardLocal[1] * pop;
          tz += forwardLocal[2] * pop;
        }
      }

      const damp = 2 + DAMPING * 16;
      nd.vx += (tx - nd.ox) * SPRING_STIFFNESS * dt;
      nd.vy += (ty - nd.oy) * SPRING_STIFFNESS * dt;
      nd.vz += (tz - nd.oz) * SPRING_STIFFNESS * dt;
      const decay = Math.exp(-damp * dt);
      nd.vx *= decay; nd.vy *= decay; nd.vz *= decay;
      nd.ox += nd.vx * dt; nd.oy += nd.vy * dt; nd.oz += nd.vz * dt;

      const px = bx + nd.ox;
      const py = by + nd.oy;
      const pz = bz + nd.oz;
      nd.px = px; nd.py = py; nd.pz = pz;

      const radLen = Math.hypot(px, py, pz) || 1;
      quatFromZTo(px / radLen, py / radLen, pz / radLen, qRadial);
      quatSlerp(qRadial, qCamLocal, BILLBOARD_BLEND, nd.q);

      const m = loadedMedia[i % loadedMedia.length];
      const aspectI = m?.aspect || 0.67;
      const s = L.itemSize * (1 + HOVER_POP * capture);
      nd.hx = (s * aspectI) / 2;
      nd.hy = s / 2;

      order[i] = i;
    }
    order.length = n;

    const depthOf = (nd) => R[6] * nd.px + R[7] * nd.py + R[8] * nd.pz;
    order.sort((a, b) => depthOf(nodes[a]) - depthOf(nodes[b]));

    let split = 0;
    while (split < n && depthOf(nodes[order[split]]) < 0) split++;

    for (let o = 0; o < n; o++) {
      const nd = nodes[order[o]];
      const len = Math.hypot(nd.px, nd.py, nd.pz) || 1;
      const k = coreR / len;
      lineData[o * 8 + 0] = nd.px * k;
      lineData[o * 8 + 1] = nd.py * k;
      lineData[o * 8 + 2] = nd.pz * k;
      lineData[o * 8 + 3] = 0;
      lineData[o * 8 + 4] = nd.px;
      lineData[o * 8 + 5] = nd.py;
      lineData[o * 8 + 6] = nd.pz;
      lineData[o * 8 + 7] = 1;
    }
    if (L.lineOpacity > 0.002) {
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineData);
    }

    const drawStrings = (from, count, opacity) => {
      if (count <= 0 || L.lineOpacity <= 0.002) return;
      const c = parseColor(L.lineColor, [0.29, 0.42, 0.6, 1]);
      gl.useProgram(stringProg);
      gl.uniformMatrix4fv(stringLoc.uMVP, false, viewProj);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.enableVertexAttribArray(stringLoc.aPos);
      gl.enableVertexAttribArray(stringLoc.aT);
      gl.vertexAttribPointer(stringLoc.aPos, 3, gl.FLOAT, false, 16, 0);
      gl.vertexAttribPointer(stringLoc.aT, 1, gl.FLOAT, false, 16, 12);
      gl.uniform4f(stringLoc.uColor, c[0], c[1], c[2], L.lineOpacity * opacity);
      gl.drawArrays(gl.LINES, from * 2, count * 2);
      gl.disableVertexAttribArray(stringLoc.aPos);
      gl.disableVertexAttribArray(stringLoc.aT);
    };

    const beginQuads = () => {
      gl.useProgram(quadProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.enableVertexAttribArray(qLoc.aCorner);
      gl.vertexAttribPointer(qLoc.aCorner, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(qLoc.uMap, 0);
      gl.uniform3f(qLoc.uPlaceholder, placeholderRGB[0], placeholderRGB[1], placeholderRGB[2]);
      gl.uniform1f(qLoc.uOpacity, 1);
      gl.activeTexture(gl.TEXTURE0);
    };

    const drawQuads = (from, to) => {
      for (let o = from; o < to; o++) {
        const i = order[o];
        const nd = nodes[i];
        const m = loadedMedia[i % loadedMedia.length];

        if (m && m.image && !m.texture && !m.failed) {
          m.texture = upload(m.image);
          if (m.texture) canvas.dataset.uploadedPosters = String(Number(canvas.dataset.uploadedPosters) + 1);
          if (!m.texture) {
            canvas.dataset.failedTextures = String(Number(canvas.dataset.failedTextures || 0) + 1);
            const fallback = createPosterFallback(items[i % items.length]?.title, i);
            m.image = fallback;
            m.aspect = fallback.width / fallback.height;
            m.texture = upload(fallback);
            if (!m.texture) {
              m.failed = true;
            }
          }
        }

        const aspectI = m?.aspect || 0.67;
        const hasTex = m && m.texture ? 1 : 0;
        gl.bindTexture(gl.TEXTURE_2D, hasTex ? m.texture : white);
        gl.uniform1f(qLoc.uHasTex, hasTex);

        if (hasTex) {
          gl.uniform2f(qLoc.uHalf, aspectI / 2, 0.5);
          gl.uniform1f(qLoc.uRadius, L.rounded * Math.min(aspectI / 2, 0.5));
        } else {
          gl.uniform2f(qLoc.uHalf, 0.5, 0.5);
          gl.uniform1f(qLoc.uRadius, L.rounded * 0.5);
        }

        const sy = nd.hy * 2;
        const sx = nd.hx * 2;
        compose(model, nd.px, nd.py, nd.pz, nd.q, sx, sy, 1);
        mul(mvp, viewProj, model);
        gl.uniformMatrix4fv(qLoc.uMVP, false, mvp);

        const depth = R[6] * nd.px + R[7] * nd.py + R[8] * nd.pz;
        const tt = clamp((depth + L.radius) / (2 * L.radius), 0, 1);
        gl.uniform1f(qLoc.uDim, DEPTH_FLOOR + (1 - DEPTH_FLOOR) * tt);

        const dist = Math.max(0.001, camDist - depth);
        gl.uniform1f(qLoc.uAA, (worldPerPixel * dist) / Math.max(1e-4, sy));

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    };

    drawStrings(0, split, 0.6);
    beginQuads();
    drawQuads(0, split);
    gl.disableVertexAttribArray(qLoc.aCorner);

    drawHalo();

    drawStrings(split, n - split, 1);
    beginQuads();
    drawQuads(split, n);
    gl.disableVertexAttribArray(qLoc.aCorner);

    // On small screens the projected front cards can completely hide the lens.
    // Keep its center legible while leaving the orbit, strings and hit-testing intact.
    if (compactHero || gather > 0.35) {
      const c = parseColor(L.coreColor, [0.06, 0.08, 0.13, 1]);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(solidProg);
      gl.uniformMatrix4fv(sLoc.uMVP, false, viewProj);
      gl.bindBuffer(gl.ARRAY_BUFFER, ballBuf);
      gl.enableVertexAttribArray(sLoc.aPos);
      gl.vertexAttribPointer(sLoc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.uniform1f(sLoc.uScale, coreR);
      gl.uniform1f(sLoc.uLit, 1);
      gl.uniform1f(sLoc.uTime, now / 1000);
      gl.uniform1f(sLoc.uGlass, 1);
      gl.uniform4f(sLoc.uColor, c[0], c[1], c[2], 1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ballTri);
      gl.drawElements(gl.TRIANGLES, ball.tris.length, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.CULL_FACE);
      gl.disableVertexAttribArray(sLoc.aPos);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
    }
  };

  requestAnimationFrame(frame);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSphereGallery3D);
} else {
  initSphereGallery3D();
}

/* ========================================================================== 
   Editorial sections: quick reveals and lightweight interactions
   ========================================================================== */
document.documentElement.classList.add('motion-ready');

function initPageEntrance() {
  const body = document.body;
  const animate = window.anime?.animate;
  body.classList.remove('is-loading');

  if (reduceMotion.matches || !animate) {
    body.classList.add('page-ready');
    return;
  }

  const headerItems = [
    ...document.querySelectorAll('.header-left > *, .header-right > *')
  ];
  const introItems = [
    ...document.querySelectorAll('.intro-content > .eyebrow, .intro-content > h1, .intro-content > .intro-description, .intro-content > .intro-note')
  ];
  const introLinks = [...document.querySelectorAll('.intro-links > a')];
  const brandDots = [...document.querySelectorAll('.header-center .brand-mark i')];
  const brandWord = document.querySelector('.header-center .brand-word');
  const sphere = document.querySelector('.sphere-gallery-host');
  const sceneBottom = document.querySelector('.intro-bottom');

  animate(document.querySelector('.site-header'), {
    opacity: [0, 1],
    translateY: [-14, 0],
    duration: 620,
    ease: 'outCubic'
  });
  animate(headerItems, {
    opacity: [0, 1],
    translateY: [-8, 0],
    delay: (_element, index) => 180 + index * 55,
    duration: 440,
    ease: 'outCubic'
  });
  animate(brandDots, {
    opacity: [0, 1],
    scale: [0, 1],
    translateY: [-9, 0],
    delay: (_element, index) => 110 + index * 90,
    duration: 520,
    ease: 'outBack'
  });
  if (brandWord) {
    animate(brandWord, {
      opacity: [0, 1],
      translateX: [-10, 0],
      filter: ['blur(7px)', 'blur(0px)'],
      delay: 360,
      duration: 620,
      ease: 'outCubic'
    });
  }
  animate(introItems, {
    opacity: [0, 1],
    translateY: [24, 0],
    delay: (_element, index) => 320 + index * 95,
    duration: 700,
    ease: 'outCubic'
  });
  animate(introLinks, {
    opacity: [0, 1],
    translateY: [18, 0],
    delay: (_element, index) => 680 + index * 80,
    duration: 560,
    ease: 'outCubic'
  });
  if (sphere) {
    animate(sphere, {
      opacity: [0, 1],
      scale: [0.86, 1],
      rotate: [-2.5, 0],
      delay: 280,
      duration: 980,
      ease: 'outQuart'
    });
  }
  if (sceneBottom) {
    animate(sceneBottom, {
      opacity: [0, 1],
      translateY: [10, 0],
      delay: 900,
      duration: 500,
      ease: 'outCubic'
    });
  }

  body.classList.add('page-ready');
}

function revealEditorialSections() {
  const sections = [...document.querySelectorAll('.editorial-section')];
  if (!sections.length) return;

  if (reduceMotion.matches || !window.anime?.animate || !('IntersectionObserver' in window)) {
    document.querySelectorAll('[data-reveal]').forEach(element => {
      element.style.opacity = '1';
      element.style.transform = 'none';
    });
    return;
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const targets = [...entry.target.querySelectorAll('[data-reveal]')];
      window.anime.animate(targets, {
        opacity: [0, 1],
        translateY: [22, 0],
        delay: (_element, index) => index * 48,
        duration: 480,
        ease: 'outCubic'
      });
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

  sections.forEach(section => observer.observe(section));
}

function initRatingControl() {
  const scene = document.querySelector('.rating-scroll-scene');
  const scale = document.querySelector('#rating-scale');
  const output = document.querySelector('#rating-output');
  const hint = document.querySelector('#rating-hint');
  const spectrum = document.querySelector('.rating-spectrum i');
  const poster = document.querySelector('#rating-poster');
  const mediaLabel = document.querySelector('#rating-media-label');
  const title = document.querySelector('#rating-title');
  const meta = document.querySelector('#rating-meta');
  const average = document.querySelector('#rating-average');
  const stepLabels = [...document.querySelectorAll('[data-rating-step]')];
  const progressDots = [...document.querySelectorAll('.rating-panel-bottom > span i')];
  if (!scene || !scale || !output || !spectrum || !poster || !title || !average) return;

  const symbols = {
    blackhole: `<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="currentColor"><circle cx="32" cy="30" r="15" stroke-width="4"/><ellipse cx="32" cy="33" rx="27" ry="7" transform="rotate(-14 32 33)" stroke-width="4"/><path d="M12 41c12 8 32 6 42-3" stroke-width="2" opacity=".45"/></g></svg>`,
    dragon: `<svg viewBox="0 0 512 512" aria-hidden="true"><path fill="currentColor" d="M200.947 18.686c-6.98.087-14.64.774-22.85 1.9c27.57 20.468 51.098 45.25 67.594 70.527c1.66 0 3.312.012 4.958.047c18.066.39 35.487 2.906 53.217 7.2c-15.695-28.457-29.935-50.19-47.45-63.22c-13.817-10.278-30.063-16.168-52.52-16.454q-1.45-.02-2.948 0zm-91.66 22.96q-1.094-.002-2.195.022c-14.045.31-29.36 3.92-46.86 11.13c56.18 18.807 106.985 50.468 133.907 83.585c18.377-5.13 29.44-14.72 36.454-28.817C195.84 78.18 168.118 56.19 140.65 46.96c-10.168-3.418-20.433-5.306-31.363-5.315zm-.203 52.786c-39.42 6.758-74.73 31.854-87.822 74.19v322.345h212.73C100.352 442.58 61.19 206.49 187.115 230.104c5.838-14.164 9.92-28.027 11.018-41.465l18.627 1.522c-1.684 20.592-8.828 40.49-18.033 59.943c-.732 2.035-1.472 4.12-2.186 6.063c32.842 85.24 113.77 160.69 169.495 168.197c.915.033 1.905-.002 2.953-.09c17.016 1.035 35.86-4.222 52.21-22.304l7.984-8.83l-10.473-5.658c-6.507-3.515-14.29-7.094-18.167-10.925c-1.938-1.916-2.793-3.47-3.074-5.194c-.282-1.725-.13-4.227 2.23-8.578l10.673-19.656l-21.484 6.222c-6.304 1.825-17.305-3.032-23.224-10.71c-2.96-3.84-4.408-7.907-4.387-10.843c.02-2.938.72-5.125 4.747-8.05l19.453-14.125l-23.884-2.72c-9.974-1.137-16.37-6.658-19.17-12.294c-2.802-5.634-2.312-10.084 1.375-13.31l12.204-10.677l-15.358-5.205c-6.717-2.276-10.296-7.555-10.357-10.633c-.028-1.373.238-2.666 1.843-4.476c10.93-2.39 21.258-.45 28.088 6.374c6.154 6.146 8.35 15.128 6.977 24.832c8.55-2.254 16.985-1.616 24.112 2.494c9.34 5.387 14.647 15.692 15.67 27.965c15.212-10.132 32.152-12.725 45.262-5.164c15.467 8.92 21.36 29.513 16.805 51.75c23.992-33.355 34.588-75.717 5.617-120.43c-46.726-4.442-81.693-30.676-93.293-67.64c-5.026-16.016-21.284-28.67-42-37.904l-.08.217c-29.74-10.823-55.575-17.35-82.604-18.733l.08.155c-2.294-.093-4.56-.16-6.762-.172c-9.537 22.874-28.662 39.9-57.436 46.054l-5.906 1.262l-3.576-4.864c-14.216-19.33-41.23-40.452-74.002-58.074zm156.215 65.26c27.927-.073 44.874 11.617 42.09 44.45c-35.844 3.39-51.933-16.683-63.074-42.632c7.507-1.155 14.538-1.8 20.983-1.817zm48.407 66.363c3.708.07 7.14.994 10.014 2.812a35 35 0 0 0-4.16 3.543c-5.246 5.24-8.087 12.122-7.956 18.742c.183 9.322 5.27 17.184 12.68 22.56c-3.14 8.103-2.452 17.455 1.407 25.22c3.813 7.668 10.54 14.273 19.302 18.398c-1.445 3.366-2.375 6.862-2.4 10.33c-.062 8.407 3.38 16.042 8.273 22.39c6.792 8.81 16.862 15.936 28.026 17.91c-.183 2.18-.204 4.333.133 6.407c1.05 6.444 4.515 11.66 8.38 15.48c3.41 3.37 7.19 5.892 10.798 7.993c-6.345 4.792-12.414 7.056-18.618 7.79c-6.515-7.937-9.71-19.084-9.41-31.454c-11.767 6.177-24.21 7.156-34.12 1.44c-14.668-8.46-19.393-29.036-13.187-50.33c-11.336 2.77-22.13.92-29.187-6.132c-8.875-8.865-9.535-23.626-3.094-37.95c-3.676-.615-6.963-2.166-9.525-4.725c-8.808-8.798-5.773-26.09 6.776-38.626c7.843-7.835 17.546-11.957 25.87-11.8z"/></svg>`,
    hollow: `<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M18 5c-6 4-8 11-7 20 1 5 5 9 8 11v10c0 9 26 9 26 0V36c4-3 7-7 8-12 1-8-1-14-7-19 1 10-1 16-6 19-5-2-11-2-16 0-5-3-7-9-6-19Zm5 28c-6 0-6 12-1 13 5 1 6-13 1-13Zm18 0c-5 0-4 14 1 13 5-1 5-13-1-13Z"/></svg>`
  };

  const items = [
    {
      id: 'interstellar', type: 'ФИЛЬМ', title: 'Интерстеллар', meta: '2014 · Научная фантастика', average: 4.7,
      image: 'assets/home/interstellar-gargantua.jpg', position: 'center 38%', symbol: 'blackhole',
      alt: 'Гаргантюа — чёрная дыра из «Интерстеллара»', next: 'С точностью до 0,5'
    },
    {
      id: 'game-of-thrones', type: 'СЕРИАЛ', title: 'Игра престолов', meta: '2011–2019 · Фэнтези', average: 4.6,
      image: 'assets/home/thrones-dragon.jpg', position: '30% 45%', symbol: 'dragon',
      alt: 'Дракон Дрогон из «Игры престолов»', next: 'С точностью до 0,5'
    },
    {
      id: 'hollow-knight', type: 'ИГРА', title: 'Hollow Knight', meta: '2017 · Приключение', average: 4.8,
      image: 'assets/home/hollow-knight-scene.jpg', position: '30% center', symbol: 'hollow',
      alt: 'Рыцарь из Hollow Knight в подземном королевстве', next: 'С точностью до 0,5'
    }
  ];

  items.forEach(item => { const image = new Image(); image.src = item.image; });

  const buttons = [...scale.querySelectorAll('[data-rating-slot]')];
  let currentIndex = -1;
  let scrollFrame = 0;
  let scrollRating = -1;
  let pointerPreview = false;

  const storageKey = item => `kinodrop_rating_${item.id}`;
  const readRating = item => clamp(Math.round((Number(localStorage.getItem(storageKey(item))) || 0) * 2) / 2, 0, 5);
  const formatRating = value => Number(value).toFixed(Number(value) % 1 ? 1 : 0).replace('.', ',');
  const displayRating = item => readRating(item) || Math.round(item.average * 2) / 2;

  const renderSymbols = item => {
    scale.dataset.symbol = item.symbol;
    const panel = scale.closest('.rating-panel');
    if (panel) panel.dataset.symbol = item.symbol;
    buttons.forEach(button => {
      button.querySelector('.rating-glyph-base').innerHTML = symbols[item.symbol];
      button.querySelector('.rating-glyph-fill').innerHTML = symbols[item.symbol];
    });
  };

  const paintSymbols = (item, value = displayRating(item), animateSelection = false, mode = 'default') => {
    const saved = readRating(item);
    buttons.forEach(button => {
      const slot = Number(button.dataset.ratingSlot);
      const fill = clamp(value - (slot - 1), 0, 1);
      button.style.setProperty('--fill', `${fill * 100}%`);
      button.classList.toggle('active', Boolean(saved) && Math.ceil(saved) === slot && mode === 'default');
      button.setAttribute('aria-pressed', String(Boolean(saved) && Math.ceil(saved) === slot && mode === 'default'));
      button.setAttribute('aria-label', `Поставить от ${formatRating(slot - 0.5)} до ${slot} из 5 для «${item.title}»`);
    });
    output.value = `${formatRating(value)} / 5`;
    document.querySelector('.rating-panel-top > span').textContent =
      mode === 'scroll' ? 'Листайте для оценки' : mode === 'hover' ? 'Ваша оценка' : saved ? 'Ваша оценка' : 'Оценка';
    output.textContent = output.value;
    spectrum.style.width = `${(mode === 'default' ? saved || item.average : value) * 20}%`;

    if (animateSelection && !reduceMotion.matches && window.anime?.animate) {
      const activeButtons = buttons.filter(button => Number(button.dataset.ratingSlot) <= Math.ceil(value));
      window.anime.animate(activeButtons, {
        scale: [0.82, 1.12, 1],
        rotate: item.symbol === 'blackhole' ? [-12, 0] : [0, 0],
        translateY: item.symbol === 'dragon' ? [8, 0] : [0, 0],
        delay: (_element, index) => index * 58,
        duration: 460,
        ease: 'outBack'
      });
    }
  };

  const showItem = (nextIndex, animate = true) => {
    const boundedIndex = clamp(nextIndex, 0, items.length - 1);
    if (boundedIndex === currentIndex) return;
    const direction = currentIndex < 0 || boundedIndex > currentIndex ? 1 : -1;
    currentIndex = boundedIndex;
    const item = items[currentIndex];

    poster.src = item.image;
    poster.alt = item.alt;
    poster.style.objectPosition = item.position || 'center';
    mediaLabel.textContent = item.type;
    title.textContent = item.title;
    meta.textContent = item.meta;
    average.textContent = item.average.toFixed(1);
    average.setAttribute('aria-label', `Средняя оценка ${item.average.toFixed(1)} из 5`);
    scale.setAttribute('aria-label', `Оценить «${item.title}» от 0,5 до 5 с шагом 0,5`);
    if (hint) hint.textContent = item.next;
    stepLabels.forEach((label, index) => label.classList.toggle('active', index === currentIndex));
    progressDots.forEach((dot, index) => dot.classList.toggle('active', index === currentIndex));
    renderSymbols(item);
    paintSymbols(item, displayRating(item), animate);
    scrollRating = -1;

    if (animate && !reduceMotion.matches && window.anime?.animate) {
      window.anime.animate(poster, { opacity: [0.18, 1], scale: [1.075, 1], duration: 620, ease: 'outCubic' });
      window.anime.animate(document.querySelector('.rating-feature-copy'), { opacity: [0, 1], translateX: [direction * 22, 0], duration: 470, ease: 'outCubic' });
      window.anime.animate(average, { opacity: [0, 1], translateY: [-10, 0], duration: 410, ease: 'outCubic' });
      window.anime.animate(buttons, { opacity: [0, 1], scale: [0.88, 1], delay: (_element, index) => index * 45, duration: 390, ease: 'outCubic' });
    }
  };

  const updateFromScroll = () => {
    scrollFrame = 0;
    const rect = scene.getBoundingClientRect();
    const travel = Math.max(1, scene.offsetHeight - window.innerHeight);
    const progress = clamp(-rect.top / travel, 0, 1);
    const scaledProgress = progress * items.length;
    const nextIndex = Math.min(items.length - 1, Math.floor(scaledProgress));
    const itemProgress = nextIndex === items.length - 1 && progress === 1
      ? 1
      : clamp(scaledProgress - nextIndex, 0, 1);
    const nextScrollRating = clamp((Math.floor(itemProgress * 10) + 1) * 0.5, 0.5, 5);

    showItem(nextIndex, true);
    if (!pointerPreview && nextScrollRating !== scrollRating) {
      const item = items[currentIndex];
      scrollRating = nextScrollRating;
      paintSymbols(item, scrollRating, false, 'scroll');
      if (!reduceMotion.matches && window.anime?.animate) {
        const activeButton = buttons[Math.max(0, Math.ceil(scrollRating) - 1)];
        window.anime.animate(activeButton, {
          scale: [0.92, 1.08, 1],
          duration: 260,
          ease: 'outCubic'
        });
      }
    }
  };

  const requestScrollUpdate = () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(updateFromScroll);
  };

  const ratingFromPointer = (button, event) => {
    const slot = Number(button.dataset.ratingSlot);
    if (!event.clientX || event.detail === 0) return slot;
    const rect = button.getBoundingClientRect();
    return (slot - 1) + (event.clientX - rect.left < rect.width / 2 ? 0.5 : 1);
  };

  buttons.forEach(button => {
    button.addEventListener('pointerenter', () => { pointerPreview = true; });
    button.addEventListener('pointermove', event => {
      const item = items[currentIndex < 0 ? 0 : currentIndex];
      paintSymbols(item, ratingFromPointer(button, event), false, 'hover');
    });
    button.addEventListener('click', event => {
      const value = ratingFromPointer(button, event);
      const item = items[currentIndex < 0 ? 0 : currentIndex];
      localStorage.setItem(storageKey(item), String(value));
      paintSymbols(item, value, true);
      if (hint) hint.textContent = `Оценка «${item.title}» — ${formatRating(value)} из 5. Сохранено.`;
    });
  });

  scale.addEventListener('pointerleave', () => {
    pointerPreview = false;
    const item = items[currentIndex < 0 ? 0 : currentIndex];
    paintSymbols(item, scrollRating > 0 ? scrollRating : displayRating(item), false, scrollRating > 0 ? 'scroll' : 'default');
  });

  scale.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const item = items[currentIndex < 0 ? 0 : currentIndex];
    const direction = event.key === 'ArrowRight' ? 0.5 : -0.5;
    const value = clamp((readRating(item) || displayRating(item)) + direction, 0.5, 5);
    localStorage.setItem(storageKey(item), String(value));
    paintSymbols(item, value, true);
    if (hint) hint.textContent = `Оценка «${item.title}» — ${formatRating(value)} из 5. Сохранено.`;
  });

  window.addEventListener('scroll', requestScrollUpdate, { passive: true });
  window.addEventListener('resize', requestScrollUpdate);
  updateFromScroll();
}

function initReviewSaves() {
  document.querySelectorAll('.save-review').forEach((button, index) => {
    const key = `kinodrop_review_saved_${index}`;
    const apply = saved => {
      button.setAttribute('aria-pressed', String(saved));
      button.textContent = saved ? 'Сохранено' : 'Сохранить';
    };
    apply(localStorage.getItem(key) === 'true');
    button.addEventListener('click', () => {
      const saved = button.getAttribute('aria-pressed') !== 'true';
      localStorage.setItem(key, String(saved));
      apply(saved);
      if (!reduceMotion.matches && window.anime?.animate) {
        window.anime.animate(button, { scale: [0.92, 1], duration: 260, ease: 'outCubic' });
      }
    });
  });
}

function initNewsFilters() {
  const buttons = [...document.querySelectorAll('[data-news-filter]')];
  const cards = [...document.querySelectorAll('[data-news-type]')];
  if (!buttons.length || !cards.length) return;

  buttons.forEach(button => button.addEventListener('click', () => {
    const filter = button.dataset.newsFilter;
    buttons.forEach(candidate => {
      const active = candidate === button;
      candidate.classList.toggle('active', active);
      candidate.setAttribute('aria-pressed', String(active));
    });

    const visibleCards = [];
    cards.forEach(card => {
      const types = card.dataset.newsType.split(/\s+/);
      const visible = filter === 'all' || types.includes(filter);
      card.hidden = !visible;
      if (visible) visibleCards.push(card);
    });

    if (!reduceMotion.matches && window.anime?.animate) {
      window.anime.animate(visibleCards, {
        opacity: [0, 1],
        translateY: [12, 0],
        delay: (_element, index) => index * 42,
        duration: 360,
        ease: 'outCubic'
      });
    }
  }));
}

function initTierBoard() {
  const board = document.querySelector('#tier-board');
  const status = document.querySelector('#tier-status');
  if (!board || !status) return;

  const rows = [...board.querySelectorAll('.tier-row')];
  const zones = [...board.querySelectorAll('.tier-dropzone')];
  const posters = [...board.querySelectorAll('.tier-poster')];
  let draggedPoster = null;
  let selectedPoster = null;

  const describePoster = poster => poster?.getAttribute('aria-label') || 'Карточка';
  const setStatus = message => {
    status.textContent = message;
    if (!reduceMotion.matches && window.anime?.animate) {
      window.anime.animate(status, { opacity: [0.3, 1], duration: 260, ease: 'outCubic' });
    }
  };

  const captureState = () => Object.fromEntries(rows.map(row => [
    row.dataset.tier,
    [...row.querySelectorAll('.tier-poster')].map(poster => poster.dataset.tierId)
  ]));

  const saveState = (message = 'Тир-лист сохранён автоматически') => {
    localStorage.setItem('kinodrop_tier_state', JSON.stringify(captureState()));
    setStatus(message);
  };

  const animatePoster = poster => {
    if (!poster || reduceMotion.matches || !window.anime?.animate) return;
    window.anime.animate(poster, { opacity: [0.45, 1], scale: [0.88, 1], duration: 320, ease: 'outBack' });
  };

  const applyState = state => {
    const posterMap = new Map(posters.map(poster => [poster.dataset.tierId, poster]));
    Object.entries(state || {}).forEach(([tier, ids]) => {
      const zone = board.querySelector(`.tier-row[data-tier="${tier}"] .tier-dropzone`);
      if (!zone || !Array.isArray(ids)) return;
      ids.forEach(id => {
        const poster = posterMap.get(id);
        if (poster) zone.appendChild(poster);
      });
    });
  };

  try {
    const savedState = JSON.parse(localStorage.getItem('kinodrop_tier_state') || 'null');
    if (savedState) applyState(savedState);
  } catch (_) {
    localStorage.removeItem('kinodrop_tier_state');
  }

  posters.forEach(poster => {
    poster.addEventListener('dragstart', event => {
      draggedPoster = poster;
      selectedPoster?.classList.remove('selected');
      selectedPoster = null;
      poster.classList.add('dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', poster.dataset.tierId);
    });

    poster.addEventListener('dragend', () => {
      poster.classList.remove('dragging');
      zones.forEach(zone => zone.classList.remove('drag-over'));
      draggedPoster = null;
    });

    poster.addEventListener('click', event => {
      event.stopPropagation();
      const wasSelected = selectedPoster === poster;
      selectedPoster?.classList.remove('selected');
      selectedPoster = wasSelected ? null : poster;
      poster.classList.toggle('selected', !wasSelected);
      setStatus(wasSelected ? 'Выбор снят' : `${describePoster(poster)}: выберите новый уровень`);
    });
  });

  zones.forEach(zone => {
    zone.addEventListener('dragover', event => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      zone.classList.add('drag-over');
    });
    zone.addEventListener('dragleave', event => {
      if (!zone.contains(event.relatedTarget)) zone.classList.remove('drag-over');
    });
    zone.addEventListener('drop', event => {
      event.preventDefault();
      zone.classList.remove('drag-over');
      if (!draggedPoster) return;
      const siblings = [...zone.querySelectorAll('.tier-poster:not(.dragging)')];
      const before = siblings.find(poster => event.clientX < poster.getBoundingClientRect().left + poster.offsetWidth / 2);
      zone.insertBefore(draggedPoster, before || null);
      const tier = zone.closest('.tier-row')?.dataset.tier;
      animatePoster(draggedPoster);
      saveState(`${describePoster(draggedPoster)} перемещён в ${tier}`);
    });
  });

  rows.forEach(row => row.addEventListener('click', event => {
    if (!selectedPoster || event.target.closest('.tier-poster')) return;
    const zone = row.querySelector('.tier-dropzone');
    zone.appendChild(selectedPoster);
    const movedPoster = selectedPoster;
    selectedPoster.classList.remove('selected');
    selectedPoster = null;
    animatePoster(movedPoster);
    saveState(`${describePoster(movedPoster)} перемещён в ${row.dataset.tier}`);
  }));

}

initPageEntrance();
revealEditorialSections();
initRatingControl();
initReviewSaves();
initNewsFilters();
initTierBoard();


