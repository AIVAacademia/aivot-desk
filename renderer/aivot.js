/* AIVOT en SVG: robot blanco y azul, pantalla oscura, ojos celestes, audífonos con antenitas y «AIVA» en el pecho. */
(function (global) {
  const C = { white: '#FFFFFF', shade: '#DCE6F7', blue: '#1C5FC4', blueDark: '#123F86', screen: '#0A1430', eye: '#5CE1FF' };

  const EYES = {
    normal: `<rect x="43" y="44" width="12" height="19" rx="5"/><rect x="65" y="44" width="12" height="19" rx="5"/>`,
    blink: `<rect x="43" y="52" width="12" height="3" rx="1.5"/><rect x="65" y="52" width="12" height="3" rx="1.5"/>`,
    happy: `<path d="M43 58 Q49 46 55 58" class="ln"/><path d="M65 58 Q71 46 77 58" class="ln"/>`,
    focus: `<rect x="43" y="49" width="12" height="10" rx="3"/><rect x="65" y="49" width="12" height="10" rx="3"/><path d="M42 45 L56 47 M78 45 L64 47" class="ln thin"/>`,
    sleep: `<path d="M43 55 Q49 59 55 55" class="ln"/><path d="M65 55 Q71 59 77 55" class="ln"/>`,
    alert: `<rect x="41" y="41" width="15" height="23" rx="6"/><rect x="64" y="41" width="15" height="23" rx="6"/><circle cx="50" cy="47" r="2.4" fill="#fff"/><circle cx="73" cy="47" r="2.4" fill="#fff"/>`,
    celebrate: `<path d="M49 44 l2.6 5.6 6 .7 -4.5 4 1.3 6 -5.4-3 -5.4 3 1.3-6 -4.5-4 6-.7z"/><path d="M71 44 l2.6 5.6 6 .7 -4.5 4 1.3 6 -5.4-3 -5.4 3 1.3-6 -4.5-4 6-.7z"/>`,
    listen: `<rect x="43" y="45" width="12" height="17" rx="6"/><rect x="65" y="45" width="12" height="17" rx="6"/>`,
    music: `<path d="M43 56 Q49 47 55 56" class="ln"/><path d="M65 56 Q71 47 77 56" class="ln"/>`,
    idea: `<rect x="45" y="40" width="12" height="18" rx="5"/><rect x="67" y="40" width="12" height="18" rx="5"/>`,
  };

  const EXTRA = {
    sleep: `<text x="96" y="22" class="zz">z</text><text x="104" y="12" class="zz small">z</text>`,
    alert: `<text x="96" y="20" class="bang">!</text>`,
    celebrate: `<circle cx="10" cy="20" r="3" fill="#FFC83D"/><circle cx="110" cy="28" r="3" fill="#5CE1FF"/><rect x="104" y="8" width="5" height="5" fill="#3DDC97" transform="rotate(20 106 10)"/><rect x="8" y="40" width="5" height="5" fill="#FF6FA5" transform="rotate(-20 10 42)"/>`,
    listen: `<path d="M100 40 q6 8 0 16 M106 34 q10 14 0 28" class="wave"/>`,
    music: `<text x="100" y="26" class="note">♪</text><text x="6" y="34" class="note small">♫</text>`,
    idea: `<g class="bulb"><circle cx="106" cy="16" r="9"/><rect x="102" y="24" width="8" height="5" rx="1.5" class="base"/><path d="M106 2 v-3 M94 6 l-2-2 M118 6 l2-2" class="rays"/></g>`,
  };

  const STYLE = `
    .eyes{fill:${C.eye};filter:drop-shadow(0 0 3px ${C.eye})}
    .eyes .ln{fill:none;stroke:${C.eye};stroke-width:4;stroke-linecap:round}
    .eyes .thin{stroke-width:2.4}
    .zz{fill:${C.eye};font:700 13px system-ui,sans-serif}.zz.small{font-size:9px}
    .bang{fill:#FFC83D;font:900 22px system-ui,sans-serif}
    .note{fill:${C.eye};font:700 16px system-ui,sans-serif}.note.small{font-size:12px}
    .wave{fill:none;stroke:${C.eye};stroke-width:3;stroke-linecap:round}
    .tip{fill:${C.eye};filter:drop-shadow(0 0 3px ${C.eye});transition:fill .5s}
    .tip.on{animation:tipglow 1.4s ease-in-out infinite}
    @keyframes tipglow{0%,100%{opacity:1}50%{opacity:.45}}
    .bulb circle{fill:#FFD84D;filter:drop-shadow(0 0 5px #FFD84D)}.bulb .base{fill:#C9D6EE}.bulb .rays{stroke:#FFD84D;stroke-width:2;stroke-linecap:round}`;

  /** Crea el SVG de AIVOT dentro de `el`. Devuelve un controlador. */
  function mount(el, opts = {}) {
    const id = 'a' + Math.random().toString(36).slice(2, 7);
    el.innerHTML = `
<svg viewBox="0 0 120 140" xmlns="http://www.w3.org/2000/svg" class="aivot-svg" role="img" aria-label="AIVOT">
  <style>${STYLE}</style>
  <defs>
    <linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.white}"/><stop offset="1" stop-color="${C.shade}"/></linearGradient>
    <clipPath id="${id}v"><rect x="28" y="34" width="64" height="40" rx="16"/></clipPath>
  </defs>
  <g class="hit">
    <!-- audífonos: diadema -->
    <path d="M17 52 C17 14 103 14 103 52" fill="none" stroke="${C.blue}" stroke-width="7" stroke-linecap="round"/>
    <!-- cuerpo -->
    <rect x="34" y="84" width="52" height="44" rx="17" fill="url(#${id}h)"/>
    <rect x="28" y="94" width="10" height="22" rx="5" fill="${C.white}" stroke="${C.shade}"/>
    <rect x="82" y="94" width="10" height="22" rx="5" fill="${C.white}" stroke="${C.shade}"/>
    <rect x="42" y="97" width="36" height="15" rx="6" fill="${C.blue}"/>
    <text x="60" y="108.5" text-anchor="middle" fill="#fff" font-family="system-ui,Segoe UI,sans-serif" font-weight="800" font-size="9" textLength="29" lengthAdjust="spacingAndGlyphs">AIVOT</text>
    <!-- cabeza -->
    <rect x="18" y="22" width="84" height="64" rx="27" fill="url(#${id}h)"/>
    <!-- antenitas cortas sobre los audífonos -->
    <path d="M15 39 L13 30 M105 39 L107 30" stroke="${C.blue}" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="12.6" cy="28.2" r="3.2" class="tip"/>
    <circle cx="107.4" cy="28.2" r="3.2" class="tip"/>
    <!-- audífonos: orejeras -->
    <rect x="8" y="38" width="16" height="32" rx="7" fill="${C.blue}"/>
    <rect x="96" y="38" width="16" height="32" rx="7" fill="${C.blue}"/>
    <rect x="11" y="43" width="5" height="22" rx="2.5" fill="${C.blueDark}"/>
    <rect x="104" y="43" width="5" height="22" rx="2.5" fill="${C.blueDark}"/>
    <!-- pantalla -->
    <rect x="28" y="34" width="64" height="40" rx="16" fill="${C.screen}"/>
    <g clip-path="url(#${id}v)"><g class="eyes"></g></g>
    <rect x="34" y="37" width="20" height="4" rx="2" fill="#fff" opacity=".12"/>
  </g>
  <g class="extra"></g>
</svg>`;
    const eyes = el.querySelector('.eyes');
    const extra = el.querySelector('.extra');
    let expr = null;
    let gaze = { x: 0, y: 0 };
    let blinking = false;

    function draw() {
      const e = blinking && (expr === 'normal' || expr === 'listen' || expr === 'focus') ? 'blink' : expr;
      eyes.innerHTML = EYES[e] || EYES.normal;
      extra.innerHTML = EXTRA[expr] || '';
      const still = expr === 'sleep' || expr === 'happy' || expr === 'celebrate' || expr === 'music' || expr === 'idea';
      eyes.setAttribute('transform', still ? '' : `translate(${gaze.x.toFixed(1)} ${gaze.y.toFixed(1)})`);
    }

    function setExpr(e) {
      if (e === expr) return;
      expr = e;
      draw();
    }

    function look(dx, dy) {
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 400);
      gaze = { x: (dx / d) * 6 * k, y: (dy / d) * 4 * k };
      if (expr !== 'sleep' && expr !== 'happy' && expr !== 'celebrate' && expr !== 'music' && expr !== 'idea') eyes.setAttribute('transform', `translate(${gaze.x.toFixed(1)} ${gaze.y.toFixed(1)})`);
    }

    let blinkTimer;
    function scheduleBlink() {
      blinkTimer = setTimeout(() => {
        blinking = true;
        draw();
        setTimeout(() => { blinking = false; draw(); scheduleBlink(); }, 130);
      }, 2500 + Math.random() * 3500);
    }
    if (opts.blink !== false) scheduleBlink();
    setExpr(opts.expr || 'normal');

    // Luces de las antenitas: colores de las cuentas con correos sin leer (van alternando)
    const tips = [...el.querySelectorAll('.tip')];
    let lights = [];
    let lightTimer = null;
    let lightK = 0;
    function paintLights() {
      const c = lights.length ? lights[lightK % lights.length] : null;
      tips.forEach((t) => {
        t.style.fill = c || '';
        t.style.filter = c ? `drop-shadow(0 0 4px ${c}) drop-shadow(0 0 2px ${c})` : '';
        t.classList.toggle('on', !!c);
      });
    }
    function setLights(colors, flash) {
      const same = JSON.stringify(colors || []) === JSON.stringify(lights);
      lights = (colors || []).slice();
      if (!same) { lightK = 0; clearInterval(lightTimer); lightTimer = lights.length > 1 ? setInterval(() => { lightK++; paintLights(); }, 1400) : null; }
      paintLights();
      if (flash) { el.classList.remove('lightflash'); void el.offsetWidth; el.classList.add('lightflash'); setTimeout(() => el.classList.remove('lightflash'), 3200); }
    }

    return { setExpr, look, setLights, get expr() { return expr; }, destroy() { clearTimeout(blinkTimer); clearInterval(lightTimer); } };
  }

  global.AIVOT = { mount, COLORS: C };
})(window);
