/* Correos sin leer (Gmail y otros con IMAP). AIVOT solo CUENTA los correos sin leer y,
   si quieres, mira quién mandó el último: abre la bandeja en modo de solo lectura,
   así nunca marca nada como leído ni descarga el contenido de los correos. */
const { ImapFlow } = require('imapflow');

// 12 colores que se distinguen bien entre sí y combinan con AIVOT
const COLORS = ['#5CE1FF', '#3DDC97', '#FFD84D', '#FF9F43', '#FF6FA5', '#A78BFA', '#FF5C5C', '#2EE6D6', '#B8F25C', '#5C8DFF', '#FF8A70', '#F2F6FF'];

// Solo para las pruebas automáticas: un servidor de correo local en vez de Gmail
const TEST = process.env.AIVOT_IMAP_TEST ? JSON.parse(process.env.AIVOT_IMAP_TEST) : null;

/** Servidor IMAP según el correo (Gmail por defecto). */
function serverFor(email) {
  if (TEST) return { host: TEST.host, port: TEST.port, secure: true, tls: { rejectUnauthorized: false } };
  const dom = String(email).split('@')[1] || '';
  const known = {
    'gmail.com': 'imap.gmail.com', 'googlemail.com': 'imap.gmail.com',
    'yahoo.com': 'imap.mail.yahoo.com', 'yahoo.es': 'imap.mail.yahoo.com',
    'icloud.com': 'imap.mail.me.com', 'me.com': 'imap.mail.me.com',
  };
  return { host: known[dom.toLowerCase()] || 'imap.gmail.com', port: 993, secure: true };
}

/** Enlace para abrir esa bandeja en el navegador. */
function webUrl(email) {
  const dom = (String(email).split('@')[1] || '').toLowerCase();
  if (/yahoo/.test(dom)) return 'https://mail.yahoo.com/';
  if (/icloud|me\.com/.test(dom)) return 'https://www.icloud.com/mail';
  return `https://mail.google.com/mail/u/${encodeURIComponent(email)}/#inbox`;
}

function friendlyError(err) {
  const m = String((err && (err.responseText || err.message)) || err || '');
  if ((err && err.authenticationFailed) || /AUTHENTICATIONFAILED|Invalid credentials|auth/i.test(m)) return { code: 'auth', message: 'La contraseña de aplicación no es válida para esta cuenta.' };
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ENETUNREACH|timeout|socket/i.test(m)) return { code: 'offline', message: 'Sin conexión: lo intento de nuevo en unos minutos.' };
  return { code: 'error', message: 'No pude revisar esta cuenta: ' + m.slice(0, 120) };
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

/**
 * Revisa una cuenta. Devuelve { unread, lastUid, from, subject } o lanza un error amigable.
 * `wantSender`: además del número, mira el remitente del último sin leer.
 */
async function checkAccount(email, pass, wantSender = true) {
  const client = new ImapFlow({ ...serverFor(email), auth: { user: email, pass }, logger: false, emitLogs: false, connectionTimeout: 15000, greetingTimeout: 10000, socketTimeout: 30000 });
  client.on('error', () => { /* lo maneja el try */ });
  try {
    await withTimeout(client.connect(), 25000);
    const lock = await client.getMailboxLock('INBOX', { readOnly: true });
    try {
      const uids = (await client.search({ seen: false }, { uid: true })) || [];
      const out = { unread: uids.length, lastUid: uids.length ? Math.max(...uids) : 0, from: '', subject: '' };
      if (wantSender && out.lastUid) {
        const msg = await client.fetchOne(String(out.lastUid), { envelope: true }, { uid: true });
        const f = msg && msg.envelope && msg.envelope.from && msg.envelope.from[0];
        if (f) out.from = String(f.name || f.address || '').slice(0, 80);
        if (msg && msg.envelope && msg.envelope.subject) out.subject = String(msg.envelope.subject).slice(0, 120);
      }
      return out;
    } finally {
      lock.release();
    }
  } catch (err) {
    throw friendlyError(err);
  } finally {
    try { await withTimeout(client.logout(), 5000); } catch { client.close(); }
  }
}

/** Ejecuta tareas de a pocas a la vez (para no abrir 12 conexiones juntas). */
async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const run = async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return out;
}

/** Siguiente color libre para una cuenta nueva. */
function nextColor(used) {
  return COLORS.find((c) => !used.includes(c)) || COLORS[used.length % COLORS.length];
}

module.exports = { COLORS, checkAccount, pool, nextColor, webUrl, friendlyError };
