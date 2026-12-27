/* Sugerencias de AIVOT: sin internet y sin IA externa. Reglas simples sobre tus notas,
   tareas, hábitos y el rato que llevas frente a la pantalla. Cada sugerencia trae una
   acción de un clic; si dices «Ahora no», esa misma no vuelve a salir hasta mañana. */
const { parseCommand } = require('./parser');
const { dayKey, formatWhen, norm } = require('./util');

const DAY = 86400000;
const ACTION_VERBS = /^(?:llamar|comprar|pagar|enviar|mandar|terminar|revisar|responder|contestar|escribir|preparar|hacer|imprimir|reservar|agendar|estudiar|leer|subir|grabar|editar|entregar|devolver|renovar|buscar|limpiar|ordenar|organizar|recoger|ir|sacar|cancelar|confirmar|avisar|preguntar|pedir|traer|llevar|arreglar|actualizar|instalar|descargar|publicar|cobrar|transferir|depositar)\b/;

const BREAK_IDEAS = [
  'levántate, estira la espalda y los brazos',
  'mira algo lejano 20 segundos para descansar la vista',
  'toma agua y camina un poco',
  'respira hondo tres veces y relaja los hombros',
];

const short = (s, n = 48) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

/** Todas las sugerencias posibles ahora, de la más importante a la menos. */
function candidates(d, ctx) {
  const now = ctx.now;
  const h12 = ctx.h12 !== false;
  const out = [];
  const hour = new Date(now).getHours();
  const today = dayKey(new Date(now));

  // 1 · Pausa saludable si llevas rato seguido trabajando (sin foco en marcha)
  if (ctx.timerMode === 'idle' && ctx.activeMin >= 60) {
    const idea = BREAK_IDEAS[Math.floor(now / 3600000) % BREAK_IDEAS.length];
    out.push({ id: `break:${today}:${Math.floor(now / (45 * 60000))}`, kind: 'break',
      text: `Llevas ${ctx.activeMin} minutos seguidos frente a la pantalla. ¿Una pausa de 5? Aprovecha y ${idea}.`,
      action: { type: 'break', minutes: 5, label: '☕ Pausa de 5 min' } });
  }

  const notes = (d.notes || []).slice().sort((a, b) => b.at - a.at);

  // 2 · Una nota que menciona una fecha u hora → recordatorio
  for (const n of notes) {
    const c = parseCommand('recuérdame ' + n.text.split('\n')[0], new Date(now));
    if (c.type === 'reminder' && c.at > now + 60000 && !c.repeat) {
      out.push({ id: `noteWhen:${n.id}`, kind: 'noteWhen', ref: n.id,
        text: `Tu nota «${short(n.text)}» tiene una fecha. ¿Te aviso ${formatWhen(c.at, new Date(now), h12)}?`,
        action: { type: 'reminder', text: c.text, at: c.at, noteId: n.id, label: '🔔 Crear recordatorio' } });
      break;
    }
  }

  // 3 · Una nota que suena a pendiente → tareas (si ya pasó un rato desde que la escribiste)
  for (const n of notes) {
    const first = n.text.split('\n')[0];
    if (now - n.at > 30 * 60000 && first.length <= 90 && ACTION_VERBS.test(norm(first).toLowerCase())) {
      out.push({ id: `noteTask:${n.id}`, kind: 'noteTask', ref: n.id,
        text: `Tu nota «${short(first)}» parece algo por hacer. ¿La paso a tus tareas?`,
        action: { type: 'noteToTask', noteId: n.id, label: '✅ Pasar a tareas' } });
      break;
    }
  }

  // 4 · Agua: si vas atrasado con tu meta de vasos
  const water = (d.habits || []).find((h) => /agua/i.test(h.name));
  if (water && hour >= 11 && hour < 20) {
    const got = (water.log && water.log[today]) || 0;
    const expected = Math.floor(water.goal * (hour - 8) / 12);
    if (got < water.goal && expected - got >= 2) {
      out.push({ id: `water:${today}:${hour}`, kind: 'water',
        text: `Vas ${got} de ${water.goal} vasos de agua hoy. ¿Te tomas uno ahora? 💧`,
        action: { type: 'habitInc', habitId: water.id, label: '💧 Ya tomé uno' } });
    }
  }

  // 5 · Una tarea que lleva días pendiente → un foco para avanzarla
  const old = (d.tasks || []).filter((t) => !t.done && t.at && now - t.at >= 3 * DAY).sort((a, b) => a.at - b.at)[0];
  if (old && ctx.timerMode === 'idle') {
    const days = Math.floor((now - old.at) / DAY);
    out.push({ id: `oldTask:${old.id}:${today}`, kind: 'oldTask', ref: old.id,
      text: `«${short(old.text)}» lleva ${days} días pendiente. ¿Un foco de 25 minutos para avanzarla?`,
      action: { type: 'focus', minutes: 25, label: '⏱️ Foco de 25' } });
  }

  // 6 · Meta de foco del día
  const goal = (d.settings && d.settings.focusGoal) || 50;
  const done = (d.focusLog && d.focusLog[today]) || 0;
  if (ctx.timerMode === 'idle' && hour >= 15 && hour < 20 && done > 0 && goal - done >= 15) {
    out.push({ id: `goal:${today}`, kind: 'goal',
      text: `Hoy llevas ${done} de ${goal} minutos de foco. ¿Un foco de 25 para acercarte a tu meta?`,
      action: { type: 'focus', minutes: 25, label: '⏱️ Foco de 25' } });
  }

  // 7 · Muchas notas viejas → repasarlas
  if (notes.length >= 8) {
    const oldest = notes[notes.length - 1];
    const days = Math.floor((now - oldest.at) / DAY);
    if (days >= 7) {
      out.push({ id: `review:${Math.floor(now / (7 * DAY))}`, kind: 'review',
        text: `Tienes ${notes.length} notas y la más antigua es de hace ${days} días. ¿Les damos una repasada?`,
        action: { type: 'goto', tab: 'notas', label: '📝 Ver mis notas' } });
    }
  }
  return out;
}

/** La sugerencia para mostrar ahora, o null. tipLog guarda hasta cuándo no repetir cada una. */
function nextSuggestion(d, ctx) {
  const log = d.tipLog || {};
  const list = candidates(d, ctx).filter((s) => !(log[s.id] > ctx.now));
  if (!list.length) return null;
  // No repetir el mismo tipo dos veces seguidas, salvo la pausa (es por tu salud)
  const pick = list.find((s) => s.kind === 'break') || list.find((s) => s.kind !== ctx.lastKind) || list[0];
  return pick;
}

module.exports = { candidates, nextSuggestion, ACTION_VERBS };
