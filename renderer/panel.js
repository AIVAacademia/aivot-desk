/* Panel de AIVOT */
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
}

const mini = AIVOT.mount($('#miniBot'));
let S = null;
let preset = { mode: 'focus', min: 25 };

/* ---------- Pestañas ---------- */
function go(tab) {
  $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $$('.tab').forEach((t) => t.classList.toggle('on', t.id === 'tab-' + tab));
  if (tab === 'ordenar') $('#orgResult').replaceChildren();
}
$$('.tabs button').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));
$$('[data-go]').forEach((c) => c.addEventListener('click', () => go(c.dataset.go)));
aivot.on('goto', (t) => {
  if (t === 'focus-input') return $('#cmdIn').focus();
  go(t);
  if (t === 'ordenar') preview();
});
$('#hideBtn').addEventListener('click', () => aivot.invoke('panel:hide'));
$('#noteBtn').addEventListener('click', () => aivot.invoke('note:open'));

/* ---------- Notas ---------- */
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'recién';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
};
function renderNotes() {
  if (!S) return;
  const q = $('#noteSearch').value.trim().toLowerCase();
  $('#noteSearch').hidden = S.notes.length < 6 && !q;
  const list = q ? S.notes.filter((n) => n.text.toLowerCase().includes(q)) : S.notes;
  $('#noteList').replaceChildren(...(list.length ? list.map((n) => el('li', { class: n.pinned ? 'pinned' : '' },
    el('div', { class: 'txt', title: 'Clic para editar', onclick: () => aivot.invoke('note:open', n.id) }, n.text, el('small', {}, (n.pinned ? '📌 ' : '') + ago(n.edited || n.at))),
    el('div', { class: 'acts' },
      el('button', { class: 'icon pin', title: n.pinned ? 'Desfijar' : 'Fijar arriba', 'aria-label': 'Fijar', onclick: () => aivot.invoke('note:pin', n.id) }, '📌'),
      el('button', { class: 'icon', title: 'Pasar a tareas', 'aria-label': 'Pasar a tareas', onclick: async () => { if (await aivot.invoke('note:toTask', n.id)) reply({ ok: true, message: 'La pasé a tus tareas ✅' }); } }, '✅'),
      el('button', { class: 'icon', title: 'Copiar', 'aria-label': 'Copiar', onclick: () => { navigator.clipboard.writeText(n.text); reply({ ok: true, message: 'Nota copiada 📋' }); } }, '📋'),
      el('button', { class: 'icon', title: 'Borrar nota', 'aria-label': 'Borrar nota', onclick: () => { if (confirm('¿Borrar esta nota?')) aivot.invoke('note:delete', n.id); } }, '🗑')),
  )) : [el('li', { class: 'empty' }, q ? 'Ninguna nota tiene eso.' : 'Aquí van tus notas rápidas. Escribe arriba, toca 📝, pulsa Ctrl+Shift+N o dime «nota: …».')]));
}
$('#noteSearch').addEventListener('input', renderNotes);
$('#noteForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = $('#noteIn').value.trim();
  if (!v) return;
  await aivot.invoke('note:add', v);
  $('#noteIn').value = '';
});
$('#noteIn').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('#noteForm').requestSubmit(); } });

/* ---------- Sugerencias ---------- */
$('#tipAct').addEventListener('click', async () => {
  const r = await aivot.invoke('tip:act');
  if (r.message) reply(r);
  if (r.tab) go(r.tab);
});
$('#tipLater').addEventListener('click', () => { aivot.invoke('tip:later'); reply({ ok: true, message: 'Va, no te lo vuelvo a sugerir hoy.' }); });
$('#setTips').addEventListener('change', (e) => aivot.invoke('settings:set', 'tips', e.target.value));
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') aivot.invoke('panel:hide'); });

/* ---------- Temporizador ---------- */
const fmt = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const CIRC = 2 * Math.PI * 52;

$$('.chip[data-mode]').forEach((c) => c.addEventListener('click', () => {
  $$('.chip').forEach((x) => x.classList.remove('on'));
  c.classList.add('on');
  preset = { mode: c.dataset.mode, min: +c.dataset.min };
  $('#customMin').value = '';
  if (!S || S.timer.mode === 'idle') renderTimer(S && S.timer);
}));
$('#customMin').addEventListener('input', (e) => {
  const v = +e.target.value;
  $$('.chip').forEach((x) => x.classList.remove('on'));
  e.target.closest('.chip').classList.add('on');
  preset = { mode: 'focus', min: v > 0 ? Math.min(180, v) : 25 };
  if (!S || S.timer.mode === 'idle') renderTimer(S && S.timer);
});
$('#startBtn').addEventListener('click', () => aivot.invoke('timer:start', preset.mode, preset.min));
$('#pauseBtn').addEventListener('click', () => aivot.invoke(S.timer.paused ? 'timer:resume' : 'timer:pause'));
$('#stopBtn').addEventListener('click', () => aivot.invoke('timer:stop'));

function renderTimer(t) {
  const idle = !t || t.mode === 'idle';
  const ring = $('#ring');
  $('.ring').classList.toggle('brk', !idle ? t.mode === 'break' : preset.mode === 'break');
  if (idle) {
    $('#tTime').textContent = fmt(preset.min * 60000);
    $('#tLabel').textContent = '¿Arrancamos?';
    ring.style.strokeDashoffset = 0;
    $('#startBtn').textContent = preset.mode === 'break' ? '▶ Empezar pausa' : '▶ Empezar foco';
  } else {
    const left = t.paused ? t.remaining : t.endsAt - Date.now();
    $('#tTime').textContent = fmt(left);
    $('#tLabel').textContent = t.paused ? 'En pausa' : t.mode === 'focus' ? 'Enfocado' : 'Descanso';
    ring.style.strokeDashoffset = (CIRC * (1 - Math.max(0, left) / t.duration)).toFixed(1);
    $('#pauseBtn').textContent = t.paused ? '▶ Seguir' : '⏸ Pausar';
  }
  $('#startBtn').hidden = !idle;
  $('#pauseBtn').hidden = idle;
  $('#stopBtn').hidden = idle;
}

