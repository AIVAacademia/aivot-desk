/* Ventana de la mascota: cuelga, se balancea, sigue el cursor y abre el panel con un clic. */
const bot = AIVOT.mount(document.getElementById('bot'));
const rig = document.getElementById('rig');
const badge = document.getElementById('badge');

// Balanceo (con JS para que también funcione con reloj controlado en la grabación del promo)
let swingAmp = 4;
let swingSpeed = 1;
function swing() {
  const t = Date.now() / 1000;
  // con música, AIVOT se mece al ritmo (~100 bpm)
  const a = bot.expr === 'music'
    ? Math.sin(t * Math.PI * 1.66) * 6
    : Math.sin(t * 1.7 * swingSpeed) * swingAmp + (bot.expr === 'alert' ? Math.sin(t * 22) * 3 : 0);
  rig.style.transform = `rotate(${a.toFixed(2)}deg)`;
  requestAnimationFrame(swing);
}
requestAnimationFrame(swing);

function fmt(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

let tipPending = false;
aivot.on('tick', ({ timer, expr, tip }) => {
  tipPending = !!tip;
  bot.setExpr(expr);
  swingAmp = expr === 'sleep' ? 1.5 : expr === 'focus' ? 2 : 4;
  swingSpeed = expr === 'sleep' ? 0.5 : 1;
  if (timer.mode === 'idle') {
    badge.className = 'hit';
  } else {
    badge.className = 'hit on' + (timer.mode === 'break' ? ' brk' : '');
    badge.textContent = (timer.paused ? '⏸ ' : '') + fmt(timer.paused ? timer.remaining : timer.endsAt - Date.now());
  }
});

// Reloj arriba de AIVOT (se puede apagar en Ajustes)
const clock = document.getElementById('clock');
let clockOn = false;
let h12 = true;
function drawClock() {
  if (!clockOn) return;
  const d = new Date();
  const mm = String(d.getMinutes()).padStart(2, '0');
  const h = d.getHours();
  clock.textContent = h12 ? `${h % 12 || 12}:${mm} ${h < 12 ? 'a. m.' : 'p. m.'}` : `${String(h).padStart(2, '0')}:${mm}`;
}
function applySettings(s) {
  clockOn = !!(s && s.settings && s.settings.notchClock);
  h12 = !(s && s.settings && s.settings.clockFormat === '24');
  document.body.classList.toggle('clock', clockOn);
  drawClock();
}
setInterval(drawClock, 1000);
aivot.on('state', applySettings);
aivot.invoke('state').then(applySettings);

aivot.on('cursor', ({ dx, dy }) => bot.look(dx, dy));

// Clic = abrir panel; arrastrar = mover; mantener presionado = hablarle; clic derecho = menú
let down = null;
let moved = false;
let holdTimer = null;
let talking = false;
let held = false;
for (const hit of [document.getElementById('bot'), clock]) {
hit.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  down = { x: e.screenX, y: e.screenY };
  moved = false;
  hit.setPointerCapture(e.pointerId);
  clearTimeout(holdTimer);
  held = false;
  if (hit.id === 'bot') holdTimer = setTimeout(async () => {
    if (!down || moved) return;
    held = true;
    const ok = await aivot.invoke('voice:start', 'mascot');
    if (down) talking = ok;
    else if (ok) aivot.invoke('voice:stop'); // ya lo soltaron mientras pedíamos el micrófono
  }, 450);
});
hit.addEventListener('pointermove', (e) => {
  if (!down) return;
  const dx = e.screenX - down.x;
  const dy = e.screenY - down.y;
  if (talking || (!moved && Math.hypot(dx, dy) < 5)) return;
  moved = true;
  clearTimeout(holdTimer);
  aivot.invoke('mascot:drag', { dx, dy });
  down = { x: e.screenX, y: e.screenY };
});
hit.addEventListener('pointerup', () => {
  clearTimeout(holdTimer);
  if (!down) return;
  if (talking) { talking = false; down = null; aivot.invoke('voice:stop'); return; }
  if (held) { down = null; return; }
  if (moved) aivot.invoke('mascot:dragEnd');
  else aivot.invoke(tipPending ? 'tip:show' : 'panel:toggle');
  down = null;
});
hit.addEventListener('pointercancel', () => {
  clearTimeout(holdTimer);
  if (talking) { talking = false; aivot.invoke('voice:stop'); }
  down = null;
});
}
badge.addEventListener('click', () => aivot.invoke('panel:toggle'));
// Suéltale un audio o video encima a AIVOT y suena al instante
let dragN = 0;
const dragOn = (on) => { document.body.classList.toggle('dropping', on); if (on) aivot.invoke('mascot:ignore', false); };
window.addEventListener('dragenter', (e) => { e.preventDefault(); if (++dragN === 1) dragOn(true); });
window.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; dragOn(false); } });
window.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragN = 0;
  dragOn(false);
  const paths = [...e.dataTransfer.files].map((f) => { try { return aivot.pathForFile(f); } catch { return ''; } }).filter(Boolean);
  if (!paths.length) return;
  const n = await aivot.invoke('media:drop', paths);
  if (!n) aivot.invoke('mascot:nope');
  over = null; // que vuelva a calcular si deja pasar los clics
});
window.addEventListener('contextmenu', (e) => { e.preventDefault(); aivot.invoke('mascot:menu'); });

// Las zonas transparentes dejan pasar el clic a las ventanas de abajo
let over = null;
window.addEventListener('mousemove', (e) => {
  const now = !!e.target.closest('.hit') || !!down;
  if (now !== over) {
    over = now;
    aivot.invoke('mascot:ignore', !now);
  }
});

// Correos sin leer: antenitas del color de cada cuenta y un sobrecito con el total
const mailEl = document.getElementById('mail');
let mailColors = [];
let mailK = 0;
function showMail(m, fresh) {
  const total = m ? m.total : 0;
  mailColors = m ? m.colors : [];
  mailEl.classList.toggle('on', total > 0);
  document.getElementById('mailN').textContent = total > 99 ? '99+' : String(total);
  mailEl.title = total ? `${total} correo${total === 1 ? '' : 's'} sin leer · clic para verlos` : '';
  bot.setLights(mailColors, !!fresh);
  if (fresh) { mailEl.classList.remove('bump'); void mailEl.offsetWidth; mailEl.classList.add('bump'); }
}
setInterval(() => { mailK++; if (mailColors.length) mailEl.style.setProperty('--mc', mailColors[mailK % mailColors.length]); }, 1400);
aivot.on('mail', (m) => showMail(m, m.fresh));
aivot.on('state', (s) => { if (s.mail) showMail(s.mail, false); });
mailEl.addEventListener('click', () => aivot.invoke('mail:show'));
