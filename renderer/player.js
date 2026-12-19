/* Reproductor de AIVOT: tu música (archivos locales) y sonidos para concentrarse generados al vuelo. */
(function (global) {
  const AMBIENTS = {
    rain: { name: 'Lluvia', icon: '🌧' },
    brown: { name: 'Ruido marrón', icon: '🌊' },
    white: { name: 'Ruido blanco', icon: '💨' },
  };

  const audio = new Audio();
  audio.preload = 'auto';
  let tracks = [];
  let order = [];
  let pos = -1;
  let shuffle = false;
  let volume = 0.6;
  let mode = null; // 'file' | 'ambient' | null
  let ambient = null;
  let playing = false;
  const listeners = [];

  /* ---------- Sonidos generados (sin archivos ni internet) ---------- */
  let ctx = null;
  let ambSrc = null;
  let ambOut = null;

  function noiseBuffer(type) {
    const sr = ctx.sampleRate;
    const len = sr * 8;
    const fade = Math.floor(sr * 0.5);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
      }
      // Bucle sin cortes: mezclamos el principio con el final
      for (let i = 0; i < fade; i++) {
        const a = i / fade;
        d[i] = d[i] * a + d[len - fade + i] * (1 - a);
      }
    }
    return { buf, loopEnd: (len - fade) / sr };
  }

  function startAmbient(type) {
    ctx = ctx || new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    stopAmbient();
    const { buf, loopEnd } = noiseBuffer(type);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopEnd = loopEnd;
    const out = ctx.createGain();
    out.gain.value = 0;
    let chain = src;
    const link = (node) => { chain.connect(node); chain = node; return node; };
    if (type === 'rain') {
      // lluvia: ruido filtrado + gotitas brillantes que suben y bajan
      const lp = link(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 1400;
      const hp = link(ctx.createBiquadFilter()); hp.type = 'highpass'; hp.frequency.value = 250;
      const drops = ctx.createBiquadFilter(); drops.type = 'highpass'; drops.frequency.value = 4000;
      const dg = ctx.createGain(); dg.gain.value = 0.15;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
      const lg = ctx.createGain(); lg.gain.value = 0.08;
      lfo.connect(lg).connect(dg.gain); lfo.start();
      src.connect(drops).connect(dg).connect(out);
      src._lfo = lfo;
    } else if (type === 'white') {
      const lp = link(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 9000;
    }
    chain.connect(out);
    out.connect(ctx.destination);
    src.start();
    ambSrc = src;
    ambOut = out;
    out.gain.setTargetAtTime(gainFor(type), ctx.currentTime, 0.4);
  }

  function gainFor(type) {
    return volume * ({ rain: 0.9, brown: 0.8, white: 0.25 }[type] || 0.5);
  }

  function stopAmbient() {
    if (!ambSrc) return;
    const src = ambSrc;
    const out = ambOut;
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    setTimeout(() => { try { src.stop(); if (src._lfo) src._lfo.stop(); out.disconnect(); } catch { /* ya parado */ } }, 600);
    ambSrc = null;
    ambOut = null;
  }

  /* ---------- Tu música ---------- */
  function rebuildOrder(keepUrl) {
    order = tracks.map((_, i) => i);
    if (shuffle) {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    if (keepUrl) {
      const ti = tracks.findIndex((t) => t.url === keepUrl);
      pos = ti < 0 ? -1 : order.indexOf(ti);
    }
  }

  function current() {
    return pos >= 0 && order[pos] != null ? tracks[order[pos]] : null;
  }

  function loadAt(p, autoplay) {
    if (!tracks.length) return;
    pos = (p + order.length) % order.length;
    const t = current();
    audio.src = t.url;
    if (autoplay) audio.play().catch(() => next());
    emit();
  }

  let failures = 0;
  audio.addEventListener('ended', () => next());
  audio.addEventListener('error', () => {
    if (mode !== 'file' || !audio.src) return;
    // archivo movido o dañado: saltamos al siguiente (sin entrar en bucle)
    if (++failures < tracks.length) next();
    else { playing = false; emit(); }
  });
  audio.addEventListener('playing', () => { failures = 0; playing = true; emit(); });
  audio.addEventListener('pause', () => { if (mode === 'file') { playing = false; emit(); } });
  audio.addEventListener('timeupdate', () => emitTime());
  audio.addEventListener('loadedmetadata', () => emitTime());

  /* ---------- API ---------- */
  /** play() sigue con lo último; play('music') prefiere tus canciones; play('rain'|'brown'|'white') pone ese sonido. */
  function play(arg) {
    if (arg && AMBIENTS[arg]) return playAmbient(arg);
    if (mode === 'ambient' && ambient && !(arg === 'music' && tracks.length)) return playAmbient(ambient);
    if (tracks.length) {
      stopAmbient();
      mode = 'file';
      if (!current()) return loadAt(0, true);
      audio.play().catch(() => next());
      return;
    }
    return playAmbient('rain');
  }

  function playAmbient(type) {
    audio.pause();
    mode = 'ambient';
    ambient = type;
    startAmbient(type);
    playing = true;
    emit();
  }

  function pause() {
    if (mode === 'ambient') { stopAmbient(); playing = false; emit(); } else audio.pause();
  }

  function toggle() { if (playing) pause(); else play(); }

  function next() {
    if (!tracks.length) return;
    if (mode === 'ambient') stopAmbient();
    mode = 'file';
    loadAt(pos + 1, true);
  }

  function prev() {
    if (!tracks.length) return;
    if (mode === 'ambient') { stopAmbient(); mode = 'file'; return loadAt(Math.max(pos, 0), true); }
    mode = 'file';
    if (audio.currentTime > 3) { audio.currentTime = 0; return; }
    loadAt(pos - 1, true);
  }

  function playTrack(url) {
    stopAmbient();
    mode = 'file';
    const ti = tracks.findIndex((t) => t.url === url);
    if (ti < 0) return;
    loadAt(order.indexOf(ti), true);
  }

  function setTracks(list) {
    const keep = current() && current().url;
    const same = list.length === tracks.length && list.every((t, i) => t.url === tracks[i].url);
    if (same) return;
    tracks = list;
    rebuildOrder(keep);
    if (mode === 'file' && keep && !current()) { audio.pause(); audio.removeAttribute('src'); playing = false; }
    emit();
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    audio.volume = volume;
    if (ambOut && ambient) ambOut.gain.setTargetAtTime(gainFor(ambient), ctx.currentTime, 0.1);
  }

  function setShuffle(on) {
    shuffle = !!on;
    rebuildOrder(current() && current().url);
    emit();
  }

  function seek(frac) {
    if (mode === 'file' && audio.duration) audio.currentTime = frac * audio.duration;
  }

  function info() {
    const t = mode === 'file' ? current() : null;
    return {
      playing,
      mode,
      ambient,
      shuffle,
      hasTracks: tracks.length > 0,
      url: t ? t.url : null,
      title: mode === 'ambient' ? AMBIENTS[ambient].name : t ? t.name : '',
      sub: mode === 'ambient' ? 'Sonido de AIVOT · sin fin' : t ? `Tu música · ${order.indexOf(tracks.indexOf(t)) + 1} de ${tracks.length}` : '',
      time: mode === 'file' ? audio.currentTime : 0,
      duration: mode === 'file' ? audio.duration || 0 : 0,
    };
  }

  let lastSent = '';
  function emit() {
    const i = info();
    listeners.forEach((f) => f(i, 'state'));
    const key = i.playing + '|' + i.title;
    if (key !== lastSent) {
      lastSent = key;
      aivot.invoke('music:state', { playing: i.playing, title: i.title });
    }
  }
  function emitTime() { const i = info(); listeners.forEach((f) => f(i, 'time')); }

  global.Player = {
    AMBIENTS, play, pause, toggle, next, prev, playTrack, playAmbient, setTracks, setVolume, setShuffle, seek, info,
    onChange: (f) => listeners.push(f),
    get volume() { return volume; },
  };
})(window);
