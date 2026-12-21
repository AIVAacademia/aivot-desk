'use strict';

const DAY = 86400000;

/** Fecha local como clave YYYY-MM-DD. */
function dayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function addDays(d, n) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/** Días seguidos (terminando hoy, o ayer si hoy aún no se cumple) en que log[día] >= meta. */
function streak(log = {}, goal = 1, today = new Date()) {
  let d = new Date(today);
  if ((log[dayKey(d)] || 0) < goal) d = addDays(d, -1);
  let n = 0;
  while ((log[dayKey(d)] || 0) >= goal) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Texto sin tildes y en minúsculas, con la misma longitud que el original (NFC). */
function norm(s) {
  return s
    .normalize('NFC')
    .split('')
    .map((ch) => ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().charAt(0) || ch)
    .join('');
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** Hora como «15:30» o, con h12, «3:30 p. m.» */
function hhmm(d, h12 = false) {
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (!h12) return `${String(d.getHours()).padStart(2, '0')}:${mm}`;
  const h = d.getHours();
  return `${h % 12 || 12}:${mm} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** "hoy a las 18:00", "mañana a las 09:00", "el viernes a las 10:00", "24/12 a las 08:00". */
function formatWhen(at, now = new Date(), h12 = false) {
  const d = new Date(at);
  const diff = Math.round((new Date(dayKey(d)) - new Date(dayKey(now))) / DAY);
  const t = `a ${d.getHours() % 12 === 1 && h12 ? 'la' : 'las'} ${hhmm(d, h12)}`;
  if (diff === 0) return `hoy ${t}`;
  if (diff === 1) return `mañana ${t}`;
  if (diff > 1 && diff < 7) return `el ${WEEKDAYS[d.getDay()]} ${t}`;
  return `el ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${t}`;
}

function capitalize(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

module.exports = { DAY, dayKey, addDays, streak, norm, formatWhen, hhmm, capitalize, uid, WEEKDAYS };
