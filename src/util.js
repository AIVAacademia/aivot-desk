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

// Números dichos en voz alta → cifras: «foco de cuarenta minutos» → «foco de 40 minutos».
// «un», «uno» y «una» sueltos se dejan como están («tomé un vaso de agua»).
const UNITS = { uno: 1, un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9 };
const SMALL = { cero: 0, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20,
  veintiuno: 21, veintiun: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29 };
const TENS = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
function wordsToNumbers(text) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const k = (j) => norm(words[j] || '').toLowerCase();
    let w = k(i), n = null, used = 1;
    if (w === 'cien') n = 100;
    else if (w === 'ciento') { n = 100; }
    else if (TENS[w] != null) n = TENS[w];
    else if (SMALL[w] != null) n = SMALL[w];
    else if (UNITS[w] != null && !['un', 'uno', 'una'].includes(w)) n = UNITS[w];
    if (n == null) { out.push(words[i]); continue; }
    if (w === 'ciento') {
      const t = k(i + 1);
      if (TENS[t] != null) { n += TENS[t]; used++; if (k(i + 2) === 'y' && UNITS[k(i + 3)] != null) { n += UNITS[k(i + 3)]; used += 2; } }
      else if (SMALL[t] != null) { n += SMALL[t]; used++; } else if (UNITS[t] != null) { n += UNITS[t]; used++; }
    } else if (TENS[w] != null && k(i + 1) === 'y' && UNITS[k(i + 2)] != null) { n += UNITS[k(i + 2)]; used += 2; }
    out.push(String(n));
    i += used - 1;
  }
  return out.join(' ');
}

module.exports = { wordsToNumbers, DAY, dayKey, addDays, streak, norm, formatWhen, hhmm, capitalize, uid, WEEKDAYS };