const STATUS = {
  normal: 'Todo listo', focus: 'Concentrado contigo', happy: '¡Bien!', sleep: 'Zzz… durmiendo una siesta',
  alert: '¡Ey! Tengo un aviso', celebrate: '¡Lo lograste! 🎉', listen: 'Te escucho…', idea: '💡 Tengo una idea para ti', music: 'Escuchando contigo 🎧',
};
aivot.on('tick', ({ timer, expr }) => {
  mini.setExpr(expr);
  $('#status').textContent = STATUS[expr] || 'Todo listo';
  if (S) S.timer = timer;
  renderTimer(timer);
});

/* ---------- Render del estado ---------- */
aivot.on('state', (s) => render(s));

let S0List;
function render(s) {
  S = s;
  renderTimer(s.timer);
  const pending = s.tasks.filter((t) => !t.done);
  $('#cTasks').textContent = pending.length || '';
  $('#cRem').textContent = s.reminders.length || '';
  $('#cNotes').textContent = s.notes.length || '';
  renderNotes();
  renderMail(s.mail);
  // Sugerencia de AIVOT
  $('#tipCard').hidden = !s.tip;
  if (s.tip) { $('#tipText').textContent = s.tip.text; $('#tipAct').textContent = s.tip.label; }

  // Hoy
  $('#sFocus').textContent = `${s.focus.today} min`;
  $('#sFocusBar').style.width = Math.min(100, (s.focus.today / s.focus.goal) * 100) + '%';
  $('#sStreak').textContent = s.focus.streak ? `🔥 Racha de ${s.focus.streak} día${s.focus.streak > 1 ? 's' : ''}` : `Meta: ${s.focus.goal} min`;
  $('#sTasks').textContent = pending.length ? `${pending.length} pendiente${pending.length > 1 ? 's' : ''}` : 'Nada pendiente';
  $('#sTask1').textContent = pending[0] ? pending[0].text : 'Todo al día ✨';
  const r0 = s.reminders[0];
  $('#sRem').textContent = r0 ? r0.when.replace(/^(hoy|mañana|el \S+) a las /, (m, d) => d + ' ') : 'Ninguno';
  $('#sRem1').textContent = r0 ? r0.text : 'Pídeme uno abajo';
  const met = s.habits.filter((h) => h.today >= h.goal).length;
  $('#sHab').textContent = s.habits.length ? `${met}/${s.habits.length} cumplidos` : 'Todavía ninguno';
  const water = s.habits.find((h) => /agua/i.test(h.name));
  $('#sHab1').textContent = water ? `💧 ${water.today}/${water.goal} vasos` : s.habits[0] ? `${s.habits[0].name}: ${s.habits[0].today}/${s.habits[0].goal}` : 'Crea uno en Hábitos';

  const max = Math.max(s.focus.goal, ...s.focus.week.map((d) => d.min));
  const DN = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  $('#week').replaceChildren(...s.focus.week.map((d, i) => {
    const day = new Date(d.day + 'T12:00');
    return el('div', { class: i === 6 ? 'today' : '', title: `${d.min} min` },
      el('i', { style: `height:${Math.max(3, (d.min / max) * 52)}px` }), el('span', {}, DN[day.getDay()]));
  }));

  // Tareas
  const list = $('#taskList');
  list.replaceChildren(...(s.tasks.length ? s.tasks.map((t) => el('li', { class: t.done ? 'done' : '' },
    el('button', { class: 'check', 'aria-label': t.done ? 'Marcar pendiente' : 'Marcar hecha', onclick: () => aivot.invoke('task:toggle', t.id) }, t.done ? '✓' : ''),
    el('div', { class: 'txt' }, t.text),
    el('button', { class: 'icon del', title: 'Borrar tarea', 'aria-label': 'Borrar tarea', onclick: () => aivot.invoke('task:delete', t.id) }, '🗑'),
  )) : [el('li', { class: 'empty' }, 'Nada pendiente. Escribe arriba o dime «tengo que…».')]));
  $('#clearDone').hidden = !s.tasks.some((t) => t.done);

  // Avisos
  $('#remList').replaceChildren(...(s.reminders.length ? s.reminders.map((r) => el('li', {},
    el('div', { class: 'txt' }, r.text, el('small', {}, r.repeat === 'daily' ? `Todos los días · próximo ${r.when}` : r.when)),
    r.repeat === 'daily' ? el('span', { class: 'tag' }, 'diario') : null,
    el('button', { class: 'icon del', title: 'Borrar aviso', 'aria-label': 'Borrar aviso', onclick: () => aivot.invoke('reminder:delete', r.id) }, '🗑'),
  )) : [el('li', { class: 'empty' }, 'No tienes avisos. Pídeme uno abajo 👇')]));

  // Hábitos
  $('#habList').replaceChildren(...(s.habits.length ? s.habits.map((h) => el('li', { class: h.today >= h.goal ? 'met' : '' },
    el('div', { class: 'h1' },
      el('span', { class: 'name' }, h.name),
      el('span', { class: 'fire' }, h.streak ? `🔥 ${h.streak} día${h.streak > 1 ? 's' : ''}` : ''),
      el('button', { class: 'icon del', title: 'Borrar hábito', 'aria-label': 'Borrar hábito', onclick: () => { if (confirm(`¿Borrar el hábito «${h.name}» y su racha?`)) aivot.invoke('habit:delete', h.id); } }, '🗑')),
    el('div', { class: 'h2' },
      el('button', { class: 'round', 'aria-label': 'Restar uno', onclick: () => aivot.invoke('habit:inc', h.id, -1) }, '−'),
      el('div', { class: 'dots' }, Array.from({ length: Math.min(h.goal, 20) }, (_, i) => el('i', { class: i < h.today ? 'f' : '' }))),
      el('b', {}, `${h.today}/${h.goal}`),
      el('button', { class: 'round plus', 'aria-label': 'Sumar uno', onclick: () => aivot.invoke('habit:inc', h.id, 1) }, '+')),
  )) : [el('li', { class: 'empty' }, 'Crea tu primer hábito abajo.')]));

  // Música
  if (!volumeSet) { volumeSet = true; Player.setVolume(s.settings.musicVolume ?? 0.6); $('#pVol').value = Math.round(Player.volume * 100); }
  const listChanged = S0List !== undefined && S0List !== s.activeList;
  S0List = s.activeList;
  Player.setTracks(s.playlist);
  if (listChanged && s.playlist.length) Player.playTrack(s.playlist[0].url);
  Player.setDJ(!!s.settings.djMode, s.settings.djSeconds || 8);
  $('#setDJ').checked = !!s.settings.djMode;
  $('#djCard').classList.toggle('off', !s.settings.djMode);
  $$('[data-djs]').forEach((b) => b.classList.toggle('on', +b.dataset.djs === (s.settings.djSeconds || 8)));
  renderTracks();
  $('#setMusicFocus').checked = !!s.settings.musicWithFocus;
  $('#setFolderIcons').checked = s.settings.folderIcons !== false;
  if (!$('#ficons').childElementCount && s.icons) {
    $('#ficons').replaceChildren(...s.icons.map((i) => el('button', { title: `Icono «${i.name}»`, onclick: () => applyIcon(i) },
      el('img', { src: `../assets/folders/${i.id}.png`, alt: '' }), i.name)));
  }
  $('#setMusicFocus2').checked = !!s.settings.musicWithFocus;
  $('#setClock').checked = !!s.settings.notchClock;
  $('#setClockFmt').value = s.settings.clockFormat === '24' ? '24' : '12';
  $('#setTips').value = s.settings.tips || 'normal';
  $('#setMailEvery').value = String(s.settings.mailEvery || 3);
  $('#setMailSender').checked = s.settings.mailSender !== false;
  $('#setMailNotify').checked = !!s.settings.mailNotify;

  // Ordenar
  $('#orgDir').textContent = s.settings.organizeDir;
  $('#ctxTip').hidden = s.platform !== 'win32';
  $('#orgDir').title = s.settings.organizeDir;
  const hist = $('#orgHistory');
  hist.replaceChildren(...(s.undo.length ? [el('span', { class: 'k' }, 'Historial (puedes deshacer)'), el('ul', { class: 'list' }, s.undo.map((u) => el('li', {},
    el('div', { class: 'txt' }, `${u.moved} archivo${u.moved > 1 ? 's' : ''} ordenado${u.moved > 1 ? 's' : ''}`, el('small', {}, new Date(u.at).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short', hour12: s.settings.clockFormat !== '24' }))),
    el('button', { class: 'btn small', onclick: () => undo(u.id) }, '↩ Deshacer'),
  )))] : []));

  // Ajustes
  $('#setLaunch').checked = s.settings.launchAtLogin;
  $('#setAutoBreak').checked = s.settings.autoBreak;
  $('#setAutoHide').checked = s.settings.autoHide;
  if (document.activeElement !== $('#setGoal')) $('#setGoal').value = s.settings.focusGoal;
  $('#kMod').textContent = s.platform === 'darwin' ? '⌘' : 'Ctrl';
  $('#ver').textContent = s.version ? 'v' + s.version : '';
  $$('.kmod').forEach((k) => { k.textContent = s.platform === 'darwin' ? '⌘' : 'Ctrl'; });
}

/* ---------- Formularios ---------- */
$('#taskForm').addEventListener('submit', (e) => {
  e.preventDefault();
  aivot.invoke('task:add', $('#taskIn').value);
  $('#taskIn').value = '';
});
$('#clearDone').addEventListener('click', () => aivot.invoke('task:clearDone'));
$('#habForm').addEventListener('submit', (e) => {
  e.preventDefault();
  aivot.invoke('habit:add', $('#habName').value, $('#habGoal').value);
  $('#habName').value = '';
  $('#habGoal').value = 1;
});

$('#setLaunch').addEventListener('change', (e) => aivot.invoke('settings:set', 'launchAtLogin', e.target.checked));
$('#setAutoBreak').addEventListener('change', (e) => aivot.invoke('settings:set', 'autoBreak', e.target.checked));
$('#setClockFmt').addEventListener('change', (e) => aivot.invoke('settings:set', 'clockFormat', e.target.value));
$('#setClock').addEventListener('change', (e) => aivot.invoke('settings:set', 'notchClock', e.target.checked));
$('#setAutoHide').addEventListener('change', (e) => aivot.invoke('settings:set', 'autoHide', e.target.checked));
$('#setGoal').addEventListener('change', (e) => aivot.invoke('settings:set', 'focusGoal', Math.max(10, Math.min(600, +e.target.value || 50))));
$('#toggleMascot').addEventListener('click', () => aivot.invoke('mascot:toggle'));
$('#quitBtn').addEventListener('click', () => aivot.invoke('app:quit'));

/* ---------- Ordenar ---------- */
$('#orgChoose').addEventListener('click', async () => { await aivot.invoke('org:choose'); $('#orgResult').replaceChildren(); $('#orgApply').disabled = true; });
$('#orgPreview').addEventListener('click', preview);
$('#orgApply').addEventListener('click', async () => {
  $('#orgApply').disabled = true;
  const r = await aivot.invoke('org:apply');
  $('#orgResult').replaceChildren(el('div', { class: 'card' },
    el('b', { class: 'ok' }, `✓ ${r.moved} archivo${r.moved === 1 ? '' : 's'} ordenado${r.moved === 1 ? '' : 's'}.`),
    r.errors.length ? el('p', { class: 'err' }, `${r.errors.length} no se movieron (abiertos o en uso): ${r.errors.map((x) => x.file).join(', ')}`) : null,
    el('div', { class: 'row' }, el('button', { class: 'btn', onclick: () => aivot.invoke('org:open') }, 'Abrir carpeta')),
  ));
});

const CAT_ICON = { Imágenes: '🖼', Documentos: '📄', Videos: '🎬', Audio: '🎵', Comprimidos: '🗜', Instaladores: '💿', Código: '💻', Otros: '📦' };
async function preview() {
  const p = await aivot.invoke('org:preview');
  const box = $('#orgResult');
  if (!p.ok) { box.replaceChildren(el('p', { class: 'err' }, 'No pude leer la carpeta: ' + p.error)); return; }
  if (!p.total) {
    $('#orgApply').disabled = true;
    box.replaceChildren(el('div', { class: 'card empty' }, '✨ Esta carpeta ya está ordenada. No hay archivos sueltos.'));
    return;
  }
  $('#orgApply').disabled = false;
  $('#orgApply').textContent = `Ordenar ${p.total} archivo${p.total > 1 ? 's' : ''}`;
  box.replaceChildren(el('span', { class: 'k' }, `Vista previa · ${p.total} archivos sueltos`), el('div', { class: 'groups' },
    Object.entries(p.groups).sort((a, b) => b[1].length - a[1].length).map(([cat, files]) => el('details', {},
      el('summary', {}, el('span', {}, `${CAT_ICON[cat] || '📁'} ${cat}`), el('b', {}, files.length)),
      el('ul', {}, files.slice(0, 50).map((f) => el('li', {}, f)), files.length > 50 ? el('li', {}, `… y ${files.length - 50} más`) : null)))));
}
async function undo(id) {
  const r = await aivot.invoke('org:undo', id);
  $('#orgResult').replaceChildren(el('div', { class: 'card' },
    el('b', { class: 'ok' }, `↩ ${r.restored} archivo${r.restored === 1 ? '' : 's'} devuelto${r.restored === 1 ? '' : 's'} a su lugar.`),
    r.errors.length ? el('p', { class: 'err' }, `${r.errors.length} se quedaron en la carpeta ordenada: ${r.errors.map((x) => `${x.file} (${x.error})`).join(', ')}`) : null));
}

/* ---------- Barra de órdenes ---------- */
let replyTimer;
function reply(r) {
  const box = $('#reply');
  box.textContent = r.message;
  box.className = 'reply ' + (r.ok ? 'ok' : 'no');
  box.hidden = false;
  clearTimeout(replyTimer);
  replyTimer = setTimeout(() => { box.hidden = true; }, r.message.length > 120 ? 14000 : 7000);
}
$('#cmdForm').addEventListener('submit', (e) => {
  e.preventDefault();
  send($('#cmdIn').value.trim());
});
async function send(v, opts) {
  if (!v) return;
  $('#cmdIn').value = '';
  const r = await aivot.invoke('command', v, opts);
  reply(r);
  if (r.tab) go(r.tab);
  if (r.action === 'preview') preview();
}
$('#cmdIn').addEventListener('focus', () => mini.setExpr('listen'));

// Voz: usamos el dictado del sistema, que funciona sin conexión y sin cuentas.
/* ---------- Voz ---------- */
$('#micBtn').addEventListener('click', () => {
  if (AivotVoice.active) aivot.invoke('voice:stop');
  else aivot.invoke('voice:start', 'panel');
});
AivotVoice.onLimit = () => aivot.invoke('voice:stop');
let voiceFrom = 'panel';
const cmdPlaceholder = $('#cmdIn').placeholder;
function listeningUI(on) {
  $('#micBtn').classList.toggle('rec', on);
  $('#cmdIn').placeholder = on ? '🎙 Te escucho… habla y luego suelta' : cmdPlaceholder;
}
async function listenStart(from) {
  voiceFrom = from;
  if (from === 'panel') $('#cmdIn').value = '';
  listeningUI(true);
  try {
    await AivotVoice.start({ onPartial: (t) => { $('#cmdIn').value = t; } });
  } catch (e) {
    listeningUI(false);
    aivot.invoke('voice:end');
    const msg = /Permission|NotAllowed/i.test(e && (e.name + e.message)) ? 'No tengo permiso para usar el micrófono. Revísalo en la configuración de privacidad de tu sistema.'
      : /NotFound|DevicesNotFound/i.test(e && (e.name + e.message)) ? 'No encontré un micrófono conectado.'
        : 'No pude escucharte: ' + ((e && e.message) || e);
    aivot.invoke('voice:show');
    reply({ ok: false, message: msg });
  }
}
async function listenStop() {
  const text = await AivotVoice.stop();
  listeningUI(false);
  aivot.invoke('voice:end');
  if (!text) {
    if (voiceFrom === 'panel') reply({ ok: false, message: 'No te escuché bien. Mantén presionado, habla y suelta cuando termines.' });
    return;
  }
  if (voiceFrom === 'mascot') await aivot.invoke('voice:show');
  send(text, { voice: true });
}
function voiceCard(st) {
  const ready = st.ready;
  $('#voiceGetRow').hidden = ready || st.downloading;
  $('#voiceOnRow').hidden = !ready;
  $('#setVoice').checked = ready && st.on;
  $('#voiceInfo').innerHTML = ready
    ? 'Mantén presionado a AIVOT (o toca 🎙 aquí abajo), habla y suelta. Funciona sin internet y tu voz nunca sale de tu computadora.'
    : 'Háblale a AIVOT sin internet. Se descarga una sola vez (40 MB) y tu voz nunca sale de tu computadora.';
}
async function refreshVoice() { const st = await aivot.invoke('voice:status'); voiceCard(st); return st; }
$('#voiceGet').addEventListener('click', async () => {
  $('#voiceGetRow').hidden = true;
  $('#voiceBar').hidden = false;
  $('#voiceInfo').textContent = 'Descargando la voz de AIVOT…';
  const r = await aivot.invoke('voice:download');
  $('#voiceBar').hidden = true;
  if (!r.ok) { reply({ ok: false, message: 'No pude activar la voz: ' + r.error }); refreshVoice(); return; }
  $('#voiceInfo').textContent = 'Preparando la voz (solo la primera vez)…';
  try { await AivotVoice.load(); } catch (e) { reply({ ok: false, message: 'No pude preparar la voz: ' + e.message }); }
  await refreshVoice();
  reply({ ok: true, message: '🎙 ¡Listo! Mantén presionado a AIVOT, dime algo como «foco de 25 minutos» y suelta.' });
});
$('#setVoice').addEventListener('change', (e) => aivot.invoke('settings:set', 'voice', e.target.checked));
aivot.on('voice', (m) => {
  if (m.cmd === 'start') listenStart(m.from);
  else if (m.cmd === 'stop') listenStop();
  else if (m.cmd === 'progress') { $('#voiceBar').hidden = false; $('#voiceGetRow').hidden = true; $('#voiceBarIn').style.width = (m.total ? Math.round((m.got / m.total) * 100) : 50) + '%'; $('#voiceInfo').textContent = `Descargando la voz de AIVOT… ${Math.round(m.got / 1e6)} de ${Math.round((m.total || 40e6) / 1e6)} MB`; }
  else if (m.cmd === 'setup') { go('ajustes'); refreshVoice(); $('#voiceCard').scrollIntoView({ block: 'center' }); reply({ ok: true, message: 'Para hablarme, primero activa la voz aquí 👇 (una sola vez).' }); }
  else if (m.cmd === 'denied') reply({ ok: false, message: 'Necesito permiso para usar el micrófono: Ajustes del Sistema → Privacidad y seguridad → Micrófono → AIVOT Desk.' });
});
// Si la voz está lista, la preparamos en segundo plano para que responda al instante
refreshVoice().then((st) => { if (st.ready && st.on) setTimeout(() => AivotVoice.load().catch(() => {}), 4000); });

aivot.invoke('state').then((s) => {
  render(s);
  // ¿Abrieron un audio o video con AIVOT? Suena en cuanto el panel está listo
  aivot.invoke('player:ready').then((url) => { if (url) Player.playTrack(url); });
});

/* ---------- Música ---------- */
let volumeSet = false;
const mmss = (x) => { x = Math.max(0, Math.floor(x || 0)); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };

$('#ambients').replaceChildren(...Object.entries(Player.AMBIENTS).map(([k, a]) =>
  el('button', { 'data-amb': k, onclick: () => { const i = Player.info(); if (i.playing && i.mode === 'ambient' && i.ambient === k) Player.pause(); else Player.playAmbient(k); } },
    el('span', {}, a.icon), a.name)));

/* ---------- Tu música: listas y orden ---------- */
const isVid = (p) => /\.(mp4|m4v|mov|mkv|ogv)$/i.test(p);

/** Ventanita para escribir un nombre (Electron no tiene prompt). */
function askName(title, value = '') {
  return new Promise((resolve) => {
    $('#askTitle').textContent = title;
    $('#askIn').value = value;
    $('#ask').hidden = false;
    $('#askIn').focus();
    $('#askIn').select();
    const done = (v) => { $('#ask').hidden = true; $('#askForm').onsubmit = null; $('#askNo').onclick = null; resolve(v); };
    $('#askForm').onsubmit = (e) => { e.preventDefault(); done($('#askIn').value.trim() || null); };
    $('#askNo').onclick = () => done(null);
    $('#askIn').onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
  });
}

/** Menú «Agregar a…» junto al botón ➕ de una canción. */
function openPick(btn, t) {
  const box = $('#pickList');
  const close = () => { box.hidden = true; document.removeEventListener('mousedown', outside, true); };
  const outside = (e) => { if (!box.contains(e.target)) close(); };
  const add = async (id, name) => {
    close();
    const n = await aivot.invoke('list:add', id, [t.path]);
    reply(n ? { ok: true, message: `Agregada a «${name}» ✅` } : { ok: true, message: `Ya estaba en «${name}».` });
  };
  box.replaceChildren(el('b', {}, 'Agregar a…'),
    ...S.lists.filter((l) => l.id !== S.activeList).map((l) => el('button', { onclick: () => add(l.id, l.name) }, `🎵 ${l.name}`, el('small', {}, String(l.count)))),
    el('button', { class: 'new', onclick: async () => { close(); const name = await askName('Nombre de la nueva lista'); if (name) { await aivot.invoke('list:create', name, [t.path]); reply({ ok: true, message: `Creé «${name}» con esta canción ✅` }); } } }, '＋ Nueva lista…'));
  const r = btn.getBoundingClientRect();
  box.hidden = false;
  box.style.top = Math.min(r.bottom + 4, innerHeight - box.offsetHeight - 8) + 'px';
  box.style.left = Math.max(8, r.right - box.offsetWidth) + 'px';
  setTimeout(() => document.addEventListener('mousedown', outside, true));
}

let dragFrom = null; // arrastrar para ordenar (canciones o listas)
function dragRow(li, idx, kind) {
  li.draggable = true;
  li.addEventListener('dragstart', (e) => { dragFrom = { idx, kind }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-aivot', String(idx)); li.classList.add('dragging'); });
  li.addEventListener('dragend', () => { dragFrom = null; li.classList.remove('dragging'); $$('.dragover').forEach((x) => x.classList.remove('dragover')); });
  li.addEventListener('dragover', (e) => { if (!dragFrom || dragFrom.kind !== kind) return; e.preventDefault(); e.stopPropagation(); li.classList.add('dragover'); });
  li.addEventListener('dragleave', () => li.classList.remove('dragover'));
  li.addEventListener('drop', (e) => {
    if (!dragFrom || dragFrom.kind !== kind) return;
    e.preventDefault(); e.stopPropagation();
    li.classList.remove('dragover');
    if (dragFrom.idx !== idx) aivot.invoke(kind === 'list' ? 'list:moveList' : kind === 'mail' ? 'mail:move' : 'list:move', dragFrom.idx, idx);
    dragFrom = null;
  });
}

function renderLists() {
  const cur = S.lists.find((l) => l.id === S.activeList);
  $('#lists').replaceChildren(
    el('button', { class: 'chip' + (!cur ? ' on' : ''), onclick: () => aivot.invoke('list:select', null) }, '🎧 Toda mi música', el('small', {}, String(S.library))),
    ...S.lists.map((l, n) => { const b = el('button', { class: 'chip' + (cur && cur.id === l.id ? ' on' : ''), title: 'Arrástrala para cambiar el orden de tus listas', onclick: () => aivot.invoke('list:select', l.id) }, `🎵 ${l.name}`, el('small', {}, String(l.count))); dragRow(b, n, 'list'); return b; }),
    el('button', { class: 'chip add', onclick: async () => { const name = await askName('Nombre de la nueva lista', ''); if (name) { await aivot.invoke('list:create', name); reply({ ok: true, message: `Lista «${name}» creada. Ve a «Toda mi música» y usa ➕ para llenarla.` }); } } }, '＋ Nueva lista'));
  const sortBtns = [
    el('button', { class: 'link', title: 'Ordenar de la A a la Z', onclick: () => aivot.invoke('list:sort', 'az') }, 'A→Z'),
    el('button', { class: 'link', title: 'Ordenar de la Z a la A', onclick: () => aivot.invoke('list:sort', 'za') }, 'Z→A'),
  ];
  $('#listBar').replaceChildren(...(S.playlist.length > 1 ? [el('span', {}, 'Ordenar:'), ...sortBtns, el('span', { class: 'hint' }, 'o arrastra ⠿')] : []),
    ...(cur ? [el('span', { class: 'sp' }),
      el('button', { class: 'link', onclick: async () => { const name = await askName('Nuevo nombre de la lista', cur.name); if (name) aivot.invoke('list:rename', cur.id, name); } }, '✏ Renombrar'),
      el('button', { class: 'link danger', onclick: () => { if (confirm(`¿Borrar la lista «${cur.name}»? Tus canciones no se borran.`)) aivot.invoke('list:delete', cur.id); } }, '🗑 Borrar lista')] : []));
}

function renderTracks() {
  if (!S) return;
  renderLists();
  const i = Player.info();
  const inList = !!S.activeList;
  const last = S.playlist.length - 1;
  $('#trackList').replaceChildren(...(S.playlist.length ? S.playlist.map((t, n) => {
    const li = el('li', { class: i.url === t.url ? 'on' : '', title: t.path, onclick: () => Player.playTrack(t.url) },
      el('span', { class: 'grip', title: 'Arrastra para ordenar' }, '⠿'),
      el('span', { class: 'num' }, i.url === t.url && i.playing ? '♪' : n + 1),
      el('div', { class: 'txt' }, (isVid(t.path) ? '🎬 ' : '') + t.name),
      el('span', { class: 'acts' },
        el('button', { class: 'icon', title: 'Subir', 'aria-label': 'Subir', disabled: n === 0, onclick: (e) => { e.stopPropagation(); aivot.invoke('list:move', n, n - 1); } }, '▲'),
        el('button', { class: 'icon', title: 'Bajar', 'aria-label': 'Bajar', disabled: n === last, onclick: (e) => { e.stopPropagation(); aivot.invoke('list:move', n, n + 1); } }, '▼'),
        el('button', { class: 'icon', title: 'Agregar a una lista', 'aria-label': 'Agregar a una lista', onclick: (e) => { e.stopPropagation(); openPick(e.currentTarget, t); } }, '➕'),
        el('button', { class: 'icon del', title: inList ? 'Quitar de esta lista' : 'Quitar de tu música', 'aria-label': 'Quitar', onclick: (e) => { e.stopPropagation(); aivot.invoke('music:remove', t.path); } }, '✕')));
    dragRow(li, n, 'track');
    return li;
  }) : [el('li', { class: 'empty' }, inList ? 'Esta lista está vacía. Ve a «Toda mi música» y toca ➕ en las canciones que quieras, o arrastra archivos aquí.' : 'Agrega canciones o una carpeta, o arrástralas aquí. Se reproducen desde tu computadora.')]));
}

function renderPlayer(i) {
  const icon = i.mode === 'ambient' ? Player.AMBIENTS[i.ambient].icon : '🎧';
  $('#pTitle').textContent = i.title || 'Nada sonando';
  $('#pSub').textContent = i.sub || 'Elige un sonido o agrega tu música';
  // Si suena un video, se ve en miniatura en lugar del 🎧
  // (los dos platos viven siempre aquí: sacarlos de la página cortaría la reproducción)
  const art = $('#pArt');
  if (!art.querySelector('.ico')) art.replaceChildren(el('span', { class: 'ico' }), ...Player.decks);
  const showVid = !!(i.video && !i.pip);
  Player.decks.forEach((d) => { d.hidden = !(showVid && d === i.video); });
  art.classList.toggle('vid', showVid);
  art.title = showVid ? 'Clic para la ventana flotante' : '';
  const ico = art.querySelector('.ico');
  ico.hidden = showVid;
  ico.textContent = i.video && i.pip ? '📺' : icon;
  $('#pPip').hidden = !i.video;
  $('#pPip').classList.toggle('on', !!i.pip);
  $('.player').classList.toggle('playing', i.playing);
  $('#miniPlayer').classList.toggle('playing', i.playing);
  $('#mpTitle').textContent = i.title || 'Pon música para concentrarte';
  $('#mpSub').textContent = i.title ? (i.playing ? 'Sonando' : 'En pausa') + (i.mode === 'ambient' ? ' · sonido de AIVOT' : '') : 'Lluvia, ruido o tus canciones';
  $('.mp-art').textContent = icon;
  const fileMode = i.mode === 'file' && i.hasTracks;
  $('#pPrev').disabled = $('#pNext').disabled = $('#mpNext').disabled = !i.hasTracks;
  $('#pSeek').disabled = !fileMode;
  $('#pShuffle').classList.toggle('on', i.shuffle);
  $('#pDJ').classList.toggle('on', !!i.dj);
  $('#pDJ').classList.toggle('mixing', !!i.mixing);
  $$('#ambients button').forEach((b) => b.classList.toggle('on', i.mode === 'ambient' && i.ambient === b.dataset.amb && i.playing));
  renderTime(i);
}
let seeking = false;
function renderTime(i) {
  $('#pCur').textContent = i.mode === 'ambient' ? '∞' : mmss(i.time);
  $('#pDur').textContent = i.mode === 'ambient' ? '' : mmss(i.duration);
  if (!seeking) $('#pSeek').value = i.duration ? Math.round((i.time / i.duration) * 1000) : 0;
}
Player.onChange((i, kind) => {
  if (kind === 'time') return renderTime(i);
  renderPlayer(i);
  renderTracks();
});
renderPlayer(Player.info());

$('#pPlay').addEventListener('click', () => Player.toggle());
$('#mpPlay').addEventListener('click', () => Player.toggle());
$('#pNext').addEventListener('click', () => Player.next());
$('#mpNext').addEventListener('click', () => Player.next());
$('#pPrev').addEventListener('click', () => Player.prev());
$('#pPip').addEventListener('click', () => Player.pip());
$('#pArt').addEventListener('click', () => { if (Player.info().video) Player.pip(); });
$('#pShuffle').addEventListener('click', () => Player.setShuffle(!Player.info().shuffle));
$('#pDJ').addEventListener('click', () => aivot.invoke('command', Player.info().dj ? 'quita el modo dj' : 'modo dj').then(reply));
$('#setDJ').addEventListener('change', (e) => aivot.invoke('settings:set', 'djMode', e.target.checked));
$$('[data-djs]').forEach((b) => b.addEventListener('click', () => aivot.invoke('settings:set', 'djSeconds', +b.dataset.djs)));
$('#pSeek').addEventListener('input', () => { seeking = true; });
$('#pSeek').addEventListener('change', (e) => { seeking = false; Player.seek(e.target.value / 1000); });
let volTimer;
$('#pVol').addEventListener('input', (e) => {
  Player.setVolume(e.target.value / 100);
  clearTimeout(volTimer);
  volTimer = setTimeout(() => aivot.invoke('settings:set', 'musicVolume', Player.volume), 400);
});
$('#addFiles').addEventListener('click', async () => { const n = await aivot.invoke('music:pick', 'files'); if (n) reply({ ok: true, message: `Agregué ${n} canción${n === 1 ? '' : 'es'} 🎶` }); });
$('#addFolder').addEventListener('click', async () => {
  const n = await aivot.invoke('music:pick', 'folder');
  if (n === 0) reply({ ok: false, message: 'No encontré audios ni videos nuevos en esa carpeta (mp3, m4a, wav, flac, mp4, mkv…).' });
  else if (n) reply({ ok: true, message: `Agregué ${n} canción${n === 1 ? '' : 'es'} 🎶` });
});
for (const id of ['#setMusicFocus', '#setMusicFocus2']) $(id).addEventListener('change', (e) => aivot.invoke('settings:set', 'musicWithFocus', e.target.checked));

aivot.on('player', ({ cmd, arg }) => {
  if (cmd === 'playFile') aivot.invoke('state').then((s) => { render(s); Player.playTrack(arg); });
  else if (cmd === 'play') Player.play(arg);
  else if (cmd === 'pause') Player.pause();
  else if (cmd === 'toggle') Player.toggle();
  else if (cmd === 'next') Player.next();
  else if (cmd === 'prev') Player.prev();
});

/* ---------- Ordenar: atajos ---------- */
$$('#orgQuick [data-dir]').forEach((b) => b.addEventListener('click', async () => {
  if (await aivot.invoke('org:setDir', b.dataset.dir)) preview();
}));

/* ---------- Soltar carpetas y canciones sobre el panel ---------- */
let dragDepth = 0;
const activeTab = () => ($('.tabs button.on') || {}).dataset?.tab;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
window.addEventListener('dragenter', (e) => {
  e.preventDefault();
  if (!hasFiles(e)) return;
  if (++dragDepth !== 1) return;
  const music = activeTab() === 'musica';
  $('#dropTitle').textContent = music ? 'Suelta tus canciones, videos o carpetas' : 'Suelta un audio, video o carpeta';
  $('#dropSub').textContent = music ? 'Los agrego a tu música y suena el primero' : 'Audios y videos suenan al instante · carpetas: AIVOT las ordena';
  $('#drop').hidden = false;
});
window.addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; if (--dragDepth <= 0) { dragDepth = 0; $('#drop').hidden = true; } });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  if (!hasFiles(e)) return;
  dragDepth = 0;
  $('#drop').hidden = true;
  const paths = [...e.dataTransfer.files].map((f) => { try { return aivot.pathForFile(f); } catch { return ''; } }).filter(Boolean);
  if (!paths.length) return;
  const isMedia = (p) => /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm|mp4|m4v|mov|mkv|ogv)$/i.test(p);
  if (activeTab() === 'musica' || paths.some(isMedia)) {
    const n = await aivot.invoke('media:drop', activeTab() === 'musica' ? paths : paths.filter(isMedia));
    reply(n ? { ok: true, message: n === 1 ? 'Sonando ahora 🎶' : `Agregué ${n} y suena el primero 🎶` } : { ok: false, message: 'Ahí no encontré audios ni videos (mp3, m4a, wav, flac, mp4, mkv…).' });
    if (n && activeTab() !== 'musica') go('musica');
    return;
  }
  if (await aivot.invoke('org:setDir', paths[0])) {
    go('ordenar');
    preview();
  } else {
    reply({ ok: false, message: 'Eso no es una carpeta. Arrastra una carpeta para ordenarla, o ve a Música para soltar canciones.' });
  }
});

