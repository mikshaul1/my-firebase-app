# Neon Strip GP 🏁

משחק מירוצים קליל בדפדפן: מבט־על על מסלול רחוב ניאון בהשראת לאס וגאס. בוחרים נהג מתוך 8 דמויות בדיוניות, בוחרים אורך מירוץ (3 / 5 / 10 הקפות), מתחרים מול 7 מכוניות שמנהל המחשב ונכנסים ללוח המובילים המשותף.

- 🎮 **קישור למשחק:** https://YOUR_PROJECT_ID.web.app *(יעודכן אחרי הפרסום)*
- 📄 **תכנון:** [PRD.md](PRD.md)
- 🤖 **הנחיות לסוכן:** [CLAUDE.md](CLAUDE.md)

## מה יש במשחק
- מסך פתיחה עם הוראות ושליטה
- כניסה עם כינוי בלבד (Firebase Anonymous Authentication) – בלי מידע אישי נוסף
- 8 נהגים בדיוניים עם נתוני מהירות / תאוצה / אחיזה
- זינוק עם 5 אורות, מכוניות AI, התנגשויות, יציאה מהמסלול וקירות
- HUD: הקפה, מיקום, זמן, הקפה מהירה, מהירות, מפה מוקטנת, השהיה
- שמירת תוצאות ב-Cloud Firestore ולוח מובילים לכל אורך מירוץ
- מותאם למחשב (מקלדת) ולנייד (כפתורי מגע, לאורך ולרוחב)

## טכנולוגיה
HTML + CSS + JavaScript (ES Modules) ו-Canvas 2D, בלי build. Firebase Auth, Firestore ו-Hosting.

## מבנה
```
public/            קובצי המשחק (index.html, css/, js/)
firestore.rules    כללי אבטחה
firestore.indexes.json
firebase.json      הגדרות Hosting / Firestore / Emulators
PRD.md  CLAUDE.md  README.md
```

## הרצה מקומית
```bash
npx serve public
```
כל עוד לא הוגדר Firebase ב-`public/js/config.js`, המשחק רץ ב"מצב מקומי" והתוצאות נשמרות רק בדפדפן.

## הגדרת Firebase ופרסום
1. ב-[Firebase Console](https://console.firebase.google.com) יוצרים פרויקט.
2. **Authentication → Sign-in method** → מפעילים **Anonymous**.
3. **Firestore Database** → Create database (Production mode).
4. **Project settings → Your apps** → מוסיפים Web app ומעתיקים את `firebaseConfig` אל `public/js/config.js`.
5. מחליפים את `YOUR_FIREBASE_PROJECT_ID` בקובץ `.firebaserc` במזהה הפרויקט.
6. מהמחשב:
```bash
npm install -g firebase-tools
```
```bash
firebase login
```
```bash
firebase deploy --only hosting,firestore
```
הפקודה מפרסמת את המשחק, את כללי האבטחה ואת האינדקס של לוח המובילים.

## אבטחה ופרטיות
- נשמר רק כינוי (2–16 תווים) ומזהה אנונימי.
- כל אחד יכול לקרוא את לוח המובילים; רק משתמש מחובר יכול להוסיף תוצאה, ורק עם ה-uid שלו.
- הכללים בודקים שדות מותרים, טיפוסים וטווחים (מספר הקפות 3/5/10, זמן הקפה מינימלי של 8 שניות, מיקום 1–8).
- אין עדכון או מחיקה של תוצאות.

---
כל הנהגים, הקבוצות והגרפיקה בדיוניים ומקוריים.
