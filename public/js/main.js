// Screen navigation and app flow
import { DRIVERS, driverById } from './drivers.js';
import { initInput } from './input.js';
import { Race, fmtTime } from './race.js';
import { online, signIn, savedNickname, saveScore, getLeaderboard, cleanNickname } from './firebase.js';

const $ = s => document.querySelector(s);
const state = { user: null, driverId: localStorage.getItem('nsgp_driver') || DRIVERS[0].id, laps: 5, race: null, lbFrom: 'intro' };

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function show(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === `screen-${name}`));
  if (name === 'leaderboard') loadLeaderboard(state.laps);
  if (name === 'login') setTimeout(() => $('#nickname').focus(), 50);
  scrollTo(0, 0);
}

function go(name) {
  if (name === 'login' && state.user) name = 'select';
  if (name === 'leaderboard') state.lbFrom = document.querySelector('.screen.active')?.id.replace('screen-', '') || 'intro';
  show(name);
}

// ---------- nickname ----------
$('#nickname').value = savedNickname();
$('#mode-note').textContent = online ? '' : 'מצב מקומי: Firebase עדיין לא הוגדר, התוצאות נשמרות רק בדפדפן הזה.';
$('#login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const nick = cleanNickname($('#nickname').value);
  $('#login-error').textContent = '';
  if (nick.length < 2) { $('#login-error').textContent = 'הכינוי צריך להכיל 2–16 תווים'; return; }
  const btn = $('#login-btn');
  btn.disabled = true; btn.textContent = 'מתחבר...';
  try {
    state.user = await signIn(nick);
    $('#hello-name').textContent = state.user.nickname;
    show('select');
  } catch (err) {
    console.error(err);
    $('#login-error').textContent = 'הכניסה נכשלה. בדקו את החיבור ונסו שוב.';
  } finally {
    btn.disabled = false; btn.textContent = 'כניסה';
  }
});

// ---------- driver selection ----------
function renderDrivers() {
  const bar = (label, v) => `<div class="stat"><span>${label}</span><div class="bar"><i style="width:${v * 10}%"></i></div></div>`;
  $('#drivers').innerHTML = DRIVERS.map(d => `
    <button class="driver ${d.id === state.driverId ? 'active' : ''}" data-id="${d.id}" style="--c:${d.color}">
      <div class="head"><div class="num">${d.num}</div><div><div class="name">${d.name}</div><div class="team">${d.team}</div></div></div>
      ${bar('מהירות', d.speed)}${bar('תאוצה', d.accel)}${bar('אחיזה', d.grip)}
    </button>`).join('');
}
$('#drivers').addEventListener('click', e => {
  const b = e.target.closest('.driver');
  if (!b) return;
  state.driverId = b.dataset.id;
  localStorage.setItem('nsgp_driver', state.driverId);
  renderDrivers();
});
function chips(container, onPick) {
  container.addEventListener('click', e => {
    const c = e.target.closest('.chip');
    if (!c) return;
    container.querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x === c));
    onPick(Number(c.dataset.laps));
  });
}
chips($('#laps-choice'), n => { state.laps = n; });
chips($('#lb-tabs'), n => loadLeaderboard(n));

// ---------- race ----------
function startRace() {
  state.race?.destroy();
  $('#pause-overlay').hidden = true;
  show('race');
  state.race = new Race({ driverId: state.driverId, laps: state.laps, onFinish: finishRace });
}
function togglePause() {
  if (!state.race || !$('#screen-race').classList.contains('active')) return;
  state.race.setPaused(!state.race.paused);
}
$('#start-race').addEventListener('click', startRace);
$('#pause-btn').addEventListener('click', togglePause);
$('#resume-btn').addEventListener('click', togglePause);
$('#restart-btn').addEventListener('click', startRace);
$('#quit-btn').addEventListener('click', () => { state.race?.destroy(); state.race = null; $('#pause-overlay').hidden = true; show('select'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state.race && !state.race.paused) togglePause(); });
initInput(togglePause);

// ---------- results ----------
async function finishRace(r) {
  state.race = null;
  $('#res-title').textContent = r.position === 1 ? '🏆 ניצחת את הגרנד פרי!' : r.position <= 3 ? `🥂 פודיום! מקום ${r.position}` : `🏁 סיימת במקום ${r.position}`;
  $('#res-pos').textContent = `${r.position}/8`;
  $('#res-time').textContent = fmtTime(r.totalTimeMs);
  $('#res-best').textContent = fmtTime(r.bestLapMs);
  $('#res-table').innerHTML = '<tr><th>#</th><th>נהג</th><th>זמן</th></tr>' + r.standings.map((s, i) => `
    <tr class="${s.isPlayer ? 'me' : ''}"><td>${i + 1}</td>
    <td><span class="dot" style="background:${s.driver.color}"></span>${esc(s.isPlayer ? state.user.nickname : s.driver.name)}</td>
    <td class="t">${s.finished ? fmtTime(s.time) : `הקפה ${s.lap}`}</td></tr>`).join('');
  show('results');
  $('#res-save').textContent = 'שומר תוצאה...';
  try {
    await saveScore({ ...r, uid: state.user.uid, nickname: state.user.nickname });
    $('#res-save').textContent = online ? '✅ התוצאה נשמרה בלוח המובילים' : '✅ התוצאה נשמרה (מצב מקומי)';
  } catch (err) {
    console.error(err);
    $('#res-save').textContent = '⚠️ לא הצלחנו לשמור את התוצאה';
  }
}
$('#again-btn').addEventListener('click', () => show('select'));

// ---------- leaderboard ----------
async function loadLeaderboard(laps) {
  $('#lb-tabs').querySelectorAll('.chip').forEach(c => c.classList.toggle('active', Number(c.dataset.laps) === laps));
  const t = $('#lb-table');
  t.innerHTML = '<tr><td class="muted">טוען...</td></tr>';
  $('#lb-note').textContent = online ? '' : 'מצב מקומי – מוצגות רק תוצאות מהדפדפן הזה.';
  try {
    const rows = await getLeaderboard(laps);
    if (!rows.length) { t.innerHTML = '<tr><td class="muted">עדיין אין תוצאות – היו הראשונים!</td></tr>'; return; }
    t.innerHTML = '<tr><th>#</th><th>כינוי</th><th>נהג</th><th>זמן</th><th>הקפה מהירה</th></tr>' + rows.map((r, i) => {
      const d = driverById(r.driverId);
      const me = state.user && r.uid === state.user.uid;
      return `<tr class="${me ? 'me' : ''}"><td>${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td><td>${esc(r.nickname)}</td>
        <td><span class="dot" style="background:${d.color}"></span>${d.num}</td>
        <td class="t">${fmtTime(r.totalTimeMs)}</td><td class="t">${fmtTime(r.bestLapMs)}</td></tr>`;
    }).join('');
  } catch (err) {
    console.error(err);
    t.innerHTML = '<tr><td class="error">שגיאה בטעינת לוח המובילים</td></tr>';
  }
}
$('#lb-back').addEventListener('click', () => show(state.lbFrom === 'leaderboard' ? 'intro' : state.lbFrom));

document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
renderDrivers();
if (location.search.includes('debug')) window.__state = state; // testing only
