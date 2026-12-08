// Race management: game loop, start lights, laps, positions, HUD, camera, minimap
import { TRACK, renderTrack, gridSlot, cityTile } from './track.js';
import { Car, collide, drawCar, PX_TO_KMH } from './car.js';
import { AIDriver } from './ai.js';
import { readInput } from './input.js';
import { DRIVERS } from './drivers.js';

const $ = s => document.querySelector(s);
const STEP = 1 / 120;
const PLAYER_GRID = 5; // the player starts from 6th place

export function fmtTime(ms) {
  if (ms == null || !isFinite(ms)) return '--';
  const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, x = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(x).padStart(3, '0')}`;
}

class Engine {
  start() {
    try {
      this.ac = new (window.AudioContext || window.webkitAudioContext)();
      this.osc = this.ac.createOscillator(); this.osc.type = 'sawtooth';
      this.filter = this.ac.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 900;
      this.gain = this.ac.createGain(); this.gain.gain.value = 0.035;
      this.osc.connect(this.filter).connect(this.gain).connect(this.ac.destination);
      this.osc.start();
    } catch { this.ac = null; }
  }
  set(speedRatio, paused) {
    if (!this.ac) return;
    const t = this.ac.currentTime;
    this.osc.frequency.setTargetAtTime(55 + speedRatio * 190, t, 0.05);
    this.gain.gain.setTargetAtTime(paused ? 0 : 0.035, t, 0.05);
  }
  stop() { try { this.osc?.stop(); this.ac?.close(); } catch {} this.ac = null; }
}

export class Race {
  constructor({ driverId, laps, onFinish }) {
    this.laps = laps;
    this.onFinish = onFinish;
    this.canvas = $('#game');
    this.ctx = this.canvas.getContext('2d');
    this.mini = $('#minimap').getContext('2d');
    this.bg = renderTrack(1);

    // grid: the player in slot PLAYER_GRID, the rest in random order
    const others = DRIVERS.filter(d => d.id !== driverId).sort(() => Math.random() - 0.5);
    this.cars = [];
    this.ais = [];
    let o = 0;
    for (let g = 0; g < 8; g++) {
      const isPlayer = g === PLAYER_GRID;
      const driver = isPlayer ? DRIVERS.find(d => d.id === driverId) : others[o++];
      const car = new Car(driver, gridSlot(g), isPlayer);
      this.cars.push(car);
      if (isPlayer) this.player = car;
      else this.ais.push(new AIDriver(car, 0.86 + Math.random() * 0.1));
    }
    this.playerAI = new AIDriver(this.player, 0.9); // for the cooldown after the finish

    this.state = 'countdown';
    this.time = 0;          // race time (s)
    this.countdown = 0;
    this.lightsOut = 4.2 + Math.random() * 1.2;
    this.paused = false;
    this.finishOrder = [];
    this.cool = 0;
    this.cam = { x: this.player.x, y: this.player.y };
    this.engine = new Engine();

    this.resize = this.resize.bind(this);
    addEventListener('resize', this.resize);
    this.resize();
    this.drawMinimapBase();

    $('#lights').classList.add('show');
    $('#lights').querySelectorAll('i').forEach(l => l.classList.remove('on'));
    this.msg('');
    this.engine.start();
    this.last = performance.now();
    this.acc = 0;
    this.running = true;
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  destroy() {
    this.running = false;
    this.engine.stop();
    removeEventListener('resize', this.resize);
    $('#lights').classList.remove('show');
    this.msg('');
  }

  setPaused(p) {
    if (this.state === 'done') return;
    this.paused = p;
    $('#pause-overlay').hidden = !p;
    this.engine.set(0, p);
    this.last = performance.now();
  }

  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr;
    // zoom by screen diagonal – a phone sees a similar slice of track to a desktop
    this.zoom = Math.max(0.5, Math.min(1.3, Math.hypot(w, h) / 1400));
    const m = $('#minimap');
    this.miniScale = Math.min(m.width / (TRACK.bounds.maxX - TRACK.bounds.minX), m.height / (TRACK.bounds.maxY - TRACK.bounds.minY));
  }

  msg(text, ms) {
    const el = $('#race-msg');
    el.textContent = text;
    el.classList.toggle('show', !!text);
    clearTimeout(this.msgT);
    if (text && ms) this.msgT = setTimeout(() => el.classList.remove('show'), ms);
  }

  frame(now) {
    if (!this.running) return;
    let dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused) {
      this.acc += dt;
      while (this.acc >= STEP) { this.step(STEP); this.acc -= STEP; }
    }
    this.render();
    if (this.running) requestAnimationFrame(this.frame);
  }

  step(dt) {
    if (this.state === 'countdown') {
      this.countdown += dt;
      const on = Math.min(5, Math.floor(this.countdown / 0.8));
      $('#lights').querySelectorAll('i').forEach((l, k) => l.classList.toggle('on', k < on));
      if (this.countdown >= this.lightsOut) {
        this.state = 'racing';
        $('#lights').classList.remove('show');
        this.msg('GO!', 900);
      }
      this.updateHud();
      return;
    }

    this.time += dt;
    const p = this.player;
    if (!p.finished && !this.autopilot) {
      // smooth steering: the wheel turns gradually and centres faster; gentler at high speed
      const inp = readInput();
      const t = inp.steer;
      const rate = (t === 0 || Math.sign(t) !== Math.sign(p.steerCur)) ? 8 : 3.2;
      p.steerCur += Math.max(-rate * dt, Math.min(rate * dt, t - p.steerCur));
      const speedRatio = Math.min(1, Math.max(0, p.forwardSpeed) / p.maxSpeed);
      p.input = { gas: inp.gas, brake: inp.brake, steer: p.steerCur * (1 - 0.3 * speedRatio) };
    }
    else this.playerAI.update(dt, this.cars);
    for (const ai of this.ais) ai.update(dt, this.cars);
    for (const c of this.cars) c.update(dt);
    collide(this.cars);

    // laps
    for (const c of this.cars) {
      const lapsDone = Math.floor(c.progress / TRACK.N);
      // progress starts negative (the grid is behind the line); lap 1 is timed from race start
      if (lapsDone > c.lap && !c.finished) {
        c.lapTimes.push(Math.round((this.time - c.lapStart) * 1000));
        c.lap = lapsDone;
        c.lapStart = this.time;
        if (c.lap >= this.laps) {
          c.finished = true;
          c.finishTime = Math.round(this.time * 1000);
          this.finishOrder.push(c);
          if (c.isPlayer) this.playerFinished();
        } else if (c.isPlayer && c.lap === this.laps - 1) {
          this.msg('הקפה אחרונה!', 1500);
        }
      }
    }

    if (this.state === 'cooldown') {
      this.cool += dt;
      if (this.cool > 3) this.end();
    }
    this.updateHud();
  }

  playerFinished() {
    this.state = 'cooldown';
    const pos = this.finishOrder.indexOf(this.player) + 1;
    this.msg(pos === 1 ? '🏆 ניצחון!' : `🏁 מקום ${pos}`);
  }

  standings() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  end() {
    this.state = 'done';
    const p = this.player;
    const order = this.standings();
    const result = {
      laps: this.laps,
      position: order.indexOf(p) + 1,
      totalTimeMs: p.finishTime,
      bestLapMs: Math.min(...p.lapTimes),
      lapTimes: p.lapTimes,
      driverId: p.driver.id,
      standings: order.map(c => ({
        driver: c.driver, isPlayer: c.isPlayer, finished: c.finished,
        time: c.finishTime, lap: Math.min(this.laps, c.lap + 1)
      }))
    };
    this.destroy();
    this.onFinish(result);
  }

  updateHud() {
    const p = this.player;
    const order = this.standings();
    const lapNow = Math.min(this.laps, Math.max(1, p.lap + 1));
    $('#hud-lap').textContent = `${lapNow}/${this.laps}`;
    $('#hud-pos').textContent = `${order.indexOf(p) + 1}/8`;
    $('#hud-time').textContent = fmtTime(p.finished ? p.finishTime : this.time * 1000);
    $('#hud-best').textContent = p.lapTimes.length ? fmtTime(Math.min(...p.lapTimes)) : '--';
    $('#hud-speed').textContent = Math.round(Math.max(0, p.forwardSpeed) * PX_TO_KMH);
    this.engine.set(Math.max(0, p.forwardSpeed) / p.maxSpeed, this.paused);
  }

  render() {
    const ctx = this.ctx, cv = this.canvas, p = this.player;
    // camera with look-ahead in the direction of travel
    const tx = p.x + p.vx * 0.35, ty = p.y + p.vy * 0.35;
    this.cam.x += (tx - this.cam.x) * 0.08;
    this.cam.y += (ty - this.cam.y) * 0.08;
    const z = this.zoom * this.dpr;
    let shake = p.wallHit > 0 ? (Math.random() - 0.5) * 8 : 0;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0c0920';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(z, 0, 0, z, cv.width / 2 - this.cam.x * z + shake, cv.height / 2 - this.cam.y * z + shake);
    const b = this.bg.bounds;
    if (!this.pattern) this.pattern = ctx.createPattern(cityTile(), 'repeat');
    const hw = cv.width / 2 / z + 50, hh = cv.height / 2 / z + 50;
    ctx.fillStyle = this.pattern;
    ctx.fillRect(this.cam.x - hw, this.cam.y - hh, hw * 2, hh * 2);
    ctx.drawImage(this.bg.canvas, b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    for (const c of this.cars) if (!c.isPlayer) drawCar(ctx, c);
    drawCar(ctx, p);

    this.drawMinimap();
  }

  drawMinimapBase() {
    const m = $('#minimap');
    const off = document.createElement('canvas');
    off.width = m.width; off.height = m.height;
    const g = off.getContext('2d');
    const s = this.miniScale, b = TRACK.bounds;
    const ox = (m.width - (b.maxX - b.minX) * s) / 2, oy = (m.height - (b.maxY - b.minY) * s) / 2;
    this.miniT = (x, y) => [ox + (x - b.minX) * s, oy + (y - b.minY) * s];
    g.beginPath();
    for (let i = 0; i <= TRACK.N; i++) {
      const [x, y] = this.miniT(TRACK.x[i % TRACK.N], TRACK.y[i % TRACK.N]);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.lineWidth = 4; g.strokeStyle = 'rgba(25,230,255,0.7)'; g.lineJoin = 'round'; g.stroke();
    const [sx, sy] = this.miniT(TRACK.x[0], TRACK.y[0]);
    g.fillStyle = '#fff'; g.fillRect(sx - 1.5, sy - 5, 3, 10);
    this.miniBase = off;
  }

  drawMinimap() {
    const g = this.mini;
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    g.drawImage(this.miniBase, 0, 0);
    for (const c of this.cars) {
      const [x, y] = this.miniT(c.x, c.y);
      g.fillStyle = c.driver.color;
      g.beginPath(); g.arc(x, y, c.isPlayer ? 5 : 3, 0, Math.PI * 2); g.fill();
      if (c.isPlayer) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
    }
  }
}
