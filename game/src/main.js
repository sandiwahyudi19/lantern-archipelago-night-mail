// Lantern Archipelago — Night Mail Run
// A chase-view seaplane flight game. You fly the last mail plane of the
// archipelago: thread the glowing harbour rings, drop mail sacks over lit
// docks, ride out the crosswinds, and bring her home to the lantern runway
// before the fuel drums run dry. Three legs, one long indigo night.
//
// Controls: arrows / A,D bank and pitch · W,S throttle · mouse steers while
// held · touch drag steers, on-screen pads set throttle · Space drops mail
// early for style points · P pause · M mute · R restart leg.

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize); resize();

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const wrapAngle = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- the archipelago ----------
const ISLAND_NAMES = ['Tern Cay','Moth Reef','Brass Palm','Umbra Shoal','Sister Lantern',
  'Gull Hollow','Vesper Isle','Cinder Bank','Mira Atoll','Nocturne Cay','Pale Anchor','Ember Reef'];
function buildIslands(seed) {
  const rnd = mulberry(seed), out = [];
  for (let i = 0; i < 46; i++) {
    const z = 300 + i * 520 + rnd() * 380;
    const side = i % 3 === 0 ? (rnd() - 0.5) * 900 : (rnd() < 0.5 ? -1 : 1) * (650 + rnd() * 1500);
    out.push({ x: side, z, r: 130 + rnd() * 300, h: 26 + rnd() * 95,
      name: ISLAND_NAMES[i % ISLAND_NAMES.length], palms: 3 + (rnd() * 6 | 0),
      seed: rnd() * 1000, dock: rnd() < 0.55, hue: rnd() });
  }
  return out;
}

// Each leg: a chain of objectives. ring = fly through, dock = low pass over
// the lit pier (mail drops automatically), strip = final landing.
const LEGS = [
  { name: 'Leg 1 · First Lanterns', wind: 0.25, fuel: 100, time: 210, sky: 0,
    blurb: 'Three rings and one sleepy dock. Learn her wings.',
    goals: [ ['ring', -260, 190, 1500], ['ring', 320, 260, 3100], ['dock', -180, 0, 4700],
             ['ring', 140, 210, 6200], ['strip', 0, 0, 8000] ] },
  { name: 'Leg 2 · Crosswind Letters', wind: 0.85, fuel: 92, time: 240, sky: 1,
    blurb: 'The trade wind shoves you sideways. Two docks are waiting.',
    goals: [ ['ring', 420, 300, 1600], ['ring', -480, 180, 3300], ['dock', 260, 0, 5000],
             ['ring', -300, 340, 6600], ['dock', -420, 0, 8300], ['ring', 180, 220, 9800],
             ['strip', 0, 0, 11500] ] },
  { name: 'Leg 3 · The Long Indigo', wind: 1.35, fuel: 86, time: 270, sky: 2,
    blurb: 'Storm lanterns, thin fuel, every island awake. Bring her home.',
    goals: [ ['ring', -520, 360, 1700], ['dock', 380, 0, 3500], ['ring', 560, 200, 5300],
             ['ring', -240, 420, 7100], ['dock', -520, 0, 8900], ['ring', 300, 260, 10600],
             ['dock', 120, 0, 12200], ['strip', 0, 0, 14000] ] },
];

// ---------- state ----------
const S = {
  mode: 'title',            // title | fly | legdone | won | lost | paused
  leg: 0, score: 0, totalScore: 0, delivered: 0, rings: 0, style: 0,
  x: 0, y: 240, z: 0, heading: 0, pitch: 0, bank: 0,
  speed: 62, throttle: 0.62, fuel: 100, hull: 100, clock: 0, legTime: 0,
  goalIdx: 0, islands: [], goals: [], particles: [], sacks: [], clouds: [],
  msg: '', msgT: 0, shake: 0, flash: 0, gust: 0, gustT: 0, prop: 0,
  best: Number(localStorage.getItem('lantern-best') || 0),
  muted: false, startedAt: 0, finalStats: null, lostReason: '',
};
const keys = {};
let pointer = null;         // {x,y,id} while steering with mouse/touch
let touchThrottle = null;

function loadLeg(n, keepScore) {
  const leg = LEGS[n];
  S.leg = n; S.islands = buildIslands(1234 + n * 777);
  S.goals = leg.goals.map(([kind, x, y, z]) => ({ kind, x, y, z, done: false }));
  // keep the objective airspace clear: no island squats on a ring, dock or strip
  S.islands = S.islands.filter(isl => S.goals.every(g =>
    Math.hypot(isl.x - g.x, isl.z - g.z) > isl.r + 420));
  S.goalIdx = 0; S.x = 0; S.y = 240; S.z = 0; S.heading = 0; S.pitch = 0; S.bank = 0;
  S.speed = 64; S.throttle = 0.62; S.fuel = leg.fuel; S.hull = 100;
  S.legTime = leg.time; S.clock = 0; S.particles = []; S.sacks = [];
  S.msg = leg.name; S.msgT = 3.2; S.gust = 0; S.gustT = 4;
  if (!keepScore) { S.score = 0; S.delivered = 0; S.rings = 0; S.style = 0; }
  const rnd = mulberry(99 + n);
  S.clouds = Array.from({ length: 26 }, () => ({
    x: (rnd() - 0.5) * 4200, y: 380 + rnd() * 420, z: rnd() * 15000, r: 160 + rnd() * 320 }));
  S.mode = 'fly';
}
function say(text, t = 2.6) { S.msg = text; S.msgT = t; }
function goal() { return S.goals[S.goalIdx] || null; }

// ---------- sound (all synthesised, no files) ----------
let AC = null, engineOsc = null, engineGain = null;
function audio() {
  if (AC || S.muted) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = AC.createOscillator(); engineOsc.type = 'sawtooth';
    const filt = AC.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    engineGain = AC.createGain(); engineGain.gain.value = 0.0;
    engineOsc.connect(filt).connect(engineGain).connect(AC.destination);
    engineOsc.start();
  } catch (e) { AC = null; }
}
function blip(freq, dur = 0.16, type = 'sine', vol = 0.12, slide = 0) {
  if (!AC || S.muted) return;
  const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
}
const sndRing = () => { blip(880, 0.22, 'sine', 0.14); setTimeout(() => blip(1318, 0.3, 'sine', 0.12), 90); };
const sndDock = () => { blip(523, 0.2, 'triangle', 0.16); setTimeout(() => blip(784, 0.34, 'triangle', 0.14), 120); };
const sndThud = () => blip(90, 0.35, 'square', 0.16, -45);
const sndWin  = () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.4, 'triangle', 0.15), i * 150));