/* ---------- Bienvenida y AIVA Academia ---------- */
document.addEventListener('click', (e) => {
  const a = e.target.closest('a.web');
  if (!a) return;
  e.preventDefault();
  aivot.invoke('open:web', 'home');
});
AIVOT.mount($('#aboutBot'), { expr: 'happy' });
const tourBot = AIVOT.mount($('#tourBot'), { expr: 'happy' });
const TOUR_EXPR = ['happy', 'listen', 'focus', 'celebrate'];
let step = 0;
function showStep(n) {
  step = n;
  $$('.tour-step').forEach((el) => el.classList.toggle('on', +el.dataset.step === n));
  $$('#tourDots i').forEach((d, i) => d.classList.toggle('on', i === n));
  $('#tourNext').textContent = n === 3 ? '¡Empezar!' : 'Siguiente';
  $('#tourSkip').hidden = n === 3;
  tourBot.setExpr(TOUR_EXPR[n]);
}
function openTour() { $('#tour').hidden = false; showStep(0); }
function closeTour() {
  $('#tour').hidden = true;
  aivot.invoke('onboard:done', { launchAtLogin: $('#tourLaunch').checked });
  $('#cmdIn').focus();
}
$('#tourNext').addEventListener('click', () => (step < 3 ? showStep(step + 1) : closeTour()));
$('#tourSkip').addEventListener('click', () => showStep(3));
$('#replayTour').addEventListener('click', () => { $('#tourLaunch').checked = !!(S && S.settings.launchAtLogin); openTour(); });
let tourChecked = false;
aivot.on('state', (s) => {
  if (!tourChecked) { tourChecked = true; if (!s.settings.onboarded) openTour(); }
});
aivot.invoke('state').then((s) => { if (!tourChecked) { tourChecked = true; if (!s.settings.onboarded) openTour(); } });

