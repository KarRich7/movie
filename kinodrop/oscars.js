const stage = document.querySelector('#oscar-stage');
const sticky = stage.querySelector('.stage-sticky');
const chapters = [...stage.querySelectorAll('[data-stage-chapter]')];
const canvas = document.querySelector('#oscar-canvas');
const controls = document.querySelector('#oscar-instructions');
const motionControl = document.querySelector('#oscar-motion-control');
const poster = document.querySelector('#oscar-poster');
const context = canvas.getContext('2d');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const motionKey = 'kinodrop:oscar-motion';
let pageMotion = false;
try { pageMotion = localStorage.getItem(motionKey) === 'on'; } catch { /* Storage is optional. */ }
const animationEnabled = () => !motion.matches || pageMotion;

const WIDTH = 360, HEIGHT = 440, COLUMNS = 8, FRAMES = 72;
const chaptersAt = [0, .17, .41, .67];
const dropDuration = 1120;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const figure = new Image(), base = new Image();
let ready = false, entrancePending = false, startedAt, pendingFrame = 0, currentChapter = 0, manualAngle = 0, pointer;

function scrollProgress() {
  const travel = stage.offsetHeight - sticky.offsetHeight;
  const stickyTop = Number.parseFloat(getComputedStyle(sticky).top) || 0;
  return travel > 0 ? clamp((stickyTop - stage.getBoundingClientRect().top) / travel, 0, 1) : 0;
}

function updateSize() {
  if (!ready) return;
  const ratio = Math.min(devicePixelRatio || 1, 1.6);
  const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function paint(angle, elevation) {
  const scale = Math.min(canvas.width / WIDTH, canvas.height / HEIGHT);
  const width = scale * WIDTH, height = scale * HEIGHT;
  const x = (canvas.width - width) / 2, y = (canvas.height - height) / 2;
  const index = Math.round(((angle % 360 + 360) % 360) / 360 * FRAMES) % FRAMES;
  const tileX = index % COLUMNS * WIDTH, tileY = Math.floor(index / COLUMNS) * HEIGHT;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(base, x, y, width, height);
  context.drawImage(figure, tileX, tileY, WIDTH, HEIGHT, x, y - elevation * height, width, height);
}

function requestRender() {
  if (!pendingFrame) pendingFrame = requestAnimationFrame(render);
}

function render(now) {
  pendingFrame = 0;
  const progress = animationEnabled() ? scrollProgress() : 0;
  const nextChapter = chaptersAt.filter(mark => progress >= mark).length - 1;
  if (nextChapter !== currentChapter) {
    chapters[currentChapter].dataset.active = 'false';
    chapters[nextChapter].dataset.active = 'true';
    motionControl.tabIndex = nextChapter === 0 ? 0 : -1;
    currentChapter = nextChapter;
  }
  stage.style.setProperty('--scroll-progress', progress.toFixed(4));
  stage.style.setProperty('--light-warmth', (.8 + Math.min(.2, progress / 2)).toFixed(3));

  if (!ready) return;
  if (entrancePending && !document.hidden) {
    entrancePending = false;
    if (animationEnabled() && progress < .08) startedAt = now;
  }
  const elapsed = startedAt === undefined ? dropDuration : now - startedAt;
  let elevation = 0, entranceAngle = 0;
  if (elapsed < 840) {
    const fall = clamp(elapsed / 840, 0, 1);
    elevation = 1.05 * (1 - fall ** 3);
    entranceAngle = 25 * (1 - fall) ** 2;
  } else if (elapsed < dropDuration) {
    elevation = .045 * Math.sin(Math.PI * (elapsed - 840) / (dropDuration - 840));
  }
  const angle = progress * -360 + manualAngle + entranceAngle;
  paint(angle, elevation);
  poster.hidden = true;
  canvas.dataset.elevation = elevation.toFixed(3);
  canvas.dataset.rotation = angle.toFixed(2);
  if (elapsed < dropDuration) requestRender();
}

function syncMotion() {
  const enabled = animationEnabled();
  stage.classList.toggle('is-scroll-story', enabled);
  controls.hidden = !ready || !enabled;
  motionControl.hidden = !ready || !motion.matches;
  motionControl.textContent = enabled ? 'Выключить анимацию' : 'Включить анимацию';
  if (!enabled) startedAt = undefined;
  requestRender();
}

motionControl.addEventListener('click', () => {
  pageMotion = !pageMotion;
  try { localStorage.setItem(motionKey, pageMotion ? 'on' : 'off'); } catch { /* Storage is optional. */ }
  if (pageMotion) entrancePending = true;
  syncMotion();
});
addEventListener('scroll', requestRender, {passive: true});
addEventListener('resize', () => { updateSize(); requestRender(); }, {passive: true});
motion.addEventListener('change', syncMotion);
syncMotion();

canvas.addEventListener('pointerdown', event => {
  if (!ready || pointer || event.button !== 0) return;
  pointer = {id: event.pointerId, x: event.clientX};
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add('is-dragging');
});
canvas.addEventListener('pointermove', event => {
  if (pointer?.id !== event.pointerId) return;
  manualAngle += (event.clientX - pointer.x) * .65;
  pointer.x = event.clientX;
  requestRender();
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(name, event => {
    if (pointer?.id !== event.pointerId) return;
    pointer = undefined;
    canvas.classList.remove('is-dragging');
  });
}
canvas.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.altKey || event.metaKey || event.ctrlKey) return;
  event.preventDefault();
  manualAngle += event.key === 'ArrowLeft' ? -10 : 10;
  requestRender();
});

async function loadFigure() {
  if (!context) return;
  figure.src = 'assets/oscar/oscar-turntable.webp';
  base.src = 'assets/oscar/oscar-pedestal.webp';
  try {
    await Promise.all([figure.decode(), base.decode()]);
  } catch {
    return;
  }
  ready = true;
  canvas.hidden = false;
  updateSize();
  entrancePending = true;
  syncMotion();
}
loadFigure();

const filter = document.querySelector('#oscar-nomination');
const cards = [...document.querySelectorAll('.winner-card')];
const status = document.querySelector('#collection-status');
const plural = new Intl.PluralRules('ru');
const nouns = {one: 'фильм', few: 'фильма', many: 'фильмов', other: 'фильма'};
filter.closest('label').hidden = false;
filter.addEventListener('change', () => {
  let count = 0;
  for (const card of cards) {
    card.hidden = filter.value !== 'all' && !card.dataset.category.split(' ').includes(filter.value);
    if (!card.hidden) count++;
  }
  status.textContent = `${count} ${nouns[plural.select(count)]}`;
});
