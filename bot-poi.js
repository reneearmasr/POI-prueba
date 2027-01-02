/* Bot guía del POI: un acompañante con brazos que camina hasta el control y lo señala.
   Solo orienta: no llama a la API, no escribe datos y no envía ni aprueba nada.
   Los textos de los temas salen de guia-poi.js; aquí solo está el recorrido «Completar mi programación». */
'use strict';
var BotPOI = (() => {
  const W = 92, H = 120, CLAVE = 'botPoi';
  const MS = window.matchMedia?.('(prefers-reduced-motion: reduce)') || {matches: true}; // sin esa consulta, no se anima
  const el = (t, c, h) => { const x = document.createElement(t); if (c) x.className = c; if (h) x.innerHTML = h; return x; };
  const ve = x => !!x && x.getClientRects().length > 0;
  const uno = (s, r) => [...(r || document).querySelectorAll(s)].find(x => ve(x) && !caja?.contains(x)) || null;
  const anio = x => String(x).replace(/\{Y\}/g, S.per || 'el primer año');
  let caja, yo, globo, brazos, chico, token = '', datos = null;
  let modo = 'menu', guia = '', n = 0, clave = '', meta = null, saltar = {}, visto = {}, elogio = '', bus = '', hechas = -1;
  let pos = {x: document.documentElement.clientWidth - 120, y: innerHeight - 140}, fin = {...pos}, lado = 'i', mano = null, raf = 0, paso = 0, lugar = null;

  // ---------- Recorrido «Completar mi programación»: se vuelve a calcular con lo que hay en pantalla ----------
  const editable = () => typeof regEditable === 'function' && regEditable() && S.periodo?.estado !== 'CERRADO';
  const incompletas = () => { try { return aosVis().filter(a => !estadoAo(a).ok); } catch { return []; } };
  const falta = e => [!e.ficha && 'la ficha (PA 1)', !e.fisica && 'la meta física (PA 2)', !e.cuadra && 'el cuadre con el techo (PA 3)', !e.cmn && 'el cuadre con el CMN'].filter(Boolean);
  const unir = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];
  const abrir = (d, que) => ({id: 'abre' + que, x: d.querySelector('summary'), t: 'Abre la sección <b>' + que + '</b>.', hacer: ['Ábrela por mí', () => { d.open = true; }]});
  function recorrido() {
    if ($('tProg').classList.contains('hidden')) {
      const b = uno('nav button[data-t="prog"]');
      return {id: 'ir', x: b || uno('#bMenuModulos'), t: 'Entra a <b>Programación</b>. Está en el menú.', hacer: ['Llévame', () => irTab('prog')]};
    }
    if (!editable()) return {id: 'cerrado', x: uno('#regBox .reg'), t: 'Tu registro no se puede modificar ahora. Aquí ves en qué estado está y qué dijo la OPP.', fin: true};
    const todas = incompletas(), l = todas.filter(a => !saltar[a.id_ao]), a = l[0];
    if (!a) {
      if (todas.length) return {id: 'pend', x: uno('#regBox .reg'), t: 'Revisamos todo. Quedan <b>' + todas.length + '</b> por completar y aquí figura qué falta. Puedes volver a empezar cuando quieras.', v: ['Revisamos todo. Todavía quedan actividades por completar. Aquí figura qué falta.'], fin: true};
      return {id: 'enviar', x: uno('[data-rg="enviar"]') || uno('#regBox .reg'), t: '<b>¡Todas tus actividades están completas!</b> Revísalas y, si estás conforme, presiona <b>Enviar a OPP para validación</b>. Ese paso lo das tú.', fin: true, feliz: true};
    }
    const e = estadoAo(a), luego = ['Dejar para después', () => { saltar[a.id_ao] = 1; }], fx = (S.data.aoi || []).find(x => x.codigo === a.aoi), box = $(fx ? 'aoi-' + a.aoi : 'ao-' + a.id_ao);
    const P = o => Object.assign({luego, sub: (fx?.nombre || a.nombre_ao || a.finalidad)}, o, {id: a.id_ao + o.id});
    if (!box) return P({id: 'nobox', x: null, t: 'No encuentro esta actividad en la pantalla. Recarga la página y vuelve a intentarlo.'});
    if (!visto[a.id_ao]) return P({id: 'hola', x: box?.querySelector('.aoi-h,.ao-h'), t: (l.length > 1 ? 'Tienes ' + l.length + ' actividades incompletas. Empecemos por esta' : 'Esta es la que falta') + ': necesita <b>' + unir(falta(e)) + '</b>.', v: [l.length > 1 ? 'Empecemos por esta actividad. Le falta:' : 'Solo queda esta actividad. Le falta:', ...falta(e)], hacer: ['Vamos', () => { visto[a.id_ao] = 1; }]});
    if (!fx) return P({id: 'sinaoi', x: box, t: 'Esta meta todavía no tiene ficha PA 1. Consulta con tu sectorista de Planeamiento.'});
    if (!e.ficha) {
      const d = box.querySelector('details.pa1d'); if (!d.open) return P(abrir(d, 'PA 1 · Ficha'));
      const c = [['.x-desc', 'Describe <b>qué hace</b> la actividad, en una o dos frases.'], ['.x-ind', 'Escribe el <b>indicador</b>: qué vas a medir. Por ejemplo, «Número de informes emitidos».'], ['.x-med', 'Indica el <b>medio de verificación</b>: el documento que prueba el avance. Por ejemplo, «Informe mensual».']]
        .find(([s]) => { const i = box.querySelector(s); return !i.value.trim() || i === document.activeElement; });
      if (c) return P({id: c[0], x: box.querySelector(c[0]), t: c[1] + ' Cuando termines, haz clic fuera del cuadro.'});
      return P({id: 'guarda1', x: box.querySelector('.bAoi'), t: 'La ficha está llena. Presiona <b>Guardar ficha PA 1</b>.'});
    }
    if (!e.fisica) {
      const d = box.querySelector('details.pa2d'); if (!d.open) return P(abrir(d, 'PA 2 · Programación física'));
      const f = uno('.mat-alta form', box);
      const act = uno('.mat-alta [data-recargar]', box);
      if (act) return P({id: 'actualiza', x: act, t: f.querySelector('.msg.bad') ? 'No se confirmó el guardado. Presiona <b>Actualizar PA2</b> y revisa antes de intentar otra vez.' : 'Listo. Presiona <b>Actualizar PA2</b> para ver lo registrado.'});
      if (!f && !uno('[data-alta-modo]', box)) return P({id: 'sinalta', x: d.querySelector('.mat-pa2'), t: 'Falta una tarea con meta que contribuya a la actividad. Tu perfil no puede agregarla desde aquí; la registra el centro de costo.'});
      if (!f) return P({id: 'tareas', x: uno('[data-alta-modo="tarea"]', box) || uno('[data-alta-modo]', box), t: 'Presiona <b>' + (uno('[data-alta-modo="tarea"]', box) ? '+ Tareas' : '+ Secuencias') + '</b> para registrar una tarea con su meta.'});
      const nom = [...f.querySelectorAll('[data-nombre]')].find(i => !i.value.trim() || i === document.activeElement);
      if (nom) return P({id: 'nom', x: nom, t: 'Escribe el <b>nombre de la tarea</b>. Empieza con lo que se hace: «Elaboración de…», «Supervisión de…».'});
      const ms = f.querySelector('.mat-alta-meses'), con = [...f.querySelectorAll('.mat-alta-meses input')];
      if (con.length && (!con.some(i => pn(i.value) > 0) || con.includes(document.activeElement))) return P({id: 'meses', x: ms, t: 'Pon la <b>meta de cada mes</b>. Los meses que dejes en blanco quedan en cero.'});
      const ap = f.querySelector('[data-aporta]');
      if (ap && !ap.checked) return P({id: 'aporta', x: ap.closest('label'), t: 'Marca <b>Contribuye al nivel superior</b> para que esta tarea sume a la meta de la actividad.'});
      return P({id: 'lote', x: f.querySelector('button[type=submit]'), t: 'Revisa los datos y presiona <b>Guardar lote</b>.'});
    }
    if (!e.cuadra) {
      const d = box.querySelector('details.pa3d'); if (!d.open) return P(abrir(d, 'PA 3 · Programación financiera'));
      const dif = r2(partidasDe(a.id_ao).reduce((s, p) => s + Math.abs(progPartida(a.id_ao, p.llave, YS[0]) - apmP(p, YS[0])), 0));
      return P({id: 'cuadre', x: uno('#pa3-' + a.id_ao + ' table.cq') || d, t: 'Lo programado no coincide con el techo: hay <b>S/ ' + fmtS(dif) + '</b> de diferencia. Los montos de {Y} no se cambian aquí; se ajustan con una <b>nota de modificación</b>.', v: ['Lo programado no coincide con el techo. Aquí ves la diferencia.', 'Los montos de {Y} no se cambian aquí; se ajustan con una nota de modificación.'], hacer: ['Ver cómo', () => guiar('nota')]});
    }
    return P({id: 'cmn', x: uno('nav button[data-t="cmn"]'), t: 'Lo programado no coincide con el <b>CMN</b> del SIGA. En esta pestaña ves la diferencia; coordínala con Abastecimiento.', hacer: ['Llévame', () => irTab('cmn')]});
  }

  // ---------- Sonidos: notas cortas hechas por el navegador, sin archivos ----------
  const NOTAS = {hola: [[523, 0], [659, .1], [784, .2]], paso: [[659, 0], [880, .09]], bien: [[659, 0], [784, .1], [1047, .2]], fin: [[523, 0], [659, .12], [784, .24], [1047, .36], [1319, .5]]};
  let audio = null, mudo = false; try { mudo = guardaPrueba.getItem('botPoiMudo') === '1'; } catch {}
  function sonar(k) {
    if (mudo || !NOTAS[k] || document.hidden || navigator.userActivation?.hasBeenActive === false) return; // el navegador exige un clic previo
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume();
      for (const [f, d] of NOTAS[k]) {
        const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime + .02 + d;
        o.type = 'sine'; o.frequency.value = f; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.07, t + .015); v.gain.exponentialRampToValueAtTime(.0001, t + .24);
        o.connect(v).connect(audio.destination); o.start(t); o.stop(t + .26);
      }
    } catch {}
  }
  const icono = () => '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8v4h3l4 3.5v-11L6 8z" fill="currentColor"/>' + (mudo ? '<path d="M13 8l4 4M17 8l-4 4"/>' : '<path d="M13 7.5q2 2.5 0 5M15.3 5.5q3.4 4.5 0 9"/>') + '</svg>';
  // ---------- Voz (opcional): frases grabadas en bot-voz.js; sin ese archivo el botón no aparece. Si falta alguna frase, usa una voz instalada en la PC (localService); nada sale a internet ----------
  let voz = false, dicho = null, suena = [], frase = [],  espera = 0; try { voz = guardaPrueba.getItem('botPoiVoz') === '1'; } catch {}
  const locutor = () => {
    const l = (window.speechSynthesis?.getVoices() || []).filter(v => v.localService && /^es\b/i.test(v.lang));
    return ['es-PE', 'es-MX', 'es-US', 'es-419'].map(c => l.find(v => v.lang.replace('_', '-') === c)).find(Boolean) || l[0] || null;
  };
  const callar = () => { clearTimeout(espera); window.speechSynthesis?.cancel(); dicho = null; suena.forEach(f => { try { f.stop(); } catch {} }); suena = []; };
  const hablado = t => t.replace(/S\/\s*([\d,]+)(?:\.(\d\d))?/g, (_, e, c) => e.replace(/,/g, '') + ' soles' + (+c ? ' con ' + +c + ' céntimos' : '')).replace(/\+ (?=\p{L})/gu, 'más ').replace(/\bOPP\b/g, 'O P P').replace(/\bPA ?(\d)/g, 'P A $1').replace(/sec_func/g, 'secuencia funcional').replace(/\bSM(\d)/g, 'S M $1').replace(/\bTdR\b/g, 'términos de referencia').replace(/\bMiB\b/g, 'megas').replace(/\bAOI\b/g, 'A O I').replace(/[«»·]/g, ' ').replace(/\s+/g, ' ').trim();
  const limpio = h => { const d = document.createElement('div'); d.innerHTML = h; return hablado(d.textContent); };
  const grabado = t => typeof BOT_VOZ !== 'undefined' && BOT_VOZ[t] || '';
  const PASO = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], SUBE = [-1, -1, -1, -1, 2, 4, 6, 8];
  function abrirClip(b64) { // IMA ADPCM de 4 bits, mono, 16 kHz
    const b = atob(b64), buf = audio.createBuffer(1, b.length * 2, 16000), o = buf.getChannelData(0); let v = 0, i = 0;
    for (let n = 0; n < o.length; n++) {
      const c = b.charCodeAt(n >> 1), q = n & 1 ? c & 15 : c >> 4, p = PASO[i];
      let d = p >> 3; if (q & 4) d += p; if (q & 2) d += p >> 1; if (q & 1) d += p >> 2;
      v = Math.max(-32768, Math.min(32767, q & 8 ? v - d : v + d)); i = Math.max(0, Math.min(88, i + SUBE[q & 7])); o[n] = v / 32768;
    }
    return buf;
  }
  function decir(l) {
    callar(); if (l) frase = l; if (!voz || mudo || typeof BOT_VOZ === 'undefined' || document.hidden || navigator.userActivation?.hasBeenActive === false || !frase.length) return;
    if (frase.every(grabado)) try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume();
      let t = audio.currentTime + .4; // después de las notas
      for (const x of frase) { const f = audio.createBufferSource(); f.buffer = abrirClip(grabado(x)); f.connect(audio.destination); f.start(t); t += f.buffer.duration + .12; suena.push(f); }
      return;
    } catch { callar(); }
    const v = locutor(); if (!v) return;
    espera = setTimeout(() => { dicho = new SpeechSynthesisUtterance(frase.join(' ')); dicho.voice = v; dicho.lang = v.lang; speechSynthesis.speak(dicho); }, 380);
  }
  const botones = () => {
    const b = globo.querySelector('[data-bp="son"]'), z = globo.querySelector('[data-bp="voz"]'); if (!b) return;
    b.innerHTML = icono(); b.title = rotulo(); b.setAttribute('aria-label', rotulo());
    z.hidden = typeof BOT_VOZ === 'undefined'; // sin frases grabadas no se ofrece la voz z.setAttribute('aria-pressed', String(voz && !mudo)); z.title = voz && !mudo ? 'Dejar de leer en voz alta' : 'Leer en voz alta';
  };
  try { speechSynthesis.addEventListener('voiceschanged', () => { if (caja) botones(); }); } catch {}
  const rotulo = () => mudo ? 'Activar los sonidos' : 'Silenciar los sonidos';

  // ---------- Globo ----------
  const bt = (k, t, sec) => '<button type="button" class="btn sm' + (sec ? ' sec' : '') + '" data-bp="' + k + '">' + t + '</button>';
  const cab = t => '<div class="bp-h"><b>' + t + '</b><button type="button" data-bp="voz" hidden>Voz</button><button type="button" data-bp="son" aria-label="' + rotulo() + '" title="' + rotulo() + '">' + icono() + '</button><button type="button" data-bp="chico" aria-label="Minimizar el guía" title="Minimizar">–</button></div>';
  function poner(k, html, son, l) { if (clave === k) return; const habla = !(clave.startsWith('menu') && k.startsWith('menu')); sonar(son || (k.startsWith('menu') ? (clave ? '' : 'hola') : 'paso')); clave = k; globo.innerHTML = html; botones(); if (habla) decir(l.filter(Boolean).map(limpio)); globo.classList.remove('bp-nuevo'); void globo.offsetWidth; globo.classList.add('bp-nuevo'); lugar = null; }
  function menu() {
    meta = null;
    const inc = incompletas().length, ed = editable();
    const avisos = GuiaPOI.paraTi().filter(x => x[1] !== 'incompleta');
    const fre = ['actividad', 'recurso', 'nota', 'certificar', 'avance'].filter(id => GuiaPOI.lista().includes(id) && (ed || id !== 'actividad'));
    const corto = {actividad: 'Crear una actividad', recurso: 'Agregar un recurso', nota: 'Hacer una nota de modificación', certificar: 'Pedir una certificación', avance: 'Registrar mi avance'};
    poner('menu|' + inc + ed + avisos.length + S.cc, cab('Hola, soy tu guía del POI') +
      '<p>' + (inc ? 'Tienes <b>' + inc + (inc === 1 ? ' actividad incompleta' : ' actividades incompletas') + '</b>. ' + (ed ? 'Te llevo a lo que falta.' : '') : 'No veo actividades incompletas. ¿Qué necesitas hacer?') + '</p>' +
      (inc && ed ? '<div class="bp-a">' + bt('completar', 'Completar mi programación') + '</div>' : '') +
      avisos.map(x => '<button type="button" class="bp-av" data-bp="tema:' + x[1] + '">' + esc(x[0]) + '</button>').join('') +
      '<label class="bp-l" for="bpQ">O dime qué necesitas</label><input id="bpQ" class="inp" type="search" maxlength="120" autocomplete="off" placeholder="Por ejemplo: pedir certificación">' +
      '<div class="bp-r" id="bpR">' + fre.map(id => '<button type="button" data-bp="tema:' + id + '">' + corto[id] + '</button>').join('') + '</div>', '', ['Hola, soy tu guía del POI.', inc ? 'Tienes actividades incompletas.' : 'No veo actividades incompletas. ¿Qué necesitas hacer?', inc && ed && 'Te llevo a lo que falta.']);
    const q = globo.querySelector('#bpQ'), r = globo.querySelector('#bpR'), base = r.innerHTML;
    if (q && !q.oninput) q.oninput = () => {
      const l = q.value.trim() ? GuiaPOI.buscar(q.value).slice(0, 4) : null;
      r.innerHTML = !l ? base : l.length ? l.map(id => '<button type="button" data-bp="tema:' + id + '">' + esc(anio(GuiaPOI.ITEMS[id].q)) + '</button>').join('') : '<p class="hint">No encontré eso. Prueba con otras palabras o consulta con tu sectorista.</p>';
      lugar = null; correr();
    };
  }
  function tema() { // respuestas sin pasos
    const it = GuiaPOI.ITEMS[guia], l = it.f ? it.f() : it.l || []; meta = null;
    poner('t|' + guia, cab(esc(anio(it.q))) + '<p>' + esc(anio(it.r)) + '</p>' + (l.length ? '<ul>' + l.map(x => '<li>' + esc(anio(x)) + '</li>').join('') + '</ul>' : '') + '<div class="bp-a">' + bt('menu', 'Volver', 1) + '</div>', '', [it.r, ...l].map(x => esc(anio(x))));
  }
  function pasosTema() {
    const it = GuiaPOI.ITEMS[guia], p = it.p[n], T = it.p.length, c = p[1] ? [...document.querySelectorAll(p[1])].filter(x => ve(x) && !caja.contains(x)) : [];
    meta = (meta && c.includes(meta)) ? meta : cerca(c);
    poner('g|' + guia + n, cab(esc(anio(it.q))) + '<div class="bp-pr" role="img" aria-label="Paso ' + (n + 1) + ' de ' + T + '">' + it.p.map((_, i) => '<i' + (i <= n ? ' class="on"' : '') + '></i>').join('') + '</div><p>' + esc(anio(p[0])) + '</p>' +
      (n === T - 1 && it.n ? '<p class="hint">' + esc(anio(it.n)) + '</p>' : '') + '<div class="bp-a">' + (n ? bt('ant', 'Anterior', 1) : bt('menu', 'Salir', 1)) + bt('sig', n === T - 1 ? 'Terminar' : 'Siguiente') + '</div>', '', [p[0], n === T - 1 && it.n].filter(Boolean).map(x => esc(anio(x))));
  }
  let ult = null;
  const cerca = l => { for (let p = ult; p && l.length > 1; p = p.parentElement) { const x = l.find(b => p.contains(b)); if (x) return x; } return l[0] || null; };
  let actual = null;
  function pintarRecorrido() {
    const q = incompletas().length; if (hechas > q && q >= 0) elogio = '¡Muy bien, una menos! '; hechas = q;
    const r = actual = recorrido(); meta = ve(r.x) ? r.x : null;
    poner('r|' + r.id, cab('Completar mi programación') + (r.sub ? '<p class="bp-s">' + esc(r.sub) + '</p>' : '') + '<p>' + (r.feliz ? '' : elogio) + anio(r.t) + '</p><div class="bp-a">' +
      (r.fin ? bt('menu', 'Listo') : (r.hacer ? bt('hacer', r.hacer[0]) : '') + (r.luego ? bt('luego', r.luego[0], 1) : '') + bt('menu', 'Salir', 1)) + '</div>', r.feliz ? 'fin' : elogio ? 'bien' : '', [elogio && !r.feliz && '¡Muy bien, una menos!', ...(r.v || [r.t]).map(anio)]);
    yo.classList.toggle('bp-feliz', !!r.feliz);
    elogio = '';
  }
  let antes = null;
  function latir() {
    if (!caja) return;
    yo.classList.remove('bp-feliz');
    if (modo === 'menu') menu(); else if (modo === 'tema') tema(); else if (modo === 'pasos') pasosTema(); else pintarRecorrido();
    if (meta !== antes) {
      antes?.classList.remove('bp-luz'); antes = meta; lugar = null;
      if (meta) { meta.classList.add('bp-luz'); const r = meta.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 40) meta.scrollIntoView({block: r.height > innerHeight * .6 ? 'start' : 'center', behavior: MS.matches ? 'auto' : 'smooth'}); }
    }
    correr();
  }
  function guiar(id) { guia = id; n = 0; meta = null; const it = GuiaPOI.ITEMS[id]; if (it.p) { GuiaPOI.ir(it.ir); modo = 'pasos'; } else modo = 'tema'; grande(); }

  // ---------- Movimiento: dónde se para sin tapar lo que señala, y brazos que alcanzan el control ----------
  const cruce = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  function objetivo() {
    if (!ve(meta)) return null;
    const r = meta.getBoundingClientRect(), x = Math.max(0, r.left), y = Math.max(0, r.top);
    return {x, y, w: Math.max(4, Math.min(document.documentElement.clientWidth, r.right) - x), h: Math.max(4, Math.min(innerHeight, r.bottom) - y), fuera: r.bottom < 0 || r.top > innerHeight};
  }
  const punta = (o, s) => { const m = Math.min(16, o.w / 3), k = Math.min(14, o.h / 2); return {x: Math.min(Math.max(s.x, o.x + m), o.x + Math.min(o.w - m, 560)), y: Math.min(Math.max(s.y, o.y + k), o.y + Math.min(o.h - k, 60))}; };
  function borde(o, s) { // punto del borde más cercano al hombro
    const c = punta(o, s), d = [[o.x - 5, c.y], [o.x + o.w + 5, c.y], [c.x, o.y - 5], [c.x, o.y + o.h + 5]].filter(p => p[0] > 4 && p[1] > 4 && p[0] < document.documentElement.clientWidth - 4 && p[1] < innerHeight - 4);
    return d.map(p => ({x: p[0], y: p[1]})).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0] || c;
  }
  function ubicar() {
    const o = objetivo(), gw = globo.offsetWidth, gh = globo.offsetHeight, m = 10, V = {w: document.documentElement.clientWidth, h: innerHeight};
    const esq = {x: V.w - W - 18, y: V.h - H - 12}, lugares = [esq, {x: 18, y: esq.y}];
    if (o) for (const g of [58, 110]) lugares.push({x: o.x + o.w + g, y: o.y + o.h / 2 - 50}, {x: o.x - g - W, y: o.y + o.h / 2 - 50}, {x: o.x + 20, y: o.y + o.h + g}, {x: o.x + o.w / 2, y: o.y + o.h + g}, {x: o.x + 20, y: o.y - g - H}, {x: o.x + Math.min(o.w, 560) + 40, y: o.y + 30}, {x: o.x + o.w - W, y: o.y + o.h + g});
    let mejor = null;
    for (const p0 of lugares) {
      const p = {x: Math.min(Math.max(p0.x, m), V.w - W - m), y: Math.min(Math.max(p0.y, m), V.h - H - 6)};
      for (const l of ['i', 'd', 'a']) {
        const g = l === 'a' ? {x: p.x + W / 2 - gw / 2, y: p.y - gh - 10} : {x: l === 'i' ? p.x - gw - 8 : p.x + W + 8, y: p.y + H - gh - 6};
        const gx = Math.min(Math.max(g.x, m), V.w - gw - m), gy = Math.min(Math.max(g.y, m), Math.max(m, V.h - gh - m));
        const B = {x: p.x, y: p.y, w: W, h: H}, G = {x: gx, y: gy, w: gw, h: gh};
        let c = cruce(B, G) * 3 + (l === 'a' ? 15 : 0);
        if (o) { const z = {x: o.x - 8, y: o.y - 8, w: o.w + 16, h: o.h + 16}, s = {x: p.x + W / 2, y: p.y + 66}, b = borde(o, s), d = Math.hypot(b.x - s.x, b.y - s.y); c += (cruce(B, z) + cruce(G, z)) * 4 + Math.abs(d - 95); const r = {x: Math.min(b.x, s.x), y: Math.min(b.y, s.y), w: Math.abs(b.x - s.x), h: Math.abs(b.y - s.y)}; c += Math.min(cruce(G, r), 4000) * .2; }
        else c += Math.hypot(p.x - esq.x, p.y - esq.y) * 2;
        if (!mejor || c < mejor.c) mejor = {c, p, g: {x: gx, y: gy}, l};
      }
    }
    lugar = {o, ...mejor};
  }
  const igual = (a, b) => (!a && !b) || (a && b && Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 3 && Math.abs(a.w - b.w) < 3 && Math.abs(a.h - b.h) < 3);
  function dibujar(camina) {
    yo.style.transform = 'translate(' + pos.x + 'px,' + pos.y + 'px)';
    globo.style.transform = 'translate(' + lugar.g.x + 'px,' + lugar.g.y + 'px)'; globo.dataset.l = lugar.l;
    yo.classList.toggle('bp-anda', camina);
    const o = objetivo(), y = pos.y + 70, I = {x: pos.x + 21, y}, D = {x: pos.x + W - 21, y}, t = performance.now() / 1000, q = MS.matches ? 0 : 1;
    const quieto = {i: {x: I.x - 13, y: y + 27 + Math.sin(t * 2) * 1.5 * q}, d: {x: D.x + 13, y: y + 27 + Math.sin(t * 2 + 1) * 1.5 * q}};
    let pi = quieto.i, pd = quieto.d, sen = '';
    if (o && !o.fuera) {
      const c = borde(o, {x: pos.x + W / 2, y}); sen = c.x < pos.x + W / 2 ? 'i' : 'd';
      if (!mano) mano = {...(sen === 'i' ? pi : pd)};
      const late = Math.sin(t * 5) * 3 * q, k = MS.matches ? 1 : .22, h = sen === 'i' ? I : D, a = Math.atan2(c.y - h.y, c.x - h.x);
      mano.x += (c.x - Math.cos(a) * (6 + late) - mano.x) * k; mano.y += (c.y - Math.sin(a) * (6 + late) - mano.y) * k;
      if (sen === 'i') pi = mano; else pd = mano;
      yo.style.setProperty('--ox', Math.max(-3, Math.min(3, (c.x - pos.x - W / 2) / 40)) + 'px'); yo.style.setProperty('--oy', Math.max(-2, Math.min(3, (c.y - pos.y - 30) / 40)) + 'px');
    } else { mano = null; yo.style.setProperty('--ox', '0px'); yo.style.setProperty('--oy', '0px'); if (modo === 'menu' || yo.classList.contains('bp-feliz')) pd = {x: D.x + 15 + Math.sin(t * 7) * 6 * q, y: y - 30}; }
    const br = (h, p, s, apunta) => {
      const d = Math.hypot(p.x - h.x, p.y - h.y), cx = (h.x + p.x) / 2, cy = (h.y + p.y) / 2 + Math.min(18, d * .16), a = Math.atan2(p.y - cy, p.x - cx) * 180 / Math.PI, c = 'M' + h.x + ' ' + h.y + 'Q' + cx + ' ' + cy + ' ' + (apunta ? p.x - Math.cos(a * Math.PI / 180) * 20 : p.x) + ' ' + (apunta ? p.y - Math.sin(a * Math.PI / 180) * 20 : p.y);
      return '<path d="' + c + '" class="bp-b0"/><path d="' + c + '" class="bp-b1"/>' + (apunta
        ? '<g transform="translate(' + p.x + ' ' + p.y + ') rotate(' + a + ')' + (Math.abs(a) > 90 ? ' scale(1 -1)' : '') + '"><path class="bp-m" d="M0 0a4 4 0 0 1-4 4h-8q1 9-8 9-10 0-10-11 0-10 9-10h17a4 4 0 0 1 4 4z"/><path class="bp-dd" d="M-12 4h-6M-12 8h-5"/></g>'
        : '<circle class="bp-m" cx="' + p.x + '" cy="' + p.y + '" r="8"/>');
    };
    brazos.innerHTML = br(I, pi, 'i', sen === 'i') + br(D, pd, 'd', sen === 'd');
  }
  function cuadro() {
    raf = 0; if (!caja || caja.classList.contains('bp-mini')) return;
    const o = objetivo(); if (!lugar || !igual(lugar.o, o)) ubicar();
    fin = lugar.p; const dx = fin.x - pos.x, dy = fin.y - pos.y, d = Math.hypot(dx, dy);
    if (MS.matches || d < 1) pos = {...fin}; else { const v = Math.min(d, Math.max(1.2, Math.min(15, d * .12))); pos = {x: pos.x + dx / d * v, y: pos.y + dy / d * v}; }
    dibujar(d > 4); if (!MS.matches || d >= 1) raf = requestAnimationFrame(cuadro);
  }
  const correr = () => { if (!raf) raf = requestAnimationFrame(cuadro); };

  // ---------- Montaje ----------
  const FIG = '<svg viewBox="0 0 92 120" width="92" height="120" aria-hidden="true"><ellipse cx="46" cy="115" rx="26" ry="4" fill="#0c2748" opacity=".18"/>' +
    '<g class="bp-pie bp-p1"><path d="M37 92v14" stroke="#103568" stroke-width="8" stroke-linecap="round"/><path d="M28 112q0-8 9-8t9 8z" fill="#00a3e0"/></g><g class="bp-pie bp-p2"><path d="M55 92v14" stroke="#103568" stroke-width="8" stroke-linecap="round"/><path d="M46 112q0-8 9-8t9 8z" fill="#00a3e0"/></g>' +
    '<g class="bp-cu"><rect x="23" y="58" width="46" height="38" rx="13" fill="#103568"/><rect x="31" y="67" width="30" height="18" rx="5" fill="#e8f3ff"/><text x="46" y="80" text-anchor="middle" font-size="11" font-weight="700" fill="#103568">POI</text>' +
    '<path d="M46 14V6" stroke="#103568" stroke-width="3"/><circle class="bp-an" cx="46" cy="5" r="4.5" fill="#f59e0b"/><rect x="11" y="28" width="7" height="14" rx="3.5" fill="#00a3e0"/><rect x="74" y="28" width="7" height="14" rx="3.5" fill="#00a3e0"/>' +
    '<rect x="15" y="13" width="62" height="45" rx="18" fill="#fff" stroke="#103568" stroke-width="3"/><rect x="22" y="21" width="48" height="28" rx="12" fill="#0b2a52"/><g class="bp-oj" fill="#7fe3ff"><ellipse cx="36" cy="33" rx="4" ry="5"/><ellipse cx="56" cy="33" rx="4" ry="5"/></g><path class="bp-bo" d="M40 42q6 4 12 0" fill="none" stroke="#7fe3ff" stroke-width="2.4" stroke-linecap="round"/></g></svg>';
  function mini(si) { caja.classList.toggle('bp-mini', si); try { guardaPrueba.setItem(CLAVE, si ? 'mini' : ''); } catch {} antes?.classList.remove('bp-luz'); antes = null; if (si) { meta = null; callar(); } }
  function grande() { clave = ''; lugar = null; mini(false); latir(); }
  function montar() {
    caja = el('aside', 'bp'); caja.setAttribute('aria-label', 'Guía del POI');
    brazos = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); brazos.setAttribute('class', 'bp-br'); brazos.setAttribute('aria-hidden', 'true');
    yo = el('div', 'bp-yo', FIG); globo = el('div', 'bp-g'); globo.setAttribute('role', 'status'); globo.setAttribute('aria-live', 'polite');
    chico = el('button', 'bp-ch', FIG.replace('viewBox="0 0 92 120" width="92" height="120"', 'viewBox="6 0 80 62" width="54" height="42"') + '<span>¿Te ayudo?</span>'); chico.type = 'button'; chico.dataset.bp = 'menu'; chico.setAttribute('aria-label', 'Abrir el guía del POI');
    caja.append(yo, globo, brazos, chico); document.body.append(caja);
    caja.addEventListener('click', ev => {
      const k = ev.target.closest('[data-bp]')?.dataset.bp; if (!k) return;
      if (k === 'son') {
        mudo = !mudo; try { guardaPrueba.setItem('botPoiMudo', mudo ? '1' : ''); } catch {}
botones(); sonar('paso'); decir(); return;
      }
      if (k === 'voz') {
        voz = mudo || !voz; if (voz) mudo = false; try { guardaPrueba.setItem('botPoiVoz', voz ? '1' : ''); guardaPrueba.setItem('botPoiMudo', mudo ? '1' : ''); } catch {}
        botones(); decir(); return;
      }
      if (k === 'chico') { mini(true); chico.focus({preventScroll: true}); return; }
      if (k === 'menu') { modo = 'menu'; hechas = -1; } else if (k === 'completar') { modo = 'recorrido'; saltar = {}; visto = {}; hechas = -1; }
      else if (k.startsWith('tema:')) return guiar(k.slice(5));
      else if (k === 'ant') n--; else if (k === 'sig') { if (++n >= GuiaPOI.ITEMS[guia].p.length) { n = 0; modo = 'menu'; } }
      else if (k === 'hacer') { actual.hacer[1](); if (modo !== 'recorrido') return; } else if (k === 'luego') actual.luego[1]();
      if (k === 'menu') clave = '';
      if (caja.classList.contains('bp-mini')) grande(); else latir();
    });
    let m = ''; try { m = guardaPrueba.getItem(CLAVE); } catch {}
    modo = 'menu'; pos = {x: document.documentElement.clientWidth + 20, y: innerHeight - H - 12}; if (m === 'mini') mini(true); else grande();
  }
  function desmontar() { if (caja) callar(); antes?.classList.remove('bp-luz'); caja?.remove(); caja = null; antes = meta = null; clave = ''; }
  const puede = () => !!(S.token && S.data && S.cc && !$('app').classList.contains('hidden') && typeof GuiaPOI !== 'undefined' && (esUnidadPoi() || esAdminPoi()));
  document.addEventListener('click', ev => { if (caja && !caja.contains(ev.target)) { ult = ev.target; setTimeout(latir, 60); } }, true);
  document.addEventListener('scroll', () => { if (caja) correr(); }, true);
  addEventListener('resize', () => { lugar = null; if (caja) correr(); });
  setInterval(() => {
    if (!puede()) { if (caja) desmontar(); return; }
    if (token !== S.token) { desmontar(); token = S.token; saltar = {}; visto = {}; }
    if (!caja) montar();
    // Con una ventana de diálogo abierta se hace a un lado
    const dlg = [...document.querySelectorAll('.dlg')].some(ve); if (dlg && !caja.classList.contains('bp-oculto')) callar();
    caja.classList.toggle('bp-oculto', dlg);
    if (!caja.classList.contains('bp-mini')) latir();
  }, 400);
  return {guiar, activo: () => !!caja, recorrido, limpio};
})();
