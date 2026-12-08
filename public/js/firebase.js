// Firebase layer: anonymous sign-in, nickname, scores and leaderboard.
// If no config is set, falls back to local mode (localStorage) so the game still works.
import { firebaseConfig } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1';
export const online = !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('YOUR_');

let auth, db, fs;
let ready = null;

function init() {
  if (ready) return ready;
  ready = (async () => {
    if (!online) return;
    const [{ initializeApp }, authMod, fsMod] = await Promise.all([
      import(`${SDK}/firebase-app.js`),
      import(`${SDK}/firebase-auth.js`),
      import(`${SDK}/firebase-firestore.js`)
    ]);
    const app = initializeApp(firebaseConfig);
    auth = authMod.getAuth(app);
    auth._mod = authMod;
    db = fsMod.getFirestore(app);
    fs = fsMod;
    // local emulators when running on localhost with ?emu
    if (location.search.includes('emu')) {
      authMod.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      fsMod.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    }
  })();
  return ready;
}

export function cleanNickname(raw) {
  return String(raw || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
}

/** Anonymous sign-in + save nickname. Returns { uid, nickname } */
export async function signIn(nickname) {
  nickname = cleanNickname(nickname);
  if (nickname.length < 2) throw new Error('הכינוי צריך להכיל לפחות 2 תווים');
  await init();
  if (!online) {
    let uid = localStorage.getItem('nsgp_uid');
    if (!uid) { uid = 'local-' + Math.random().toString(36).slice(2, 10); localStorage.setItem('nsgp_uid', uid); }
    localStorage.setItem('nsgp_nick', nickname);
    return { uid, nickname };
  }
  const { signInAnonymously } = auth._mod;
  const cred = auth.currentUser ? { user: auth.currentUser } : await signInAnonymously(auth);
  const uid = cred.user.uid;
  await fs.setDoc(fs.doc(db, 'users', uid), { nickname, createdAt: fs.serverTimestamp() });
  localStorage.setItem('nsgp_nick', nickname);
  return { uid, nickname };
}

export function savedNickname() {
  return localStorage.getItem('nsgp_nick') || '';
}

/** Save a race result */
export async function saveScore(s) {
  await init();
  const data = {
    uid: s.uid,
    nickname: s.nickname,
    laps: s.laps,
    totalTimeMs: Math.round(s.totalTimeMs),
    bestLapMs: Math.round(s.bestLapMs),
    position: s.position,
    driverId: s.driverId
  };
  if (!online) {
    const all = JSON.parse(localStorage.getItem('nsgp_scores') || '[]');
    all.push({ ...data, createdAt: Date.now() });
    localStorage.setItem('nsgp_scores', JSON.stringify(all));
    return;
  }
  await fs.addDoc(fs.collection(db, 'scores'), { ...data, createdAt: fs.serverTimestamp() });
}

/** Top 10 by total time for a given race length */
export async function getLeaderboard(laps, max = 10) {
  await init();
  if (!online) {
    return JSON.parse(localStorage.getItem('nsgp_scores') || '[]')
      .filter(r => r.laps === laps)
      .sort((a, b) => a.totalTimeMs - b.totalTimeMs)
      .slice(0, max);
  }
  const q = fs.query(
    fs.collection(db, 'scores'),
    fs.where('laps', '==', laps),
    fs.orderBy('totalTimeMs', 'asc'),
    fs.limit(max)
  );
  const snap = await fs.getDocs(q);
  return snap.docs.map(d => d.data());
}