/* ---------- Iconos para carpetas ---------- */
$('#setFolderIcons').addEventListener('change', (e) => aivot.invoke('settings:set', 'folderIcons', e.target.checked));
async function applyIcon(i) {
  const r = await aivot.invoke('icons:apply', i.id);
  if (r.canceled) return;
  reply(r.ok
    ? { ok: true, message: `Listo: «${r.dir}» ya tiene el icono ${i.name}. Si no lo ves aún, actualiza la ventana de la carpeta (F5).` }
    : { ok: false, message: 'No pude cambiar el icono: ' + r.error });
}
$('#iconRemove').addEventListener('click', async () => {
  const r = await aivot.invoke('icons:remove');
  if (r.canceled) return;
  reply(r.ok ? { ok: true, message: `Quité el icono de «${r.dir}».` } : { ok: false, message: 'No pude quitar el icono: ' + r.error });
});

/* ---------- Correos sin leer ---------- */
let MAIL = null;
const agoShort = (t) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'recién' : m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`; };
function renderMail(m) {
  if (!m) return;
  MAIL = m;
  // Tarjeta en «Hoy»: cuentas con correos sin leer o con problemas
  const show = m.accounts.filter((a) => !a.paused && (a.unread > 0 || a.code === 'auth'));
  $('#mailCard').hidden = !m.accounts.length;
  $('#mailCheckNow').textContent = m.checking ? 'Revisando…' : 'Revisar ahora';
  $('#mailList').replaceChildren(...(show.length ? show.map((a) => el('li', { title: a.email + ' · clic para abrirla', onclick: () => aivot.invoke('mail:open', a.id) },
    el('i', { class: 'dot', style: `--c:${a.color}` }),
    el('div', { class: 'txt' }, el('b', {}, a.label), a.code === 'auth' ? el('small', { class: 'bad' }, '⚠ Revisa la contraseña en Ajustes') : a.from ? el('small', {}, `Último de ${a.from}${a.subject ? ' · ' + a.subject : ''}`) : null),
    a.unread ? el('span', { class: 'n', style: `--c:${a.color}` }, a.unread > 999 ? '999+' : String(a.unread)) : null))
    : [el('li', { class: 'empty' }, `Todo leído ✨${m.lastCheck ? ' · revisado ' + agoShort(m.lastCheck) : ''}`)]));
  // Ajustes: todas las cuentas
  $('#mailAccts').replaceChildren(...m.accounts.map((a, n) => {
    const li = el('li', { class: a.paused ? 'paused' : '' },
      el('button', { class: 'dot big', style: `--c:${a.color}`, title: 'Cambiar color', onclick: () => pickColor(a) }),
      el('div', { class: 'txt' }, el('b', { title: 'Clic para renombrar', onclick: async () => { const v = await askName('Nombre corto de la cuenta', a.label); if (v) aivot.invoke('mail:update', a.id, { label: v }); } }, a.label),
        el('small', { class: a.code === 'auth' ? 'bad' : '' }, a.email + ' · ' + (a.paused ? 'en pausa' : a.error ? a.error : a.at ? `${a.unread} sin leer · ${agoShort(a.at)}` : 'revisando…'))),
      a.code === 'auth' ? el('button', { class: 'btn small', onclick: async () => { const v = await askName(`Nueva contraseña de aplicación para ${a.email}`); if (v) reply(await aivot.invoke('mail:setPass', a.id, v)); } }, 'Arreglar') : null,
      el('button', { class: 'icon', title: a.paused ? 'Reanudar' : 'Pausar', onclick: () => aivot.invoke('mail:update', a.id, { paused: !a.paused }) }, a.paused ? '▶' : '❚❚'),
      el('button', { class: 'icon', title: 'Quitar cuenta', onclick: () => { if (confirm(`¿Quitar ${a.email} de AIVOT? (Tu correo no se toca.)`)) aivot.invoke('mail:remove', a.id); } }, '✕'));
    dragRow(li, n, 'mail');
    return li;
  }));
}
let COLORS = [];
aivot.invoke('mail:colors').then((c) => { COLORS = c; });
function pickColor(a) {
  const box = $('#pickList');
  const close = () => { box.hidden = true; document.removeEventListener('mousedown', outside, true); };
  const outside = (e) => { if (!box.contains(e.target)) close(); };
  box.replaceChildren(el('b', {}, 'Color de la luz'), el('div', { class: 'swatches' }, ...COLORS.map((c) => el('button', { class: 'dot big' + (c === a.color ? ' on' : ''), style: `--c:${c}`, title: c, onclick: () => { close(); aivot.invoke('mail:update', a.id, { color: c }); } }))));
  const r = event.target.getBoundingClientRect();
  box.hidden = false;
  box.style.top = Math.min(r.bottom + 4, innerHeight - box.offsetHeight - 8) + 'px';
  box.style.left = Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8)) + 'px';
  setTimeout(() => document.addEventListener('mousedown', outside, true));
}
aivot.on('mail', renderMail);
aivot.on('reply', (r) => reply(r));
$('#mailCheckNow').addEventListener('click', () => aivot.invoke('mail:check'));
$('#mailHelpBtn').addEventListener('click', () => { $('#mailHelp').hidden = !$('#mailHelp').hidden; });
$('#mailGuide').addEventListener('click', () => aivot.invoke('mail:guide'));
$('#mailForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#mailAddBtn');
  btn.disabled = true;
  btn.textContent = 'Conectando…';
  const r = await aivot.invoke('mail:add', $('#mailEmail').value, $('#mailPass').value, $('#mailLabel').value);
  btn.disabled = false;
  btn.textContent = '＋ Conectar cuenta';
  reply(r);
  if (r.ok) { $('#mailEmail').value = ''; $('#mailPass').value = ''; $('#mailLabel').value = ''; $('#mailEmail').focus(); }
});
$('#setMailEvery').addEventListener('change', (e) => aivot.invoke('settings:set', 'mailEvery', +e.target.value));
$('#setMailSender').addEventListener('change', (e) => aivot.invoke('settings:set', 'mailSender', e.target.checked));
$('#setMailNotify').addEventListener('change', (e) => aivot.invoke('settings:set', 'mailNotify', e.target.checked));
