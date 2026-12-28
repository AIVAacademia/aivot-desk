/* Reproductor de AIVOT: tu música (archivos locales) y sonidos para concentrarse generados al vuelo. */
(function (global) {
  const AMBIENTS = {
    rain: { name: 'Lluvia', icon: '🌧' },
    brown: { name: 'Ruido marrón', icon: '🌊' },
    white: { name: 'Ruido blanco', icon: '💨' },
  };

  // Dos «platos» como un DJ: uno suena y el otro prepara la siguiente canción para mezclarla.
  const decks = [document.createElement('video'), document.createElement('video')];
  decks.forEach((d) => { d.preload = 'auto'; d.playsInline = true; d.disablePictureInPicture = false; d.className = 'deck'; });
  let audio = decks[0]; // el plato que manda (el que ves en pantalla)
  let dj = { on: false, seconds: 8 };
  let mix = null; // mezcla en curso: { from, to, start, dur, raf }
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

  function audioCtx() {
    ctx = ctx || new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /* Cada plato pasa por: filtro de bajos → volumen de la mezcla → volumen general.
     Si el sistema no deja procesar el audio, la mezcla se hace solo con el volumen. */
  let master = null;
  function wire(deck) {
    if (deck._wired !== undefined) return deck._wired;
    try {
      const c = audioCtx();
      if (!master) { master = c.createGain(); master.gain.value = 1; master.connect(c.destination); }
      const src = c.createMediaElementSource(deck);
      const low = c.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 220; low.gain.value = 0;
      const g = c.createGain(); g.gain.value = 1;
      src.connect(low).connect(g).connect(master);
      deck._low = low; deck._g = g; deck._wired = true;
    } catch { deck._wired = false; }
    return deck._wired;
  }
  // nivel de mezcla de un plato (0–1) y cuánto le quitamos a los bajos (0 = nada, 1 = todo)
  function deckLevel(deck, level, bassCut) {
    if (deck._wired) {
      deck._g.gain.value = level;
      deck._low.gain.value = -26 * bassCut;
      deck.volume = volume;
    } else deck.volume = Math.max(0, Math.min(1, volume * level));
  }

  function startAmbient(type) {
    audioCtx();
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
    endMix();
    pos = (p + order.length) % order.length;
    const t = current();
    wire(audio);
    deckLevel(audio, 1, 0);
    audio.src = t.url;
    if (autoplay) audio.play().catch(() => next());
    emit();
  }

  /* ---------- Modo DJ: mezclas entre canciones ---------- */
  const other = (d) => (d === decks[0] ? decks[1] : decks[0]);

  /** Empieza a mezclar hacia la canción en la posición p, en `dur` segundos. */
  function mixTo(p, dur) {
    if (!tracks.length) return;
    endMix();
    const from = audio;
    const to = other(from);
    pos = (p + order.length) % order.length;
    const t = current();
    wire(from); wire(to);
    to.src = t.url;
    deckLevel(to, 0, 1);
    audio = to; // la pantalla ya muestra la que entra
    mix = { from, to, start: 0, dur: Math.max(1, dur), title: t.name };
    to.play().then(() => {
      if (!mix || mix.to !== to) return;
      followPip();
      mix.start = performance.now();
      step();
    }).catch(() => { endMix(); next(); });
    emit();
  }

  function step() {
    if (!mix) return;
    const k = Math.min(1, (performance.now() - mix.start) / (mix.dur * 1000));
    // volúmenes de igual potencia (no hay bajón a mitad) e intercambio de bajos en el centro
    const swap = Math.min(1, Math.max(0, (k - 0.4) / 0.2));
    deckLevel(mix.from, Math.cos(k * Math.PI / 2), swap);
    deckLevel(mix.to, Math.sin(k * Math.PI / 2), 1 - swap);
    if (k >= 1) return endMix();
    mix.raf = setTimeout(step, 40);
  }

  function endMix() {
    if (!mix) return;
    const { from, to } = mix;
    clearTimeout(mix.raf);
    mix = null;
    from.pause();
    from.removeAttribute('src');
    from.load();
    deckLevel(to, 1, 0);
    followPip();
    emit();
  }

  /** Cuándo empezar la mezcla: unos segundos antes del final (si la canción es lo bastante larga). */
  function mixSeconds(d) {
    return Math.min(dj.seconds, Math.max(0, (d || 0) / 4));
  }

  let failures = 0;
  decks.forEach((d) => {
    const mine = (fn) => (e) => { if (d === audio) fn(e); };
    d.addEventListener('ended', mine(() => next(true)));
    d.addEventListener('error', mine(() => {
      if (mode !== 'file' || !d.getAttribute('src')) return;
      // archivo movido o dañado: saltamos al siguiente (sin entrar en bucle)
      if (++failures < tracks.length) { endMix(); next(true); } else { playing = false; emit(); }
    }));
    d.addEventListener('playing', mine(() => { failures = 0; playing = true; emit(); }));
    d.addEventListener('pause', mine(() => { if (mode === 'file' && !mix) { playing = false; emit(); } }));
    d.addEventListener('timeupdate', mine(() => {
      emitTime();
      // Modo DJ: al acercarse el final, entra la siguiente canción mezclada
      const left = d.duration - d.currentTime;
      const secs = mixSeconds(d.duration);
      if (dj.on && !mix && mode === 'file' && tracks.length > 1 && secs >= 1 && left > 0 && left <= secs && !d.paused) mixTo(pos + 1, left);
    }));
    d.addEventListener('loadedmetadata', mine(() => { emitTime(); followPip(); emit(); }));
    d.addEventListener('enterpictureinpicture', () => emit());
    d.addEventListener('leavepictureinpicture', () => { setTimeout(emit, 50); });
  });

  /* ---------- API ---------- */
  /** play() sigue con lo último; play('music') prefiere tus canciones; play('rain'|'brown'|'white') pone ese sonido. */
  function play(arg) {
    if (arg && AMBIENTS[arg]) return playAmbient(arg);
    if (mode === 'ambient' && ambient && !(arg === 'music' && tracks.length)) return playAmbient(ambient);
    if (tracks.length) {
      stopAmbient();
      mode = 'file';
      if (!current() || !audio.getAttribute('src')) return loadAt(Math.max(pos, 0), true);
      audio.play().catch(() => next());
      if (mix) mix.from.play().catch(() => {});
      return;
    }
    return playAmbient('rain');
  }

  function playAmbient(type) {
    endMix();
    audio.pause();
    if (document.pictureInPictureElement) { pipWanted = false; document.exitPictureInPicture().catch(() => {}); }
    mode = 'ambient';
    ambient = type;
    startAmbient(type);
    playing = true;
    emit();
  }

  function pause() {
    if (mode === 'ambient') { stopAmbient(); playing = false; emit(); return; }
    endMix();
    audio.pause();
  }

  function toggle() { if (playing) pause(); else play(); }

  /** Siguiente canción. En modo DJ, con música sonando, la mezcla rápido en vez de cortarla. */
  function next(auto) {
    if (!tracks.length) return;
    if (mode === 'ambient') stopAmbient();
    const wasPlaying = mode === 'file' && playing && !audio.paused;
    mode = 'file';
    if (dj.on && wasPlaying && auto !== true && tracks.length > 1) return mixTo(pos + 1, Math.min(4, dj.seconds));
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
    const ti = tracks.findIndex((t) => t.url === url);
    if (ti < 0) return;
    const wasPlaying = mode === 'file' && playing && !audio.paused;
    if (dj.on && wasPlaying && tracks[ti].url !== (current() || {}).url) return mixTo(order.indexOf(ti), Math.min(4, dj.seconds));
    mode = 'file';
    loadAt(order.indexOf(ti), true);
  }

  function setTracks(list) {
    const keep = current() && current().url;
    const same = list.length === tracks.length && list.every((t, i) => t.url === tracks[i].url);
    if (same) return;
    tracks = list;
    rebuildOrder(keep);
    if (mode === 'file' && keep && !current()) { endMix(); audio.pause(); audio.removeAttribute('src'); playing = false; }
    emit();
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    decks.forEach((d) => { if (d._wired || !mix) d.volume = volume; });
    if (ambOut && ambient) ambOut.gain.setTargetAtTime(gainFor(ambient), ctx.currentTime, 0.1);
  }

  function setShuffle(on) {
    shuffle = !!on;
    rebuildOrder(current() && current().url);
    emit();
  }

  /* ---------- Ventana flotante del video ---------- */
  const hasVideo = (d) => !!d && d.videoWidth > 0 && d.getAttribute('src');
  let pipWanted = false; // el usuario abrió la ventana flotante

  /** La ventana flotante sigue al video que suena (si el siguiente es solo audio, se cierra). */
  function followPip() {
    const el = document.pictureInPictureElement;
    if (!pipWanted || mode !== 'file') return;
    if (hasVideo(audio)) {
      if (el !== audio) audio.requestPictureInPicture().catch(() => {});
    } else if (el) document.exitPictureInPicture().catch(() => {});
  }

  /** Abre o cierra la ventana flotante (debe llamarse desde un clic). */
  async function pip() {
    if (document.pictureInPictureElement) {
      pipWanted = false;
      await document.exitPictureInPicture().catch(() => {});
      return false;
    }
    if (!hasVideo(audio)) return false;
    pipWanted = true;
    try { await audio.requestPictureInPicture(); return true; } catch { pipWanted = false; return false; }
  }

  function setDJ(on, seconds) {
    dj.on = !!on;
    if (seconds) dj.seconds = Math.max(2, Math.min(15, +seconds || 8));
    if (!dj.on) endMix();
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
      dj: dj.on,
      video: mode === 'file' && hasVideo(audio) ? audio : null,
      pip: !!document.pictureInPictureElement,
      mixing: !!mix,
      hasTracks: tracks.length > 0,
      url: t ? t.url : null,
      title: mode === 'ambient' ? AMBIENTS[ambient].name : t ? t.name : '',
      sub: mode === 'ambient' ? 'Sonido de AIVOT · sin fin' : mix ? '🎛 Mezclando como DJ…' : t ? `Tu música · ${order.indexOf(tracks.indexOf(t)) + 1} de ${tracks.length}${dj.on ? ' · 🎛 DJ' : ''}` : '',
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
    AMBIENTS, play, pause, toggle, next: () => next(), prev, playTrack, playAmbient, setTracks, setVolume, setShuffle, setDJ, seek, info, pip, decks,
    onChange: (f) => listeners.push(f),
    get volume() { return volume; },
  };
})(window);
