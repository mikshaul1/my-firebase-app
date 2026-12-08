// Car physics – a simple top-down arcade model
import { TRACK, nearest, HALF_WIDTH, RUNOFF } from './track.js';

export const CAR_LEN = 46, CAR_WID = 20, CAR_RADIUS = 20;
export const PX_TO_KMH = 0.36;

export class Car {
  constructor(driver, slot, isPlayer = false) {
    this.driver = driver;
    this.isPlayer = isPlayer;
    this.x = slot.x; this.y = slot.y; this.angle = slot.h;
    this.vx = 0; this.vy = 0;
    this.idx = slot.i;
    this.progress = -slot.back;   // in samples; 0 = start line
    this.lap = 0;                 // laps completed
    this.lapStart = 0;
    this.lapTimes = [];
    this.finished = false;
    this.finishTime = 0;
    this.lateral = 0;
    this.offTrack = false;
    this.wallHit = 0;
    this.input = { gas: 0, brake: 0, steer: 0 };
    this.steerCur = 0;            // smoothed steering (player)

    // driver stats → physical parameters
    this.maxSpeed = 820 + driver.speed * 12;
    this.accel = 300 + driver.accel * 28;
    this.grip = 6 + driver.grip * 0.6;
    this.steerRate = 2.5 + driver.grip * 0.06;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }
  get forwardSpeed() { return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle); }

  /** max angular velocity at a given speed – steering weakens at high speed */
  steerAt(v) { return this.steerRate * (1 - 0.45 * Math.min(1, Math.abs(v) / this.maxSpeed)); }

  update(dt) {
    const { gas, brake, steer } = this.input;
    const fx = Math.cos(this.angle), fy = Math.sin(this.angle);
    let vf = this.vx * fx + this.vy * fy;      // forward
    let vl = -this.vx * fy + this.vy * fx;     // lateral

    const surfaceMax = this.offTrack ? this.maxSpeed * 0.6 : this.maxSpeed;

    if (gas) vf += this.accel * gas * Math.max(0, 1 - vf / surfaceMax) * dt * 1.6;
    if (brake) {
      if (vf > 20) vf -= 1100 * brake * dt;
      else vf -= 250 * brake * dt * (vf > -this.maxSpeed * 0.25 ? 1 : 0);
    }
    // drag / rolling
    vf -= vf * (gas ? 0.05 : 0.45) * dt;
    if (this.offTrack) vf -= vf * 0.9 * dt;
    if (vf > surfaceMax) vf -= (vf - surfaceMax) * 2.5 * dt;

    // steering
    const speedFactor = Math.min(1, Math.abs(vf) / 120);
    this.angle += steer * this.steerAt(vf) * speedFactor * Math.sign(vf || 1) * dt;

    // lateral grip
    vl *= Math.exp(-this.grip * (this.offTrack ? 0.5 : 1) * dt);

    const nfx = Math.cos(this.angle), nfy = Math.sin(this.angle);
    this.vx = nfx * vf - nfy * vl;
    this.vy = nfy * vf + nfx * vl;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    this.trackUpdate(dt);
    if (this.wallHit > 0) this.wallHit -= dt;
  }

  /** position on the track, track limits and walls, progress */
  trackUpdate(dt = 0) {
    const n = nearest(this.x, this.y, this.idx);
    let d = n.i - this.idx;
    if (d > TRACK.N / 2) d -= TRACK.N;
    if (d < -TRACK.N / 2) d += TRACK.N;
    this.progress += d;
    this.idx = n.i;
    this.lateral = n.lateral;

    const abs = Math.abs(n.lateral);
    this.offTrack = abs > HALF_WIDTH + 6;
    const wall = HALF_WIDTH + RUNOFF - CAR_WID * 0.6;
    if (abs > wall) {
      // push back inside and lose speed
      const h = TRACK.heading[n.i];
      const nx = -Math.sin(h), ny = Math.cos(h);       // normal pointing to the "right" side
      const s = Math.sign(n.lateral);
      const push = abs - wall;
      this.x -= nx * s * push;
      this.y -= ny * s * push;
      const vn = (this.vx * nx + this.vy * ny) * s;   // velocity component into the wall
      if (vn > 0) {
        // cancel the into-wall component (small bounce) and lose speed in proportion to impact
        this.vx -= nx * s * vn * 1.2;
        this.vy -= ny * s * vn * 1.2;
        const loss = 1 - Math.min(0.45, vn / 1600);
        this.vx *= loss; this.vy *= loss;
      }
      // slide along the wall: gently turn the car parallel to the track
      let d = h - this.angle;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) < Math.PI / 2) this.angle += d * Math.min(1, 5 * dt);
      if (vn > 120) this.wallHit = 0.25;
    }
  }
}

/** collisions between cars – circle-based */
export function collide(cars) {
  for (let a = 0; a < cars.length; a++) {
    for (let b = a + 1; b < cars.length; b++) {
      const A = cars[a], B = cars[b];
      const dx = B.x - A.x, dy = B.y - A.y;
      const dist = Math.hypot(dx, dy);
      const min = CAR_RADIUS * 2;
      if (dist > 0 && dist < min) {
        const nx = dx / dist, ny = dy / dist;
        const push = (min - dist) / 2;
        A.x -= nx * push; A.y -= ny * push;
        B.x += nx * push; B.y += ny * push;
        const rel = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
        if (rel < 0) {
          const j = -rel * 0.6;
          A.vx -= nx * j; A.vy -= ny * j;
          B.vx += nx * j; B.vy += ny * j;
        }
      }
    }
  }
}

/** draw a car (in world coordinates) */
export function drawCar(ctx, car) {
  const c = car.driver.color;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  if (car.isPlayer) {
    ctx.shadowColor = c; ctx.shadowBlur = 22;
  }
  const L = CAR_LEN, W = CAR_WID;
  // wheels
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(L * 0.22, -W * 0.75, 10, 7); ctx.fillRect(L * 0.22, W * 0.75 - 7, 10, 7);
  ctx.fillRect(-L * 0.42, -W * 0.8, 12, 8); ctx.fillRect(-L * 0.42, W * 0.8 - 8, 12, 8);
  // body
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(L / 2, 0);
  ctx.lineTo(L * 0.1, -W * 0.32);
  ctx.lineTo(-L * 0.35, -W * 0.45);
  ctx.lineTo(-L * 0.45, -W * 0.3);
  ctx.lineTo(-L * 0.45, W * 0.3);
  ctx.lineTo(-L * 0.35, W * 0.45);
  ctx.lineTo(L * 0.1, W * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  // wings
  ctx.fillRect(L * 0.4, -W * 0.6, 5, W * 1.2);
  ctx.fillStyle = '#111';
  ctx.fillRect(-L * 0.52, -W * 0.55, 6, W * 1.1);
  // cockpit + helmet
  ctx.fillStyle = '#111';
  ctx.beginPath(); ctx.ellipse(-L * 0.05, 0, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-L * 0.06, 0, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  if (car.isPlayer) {
    // marker above the player
    ctx.save();
    ctx.translate(car.x, car.y - 36);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(-7, -8); ctx.lineTo(7, -8); ctx.lineTo(0, 2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
