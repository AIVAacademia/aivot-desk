/* Ventanita de nota rápida: se guarda sola mientras escribes. */
const txt = document.getElementById('txt');
const state = document.getElementById('state');
let id = null;
let saved = '';
let timer = null;
let big = false;
if (aivot.platform === 'darwin') document.getElementById('kmod').textContent = '⌘';

async function save() {
  clearTimeout(timer);
  const v = txt.value.trim();
  if (v === saved) return;
  if (!id && !v) return;
  id = id ? await aivot.invoke('note:update', id, v) : await aivot.invoke('note:add', v);
  saved = v;
  state.textContent = v ? 'Guardada ✓' : '';
}
async function done() { await save(); aivot.invoke('note:close'); }

aivot.on('note', (n) => {
  id = n.id;
  saved = n.text || '';
  txt.value = saved;
  state.textContent = id ? 'Editando' : '';
  txt.focus();
  txt.setSelectionRange(txt.value.length, txt.value.length);
});
txt.addEventListener('input', () => { state.textContent = '…'; clearTimeout(timer); timer = setTimeout(save, 700); });
document.getElementById('save').addEventListener('click', done);
document.getElementById('close').addEventListener('click', done);
document.getElementById('big').addEventListener('click', () => { big = !big; aivot.invoke('note:size', big); txt.focus(); });
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); done(); }
});
window.addEventListener('blur', save);
window.addEventListener('beforeunload', () => { if (txt.value.trim() !== saved) save(); });
