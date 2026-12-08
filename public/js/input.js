// Input: keyboard + on-screen touch buttons
const keys = new Set();
const touch = { gas: false, brake: false, left: false, right: false };

const MAP = {
  ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right'
};

export function initInput(onPause) {
  addEventListener('keydown', e => {
    if (MAP[e.code]) { keys.add(MAP[e.code]); if (document.querySelector('#screen-race.active')) e.preventDefault(); }
    if (e.code === 'KeyP' || e.code === 'Escape') onPause();
  });
  addEventListener('keyup', e => { if (MAP[e.code]) keys.delete(MAP[e.code]); });
  addEventListener('blur', () => { keys.clear(); for (const k in touch) touch[k] = false; });

  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (isTouch) document.body.classList.add('is-touch');
  addEventListener('touchstart', () => document.body.classList.add('is-touch'), { once: true, passive: true });

  document.querySelectorAll('#touch button').forEach(btn => {
    const k = btn.dataset.key;
    const on = e => { e.preventDefault(); touch[k] = true; btn.classList.add('pressed'); btn.setPointerCapture?.(e.pointerId); };
    const off = e => { e.preventDefault(); touch[k] = false; btn.classList.remove('pressed'); };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
    btn.addEventListener('lostpointercapture', off);
    btn.addEventListener('contextmenu', e => e.preventDefault());
  });
}

export function readInput() {
  const has = k => keys.has(k) || touch[k];
  return {
    gas: has('gas') ? 1 : 0,
    brake: has('brake') ? 1 : 0,
    steer: (has('right') ? 1 : 0) - (has('left') ? 1 : 0)
  };
}