// ---------- input ----------
window.addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
  keys[e.key.toLowerCase()] = true; audio();
  if (e.key === 'Enter' || e.key === ' ') advance();
  if (e.key.toLowerCase() === 'p' && (S.mode === 'fly' || S.mode === 'paused'))
    S.mode = S.mode === 'fly' ? 'paused' : 'fly';
  if (e.key.toLowerCase() === 'm') { S.muted = !S.muted; if (engineGain) engineGain.gain.value = 0; }
  if (e.key.toLowerCase() === 'r' && (S.mode === 'fly' || S.mode === 'lost')) loadLeg(S.leg, S.leg > 0);
  if (e.key.toLowerCase() === ' ' && S.mode === 'fly') dropSack(true);
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('pointerdown', e => {
  audio(); canvas.setPointerCapture(e.pointerId);
  if (e.clientX > W - 92 && e.clientY > H - 210) { touchThrottle = e.pointerId; setThrottleFromY(e.clientY); }
  else pointer = { x: e.clientX, y: e.clientY, id: e.pointerId };
});
canvas.addEventListener('pointermove', e => {
  if (pointer && e.pointerId === pointer.id) { pointer.x = e.clientX; pointer.y = e.clientY; }
  if (touchThrottle === e.pointerId) setThrottleFromY(e.clientY);
});
const endPointer = e => {
  if (pointer && e.pointerId === pointer.id) { advance(); pointer = null; }
  if (touchThrottle === e.pointerId) touchThrottle = null;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
function setThrottleFromY(y) { S.throttle = clamp(1 - (y - (H - 210)) / 170, 0.05, 1); }
function advance() {
  if (S.mode === 'title') { S.totalScore = 0; loadLeg(0, false); }
  else if (S.mode === 'legdone') loadLeg(S.leg + 1, true);
  else if (S.mode === 'won' || S.mode === 'lost') { S.mode = 'title'; }
  else if (S.mode === 'paused') S.mode = 'fly';
}
function dropSack(manual) {
  S.sacks.push({ x: S.x, y: S.y - 6, z: S.z, vx: Math.sin(S.heading) * S.speed * 0.55,
    vz: Math.cos(S.heading) * S.speed * 0.55, vy: -4, spin: 0 });
  if (manual) { S.style++; blip(660, 0.14, 'sine', 0.08, -220); }
}

// ---------- simulation ----------
function burst(x, y, z, colour, n = 26, spread = 46) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, b = Math.random() * TAU, v = spread * (0.35 + Math.random());
    S.particles.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(b) * v * 0.7,
      vz: Math.sin(a) * v, life: 0.9 + Math.random() * 0.8, colour, r: 2 + Math.random() * 3 });
  }
}
function completeGoal(g) {
  g.done = true; S.goalIdx++;
  if (g.kind === 'ring') {
    S.rings++; S.score += 300; sndRing(); burst(g.x, g.y, g.z, '#ffd76a', 34, 60);
    say('Ring threaded  +300');
  } else if (g.kind === 'dock') {
    S.delivered++; S.score += 500; sndDock(); dropSack(false);
    burst(g.x, 26, g.z, '#7df0c8', 30, 52);
    say('Mail delivered to the dock  +500');
  } else if (g.kind === 'strip') {
    const timeBonus = Math.max(0, Math.round(S.legTime)) * 5;
    const fuelBonus = Math.round(S.fuel) * 4;
    S.score += 800 + timeBonus + fuelBonus; sndWin();
    burst(S.x, 30, S.z, '#ffe9b8', 60, 80);
    if (S.leg >= LEGS.length - 1) {
      S.totalScore = S.score; S.mode = 'won';
      if (S.score > S.best) { S.best = S.score; localStorage.setItem('lantern-best', String(S.best)); }
    } else { S.mode = 'legdone'; }
    S.finalStats = { timeBonus, fuelBonus };
    say('Touchdown on the lantern strip');
  }
  if (engineGain) engineGain.gain.value = S.mode === 'fly' ? 0.035 : 0.012;
}
function lose(reason) {
  S.mode = 'lost'; S.lostReason = reason; sndThud(); S.shake = 14;
  burst(S.x, Math.max(12, S.y), S.z, '#ff9a6a', 44, 66);
  if (engineGain) engineGain.gain.value = 0.0;
}
function update(dt) {
  S.prop += dt * (6 + S.throttle * 46);
  if (S.msgT > 0) S.msgT -= dt;
  S.shake = Math.max(0, S.shake - dt * 26);
  S.flash = Math.max(0, S.flash - dt * 2.2);
  for (const p of S.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 26 * dt; p.life -= dt; }
  S.particles = S.particles.filter(p => p.life > 0);
  for (const s of S.sacks) { s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt; s.vy -= 55 * dt; s.spin += dt * 5; }
  S.sacks = S.sacks.filter(s => s.y > 2);
  if (S.mode !== 'fly') return;

  const leg = LEGS[S.leg];
  S.clock += dt; S.legTime -= dt;
  // steering: keys, then pointer offset from centre
  let bankIn = 0, pitchIn = 0;
  if (keys['arrowleft'] || keys['a']) bankIn -= 1;
  if (keys['arrowright'] || keys['d']) bankIn += 1;
  if (keys['arrowup']) pitchIn += 1;
  if (keys['arrowdown']) pitchIn -= 1;
  if (pointer) {
    bankIn += clamp((pointer.x - W / 2) / (W * 0.32), -1, 1);
    pitchIn += clamp((H * 0.46 - pointer.y) / (H * 0.34), -1, 1);
  }
  if (keys['w'] || keys['shift']) S.throttle = clamp(S.throttle + dt * 0.55, 0.05, 1);
  if (keys['s'] || keys['control']) S.throttle = clamp(S.throttle - dt * 0.55, 0.05, 1);

  S.bank = lerp(S.bank, clamp(bankIn, -1, 1), 1 - Math.exp(-dt * 4.2));
  S.pitch = lerp(S.pitch, clamp(pitchIn, -1, 1) * 0.62, 1 - Math.exp(-dt * 3.4));
  S.heading = wrapAngle(S.heading + S.bank * dt * 0.72);

  // gusts: a slow sine plus sudden shoves on the later legs
  S.gustT -= dt;
  if (S.gustT <= 0) { S.gust = (Math.random() - 0.5) * 2 * leg.wind; S.gustT = 2.4 + Math.random() * 3.4;
    if (Math.abs(S.gust) > 0.75) say(S.gust > 0 ? 'Gust from port — crab into it' : 'Gust from starboard — crab into it', 1.8); }
  const windX = (Math.sin(S.clock * 0.35 + S.leg) * 7 + S.gust * 17) * leg.wind;

  // energy: throttle pushes, climbing bleeds speed, diving buys it back
  const target = 26 + S.throttle * 96 - Math.sin(S.pitch) * 58;
  S.speed = lerp(S.speed, clamp(target, 17, 138), 1 - Math.exp(-dt * 0.85));
  const stall = S.speed < 34;
  S.x += (Math.sin(S.heading) * S.speed + windX) * dt;
  S.z += Math.cos(S.heading) * S.speed * dt;
  S.y += (Math.sin(S.pitch) * S.speed * 0.78 - (stall ? 26 : 0)) * dt;
  S.fuel -= dt * (0.55 + S.throttle * 1.15);
  if (engineOsc && !S.muted) {
    engineOsc.frequency.value = 52 + S.throttle * 88 + S.speed * 0.22;
    engineGain.gain.value = 0.028 + S.throttle * 0.03;
  }
  if (stall && S.msgT <= 0) say('Stall warning — nose down or add throttle', 1.4);

  // ceiling and sea
  if (S.y > 720) { S.y = 720; say('Thin air up here — come back down', 1.6); }
  const g = goal();
  if (S.y <= 9) {
    const onStrip = g && g.kind === 'strip' && Math.abs(S.x - g.x) < 95 &&
      S.z > g.z - 260 && S.z < g.z + 420 && Math.abs(wrapAngle(S.heading)) < 0.55;
    if (onStrip && S.speed < 96) { S.y = 9; completeGoal(g); return; }
    if (S.speed < 46 && S.throttle < 0.35) { lose('You ditched in the lagoon, mail and all. The gulls send their regards.'); return; }
    S.y = 9; S.hull -= dt * 30; S.shake = Math.max(S.shake, 5); S.flash = 0.5;
    if (S.msgT <= 0) say('Skimming the swell — climb!', 1.5);
    if (Math.random() < dt * 22) burst(S.x, 6, S.z, '#bfe9ff', 5, 26);
  }
  // island collisions (forgiving: only the high heart of each island)
  for (const isl of S.islands) {
    const dx = S.x - isl.x, dz = S.z - isl.z, d2 = dx * dx + dz * dz;
    if (d2 < (isl.r * 0.42) ** 2 && S.y < isl.h + 8) {
      S.hull -= 34; S.shake = 12; S.flash = 0.9; sndThud();
      S.y = isl.h + 42; S.speed = Math.max(38, S.speed * 0.62);
      say('Palm tops! Hull ' + Math.max(0, Math.round(S.hull)) + '%');
      burst(S.x, S.y, S.z, '#ffb27d', 24, 50);
      break;
    }
  }
  if (S.hull <= 0) { lose('The old seaplane could take no more. She rests among the lanterns now.'); return; }
  if (S.fuel <= 0) { S.fuel = 0; S.throttle = 0.05;
    if (S.speed < 30) { lose('Out of fuel over dark water. The mail will be late tonight.'); return; }
    if (S.msgT <= 0) say('Fuel dry — glide for the strip!', 1.8); }
  if (S.legTime <= 0) { lose('Dawn caught you still flying. The night mail must land before first light.'); return; }

  // objectives
  if (g) {
    const dx = S.x - g.x, dy = S.y - g.y, dz = S.z - g.z;
    if (g.kind === 'ring' && Math.hypot(dx, dy, dz) < 78) completeGoal(g);
    else if (g.kind === 'dock' && Math.hypot(dx, dz) < 120 && S.y < 120) completeGoal(g);
    else if (dz > 700 && g.kind !== 'strip') { // sailed past it: loop back is allowed, but say so
      if (S.msgT <= 0) say('That marker is behind you — bank around', 1.8);
    }
  }
}

