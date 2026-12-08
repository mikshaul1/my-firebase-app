# CLAUDE.md – הנחיות קבועות לסוכן

## הפרויקט
Neon Strip GP – משחק מירוצים 2D בדפדפן, מתארח ב-Firebase Hosting. התכנון המלא ב-`PRD.md`.

## כללים
- קוד סטטי בלבד בתוך `public/` – HTML/CSS/JS עם ES Modules, בלי build ובלי npm dependencies בצד לקוח.
- Firebase JS SDK v10 modular, מיובא מ-`https://www.gstatic.com/firebasejs/...`.
- ממשק בעברית (RTL), אך ה-Canvas מצויר ללא תלות בכיוון.
- התאמה לנייד חובה: כל פיצ'ר חדש צריך לעבוד גם במגע.
- **פרטיות**: לא לאסוף שום מידע מעבר לכינוי. לא להוסיף analytics, מיילים, מיקום וכו'.
- **מיתוג**: נהגים, קבוצות ומסלול בדיוניים בלבד – בלי שמות אמיתיים, לוגואים או מיתוג רשמי.
- כל שינוי במבנה המסמכים ב-Firestore מחייב עדכון של `firestore.rules` ושל `PRD.md`.
- שמירת גרסאות: commit קטן ותיאורי אחרי כל שלב.

## מבנה
- `public/index.html` – כל המסכים (sections)
- `public/js/config.js` – הגדרות Firebase (`firebaseConfig`)
- `public/js/firebase.js` – Auth + Firestore (עם מצב offline כש-config לא הוגדר)
- `public/js/track.js`, `car.js`, `ai.js`, `race.js`, `input.js` – מנוע המשחק
- `public/js/main.js` – ניווט בין מסכים
- `firestore.rules`, `firestore.indexes.json`, `firebase.json`

## הרצה מקומית
```
npx serve public
```
או `firebase emulators:start`.
