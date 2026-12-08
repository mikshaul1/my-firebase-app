// AI: follows the track centreline with a varying lateral offset, and plans speed by curvature
import { TRACK, pointAt, SPACING, HALF_WIDTH } from './track.js';

// speed profile per car (depends on its steering capability), with a braking zone
function speedProfile(car) {
  const { N, radius } = TRACK;
  const v = new Float32Array(N);
  const s = car.steerRate, vmax = car.maxSpeed;
  for (let i = 0; i < N; i++) {
    const R = radius[i] + 30;
    // v ≤ R·ω(v), ω(v) = s·(1 − 0.45·v/vmax)
    v[i] = Math.min(vmax, (R * s) / (1 + 0.45 * R * s / vmax)) * 0.92;
  }
  const decel = 850;
  for (let pass = 0; pass < 2; pass++)
    for (let i = N - 1; i >= 0; i--) {
      const next = v[(i + 1) % N];
      v[i] = Math.min(v[i], Math.sqrt(next * next + 2 * decel * SPACING));
    }
  return v;
}

export class AIDriver {
  constructor(car, skill) {
    this.car = car;
    this.skill = skill;                  // 0.85–1.0
    this.profile = speedProfile(car);
    this.phase = Math.random() * Math.PI * 2;
    this.laneBias = (Math.random() - 0.5) * HALF_WIDTH * 0.5;
    this.t = 0;
  }

  update(dt, cars) {
    const car = this.car;
    this.t += dt;
    const { N } = TRACK;
    const v = car.forwardSpeed;
    const look = 10 + Math.round(Math.max(0, v) / 45);
    let lane = this.laneBias + Math.sin(this.t * 0.4 + this.phase) * HALF_WIDTH * 0.25;

    // avoid a car directly ahead – overtake to the side
    for (const o of cars) {
      if (o === car) continue;
      let d = o.progress - car.progress;
      if (d > 0 && d < 9 && Math.abs(o.lateral - lane) < 34) {
        lane = o.lateral + (o.lateral > 0 ? -50 : 50);
      }
    }
    lane = Math.max(-HALF_WIDTH * 0.7, Math.min(HALF_WIDTH * 0.7, lane));

    const target = pointAt(car.idx + look, lane);
    let want = Math.atan2(target.y - car.y, target.x - car.x) - car.angle;
    want = Math.atan2(Math.sin(want), Math.cos(want));
    const steer = Math.max(-1, Math.min(1, want * 3));

    // target speed: the minimum over a short window ahead
    let tv = Infinity;
    for (let k = 0; k < 6; k++) tv = Math.min(tv, this.profile[(car.idx + k * 2) % N]);
    tv *= this.skill;
    if (car.offTrack) tv *= 0.8;

    car.input.steer = steer;
    car.input.gas = v < tv ? 1 : 0;
    car.input.brake = v > tv + 25 ? 1 : 0;
  }
}
