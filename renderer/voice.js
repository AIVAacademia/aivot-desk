/* Voz de AIVOT: reconoce lo que dices en español sin internet (Vosk).
   El modelo se descarga una sola vez y queda en la computadora; el audio nunca sale de ella. */
(function (global) {
  const MODEL_URL = 'aivot-model://modelo/vosk-model-small-es-0.42.tar.gz';
  const MAX_MS = 15000;
  let modelP = null;
  let session = null;

  function loadScript() {
    if (global.Vosk) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = '../node_modules/vosk-browser/dist/vosk.js';
      s.onload = res;
      s.onerror = () => rej(new Error('no pude cargar el reconocedor de voz'));
      document.head.append(s);
    });
  }

  /** Carga el modelo (la primera vez tarda unos segundos). */
  function load() {
    if (!modelP) {
      modelP = loadScript()
        .then(() => global.Vosk.createModel(MODEL_URL, -1))
        .catch((e) => { modelP = null; throw e; });
    }
    return modelP;
  }

  async function start({ onPartial } = {}) {
    if (session) return;
    const s = (session = { text: [], partial: '', stopped: false });
    const model = await load();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }, video: false });
    if (s.stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
    const ctx = new AudioContext();
    const rec = new model.KaldiRecognizer(ctx.sampleRate);
    rec.on('result', (m) => { const t = m.result && m.result.text; if (t) s.text.push(t); s.partial = ''; if (s.onFinal) s.onFinal(); });
    rec.on('partialresult', (m) => { s.partial = (m.result && m.result.partial) || ''; if (onPartial) onPartial([...s.text, s.partial].join(' ').trim()); });
    const src = ctx.createMediaStreamSource(stream);
    const node = ctx.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = (e) => { if (!s.stopped) { try { rec.acceptWaveform(e.inputBuffer); } catch { /* recognizer cerrado */ } } };
    src.connect(node);
    node.connect(ctx.destination);
    Object.assign(s, { stream, ctx, rec, node, src });
    s.limit = setTimeout(() => global.AivotVoice.onLimit && global.AivotVoice.onLimit(), MAX_MS);
  }

  /** Deja de escuchar y devuelve todo lo que entendió. */
  async function stop() {
    const s = session;
    if (!s) return '';
    s.stopped = true;
    clearTimeout(s.limit);
    if (s.rec) {
      // pedimos el resultado final y lo esperamos un momento
      await new Promise((res) => { s.onFinal = res; try { s.rec.retrieveFinalResult(); } catch { res(); } setTimeout(res, 1500); });
      try { s.node.disconnect(); s.src.disconnect(); } catch { /* ya desconectado */ }
      s.stream.getTracks().forEach((t) => t.stop());
      s.ctx.close();
      try { s.rec.remove(); } catch { /* ya quitado */ }
    }
    session = null;
    return [...s.text, s.partial].join(' ').replace(/\s+/g, ' ').trim();
  }

  global.AivotVoice = { load, start, stop, get active() { return !!session; }, onLimit: null };
})(window);
