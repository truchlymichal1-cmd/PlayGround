(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const minimap = $('minimap');
  const mapCtx = minimap?.getContext('2d');

  let running = false;
  let paused = false;
  let duo = false;
  let muted = false;
  let lastFrame = performance.now();
  let elapsed = 0;
  let audioContext = null;

  const keys = new Set();
  const touch = { x: 0, y: 0, run: false };
  const world = { w: 1800, h: 1200 };
  const camera = { x: 0, y: 0 };

  const state = {
    players: [],
    fuses: [
      { index: 0, x: 420, y: 720, found: false },
      { index: 1, x: 1320, y: 410, found: false },
      { index: 2, x: 1450, y: 930, found: false }
    ],
    rex: { x: 900, y: 950, vx: 0, vy: 0, angle: 0 },
    installed: 0,
    doorOpen: false,
    ended: false
  };

  const HOUSE = { x: 760, y: 145, w: 280, h: 190 };
  const EXIT = { x: 820, y: 105, w: 160, h: 38 };

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.floor(innerWidth * dpr);
    canvas.height = Math.floor(innerHeight * dpr);
    canvas.style.width = innerWidth + 'px';
    canvas.style.height = innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function reset() {
    duo = duo;
    state.players = [{ x: 900, y: 350, r: 12, color: '#b8d89a', alive: true, energy: 100, name: 'MARA' }];
    if (duo) state.players.push({ x: 930, y: 350, r: 12, color: '#e6b56a', alive: true, energy: 100, name: 'ROWAN' });
    state.fuses.forEach(f => f.found = false);
    state.rex.x = 900; state.rex.y = 950; state.rex.vx = 0; state.rex.vy = 0;
    state.installed = 0; state.doorOpen = false; state.ended = false;
    elapsed = 0; paused = false;
    $('pause-screen').hidden = true;
    $('end-screen').hidden = true;
  }

  function startAudio() {
    if (muted) return;
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
  }

  function playTone(freq, duration) {
    if (muted || !audioContext) return;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.035, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    osc.connect(gain).connect(audioContext.destination);
    osc.start(); osc.stop(audioContext.currentTime + duration);
  }

  function startGame() {
    reset();
    running = true;
    startAudio();
    $('title-screen').hidden = true;
    $('top-hud').hidden = false;
    $('bottom-hud').hidden = false;
    if (matchMedia('(pointer: coarse)').matches) $('mobile-controls').hidden = false;
    updateHud();
  }

  function setDuo() {
    duo = !duo;
    $('players-btn').innerHTML = duo ? '◉ &nbsp; CO-OP' : '◉ &nbsp; SOLO';
  }

  function togglePause(force) {
    if (!running) return;
    paused = typeof force === 'boolean' ? force : !paused;
    $('pause-screen').hidden = !paused;
  }

  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function inHouse(p) { return p.x > HOUSE.x && p.x < HOUSE.x + HOUSE.w && p.y > HOUSE.y && p.y < HOUSE.y + HOUSE.h; }

  function updateHud() {
    const found = state.fuses.filter(f => f.found).length;
    $('objective').textContent = found < 3 ? `FIND THE FUSES  ·  ${found}/3` : state.installed < 3 ? 'RESTORE THE SAFEHOUSE' : 'REACH THE BLAST DOOR';
    document.querySelectorAll('.fuse-pips i').forEach((pip, i) => pip.classList.toggle('active', i < state.installed));
    const survivors = $('survivors');
    survivors.innerHTML = state.players.map(p => `<div class="survivor"><i style="background:${p.color}"></i><div><b>${p.name}</b><span><em style="width:${Math.max(0,p.energy)}%"></em></span></div></div>`).join('');
  }

  function interact(index = 0) {
    if (!running || paused) return;
    const p = state.players[index];
    if (!p?.alive) return;
    const fuse = state.fuses.find(f => !f.found && dist(p, f) < 75);
    if (fuse) {
      fuse.found = true; playTone(440, 0.12); showToast(`FUSE ${fuse.index + 1} RECOVERED`);
    } else if (inHouse(p)) {
      if (state.installed < 3 && state.fuses.filter(f => f.found).length > state.installed) {
        state.installed++; playTone(220 + state.installed * 90, 0.3); showToast(`FUSE ${state.installed} INSTALLED`);
        if (state.installed === 3) { state.doorOpen = true; showToast('BLAST DOOR UNLOCKED'); }
      } else if (state.doorOpen && p.y < HOUSE.y + 30) endGame(true);
    }
    updateHud();
  }

  let toastTimer;
  function showToast(text) {
    const el = $('toast'); el.textContent = text; el.classList.add('visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('visible'), 2200);
  }

  function endGame(won) {
    if (state.ended) return;
    state.ended = true; running = false;
    $('end-kicker').textContent = won ? 'SIGNAL RESTORED' : 'FIELD REPORT';
    $('end-title').textContent = won ? 'You made it.' : 'The forest went quiet.';
    $('end-copy').textContent = won ? 'The signal is finally clear.' : 'Your team was lost in the trees.';
    $('end-screen').hidden = false;
  }

  function update(dt) {
    if (!running || paused) return;
    elapsed += dt;
    state.players.forEach((p, i) => {
      if (!p.alive) return;
      let dx = 0, dy = 0;
      if (i === 0) {
        if (keys.has('KeyA') || keys.has('ArrowLeft')) dx--; if (keys.has('KeyD') || keys.has('ArrowRight')) dx++;
        if (keys.has('KeyW') || keys.has('ArrowUp')) dy--; if (keys.has('KeyS') || keys.has('ArrowDown')) dy++;
        dx += touch.x; dy += touch.y;
      } else {
        if (keys.has('ArrowLeft')) dx--; if (keys.has('ArrowRight')) dx++;
        if (keys.has('ArrowUp')) dy--; if (keys.has('ArrowDown')) dy++;
      }
      const length = Math.hypot(dx, dy) || 1;
      const sprint = (keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.run) && p.energy > 0;
      const speed = sprint ? 210 : 125;
      if (sprint) p.energy = Math.max(0, p.energy - dt * 18); else p.energy = Math.min(100, p.energy + dt * 8);
      p.x = Math.max(p.r, Math.min(world.w - p.r, p.x + dx / length * speed * dt));
      p.y = Math.max(p.r, Math.min(world.h - p.r, p.y + dy / length * speed * dt));
    });

    const prey = state.players[0];
    if (prey?.alive) {
      const dx = prey.x - state.rex.x, dy = prey.y - state.rex.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > 180) { state.rex.vx += dx / d * 40 * dt; state.rex.vy += dy / d * 40 * dt; }
      const vmax = 82;
      const v = Math.hypot(state.rex.vx, state.rex.vy);
      if (v > vmax) { state.rex.vx = state.rex.vx / v * vmax; state.rex.vy = state.rex.vy / v * vmax; }
      state.rex.x += state.rex.vx * dt; state.rex.y += state.rex.vy * dt;
      state.rex.angle = Math.atan2(dy, dx);
      if (d < 38 && !inHouse(prey)) endGame(false);
    }
    updateHud();
  }

  function draw() {
    ctx.fillStyle = '#101711'; ctx.fillRect(0, 0, innerWidth, innerHeight);
    if (!running) {
      drawAmbient();
      return;
    }

    const p = state.players[0];
    camera.x += (p.x - innerWidth / 2 - camera.x) * 0.08;
    camera.y += (p.y - innerHeight / 2 - camera.y) * 0.08;
    camera.x = Math.max(0, Math.min(world.w - innerWidth, camera.x));
    camera.y = Math.max(0, Math.min(world.h - innerHeight, camera.y));

    ctx.save(); ctx.translate(-camera.x, -camera.y);
    ctx.fillStyle = '#1a2718'; ctx.fillRect(0, 0, world.w, world.h);
    ctx.strokeStyle = 'rgba(130,155,110,.12)'; ctx.lineWidth = 1;
    for (let x = 0; x < world.w; x += 64) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,world.h); ctx.stroke(); }
    for (let y = 0; y < world.h; y += 64) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(world.w,y); ctx.stroke(); }

    ctx.fillStyle = '#263522'; ctx.fillRect(HOUSE.x, HOUSE.y, HOUSE.w, HOUSE.h);
    ctx.strokeStyle = '#c0b98b'; ctx.lineWidth = 4; ctx.strokeRect(HOUSE.x, HOUSE.y, HOUSE.w, HOUSE.h);
    ctx.fillStyle = state.doorOpen ? '#84a668' : '#5a5f50'; ctx.fillRect(EXIT.x, EXIT.y, EXIT.w, EXIT.h);

    state.fuses.forEach(f => {
      if (f.found) return;
      ctx.fillStyle = '#e2a84f'; ctx.beginPath(); ctx.arc(f.x, f.y, 10 + Math.sin(elapsed * 4) * 2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(226,168,79,.35)'; ctx.beginPath(); ctx.arc(f.x, f.y, 22, 0, Math.PI * 2); ctx.stroke();
    });

    ctx.save(); ctx.translate(state.rex.x, state.rex.y); ctx.rotate(state.rex.angle);
    ctx.fillStyle = '#17200f'; ctx.beginPath(); ctx.ellipse(0,0,58,26,0,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(42,-10); ctx.lineTo(88,-18); ctx.lineTo(48,8); ctx.closePath(); ctx.fill();
    ctx.restore();

    state.players.forEach(player => {
      ctx.fillStyle = player.color; ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#dce7cf'; ctx.beginPath(); ctx.arc(player.x, player.y - 9, 5, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
    drawPrompt();
  }

  function drawAmbient() {
    ctx.fillStyle = '#101711'; ctx.fillRect(0,0,innerWidth,innerHeight);
  }

  function drawPrompt() {
    if (!running || paused) return;
    const p = state.players[0];
    if (!p) return;
    let text = '';
    const fuse = state.fuses.find(f => !f.found && dist(p, f) < 75);
    if (fuse) text = `FUSE ${fuse.index + 1} · PICK UP`;
    else if (inHouse(p) && state.installed < 3 && state.fuses.filter(f => f.found).length > state.installed) text = 'INSTALL A FUSE';
    else if (state.doorOpen && p.y < HOUSE.y + 40) text = 'ESCAPE · PRESS E';
    const el = $('prompt');
    el.hidden = !text;
    if (text) el.innerHTML = `<kbd>${innerWidth < 800 ? 'TAP' : 'E'}</kbd>${text}`;
  }

  function frame(now) {
    const dt = Math.min(0.033, (now - lastFrame) / 1000 || 0); lastFrame = now;
    update(dt); draw(); requestAnimationFrame(frame);
  }

  $('start-btn').addEventListener('click', startGame);
  $('players-btn').addEventListener('click', setDuo);
  $('pause-btn').addEventListener('click', () => togglePause());
  $('resume-btn').addEventListener('click', () => togglePause(false));
  $('restart-btn').addEventListener('click', () => { reset(); running = true; });
  $('again-btn').addEventListener('click', () => { startGame(); });
  $('sound-btn').addEventListener('click', () => { muted = !muted; $('sound-btn').textContent = muted ? '×' : '♫'; if (!muted) startAudio(); });

  window.addEventListener('resize', resize);
  window.addEventListener('keydown', e => { keys.add(e.code); if (e.code === 'KeyE') interact(0); if (e.code === 'Escape') togglePause(); });
  window.addEventListener('keyup', e => keys.delete(e.code));

  const joy = $('joystick');
  let joyPointer = null;
  joy?.addEventListener('pointerdown', e => { joyPointer = e.pointerId; joy.setPointerCapture(e.pointerId); updateJoy(e); });
  joy?.addEventListener('pointermove', e => { if (e.pointerId === joyPointer) updateJoy(e); });
  joy?.addEventListener('pointerup', () => { joyPointer = null; touch.x = 0; touch.y = 0; joy.querySelector('.joy-knob').style.transform = 'translate(-50%, -50%)'; });
  function updateJoy(e) {
    const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const l = Math.hypot(dx, dy), max = r.width * .32;
    if (l > max) { dx = dx / l * max; dy = dy / l * max; }
    touch.x = dx / max; touch.y = dy / max;
    joy.querySelector('.joy-knob').style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }
  $('touch-action')?.addEventListener('pointerdown', e => { e.preventEvent?.(); interact(0); });
  $('touch-run')?.addEventListener('pointerdown', e => { e.preventDefault(); touch.run = true; });
  $('touch-run')?.addEventListener('pointerup', () => { touch.run = false; });
  $('touch-run')?.addEventListener('pointercancel', () => { touch.run = false; });

  resize(); reset(); draw(); requestAnimationFrame(frame);
})();
