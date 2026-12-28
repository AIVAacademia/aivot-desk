'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseCommand } = require('../src/parser');

// Viernes 19/12/2025, 14:30 hora local
const NOW = new Date(2025, 11, 19, 14, 30, 0);
const at = (r) => { const d = new Date(r.at); return [d.getDate(), d.getHours(), d.getMinutes()]; };

test('recordatorio con hora de hoy (voseo)', () => {
  const r = parseCommand('recordame llamar a Flor a las 18', NOW);
  assert.equal(r.type, 'reminder');
  assert.equal(r.text, 'Llamar a Flor');
  assert.deepEqual(at(r), [19, 18, 0]);
});

test('recordatorio mañana a las 9 (tuteo y tildes)', () => {
  const r = parseCommand('Recuérdame pagar la luz mañana a las 9', NOW);
  assert.equal(r.text, 'Pagar la luz');
  assert.deepEqual(at(r), [20, 9, 0]);
});

test('«a las 6» sin periodo elige la próxima (18:00)', () => {
  const r = parseCommand('avísame que salga a correr a las 6', NOW);
  assert.equal(r.text, 'Salga a correr');
  assert.deepEqual(at(r), [19, 18, 0]);
});

test('relativo en minutos', () => {
  const r = parseCommand('recuérdame sacar la pizza en 20 minutos', NOW);
  assert.equal(r.text, 'Sacar la pizza');
  assert.equal(r.at - NOW.getTime(), 20 * 60000);
});

test('relativo media hora y horas', () => {
  assert.equal(parseCommand('recordame estirar en media hora', NOW).at - NOW.getTime(), 30 * 60000);
  assert.equal(parseCommand('recordame revisar el horno en 2 horas', NOW).at - NOW.getTime(), 120 * 60000);
});

test('diario', () => {
  const r = parseCommand('recuérdame tomar agua todos los días a las 10', NOW);
  assert.equal(r.repeat, 'daily');
  assert.equal(r.text, 'Tomar agua');
  assert.deepEqual(at(r), [20, 10, 0]);
});

test('periodo de la noche y minutos', () => {
  const r = parseCommand('recordame ver la serie a las 9:30 de la noche', NOW);
  assert.deepEqual(at(r), [19, 21, 30]);
  assert.equal(r.text, 'Ver la serie');
});

test('día de la semana', () => {
  const r = parseCommand('recuérdame la reunión el lunes a las 10', NOW);
  assert.deepEqual(at(r), [22, 10, 0]);
  assert.equal(r.text, 'La reunión');
});

test('sin hora pide aclaración', () => {
  const r = parseCommand('recordame comprar pan', NOW);
  assert.equal(r.type, 'needTime');
  assert.equal(r.text, 'Comprar pan');
});

test('foco', () => {
  assert.deepEqual(parseCommand('foco de 40 minutos', NOW), { type: 'focus', minutes: 40 });
  assert.deepEqual(parseCommand('modo foco', NOW), { type: 'focus', minutes: 25 });
  assert.deepEqual(parseCommand('pomodoro de una hora', NOW), { type: 'focus', minutes: 60 });
});

test('pausa y control', () => {
  assert.deepEqual(parseCommand('pausa de 10', NOW), { type: 'break', minutes: 10 });
  assert.equal(parseCommand('detener', NOW).type, 'stop');
  assert.equal(parseCommand('pausar', NOW).type, 'pause');
  assert.equal(parseCommand('seguir', NOW).type, 'resume');
});

test('ordenar', () => {
  assert.deepEqual(parseCommand('ordena el escritorio', NOW), { type: 'organize', target: 'desktop' });
  assert.deepEqual(parseCommand('Ordenar', NOW), { type: 'organize', target: null });
  assert.deepEqual(parseCommand('ordena mis descargas', NOW), { type: 'organize', target: 'downloads' });
  assert.deepEqual(parseCommand('organiza la carpeta de documentos', NOW), { type: 'organize', target: 'documents' });
});

test('música', () => {
  assert.deepEqual(parseCommand('pon música', NOW), { type: 'musicPlay', ambient: null });
  assert.deepEqual(parseCommand('pon lluvia', NOW), { type: 'musicPlay', ambient: 'rain' });
  assert.deepEqual(parseCommand('ruido marrón', NOW), { type: 'musicPlay', ambient: 'brown' });
  assert.equal(parseCommand('pausa la música', NOW).type, 'musicPause');
  assert.equal(parseCommand('para la música', NOW).type, 'musicPause');
  assert.equal(parseCommand('siguiente canción', NOW).type, 'musicNext');
  assert.equal(parseCommand('anterior', NOW).type, 'musicPrev');
  assert.deepEqual(parseCommand('foco de 50 con lluvia', NOW), { type: 'focus', minutes: 50, music: 'rain' });
  assert.deepEqual(parseCommand('foco con música', NOW), { type: 'focus', minutes: 25, music: true });
  // no confundir con tareas ni con la pausa del temporizador
  assert.equal(parseCommand('tengo que estudiar el tema 3', NOW).type, 'task');
  assert.equal(parseCommand('pausa de 10', NOW).type, 'break');
  assert.equal(parseCommand('recuérdame escuchar música a las 20', NOW).type, 'reminder');
});

