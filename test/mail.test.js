const test = require('node:test');
const assert = require('node:assert');
const mail = require('../src/mail');
const { parseCommand } = require('../src/parser');

test('12 colores distintos y se reparten sin repetir', () => {
  assert.strictEqual(new Set(mail.COLORS).size, 12);
  const used = [];
  for (let i = 0; i < 12; i++) used.push(mail.nextColor(used));
  assert.strictEqual(new Set(used).size, 12);
});

test('abre la bandeja correcta de cada cuenta de Gmail', () => {
  assert.strictEqual(mail.webUrl('ventas@gmail.com'), 'https://mail.google.com/mail/u/ventas%40gmail.com/#inbox');
});

test('errores entendibles', () => {
  assert.strictEqual(mail.friendlyError({ authenticationFailed: true }).code, 'auth');
  assert.strictEqual(mail.friendlyError(new Error('getaddrinfo ENOTFOUND imap.gmail.com')).code, 'offline');
});

test('«¿tengo correos?»', () => {
  for (const t of ['¿tengo correos?', 'revisa mis correos', 'oye aivot, cuántos correos tengo', '¿Hay mails nuevos?']) assert.strictEqual(parseCommand(t).type, 'mailCheck', t);
  assert.strictEqual(parseCommand('nota: revisar el correo de Juan').type, 'note');
  assert.strictEqual(parseCommand('recuérdame revisar el correo a las 5').type, 'reminder');
});
