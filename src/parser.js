'use strict';
/*
 * Intérprete de órdenes en español (funciona sin internet y sin IA de pago).
 * Acepta tuteo y voseo: «recuérdame», «recordame», «avísame», «acordate»...
 *
 * Devuelve un objeto { type, ... }:
 *   reminder { text, at, repeat }     | needTime { text }
 *   focus { minutes } | break { minutes } | stop | pause | resume
 *   task { text } | habitInc { name, amount } | habitNew { name, goal }
 *   organize { target } | open { names } | note { text } | noteOpen | help | empty
 *   musicPlay { ambient } | musicPause | musicNext | musicPrev | dj { on }
 */
const { norm, capitalize, addDays } = require('./util');

const NUM_WORDS = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8,
  nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40,
  cincuenta: 50, sesenta: 60, noventa: 90,
};
const WEEKDAY_IDX = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };
const NUMW = Object.keys(NUM_WORDS).join('|');

function toNum(tok) {
  if (tok == null) return null;
  if (/^\d+$/.test(tok)) return parseInt(tok, 10);
  return NUM_WORDS[tok] ?? null;
}

/** Texto paralelo: original + normalizado, para recortar trozos en ambos a la vez. */
class Text {
  constructor(s) {
    this.o = s.normalize('NFC').replace(/\s+/g, ' ').trim();
    this.n = norm(this.o);
  }
  /** Busca re en el normalizado; si hay coincidencia la quita de ambos y la devuelve. */
  cut(re) {
    const m = re.exec(this.n);
    if (!m) return null;
    const a = m.index, b = m.index + m[0].length;
    this.o = (this.o.slice(0, a) + ' ' + this.o.slice(b)).replace(/\s+/g, ' ').trim();
    this.n = (this.n.slice(0, a) + ' ' + this.n.slice(b)).replace(/\s+/g, ' ').trim();
    return m;
  }
}

/** Minutos dentro de una frase: «40», «40 min», «media hora», «1 hora», «una hora y media». */
function findMinutes(n) {
  if (/\bmedia hora\b/.test(n)) return 30;
  let m = new RegExp(`\\b(\\d+|${NUMW}) (?:horas?|hs?)( y media)?\\b`).exec(n);
  if (m) return toNum(m[1]) * 60 + (m[2] ? 30 : 0);
  m = new RegExp(`\\b(\\d+|${NUMW})\\s*(?:minutos?|mins?|m)?\\b`).exec(n);
  if (m) return toNum(m[1]);
  return null;
}

const REMIND_RE = /^(?:por favor |porfa |oye |aivot,? )?(?:recordame|recuerdame|recordarme|recuerda(?:me)?|acordame|acuerdame|avisame|avisarme|no me dejes olvidar|recordatorio|alarma)\b[:,]?\s*(?:que |de )?/;

