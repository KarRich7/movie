import { createOscarScene } from '../oscar-scene.js';
async function initialise() {
const canvas = document.querySelector('canvas'), scene = await createOscarScene(canvas, { exportMode: true });
scene.resize(1080, 1080); scene.setLighting(1); scene.render();
const save = (blob, name) => {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
};
document.querySelector('#atlas').onclick = async () => {
  const output = document.createElement('canvas'), frame = document.createElement('canvas');
  const cellWidth = 360, cellHeight = 440, columns = 8, frames = 72;
  const model = await createOscarScene(frame, {exportMode: true, transparent: true});
  model.resize(cellWidth,cellHeight);
  model.setLighting(.92);
  model.setParts({pedestal:false});
  output.width = cellWidth * columns;
  output.height = cellHeight * Math.ceil(frames / columns);
  const draw = output.getContext('2d');
  for (let index = 0; index < frames; index++) {
    model.setPose({scale:.88,yaw:index * 2 * Math.PI / frames});
    model.render();
    draw.drawImage(frame,index % columns * cellWidth,Math.floor(index / columns) * cellHeight);
  }
  output.toBlob(blob => save(blob,'oscar-turntable.webp'),'image/webp',.88);
  model.setParts({figure:false});
  model.setPose({scale:.88});
  model.render();
  frame.toBlob(blob => { save(blob,'oscar-pedestal.webp'); model.dispose(); },'image/webp',.92);
};
document.querySelector('#poster').onclick = () => {
  scene.setPose(); scene.setLighting(1); scene.render(); canvas.toBlob(blob => save(blob, 'oscar-sculpture-poster.png'));
};
document.querySelector('#record').onclick = () => {
  const status = document.querySelector('#status'), button = document.querySelector('#record'); button.disabled = true;
  const type = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
  const stream = canvas.captureStream(60), recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12000000 }), chunks = [];
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  recorder.onstop = () => {
    save(new Blob(chunks, { type }), type.includes('mp4') ? 'oscar-sculpture-film.mp4' : 'oscar-sculpture-film.webm');
    stream.getTracks().forEach(t => t.stop()); button.disabled = false; status.textContent = 'Видео готово';
  };
  recorder.start(); const start = performance.now();
  const render = now => {
    const t = (now - start) / 1000; let y = 0, yaw = 0;
    if (t < 1.2) { const p = t / 1.2; y = 4.6 * (1 - p * p * p); yaw = 1.15 * Math.pow(1 - p, 3); }
    else if (t < 1.55) y = .07 * Math.sin((t - 1.2) / .35 * Math.PI);
    else if (t > 2 && t < 7) yaw = -Math.PI * 2 * ((t - 2) / 5);
    else if (t >= 7) yaw = -Math.PI * 2;
    const warmth = Math.max(0, Math.min(1, (t - 1.75) / 2.1));
    scene.setLighting(warmth * warmth * (3 - 2 * warmth)); scene.setPose({ elevation: y, yaw }); scene.render();
    status.textContent = 'Рендер ' + Math.round(Math.min(t / 8, 1) * 100) + '%';
    if (t < 8) requestAnimationFrame(render); else { recorder.stop(); scene.setPose(); scene.setLighting(1); scene.render(); }
  };
  requestAnimationFrame(render);
};
document.querySelectorAll('button').forEach(button => button.disabled = false);
document.querySelector('#status').textContent = 'Сцена готова';
}
initialise().catch(error => { document.querySelector('#status').textContent = 'Не удалось загрузить модель'; console.error(error); });