test('hábitos', () => {
  assert.deepEqual(parseCommand('8 vasos de agua', NOW), { type: 'habitNew', name: 'Tomar agua', goal: 8 });
  assert.deepEqual(parseCommand('me tomé un vaso de agua', NOW), { type: 'habitInc', name: 'agua', amount: 1 });
  assert.deepEqual(parseCommand('tomé 2 vasos de agua', NOW), { type: 'habitInc', name: 'agua', amount: 2 });
  assert.deepEqual(parseCommand('nuevo hábito leer 20 páginas', NOW), { type: 'habitNew', name: 'Leer', goal: 20 });
  assert.deepEqual(parseCommand('+1 leer', NOW), { type: 'habitInc', name: 'leer', amount: 1 });
});

test('tareas', () => {
  assert.deepEqual(parseCommand('tengo que llamar al contador', NOW), { type: 'task', text: 'Llamar al contador' });
  assert.deepEqual(parseCommand('tarea: enviar la tarea de Excel', NOW), { type: 'task', text: 'Enviar la tarea de Excel' });
  const f = parseCommand('Comprar yerba', NOW);
  assert.equal(f.type, 'task');
  assert.equal(f.fallback, true);
});

test('horas en formato de 12 horas y abrir apps', () => {
  const now = new Date(2026, 11, 21, 10, 0);
  const at = (s) => { const d = new Date(parseCommand(s, now).at); return [d.getDate(), d.getHours(), d.getMinutes()]; };
  assert.deepStrictEqual(at('recuérdame llamar a las 3 p. m.'), [21, 15, 0]);
  assert.strictEqual(parseCommand('recuérdame llamar a las 3 p. m.', now).text, 'Llamar');
  assert.deepStrictEqual(at('recuérdame algo a las 3:30 p.m.'), [21, 15, 30]);
  assert.deepStrictEqual(at('recuérdame algo a las 11 a. m.'), [21, 11, 0]);
  assert.deepStrictEqual(at('recuérdame algo a las 9 am'), [22, 9, 0]);
  assert.deepStrictEqual(at('recuérdame algo a las 12 am'), [22, 0, 0]);
  assert.deepStrictEqual(at('recuérdame algo a las 3 de la madrugada'), [22, 3, 0]);
  assert.deepStrictEqual(at('recuérdame algo a las 9 de la noche'), [21, 21, 0]);
  assert.deepStrictEqual(at('recuérdame ir a mi casa a las 5'), [21, 17, 0]);
  assert.deepStrictEqual(parseCommand('Abre Google Chrome, Excel y la calculadora', now), { type: 'open', names: ['Google Chrome', 'Excel', 'calculadora'] });
  assert.deepStrictEqual(parseCommand('oye aivot, abre whatsapp por favor', now).names, ['whatsapp']);
});

test('notas rápidas', () => {
  assert.deepStrictEqual(parseCommand('nota: comprar pan y leche'), { type: 'note', text: 'Comprar pan y leche' });
  assert.deepStrictEqual(parseCommand('idea: hacer un short de AIVOT'), { type: 'note', text: 'Hacer un short de AIVOT' });
  assert.strictEqual(parseCommand('nota rápida').type, 'noteOpen');
  assert.strictEqual(parseCommand('anota comprar pan').type, 'task');
});

test('modo DJ', () => {
  assert.deepStrictEqual(parseCommand('activa el modo DJ'), { type: 'dj', on: true });
  assert.deepStrictEqual(parseCommand('mezcla las canciones'), { type: 'dj', on: true });
  assert.deepStrictEqual(parseCommand('quita el modo dj'), { type: 'dj', on: false });
  assert.strictEqual(parseCommand('siguiente canción').type, 'musicNext');
});

test('listas de reproducción', () => {
  assert.deepStrictEqual(parseCommand('crea una lista Estudio'), { type: 'listCreate', name: 'Estudio' });
  assert.deepStrictEqual(parseCommand('pon mi lista estudio'), { type: 'listPlay', name: 'estudio' });
  assert.deepStrictEqual(parseCommand('abre mi lista relax'), { type: 'listPlay', name: 'relax' });
  assert.deepStrictEqual(parseCommand('pon toda mi música'), { type: 'listAll' });
  assert.strictEqual(parseCommand('pon música').type, 'musicPlay');
  assert.strictEqual(parseCommand('nota: lista de compras').type, 'note');
});