function parseWhen(t, now) {
  // Repetición diaria
  const repeat = t.cut(/\b(?:todos los dias|cada dia|diariamente|a diario)\b/) ? 'daily' : null;

  // Relativo: «en 20 minutos», «en media hora», «en 2 horas»
  let rel = t.cut(new RegExp(`\\ben (media hora|(\\d+|${NUMW}) (horas?|hs?|minutos?|mins?)( y media)?)\\b`));
  if (rel) {
    let ms;
    if (rel[1] === 'media hora') ms = 30 * 60000;
    else if (/^h/.test(rel[3])) ms = (toNum(rel[2]) * 60 + (rel[4] ? 30 : 0)) * 60000;
    else ms = toNum(rel[2]) * 60000;
    return { at: now.getTime() + ms, repeat, explicit: true };
  }

  // Periodo del día (antes de buscar «mañana» como día)
  let period = null;
  const p = t.cut(/\b(?:de|por) la (manana|tarde|noche|madrugada)\b|\bdel mediodia\b/);
  if (p) period = p[1] || 'tarde';

  // Día
  let dayOffset = null;
  let weekday = null;
  if (t.cut(/\bpasado manana\b/)) dayOffset = 2;
  else if (t.cut(/\bmanana\b/)) dayOffset = 1;
  else if (t.cut(/\bhoy\b/)) dayOffset = 0;
  else {
    const w = t.cut(/\b(?:el |este |el proximo )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/);
    if (w) weekday = WEEKDAY_IDX[w[1]];
  }

  // Hora
  let h = null, min = 0, ampm = null;
  let m;
  if (t.cut(/\b(?:al|a el) mediodia\b/)) { h = 12; ampm = 'pm'; }
  else if (t.cut(/\b(?:a la )?medianoche\b/)) { h = 0; ampm = 'am'; }
  else if ((m = t.cut(new RegExp(`\\b(?:a las?|alas|tipo|para las?|sobre las?)\\s*(\\d{1,2}|${NUMW})(?:[:.h](\\d{2}))?(?: y (media|cuarto))?\\s*(?:hs|h|horas)?\\s*(?:([ap])\\.?\\s?m\\b\\.?)?(?=\\W|$)`)))) {
    h = toNum(m[1]);
    min = m[2] ? parseInt(m[2], 10) : m[3] === 'media' ? 30 : m[3] === 'cuarto' ? 15 : 0;
    if (m[4]) ampm = m[4] === 'p' ? 'pm' : 'am';
  } else if ((m = t.cut(/\b(\d{1,2}):(\d{2})\s*(?:([ap])\.?\s?m\b\.?)?/))) {
    h = parseInt(m[1], 10);
    min = parseInt(m[2], 10);
    if (m[3]) ampm = m[3] === 'p' ? 'pm' : 'am';
  }

  if (h == null && dayOffset == null && weekday == null && !repeat) return null;
  if (h != null && (h > 23 || min > 59)) return null;

  if (period === 'tarde' || period === 'noche') ampm = 'pm';
  if (period === 'manana' || period === 'madrugada') ampm = 'am';

  const explicitDay = dayOffset != null || weekday != null;
  if (h == null) { h = 9; min = 0; ampm = 'am'; }
  if (ampm === 'pm' && h < 12) h += 12;
  if (ampm === 'am' && h === 12) h = 0;

  const make = (offset, hour) => {
    const d = addDays(now, offset);
    d.setHours(hour, min, 0, 0);
    return d;
  };

  let at;
  if (weekday != null) {
    let off = (weekday - now.getDay() + 7) % 7;
    const hour = ampm || h > 12 ? h : (h < 8 ? h + 12 : h);
    if (off === 0 && make(0, hour) <= now) off = 7;
    at = make(off, hour);
  } else if (explicitDay || repeat) {
    const hour = ampm || h > 12 ? h : (h < 7 ? h + 12 : h);
    at = make(dayOffset ?? 0, hour);
    if (!explicitDay && at <= now) at = make(1, hour);
  } else if (ampm || h > 12 || h === 0) {
    at = make(0, h);
    if (at <= now) at = make(1, h);
  } else {
    // «a las 6» sin más: la próxima entre 06:00 y 18:00
    const c = [make(0, h), make(0, h + 12), make(1, h)].find((d) => d > now);
    at = c;
  }
  return { at: at.getTime(), repeat, explicit: true };
}

function splitNames(s) {
  return s.replace(/[.!¡¿?]+$/, '').split(/\s*,\s*|\s+(?:y|e)\s+/i)
    .map((x) => x.trim().replace(/^(?:(?:el|la|los|las|mi|mis|tambien|también) )+/i, '').replace(/\s+(?:por favor|porfa)$/i, '').trim())
    .filter(Boolean).slice(0, 6);
}