// ---------- rendering ----------
const SKIES = [
  { top: '#1b2f5e', mid: '#3c4f8f', hor: '#e8906a', sea: '#173d63', sea2: '#0d2a49' },
  { top: '#101c44', mid: '#2c3a78', hor: '#c96a7d', sea: '#123354', sea2: '#0a2240' },
  { top: '#070f30', mid: '#1c2560', hor: '#7a4a86', sea: '#0c2748', sea2: '#071a33' },
];
const STARS = (() => { const r = mulberry(4242);
  return Array.from({ length: 220 }, () => ({ x: r(), y: r() * 0.62, r: 0.6 + r() * 1.7, tw: r() * TAU })); })();

// World -> screen. Camera sits behind/above the plane, looking along heading.
function project(wx, wy, wz) {
  const dx = wx - S.x, dz = wz - S.z;
  const sin = Math.sin(-S.heading), cos = Math.cos(-S.heading);
  const rx = dx * cos - dz * sin, rz = dx * sin + dz * cos;
  if (rz < 6) return null;
  const f = H * 1.05;
  const horizon = H * 0.46 + Math.sin(S.pitch) * H * 0.34;
  return { x: W / 2 + (rx / rz) * f, y: horizon - ((wy - S.y) / rz) * f,
           s: f / rz, depth: rz, rx };
}
function drawSky(t) {
  const sky = SKIES[LEGS[S.leg].sky];
  const horizon = H * 0.46 + Math.sin(S.pitch) * H * 0.34;
  const g = ctx.createLinearGradient(0, 0, 0, horizon * 1.25);
  g.addColorStop(0, sky.top); g.addColorStop(0.62, sky.mid); g.addColorStop(1, sky.hor);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, horizon + 2);
  // stars fade near the horizon glow
  for (const st of STARS) {
    const a = clamp(1 - st.y * 1.5, 0.08, 1) * (0.65 + 0.35 * Math.sin(t * 1.7 + st.tw));
    ctx.fillStyle = `rgba(255,246,220,${a.toFixed(3)})`;
    ctx.beginPath(); ctx.arc(((st.x - S.heading * 0.06) % 1 + 1) % 1 * W, st.y * horizon, st.r, 0, TAU); ctx.fill();
  }
  // moon with a halo, fixed to the north-east so it works as a compass
  const mx = W / 2 + wrapAngle(0.65 - S.heading) * W * 0.85, my = horizon * 0.3;
  if (mx > -90 && mx < W + 90) {
    const halo = ctx.createRadialGradient(mx, my, 8, mx, my, 110);
    halo.addColorStop(0, 'rgba(255,240,200,0.5)'); halo.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = halo; ctx.fillRect(mx - 110, my - 110, 220, 220);
    ctx.fillStyle = '#fdf3d0'; ctx.beginPath(); ctx.arc(mx, my, 30, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(210,190,150,0.55)';
    ctx.beginPath(); ctx.arc(mx - 9, my - 6, 6, 0, TAU); ctx.arc(mx + 11, my + 9, 4.4, 0, TAU); ctx.fill();
  }
  // sea
  const sg = ctx.createLinearGradient(0, horizon, 0, H);
  sg.addColorStop(0, sky.sea); sg.addColorStop(1, sky.sea2);
  ctx.fillStyle = sg; ctx.fillRect(0, horizon, W, H - horizon);
  // moon-glitter lane + moving swell lines give the speed cue
  ctx.fillStyle = 'rgba(255,238,190,0.10)';
  ctx.beginPath();
  ctx.moveTo(mx - 14, horizon); ctx.lineTo(mx + 14, horizon);
  ctx.lineTo(mx + W * 0.16, H); ctx.lineTo(mx - W * 0.16, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(190,225,255,0.16)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 15; i++) {
    const zz = ((i * 190 - (S.z % 190)) + 2850) % 2850 + 60;
    const p1 = project(S.x - 2600, 0, S.z + zz), p2 = project(S.x + 2600, 0, S.z + zz);
    if (p1 && p2) { ctx.globalAlpha = clamp(1 - zz / 2850, 0.06, 0.8);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
  return horizon;
}
function drawIsland(isl, t) {
  const base = project(isl.x, 0, isl.z);
  if (!base || base.depth > 5200) return;
  const wHalf = isl.r * base.s, peak = isl.h * base.s;
  if (base.x + wHalf < -60 || base.x - wHalf > W + 60) return;
  const rnd = mulberry(isl.seed * 1000 | 0);
  // sand rim, then the dark green heart
  ctx.fillStyle = 'rgba(232,205,150,0.9)';
  ctx.beginPath(); ctx.ellipse(base.x, base.y, wHalf, Math.max(2, wHalf * 0.16), 0, 0, TAU); ctx.fill();
  const grad = ctx.createLinearGradient(0, base.y - peak, 0, base.y);
  grad.addColorStop(0, isl.hue > 0.5 ? '#2e6b4f' : '#27604a'); grad.addColorStop(1, '#14382c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(base.x - wHalf * 0.92, base.y);
  ctx.quadraticCurveTo(base.x - wHalf * 0.4, base.y - peak * (0.75 + rnd() * 0.3), base.x, base.y - peak);
  ctx.quadraticCurveTo(base.x + wHalf * 0.45, base.y - peak * 0.8, base.x + wHalf * 0.92, base.y);
  ctx.closePath(); ctx.fill();
  if (base.depth < 2600) {
    // palm silhouettes
    ctx.strokeStyle = '#0d2b20'; ctx.lineWidth = Math.max(1, base.s * 2.4);
    for (let i = 0; i < isl.palms; i++) {
      const px = base.x + (rnd() - 0.5) * wHalf * 1.15;
      const py = base.y - peak * (0.35 + rnd() * 0.5), ph = base.s * (16 + rnd() * 16);
      ctx.beginPath(); ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + ph * 0.18, py - ph * 0.7, px + ph * 0.34, py - ph); ctx.stroke();
      for (let f = 0; f < 5; f++) {
        const a = -0.4 - f * 0.55;
        ctx.beginPath(); ctx.moveTo(px + ph * 0.34, py - ph);
        ctx.quadraticCurveTo(px + ph * 0.34 + Math.cos(a) * ph * 0.55, py - ph + Math.sin(a) * ph * 0.4 - ph * 0.18,
          px + ph * 0.34 + Math.cos(a) * ph * 0.8, py - ph + Math.sin(a) * ph * 0.55 + ph * 0.12);
        ctx.stroke();
      }
    }
    // village lanterns twinkle
    for (let i = 0; i < 7; i++) {
      const lx = base.x + (rnd() - 0.5) * wHalf * 1.3, ly = base.y - rnd() * peak * 0.4 - 2;
      const tw = 0.55 + 0.45 * Math.sin(t * 2.4 + isl.seed + i * 1.7);
      ctx.fillStyle = `rgba(255,196,92,${(0.85 * tw).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(lx, ly, Math.max(1.1, base.s * 2.6), 0, TAU); ctx.fill();
    }
    if (isl.dock) { // pier with two lamps reaching into the water
      ctx.strokeStyle = '#4a3421'; ctx.lineWidth = Math.max(1.4, base.s * 3.4);
      ctx.beginPath(); ctx.moveTo(base.x + wHalf * 0.5, base.y);
      ctx.lineTo(base.x + wHalf * 0.95, base.y + wHalf * 0.13); ctx.stroke();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.arc(base.x + wHalf * 0.95, base.y + wHalf * 0.1, Math.max(1.4, base.s * 3), 0, TAU); ctx.fill();
    }
  }
}

function drawGoal(g, t, isNext) {
  if (g.done) return;
  if (g.kind === 'ring') {
    const p = project(g.x, g.y, g.z); if (!p) return;
    const r = 74 * p.s;
    const pulse = 1 + Math.sin(t * 3.2) * 0.045;
    ctx.save(); ctx.translate(p.x, p.y);
    const glow = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.7);
    glow.addColorStop(0, isNext ? 'rgba(255,205,92,0.30)' : 'rgba(160,190,255,0.12)');
    glow.addColorStop(1, 'rgba(255,205,92,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, TAU); ctx.fill();
    ctx.lineWidth = Math.max(2.4, 9 * p.s);
    ctx.strokeStyle = isNext ? '#ffd76a' : 'rgba(170,200,255,0.75)';
    ctx.beginPath(); ctx.arc(0, 0, r * pulse, 0, TAU); ctx.stroke();
    ctx.lineWidth = Math.max(1.2, 3.4 * p.s); ctx.strokeStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.9 * pulse, 0, TAU); ctx.stroke();
    // lantern beads around the hoop
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU + t * 0.5;
      ctx.fillStyle = i % 2 ? '#ff9a5c' : '#ffe9b8';
      ctx.beginPath(); ctx.arc(Math.cos(a) * r * pulse, Math.sin(a) * r * pulse,
        Math.max(1.6, 5.2 * p.s), 0, TAU); ctx.fill();
    }
    ctx.restore();
  } else if (g.kind === 'dock') {
    const p = project(g.x, 0, g.z); if (!p) return;
    const wHalf = 150 * p.s;
    ctx.fillStyle = '#e8cd96';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, wHalf, Math.max(2, wHalf * 0.15), 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1d4d38';
    ctx.beginPath(); ctx.moveTo(p.x - wHalf * 0.85, p.y);
    ctx.quadraticCurveTo(p.x, p.y - 58 * p.s, p.x + wHalf * 0.85, p.y); ctx.closePath(); ctx.fill();
    // pier, hut, and a beacon column so the drop zone reads from far away
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = Math.max(2, 7 * p.s);
    ctx.beginPath(); ctx.moveTo(p.x - wHalf * 0.2, p.y); ctx.lineTo(p.x - wHalf * 0.75, p.y + wHalf * 0.16); ctx.stroke();
    ctx.fillStyle = '#7a4a2b'; const hw = 34 * p.s;
    ctx.fillRect(p.x - hw / 2, p.y - 40 * p.s, hw, 30 * p.s);
    ctx.fillStyle = '#a33f2e';
    ctx.beginPath(); ctx.moveTo(p.x - hw * 0.72, p.y - 40 * p.s);
    ctx.lineTo(p.x, p.y - 62 * p.s); ctx.lineTo(p.x + hw * 0.72, p.y - 40 * p.s); ctx.closePath(); ctx.fill();
    if (isNext) {
      const beam = ctx.createLinearGradient(0, p.y - 340 * p.s, 0, p.y);
      beam.addColorStop(0, 'rgba(125,240,200,0)'); beam.addColorStop(1, 'rgba(125,240,200,0.34)');
      ctx.fillStyle = beam;
      ctx.fillRect(p.x - 13 * p.s, p.y - 340 * p.s, 26 * p.s, 340 * p.s);
      ctx.strokeStyle = 'rgba(125,240,200,0.9)'; ctx.lineWidth = Math.max(1.6, 3.6 * p.s);
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 118 * p.s, 20 * p.s, 0, 0, TAU); ctx.stroke();
    }
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(p.x - wHalf * 0.75, p.y + wHalf * 0.13, Math.max(1.8, 4.6 * p.s), 0, TAU); ctx.fill();
  } else if (g.kind === 'strip') {
    // lantern runway: two rows of lights converging, threshold bar, hut
    const near = project(g.x, 0, g.z - 240), far = project(g.x, 0, g.z + 430);
    if (!near || !far) return;
    ctx.fillStyle = 'rgba(38,44,58,0.96)';
    ctx.beginPath();
    ctx.moveTo(near.x - 86 * near.s, near.y); ctx.lineTo(near.x + 86 * near.s, near.y);
    ctx.lineTo(far.x + 86 * far.s, far.y); ctx.lineTo(far.x - 86 * far.s, far.y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,243,207,0.85)'; ctx.lineWidth = Math.max(1.2, 3 * near.s);
    ctx.setLineDash([16 * near.s, 13 * near.s]);
    ctx.beginPath(); ctx.moveTo(near.x, near.y); ctx.lineTo(far.x, far.y); ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i <= 8; i++) {
      const zz = g.z - 240 + i * 84;
      for (const side of [-1, 1]) {
        const p = project(g.x + side * 92, 0, zz); if (!p) continue;
        const tw = 0.7 + 0.3 * Math.sin(t * 3 + i);
        ctx.fillStyle = `rgba(255,205,92,${tw.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y - 5 * p.s, Math.max(1.7, 5 * p.s), 0, TAU); ctx.fill();
      }
    }
    if (isNext) { // approach chevrons in the air
      ctx.strokeStyle = 'rgba(125,240,200,0.85)'; ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const p = project(g.x, 120 - i * 34, g.z - 620 + i * 190);
        if (!p || p.depth < 300) continue;
        const w2 = 30 * p.s;
        ctx.beginPath(); ctx.moveTo(p.x - w2, p.y - w2 * 0.4);
        ctx.lineTo(p.x, p.y + w2 * 0.25); ctx.lineTo(p.x + w2, p.y - w2 * 0.4); ctx.stroke();
      }
    }
  }
}
function drawClouds() {
  const sorted = [...S.clouds].sort((a, b) =>
    ((b.x - S.x) ** 2 + (b.z - S.z) ** 2) - ((a.x - S.x) ** 2 + (a.z - S.z) ** 2));
  for (const c of sorted) {
    const p = project(c.x, c.y, c.z);
    if (!p || p.depth > 6000) continue;
    const r = c.r * p.s;
    ctx.fillStyle = 'rgba(214,224,248,0.16)';
    for (const [ox, oy, rr] of [[0, 0, 1], [-0.62, 0.14, 0.68], [0.6, 0.12, 0.74], [0.05, -0.3, 0.6]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * r, p.y + oy * r * 0.4, r * rr, r * rr * 0.34, 0, 0, TAU); ctx.fill();
    }
  }
}
function drawParticlesAndSacks() {
  for (const s of S.sacks) {
    const p = project(s.x, s.y, s.z); if (!p) continue;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.sin(s.spin) * 0.5);
    const w2 = 15 * p.s;
    ctx.fillStyle = '#c98f4e'; ctx.fillRect(-w2 / 2, -w2 * 0.36, w2, w2 * 0.72);
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = Math.max(1, 2 * p.s);
    ctx.strokeRect(-w2 / 2, -w2 * 0.36, w2, w2 * 0.72);
    ctx.beginPath(); ctx.moveTo(-w2 / 2, 0); ctx.lineTo(w2 / 2, 0); ctx.stroke();
    ctx.restore();
  }
  for (const p of S.particles) {
    const q = project(p.x, p.y, p.z); if (!q) continue;
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1.2, p.r * q.s), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
// The seaplane, seen from behind and slightly above: high wing, twin floats,
// lantern-red tail, spinning prop blur, navigation lights.
function drawPlane(t) {
  const bob = Math.sin(t * 2.1) * 3.2;
  const px = W / 2 + S.bank * W * 0.045, py = H * 0.66 + bob + S.pitch * H * 0.035;
  const u = Math.min(W, H) / 46;               // one design unit
  ctx.save(); ctx.translate(px, py); ctx.rotate(S.bank * 0.52);
  // soft shadow-glow of the lanterns she carries
  const glow = ctx.createRadialGradient(0, 0, u * 2, 0, 0, u * 15);
  glow.addColorStop(0, 'rgba(255,205,110,0.20)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = glow; ctx.fillRect(-u * 15, -u * 15, u * 30, u * 30);
  // main wing
  const wingGrad = ctx.createLinearGradient(-u * 13, 0, u * 13, 0);
  wingGrad.addColorStop(0, '#d8553a'); wingGrad.addColorStop(0.5, '#f07a4e'); wingGrad.addColorStop(1, '#d8553a');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-u * 13.4, u * 0.9); ctx.quadraticCurveTo(-u * 13.8, -u * 1.5, -u * 11.8, -u * 1.7);
  ctx.lineTo(u * 11.8, -u * 1.7); ctx.quadraticCurveTo(u * 13.8, -u * 1.5, u * 13.4, u * 0.9);
  ctx.quadraticCurveTo(0, u * 2.1, -u * 13.4, u * 0.9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9b8';
  ctx.fillRect(-u * 13.2, -u * 0.55, u * 3.1, u * 0.85); ctx.fillRect(u * 10.1, -u * 0.55, u * 3.1, u * 0.85);
  // fuselage
  const bodyGrad = ctx.createLinearGradient(0, -u * 3.4, 0, u * 4.6);
  bodyGrad.addColorStop(0, '#fdf6e3'); bodyGrad.addColorStop(0.55, '#f3dfba'); bodyGrad.addColorStop(1, '#caa26a');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -u * 3.6);
  ctx.bezierCurveTo(u * 2.5, -u * 3.2, u * 2.7, u * 0.6, u * 2.0, u * 3.4);
  ctx.quadraticCurveTo(u * 1.2, u * 4.7, 0, u * 4.8);
  ctx.quadraticCurveTo(-u * 1.2, u * 4.7, -u * 2.0, u * 3.4);
  ctx.bezierCurveTo(-u * 2.7, u * 0.6, -u * 2.5, -u * 3.2, 0, -u * 3.6);
  ctx.closePath(); ctx.fill();
  // cabin glass with the pilot's silhouette
  ctx.fillStyle = '#20355c';
  ctx.beginPath(); ctx.ellipse(0, -u * 1.55, u * 1.72, u * 1.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(160,205,255,0.5)';
  ctx.beginPath(); ctx.ellipse(-u * 0.55, -u * 2.05, u * 0.62, u * 0.95, -0.35, 0, TAU); ctx.fill();
  ctx.fillStyle = '#141c30';
  ctx.beginPath(); ctx.arc(0, -u * 1.35, u * 0.62, 0, TAU); ctx.fill();
  ctx.fillRect(-u * 0.85, -u * 0.95, u * 1.7, u * 0.9);
  // mail stripe + roundel
  ctx.fillStyle = '#c93b2e'; ctx.fillRect(-u * 2.15, u * 1.15, u * 4.3, u * 0.95);
  ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(0, u * 2.85, u * 0.78, 0, TAU); ctx.fill();
  ctx.fillStyle = '#20355c'; ctx.font = `bold ${Math.round(u * 1.05)}px Georgia,serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✉', 0, u * 2.9);
  // tailplane + fin
  ctx.fillStyle = '#d8553a';
  ctx.beginPath();
  ctx.moveTo(-u * 5.4, u * 4.5); ctx.lineTo(u * 5.4, u * 4.5); ctx.lineTo(u * 4.4, u * 5.9);
  ctx.lineTo(-u * 4.4, u * 5.9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b93a2c';
  ctx.beginPath(); ctx.moveTo(0, u * 2.2); ctx.lineTo(u * 0.5, u * 5.6); ctx.lineTo(-u * 0.5, u * 5.6);
  ctx.closePath(); ctx.fill();
  // struts and twin floats
  ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = u * 0.34;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * u * 1.6, u * 2.6); ctx.lineTo(side * u * 3.1, u * 5.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * u * 4.6, u * 0.4); ctx.lineTo(side * u * 3.1, u * 5.6); ctx.stroke();
    const fg = ctx.createLinearGradient(0, u * 5.4, 0, u * 7.4);
    fg.addColorStop(0, '#f7e8c8'); fg.addColorStop(1, '#b98d54');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(side * u * 3.1 - u * 0.95, u * 6.9);
    ctx.quadraticCurveTo(side * u * 3.1 - u * 1.0, u * 5.5, side * u * 3.1, u * 5.45);
    ctx.quadraticCurveTo(side * u * 3.1 + u * 1.0, u * 5.5, side * u * 3.1 + u * 0.95, u * 6.9);
    ctx.quadraticCurveTo(side * u * 3.1, u * 7.55, side * u * 3.1 - u * 0.95, u * 6.9);
    ctx.closePath(); ctx.fill();
  }
  // prop blur disc at the nose (seen edge-on from behind: a shimmering arc)
  ctx.strokeStyle = `rgba(240,240,235,${0.24 + S.throttle * 0.3})`;
  ctx.lineWidth = u * 0.55;
  ctx.beginPath(); ctx.ellipse(0, -u * 3.75, u * 3.4, u * 0.62, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(60,50,40,0.75)'; ctx.lineWidth = u * 0.42;
  const pa = S.prop;
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * u * 3.3, -u * 3.75 + Math.sin(pa) * u * 0.58);
  ctx.lineTo(-Math.cos(pa) * u * 3.3, -u * 3.75 - Math.sin(pa) * u * 0.58); ctx.stroke();
  // navigation lights: port red, starboard green, tail white strobe
  const strobe = (t % 1.1) < 0.07 ? 1 : 0.25;
  for (const [lx, colour] of [[-u * 13.4, '#ff4a3d'], [u * 13.4, '#3dff7a']]) {
    ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(lx, -u * 0.4, u * 0.5, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = `rgba(255,255,255,${strobe})`;
  ctx.beginPath(); ctx.arc(0, u * 5.9, u * 0.42, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------- HUD & screens ----------
function panel(x, y, w, h, r = 12) {
  ctx.fillStyle = 'rgba(8,18,38,0.62)';
  ctx.strokeStyle = 'rgba(255,215,140,0.35)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
}
function gauge(cx, cy, r, frac, label, value, colour) {
  ctx.save(); ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(10,22,44,0.78)';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,140,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.78 + i / 10 * Math.PI * 1.44;
    ctx.strokeStyle = 'rgba(255,240,210,0.6)'; ctx.lineWidth = i % 5 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
    ctx.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); ctx.stroke();
  }
  const na = Math.PI * 0.78 + clamp(frac, 0, 1) * Math.PI * 1.44;
  ctx.strokeStyle = colour; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(na) * r * 0.78, Math.sin(na) * r * 0.78); ctx.stroke();
  ctx.fillStyle = '#ffe9b8'; ctx.beginPath(); ctx.arc(0, 0, r * 0.1, 0, TAU); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e0'; ctx.font = `bold ${Math.round(r * 0.42)}px "Trebuchet MS",sans-serif`;
  ctx.fillText(value, 0, r * 0.62);
  ctx.fillStyle = 'rgba(255,233,184,0.8)'; ctx.font = `${Math.round(r * 0.3)}px "Trebuchet MS",sans-serif`;
  ctx.fillText(label, 0, -r * 0.42);
  ctx.restore();
}
function bar(x, y, w, frac, colour, label) {
  ctx.fillStyle = 'rgba(10,22,44,0.7)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x + 1.5, y + 1.5, (w - 3) * clamp(frac, 0, 1), 10, 5); ctx.fill(); }
  ctx.fillStyle = '#fff6e0'; ctx.font = 'bold 11px "Trebuchet MS",sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 2, y - 9);
}
const COMPASS = ['N','NE','E','SE','S','SW','W','NW'];
function drawHUD(t) {
  const g = goal();
  // top-left: leg, score, objective
  panel(14, 14, Math.min(360, W * 0.44), 92);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 17px Georgia,serif';
  ctx.fillText(LEGS[S.leg].name, 28, 40);
  ctx.fillStyle = '#fff6e0'; ctx.font = '15px "Trebuchet MS",sans-serif';
  const label = !g ? 'Route complete' :
    g.kind === 'ring' ? 'Thread the lantern ring' :
    g.kind === 'dock' ? 'Drop mail at the lit dock (fly low)' : 'Land on the lantern strip';
  ctx.fillText(label, 28, 63);
  ctx.fillStyle = 'rgba(255,233,184,0.85)'; ctx.font = '13.5px "Trebuchet MS",sans-serif';
  ctx.fillText(`Score ${S.score}   ·   Mail ${S.delivered}   ·   Rings ${S.rings}`, 28, 86);
  // objective pips
  S.goals.forEach((gg, i) => {
    ctx.fillStyle = gg.done ? '#7df0c8' : i === S.goalIdx ? '#ffd76a' : 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(30 + i * 19, 98, i === S.goalIdx ? 5.4 : 4.2, 0, TAU); ctx.fill();
  });
  // top-centre compass ribbon
  const cw = Math.min(430, W * 0.46), cx0 = W / 2 - cw / 2;
  panel(cx0, 14, cw, 44);
  ctx.save(); ctx.beginPath(); ctx.roundRect(cx0, 14, cw, 44, 12); ctx.clip();
  const hdgDeg = ((S.heading * 180 / Math.PI) % 360 + 360) % 360;
  for (let d = -70; d <= 70; d += 5) {
    const deg = Math.round((hdgDeg + d) / 5) * 5;
    const x = W / 2 + (deg - hdgDeg) * (cw / 130);
    if (x < cx0 + 8 || x > cx0 + cw - 8) continue;
    const norm = ((deg % 360) + 360) % 360;
    ctx.strokeStyle = 'rgba(255,240,210,0.75)'; ctx.lineWidth = norm % 45 === 0 ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, 44); ctx.lineTo(x, norm % 45 === 0 ? 32 : 38); ctx.stroke();
    if (norm % 45 === 0) {
      ctx.fillStyle = norm === 0 ? '#ffd76a' : '#fff6e0';
      ctx.font = 'bold 14px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(COMPASS[norm / 45], x, 29);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, 14); ctx.lineTo(W / 2 + 7, 14); ctx.lineTo(W / 2, 25); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff6e0'; ctx.font = 'bold 12.5px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(hdgDeg)).padStart(3, '0') + '°', W / 2, 54);
  // top-right: clock to dawn
  panel(W - 168, 14, 154, 62);
  ctx.textAlign = 'center';
  ctx.fillStyle = S.legTime < 35 ? '#ff9a6a' : '#fff6e0';
  ctx.font = 'bold 24px "Trebuchet MS",sans-serif';
  const mm = Math.max(0, Math.floor(S.legTime / 60)), ss = Math.max(0, Math.floor(S.legTime % 60));
  ctx.fillText(`${mm}:${String(ss).padStart(2, '0')}`, W - 91, 46);
  ctx.fillStyle = 'rgba(255,233,184,0.8)'; ctx.font = '11.5px "Trebuchet MS",sans-serif';
  ctx.fillText('UNTIL DAWN', W - 91, 65);
  // bottom-left instruments: airspeed + altimeter
  const gr = clamp(Math.min(W, H) * 0.085, 44, 74);
  gauge(24 + gr, H - 26 - gr, gr, S.speed / 140, 'KNOTS', String(Math.round(S.speed)), '#ffd76a');
  gauge(44 + gr * 3, H - 26 - gr, gr, S.y / 720, 'ALT FT', String(Math.round(S.y * 4)), '#7df0c8');
  // bottom-centre bars
  const bw = clamp(W * 0.2, 130, 220), bx = W / 2 - bw / 2;
  bar(bx, H - 58, bw, S.fuel / 100, S.fuel < 22 ? '#ff7a5c' : '#ffb84e', 'FUEL');
  bar(bx, H - 30, bw, S.hull / 100, S.hull < 35 ? '#ff7a5c' : '#7df0c8', 'HULL');
  // bottom-right throttle lever (also the touch pad)
  const tx = W - 82, ty = H - 210, th = 170;
  panel(tx - 14, ty - 16, 62, th + 44, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(tx + 8, ty, 14, th, 7); ctx.fill();
  ctx.fillStyle = '#ffb84e';
  ctx.beginPath(); ctx.roundRect(tx + 8, ty + th * (1 - S.throttle), 14, th * S.throttle, 7); ctx.fill();
  ctx.fillStyle = '#fff6e0'; ctx.beginPath();
  ctx.arc(tx + 15, ty + th * (1 - S.throttle), 13, 0, TAU); ctx.fill();
  ctx.fillStyle = '#20355c'; ctx.font = 'bold 12px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(Math.round(S.throttle * 100) + '%', tx + 15, ty + th * (1 - S.throttle) + 4);
  ctx.fillStyle = 'rgba(255,233,184,0.85)'; ctx.font = '11px "Trebuchet MS",sans-serif';
  ctx.fillText('THROTTLE', tx + 15, ty + th + 24);
  // next-objective arrow + range, pinned to the screen edge when off-view
  if (g && S.mode === 'fly') {
    const p = project(g.x, g.kind === 'ring' ? g.y : 60, g.z);
    const dist = Math.round(Math.hypot(S.x - g.x, S.z - g.z) / 10) * 10;
    let ax, ay, ang;
    if (p && p.x > 50 && p.x < W - 50 && p.y > 80 && p.y < H - 60) {
      ax = p.x; ay = p.y - 58; ang = Math.PI / 2;
      ctx.fillStyle = 'rgba(8,18,38,0.66)';
      ctx.beginPath(); ctx.roundRect(ax - 44, ay - 30, 88, 22, 8); ctx.fill();
      ctx.fillStyle = '#ffe9b8'; ctx.font = 'bold 13px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(dist + ' m', ax, ay - 15);
    } else {
      const bearing = Math.atan2(g.x - S.x, g.z - S.z);
      const rel = wrapAngle(bearing - S.heading);
      ax = W / 2 + Math.sin(rel) * W * 0.38;
      ay = H * 0.4 - Math.cos(rel) * H * 0.24;
      ang = Math.atan2(Math.cos(rel), Math.sin(rel)) + Math.PI / 2;
      ctx.fillStyle = 'rgba(8,18,38,0.66)';
      ctx.beginPath(); ctx.roundRect(ax - 44, ay + 16, 88, 22, 8); ctx.fill();
      ctx.fillStyle = '#ffe9b8'; ctx.font = 'bold 13px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(dist + ' m', ax, ay + 31);
    }
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang + Math.sin(t * 4) * 0.08);
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(-11, -8); ctx.lineTo(0, -2); ctx.lineTo(11, -8);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  // centre message toast
  if (S.msgT > 0 && S.msg) {
    ctx.globalAlpha = clamp(S.msgT, 0, 1);
    ctx.font = 'bold 21px Georgia,serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText(S.msg).width;
    panel(W / 2 - tw / 2 - 22, H * 0.16, tw + 44, 42, 14);
    ctx.fillStyle = '#ffe9b8'; ctx.fillText(S.msg, W / 2, H * 0.16 + 29);
    ctx.globalAlpha = 1;
  }
  if (S.flash > 0) { ctx.fillStyle = `rgba(255,90,60,${(S.flash * 0.28).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
}
function bigTitle(lines, sub, prompt, t) {
  ctx.textAlign = 'center';
  lines.forEach((line, i) => {
    ctx.font = `bold ${Math.round(clamp(W * 0.062, 34, 76))}px Georgia,serif`;
    ctx.fillStyle = 'rgba(6,12,28,0.55)';
    ctx.fillText(line, W / 2 + 3, H * 0.2 + i * clamp(W * 0.07, 40, 84) + 3);
    const grad = ctx.createLinearGradient(0, H * 0.13, 0, H * 0.34);
    grad.addColorStop(0, '#fff6e0'); grad.addColorStop(1, '#ffc46a');
    ctx.fillStyle = grad;
    ctx.fillText(line, W / 2, H * 0.2 + i * clamp(W * 0.07, 40, 84));
  });
  ctx.font = `${Math.round(clamp(W * 0.02, 14, 21))}px "Trebuchet MS",sans-serif`;
  ctx.fillStyle = '#e8f0ff';
  sub.split('\n').forEach((line, i) => ctx.fillText(line, W / 2, H * 0.47 + i * 27));
  const pulse = 0.72 + 0.28 * Math.sin(t * 3.4);
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 21px "Trebuchet MS",sans-serif'; ctx.fillStyle = '#ffd76a';
  ctx.fillText(prompt, W / 2, H * 0.47 + sub.split('\n').length * 27 + 86);
  ctx.globalAlpha = 1;
}
function drawScreens(t) {
  if (S.mode === 'title') {
    bigTitle(['LANTERN ARCHIPELAGO', 'Night Mail Run'],
      'Fly the last mail seaplane across a lantern-lit archipelago.\n' +
      'Thread the glowing rings · drop mail over lit docks · land before dawn.\n' +
      'Arrows / A,D steer · W,S throttle · hold mouse or drag to steer · Space style-drop\n' +
      'P pause · M mute · R restart leg' + (S.best ? `   ·   Best score ${S.best}` : ''),
      'Press Enter or tap to take off', t);
  } else if (S.mode === 'legdone') {
    const next = LEGS[S.leg + 1];
    bigTitle(['Leg complete'], `${LEGS[S.leg].name} delivered. Score ${S.score}.\n` +
      `Next: ${next.name} — ${next.blurb}`, 'Press Enter for the next leg', t);
  } else if (S.mode === 'won') {
    bigTitle(['The mail is home'], `All three legs flown before dawn.\n` +
      `Final score ${S.score} · ${S.delivered} docks served · ${S.rings} rings threaded\n` +
      `Best score ${S.best}`, 'Press Enter to fly again', t);
  } else if (S.mode === 'lost') {
    bigTitle(['Down in the dark'], `${S.lostReason}\nScore ${S.score} · reached ${LEGS[S.leg].name}`,
      'Press R to retry the leg, Enter for the title', t);
  } else if (S.mode === 'paused') {
    bigTitle(['Paused'], 'The lanterns wait for no one — well, just this once.',
      'Press P to resume', t);
  }
}

// ---------- scene ----------
function drawScene(t) {
  ctx.save();
  if (S.shake > 0) ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
  drawSky(t);
  // distant islands first, then goals, clouds, effects, and the plane
  const sorted = [...S.islands].sort((a, b) =>
    ((b.x - S.x) ** 2 + (b.z - S.z) ** 2) - ((a.x - S.x) ** 2 + (a.z - S.z) ** 2));
  for (const isl of sorted) drawIsland(isl, t);
  const g = goal();
  for (const gg of S.goals) if (gg !== g) drawGoal(gg, t, false);
  if (g) drawGoal(g, t, true);
  drawClouds();
  drawParticlesAndSacks();
  drawPlane(t);
  ctx.restore();
  if (S.mode === 'fly' || S.mode === 'paused') drawHUD(t);
  drawScreens(t);
}

// Deterministic poses for the maker's screenshots (?shot=ring|dock|strip|title).
// These are the real game rendering real state, just parked at a photogenic
// moment with the engine idling.
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  loadLeg(shot === 'strip' ? 2 : shot === 'dock' ? 1 : 0, false);
  S.score = 1450; S.delivered = 2; S.rings = 3;
  if (shot === 'title') { S.mode = 'title'; S.x = 90; S.z = 260; S.y = 265; S.bank = 0.2; S.heading = -0.04; }
  if (shot === 'ring') { S.x = -150; S.y = 205; S.z = 760; S.bank = 0.3; S.heading = -0.1; }
  if (shot === 'dock') { S.goalIdx = 2; S.x = 140; S.y = 150; S.z = 4250; S.bank = -0.2; S.heading = 0.09; }
  if (shot === 'strip') { S.goalIdx = S.goals.length - 1; S.x = -30; S.y = 105; S.z = 13260;
    S.bank = 0.08; S.speed = 58; S.throttle = 0.34; }
  S.msg = ''; S.msgT = 0;
} else {
  loadLeg(0, false); S.mode = 'title'; S.z = 500; S.y = 255; S.bank = 0.18;
}

// Small hook so automated playtests can verify the win path end to end.
window.__lantern = { state: S, loadLeg, completeGoal, goal, LEGS };

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  if (!shot) update(dt);
  else { S.prop += dt * 30; }
  drawScene(now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