function cleanText(s) {
  return capitalize(
    s
      .replace(/^[\s,.:;«»"'-]+|[\s,.:;«»"'-]+$/g, '')
      .replace(/^(?:que|de|a|para)\s+/i, '')
      .replace(/\s+(?:y|para|a|de|el|la)$/i, '')
      .trim(),
  );
}

function parseCommand(input, now = new Date()) {
  const t = new Text(String(input || ''));
  const n = t.n;
  if (!n) return { type: 'empty' };

  if (/^(?:ayuda|help|\?|que (?:puedes|podes|sabes) hacer\??|comandos)$/.test(n)) return { type: 'help' };

  if (/^(?:para|parar|detener|deten|detene|stop|cancelar|cancela)(?: (?:el|la))?(?: (?:foco|timer|temporizador|pausa|reloj))?[.!]?$/.test(n)) return { type: 'stop' };
  if (/^(?:pausar|pausa el (?:foco|timer|temporizador))[.!]?$/.test(n)) return { type: 'pause' };
  if (/^(?:reanudar|reanuda|seguir|sigue|continuar|continua|segui)(?: (?:el )?(?:foco|timer))?[.!]?$/.test(n)) return { type: 'resume' };

  const org = /^(?:ordena|ordenar|ordename|organiza|organizar|organizame|limpia|limpiar|limpiame|acomoda|acomodar)(?: (?:el|mi|mis|los|las|la))?(?: (?:carpeta|archivos)(?: de)?)?(?: (?:mi|mis|el|la|los|las))?(?: (escritorio|descargas|documentos|desorden))?(?: (?:por favor|porfa))?[.!]?$/.exec(n);
  if (org) {
    const target = { escritorio: 'desktop', descargas: 'downloads', documentos: 'documents' }[org[1]] || null;
    return { type: 'organize', target };
  }

  // Correos: «¿tengo correos?», «revisa mis correos», «hay correos nuevos»
  if (/\b(?:correo|correos|mail|mails|email|emails|gmail)\b/.test(n) && /^(?:tengo|hay|revisa|revisar|chequea|mira|cuantos|algun|tienes|ver|me llego|llego|llegaron)\b/.test(n.replace(/^[¿¡\s]+/, '').replace(/^(?:(?:oye|hola|aivot),? )+/, ''))) return { type: 'mailCheck' };

  // Listas: «crea una lista estudio», «pon mi lista estudio», «pon toda mi música»
  const lc = /^(?:crea|crear|creame|haz|hacer|nueva)(?: una)?(?: nueva)? (?:lista|playlist)(?: de reproduccion)?(?: (?:llamada|que se llame|de nombre))? (.+)$/.exec(n);
  if (lc) return { type: 'listCreate', name: t.o.slice(t.o.length - lc[1].length).trim() };
  if (/^(?:pon|ponme|reproduce|toca|escuchar|quiero escuchar)(?: (?:toda|todas))? (?:mi|mis|la|las) (?:musica|canciones)(?: completa)?[.!]?$/.test(n) && /\btoda|completa|todas/.test(n)) return { type: 'listAll' };
  const lp = /^(?:pon|ponme|reproduce|toca|abre|escuchar|quiero escuchar)(?: (?:mi|la|una))? (?:lista|playlist)(?: de reproduccion)?(?: (?:de|llamada))? (.+)$/.exec(n);
  if (lp) return { type: 'listPlay', name: t.o.slice(t.o.length - lp[1].length).trim().replace(/[.!]$/, '') };

  // Notas rápidas: «nota: comprar pan», «nueva nota idea para el video», «nota rápida»
  if (/^(?:(?:abre|abrir|crea|crear|nueva|haz|hacer)(?: una)? )?(?:nota|notas) ?(?:rapida)?[.!]?$/.test(n)) return { type: 'noteOpen' };
  const NOTE_RE = /^(?:(?:nueva|una|crea(?:r)?(?: una)?|guarda(?:r)?(?: una)?|apunta(?:r)?(?: una)?|anota(?:r)?(?: una)?|escribe(?: una)?) )?(?:nota|idea)(?: rapida)?(?: que dice)?[:,]?\s+/;
  const nm = NOTE_RE.exec(n);
  if (nm && t.o.length > nm[0].length) return { type: 'note', text: t.o.slice(nm[0].length).trim().replace(/^./, (c) => c.toUpperCase()) };

  // Abrir aplicaciones, páginas o carpetas: «abre spotify y word»
  const OPEN_RE = /^(?:(?:por favor|porfa|oye|hola|aivot),? )*(?:abre|abri|abrir|abreme|abrime|inicia|ejecuta|lanza|pon(?:me)? en pantalla)\s+(?:(?:el|la|los|las|mi|mis) )?(?:(?:programa|programas|app|apps|aplicacion|aplicaciones|pagina) (?:de |del )?)?/;
  const om = OPEN_RE.exec(n);
  if (om) {
    const names = splitNames(t.o.slice(om[0].length));
    if (names.length) return { type: 'open', names };
  }

  // Recordatorios
  if (REMIND_RE.test(n)) {
    t.cut(REMIND_RE);
    const when = parseWhen(t, now);
    const text = cleanText(t.o) || 'Recordatorio';
    if (!when) return { type: 'needTime', text };
    return { type: 'reminder', text, at: when.at, repeat: when.repeat };
  }

  // Modo DJ: «modo dj», «activa el modo dj», «mezcla las canciones», «quita el modo dj»
  if (/\b(?:modo )?(?:dj|di ?yei|deejay)\b|\bmezcla(?:r|me)? (?:las |mis )?(?:canciones|musica|temas)\b/.test(n)) {
    const off = /\b(?:quita|quitar|apaga|apagar|desactiva|desactivar|sin|no|para|deten|detener)\b/.test(n);
    return { type: 'dj', on: !off };
  }

  // Música
  const MUS = /\b(?:musica|cancion|canciones|tema|temas|playlist|lluvia|ruido|sonido|sonidos)\b/;
  const FOCUS_RE = /\b(?:foco|enfoque|enfocarme|pomodoro|concentrarme|concentracion|modo foco)\b/;
  if (!FOCUS_RE.test(n)) {
    if (/^(?:siguiente|proxima)(?: (?:cancion|tema))?[.!]?$/.test(n) || /^(?:pasa|cambia|salta|otra)(?: (?:a la|de|la|el))? (?:cancion|tema|musica)/.test(n)) return { type: 'musicNext' };
    if (/^(?:anterior|(?:la )?(?:cancion|tema) anterior)[.!]?$/.test(n)) return { type: 'musicPrev' };
    if (MUS.test(n) && /^(?:pausa|pausar|para|parar|deten|detener|detene|apaga|apagar|quita|quitar|silencia|calla|stop)\b/.test(n)) return { type: 'musicPause' };
    if (MUS.test(n) && /^(?:pon|poner|ponme|pone|reproduce|reproducir|toca|tocar|play|escuchar|quiero escuchar|musica|lluvia|ruido|sonido)\b/.test(n)) {
      return { type: 'musicPlay', ambient: ambientOf(n) };
    }
  }

  // Foco
  if (/\b(?:foco|enfoque|enfocarme|pomodoro|concentrarme|concentracion|modo foco)\b/.test(n)) {
    const mins = findMinutes(n);
    const r = { type: 'focus', minutes: clampMin(mins ?? 25) };
    if (/\bcon (?:musica|lluvia|ruido|sonido)/.test(n)) r.music = ambientOf(n) || true;
    return r;
  }
  // Pausa / descanso
  if (/\b(?:pausa|descanso|descansar|break)\b/.test(n)) {
    const mins = findMinutes(n);
    return { type: 'break', minutes: clampMin(mins ?? 5) };
  }

  // Hábitos
  let m;
  if ((m = /^(\d+|ocho|seis|diez|cinco|cuatro|tres|dos) vasos de agua(?: al dia| por dia| diarios)?$/.exec(n))) {
    return { type: 'habitNew', name: 'Tomar agua', goal: toNum(m[1]) };
  }
  const HAB_RE = /^(?:nuevo |crear |agrega(?:r)? (?:un )?)?habito[:]?\s+/;
  if (HAB_RE.test(n)) {
    t.cut(HAB_RE);
    const g = t.cut(/\s*\b(\d+)\s*(?:veces|vasos|paginas|minutos)?(?: (?:al|por) dia)?$/);
    return { type: 'habitNew', name: cleanText(t.o), goal: g ? parseInt(g[1], 10) : 1 };
  }
  if (/\b(?:tome|me tome|bebi|tomo)\b.*\bagua\b|\bvasos? de agua\b|^\+\d*\s*agua$/.test(n)) {
    const k = new RegExp(`\\b(\\d+|${NUMW}) vasos?\\b`).exec(n);
    const plus = /^\+(\d+)/.exec(n);
    return { type: 'habitInc', name: 'agua', amount: k ? toNum(k[1]) : plus ? parseInt(plus[1], 10) : 1 };
  }
  if ((m = /^\+(\d*)\s*(.+)$/.exec(n))) {
    return { type: 'habitInc', name: m[2], amount: m[1] ? parseInt(m[1], 10) : 1 };
  }
  if ((m = /^(?:hice|complete|cumpli|ya hice)\s+(.+)$/.exec(n))) {
    return { type: 'habitInc', name: m[1], amount: 1 };
  }

  // Tareas
  const TASK_RE = /^(?:nueva tarea|tarea|agrega(?:r)?(?: una)? tarea|anota(?:r|me)?|apunta(?:r|me)?|pendiente|tengo que|debo|hay que)[:,]?\s+/;
  if (TASK_RE.test(n)) {
    t.cut(TASK_RE);
    return { type: 'task', text: cleanText(t.o) };
  }

  return { type: 'task', text: cleanText(t.o), fallback: true };
}

function ambientOf(n) {
  if (/\blluvia\b/.test(n)) return 'rain';
  if (/\bruido marron\b/.test(n)) return 'brown';
  if (/\bruido(?: blanco)?\b/.test(n)) return 'white';
  return null;
}

function clampMin(x) {
  return Math.max(1, Math.min(180, Math.round(x)));
}

module.exports = { parseCommand, findMinutes };
