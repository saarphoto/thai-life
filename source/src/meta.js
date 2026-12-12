// Meta-game: Thailand map, city maps, businesses (with build timers and passive income), player level (XP),
// stars as the second currency, run upgrades, passengers, goals and flights between cities.
import { writeSave } from './storage.js';
import { track, summary } from './analytics.js';
import { MapFx } from './mapfx.js';
import { BIZ_ANCH } from './bizanch.js';

const $ = (id) => document.getElementById(id);
// a passenger's portrait (assets/rider_<id>.webp, happy version rider_<id>_h.webp); the emoji shows if the picture is missing
// he / she / they: the passenger's wording in Hebrew
const gw = (r, m, f, p) => (r.sx === 'f' ? f : r.sx === 'p' ? p : m);
// mood: '' regular, 'h' happy, 's' disappointed (a missing mood picture falls back to the regular one, then to the emoji)
export const riderFace = (r, cls = '', mood = '') =>
  `<span class="face ${cls}${mood === 's' ? ' sad' : ''}"><img src="assets/rider_${r.id}${mood ? '_' + mood : ''}.webp" alt="" onerror="if(!this.dataset.f&&${mood ? 1 : 0}){this.dataset.f=1;this.src='assets/rider_${r.id}.webp'}else this.parentNode.classList.add('noimg')"><i>${r.icon}</i></span>`;
const GAME_URL = 'https://saarphoto.github.io/thai-life/';
const fmt = (n) => Math.floor(n).toLocaleString('en-US');
const MIN = 60 * 1000, HOUR = 60 * MIN;
const CAP_H = 6;                 // a business holds at most 6 hours of income, so players come back to collect
const COIN = '<i class="bc">฿</i>';
const STAR = '<i class="st">★</i>';
const tfmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };

// ---------- economy (Bangkok prices; each city multiplies by its factor f) ----------
// cost = price of each level, rate = baht per hour, build = minutes to build that level
export const BIZ = {
  shake:   { icon: '🥤', names: ['עגלת שייקים', 'דוכן שייקים', 'בר שייקים', 'רשת שייקים'], cost: [10000, 25000, 60000, 140000], rate: [1000, 2200, 4800, 10000], build: [2, 20, 60, 240], boost: (l) => `טורבו ארוך יותר ב־${(l * 0.5).toFixed(1)} שניות` },
  massage: { icon: '💆', names: ['מזרן מסאז׳', 'מכון מסאז׳', 'מכון מפואר', 'ספא יוקרתי'], cost: [30000, 75000, 170000, 380000], rate: [2500, 5500, 11500, 24000], build: [10, 45, 120, 360], boost: () => 'לב נוסף בכל נסיעה' },
  stay:    { icon: '🏨', names: ['אכסניה', 'מלון 3 כוכבים', 'מלון 4 כוכבים', 'מלון 5 כוכבים'], cost: [60000, 150000, 350000, 800000], rate: [4500, 10000, 22000, 48000], build: [20, 90, 240, 720], boost: () => 'בונוס אורחים בסוף כל נסיעה' },
  attr:    { icon: '⛵', names: ['', '', '', ''], cost: [50000, 120000, 280000, 600000], rate: [3500, 8000, 18000, 38000], build: [15, 60, 180, 480], boost: () => 'בונוס סיום גדול יותר' },
};
const BIZ_ORDER = ['shake', 'massage', 'stay', 'attr'];
const LV_SCALE = [0.8, 0.9, 0.98, 1.06];
// the Thailand map signs: above or below the marker and a sideways nudge, so close cities (Samui, Phangan) never overlap
const PIN_LAB = { cnx: { up: 0, dx: 0 }, bkk: { up: 0, dx: -20 }, pty: { up: 1, dx: -10 }, hkt: { up: 0, dx: 4 }, kpg: { left: 1 }, usm: { left: 1 } };
// a business's sign colour and icon come from what kind of place it is, never from its level
const BIZ_KIND = { shake: { ic: 'bowl', c: ['#f28a22', '#b0500a'] }, massage: { ic: 'lotus', c: ['#46a843', '#21701e'] }, attr: { ic: 'binoc', c: ['#e2413c', '#9b1b1b'] }, stay: { ic: 'bed', c: ['#8a52d4', '#4d2a94'] } };
// where a city's slot holds a different kind of place (scooter rental, boat tours, a sunset club, jet skis) it takes that kind's look
const BIZ_KIND_CITY = { cnx: { massage: 'attr' }, hkt: { massage: 'attr' }, usm: { massage: 'attr' }, pty: { massage: 'attr' } };
const bizKind = (cid, k) => BIZ_KIND[(BIZ_KIND_CITY[cid] || {})[k] || k];
const PIN_IC = { bkk: 'temple', cnx: 'lantern', hkt: 'boat', usm: 'palm', kpg: 'moon', pty: 'palm' };
// each destination's own colour on the map (a top and a bottom tone): the sign tells you where you are going
const PIN_COL = { cnx: ['#c03aa8', '#7c1a6e'], bkk: ['#e8443c', '#a11d1d'], pty: ['#2f8fe6', '#1559a8'], usm: ['#48b23e', '#226f1f'], kpg: ['#7448d0', '#3e2290'], hkt: ['#f2922a', '#b05a08'] };
const PIN_SVG = '<svg viewBox="0 0 30 40"><path d="M15 39C15 39 3 24 3 14.5a12 12 0 0124 0C27 24 15 39 15 39z" fill="#ff3b4e" stroke="#fff" stroke-width="2.5"/><circle cx="15" cy="14.5" r="5" fill="#fff"/></svg>';
const PIN_LOCK = '<svg viewBox="0 0 30 40"><path d="M15 39C15 39 3 24 3 14.5a12 12 0 0124 0C27 24 15 39 15 39z" fill="#8b97ab" stroke="#fff" stroke-width="2.5"/><rect x="10" y="12" width="10" height="8" rx="1.5" fill="#fff"/><path d="M12 12.5v-2a3 3 0 016 0v2" stroke="#fff" stroke-width="2" fill="none"/></svg>';
// the player's picture (more travellers can be added here: file assets/<key>.webp)
const AVATARS = {
  av_t0: 'מטייל מתולתל', av_t1: 'מטייל עם זקן', av_t2: 'מטייל עם כובע טמבל', av_t3: 'מטייל חייכן', av_t4: 'מטייל ותיק', av_t5: 'מטייל ג׳ינג׳י',
  av_t6: 'מטיילת עם צמה', av_t7: 'מטיילת עם כובע קש', av_t8: 'מטיילת עם סרט', av_t9: 'מטיילת עם צעיף', av_t10: 'מטיילת ורודת שיער', av_t11: 'מטיילת ותיקה' };
// how big each kind of business stands next to the others: a street cart is smaller than a hotel or a tour office
const BIZ_SIZE = { shake: [0.86, 0.95, 1, 1], massage: [0.9, 0.97, 1, 1], stay: [1, 1, 1, 1], attr: [1, 1, 1, 1] };
// what each level actually is (shown in the business card); income = customers per hour x price where that applies
const STORY = {
  bkk: {
    shake: ['עגלה עם מחבת ווק אחת. אתה מבשל לבד, צלחת אחרי צלחת.',
      'דוכן קבוע עם שני ווקים ושלושה שרפרפים. תור קטן כל ערב.',
      'מסעדת רחוב עם מטבח פתוח, ארבעה שולחנות ושני טבחים.',
      'מסעדת הפאד תאי הכי מפורסמת בקאו סאן. תור עד סוף הרחוב.'],
    massage: ['מזרן אחד על המדרכה וצל מעלי דקל. מטפלת אחת, לקוח אחד בשעה.',
      'חדר קטן עם שני מזרנים ווילון. שתי מטפלות, שני לקוחות בשעה.',
      'מכון בסגנון תאילנדי עם ארבעה חדרי טיפול. ארבעה לקוחות בשעה.',
      'ספא יוקרה עם בריכת אדים ושמנים ריחניים. שמונה חדרי טיפול.'],
    stay: ['חדר משותף עם 6 מיטות קומתיים, מקלחת אחת ומאוורר. זול, אבל התרמילאים אוהבים.',
      'מלון פשוט ונקי: 12 חדרים עם מזגן ומקלחת פרטית.',
      'מלון מודרני עם 30 חדרים ובר על הגג.',
      'מגדל יוקרה על הנהר: 80 סוויטות, בריכת אינסוף ושירות של מלכים.'],
    attr: ['טוק־טוק אחד וסיור במקדש הסמוך. שני תיירים בכל סיור.',
      'דוכן הזמנות קטן ושני טוק־טוקים. סיור מקדשים ושוק.',
      'משרד סיורים עם מיניבוסים: מקדשים, שוק, ושוק צף בסירה.',
      'מרכז סיורי VIP: אוטובוס קומתיים, סירה פרטית ומדריכים בכל שפה.'],
  },
  cnx: {
    shake: ['עגלת קפה עם מכונת אספרסו קטנה ושני שרפרפים. פולים מההרים.',
      'בית קפה קטן מעץ עם דלפק וכמה שולחנות בחוץ.',
      'קפה הרים מעץ טיק עם מרפסת גדולה ונוף לדוי סות׳פ.',
      'בית הקפה המפואר של העיר: שלוש קומות, גג־גן ותור של תיירים.'],
    massage: ['קטנוע אחד וקסדה. משכירים ליום לתייר הראשון שמגיע.',
      'דוכן השכרה עם שלושה קטנועים צבעוניים.',
      'מוסך קטנועים עם מעלית הרמה, צבעים מיוחדים ושלט ניאון.',
      'ממלכת הקטנועים: מגדל זכוכית מלא קטנועים, מסלול מבחן וקטנוע זהב על הגג.'],
    stay: ['אוהל פשוט ומדורה בשולי העיר.',
      'שני אוהלי גלמפינג על במות עץ, עם ערסל ושרשרת אורות.',
      'מחנה בתי עץ על עצי ג׳ונגל ענקיים, עם גשרי חבלים.',
      'כיפות זכוכית על צוק בהרים, מעל העננים, עם בריכה שנשפכת למפל.'],
    attr: ['פינת האכלה קטנה עם פיל אחד וסל בננות.',
      'מקלט פילים עם שני פילים ובריכת בוץ.',
      'שמורת נהר: פילים וגור פיל משתכשכים במים, וגשר במבוק מעליהם.',
      'עמק הפילים המוזהב: שער פילי זהב ענק, מפל, ועדר שלם בלגונה.'],
  },
  pty: {
    shake: ['דוכן אחד בשוק הלילה: ווק רותח, שיפודים על הגריל ושני שרפרפים.',
      'שורה של שלושה דוכנים עם סוככים צבעוניים, פנסים ושולחנות.',
      'שוק אוכל מקורה וגדול, עם המון דוכנים זוהרים ושולחנות ארוכים.',
      'ארמון שוק הלילה: ביתן עם קישוטי זהב, ווק זהב ענק על הגג ומזרקה.'],
    massage: ['אופנוע ים אחד על החול, עם דגל השכרה ואפודות הצלה.',
      'צריף השכרה עם גג קש ושלושה אופנועי ים ליד מזח צף.',
      'מרכז ספורט ימי: מזח, אופנועי ים, סירת מצנח ובננות.',
      'מועדון הספורט הימי המלכותי: מרינת שיש, פנסי זהב ויאכטה.'],
    stay: ['חדר קטן מעל בר, עם מרפסת ונורת ניאון.',
      'מלון חוף שמח עם מרפסות ובריכה על הגג.',
      'מגדל מלון מודרני עם מרפסות זכוכית ובריכה גדולה.',
      'מלון גורד שחקים מעל המפרץ: כתר זהב בראש ובריכת אינסוף על הגג.'],
    attr: ['פינת אימון מואי תאי: שק אגרוף, צמיג וספסל מתחת למנורה.',
      'מכון מואי תאי קטן עם זירה פתוחה וכפפות תלויות.',
      'זירת קרבות גדולה עם יציעים, זרקורים ולהקת תופים.',
      'אצטדיון המואי תאי: זירת זהב, מונגקון זהב על הגג וזיקוקים.'],
  },
  kpg: {
    shake: ['עגלת שייקים עם שמשייה, בלנדר וערימות של מנגו, אננס ופרי דרקון.',
      'דוכן שייקים מבמבוק עם גג קש, שורת בלנדרים וסלסלות פירות.',
      'בר שייקים טרופי בשתי קומות, ערסלים ונורות ניאון בצורת פירות.',
      'ארמון השייקים: ביתן עם קישוטי זהב, כוס שייק זהב ענקית על הגג ומזרקת פירות.'],
    massage: ['מזרן יוגה אחד על במת עץ קטנה מתחת לדקל, עם נר ומגבת.',
      'סטודיו יוגה פתוח על כלונסאות, עם גג קש, מזרנים ועציצים תלויים.',
      'מרכז יוגה בג׳ונגל: שאלה עגולה מעץ, בריכת לוטוס וגן מדיטציה.',
      'ריטריט היוגה המלכותי: ביתן עץ עם צריחי זהב, בריכת אינסוף ופסלי לוטוס מוזהבים.'],
    stay: ['ערסל אחד בין שני עצי ג׳ונגל, עם כילה ופנס קטן.',
      'שני בונגלוס עץ על כלונסאות בג׳ונגל, ושביל עם פנסים.',
      'ריזורט ג׳ונגל: וילות במבוק בין עצי ענק ובריכה עם מפל.',
      'ריזורט על הצוק: וילות עם קישוטי זהב מעל הים ובריכת אינסוף זוהרת.'],
    attr: ['דוכן משקאות קטן מעץ סחף, עם דליי מסיבה צבעוניים וצידנית.',
      'בר חוף עם גג קש, פופים על החול ונורות ניאון.',
      'בר מסיבות עם עמדת די־ג׳יי, רמקולים ענקיים ומופע אש.',
      'במת מסיבת הירח המלא: ירח זהב ענק, רמקולים מוזהבים, מגדלי אש ולייזרים.'],
  },
  usm: {
    shake: ['ערימת קוקוסים צעירים על החול, מצ׳טה על גדם עץ ושרפרף אחד.',
      'דוכן קוקוסים מבמבוק עם גג קש, קוקוסים עם קשים ומטריות קטנות.',
      'בר קוקוסים בשתי קומות על החוף: שייקים, גלידת קוקוס וערסלים.',
      'אחוזת הקוקוסים: ביתן תאילנדי עם קישוטי זהב, קוקוס זהב ענק על הגג ושורות של דקלים.'],
    massage: ['כיסא נוח אחד על החול, שמשייה מקש ומשקה קר על השולחן.',
      'בר שקיעה קטן על החוף: דלפק מעץ סחף, פופים צבעוניים ושרשרת אורות.',
      'מרפסת שקיעה גדולה על כלונסאות מעל הסלעים, ספות, בר קוקטיילים ולפידים.',
      'מועדון השקיעה המלכותי: גג תאילנדי מוזהב, בריכת אינסוף ומיטות זהב.'],
    stay: ['בונגלו עץ פשוט על החוף עם גג קש וערסל במרפסת.',
      'שני בונגלוס מול הים, שביל חול עם פנסים ומיטות שיזוף.',
      'ריזורט בונגלוס סביב בריכה טורקיז, עם גינות טרופיות.',
      'וילות על המים: גשרי עץ מעל לגונה טורקיז, בריכות פרטיות וצריחי זהב.'],
    attr: ['ג׳יפ ספארי פתוח אחד ליד שלט עץ קטן.',
      'דוכן סיורי ג׳יפים עם גג קש ושני ג׳יפים צבעוניים.',
      'מחנה ספארי בג׳ונגל: שלושה ג׳יפים, מגדל תצפית ומפל קטן.',
      'מטה הספארי המוזהב: אכסניה עם קישוטי זהב, שורת ג׳יפים עם פסי זהב ופסל פיל מוזהב בשער.'],
  },
  hkt: {
    shake: ['עגלת רוטי בננה עם מחבת לוהטת ושני שרפרפים. ריח של חלב מרוכז בכל הרחוב.',
      'דוכן רוטי קטן עם שתי מחבתות, שולחנות בחוץ ושרשרת אורות.',
      'קפה רוטי וקינוחים על החוף: מרפסת במבוק, דקלים ושמשיות צבעוניות.',
      'ארמון הרוטי: ביתן תאילנדי בשלוש קומות, רוטי זהב ענק על הגג ומזרקה בכניסה.'],
    massage: ['סירת זנב ארוך אחת עם סרטים צבעוניים, קשורה למזח קטן.',
      'דוכן טיולי סירות על המזח, עם שתי סירות זנב ארוך ואפודות הצלה.',
      'מרינה עם שלוש סירות מהירות, משרד זכוכית ותחנת דלק בים.',
      'נמל הקטמרנים המלכותי: קטמרן ענק לבן־זהב, מזח שיש ופנסי זהב.'],
    stay: ['גסטהאוס טורקיז על החוף עם ערסל בין שני דקלים וגלשנים ליד הקיר.',
      'מלון חוף שמח עם מרפסות, בריכה קטנה ומיטות שיזוף.',
      'וילות לבנות על צוק ירוק, כל אחת עם בריכת אינסוף מעל הים.',
      'ריזורט גן עדן: ביתן מרכזי עם צריחי זהב, וילות מעל המים ובריכת לגונה עם מפל.'],
    attr: ['במה אחת על עץ ענק וכבל אומגה קצר. קסדות על המתלה.',
      'פארק אומגות: שתי במות על עצים, גשרי חבלים ורוכב באמצע הכבל.',
      'טיסה בג׳ונגל: מגדלי עץ מעל צמרות העצים, הרבה אומגות ומפל למטה.',
      'הרפתקת השמיים המוזהבת: עץ עתיק עם מגדל ספירלה מוזהב ואומגות מעל לגונה.'],
  },
};
const story = (c, k, lv) => { const t = STORY[c.id] && STORY[c.id][k]; return t ? t[lv - 1] : ''; };
// English shop signs; the sign itself gets fancier with each level (plank, painted board, neon, gold marquee)
const SIGNS = {
  bkk: {
    shake: ['Pad Thai Cart', 'Pad Thai Stall', 'Noodle House', 'Pad Thai Palace'],
    massage: ['Massage', 'Thai Massage', 'Massage House', 'Royal Spa'],
    stay: ['Hostel', 'Hotel ★★★', 'Hotel ★★★★', 'Grand Hotel ★★★★★'],
    attr: ['Tuk-Tuk Tours', 'Tour Desk', 'Travel Agency', 'Premium Tours'],
  },
  cnx: {
    shake: ['Coffee Cart', 'Coffee Shop', 'Mountain Café', 'Lanna Grand Café'],
    massage: ['Scooter Rental', 'Scooter Stand', 'Scooter Garage', 'Scooter Kingdom'],
    stay: ['Camp Tent', 'Glamping', 'Treehouse Camp', 'Sky Domes'],
    attr: ['Elephant Corner', 'Elephant Sanctuary', 'River Reserve', 'Elephant Valley'],
  },
  pty: {
    shake: ['Market Stall', 'Stall Row', 'Food Market', 'Night Market Palace'],
    massage: ['Jet Ski', 'Jet Ski Rental', 'Water Sports', 'Royal Water Club'],
    stay: ['Room Above Bar', 'Beach Hotel', 'Hotel Tower', 'Sky Tower Hotel'],
    attr: ['Muay Thai Corner', 'Muay Thai Gym', 'Fight Arena', 'Muay Thai Stadium'],
  },
  kpg: {
    shake: ['Smoothie Cart', 'Smoothie Stand', 'Smoothie Bar', 'Smoothie Palace'],
    massage: ['Yoga Mat', 'Yoga Studio', 'Yoga Center', 'Royal Yoga Retreat'],
    stay: ['Jungle Hammock', 'Jungle Bungalows', 'Jungle Resort', 'Cliff Resort'],
    attr: ['Bucket Stand', 'Beach Bar', 'Party Bar', 'Full Moon Stage'],
  },
  usm: {
    shake: ['Coconut Pile', 'Coconut Stand', 'Coconut Bar', 'Coconut Estate'],
    massage: ['Beach Chair', 'Sunset Bar', 'Sunset Terrace', 'Royal Sunset Club'],
    stay: ['Bungalow', 'Beach Bungalows', 'Bungalow Resort', 'Overwater Villas'],
    attr: ['Jeep Tours', 'Jeep Tour Desk', 'Jungle Safari', 'Golden Safari'],
  },
  hkt: {
    shake: ['Roti Cart', 'Roti Stall', 'Roti Beach Café', 'Roti Palace'],
    massage: ['Longtail Boat', 'Boat Tours', 'Speedboat Marina', 'Royal Catamarans'],
    stay: ['Beach Guesthouse', 'Beach Hotel', 'Cliff Villas', 'Paradise Resort'],
    attr: ['Zipline', 'Zipline Park', 'Jungle Flight', 'Golden Sky Adventure'],
  },
};
const signText = (c, k, lv) => ''; // signs now show the Hebrew business name (bizName); the English table stays for reference

// ride upgrades: the bridge between the businesses (money) and the rides. Each one is something you feel on the next ride.
// prices climb from about one Bangkok ride to many late-city rides, so there is always a real choice between a business and an upgrade
export const UPGRADES = [
  { id: 'magnet', ic: 'magnet', c: ['#9b5de5', '#5b2a9e'], name: 'מגנט משודרג', desc: 'כל מגנט בדרך מחזיק יותר זמן', lvl: 1, cost: [12000, 50000, 200000, 750000, 2500000], val: [6, 8, 10, 12, 14, 16], txt: (v) => `${v} שניות לכל מגנט` },
  { id: 'finish', ic: 'trophy', c: ['#38c172', '#1e7e45'], name: 'בונוס הגעה', desc: 'פרס נוסף כשמגיעים לסוף המסלול', lvl: 1, cost: [15000, 60000, 240000, 900000, 3000000], val: [0, 10, 20, 30, 40, 50], txt: (v) => `${v}% תוספת לרווח` },
  { id: 'turbocash', ic: 'bolt', c: ['#ff9f1c', '#c2410c'], name: 'טורבו רווחים', desc: 'מטבעות שווים יותר בזמן טורבו', lvl: 3, cost: [20000, 80000, 300000, 1100000, 3500000], val: [[1, 0], [2, 0], [2, 1], [3, 1], [3, 2], [3, 3]], txt: (v) => `מטבעות פי ${v[0]}${v[1] ? ` וטורבו ארוך ב־${v[1]} שנ׳` : ''}` },
  { id: 'shield', ic: 'shield', c: ['#3d8bfd', '#1a4fb0'], name: 'מגן התנגשות', desc: 'סופג מכה בלי לאבד לב', lvl: 6, cost: [40000, 400000, 3000000], val: [0, 1, 2, 3], txt: (v) => (v === 1 ? 'מגן אחד בכל נסיעה' : `${v} מגנים בכל נסיעה`) },
  { id: 'revive', ic: 'heart', c: ['#ff5c7c', '#c2183c'], name: 'הזדמנות שנייה', desc: 'ממשיכים מאותה נקודה כשנגמרים הלבבות', lvl: 10, cost: [60000, 600000, 4000000], val: [0, 1, 2, 3], txt: (v) => (v === 1 ? 'חוזרים עם לב אחד' : `חוזרים עם ${v} לבבות`) },
];
const upMax = (u) => u.cost.length;

// player level: early levels come fast, later ones slow down
export const xpFor = (l) => Math.round((80 * Math.pow(l, 1.5)) / 10) * 10; // XP to go from level l to l+1
const RACE_XP = (g, stars) => 50 + Math.floor(Math.min(1, g.dist / g.stageLen) * 100) + stars * 50;
const BUILD_XP = (cost) => Math.max(10, Math.round(cost / 250));
const SKIP_STARS = (ms) => Math.max(2, Math.ceil(ms / (4 * MIN))); // 1 star per 4 minutes left (at least 2): finishing a long build is a real decision
// extra build crews, bought once with stars: the 2nd costs 20, the 3rd 50 (3 at most)
const CREW_COST = [0, 20, 50];

export const CITIES = [
  { id: 'bkk', name: 'בנגקוק', street: 'רחוב קאו סאן', img: 'assets/city_bkk2.webp', pin: [0.43, 0.33], f: 1, ready: true, level: 1,
    nodes: [[0.48, 0.955], [0.49, 0.6], [0.58, 0.18]],
    spots: { shake: [0.27, 0.81], massage: [0.71, 0.7], stay: [0.22, 0.26], attr: [0.71, 0.47] },
    sprites: true,
    biz: { shake: { icon: '🍜', names: ['עגלת פאד תאי', 'דוכן פאד תאי', 'מסעדת נודלס', 'ארמון הפאד תאי'] } },
    attr: { icon: '🛕', names: ['סיורי טוק־טוק', 'דוכן סיורים', 'סוכנות טיולים', 'מרכז סיורי פרימיום'] } },
  { id: 'cnx', name: 'צ׳אנג מאי', street: 'שביל הג׳ונגל', img: 'assets/city_cnx2.webp', pin: [0.27, 0.155], f: 1.7, level: 6, ready: true, veh: '🚙',
    spots: { shake: [0.27, 0.81], massage: [0.71, 0.7], stay: [0.22, 0.26], attr: [0.71, 0.47] }, sprites: true, travel: { kind: 'טיסה', icon: '✈️', baht: 180000, stars: 14 }, biz: { shake: { icon: '☕', names: ['עגלת קפה', 'בית קפה קטן', 'קפה הרים', 'רשת קפה'] }, massage: { icon: '🛵', names: ['קטנוע אחד', 'השכרת קטנועים', 'מוסך קטנועים', 'ממלכת הקטנועים'] }, stay: { icon: '⛺', names: ['אוהל פשוט', 'אוהלי גלמפינג', 'מחנה בתי עץ', 'כיפות בשמיים'] } }, attr: { icon: '🐘', names: ['פינת האכלה לפילים', 'מקלט פילים', 'שמורת הנהר', 'עמק הפילים המוזהב'] } },
  { id: 'hkt', name: 'פוקט', street: 'רחוב בנגלה', img: 'assets/city_hkt.webp', pin: [0.17, 0.615], f: 2.9, level: 13, ready: true, veh: '🚐',
    spots: { shake: [0.27, 0.81], massage: [0.71, 0.47], stay: [0.22, 0.26], attr: [0.71, 0.7] }, sprites: true, travel: { kind: 'טיסה', icon: '✈️', baht: 1600000, stars: 28 }, biz: { shake: { icon: '🥞', names: ['עגלת רוטי', 'דוכן רוטי', 'קפה רוטי על החוף', 'ארמון הרוטי'] }, massage: { icon: '🚤', names: ['סירת זנב ארוך', 'סירות טיולים', 'מרינת סירות מהירות', 'נמל הקטמרנים המלכותי'] }, stay: { icon: '🏖️', names: ['גסטהאוס על החוף', 'מלון חוף', 'וילות על הצוק', 'ריזורט גן עדן'] } }, attr: { icon: '🧗', names: ['אומגה קטנה', 'פארק אומגות', 'טיסה בג׳ונגל', 'הרפתקת השמיים המוזהבת'] } },
  { id: 'usm', name: 'קוסמוי', street: 'חוף למאי', img: 'assets/city_usm.webp', pin: [0.81, 0.715], f: 4.9, level: 20, ready: true, veh: '🏍️',
    spots: { shake: [0.27, 0.81], massage: [0.71, 0.7], stay: [0.22, 0.26], attr: [0.71, 0.47] }, sprites: true, travel: { kind: 'טיסה', icon: '✈️', baht: 6000000, stars: 40 }, biz: { shake: { icon: '🥥', names: ['ערימת קוקוסים', 'דוכן קוקוסים', 'בר קוקוסים', 'חוות קוקוסים'] }, massage: { icon: '🌅', names: ['כיסא נוח', 'בר שקיעה', 'מרפסת שקיעה', 'מועדון שקיעה'] }, stay: { icon: '🛖', names: ['בונגלו פשוט', 'בונגלו על החוף', 'ריזורט בונגלו', 'וילות על המים'] } }, attr: { icon: '🚙', names: ['ג׳יפ אחד', 'סיורי ג׳יפים', 'ספארי ג׳יפים', 'צי ספארי בג׳ונגל'] } },
  { id: 'kpg', name: 'קופנגן', street: 'רחוב האד רין', img: 'assets/city_kpg.webp', pin: [0.76, 0.6], f: 8.4, level: 26, ready: true, veh: '🛵',
    spots: { shake: [0.27, 0.81], massage: [0.71, 0.7], stay: [0.22, 0.26], attr: [0.71, 0.47] }, sprites: true, travel: { kind: 'מעבורת', icon: '⛴️', baht: 14000000, stars: 52 }, biz: { shake: { icon: '🥤', names: ['עגלת שייקים', 'דוכן שייקים', 'בר שייקים', 'רשת שייקים'] }, massage: { icon: '🧘', names: ['מזרן יוגה', 'סטודיו יוגה', 'מרכז יוגה', 'ריטריט יוגה'] }, stay: { icon: '🌴', names: ['ערסל בג׳ונגל', 'בונגלו בג׳ונגל', 'ריזורט בג׳ונגל', 'ריזורט על הצוק'] } }, attr: { icon: '🌕', names: ['דוכן משקאות על החוף', 'בר חוף', 'בר מסיבות', 'מסיבת ירח מלא'] } },
  { id: 'pty', name: 'פאטיה', street: 'רחוב ווקינג סטריט', img: 'assets/city_pty.webp', pin: [0.77, 0.47], f: 14, level: 32, ready: true, veh: '🏎️',
    spots: { shake: [0.27, 0.81], massage: [0.71, 0.47], stay: [0.22, 0.26], attr: [0.71, 0.7] }, sprites: true, travel: { kind: 'טיסה', icon: '✈️', baht: 30000000, stars: 65 }, biz: { shake: { icon: '🏮', names: ['דוכן בשוק', 'שורת דוכנים', 'שוק אוכל', 'שוק לילה ענק'] }, massage: { icon: '🌊', names: ['אופנוע ים אחד', 'השכרת אופנועי ים', 'מרכז ספורט ימי', 'מועדון ספורט ימי'] }, stay: { icon: '🏙️', names: ['חדר מעל בר', 'מלון חוף', 'מגדל מלון', 'מגדל יוקרה על המפרץ'] } }, attr: { icon: '🥊', names: ['זירת אימון', 'מכון מואי תאי', 'זירת קרבות', 'אצטדיון מואי תאי'] } },
];

// the time of day each passenger rides in (where the city has that sky)
const RIDER_SKY = { pack: 'day', aunt: 'day', shake: 'day', heavy: 'dusk', acct: 'dusk', scared: 'day', shanti: 'dusk', yoga: 'day', comp: 'night', gold: 'night', acro: 'night', vip: 'night', honey: 'rain' };
// passengers, easiest first: the player picks one before each ride; pleasing each once in a city is a city goal
const RIDERS = [
  { id: 'pack', icon: '🎒', name: 'התרמילאי הממהר', goal: 'להגיע לסוף הרחוב', did: () => 'הבאת אותו עד סוף הרחוב', tip: 5000, met: (g) => g.won, pay: () => 1 },
  { id: 'aunt', icon: '🛍️', name: 'מלכת השופינג', sx: 'f', goal: 'לאסוף לפחות 5 מטבעות זהב גדולים', note: '250 ฿ למטבע גדול', did: (g) => `אספת ${g.bigCoins} מטבעות זהב גדולים · 250 ฿ על כל אחד`, tip: 250, per: true, met: (g) => g.bigCoins >= 5, pay: (g) => g.bigCoins },
  { id: 'shake', icon: '🥤', name: 'המכור לשייקים', goal: 'לשתות את שני השייקים שבדרך', did: () => 'שתית את שני השייקים שבדרך', tip: 3000, met: (g) => g.shakesTaken >= 2, pay: () => 1 },
  { id: 'heavy', icon: '🧳', name: 'התייר העמוס', goal: 'לאסוף את שני הלבבות שבדרך', did: () => 'אספת את שני הלבבות שבדרך', tip: 3500, met: (g) => g.heartsTaken >= 2, pay: () => 1 },
  { id: 'acct', icon: '🧮', name: 'רואה החשבון', goal: 'לאסוף 400 מטבעות בנסיעה אחת', did: (g) => `אספת ${fmt(g.coinsCollected)} מטבעות בנסיעה אחת`, tip: 6000, met: (g) => g.coinsCollected >= 400, pay: () => 1 },
  { id: 'scared', icon: '😱', name: 'התייר הפחדן', goal: 'להגיע לסוף הרחוב בלי לשתות אף שייק', did: () => 'הגעת לסוף הרחוב בלי לשתות אף שייק', tip: 7000, met: (g) => g.won && g.shakesTaken === 0, pay: () => 1 },
  { id: 'shanti', icon: '🏝️', name: 'התייר השאנטי', goal: 'להגיע לסוף הרחוב בלי לאסוף אף מטבע זהב גדול', did: () => 'הגעת לסוף הרחוב בלי לאסוף אף מטבע זהב גדול', tip: 6500, met: (g) => g.won && g.bigCoins === 0, pay: () => 1 },
  { id: 'yoga', icon: '🧘', name: 'מדריכת היוגה', sx: 'f', goal: 'להגיע לסוף הרחוב עם שלושה לבבות מלאים', did: () => 'הגעת לסוף הרחוב עם שלושה לבבות מלאים', tip: 12000, met: (g) => g.won && g.hearts >= 3, pay: () => 1 },
  { id: 'comp', icon: '💼', name: 'איש העסקים', goal: (c) => `להרוויח לפחות ${fmt(35000 * c.f)} ฿ בנסיעה אחת`, did: (g) => `הרווחת ${fmt(g.earnings)} ฿ בנסיעה אחת`, tip: 8000, met: (g) => g.earnings >= 35000 * (g.cityF || 1), pay: () => 1 },
  { id: 'gold', icon: '💰', name: 'צייד הזהב', goal: 'לאסוף את כל מטבעות הזהב הגדולים שבדרך', did: (g) => `אספת את כל ${g.bigCoins} מטבעות הזהב הגדולים שבדרך`, tip: 12000, met: (g) => g.won && g.bigMissed === 0 && g.bigCoins > 0, pay: () => 1 },
  { id: 'acro', icon: '🤹', name: 'האקרובטית', sx: 'f', goal: 'לקפוץ מ־10 רמפות בנסיעה אחת', did: (g) => `קפצת מ־${g.rampJumps} רמפות בנסיעה אחת`, tip: 8000, met: (g) => g.rampJumps >= 10, pay: () => 1 },
  { id: 'vip', icon: '😎', name: 'נוסע VIP', goal: 'לאסוף 150 מטבעות ברצף בלי להתנגש', did: () => 'אספת 150 מטבעות ברצף בלי להתנגש', tip: 9000, met: (g) => (g.maxChain || 0) >= 150, pay: () => 1 },
  { id: 'honey', icon: '💑', name: 'הזוג בירח הדבש', sx: 'p', rain: true, goal: (c) => (c && c.id === 'bkk' ? 'נסיעה רומנטית בגשם, עד סוף הרחוב בלי אף התנגשות' : 'להגיע לסוף הרחוב בלי אף התנגשות'), did: (g) => (g.rain ? 'עברת את כל הגשם בלי אף התנגשות' : 'הגעת לסוף הרחוב בלי אף התנגשות'), tip: 15000, met: (g) => g.won && g.hitsTaken === 0, pay: () => 1 },
];
// the road routes that are not streets: the same passengers in beach words (Koh Samui) and jungle words (Chiang Mai)
const BEACH_RIDERS = {
  pack: { goal: 'להגיע לסוף החוף', did: () => 'הבאת אותו בזמן עד סוף החוף' },
  aunt: { goal: 'לאסוף על החול לפחות 5 מטבעות זהב גדולים', did: (g) => `אספת על החול ${g.bigCoins} מטבעות זהב גדולים · 250 ฿ על כל אחד` },
  shake: { goal: 'לשתות את שני שייקי הקוקוס שבדרך', did: () => 'שתית את שני שייקי הקוקוס שבדרך' },
  heavy: { goal: 'לאסוף את שני הלבבות שעל החוף', did: () => 'אספת את שני הלבבות שעל החוף' },
  acct: { goal: 'לאסוף 400 מטבעות בנסיעה אחת על החוף', did: (g) => `אספת ${fmt(g.coinsCollected)} מטבעות בנסיעה אחת על החוף` },
  scared: { goal: 'להגיע לסוף החוף בלי לשתות אף שייק', did: () => 'הגעת לסוף החוף בלי לשתות אף שייק' },
  shanti: { goal: 'להגיע לסוף החוף בלי לאסוף אף מטבע זהב גדול', did: () => 'הגעת לסוף החוף בלי לאסוף אף מטבע זהב גדול' },
  yoga: { goal: 'להגיע לסוף החוף עם שלושה לבבות מלאים', did: () => 'הגעת לסוף החוף עם שלושה לבבות מלאים' },
  comp: { goal: (c) => `להרוויח לפחות ${fmt(35000 * c.f)} ฿ בנסיעה אחת על החוף`, did: (g) => `הרווחת ${fmt(g.earnings)} ฿ בנסיעה אחת על החוף` },
  gold: { goal: 'לאסוף את כל מטבעות הזהב הגדולים שעל החוף', did: (g) => `אספת את כל ${g.bigCoins} מטבעות הזהב הגדולים שעל החוף` },
  acro: { goal: 'לקפוץ מ־10 רמפות על החול בנסיעה אחת', did: (g) => `קפצת מ־${g.rampJumps} רמפות על החול בנסיעה אחת` },
  vip: { goal: 'לאסוף 150 מטבעות ברצף בלי להיתקל באף אחד על החוף', did: () => 'אספת 150 מטבעות ברצף בלי להיתקל באף אחד' },
  honey: { goal: 'נסיעה רומנטית לאורך החוף, עד הסוף בלי אף התנגשות', did: () => 'נסעתם לאורך כל החוף בלי אף התנגשות' },
};
const JUNGLE_RIDERS = {
  pack: { goal: 'להגיע לסוף שביל הג׳ונגל', did: () => 'הבאת אותו עד סוף שביל הג׳ונגל' },
  aunt: { goal: 'לאסוף בג׳ונגל לפחות 5 מטבעות זהב גדולים', did: (g) => `אספת בג׳ונגל ${g.bigCoins} מטבעות זהב גדולים · 250 ฿ על כל אחד` },
  shake: { goal: 'לשתות את שני השייקים שמחכים בשביל', did: () => 'שתית את שני השייקים שחיכו בשביל' },
  heavy: { goal: 'לאסוף את שני הלבבות שבשביל', did: () => 'אספת את שני הלבבות שבשביל' },
  acct: { goal: 'לאסוף 400 מטבעות בנסיעה אחת בג׳ונגל', did: (g) => `אספת ${fmt(g.coinsCollected)} מטבעות בנסיעה אחת בג׳ונגל` },
  scared: { goal: 'לעבור את כל הג׳ונגל בלי לשתות אף שייק', did: () => 'עברת את כל הג׳ונגל בלי לשתות אף שייק' },
  shanti: { goal: 'לעבור את כל הג׳ונגל בלי לאסוף אף מטבע זהב גדול', did: () => 'עברת את כל הג׳ונגל בלי לאסוף אף מטבע זהב גדול' },
  yoga: { goal: 'לעבור את כל הג׳ונגל עם שלושה לבבות מלאים', did: () => 'עברת את כל הג׳ונגל עם שלושה לבבות מלאים' },
  comp: { goal: (c) => `להרוויח לפחות ${fmt(35000 * c.f)} ฿ בנסיעה אחת בג׳ונגל`, did: (g) => `הרווחת ${fmt(g.earnings)} ฿ בנסיעה אחת בג׳ונגל` },
  gold: { goal: 'לאסוף את כל מטבעות הזהב הגדולים שבג׳ונגל', did: (g) => `אספת את כל ${g.bigCoins} מטבעות הזהב הגדולים שבג׳ונגל` },
  acro: { goal: 'לקפוץ מ־10 רמפות בשביל בנסיעה אחת', did: (g) => `קפצת מ־${g.rampJumps} רמפות בשביל בנסיעה אחת` },
  vip: { goal: 'לאסוף 150 מטבעות ברצף בלי להיתקל בשום דבר בג׳ונגל', did: () => 'אספת 150 מטבעות ברצף בלי להיתקל בשום דבר' },
  honey: { goal: 'נסיעה רומנטית בג׳ונגל, עד הסוף בלי אף התנגשות', did: () => 'עברתם את כל הג׳ונגל בלי אף התנגשות' },
};
const TRAIL_RIDERS = { usm: BEACH_RIDERS, cnx: JUNGLE_RIDERS };
// every city also has a water route; businesses, riders and money are shared with the street
export const SEA = {
  bkk: { name: 'תעלות בנגקוק', btn: '🛶 שייט בתעלות בנגקוק', veh: '🛶' },
  cnx: { name: 'נהר מאה טאנג', btn: '🎋 רפטינג בנהר מאה טאנג', veh: '🎋' },
  hkt: { name: 'מפרץ פאנג נגה', btn: '🚤 שייט במפרץ פאנג נגה', veh: '🚤' },
  usm: { name: 'חוף צ׳אוונג', btn: '🌊 אופנוע ים בחוף צ׳אוונג', veh: '🌊' },
  kpg: { name: 'חוף האד רין', btn: '🛟 אבוב נגרר בשקיעה', veh: '🛟' },
  pty: { name: 'מפרץ פאטיה', btn: '🚤 ספידבוט במפרץ פאטיה', veh: '🚤' },
};
// the two route cards on each city screen: [street, water]
const CARD = { bkk: ['נסיעה בקאו סאן', 'שייט בתעלות'], cnx: ['ג׳יפ בג׳ונגל', 'רפטינג בנהר'], hkt: ['נסיעה בבנגלה', 'שייט במפרץ'], usm: ['טרקטורון בחוף', 'אופנוע ים'], kpg: ['נסיעה בהאד רין', 'אבוב נגרר'], pty: ['נסיעה בווקינג', 'ספידבוט במפרץ'] };
// the same passengers on the water, in sailing words
const SEA_RIDERS = {
  pack: { goal: 'לשוט עד סוף המסלול', did: () => 'הבאת אותו בזמן עד סוף השייט' },
  aunt: { goal: 'לדוג לפחות 5 מטבעות זהב גדולים מהמים', did: (g) => `דגת ${g.bigCoins} מטבעות זהב גדולים · 250 ฿ על כל אחד` },
  shake: { goal: 'לשתות את שני השייקים שצפים בדרך', did: () => 'שתית את שני השייקים שצפו בדרך' },
  heavy: { name: 'התייר עם המזוודות', goal: 'לאסוף את שני הלבבות שצפים בדרך', did: () => 'אספת את שני הלבבות שצפו בדרך' },
  acct: { goal: 'לאסוף 400 מטבעות בשייט אחד', did: (g) => `אספת ${fmt(g.coinsCollected)} מטבעות בשייט אחד` },
  scared: { name: 'התייר שמפחד ממים', goal: 'לשוט עד הסוף בלי לשתות אף שייק', did: () => 'שטת עד הסוף בלי לשתות אף שייק' },
  shanti: { goal: 'לשוט עד הסוף בלי לדוג אף מטבע זהב גדול', did: () => 'שטת עד הסוף בלי לדוג אף מטבע זהב גדול' },
  yoga: { goal: 'לשוט עד הסוף עם שלושה לבבות מלאים', did: () => 'שטת עד הסוף עם שלושה לבבות מלאים' },
  comp: { goal: (c) => `להרוויח לפחות ${fmt(35000 * c.f)} ฿ בשייט אחד`, did: (g) => `הרווחת ${fmt(g.earnings)} ฿ בשייט אחד` },
  gold: { goal: 'לדוג את כל מטבעות הזהב הגדולים שבדרך', did: (g) => `דגת את כל ${g.bigCoins} מטבעות הזהב הגדולים שבדרך` },
  acro: { goal: 'לקפוץ מ־10 רמפות צפות בשייט אחד', did: (g) => `קפצת מ־${g.rampJumps} רמפות צפות בשייט אחד` },
  vip: { goal: 'לאסוף 150 מטבעות ברצף בלי להיתקל בשום סירה', did: () => 'אספת 150 מטבעות ברצף בלי להיתקל בשום סירה' },
  honey: { goal: 'שייט רומנטי עד הסוף בלי אף התנגשות', did: () => 'שייט רומנטי עד הסוף בלי אף התנגשות' },
};
// weather sets: each ride draws one, so the same street feels different from ride to ride
export const WEATHER = [
  { id: 'bay', tod: 'sea', img: { hktsea: 'assets/backdrop_hktsea.webp' }, label: '☀️ בוקר שמשי במפרץ', w: 3 },
  { id: 'beachday', tod: 'sea', img: { usmsea: 'assets/backdrop_usmsea2.webp' }, label: '☀️ צהריים על החוף הלבן', w: 3 },
  { id: 'fullmoon', tod: 'sunset', img: { kpgsea: 'assets/backdrop_kpgsea2.webp' }, label: '🌕 שקיעה וירח מלא', w: 3 },
  { id: 'citybay', tod: 'golden', img: { ptysea: 'assets/backdrop_ptysea2.webp' }, label: '🌇 אחר צהריים מול העיר', w: 3 },
  { id: 'canal', tod: 'dusk', img: { bkksea: 'assets/backdrop_bkksea.webp' }, label: '🌇 שקיעה על התעלה', w: 3 },
  { id: 'river', tod: 'day', img: { cnxsea: 'assets/backdrop_cnxsea.webp' }, label: '☀️ בוקר בג׳ונגל', w: 3 },
  { id: 'jungle', tod: 'forest', img: { cnx: 'assets/backdrop_cnxforest.webp' }, label: '☀️ בוקר בג׳ונגל', w: 3 },
  { id: 'morning', tod: 'day', img: { bkk: 'assets/backdrop_morning.webp' }, label: '☀️ בוקר שמשי', w: 3 },
  { id: 'sunset', tod: 'dusk', img: { bkk: 'assets/backdrop.webp', hkt: 'assets/backdrop_hkt.webp', usm: 'assets/backdrop_usm.webp' }, label: '🌇 שקיעה', w: 3 },
  { id: 'night', tod: 'night', img: { bkk: 'assets/backdrop_night.webp', hkt: 'assets/backdrop_hkt.webp', kpg: 'assets/backdrop_kpg.webp', pty: 'assets/backdrop_pty.webp' }, label: '🌙 לילה', w: 2 },
  { id: 'rain', tod: 'rain', img: { bkk: 'assets/backdrop_rain.webp' }, label: '🌧️ גשם טרופי', w: 2, rain: true },
];
// SIAM TOURS offer per city, shown at good moments (city goals done, a new city unlocked)
const CTA = {
  bkk: 'רוצה לגלות את בנגקוק האמיתית?',
  cnx: 'רוצה לפגוש את הפילים של צ׳אנג מאי באמת?',
  hkt: 'הגיע הזמן לחוות את פוקט באמת',
  usm: 'הווילות והחופים של קוסמוי מחכים לך במציאות',
  kpg: 'מסיבת ירח מלא אמיתית? בוא נדבר',
  pty: 'פאטיה האמיתית מחכה לך',
};

// goals on the city path: each pays XP and stars once
const GOALS = [
  { icon: '🛺', ic: 'flag', txt: (c) => `לסיים את ${c.street}`, done: (c) => `סיימת את ${c.street} עד הסוף!`, xp: 150, stars: 3 },
  { icon: '🏪', ic: 'shop', txt: () => 'לפתוח את כל ארבעת העסקים', done: (c) => `פתחת את כל ארבעת העסקים ב${c.name}!`, xp: 400, stars: 5 },
  { icon: '🎫', ic: 'ticket', txt: () => 'לתפוס את כרטיס הזהב', done: () => 'תפסת את כרטיס הזהב!', xp: 250, stars: 4 },
  { icon: '🧑‍🤝‍🧑', ic: 'person', txt: () => `לרצות את כל ${RIDERS.length} הנוסעים`, done: (c) => `כל ${RIDERS.length} הנוסעים ב${c.name} מרוצים!`, xp: 600, stars: 8 },
  // the water route is its own goal: finishing the canals is not finishing the street
  { icon: '🛶', ic: 'boat', txt: (c) => `לסיים את ${SEA[c.id] ? SEA[c.id].name : 'מסלול המים'}`, done: (c) => `סיימת את ${SEA[c.id] ? SEA[c.id].name : 'מסלול המים'} עד הסוף!`, xp: 150, stars: 3 },
];
// the order the goals are shown and chased in: street, water, businesses, golden ticket, all passengers
const GOAL_ORDER = [0, 4, 1, 2, 3];
const nextGoal = (cs) => { const i = GOAL_ORDER.find((k) => !cs.goal[k]); return i === undefined ? -1 : i; };

const CSS = `
.overlay.screen{padding:0;background:#0b2a6b;align-items:stretch;justify-content:stretch}
.cityview{position:absolute;inset:0;overflow:hidden;touch-action:none;cursor:grab}
#zoomOut{position:absolute;right:12px;top:calc(env(safe-area-inset-top,0px) + 136px);z-index:4;width:46px;height:46px;border-radius:50%;border:3px solid #ffc928;background:linear-gradient(#1f4fae,#0b2a6b);box-shadow:0 3px 0 #8a5a00,0 6px 12px rgba(0,0,0,.3);display:none;align-items:center;justify-content:center;padding:0;transition:transform .14s}
#zoomOut.on{display:flex}#zoomOut:active{transform:scale(.96)}
body.cityload #pins .pin.tap{animation:pintap .5s ease-in-out infinite}
@keyframes pintap{50%{transform:translate(-50%,-100%) scale(1.12)}}
.cityview.loading::after{content:'טוען את העיר…';position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);color:#fff;font:700 18px 'Rubik',sans-serif;background:rgba(0,0,0,.35);padding:10px 18px;border-radius:14px;z-index:3;animation:pulseTxt 1.2s ease-in-out infinite}
@keyframes pulseTxt{50%{opacity:.5}}
.citypan{position:absolute;left:0;top:0;will-change:transform}
.citypan::after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:16%;background:linear-gradient(180deg,rgba(11,42,107,0),rgba(11,42,107,.55) 45%,#0b2a6b 92%);pointer-events:none;z-index:1}
.mapimg{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;-webkit-user-drag:none}
#cityBg{filter:saturate(1.12) contrast(1.05) brightness(1.03)}
.biz .spr{display:block;width:100%;height:auto;pointer-events:none;filter:drop-shadow(0 6px 6px rgba(0,0,0,.35));transform-origin:50% 90%}
@keyframes breathe{50%{transform:scale(1.025,0.985)}}
.biz.pop .spr{animation:popin .7s cubic-bezier(.2,1.6,.4,1)}
@keyframes popin{0%{transform:scale(.3);filter:brightness(3)}60%{filter:brightness(1.6)}100%{transform:none}}
.biz .lot{position:relative;width:100%;aspect-ratio:1.25;display:grid;place-items:end center;padding-bottom:6%}

.biz .sale{position:relative;display:flex;flex-direction:column;align-items:center;transform-origin:50% 100%;animation:sway 2.6s ease-in-out infinite}
@keyframes sway{50%{transform:rotate(2.5deg)}}
.biz .sale .post{position:absolute;bottom:-14px;width:7px;height:34px;background:linear-gradient(90deg,#6b3a17,#a0612d,#6b3a17);border-radius:3px;z-index:-1}
.biz .sale .board{display:flex;flex-direction:column;align-items:center;gap:2px;background:linear-gradient(180deg,#2a63c9,#0b2a6b);border:3px solid #ffc928;border-radius:12px;padding:0 10px 5px;box-shadow:0 4px 0 #8a5a00,0 8px 14px rgba(0,0,0,.35),inset 0 2px 0 rgba(255,255,255,.22);white-space:nowrap;margin-bottom:16px}
.biz .sale b{font:900 14px/1 'Rubik',sans-serif;letter-spacing:.5px;color:#fff;background:linear-gradient(180deg,#ff5d5d,#c81e2e);border:2px solid #ffc928;border-radius:7px;padding:4px 10px 3px;margin-top:-11px;box-shadow:0 2px 0 #7a0d16;text-shadow:0 1px 0 rgba(0,0,0,.35)}
.biz .sale .what{font:700 12px/1.2 'Rubik',sans-serif;color:#fff;margin-top:2px}
.biz .sale .pr{display:flex;align-items:center;gap:3px;font:900 15px/1 'Rubik',sans-serif;color:#ffd23f;text-shadow:0 1px 0 rgba(0,0,0,.4)}.biz .sale .pr.no{color:#c9d6ee}
.biz .sale .pr i.bc{width:16px;height:16px;font-size:10px}
.biz .sign{position:relative;margin-top:-14%;font:700 13px/1 'Rubik',sans-serif;white-space:nowrap;padding:4px 10px;border-radius:6px;letter-spacing:.3px;z-index:1}
.biz .sign.s1{background:linear-gradient(180deg,#b97a45,#8a5229);color:#fff3dc;border:2px solid #5c3415;transform:rotate(-2deg);box-shadow:0 3px 0 rgba(0,0,0,.3)}
.biz .sign.s2{background:#fff6e6;color:#0b6f88;border:3px solid #14c1b8;box-shadow:0 3px 0 rgba(11,42,107,.35)}
.biz .sign.s3{background:#1a1440;color:#fff;border:2px solid #ff5fc8;box-shadow:0 0 8px #ff5fc8,0 0 2px #fff inset;text-shadow:0 0 6px #ff9be3,0 0 2px #fff;animation:neon 2.4s infinite}
@keyframes neon{0%,92%,100%{opacity:1}94%{opacity:.6}96%{opacity:1}97%{opacity:.7}}
.biz .sign.s4{background:linear-gradient(180deg,#ffe27a,#ffb800);color:#5a3300;border:2px solid #fff3b0;padding:5px 12px;border-radius:8px;box-shadow:0 0 0 3px #a86b00,0 4px 0 3px rgba(0,0,0,.3),0 0 14px rgba(255,201,40,.8);background-image:radial-gradient(circle,#fff 1.5px,transparent 2px),linear-gradient(180deg,#ffe27a,#ffb800);background-size:10px 100%,100% 100%;background-position:5px -9px,0 0;background-repeat:repeat-x,no-repeat}
.goalsbtn{position:relative}.goalsbtn em{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;border-radius:10px;background:#ff2d55;color:#fff;font:700 12px/20px 'Rubik',sans-serif;font-style:normal;border:2px solid #fff}
.biz .bar2{width:70%;height:8px;border-radius:6px;background:rgba(11,42,107,.55);border:2px solid #fff;overflow:hidden;margin-top:-6px;position:relative}
.biz .bar2 i{display:block;height:100%;background:linear-gradient(90deg,#ffc928,#ff9f1c)}
.sheet .sprbig{width:130px;height:130px;object-fit:contain;margin:-60px auto 0;display:block;filter:drop-shadow(0 8px 8px rgba(0,0,0,.3))}
.sheet .nextbox{display:flex;align-items:center;gap:10px;background:#fff;border:2px dashed #14c1b8;border-radius:14px;padding:6px 10px;margin:8px 0 4px;text-align:right}
.sheet .nextbox img{width:84px;height:84px;object-fit:contain;flex:none}
.sheet .nextbox b{display:block;color:var(--navy);font-size:16px}.sheet .nextbox span{display:block;font-size:13px;color:#5a6a8a;line-height:1.35}.sheet .nextbox em{font-style:normal;font-weight:700;color:#1f8a4c;font-size:14px}
.wpan{position:absolute;left:0;top:0;width:125%;height:125%;will-change:transform;touch-action:none}
#world{background:#dfe8f4;touch-action:none}
.mapbg{position:absolute;inset:0;background-size:100% 100%}
.fog{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.topbar{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:6px;padding:calc(env(safe-area-inset-top,0px) + 10px) 10px 0;z-index:3;direction:ltr}
.topbar .sp{flex:1}
.pill{display:flex;align-items:center;gap:6px;height:34px;background:linear-gradient(180deg,#2a5fc4,#0e2f78);color:#fff;border:2px solid #ffd34d;border-radius:12px;padding:0 10px 0 3px;font:800 16px/1 'Rubik',sans-serif;box-shadow:0 3px 0 rgba(0,0,0,.3),inset 0 2px 0 rgba(255,255,255,.2);font-variant-numeric:tabular-nums;white-space:nowrap}
.pill.bump{animation:bump .3s}
i.bc{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3a0,#ffc928 55%,#c98a00);font-style:normal;color:#7a4a00;font-size:14px;font-weight:800;box-shadow:inset 0 -2px 0 rgba(122,74,0,.35);flex:none}
i.st{display:inline-grid;place-items:center;width:24px;height:24px;font-style:normal;color:var(--gold);font-size:22px;line-height:1;text-shadow:0 2px 0 #c98a00;flex:none}
.prof{position:relative;display:flex;align-items:center;background:none;padding:0;flex:none;margin-right:10px}
.prof .pav{position:relative;z-index:2;width:52px;height:52px;border-radius:14px;border:2.5px solid #ffd34d;background:#0b2a6b;overflow:hidden;box-shadow:0 0 0 1.5px #a87400,0 3px 0 #8a5a00,0 6px 10px rgba(0,0,0,.3);flex:none}
.pav img{width:100%;height:100%;object-fit:cover;display:block}
.prof .pinfo{margin-left:-10px;height:42px;padding:0 8px 0 18px;background:linear-gradient(180deg,#2a5fc4,#0e2f78);border:2px solid #ffd34d;border-left:0;border-radius:0 12px 12px 0;display:flex;align-items:center;gap:8px;box-shadow:0 3px 0 rgba(0,0,0,.3),inset 0 2px 0 rgba(255,255,255,.2)}
.prof .pmid{display:flex;flex-direction:column;gap:5px;width:78px}
.prof .pname{font:800 14px/1.1 'Rubik',sans-serif;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:rtl;text-align:right}
.prof .pxp{height:6px;border-radius:4px;background:#0a1f55;box-shadow:inset 0 1px 1px rgba(0,0,0,.5);overflow:hidden}.prof .pxp i{display:block;height:100%;width:calc(var(--p,0)*1%);background:linear-gradient(180deg,#ffe066,#ffb300)}
.plv{position:relative;flex:none;width:32px;height:35px;display:grid;place-items:center;font:800 14px/1 'Rubik',sans-serif;color:#0b2a6b;background:center/contain no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 35'%3E%3Cpath d='M14 2.2a4 4 0 014 0l10.2 5.9a4 4 0 012 3.5v11.8a4 4 0 01-2 3.5L18 32.8a4 4 0 01-4 0L3.8 26.9a4 4 0 01-2-3.5V11.6a4 4 0 012-3.5z' fill='%23fff6dd' stroke='%23e0a52a' stroke-width='2.4'/%3E%3C/svg%3E")}
.tb2{left:auto;right:10px;top:calc(env(safe-area-inset-top,0px) + 128px)}
.tb2{position:absolute;top:calc(env(safe-area-inset-top,0px) + 76px);left:10px;display:flex;gap:8px;z-index:3;direction:ltr}
.tile{position:relative;width:58px;height:58px;border-radius:15px;background:linear-gradient(180deg,#2f6ad6,#0e2f78);border:2px solid #ffd34d;box-shadow:0 4px 0 #0a1f55,0 7px 12px rgba(0,0,0,.3),inset 0 2px 0 rgba(255,255,255,.25);display:grid;place-items:center;padding:0 0 8px}
.tile .ic{width:30px;height:30px;filter:drop-shadow(0 2px 0 rgba(0,0,0,.3))}
.tile small{position:absolute;left:50%;bottom:4px;transform:translateX(-50%);white-space:nowrap;color:#fff;font:700 11px/1 'Rubik',sans-serif;text-shadow:0 1px 0 rgba(0,0,0,.4)}
.tile .ic{margin-top:-6px}
.tile em{position:absolute;top:-8px;right:-8px;min-width:22px;height:22px;border-radius:11px;background:#ff2d55;color:#fff;font:800 12px/18px 'Rubik',sans-serif;font-style:normal;padding:0 5px;border:2px solid #fff}
button,.bag,[role=button]{transition:scale .14s ease-out,box-shadow .14s ease-out}
button:active,.bag:active,[role=button]:active{scale:.96}
.tile:active,.gobtn:active,.pill:active{box-shadow:0 1px 0 #8a5a00,0 3px 6px rgba(0,0,0,.25)}
/* small phones (iPhone SE and the like): the same bar, a little tighter, so nothing is cut or wraps */
@media (max-width:360px){.topbar{padding-left:6px;padding-right:6px}.prof{margin-right:2px}.prof .pmid{width:44px}.prof .pav{width:46px;height:46px}.prof .pinfo{height:38px;gap:5px;padding:0 6px 0 15px}.plv{width:28px;height:31px;font-size:13px}.pill{height:30px;font-size:13px;gap:4px;padding:0 7px 0 2px}.pill i.bc,.pill .st{transform:scale(.85)}.topbar{gap:4px}.gobtn b{font-size:19px;white-space:nowrap}.gobtn .ic{width:28px;height:28px}.gobtn{height:56px}.tile{width:52px;height:52px}}
.wbot{position:absolute;left:0;right:0;bottom:0;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 12px calc(env(safe-area-inset-bottom,0px) + 22px);direction:ltr;pointer-events:none}
.wbot>*{pointer-events:auto}
.gobtn{flex:1;max-width:240px;height:62px;display:flex;align-items:center;justify-content:center;gap:10px;border-radius:20px;background:linear-gradient(180deg,#7fe04e 0%,#41b52c 55%,#2a921c 100%);border:2.5px solid #ffd34d;box-shadow:0 5px 0 #1a6b12,0 9px 16px rgba(0,0,0,.35),inset 0 3px 0 rgba(255,255,255,.4)}
.gobtn b{font:800 24px/1 'Rubik',sans-serif;color:#fff;text-shadow:0 3px 0 #1a6b12}
.gobtn .ic{width:34px;height:34px}
.sqb{position:relative;width:52px;height:52px;border-radius:15px;background:linear-gradient(180deg,#2a63c9,#0b2a6b);border:3px solid #ffc928;box-shadow:0 3px 0 #8a5a00,0 6px 10px rgba(0,0,0,.25);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:0}
.sqb .ic{width:24px;height:24px}.sqb small{font:800 11px/1 'Rubik',sans-serif;color:#fff}
.sqb em{position:absolute;top:-7px;right:-7px;min-width:20px;height:20px;border-radius:10px;background:#ff2d55;color:#fff;font:800 12px/20px 'Rubik',sans-serif;font-style:normal;padding:0 5px;border:2px solid #fff}
.profhead{position:relative;width:110px;margin:0 auto 12px}
.ucard{display:flex;align-items:center;gap:10px;background:#fff;border-radius:18px;padding:10px 12px;margin:8px 0;text-align:right;box-shadow:0 3px 0 rgba(11,42,107,.18);border:2px solid rgba(11,42,107,.08)}
.ucard .uic{flex:none;width:52px;height:52px;border-radius:50%;background:linear-gradient(var(--c1),var(--c2));border:3px solid #ffc928;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 0 rgba(0,0,0,.2)}
.ucard .uic .ic{width:30px;height:30px;filter:drop-shadow(0 2px 0 rgba(0,0,0,.25))}
.ucard .utx{flex:1;min-width:0}.ucard .utx b{display:block;color:var(--navy);font-size:17px;line-height:1.2}
.ucard .utx small{display:block;color:#5a6a8a;font-size:13px;line-height:1.3;margin-top:2px}
.ucard .utx small.unx{color:#1f6fd1;font-weight:700}
.ucard .upips{display:flex;gap:4px;margin-top:6px}.ucard .upips i{width:18px;height:6px;border-radius:4px;background:#e6dcc6}.ucard .upips i.on{background:linear-gradient(90deg,var(--c1),var(--c2))}
.ucard .ubuy{flex:none;display:flex;align-items:center;gap:4px;padding:8px 10px;border-radius:14px;border:0;background:linear-gradient(#ffe066,#ffc928);color:var(--navy);font:800 15px Rubik,sans-serif;box-shadow:0 4px 0 #c98a00;transition:transform .14s}
.ucard .ubuy:active{transform:scale(.96)}.ucard .ubuy:disabled{filter:grayscale(1);opacity:.55}.ucard .ubuy .ic{width:18px;height:18px}
.ucard .umax{flex:none;color:#1f8a4c;font-weight:800;font-size:14px}
.ucard .ulock{flex:none;display:flex;align-items:center;gap:4px;color:#5a6a8a;font-weight:800;font-size:14px;background:#eee6d4;border-radius:12px;padding:6px 9px}.ucard .ulock .ic{width:16px;height:16px}
.ucard.locked .uic{filter:grayscale(.85);opacity:.7}.ucard.locked .utx b{color:#6b7591}
.sheet .shx{position:sticky;top:0;float:left;z-index:3;width:44px;height:44px;margin:-4px -4px -44px 0;border-radius:50%;border:3px solid #ffc928;background:linear-gradient(#1f4fae,#0b2a6b);color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 0 #8a5a00,0 6px 12px rgba(0,0,0,.25);padding:0;transition:transform .14s}
.sheet .shx:active{transform:scale(.96)}.sheet .shx.shx-a{position:absolute;top:12px;left:12px;float:none;margin:0}.sheet .shx.shx-a:active{transform:scale(.96)}.sheet .shx .ic{width:20px;height:20px}.profhead .pav.big{display:block;width:110px;height:110px;border-radius:26px;border:4px solid #ffc928;overflow:hidden;box-shadow:0 5px 0 #8a5a00,0 10px 20px rgba(0,0,0,.3);background:#0b2a6b}
.profhead .plv{position:absolute;right:-16px;bottom:-10px;width:42px;height:46px;font-size:17px}
.pnamebox{display:flex;gap:8px;align-items:center;margin:4px 0 8px}.pnamebox input{flex:1;min-width:0;height:48px;border-radius:14px;border:3px solid #0b2a6b;padding:0 12px;font:800 18px 'Rubik',sans-serif;color:#0b2a6b;direction:rtl;text-align:right;background:#fff;-webkit-user-select:text;user-select:text}
.pnamebox .pnsave{width:auto;margin:0;padding:10px 18px;font-size:18px}
.avgrid{display:grid;grid-template-columns:repeat(5,1fr);gap:7px;margin:2px 0 10px}.avpick{padding:0;border-radius:12px;overflow:hidden;border:3px solid transparent;aspect-ratio:1;background:#0b2a6b}.avpick.on{border-color:#ffc928;box-shadow:0 0 0 2px #0b2a6b}.avpick img{width:100%;height:100%;object-fit:cover;display:block}
.lvl{position:relative;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--teal) calc(var(--p)*1%),rgba(255,255,255,.35) 0);box-shadow:0 3px 0 rgba(0,0,0,.25);flex:none}
.lvl b{width:36px;height:36px;border-radius:50%;background:var(--navy);color:#fff;display:grid;place-items:center;font-size:18px;border:2px solid #fff}
.lvl small{position:absolute;bottom:-7px;left:50%;transform:translateX(-50%);background:#fff;color:var(--navy);font-size:10px;font-weight:700;border-radius:6px;padding:0 4px;white-space:nowrap}
.iconbtn{width:44px;height:44px;border-radius:14px;background:rgba(255,255,255,.94);font-size:22px;display:grid;place-items:center;box-shadow:0 3px 0 rgba(11,42,107,.35);color:var(--navy);font-weight:700;padding:0;flex:none}
.cityname{position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + 64px);transform:translateX(-50%);background:rgba(255,255,255,.92);color:var(--navy);font-weight:700;font-size:17px;padding:2px 14px;border-radius:12px;z-index:3;box-shadow:0 3px 0 rgba(11,42,107,.3);white-space:nowrap}
.pin{position:absolute;transform:translate(-50%,-100%);width:30px;height:40px;z-index:2;background:none;padding:0;overflow:visible}
.pin .mk{display:block;width:26px;height:35px;margin:5px 2px 0;filter:drop-shadow(0 3px 2px rgba(0,0,0,.35))}
.pin .mk svg{width:100%;height:100%;display:block}
@keyframes mkb{50%{transform:translateY(-3px)}}
.pin .lab{position:absolute;left:50%;transform:translateX(calc(-50% + var(--dx,0px)));display:flex;flex-direction:column;align-items:center;white-space:nowrap}
.pin.up .lab{bottom:calc(100% + 2px)}
.pin.down .lab{top:calc(100% + 4px)}
.pin.side .lab{left:calc(100% + 2px);top:-2px;transform:none;flex-direction:row;align-items:center;gap:4px;direction:ltr}
.pin.side .lab .bag{margin-top:0}
.pin.sidel .lab{left:auto;right:calc(100% + 2px);top:-4px;transform:none}
.pin .plate{position:relative;z-index:1;display:flex;align-items:center;height:34px;background:linear-gradient(180deg,var(--c1,#2f6ad6),var(--c2,#0b2a6b));border:2px solid #ffd34d;border-radius:12px;padding:0 13px 0 30px;margin-left:16px;box-shadow:0 3px 0 rgba(0,0,0,.28),0 6px 10px rgba(0,0,0,.22),inset 0 2px 0 rgba(255,255,255,.32),inset 0 -2px 0 rgba(0,0,0,.15);direction:rtl}
.pin .plate b{font:800 17px/1 'Rubik',sans-serif;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.35);background:none;border:0;padding:0;box-shadow:none}
.pin .pico{position:absolute;left:-18px;top:50%;width:42px;height:42px;margin-top:-21px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff6d8,#ffe09a 55%,#f0b43c);display:grid;place-items:center;border:2px solid #ffd34d;box-shadow:0 0 0 2px var(--c2,#0b2a6b),0 3px 0 rgba(0,0,0,.3),0 5px 8px rgba(0,0,0,.25)}
.pin .pico .ic{width:28px;height:28px;filter:drop-shadow(0 1px 0 rgba(0,0,0,.25))}
.pin .pct{position:absolute;right:-8px;top:-10px;background:#0b2a6b;color:#ffd23f;font:800 10px/1 'Rubik',sans-serif;border:1.5px solid #ffd34d;border-radius:7px;padding:2px 5px;direction:ltr}
.pin .pct.full{padding:1px 2px}.pin .pct .ic{width:15px;height:15px;display:block}
.pin .plate .pdone{width:20px;height:20px}
.pin .pbar{position:absolute;left:12px;right:12px;bottom:-6px;height:6px;border-radius:4px;background:#0b2a6b;border:2px solid #ffc928;overflow:hidden}
.pin .pbar i{display:block;height:100%;background:linear-gradient(90deg,#ffe066,#ffb300)}
.pin .lab .bag{position:relative;z-index:0;transform:none;left:auto;top:auto;margin:-3px 0 0 16px;animation:none;background:linear-gradient(180deg,#fffaf0,#ffe8a6);border:1.5px solid #e2a92b;box-shadow:0 2px 0 rgba(150,100,0,.35),0 4px 6px rgba(0,0,0,.2);color:#3a2a10;font:800 14px/1 'Rubik',sans-serif;padding:5px 10px 3px 4px;gap:4px;border-radius:0 0 10px 10px}
.pin .lab .bag i.bc{width:17px;height:17px;font-size:10px}

.pin.lock .plate{--c1:#8b97ab;--c2:#556179}
.pin.lock .pico{background:radial-gradient(circle at 35% 30%,#fff,#d6deea);box-shadow:0 0 0 2px #556179,0 3px 0 rgba(0,0,0,.3)}
.pin.lock .mk{animation:none}
.pin b{background:var(--navy);color:#fff;border:3px solid var(--gold);border-radius:14px;padding:3px 12px;font-size:17px;white-space:nowrap;box-shadow:0 4px 0 rgba(0,0,0,.3)}
.pin .dot{width:11px;height:11px;border-radius:50%;background:var(--gold);border:2px solid #fff;box-shadow:0 0 0 4px rgba(255,201,40,.3)}
.pin b{display:inline-flex;align-items:center;gap:8px}.pin b .pinpct{display:inline-block;font-style:normal;margin:0;background:#ffc928;color:var(--navy);border-radius:9px;padding:0 6px;font-size:14px}
.pin.lock b .pinpct{display:none}
.pin.lock b{background:rgba(11,42,107,.8);border-color:#bfe7fb}
.pin.lock .dot{background:#bfe7fb;animation:none}
@keyframes pulse{50%{box-shadow:0 0 0 12px rgba(255,201,40,0)}}
.sheet .aglogo{display:block;width:170px;margin:4px auto 2px}
.bag.agent .aglogo{position:absolute;left:50%;top:100%;transform:translateX(-50%);width:84px;margin-top:3px;background:#fff;border-radius:6px;padding:2px 5px;box-shadow:0 2px 0 rgba(0,0,0,.15)}
.bag.agent{padding:2px 10px 2px 2px;gap:5px;border-color:#14c1b8;box-shadow:0 3px 0 #0b8a83}
.bag.agent .face.fa{width:28px;height:28px;box-shadow:0 0 0 2px #fff}.bag.agent .face.fa i{font-size:17px}
.bag{position:absolute;transform:translate(-50%,-100%);z-index:3;display:flex;align-items:center;gap:4px;background:#fff;border:3px solid var(--gold);border-radius:999px;padding:2px 10px 2px 3px;font-weight:700;font-size:15px;color:#7a4a00;box-shadow:0 3px 0 #c98a00;animation:bob 1.2s ease-in-out infinite;white-space:nowrap}
@keyframes bob{50%{transform:translate(-50%,-112%)}}
.node{position:absolute;transform:translate(-50%,-50%);width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-size:20px;background:rgba(11,42,107,.75);border:3px solid rgba(255,255,255,.7);z-index:2;padding:0}
.node.cur{background:var(--gold);border-color:#fff;animation:pulse 1.4s infinite}
.node.done{background:#1fae5b;border-color:#fff;color:#fff}
.biz{position:absolute;transform:translate(-50%,-80%);display:flex;flex-direction:column;align-items:center;z-index:2;background:none;padding:0;width:36%}
/* a built business stands on its circle: the picture's base sits just in front of the circle's centre, and the name sign,
   income bubble and level dots hang below it instead of pushing the building up off the circle */
.biz:not(.no){transform:translate(-50%,-75%)} /* picture base at the circle's front edge (about 3% of the map's height below its centre) */
.biz .under{position:absolute;top:100%;left:50%;width:max-content;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;margin-top:-9%;z-index:4}
.bplate{position:relative;z-index:2;display:flex;align-items:center;height:28px;background:linear-gradient(180deg,var(--c1),var(--c2));border:2px solid #ffd34d;border-radius:11px;padding:0 11px 0 25px;margin-left:14px;box-shadow:0 3px 0 rgba(0,0,0,.28),0 5px 8px rgba(0,0,0,.22),inset 0 2px 0 rgba(255,255,255,.3),inset 0 -2px 0 rgba(0,0,0,.15);direction:rtl;white-space:nowrap}
.bplate b{font:800 13px/1 'Rubik',sans-serif;color:#fff;text-shadow:0 1px 1px rgba(0,0,0,.4)}
.bplate .pico{position:absolute;left:-15px;top:50%;width:34px;height:34px;margin-top:-17px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff6d8,#ffe09a 55%,#f0b43c);display:grid;place-items:center;border:2px solid #ffd34d;box-shadow:0 0 0 2px var(--c2),0 2px 0 rgba(0,0,0,.3),0 4px 6px rgba(0,0,0,.25)}
.bplate .pico .ic{width:22px;height:22px}
.biz .under .coinb,.biz .under .vip{position:relative;z-index:1;top:auto;right:auto;margin:-3px 0 0 14px;animation:none;display:flex;align-items:center;gap:3px;background:linear-gradient(180deg,#fffaf0,#ffe8a6);border:1.5px solid #e2a92b;border-radius:0 0 9px 9px;box-shadow:0 2px 0 rgba(150,100,0,.35),0 3px 6px rgba(0,0,0,.2);color:#3a2410;font:800 12px/1 'Rubik',sans-serif;padding:4px 9px 3px 3px}
.biz .under .coinb i.bc{width:15px;height:15px;font-size:9px}
.biz .under .coinb.full{background:linear-gradient(180deg,#fff3c0,#ffd23f)}
.biz .under .lv{margin:4px 0 0 14px;gap:4px}.biz .under .lv span{width:7px;height:7px;background:rgba(10,20,50,.45);border:1px solid rgba(255,255,255,.55)}.biz .under .lv span.on{background:radial-gradient(circle at 35% 30%,#fff6b0,#ffc928);border-color:#fff3c0;box-shadow:0 0 4px rgba(255,201,40,.8)}
.biz .under .srow .sign{margin-top:0}
.biz .b{position:relative;width:62px;height:62px;border-radius:50%;background:#fff;border:4px solid var(--gold);display:grid;place-items:center;font-size:32px;box-shadow:0 5px 0 rgba(11,42,107,.45)}
.biz.no .b{background:rgba(255,255,255,.75);border-color:#fff;filter:grayscale(.85)}
.biz.bld .b{background:conic-gradient(#ffc928 calc(var(--p)*1%),#e7dcc4 0);border-color:#ff9f1c}
.biz.bld .b::before{content:'';position:absolute;inset:5px;border-radius:50%;background:#fff6e6}
.biz.bld .b span{position:relative;animation:hammer .5s ease-in-out infinite;transform-origin:70% 80%}
@keyframes hammer{50%{transform:rotate(-18deg) translateY(-2px)}}
.biz .dust{position:absolute;bottom:2px;width:8px;height:8px;border-radius:50%;background:rgba(160,130,90,.55);animation:dust 1s ease-out infinite}
.biz .dust.d2{animation-delay:.33s;left:8px}.biz .dust.d3{animation-delay:.66s;right:8px}
@keyframes dust{0%{opacity:.9;transform:translate(0,0) scale(.6)}100%{opacity:0;transform:translate(var(--dx,10px),-16px) scale(1.8)}}
.biz .timer{margin-top:3px;background:#ff9f1c;color:#fff;border-radius:10px;padding:1px 8px;font-size:13px;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}
.biz .lv{display:flex;gap:3px;margin-top:3px;position:relative}.biz .lv span{width:9px;height:9px;border-radius:50%;background:rgba(11,42,107,.55);border:1.5px solid #fff}.biz .lv span.on{background:var(--gold)}
.biz .price{margin-top:3px;display:flex;align-items:center;gap:3px;background:var(--navy);color:#fff;border-radius:10px;padding:1px 7px 1px 2px;font-size:13px;font-weight:700;white-space:nowrap}
.biz .price i.bc{width:16px;height:16px;font-size:10px}
.biz .price.ok{background:#1fae5b}
.biz .coinb{position:absolute;top:-6px;display:flex;align-items:center;gap:3px;background:#fff;border:3px solid var(--gold);border-radius:999px;padding:1px 8px 1px 2px;font-size:14px;font-weight:700;color:#7a4a00;animation:bob2 1.1s ease-in-out infinite;white-space:nowrap;box-shadow:0 3px 0 #c98a00}
.biz .coinb i.bc{width:18px;height:18px;font-size:11px}
.biz .coinb.full{background:var(--gold);color:var(--navy)}
.biz .srow{position:relative;display:flex;justify-content:center;align-items:center;gap:4px}.biz .srow .coinb{position:relative;top:0;right:0;z-index:3;font-size:12px;padding:0 6px 0 1px;border-width:2px}.biz .srow .coinb i.bc{width:15px;height:15px;font-size:9px}.biz .under .sign{font-size:11px;padding:3px 7px}.biz .under .lv span{width:7px;height:7px}.biz .under .lv{margin-top:2px}.biz .srow .vip{position:absolute;top:-40px;right:-8px}
.biz .vip{position:absolute;top:-10px;right:0;font-size:26px;animation:bob2 .8s ease-in-out infinite}
.biz .under .vipb{position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(-50%);z-index:5;white-space:nowrap;display:flex;align-items:center;gap:4px;padding:4px 10px;border-radius:999px;background:linear-gradient(#fff3b0,#ffc928);border:2px solid #b07800;color:#0b2a6b;font:800 13px Rubik,sans-serif;box-shadow:0 3px 0 #8a5a00,0 6px 12px rgba(0,0,0,.3);animation:cbob 1.1s ease-in-out infinite;cursor:pointer}
.biz .under .vipb .ic{width:16px;height:16px}
@keyframes bob2{50%{transform:translateY(-5px)}}
.bottombar{position:absolute;left:0;right:0;bottom:0;padding:40px 12px calc(env(safe-area-inset-bottom,0px) + 12px);z-index:3;background:linear-gradient(180deg,rgba(13,40,110,0) 0,rgba(13,40,110,.7) 34px,#0e2a6e 70px,#0a1f55 100%);pointer-events:none}.bottombar>*{pointer-events:auto}


#seaRow{margin-bottom:8px;grid-template-columns:1fr}
.rider{display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.95);border-radius:12px;padding:3px 10px;font-size:14px;color:var(--navy);margin-bottom:6px;white-space:nowrap;overflow:hidden;box-shadow:0 3px 0 rgba(11,42,107,.35);direction:rtl}
.rider{width:100%;border:0;font:inherit;cursor:pointer;text-align:right;white-space:normal;padding:6px 10px!important;gap:10px!important;border:2px solid #ffc928!important}
.face{position:relative;display:block;flex:none;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 50% 35%,#fff3c4,#ffc928);box-shadow:0 0 0 3px #fff,0 3px 8px rgba(11,42,107,.3)}
.face img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.face i{display:none;position:absolute;inset:0;align-items:center;justify-content:center;font-style:normal}
.face.noimg img{display:none}.face.noimg i{display:flex}
.face.fs{width:54px;height:54px}.face.fs i{font-size:30px}
.face.fm{width:46px;height:46px}.face.fm i{font-size:26px}
.face.fb{width:150px;height:150px;margin:-70px auto 6px;box-shadow:0 0 0 5px #fff,0 0 0 9px #ffc928,0 10px 24px rgba(11,42,107,.35)}.face.fb i{font-size:84px}
.face.sad img{filter:saturate(.85)}
.face.fx{width:220px;height:220px;margin:0 auto;box-shadow:0 0 0 6px #fff,0 0 0 12px #ffc928,0 14px 40px rgba(0,0,0,.4);animation:fxpop .7s cubic-bezier(.2,1.6,.4,1) both}.face.fx i{font-size:130px}
@keyframes fxpop{0%{transform:scale(.2) rotate(-12deg);opacity:0}100%{transform:none;opacity:1}}
.rider .rb{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.25}
.rider .rb small{font-size:11px;color:#0b6f88;font-weight:700}.rider .rb b{font-size:15px}.rider .rb i{font-style:normal;font-size:12px;color:#5a6a8a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rider .sw{flex:none;color:var(--navy);font-weight:800;font-size:13px;background:#ffc928;border-radius:10px;padding:7px 9px;box-shadow:0 2px 0 #c99700}
.rider.hint .sw{animation:swp 1s ease-in-out infinite}@keyframes swp{50%{transform:scale(1.12)}}
.rlist{max-height:56vh;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain;margin:8px 0 2px;display:flex;flex-direction:column;gap:6px}
.rrow{display:flex;align-items:center;gap:8px;background:#fff;border:2px solid #e3e8f2;border-radius:14px;padding:6px 10px;font:inherit;color:var(--navy);text-align:right;cursor:pointer;direction:rtl}
.rrow.on{border-color:#ffc928;background:#fff8dc}.rrow.done{opacity:.7}
.rrow .em{font-size:28px}.rrow .tx{flex:1;font-size:13px;color:#5a6a8a;line-height:1.3}.rrow .tx b{display:block;font-size:15px;color:var(--navy)}
.rrow .tp{font-weight:700;color:#1fae5b;font-size:13px;white-space:nowrap}
.rider .em{font-size:30px}
.sheet .brief{display:flex;justify-content:space-between;align-items:center;gap:10px;background:#fff;border-radius:14px;padding:10px 14px;margin:8px 0;text-align:right;color:var(--navy);font-size:17px;box-shadow:0 2px 0 rgba(11,42,107,.15)}
.sheet .brief b{flex:none;font-size:13px;color:#5a6a8a;white-space:nowrap}.sheet .brief span{flex:1;min-width:0;text-align:left;line-height:1.25}
.sheet .brief.goal{box-sizing:border-box;min-height:66px} /* the mission row always keeps room for two lines, so the sheet never jumps between passengers */.sheet .brief span{font-weight:700}.sheet .tipb span{color:#1fae5b}.rider>span:nth-child(2){overflow:hidden;text-overflow:ellipsis}.rider b{font-weight:700}.rider .tip{margin-right:auto;color:#1fae5b;font-weight:700;white-space:nowrap}
.brow{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;direction:rtl}
.rtop{display:flex;align-items:center;gap:8px;margin-bottom:8px;direction:rtl}.rtop .sp{flex:1}
.rtop #upBtn{width:46px;height:46px;font-size:24px;border-radius:13px;background:linear-gradient(180deg,#9fd8ff,#4aa3ea);border:2px solid #ffd34d;box-shadow:0 4px 0 #1f5fa8,0 6px 10px rgba(0,0,0,.28),inset 0 2px 0 rgba(255,255,255,.5)}
.rtop #upBtn .ic{width:30px;height:30px}
.rpill{display:flex;align-items:center;gap:8px;height:44px;border:2px solid #fff1b0;font:800 16px/1 'Rubik',sans-serif;color:var(--navy);background:linear-gradient(180deg,#ffe98a,#ffcf3a 55%,#f5b414);border-radius:14px;padding:0 10px 0 5px;box-shadow:0 0 0 1.5px #b77d00,0 4px 0 #a86f00,0 6px 10px rgba(0,0,0,.28),inset 0 2px 0 rgba(255,255,255,.5);cursor:pointer;direction:rtl}
.rpill>span:not(.face):not(.pi){max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rpill .face{width:34px;height:34px}.rpill .face i{font-size:20px}.rpill .pi{font-size:20px}
.rpill.hint{animation:pulse 1.2s ease-in-out infinite}
.rcards{display:grid;grid-template-columns:1fr 1fr;gap:10px;direction:rtl}
.rcards.one{grid-template-columns:1fr}
.rcard{position:relative;border:2.5px solid #ffd34d;padding:0;border-radius:18px;overflow:hidden;aspect-ratio:1.5;cursor:pointer;background:#0b2a6b;box-shadow:0 0 0 1.5px #a87400,0 5px 0 #7a5000,0 9px 16px rgba(0,0,0,.4)}
.rcards.one .rcard{aspect-ratio:2.6}
.rcard .art{position:absolute;inset:0;background-size:cover;background-position:center top}
.rcard b{position:absolute;left:7px;right:7px;bottom:7px;display:block;padding:9px 6px 10px;border-radius:12px;border:1.5px solid rgba(255,230,150,.75);font:800 18px/1.1 'Rubik',sans-serif;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.35);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rcard.st b{background:linear-gradient(180deg,#e9922a,#b85a0c);box-shadow:inset 0 2px 0 rgba(255,255,255,.35),0 3px 0 #7a3a00}
.rcard.sea b{background:linear-gradient(180deg,#2c7be8,#123f9e);box-shadow:inset 0 2px 0 rgba(255,255,255,.35),0 3px 0 #0a2560}
.rcard:active{box-shadow:0 0 0 1.5px #a87400,0 2px 0 #7a5000,0 4px 8px rgba(0,0,0,.35)}
.brow .big{margin:0}
.sheet{position:absolute;left:0;right:0;bottom:0;z-index:6;background:var(--cream);border-radius:26px 26px 0 0;padding:18px 18px calc(env(safe-area-inset-bottom,0px) + 16px);box-shadow:0 -10px 40px rgba(0,0,0,.35);transform:translateY(105%);transition:transform .28s cubic-bezier(.2,1.2,.4,1);text-align:center;direction:rtl}
/* a closed sheet is also hidden, so a big face or picture sticking out of its top edge never stays on screen */
.sheet.scrolly{max-height:calc(100% - env(safe-area-inset-top,0px) - 12px);overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
.sheet{visibility:hidden;transition:transform .28s cubic-bezier(.2,1.2,.4,1),visibility 0s linear .3s}
.sheet.on{transform:none;visibility:visible;transition:transform .28s cubic-bezier(.2,1.2,.4,1),visibility 0s}
.sheetbg{position:absolute;inset:0;z-index:5;background:rgba(11,42,107,.35);display:none}.sheetbg.on{display:block}
.sheet h3{margin:0;font-size:24px;color:var(--navy)}
.sheet .em{font-size:46px;line-height:1.1}
.sheet .line{font-size:16px;color:#24345f;margin:4px 0}
.sheet .small{font-size:14px;color:#5a6a8a}
.sheet .bar{height:12px;border-radius:8px;background:#e6dcc6;overflow:hidden;margin:8px 0 2px}.sheet .bar i{display:block;height:100%;background:linear-gradient(90deg,var(--teal),var(--gold))}
.sheet .big:disabled{filter:grayscale(1);opacity:.6}
.sheet .big{display:flex;align-items:center;justify-content:center;gap:6px}
.sheet .alt{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;margin-top:8px;padding:10px;border-radius:14px;font-size:18px;font-weight:700;background:#fff;color:var(--navy);border:3px solid var(--navy);box-shadow:0 4px 0 var(--navy)}
.sheet .alt:disabled{opacity:.5}
/* passport */
.pp{max-height:78vh;overflow-y:auto;margin:0 -6px;padding:0 6px}
.ppcover{background:linear-gradient(160deg,#123a8a,#0b2a6b);color:#fff;border-radius:18px;padding:12px 14px;margin:4px 0 10px;border:2px solid var(--gold);box-shadow:inset 0 0 0 4px rgba(255,201,40,.18)}
.ppcover h3{color:var(--gold)!important;letter-spacing:1px}.ppcover small{color:#bfe7fb;font-size:13px}
.ppbar{height:10px;border-radius:6px;background:rgba(255,255,255,.18);overflow:hidden;margin-top:8px}.ppbar i{display:block;height:100%;background:linear-gradient(90deg,var(--teal),var(--gold))}
.ppgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;background:#f7efd9;border-radius:16px;padding:12px;background-image:repeating-linear-gradient(0deg,transparent 0 22px,rgba(11,42,107,.05) 22px 23px)}
.ppc{position:relative;background:none;padding:6px 2px 4px;display:flex;flex-direction:column;align-items:center;gap:3px;color:var(--navy)}
.stamp{--ink:#c0392b;width:112px;height:112px;border-radius:50%;border:4px double var(--ink);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;transform:rotate(var(--rot,-8deg));font-weight:800;line-height:1.05;position:relative;background:radial-gradient(circle,rgba(255,255,255,.35),transparent 70%);opacity:.92}
.stamp .se{font-size:30px}.stamp .sn{font-size:16px}.stamp .sd{font-size:11px;font-weight:700;opacity:.85;margin-top:2px;font-family:'Rubik',sans-serif}
.stamp.gold{--ink:#b8860b;background:radial-gradient(circle,#fff3c4,#ffd76a 70%);border-color:#b8860b;box-shadow:0 0 18px rgba(255,201,40,.7);opacity:1}
.stamp.gold:after{content:'✓ הושלם';position:absolute;bottom:-9px;background:#1fae5b;color:#fff;font-size:12px;border-radius:10px;padding:2px 8px;transform:rotate(6deg)}
.stamp.empty{--ink:#b9ad92;border-style:dashed;border-width:3px;opacity:.75}
.ppc .pct{font:800 15px 'Rubik',sans-serif}.ppc .pctbar{width:92px;height:7px;border-radius:5px;background:#e6dcc6;overflow:hidden}.ppc .pctbar i{display:block;height:100%;background:linear-gradient(90deg,var(--teal),var(--gold))}
.ring{--p:0;width:120px;height:120px;border-radius:50%;margin:4px auto 6px;display:grid;place-items:center;background:conic-gradient(var(--teal) calc(var(--p)*1%),#e6dcc6 0)}
.ring b{width:92px;height:92px;border-radius:50%;background:var(--cream);display:grid;place-items:center;font:800 30px 'Rubik',sans-serif;color:var(--navy)}
.pparts{display:flex;flex-direction:column;gap:6px;margin:6px 0 10px;text-align:right}
.ppart{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;font-size:15px;color:var(--navy)}
.ppart .bar{margin:0;height:9px}.ppart b{font:700 14px 'Rubik',sans-serif}
.pcnt{display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,.94);border-radius:12px;padding:0 10px;height:44px;font:800 16px 'Rubik',sans-serif;color:var(--navy);box-shadow:0 3px 0 rgba(11,42,107,.35)}
.pin .pp100{position:absolute;top:calc(100% + 2px);white-space:nowrap;font-size:12px;background:#fff;color:var(--navy);border-radius:10px;padding:1px 8px;margin-top:2px;font-weight:800;box-shadow:0 2px 0 rgba(0,0,0,.25)}
.slam{animation:slam .55s cubic-bezier(.3,1.6,.5,1) both}
@keyframes slam{0%{transform:scale(2.6) rotate(-30deg);opacity:0}60%{opacity:1}100%{transform:scale(1) rotate(var(--rot,-8deg));opacity:1}}
.req{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:8px 4px;border-bottom:2px dashed #e6dcc6;font-size:16px;color:var(--navy);text-align:right}
.req b{display:flex;align-items:center;gap:4px;white-space:nowrap}.req .ok{color:#1fae5b}.req .no{color:#d43a5a}
.urow{display:grid;grid-template-columns:40px 1fr auto;gap:8px;align-items:center;text-align:right;padding:8px 0;border-bottom:2px dashed #e6dcc6}
.urow .em{font-size:30px}.urow b{font-size:17px;color:var(--navy)}.urow small{display:block;color:#5a6a8a;font-size:13px}
.urow button{display:flex;align-items:center;gap:4px;padding:6px 10px 6px 6px;border-radius:12px;font-weight:700;font-size:16px;background:linear-gradient(180deg,#ffe27a,#ffc928);color:var(--navy);box-shadow:0 4px 0 #c98a00;white-space:nowrap}
.urow button:disabled{filter:grayscale(1);opacity:.55}
.toast{position:absolute;left:50%;top:22%;transform:translateX(-50%);z-index:8;display:flex;align-items:center;gap:6px;background:var(--navy);color:#fff;border:3px solid var(--gold);border-radius:16px;padding:8px 16px;font-weight:700;font-size:18px;line-height:1.35;white-space:normal;width:max-content;max-width:86%;justify-content:center;text-align:center;direction:rtl;pointer-events:none;animation:toast 1.8s forwards} /* long messages wrap onto two lines instead of running off the screen */
.toast.lv{top:34%;font-size:24px;padding:14px 22px;background:linear-gradient(180deg,#1b4fb0,#0b2a6b)}
@keyframes toast{0%{opacity:0;transform:translate(-50%,10px) scale(.9)}12%{opacity:1;transform:translate(-50%,0) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-14px)}}
.flycoin{position:absolute;z-index:9;pointer-events:none;transition:transform .6s cubic-bezier(.5,-0.3,.7,1),opacity .6s}
.story-css{}
#story{position:absolute;inset:0;z-index:20;background:#2a1640 url(assets/poster.webp) center/cover;overflow:hidden;transition:opacity .5s;direction:rtl}
#story.out{opacity:0;pointer-events:none}
#story .st-img{position:absolute;inset:0;background-size:cover;background-position:center top;transform-origin:50% 15%;opacity:0;transition:opacity .8s}
#story .st-img.on{opacity:1;animation:kb 7s ease-out forwards}
@keyframes kb{from{transform:scale(1)}to{transform:scale(1.035)}} /* a slow, gentle drift: the whole picture stays in frame */
#story .st-skip{position:absolute;top:calc(env(safe-area-inset-top,0px) + 12px);left:12px;z-index:2;background:rgba(11,42,107,.65);color:#fff;border:2px solid rgba(255,255,255,.7);border-radius:999px;padding:5px 14px;font-size:15px;font-weight:600}
#story .st-cap{position:absolute;left:0;right:0;bottom:0;z-index:2;padding:60px 18px calc(env(safe-area-inset-bottom,0px) + 16px);background:linear-gradient(180deg,rgba(11,42,107,0),rgba(11,42,107,.85) 45%);text-align:center}
#story .st-cap p{color:#fff;font-size:22px;font-weight:700;line-height:1.35;margin:0 0 10px;text-shadow:0 2px 6px rgba(0,0,0,.5);min-height:60px}
#story .st-cap p.in{animation:capin .6s ease-out}
@keyframes capin{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
#story .st-dots{display:flex;gap:6px;justify-content:center;margin-bottom:6px}#story .st-dots i{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.4)}#story .st-dots i.on{background:var(--gold);width:22px;border-radius:5px}
#story .st-go{margin:6px 0 0}
.coach{position:relative;display:none;width:max-content;max-width:none;margin:0 auto 12px;background:linear-gradient(180deg,#2a63c9,#0b2a6b);color:#fff;font:800 15px/1.15 'Rubik',sans-serif;padding:8px 15px;border-radius:14px;border:3px solid #ffc928;box-shadow:0 4px 0 #8a5a00,0 8px 16px rgba(0,0,0,.35),inset 0 2px 0 rgba(255,255,255,.25);text-shadow:0 2px 0 rgba(0,0,0,.3);animation:bob2 .9s ease-in-out infinite;white-space:nowrap;pointer-events:none}
.coach:after{content:'';position:absolute;left:50%;bottom:-10px;width:14px;height:14px;margin-left:-7px;background:#0b2a6b;border-right:3px solid #ffc928;border-bottom:3px solid #ffc928;transform:rotate(45deg);border-bottom-right-radius:3px}
.biz .coach{display:block;position:absolute;bottom:100%;left:50%;margin:0 0 12px;transform:translateX(-50%);animation:none;z-index:4;white-space:normal;width:max-content;max-width:190px;text-align:center}
.biz .coinb .coach{bottom:auto;top:calc(100% + 22px);margin:0;font-size:14px;padding:6px 12px;animation:cbob 1.1s ease-in-out infinite;z-index:6}
.biz .coinb .coach:after{bottom:auto;top:-10px;transform:rotate(225deg)}
@keyframes cbob{50%{transform:translateX(-50%) translateY(-4px)}}
/* guided tour: the screen dims, the part being explained is lit up in a gold frame, and the SIAM TOURS agent explains it */
#tour{position:absolute;inset:0;z-index:40;direction:rtl}
#tour .th{position:absolute;border-radius:18px;border:3px solid #ffd23f;box-shadow:0 0 0 2000px rgba(6,16,44,.74),0 0 22px 4px rgba(255,210,63,.75);transition:all .35s cubic-bezier(.3,1.2,.4,1);pointer-events:none;animation:thp 1.3s ease-in-out infinite}
#tour .th.none{left:50%!important;top:45%!important;width:0!important;height:0!important;border-width:0;box-shadow:0 0 0 2000px rgba(6,16,44,.8)}
@keyframes thp{50%{box-shadow:0 0 0 2000px rgba(6,16,44,.74),0 0 34px 10px rgba(255,210,63,.95)}}
#tour .tc{position:absolute;left:50%;width:min(330px,88%);transform:translateX(-50%);background:#fffaf0;border:3px solid #ffd23f;border-radius:22px;padding:14px 16px 12px;box-shadow:0 8px 0 rgba(11,42,107,.45),0 14px 30px rgba(0,0,0,.35);transition:top .35s cubic-bezier(.3,1.2,.4,1);animation:tcin .35s ease-out}
@keyframes tcin{from{opacity:0;transform:translate(-50%,10px) scale(.94)}to{opacity:1;transform:translate(-50%,0)}}
#tour .tc .ar{position:absolute;width:18px;height:18px;background:#fffaf0;border:3px solid #ffd23f;transform:rotate(45deg)}
#tour .tc.up .ar{top:-12px;border-right:0;border-bottom:0}
#tour .tc.down .ar{bottom:-12px;border-left:0;border-top:0}
#tour .tc.mid .ar{display:none}
#tour .hd{display:flex;align-items:center;gap:10px;margin-bottom:6px}
#tour .av{width:54px;height:54px;border-radius:50%;border:3px solid #ffd23f;object-fit:cover;flex:none;background:#0b2a6b}
#tour .tc.mid .av{width:78px;height:78px}
#tour .hd b{display:block;font-size:20px;line-height:1.15;color:#0b2a6b}
#tour .hd small{display:block;font-size:12px;color:#7a86a0;font-weight:700;margin-top:2px}
#tour p{margin:0 0 10px;font-size:16px;line-height:1.4;color:#24324f;font-weight:600}
#tour .rw{display:flex;align-items:center;gap:8px}
#tour .nx{flex:none;background:linear-gradient(180deg,#ffe066,#ffc928);color:#0b2a6b;font-weight:800;font-size:17px;border-radius:14px;padding:9px 18px;box-shadow:0 4px 0 #c98d00}
#tour .dots{flex:1;display:flex;justify-content:center;gap:5px}
#tour .dots i{width:7px;height:7px;border-radius:50%;background:rgba(11,42,107,.2)}
#tour .dots i.on{background:#0b2a6b;width:18px;border-radius:4px}
#tour .sk{flex:none;background:none;color:#7a86a0;font-weight:700;font-size:15px;padding:8px 6px;text-decoration:underline}
.stl{height:1.05em;width:auto;vertical-align:-0.2em;display:inline-block}
.pin.lock .plate b{background:none;border:0;box-shadow:none;padding:0}
.pin.lock{opacity:.6;filter:saturate(.75)}
.pin.lock .lab{filter:blur(.3px)}
.gifthd{display:flex;justify-content:center;align-items:center;gap:10px;margin:2px 0 6px}.gico{width:64px;height:64px;border-radius:18px;background:#0b2a6b;display:grid;place-items:center;box-shadow:0 4px 0 rgba(0,0,0,.25)}.gico img{width:44px;height:44px}.gbox{font-size:52px;line-height:1;animation:gbx 1.2s ease-in-out infinite}
@keyframes gbx{0%,100%{transform:rotate(0)}20%{transform:rotate(-10deg) scale(1.08)}40%{transform:rotate(9deg) scale(1.08)}60%{transform:rotate(0)}}
.rcard.locked .art{filter:grayscale(.55) brightness(.8)}.rcard.locked b{background:linear-gradient(180deg,#8b97ab,#556179)!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.3),0 3px 0 #3a4459!important}
.rcard .lockb{position:absolute;top:8px;left:8px;background:rgba(11,42,107,.9);color:#fff;font:800 14px/1 'Rubik',sans-serif;border:2px solid #ffd34d;border-radius:12px;padding:5px 9px;direction:ltr}
#rideLoad{position:absolute;inset:0;z-index:60;display:none;direction:rtl;background:#0b2a6b;overflow:hidden}
#rideLoad.on{display:block;animation:rlin .2s ease-out}#rideLoad.out{opacity:0;transition:opacity .35s}
@keyframes rlin{from{opacity:0}to{opacity:1}}
#rideLoad .rlbg{position:absolute;inset:0;background-size:cover;background-position:center;filter:blur(3px) brightness(.55);transform:scale(1.08)}
#rideLoad .rlc{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(330px,86%);background:#fffaf0;border:3px solid #ffd23f;border-radius:24px;padding:16px 18px 18px;text-align:center;box-shadow:0 8px 0 rgba(11,42,107,.5),0 18px 40px rgba(0,0,0,.45)}
#rideLoad .rlroute{display:inline-block;margin:0 auto 14px;position:relative;z-index:2;background:linear-gradient(180deg,#e9922a,#b85a0c);color:#fff;font:800 18px 'Rubik',sans-serif;padding:7px 16px;border-radius:14px;border:2px solid #ffd34d;box-shadow:0 3px 0 #7a3a00}
#rideLoad .rlface{width:116px;height:116px;margin:0 auto 6px}#rideLoad .rlface .face.fb{width:100%;height:100%;margin:0}
#rideLoad h3{margin:4px 0 8px;font:800 22px 'Rubik',sans-serif;color:#0b2a6b}
#rideLoad .rlgoal{background:#eef4ff;border-radius:14px;padding:9px 12px;margin:0 0 8px}#rideLoad .rlgoal b{display:block;font-size:13px;color:#5a6a8a;margin-bottom:3px}#rideLoad .rlgoal span{font:800 17px/1.3 'Rubik',sans-serif;color:#0b2a6b}
#rideLoad .rltip{font-size:15px;color:#24324f;font-weight:600;margin-bottom:12px}#rideLoad .rltip b{color:#1f8a3f}
#rideLoad .rlbar{height:10px;border-radius:6px;background:#dfe6f3;overflow:hidden;margin-bottom:6px}#rideLoad .rlbar i{display:block;height:100%;width:40%;border-radius:6px;background:linear-gradient(90deg,#14c1b8,#ffc928);animation:rlb 1.1s ease-in-out infinite}
@keyframes rlb{0%{transform:translateX(160%)}100%{transform:translateX(-260%)}}
#rideLoad small{font-size:13px;color:#7a86a0;font-weight:700}
.pnlab{display:block;text-align:right;font:700 14px 'Rubik',sans-serif;color:#5a6a8a;margin:6px 4px 4px}
.pnin{position:relative;flex:1;min-width:0;display:flex}.pnin input{flex:1;background:#fff;box-shadow:inset 0 2px 0 rgba(11,42,107,.08);animation:pnglow 1.6s ease-in-out 3}.pnpen{position:absolute;left:12px;top:50%;transform:translateY(-50%);font-style:normal;font-size:18px;pointer-events:none;opacity:.75}
@keyframes pnglow{50%{box-shadow:0 0 0 4px rgba(255,201,40,.55)}}
.alt.sett{display:flex;align-items:center;gap:12px;text-align:right;padding:10px 12px;min-height:72px}.sett .sti{flex:none;width:52px;height:52px;border-radius:14px;overflow:hidden;background:#0b2a6b;display:grid;place-items:center}.sett .sti img{width:100%;height:100%;object-fit:cover}.sett .sti.big{font-size:28px;background:#eef4ff}
.sett .stx{flex:1;min-width:0}.sett .stx b{display:block;font-size:16px;color:#0b2a6b}.sett .stx small{display:block;font-size:13px;font-weight:600;color:#5a6a8a;line-height:1.3;margin-top:2px}
.fqh{margin:14px 0 6px!important}.faq{text-align:right;margin-bottom:10px}.faq details{background:#fff;border:2px solid #dfe6f3;border-radius:14px;margin:0 0 7px;padding:0 12px}.faq summary{cursor:pointer;font:800 15px 'Rubik',sans-serif;color:#0b2a6b;padding:11px 0;list-style:none}.faq summary::-webkit-details-marker{display:none}.faq summary::before{content:'＋';color:#14c1b8;margin-left:8px}.faq details[open] summary::before{content:'－'}.faq p{margin:0 0 11px;font-size:14px;line-height:1.45;color:#24324f;font-weight:600}
#cityItems .coach.first{background:linear-gradient(180deg,#2ee6c9,#0fa596)!important;border:3px solid #fff!important;color:#06352f!important;box-shadow:0 0 0 3px #0fa596,0 6px 16px rgba(0,0,0,.35),0 0 24px rgba(46,230,201,.8)!important;animation:cfirst 1.2s ease-in-out infinite;display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 14px!important;white-space:nowrap}
#cityItems .coach.first b{font:800 16px/1.15 'Rubik',sans-serif;color:#06352f}#cityItems .coach.first small{font:700 12px/1 'Rubik',sans-serif;color:#0a4d45}
#cityItems .coach.first::after{background:#0fa596!important;border-color:#fff!important}#cityItems .coach.first,#cityItems .coach.first *{text-shadow:none!important}
@keyframes cfirst{0%,100%{transform:translateX(-50%) translateY(0) scale(1)}50%{transform:translateX(-50%) translateY(-6px) scale(1.04)}}
.rcpick{margin:2px 0 0;font:800 22px 'Rubik',sans-serif;color:#fff;background:linear-gradient(180deg,#2ee6c9,#0fa596);border-radius:14px;padding:6px 10px;display:inline-block}.rc-hint.strong{font-weight:800;color:#0b2a6b;font-size:15px;animation:tapb 1.2s ease-in-out infinite}
#tour .tapme{flex:1;text-align:center;font:800 18px 'Rubik',sans-serif;color:#0b2a6b;animation:tapb 1s ease-in-out infinite;padding:6px 0}
@keyframes tapb{50%{transform:scale(1.07)}}
#cele{position:absolute;inset:0;z-index:45;display:grid;place-items:center;direction:rtl;overflow:hidden}
#cele.out{opacity:0;transition:opacity .25s}
#cele .cbg{position:absolute;inset:0;background:radial-gradient(circle at 50% 42%,rgba(40,20,90,.55),rgba(6,16,44,.85))}
#cele .ccard{position:relative;width:min(320px,86%);background:linear-gradient(180deg,#2a63c9,#0b2a6b);border:4px solid #ffc928;border-radius:26px;padding:56px 18px 16px;text-align:center;color:#fff;box-shadow:0 8px 0 #8a5a00,0 20px 40px rgba(0,0,0,.5),inset 0 3px 0 rgba(255,255,255,.25);animation:ccin .6s cubic-bezier(.2,1.5,.4,1) both}
@keyframes ccin{from{opacity:0;transform:scale(.5) rotate(-4deg)}to{opacity:1;transform:none}}
#cele .crays{position:absolute;left:50%;top:0;width:260px;height:260px;margin:-130px 0 0 -130px;background:repeating-conic-gradient(rgba(255,214,80,.35) 0 10deg,transparent 10deg 24deg);border-radius:50%;animation:crot 9s linear infinite;-webkit-mask:radial-gradient(circle,#000 30%,transparent 70%);mask:radial-gradient(circle,#000 30%,transparent 70%)}
@keyframes crot{to{transform:rotate(360deg)}}
#cele .cico{position:absolute;left:50%;top:0;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3b0,#ffc928 60%,#e09a00);border:4px solid #fff;box-shadow:0 6px 0 #8a5a00,0 0 30px rgba(255,210,63,.9);display:grid;place-items:center;animation:cpop .7s .2s cubic-bezier(.2,1.8,.4,1) both}
#cele .cico .ic{width:58px;height:58px}
@keyframes cpop{from{transform:scale(0)}to{transform:scale(1)}}
#cele .ctit{font:900 30px/1.1 'Rubik',sans-serif;color:#ffd23f;text-shadow:0 3px 0 rgba(0,0,0,.35)}
#cele .csub{font:700 17px/1.35 'Rubik',sans-serif;margin:8px 4px 12px}
#cele .cchips{display:flex;justify-content:center;gap:10px;margin-bottom:4px}
#cele .cchip{display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.14);border:2px solid rgba(255,214,80,.7);border-radius:14px;padding:7px 12px;font:900 20px/1 'Rubik',sans-serif;color:#fff;animation:cpop .5s .5s cubic-bezier(.2,1.8,.4,1) both}
#cele .cchip .ic{width:24px;height:24px}
#cele .cok{margin:14px 0 2px}
#cele .cf{position:absolute;top:-12px;width:9px;height:14px;border-radius:2px;animation:cfall linear forwards;pointer-events:none}
@keyframes cfall{to{transform:translate(var(--x),720px) rotate(var(--r))}}
/* the passenger carousel in the ride brief */
.rcar{position:relative;height:150px;margin:-74px -18px 0;touch-action:pan-y;user-select:none;-webkit-user-select:none;overflow:visible}
.rcar .rci{position:absolute;left:50%;top:0;width:150px;height:150px;margin-left:-75px;will-change:transform;cursor:pointer}
.rcar img{pointer-events:none;-webkit-user-drag:none;user-select:none}.rcar .rci .face.fb{margin:0}.rcar .rci:not(.mid) .face.fb{box-shadow:0 0 0 7px #fff,0 0 0 12px #c9d6ee}
.rcar .rci:not(.mid) .rc-ok{opacity:0}
.rcar .rc-m{position:relative}.rcar .rc-m .face.fb{margin:0 auto}
.rcar .rc-m.sl{animation:rcsl .28s ease-out}.rcar .rc-m.sr{animation:rcsr .28s ease-out}
@keyframes rcsl{from{transform:translateX(-46px) scale(.85);opacity:.3}}@keyframes rcsr{from{transform:translateX(46px) scale(.85);opacity:.3}}
.rcar .rc-s{background:none;padding:0;border:0;opacity:.75;transform:translateY(26px);transition:transform .15s}
.rcar .rc-s:active{transform:translateY(26px) scale(.92)}
.rcar .rc-s .face.fm{width:56px;height:56px;box-shadow:0 0 0 3px #fff,0 0 0 5px #c9d6ee}
.rcar .rc-ok{position:absolute;right:4px;bottom:4px;width:36px;height:36px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 2px 6px rgba(0,0,0,.25)}.rcar .rc-ok .ic{width:30px;height:30px}
.rc-dots{display:flex;justify-content:center;gap:4px;margin:8px 0 2px}.rc-dots i{width:6px;height:6px;border-radius:50%;background:#d7dcea}.rc-dots i.d{background:#7fd6a0}.rc-dots i.on{background:#0b2a6b;width:16px;border-radius:4px}
.rc-hint{margin:2px 0 0;font:600 12px 'Rubik',sans-serif;color:#7a86a0}
#cityScr[data-ob="0"] #coachRide{display:block}
#cityScr[data-ob="0"] #riderBox{display:none}
/* the level circle stays visible from the start: it opens the menu (story, test mode, new game) */
#cityScr[data-ob="0"] [data-world],#cityScr[data-ob="1"] [data-world]{visibility:hidden}
#cityScr[data-ob="0"] [data-goals],#cityScr[data-ob="1"] [data-goals],#cityScr[data-ob="0"] [data-stars],#cityScr[data-ob="1"] [data-stars]{display:none}
#cityScr[data-ob="0"] #upBtn,#cityScr[data-ob="1"] #upBtn,#cityScr[data-ob="2"] #upBtn{display:none}
#cityScr[data-ob="0"] .brow,#cityScr[data-ob="1"] .brow,#cityScr[data-ob="2"] .brow{grid-template-columns:1fr}
.cta{display:block;margin:10px auto 0;font-size:15px;color:var(--navy);text-decoration:underline;background:none}
.extras{margin:6px 0 0;font-size:15px;color:#1f6f3f;font-weight:600}
`;

export class Meta {
  constructor({ save, sound, onRide }) {
    this.save = save; this.sound = sound; this.onRide = onRide;
    const m = save.meta;
    m.cities = m.cities || {};
    m.up = m.up || {};
    // the old upgrades (big coin, turbo shake) carry over to the ones that replaced them
    if (!m.upv2) { if (m.up.bigcoin) m.up.finish = Math.max(m.up.finish | 0, m.up.bigcoin); if (m.up.turbo) m.up.turbocash = Math.max(m.up.turbocash | 0, m.up.turbo); delete m.up.bigcoin; delete m.up.turbo; m.upv2 = 1; }
    m.reveal = Array.isArray(m.reveal) ? m.reveal : ['bkk'];
    m.city = m.city || 'bkk';
    if (!RIDERS.some((r) => r.id === m.rider)) m.rider = RIDERS[0].id;
    m.xp = Number.isFinite(m.xp) ? m.xp : 0;
    m.stars = Number.isFinite(m.stars) ? m.stars : 5;
    m.lvl = Number.isFinite(m.lvl) ? m.lvl : 1;
    for (const c of CITIES) this.cs(c.id);
    m.visit = m.visit || {}; for (const id of m.reveal) if (!m.visit[id]) m.visit[id] = Date.now();
    save.wallet = Math.floor((save.wallet || 0) / 10) * 10; // older saves could hold single baht: the wallet is always a round number now
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    this.build();
    this.fxWorld = new MapFx($('world'), 'world'); this.fxCity = new MapFx($('cityView'), 'city');
    setInterval(() => this.tickAll(), 1000);
  }
  cs(id) { // per-city state
    const m = this.save.meta;
    const c = (m.cities[id] = m.cities[id] || {});
    c.biz = c.biz || {}; c.goal = Array.isArray(c.goal) ? c.goal : []; while (c.goal.length < GOALS.length) c.goal.push(false); c.rd = c.rd || {};
    for (const k of BIZ_ORDER) { const b = (c.biz[k] = c.biz[k] || { lv: 0, t: 0 }); b.lv = Math.max(0, Math.min(4, b.lv | 0)); }
    return c;
  }
  city(id = this.save.meta.city) { return CITIES.find((c) => c.id === id) || CITIES[0]; }
  persist() { writeSave(this.save); }

  // ---------- numbers ----------
  bizName(city, k, lv) { const o = k === 'attr' ? city.attr : city.biz && city.biz[k]; return (o ? o.names : BIZ[k].names)[lv - 1]; }
  bizIcon(city, k) { const o = k === 'attr' ? city.attr : city.biz && city.biz[k]; return o ? o.icon : BIZ[k].icon; }
  // tuned by a full progression simulation (econ_sim.py, skill bots in simbot.mjs, Dec 2026): a regular player (~12 rides a day)
  // reaches Chiang Mai after about 20 rides and the last city in about a month,
  // and rides stay a big share of the money. Prices climb faster than the city factor; passive income climbs much slower.
  cost(city, k, lv) { return Math.round((BIZ[k].cost[lv - 1] * Math.pow(city.f, 1.2)) / 500) * 500; }
  rate(city, k, lv) { return lv > 0 ? Math.round((BIZ[k].rate[lv - 1] * 0.5 * Math.pow(city.f, 0.3)) / 10) * 10 : 0; }
  buildMs(k, lv) { return BIZ[k].build[lv - 1] * MIN; }
  // money is shown and paid in round numbers: tens in the first cities, hundreds from Koh Samui on; the remainder keeps growing in the background
  step(city) { return city.f >= 4 ? 100 : 10; }
  rawPending(city, k, now = Date.now()) {
    const b = this.cs(city.id).biz[k]; if (!b.lv) return 0;
    const h = Math.min(CAP_H, Math.max(0, now - b.t) / HOUR);
    return h * this.rate(city, k, b.lv);
  }
  pending(city, k, now = Date.now()) { const st = this.step(city); return Math.floor(this.rawPending(city, k, now) / st) * st; }
  // the smallest amount a business shows as a coin bubble (and the map counts): the same rule in both places
  showMin(city) { return this.step(city) >= 100 ? 100 : 50; }
  // take the round part, keep the change ticking: move the business clock back by the time the remainder took
  takePending(city, k) {
    const b = this.cs(city.id).biz[k]; if (!b.lv) return 0;
    const now = Date.now(), raw = this.rawPending(city, k, now), got = this.pending(city, k, now), rate = this.rate(city, k, b.lv);
    b.t = now - (rate > 0 ? ((raw - got) / rate) * HOUR : 0);
    return got;
  }
  // the SIAM TOURS agent: joins a city once all four of its businesses reach level 4, then collects there for you
  hasAgent(c) { const cs = this.cs(c.id); return BIZ_ORDER.every((k) => cs.biz[k].lv >= 4 && !cs.biz[k].bld); }
  agentFace(cls = '') { return `<span class="face ${cls}"><img src="assets/agent.webp" alt="" onerror="this.parentNode.classList.add('noimg')"><i>🧑‍💼</i></span>`; }
  // how much of a city is done: businesses 45%, pleased riders 35%, city goals 20%
  parts(c) {
    const cs = this.cs(c.id);
    const lv = BIZ_ORDER.reduce((a, k) => a + (cs.biz[k].bld ? Math.max(0, cs.biz[k].lv - 1) : cs.biz[k].lv), 0);
    return { biz: [lv, 16], rd: [this.ridersDone(c), RIDERS.length], goal: [cs.goal.filter(Boolean).length, GOALS.length] };
  }
  pct(c) {
    const p = this.parts(c), f = (x) => x[0] / x[1];
    const v = f(p.biz) * 45 + f(p.rd) * 35 + f(p.goal) * 20;
    return v >= 99.999 ? 100 : Math.min(99, Math.floor(v));
  }
  visitDate(c) { const v = (this.save.meta.visit || {})[c.id]; if (!v) return ''; const d = new Date(v); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(2)}`; }
  openPassport(focus) {
    const m = this.save.meta, open = CITIES.filter((c) => m.reveal.includes(c.id));
    const tot = Math.floor(CITIES.reduce((a, c) => a + (m.reveal.includes(c.id) ? this.pct(c) : 0), 0) / CITIES.length);
    const rots = [-9, 6, -4, 10, -12, 5];
    const cells = CITIES.map((c, i) => {
      const vis = m.reveal.includes(c.id), p = vis ? this.pct(c) : 0, full = vis && p >= 100;
      const icon = (c.attr && c.attr.icon) || '🛺';
      const st = vis
        ? `<div class="stamp${full ? ' gold' : ''}${focus === c.id ? ' slam' : ''}" style="--rot:${rots[i]}deg"><span class="se">${icon}</span><span class="sn">${c.name}</span><span class="sd">${this.visitDate(c) || 'THAILAND'}</span></div>`
        : `<div class="stamp empty" style="--rot:${rots[i]}deg"><span class="se">${c.travel ? c.travel.icon : '✈️'}</span><span class="sn">${c.name}</span><span class="sd">?</span></div>`;
      const under = vis ? `<span class="pct">${p}%</span><span class="pctbar"><i style="width:${p}%"></i></span>` : `<span class="small">ברמה ${c.level}</span>`;
      return `<button class="ppc" data-pc="${c.id}">${st}${under}</button>`;
    }).join('');
    this.openSheet(`<div class="pp"><div class="ppcover"><h3>🛂 הדרכון שלי</h3><small>${open.length} מתוך ${CITIES.length} יעדים · השלמת את תאילנד ב־${tot}%</small><div class="ppbar"><i style="width:${tot}%"></i></div></div>
      <div class="ppgrid">${cells}</div>
      <p class="small">כל עיר שמגיעה ל־100% מקבלת חותמת זהב בדרכון</p>
      <button class="alt" id="ppClose">סגור</button></div>`, () => {
      $('ppClose').onclick = () => this.closeSheet();
      for (const b of document.querySelectorAll('[data-pc]')) b.onclick = () => { const c = this.city(b.dataset.pc); this.sound.click(); if (m.reveal.includes(c.id)) this.openProgress(c); else this.toast(`${c.travel ? c.travel.icon : '✈️'} ${c.name} נפתחת ברמה ${c.level}`); };
    });
  }
  // one city's progress, with what is still missing
  openProgress(c = this.city()) {
    const p = this.parts(c), v = this.pct(c), cs = this.cs(c.id);
    const row = (icon, name, x) => `<div class="ppart"><span>${icon} ${name}</span><div class="bar"><i style="width:${(x[0] / x[1]) * 100}%"></i></div><b>${x[0]}/${x[1]}</b></div>`;
    const goals = GOAL_ORDER.map((i) => [GOALS[i], i]).map(([g, i]) => `<div class="req"><span>${cs.goal[i] ? '✅' : g.icon} ${g.txt(c)}</span><b class="${cs.goal[i] ? 'ok' : ''}">${cs.goal[i] ? 'הושלם' : i === 3 ? `${this.ridersDone(c)}/${RIDERS.length}` : `+${g.stars} ${STAR} · ${g.xp} XP`}</b></div>`).join('');
    this.openSheet(`<div class="pp"><h3>${c.name} · ${v}%</h3><div class="ring" style="--p:${v}"><b>${v}%</b></div>
      <div class="pparts">${row('🏪', 'רמות עסקים', p.biz)}${row('😊', 'נוסעים מרוצים', p.rd)}${row('🎯', 'משימות העיר', p.goal)}</div>
      ${goals}
      <p class="small">${v >= 100 ? '🏅 העיר הושלמה · חותמת זהב בדרכון' : 'ב־100% מקבלים חותמת זהב בדרכון ופרס'}</p>
      <button class="big" id="pgPass">🛂 הדרכון שלי</button><button class="alt" id="pgClose">סגור</button></div>`, () => {
      $('pgClose').onclick = () => this.closeSheet();
      $('pgPass').onclick = () => { this.sound.click(); this.openPassport(); };
    });
  }
  // the first time a city reaches 100%: gold stamp, reward, and the real trip
  checkFull(c) {
    const cs = this.cs(c.id);
    if (cs.full || this.pct(c) < 100) return false;
    cs.full = 1; this.save.meta.stars += 10; this.persist(); this.addXp(1000);
    setTimeout(() => {
      this.sound.stageUp && this.sound.stageUp();
      this.openSheet(`<div class="pp"><h3>🏅 השלמת את ${c.name}!</h3><p class="line">100% · כל העסקים, כל הנוסעים, כל המשימות</p>
        <div class="ppgrid" style="grid-template-columns:1fr;justify-items:center;margin:8px 0"><div class="stamp gold slam" style="--rot:-8deg;width:150px;height:150px"><span class="se" style="font-size:44px">${(c.attr && c.attr.icon) || '🛺'}</span><span class="sn" style="font-size:20px">${c.name}</span><span class="sd">${this.visitDate(c) || 'THAILAND'}</span></div></div>
        <div class="req"><span>🎁 פרס השלמה</span><b class="ok">+10 ${STAR} · 1000 XP</b></div>
        <button class="big" id="fGo">גלו את ${c.name} האמיתית עם <img class="stl" src="assets/st_logo_n.webp" alt="SIAM TOURS"></button>
        <button class="alt" id="fPass">🛂 לדרכון</button></div>`, () => {
        $('fGo').onclick = (e) => e.preventDefault(); // link to be added later
        $('fPass').onclick = () => { this.sound.click(); this.openPassport(c.id); };
      });
      this.setBars();
    }, 700);
    return true;
  }
  cityPending(city) { const mn = this.showMin(city); return BIZ_ORDER.reduce((a, k) => { const p = this.pending(city, k); return a + (p >= mn ? p : 0); }, 0); } // only what the city screen shows as bubbles
  upLevel(id) { const u = UPGRADES.find((x) => x.id === id); return u ? Math.max(0, Math.min(upMax(u), this.save.meta.up[id] | 0)) : 0; }
  // every business under construction right now (one per build crew)
  builds() { const out = []; for (const c of CITIES) { const cs = this.cs(c.id); for (const k of BIZ_ORDER) if (cs.biz[k].bld) out.push({ c, k, b: cs.biz[k] }); } return out; }
  crews() { return this.save.meta.crews || 1; }
  crewsBusy() { return this.builds().length >= this.crews(); }
  buyCrew(k) {
    const m = this.save.meta, n = this.crews(), cost = CREW_COST[n]; if (!cost || m.stars < cost) return;
    m.stars -= cost; m.crews = n + 1; this.persist(); this.setBars(); this.sound.bigCoin && this.sound.bigCoin();
    this.celebrate({ icon: 'build', title: 'צוות בנייה חדש!', sub: `עכשיו יש לך ${m.crews} צוותי בנייה. אפשר לבנות ${m.crews} עסקים במקביל.`, rewards: [] });
    if (k) setTimeout(() => this.openBiz(k), 50);
  }

  // ---------- XP / level / stars ----------
  // creator mode (Saar's own test link, ?boss=1, or the hidden test buttons): 50 million baht, top level and plenty of stars,
  // so every business, upgrade and trip can be bought at his own pace. Opening the link again tops the money back up
  creatorBoost() {
    const m = this.save.meta;
    this.save.wallet = Math.max(this.save.wallet, 50000000);
    if (m.lvl < 40) { m.lvl = 40; m.xp = 0; }
    m.stars = Math.max(m.stars, 5000);
    this.save.runs = Math.max(this.save.runs, 3); m.intro = true;
    m.tour = Object.assign(m.tour || {}, { intro: 1, rider: 1, goals: 1, up: 1 });
    this.persist(); this.setBars();
    if (this.screen === 'city') this.renderCity(); else if (this.screen === 'world') this.showWorld();
    this.toast('<span dir="rtl" style="text-align:center"><b>מצב יוצר הופעל</b><br>כסף 50 מיליון ฿, רמה 40 וחמשת אלפים כוכבים</span>', 3400);
  }
  addXp(n) {
    const m = this.save.meta; m.xp += n; let up = 0;
    while (m.xp >= xpFor(m.lvl)) { m.xp -= xpFor(m.lvl); m.lvl++; up++; m.stars += 1; }
    this.persist();
    if (up) { this.pendingLevel = m.lvl; this.showLevelUp(); }
    this.setBars();
    return up;
  }
  showLevelUp() {
    if (!this.pendingLevel || !['world', 'city'].includes(this.screen) || !document.body.dataset.screen.match(/world|cityScr/)) return;
    const l = this.pendingLevel; this.pendingLevel = 0;
    const d = document.createElement('div'); d.className = 'toast lv'; d.innerHTML = `🎉 עלית לרמה ${l}! +3 ${STAR}`; $('stage').appendChild(d); setTimeout(() => d.remove(), 2300);
    this.sound.stageUp && this.sound.stageUp();
  }
  addStars(n) { this.save.meta.stars += n; this.persist(); this.setBars(); }

  // gameplay modifiers for the next run in the current city
  mods() {
    const c = this.city(), s = this.cs(c.id).biz;
    return {
      bigCoin: 10, // ride upgrades were taken out: every ride plays the same, money goes to businesses and cities
      turboAdd: 0,
      magnet: 0,
      hearts: 3,
      brakes: 0,
      finishMul: 1,
      cash: c.f,
      rampGoal: this.save.meta.rider === 'acro' ? 10 : 0, // the acrobat counts ramp jumps
      noBig: this.save.meta.rider === 'shanti',
    };
  }
  // weathers this city has painted skies for
  // Phuket has two routes: Bangla Road (the street) and Phang Nga Bay (the sea); businesses, riders and money are shared
  rideCity() { if (this.preview) return this.preview; if (this.save.runs === 0) return 'bkk'; /* the very first ride is always Bangkok's street, in daylight */ const id = this.city().id; return this.save.meta.route === 'sea' && SEA[id] ? id + 'sea' : id; }
  onWater() { return /sea$/.test(this.rideCity()); }
  wxFor(id = this.rideCity()) { return WEATHER.filter((w) => w.img[id]); }
  // the sky comes from the passenger, never from chance: early birds ride in the morning, party people at night,
  // the honeymoon couple in the rain. The water routes always keep their own daytime set
  skyFor(rid) {
    const id = this.rideCity(), ok = this.wxFor(id);
    if (!ok.length) return null;
    if (this.onWater()) return ok[0];
    if (this.save.runs === 0 && ok.some((w) => w.id === 'morning')) return ok.find((w) => w.id === 'morning'); // first ride: plain daylight
    const want = RIDER_SKY[rid] || 'day';
    const order = { day: ['morning', 'jungle', 'sunset', 'night'], dusk: ['sunset', 'morning', 'jungle', 'night'], night: ['night', 'sunset', 'jungle', 'morning'], rain: ['rain', 'sunset', 'morning', 'jungle', 'night'] }[want];
    return order.map((k) => ok.find((w) => w.id === k)).find(Boolean) || ok[0];
  }
  weather() {
    const id = this.rideCity(), w = this.skyFor(this.rider().id) || WEATHER[0];
    this.save.meta.wx = w.id;
    return { ...w, img: w.img[id] };
  }
  rollWeather() { this.weather(); }
  rgoal(r, c) { return typeof r.goal === 'function' ? r.goal(c) : r.goal; }
  // the rider in the route's own words: sailing on the water, beach on the Samui sand track, jungle on the Chiang Mai trail
  rv(r) {
    if (this.onWater()) return SEA_RIDERS[r.id] ? { ...r, ...SEA_RIDERS[r.id] } : r;
    const t = TRAIL_RIDERS[this.city().id]; return t && t[r.id] ? { ...r, ...t[r.id] } : r;
  }
  rider() { return this.rv(RIDERS.find((r) => r.id === this.save.meta.rider) || RIDERS[0]); }
  seaNeed(c) { return { bkk: 3, cnx: 3, hkt: 4, usm: 4, kpg: 5, pty: 5 }[c.id] || 3; }
  seaOpen(c) {
    const cs = this.cs(c.id); if (!SEA[c.id]) return false; if (cs.seaOn) return true;
    if (cs.rides === undefined && (cs.goal[4] || BIZ_ORDER.some((k) => cs.biz[k].lv > 0))) { cs.seaOn = 1; this.persist(); return true; } // players from before the lock keep their water route
    return (cs.rides || 0) >= this.seaNeed(c);
  }
  openSeaLock() {
    const c = this.city(), cs = this.cs(c.id), n = Math.min(cs.rides || 0, this.seaNeed(c)), need = this.seaNeed(c);
    this.openSheet(`<div class="em">🔒</div><h3>${CARD[c.id] ? CARD[c.id][1] : SEA[c.id].name} עוד סגור</h3>
      <p class="line">מסלול המים נפתח אחרי ${need} נסיעות ב${CARD[c.id] ? CARD[c.id][0].replace(/^נסיעה ב/, '') : c.street}.</p>
      <div class="bar"><i style="width:${(n / need) * 100}%"></i></div><p class="small">${n} מתוך ${need} נסיעות</p>
      <button class="big" id="slGo">${CARD[c.id] ? CARD[c.id][0] : 'לנסיעה'}</button>`, () => {
      $('slGo').onclick = () => { this.sound.click(); this.closeSheet(); setTimeout(() => $('rideBtn').click(), 250); };
    });
  }
  ridersDone(c) { const cs = this.cs(c.id); return RIDERS.filter((r) => cs.rd[r.id]).length; }
  // before every ride: who is on board, what they want and what they pay, with a way to swap
  openBrief() {
    const c = this.city(), cs = this.cs(c.id), m = this.save.meta;
    const first = this.obStage() === 0; // the very first ride: the player picks a passenger too, with a nudge showing the faces can be swiped
    let idx = Math.max(0, RIDERS.findIndex((x) => x.id === this.rider().id));
    const at = (i) => this.rv(RIDERS[(i + RIDERS.length) % RIDERS.length]);
    // the passenger carousel: the chosen one big in the middle, the neighbours small on each side; swipe or tap to change
    this.openSheet(`<div class="rcar" id="rCar">${RIDERS.map((x, i) => `<div class="rci" data-i="${i}">${riderFace(at(i), 'fb')}${cs.rd[x.id] ? '<span class="rc-ok"><i class="ic ic-check"></i></span>' : ''}</div>`).join('')}</div>
      <div class="rc-dots" id="rcDots"></div>${first ? '<div class="rcpick">בחר את הנוסע שלך</div><p class="rc-hint strong">👈 החלק ימינה או שמאלה 👉</p>' : '<p class="rc-hint">החלק או הקש על הצדדים כדי להחליף נוסע</p>'}
      <h3 id="rcName"></h3>
      <div class="brief goal"><b id="rcGoalH"></b><span id="rcGoal"></span></div>
      <div class="brief tipb"><b id="rcTipH"></b><span id="rcTip"></span></div>
      <div class="brief"><b>מזג האוויר</b><span id="rcWx">${this.weather().label}</span></div>
      <p class="line small" id="rcDone"></p>
      <button class="big" id="bGo">${this.onWater() ? SEA[c.id].veh : c.veh || '🛺'} יאללה, יוצאים!</button><button class="alt" id="bSwap">כל הנוסעים</button>`, () => {
      // a real carousel: every face sits on one strip that follows the finger and glides to the next passenger
      const N = RIDERS.length, SP = 108, items = [...$('rCar').querySelectorAll('.rci')], wrap = (v) => ((v % N) + N) % N;
      let pos = idx, shown = -1, anim = 0;
      const info = (i) => {
        if (i === shown) return; shown = i;
        const r = at(i), done = cs.rd[r.id];
        $('rcDots').innerHTML = RIDERS.map((x, k) => `<i class="${k === i ? 'on' : ''}${cs.rd[x.id] ? ' d' : ''}"></i>`).join('');
        $('rcName').textContent = r.name;
        $('rcGoalH').textContent = gw(r, 'המשימה שלו', 'המשימה שלה', 'המשימה שלהם'); $('rcGoal').textContent = this.rgoal(r, c);
        { const w = this.skyFor(r.id); $('rcWx').textContent = w ? w.label : ''; } // the sky shown follows the passenger
        $('rcTipH').textContent = r.per ? 'הטיפ' : 'טיפ אם תצליח'; $('rcTip').textContent = r.per ? r.note : `${fmt(Math.round(r.tip * c.f))} ฿`;
        $('rcDone').innerHTML = done ? `כבר הצלחת ${gw(r, 'איתו', 'איתה', 'איתם')} כאן · אפשר שוב בשביל הטיפ` : `${this.ridersDone(c)}/${RIDERS.length} נוסעים מרוצים ב${c.name}`;
      };
      const lay = () => {
        items.forEach((el, i) => {
          const o = wrap(i - pos + N / 2) - N / 2, a = Math.abs(o); // signed distance from the middle, the short way round
          const sc = a < 1 ? 1 - 0.62 * a : Math.max(0.2, 0.38 - 0.12 * (a - 1));
          const x = a < 1 ? o * SP : Math.sign(o) * (SP + (a - 1) * 46); // RTL: the next passenger waits on the left
          el.style.transform = `translateX(${-x}px) translateY(${26 * Math.min(1, a)}px) scale(${sc})`;
          el.style.opacity = a < 1 ? 1 - 0.25 * a : Math.max(0, 0.75 * (2 - a));
          el.style.zIndex = String(100 - Math.round(a * 10));
          el.classList.toggle('mid', a < 0.5);
        });
        info(wrap(Math.round(pos)));
      };
      const glide = (to) => {
        cancelAnimationFrame(anim);
        const from = pos, t0 = performance.now(), dur = 240;
        const step = (t) => {
          const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
          pos = from + (to - from) * e; lay();
          if (k < 1) { anim = requestAnimationFrame(step); return; }
          pos = to; const ni = wrap(Math.round(to));
          if (ni !== idx) { idx = ni; m.rider = RIDERS[idx].id; m.riderPicked = true; this.persist(); this.renderCity(); }
        };
        if (to !== from) this.sound.click();
        anim = requestAnimationFrame(step);
      };
      let x0 = null, p0 = 0, moved = 0; const car = $('rCar');
      car.addEventListener('pointerdown', (e) => { e.stopPropagation(); cancelAnimationFrame(anim); x0 = e.clientX; p0 = pos; moved = 0; try { car.setPointerCapture(e.pointerId); } catch (er) {} });
      car.addEventListener('pointermove', (e) => { if (x0 == null) return; const dx = e.clientX - x0; moved = Math.max(moved, Math.abs(dx)); pos = p0 + dx / SP; lay(); });
      const up = (e) => {
        if (x0 == null) return; const dx = e.clientX - x0; x0 = null;
        if (moved < 8) { // a tap: a side face comes to the middle
          const hit = document.elementsFromPoint(e.clientX, e.clientY).map((n) => n.closest && n.closest('.rci')).find(Boolean);
          if (hit) { const o = wrap(+hit.dataset.i - Math.round(p0) + N / 2) - N / 2; if (o) { glide(Math.round(p0) + o); return; } }
          glide(Math.round(p0)); return;
        }
        let to = Math.round(pos); if (to === Math.round(p0) && Math.abs(dx) > 30) to += dx > 0 ? 1 : -1; // a short flick still moves one
        glide(to);
      };
      car.addEventListener('pointerup', up);
      car.addEventListener('dragstart', (e) => e.preventDefault());
      car.addEventListener('pointercancel', () => { if (x0 == null) return; x0 = null; glide(Math.round(pos)); });
      lay();
      // first ride: the faces sway by themselves a couple of times, so it is clear they can be swiped
      if (first) {
        const wob = () => {
          if (x0 != null || !car.isConnected) return;
          const base = Math.round(pos), seq = [0.45, -0.45, 0.3, -0.3, 0]; let k = 0;
          const one = () => {
            const from = pos, to = base + seq[k], t0 = performance.now(), dur = 300;
            const st = (t) => { if (x0 != null) return; const e = Math.min(1, (t - t0) / dur), ee = 0.5 - 0.5 * Math.cos(Math.PI * e); pos = from + (to - from) * ee; lay(); if (e < 1) { anim = requestAnimationFrame(st); return; } if (++k < seq.length) one(); else pos = base; };
            anim = requestAnimationFrame(st);
          };
          one();
        };
        setTimeout(wob, 700); setTimeout(wob, 3800);
      }
      $('bGo').onclick = () => { this.sound.click(); this.closeSheet(); this.onRide(); };
      $('bSwap').onclick = () => { this.sound.click(); this.briefBack = true; this.closeSheet(); setTimeout(() => this.openRiders(), 280); };
    });
  }
  // the moment a ride is chosen this screen comes up at once, over everything, and stays while the ride loads:
  // the route, who is on board and what they want
  showRideLoad() {
    const c = this.city(), r = this.rider(), water = this.onWater(), rid = this.rideCity();
    const route = this.save.runs === 0 ? (CARD.bkk[0]) : water ? (CARD[c.id] ? CARD[c.id][1] : SEA[c.id].name) : (CARD[c.id] ? CARD[c.id][0] : c.street);
    const art = `assets/card_${/sea$/.test(rid) ? rid.replace(/sea$/, '') : rid}_${/sea$/.test(rid) ? 'sea' : 'street'}.webp`;
    let el = $('rideLoad'); if (!el) { el = document.createElement('div'); el.id = 'rideLoad'; $('stage').appendChild(el); }
    const tip = r.per ? r.note : `${fmt(Math.round(r.tip * c.f))} ฿`;
    el.innerHTML = `<div class="rlbg" style="background-image:url(${art})"></div><div class="rlc">
      <div class="rlroute">${route}</div>
      <div class="rlface">${riderFace(r, 'fb')}</div><h3>${r.name}</h3>
      <div class="rlgoal"><b>${gw(r, 'המשימה שלו', 'המשימה שלה', 'המשימה שלהם')}</b><span>${this.rgoal(r, c)}</span></div>
      <div class="rltip">${r.per ? '' : 'טיפ אם תצליח: '}<b>${tip}</b></div>
      <div class="rlbar"><i></i></div><small>${water ? 'מכינים את הסירה…' : 'מתניעים את הטוק טוק…'}</small></div>`;
    el.classList.remove('out'); el.classList.add('on'); this._rlT = performance.now();
  }
  hideRideLoad() {
    const el = $('rideLoad'); if (!el || !el.classList.contains('on')) return;
    const wait = Math.max(0, 1500 - (performance.now() - (this._rlT || 0))); // long enough to read the mission
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.classList.remove('on', 'out'); }, 350); }, wait);
  }
  // pick the passenger for the next ride; done ones stay pickable for the tip
  openRiders(ride) {
    if (!this.save.meta.pickSeen) { this.save.meta.pickSeen = 1; this.persist(); $('riderBox').classList.remove('hint'); }
    const c = this.city(), cs = this.cs(c.id), cur = this.rider().id;
    const rows = RIDERS.map((r0) => this.rv(r0)).map((r) => `<button class="rrow${r.id === cur ? ' on' : ''}${cs.rd[r.id] ? ' done' : ''}" data-r="${r.id}">${riderFace(r, 'fm')}<span class="tx"><b>${r.name}</b>${this.rgoal(r, c)}</span><span class="tp">${cs.rd[r.id] ? '✅' : ''}${r.per ? r.note : fmt(Math.round(r.tip * c.f)) + ' ฿'}</span></button>`).join('');
    this.openSheet(`<h3>${this.onWater() ? 'מי עולה לסירה?' : 'מי עולה לטוק־טוק?'}</h3><p class="small">${ride ? 'בחר נוסע והנסיעה מתחילה · ' : ''}${this.ridersDone(c)}/${RIDERS.length} נוסעים מרוצים ב${c.name}</p><div class="rlist scroll">${rows}</div>`, () => {
      for (const b of document.querySelectorAll('.rrow')) b.onclick = () => {
        this.sound.click(); this.save.meta.rider = b.dataset.r; this.save.meta.riderPicked = true; this.persist(); this.closeSheet();
        if (ride) { this.riderPicked = false; this.renderCity(); setTimeout(() => this.onRide(), 260); return; }
        this.riderPicked = true; this.renderCity(); if (this.briefBack) { this.briefBack = false; setTimeout(() => this.openBrief(), 320); }
      };
    });
  }

  // called by the game when a run ends (before banking): returns extra payouts and sets stars / XP
  runEnd(g) {
    const c = this.city(), cs = this.cs(c.id), out = [], m = this.save.meta;
    m.best = m.best || {}; g.cityBest = m.best[c.id] || 0; g.cityF = c.f;
    const r = this.rider(), met = r.met(g);
    const tip = Math.round(r.tip * (met || r.per ? r.pay(g) : 0) * c.f);
    if (tip > 0) out.push({ label: `${r.icon} טיפ מ${r.name}`, amount: tip, rider: true });
    // a weak first ride still has to reach the first business: top up to its price
    const firstCost = this.cost(c, 'shake', 1), sum = g.earnings + tip;
    if (this.save.runs === 0 && this.save.wallet + sum < firstCost) out.push({ label: '🎁 מענק התחלה מ־<img class="stl" src="assets/st_logo_n.webp" alt="SIAM TOURS">', amount: firstCost - this.save.wallet - sum });
    // what this ride is worth bragging about (drives the share card)
    g.achv = g.goldGot ? 'gold' : g.cityBest > 0 && g.earnings > g.cityBest ? 'record' : g.won && g.hitsTaken === 0 ? 'perfect' : g.won ? 'finish' : 'ride';
    m.best[c.id] = Math.max(m.best[c.id] || 0, g.earnings);
    // ride review: a star for finishing, one for the passenger's wish, one for a clean drive
    const stars = (g.won ? 1 : 0) + (met ? 1 : 0) + (g.won && g.hitsTaken <= 1 ? 1 : 0);
    g.rideStars = stars;
    const xp = RACE_XP(g, stars);
    if (g.floodLost) out.push({ label: `🌊 ההצפה סחפה לך ${fmt(g.floodLost)} ฿`, amount: 0, info: true, loss: true });
    if (g.rushBonus) out.push({ label: g.cityEvent && g.cityEvent.id === 'party' ? '🌕 עברת את מסיבת הירח המלא בלי לגעת באש' : g.cityEvent && g.cityEvent.id === 'fireworks' ? '🎆 עברת את פסטיבל הזיקוקים בלי פגיעה' : `🚦 עברת את שעת העומס בלי לגעת באף רכב`, amount: 0, info: true });
    if (g.lanterns) out.push({ label: `🏮 תפסת ${g.lanterns} פנסים בפסטיבל`, amount: 0, info: true });
    // stars are the rare currency: a ride gives one for reaching the end and one more for a perfect 3-star ride
    const earned = (g.won ? 1 : 0) + (stars === 3 ? 1 : 0) + (g.goldGot ? 3 : 0);
    out.push({ label: `${'★'.repeat(stars) || 'בלי כוכבים'} · ${xp} XP${earned ? ` · +${earned} כוכבים` : ''}`, amount: 0, info: true });
    this.save.meta.stars += earned;
    // first success with this passenger here: mark it and move on to the next one still waiting
    const first = met && !cs.rd[r.id];
    if (!met) {
      const lost = r.per ? Math.round(r.tip * 5 * c.f) : Math.round(r.tip * c.f);
      g.riderWin = { fail: true, face: riderFace(r, 'fx', 's'), name: r.name, happy: gw(r, 'מאוכזב', 'מאוכזבת', 'מאוכזבים'),
        why: `${gw(r, 'הוא רצה', 'היא רצתה', 'הם רצו')}: ${this.rgoal(r, c)}`, tip, lost, from: gw(r, 'ממנו', 'ממנה', 'מהם'), with: gw(r, 'איתו', 'איתה', 'איתם'),
        first: false, n: this.ridersDone(c), of: RIDERS.length, city: c.name };
    }
    if (met) g.riderWin = { face: riderFace(r, 'fx', 'h'), name: r.name, why: r.did(g, c), happy: gw(r, 'מרוצה', 'מרוצה', 'מרוצים'), from: gw(r, 'ממנו', 'ממנה', 'מהם'), with: gw(r, 'איתו', 'איתה', 'איתם'), tip, first, n: this.ridersDone(c) + (first ? 1 : 0), of: RIDERS.length, city: c.name };
    if (met && !cs.rd[r.id]) {
      cs.rd[r.id] = 1;
      const n = this.ridersDone(c);
      out.push({ label: `✅ ${r.name} ${gw(r, 'מרוצה', 'מרוצה', 'מרוצים')}! · ${n}/${RIDERS.length} נוסעים`, amount: 0, info: true, rider: true });
      if (n === RIDERS.length) this.claimGoal(c, 3, true);
    } else if (!met) out.push({ label: `${r.icon} ${r.name} ${gw(r, 'רצה', 'רצתה', 'רצו')}: ${this.rgoal(r, c)}`, amount: 0, info: true, rider: true });
    this.addXp(xp);
    if (!this.onWater() && SEA[c.id]) {
      const was = this.seaOpen(c); cs.rides = (cs.rides || 0) + 1;
      if (!was && this.seaOpen(c)) { cs.seaOn = 1; (this.goalMsgs = this.goalMsgs || []).push({ icon: 'boat', title: 'מסלול המים נפתח!', sub: `${CARD[c.id] ? CARD[c.id][1] : SEA[c.id].name} מחכה לך. אפשר לבחור בין הכביש למים`, rewards: [] }); }
    }
    // the next passenger: a new random one after every ride (never the same one twice in a row),
    // from those not satisfied yet in this city (any other one once all are). The player can still swipe to another before riding.
    {
      const left = RIDERS.filter((x) => !cs.rd[x.id] && x.id !== r.id), pool = left.length ? left : RIDERS.filter((x) => x.id !== r.id);
      m.rider = pool[Math.floor(Math.random() * pool.length)].id; m.riderPicked = false;
    }
    if (g.won) this.claimGoal(c, this.onWater() ? 4 : 0, true);
    if (g.goldGot) this.claimGoal(c, 2, true);
    return out;
  }
  claimGoal(c, i, quiet) {
    const cs = this.cs(c.id); if (cs.goal[i]) return;
    cs.goal[i] = true; this.save.meta.stars += GOALS[i].stars; this.persist();
    this.addXp(GOALS[i].xp);
    const cel = { icon: GOALS[i].ic, title: 'משימה הושלמה!', sub: GOALS[i].done(c), rewards: [{ ic: 'star', v: `+${GOALS[i].stars}` }, { ic: 'medal', v: `+${GOALS[i].xp} XP` }] };
    if (!quiet) setTimeout(() => this.celebrate(cel), 500);
    else (this.goalMsgs = this.goalMsgs || []).push(cel);
  }
  checkGoals(c) { const cs = this.cs(c.id); if (BIZ_ORDER.every((k) => cs.biz[k].lv > 0)) this.claimGoal(c, 1); this.maybeCta(c); }
  maybeCta(c, landed) {
    const m = this.save.meta; m.cta = m.cta || {};
    if (m.cta[c.id]) return;
    if (!landed && !(c.id === 'bkk' && this.cs(c.id).goal.every(Boolean))) return;
    if (Date.now() - (m.ctaT || 0) < 10 * MIN) return;
    m.cta[c.id] = 1; m.ctaT = Date.now(); this.persist();
    const head = landed ? `הגעת ל${c.name} במשחק. מה לגבי במציאות?` : `סיימת את ${c.name} במשחק. מה לגבי במציאות?`;
    setTimeout(() => this.openSheet(`<div class="em">🌴</div><h3>${head}</h3>
      <p class="line small">${CTA[c.id] || ''}</p>
      <button class="big" id="ctaGo">גלו את ${c.name} עם <img class="stl" src="assets/st_logo_n.webp" alt="SIAM TOURS"></button><button class="alt" id="ctaLater">אחר כך</button>`, () => {
      $('ctaGo').onclick = (e) => { e.preventDefault(); }; // link to be added later
      $('ctaLater').onclick = () => this.closeSheet();
    }), 1400);
  }

  // ---------- DOM ----------
  topbar(id, withMap) {
    return `<div class="topbar"><button class="prof" data-lvl aria-label="הפרופיל שלי"><span class="pav"><img data-pav src="assets/av_t0.webp" alt=""></span><span class="pinfo"><span class="pmid"><span class="pname" data-pname></span><span class="pxp"><i></i></span></span><b class="plv">1</b></span></button>
      <span class="sp"></span>
      <div class="pill" data-stars>${STAR}<span>0</span></div>
      <div class="pill" data-wallet>${COIN}<span>0</span></div></div>
      ${withMap ? `<div class="tb2"><button class="tile" data-world aria-label="למפת תאילנד"><i class="ic ic-map"></i><small>מפה</small></button><button class="tile goalsbtn" data-goals aria-label="המשימות בעיר"><i class="ic ic-target"></i><small>משימות</small><em></em></button></div>` : ''}`;
  }
  build() {
    const stage = $('stage');
    stage.insertAdjacentHTML('beforeend', `
<div class="overlay screen" id="world" role="dialog" aria-label="מפת תאילנד">
  <div class="wpan" id="wpan"><div class="mapbg" style="background-image:url(assets/map_th.webp)"></div>
  <canvas class="fog" id="fog"></canvas>
  <div id="pins"></div></div>
  ${this.topbar('w', false)}
  <div class="wbot"><button class="tile" data-pass><i class="ic ic-passport"></i><small>דרכון</small></button>
    <button class="gobtn" id="wGo"><i class="ic ic-ride"></i><b>המשך מסע</b></button>
    <button class="tile" id="wUp"><i class="ic ic-bolt"></i><small>שדרוגים</small></button></div>
</div>
<div class="overlay screen" id="cityScr" role="dialog" aria-label="מפת העיר">
  <div class="cityview" id="cityView"><div class="citypan" id="cityPan"><img class="mapimg" id="cityBg" alt=""><div id="cityItems"></div></div></div>
  ${this.topbar('c', true)}
  <div class="bottombar">
    <div class="coach" id="coachRide">בחר איך יוצאים לנסיעה הראשונה</div>
    <div class="rtop"><span class="sp"></span><button class="rpill" id="riderBox" aria-label="בחירת נוסע"></button></div>
    <div class="rcards"><button class="rcard st" id="rideBtn"><span class="art"></span><b></b></button><button class="rcard sea" id="seaBtn" style="display:none"><span class="art"></span><b></b></button></div>
  </div>
</div>
<div class="sheetbg" id="sheetBg"></div>
<div class="sheet" id="sheet" role="dialog"></div>`);
    for (const b of document.querySelectorAll('[data-world]')) b.onclick = () => { this.sound.click(); this.showWorld(); };
    for (const b of document.querySelectorAll('[data-goals]')) b.onclick = () => { this.sound.click(); this.openProgress(); };
    for (const b of document.querySelectorAll('[data-pass]')) b.onclick = () => { this.sound.click(); this.openPassport(); };
    for (const b of document.querySelectorAll('[data-lvl]')) b.onclick = () => { this.sound.click(); this.openLevel(); };
    for (const b of document.querySelectorAll('[data-stars]')) b.onclick = () => { this.sound.click(); this.toast(`${STAR} כוכבים: מנסיעות טובות. מקצרים בנייה ומשלמים על טיסות`, 2600); };
    // a route card: if the player already picked a passenger, the ride brief; otherwise the passenger list comes up and a pick starts the ride
    const go = (route) => { this.sound.click(); this.save.meta.route = route; this.persist(); this.openBrief(); }; // the brief shows the last passenger; 'change' is there for anyone who wants another
    $('rideBtn').onclick = () => go('street');
    $('seaBtn').onclick = () => { if ($('seaBtn').classList.contains('locked')) { this.sound.click(); this.openSeaLock(); return; } go('sea'); };
    $('riderBox').onclick = () => { this.sound.click(); this.briefBack = false; this.openRiders(); };
    $('wGo').onclick = () => { this.sound.click(); this.showCity(); };
    $('sheetBg').onclick = () => this.closeSheet();
    window.addEventListener('resize', () => { if (this.screen === 'world') { this.drawFog(1); this.panWorld(0, 0); } });
    // the Thailand map can be dragged a little, like the city map, so nothing hides under the top bar or the screen edge
    { const w = $('world'); let sx = 0, sy = 0, down = false, moved = 0;
      w.addEventListener('pointerdown', (e) => { if (e.target.closest('.topbar')) return; down = true; moved = 0; sx = e.clientX; sy = e.clientY; });
      window.addEventListener('pointermove', (e) => { if (!down) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = e.clientX; sy = e.clientY; moved += Math.abs(dx) + Math.abs(dy); this.panWorld(dx, dy); });
      window.addEventListener('pointerup', () => { down = false; this.wMoved = moved > 8; setTimeout(() => { this.wMoved = false; }, 0); });
      w.addEventListener('click', (e) => { if (this.wMoved) { e.stopPropagation(); e.preventDefault(); } }, true);
    }
  }
  panWorld(dx, dy) {
    const w = $('world'), W = w.clientWidth, H = w.clientHeight; if (!W) return;
    // the map keeps its own proportions and is just big enough to fill the screen, so the whole width (Samui and Phangan
    // on the east side included) is on screen; pins are placed in the picture's own coordinates
    const s = Math.max(W / 752, H / 1344), mw = Math.round(752 * s), mh = Math.round(1344 * s);
    const pan = $('wpan'); if (pan.style.width !== mw + 'px') { pan.style.width = mw + 'px'; pan.style.height = mh + 'px'; if (this.drawFog) this.drawFog(1); }
    const p = (this.wp = this.wp || { x: (W - mw) / 2, y: 0 });
    p.x = Math.max(W - mw, Math.min(0, p.x + dx)); p.y = Math.max(H - mh, Math.min(0, p.y + dy));
    $('wpan').style.transform = `translate(${p.x}px,${p.y}px)`;
  }
  setBars() {
    const m = this.save.meta;
    // very large sums are shortened in the top bar (50.2M) so the bar never overflows; sheets still show the full number
    for (const e of document.querySelectorAll('[data-wallet] span')) { const w = this.save.wallet; e.textContent = w >= 1e7 ? (Math.floor(w / 1e5) / 10).toLocaleString('en-US') + 'M' : fmt(w); }
    for (const e of document.querySelectorAll('[data-stars] span')) e.textContent = fmt(m.stars);
    for (const e of document.querySelectorAll('[data-lvl]')) { e.querySelector('b').textContent = m.lvl; e.style.setProperty('--p', Math.floor((m.xp / xpFor(m.lvl)) * 100)); }
    for (const e of document.querySelectorAll('[data-pname]')) e.textContent = m.pname || 'המטייל';
    for (const e of document.querySelectorAll('[data-pav]')) { const src = `assets/${AVATARS[m.avatar] ? m.avatar : 'av_t0'}.webp`; if (!e.src.endsWith(src)) e.src = src; }
  }
  bump(sel) { for (const e of document.querySelectorAll(sel)) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); } }
  // a pointing label over a business is never cut by the screen edge: it slides back in, its red box always around the whole sentence
  fitCoach() {
    const st = $('stage') && $('stage').getBoundingClientRect(); if (!st) return;
    for (const u of document.querySelectorAll('#cityItems .biz .under')) {
      u.style.marginLeft = '0px'; const r = u.getBoundingClientRect(); if (!r.width) continue;
      const dx = r.left < st.left + 6 ? st.left + 6 - r.left : r.right > st.right - 6 ? st.right - 6 - r.right : 0;
      u.style.marginLeft = dx + 'px';
    }
    for (const c of document.querySelectorAll('#cityItems .coach')) {
      c.style.marginLeft = '0px'; const r = c.getBoundingClientRect(); if (!r.width) continue;
      const dx = r.left < st.left + 8 ? st.left + 8 - r.left : r.right > st.right - 8 ? st.right - 8 - r.right : 0;
      c.style.marginLeft = dx + 'px';
    }
  }
  // a reward moment: dimmed screen, a glowing gold card with the prize, confetti and a happy sound; stays until tapped.
  // Takes one reward or a list (several shown one after another)
  celebrate(list) {
    const q = [].concat(list).filter(Boolean); if (!q.length) return;
    const one = q.shift(), stage = $('stage'), d = document.createElement('div'); d.id = 'cele';
    const chips = (one.rewards || []).map((r) => `<span class="cchip"><i class="ic ic-${r.ic}"></i><bdi dir="ltr">${r.v}</bdi></span>`).join('');
    d.innerHTML = `<div class="cbg"></div><div class="ccard"><div class="crays"></div><div class="cico"><i class="ic ic-${one.icon || 'trophy'}"></i></div>
      <div class="ctit">${one.title}</div><div class="csub">${one.sub || ''}</div>${chips ? `<div class="cchips">${chips}</div>` : ''}<button class="big cok">מעולה!</button></div>`;
    for (let i = 0; i < 46; i++) { const f = document.createElement('i'); f.className = 'cf'; f.style.cssText = `left:${Math.random() * 100}%;background:${['#ffc928', '#ff5c7c', '#14c1b8', '#7dffb0', '#9b3df0', '#fff'][i % 6]};animation-delay:${Math.random() * 0.6}s;animation-duration:${1.8 + Math.random() * 1.4}s;--r:${Math.random() * 720 - 360}deg;--x:${Math.random() * 80 - 40}px`; d.appendChild(f); }
    stage.appendChild(d); this.sound.stageUp && this.sound.stageUp(); this.sound.bigCoin && setTimeout(() => this.sound.bigCoin(), 350);
    d.querySelector('.cok').onclick = (e) => { e.stopPropagation(); this.sound.click(); d.classList.add('out'); setTimeout(() => { d.remove(); if (q.length) this.celebrate(q); }, 250); };
  }
  // ---------- guided tour ----------
  // what the tour can explain on the city screen; each group runs once, when its part of the screen first appears
  tourGroups() {
    const ob = this.obStage(), c = this.city(), seaOn = $('seaBtn') && $('seaBtn').style.display !== 'none';
    const q = (sel) => document.querySelector('#cityScr ' + sel);
    const veh = { bkk: 'טוק טוק' }[c.id] || 'רכב';
    return [
      { key: 'intro', on: true, steps: [
        { t: 'ברוך הבא לבנגקוק! 👋', x: 'כאן מתחילים להרוויח. בוא נעשה סיור קצר ונראה מה יש פה.' },
        { el: () => q('[data-wallet]'), t: 'הכסף שלך', x: 'כאן רואים כמה באט יש לך. כל נסיעה ממלאת את הארנק.' },
        { el: () => q('[data-lvl]'), t: 'הכרטיס שלך', x: 'השם, התמונה והרמה שלך. כל נסיעה וכל עסק מעלים אותך ברמה, וברמות גבוהות נפתחים יעדים חדשים. לחיצה כאן משנה את השם.' },
        { el: () => q('.biz[data-k="shake"]') || q('.biz'), t: 'עסקים למכירה', x: 'עם הכסף מהנסיעות קונים עסקים. כל עסק מרוויח לך כסף גם כשאתה לא משחק, ואפשר לשדרג אותו עד 4 רמות.' },
        { el: () => $('rideBtn'), t: 'נסיעה בכביש', x: `כאן יוצאים לנסיעה ב${veh}: מחליקים ימינה ושמאלה, אוספים מטבעות ונזהרים מהמכשולים.` },
        { el: () => (seaOn ? $('seaBtn') : null), t: 'ויש גם מסלול מים', x: $('seaBtn') && $('seaBtn').classList.contains('locked') ? `בכל יעד יש גם מסלול שייט. הוא נפתח אחרי ${this.seaNeed(c)} נסיעות בכביש, אז מתחילים בכביש!` : 'מעדיף מים? בכל יעד יש גם מסלול שייט, עם כלי שייט ומכשולים משלו. בוחרים מה שבא לך.' },
      ] },
      { key: 'rider', on: ob >= 1, steps: [
        { el: () => $('riderBox'), t: 'בוחרים נוסע', x: 'לכל נוסע יש בקשה משלו, ומי שעומד בה מקבל טיפ גדול. לחיצה כאן מחליפה נוסע.' },
      ] },
      { key: 'goals', on: ob >= 2, steps: [
        { el: () => q('[data-goals]'), t: 'המשימות בעיר', x: 'כאן רואים כמה מהעיר כבר השלמת, ואת המשימות שנשארו.' },
        { el: () => q('[data-stars]'), t: 'כוכבים', x: 'מקבלים כוכבים על נסיעות טובות. בעזרתם מקצרים בנייה ומשלמים על הטיסה ליעד הבא.' },
        { el: () => q('[data-world]'), t: 'מפת תאילנד', x: 'כאן עוברים בין היעדים ורואים מה נפתח הלאה.' },
      ] },
    ];
  }
  // called when the city screen is shown: waits until nothing else is on screen, then runs every group not seen yet
  maybeTour(force) {
    clearTimeout(this._tourT);
    let tries = 0;
    const go = () => {
      if (this.screen !== 'city' || document.body.dataset.screen !== 'cityScr') return;
      const st = $('story'), busy = (st && !st.classList.contains('out') && st.offsetParent !== null) || this.sheetOpen() || $('tour') || $('cele') || document.querySelector('#stage .overlay.on:not(#cityScr):not(#world)');
      if (busy) { if (++tries < 40) this._tourT = setTimeout(go, 700); return; }
      const seen = this.save.meta.tour || (this.save.meta.tour = {});
      const groups = this.tourGroups().filter((g) => g.on && (force || (g.key === 'intro' && !seen.intro))); // the agent shows up by himself only once, at the start
      if (!groups.length) return;
      const steps = [].concat(...groups.map((g) => g.steps));
      this.runTour(steps, () => { for (const g of this.tourGroups()) seen[g.key] = 1; this.persist(); });
    };
    this._tourT = setTimeout(go, force ? 50 : 900);
  }
  runTour(all, done) {
    const stage = $('stage'), root = document.createElement('div'); root.id = 'tour';
    root.innerHTML = '<div class="th none"></div><div class="tc mid"></div>';
    stage.appendChild(root);
    const hole = root.querySelector('.th'), card = root.querySelector('.tc');
    // keep only the steps whose part of the screen is actually there
    const steps = all.filter((s) => !s.el || (() => { const e = s.el(); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden'; })());
    let i = 0;
    const end = () => { root.remove(); done && done(); };
    const draw = () => {
      const s = steps[i], sr = stage.getBoundingClientRect(), H = sr.height;
      const e = s.el && s.el();
      const dots = steps.length > 1 ? steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('') : '';
      const last = i === steps.length - 1;
      card.innerHTML = `<span class="ar"></span><div class="hd"><img class="av" src="assets/agent.webp" alt=""><div><b>${s.t}</b>${steps.length > 1 ? `<small>${i + 1} מתוך ${steps.length}</small>` : ''}</div></div><p>${s.x}</p>
        ${s.tap ? `<div class="rw"><span class="tapme">👆 ${s.tap}</span></div>` : `<div class="rw"><button class="nx">${last ? 'יאללה, מתחילים!' : 'הבא'}</button><span class="dots">${dots}</span>${last ? '' : '<button class="sk">דלג</button>'}</div>`}`;
      card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
      if (!e) { hole.className = 'th none'; card.className = 'tc mid'; card.style.top = ''; card.style.top = Math.round(H * 0.45 - card.offsetHeight / 2) + 'px'; }
      else {
        const r = e.getBoundingClientRect(), pad = 6;
        const x = r.left - sr.left - pad, y = r.top - sr.top - pad, w = r.width + pad * 2, h = r.height + pad * 2;
        hole.className = 'th'; Object.assign(hole.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
        const below = y + h / 2 < H / 2, ch = card.offsetHeight;
        card.className = 'tc ' + (below ? 'up' : 'down');
        const top = below ? Math.min(y + h + 16, H - ch - 10) : Math.max(10, y - ch - 16);
        card.style.top = top + 'px';
        // the little arrow points at the middle of the lit-up part
        const cr = card.getBoundingClientRect(), ax = Math.max(18, Math.min(cr.width - 36, x + w / 2 - (cr.left - sr.left) - 9));
        card.querySelector('.ar').style.left = ax + 'px';
      }
      if (s.tap) { root.onclick = (ev) => { const t = s.el(); if (!t) return; const r = t.getBoundingClientRect(), p = 12; if (ev.clientX >= r.left - p && ev.clientX <= r.right + p && ev.clientY >= r.top - p && ev.clientY <= r.bottom + p) { end(); t.click(); } }; return; }
      root.onclick = null;
      card.querySelector('.nx').onclick = (ev) => { ev.stopPropagation(); this.sound.click(); if (last) end(); else { i++; draw(); } };
      const sk = card.querySelector('.sk'); if (sk) sk.onclick = (ev) => { ev.stopPropagation(); this.sound.click(); end(); };
    };
    if (!steps.length) { end(); return; }
    draw();
  }
  toast(t, ms = 1800) { const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = t; if (ms > 1800) d.style.animationDuration = ms + 'ms'; $('stage').appendChild(d); setTimeout(() => d.remove(), ms + 100); }
  flyCoins(fromEl) {
    const to = document.querySelector(`#${this.screen === 'world' ? 'world' : 'cityScr'} [data-wallet]`);
    const st = $('stage').getBoundingClientRect(), a = fromEl.getBoundingClientRect(), b = to.getBoundingClientRect();
    for (let i = 0; i < 7; i++) {
      const d = document.createElement('div'); d.className = 'flycoin'; d.innerHTML = COIN;
      d.style.left = a.left - st.left + a.width / 2 - 12 + (Math.random() - 0.5) * 30 + 'px'; d.style.top = a.top - st.top + (Math.random() - 0.5) * 20 + 'px';
      $('stage').appendChild(d);
      setTimeout(() => { d.style.transform = `translate(${b.left - a.left - a.width / 2 + 16}px,${b.top - a.top}px) scale(.7)`; d.style.opacity = '0.3'; }, 30 + i * 55);
      setTimeout(() => d.remove(), 800 + i * 55);
    }
  }
  show(id) {
    for (const o of document.querySelectorAll('.overlay')) o.classList.toggle('on', o.id === id);
    document.body.dataset.screen = id; this.screen = id === 'world' ? 'world' : 'city';
    this.closeSheet(); this.setBars();
    setTimeout(() => this.showLevelUp(), 400);
  }
  tickAll() {
    const sc = document.body.dataset.screen; if (sc !== 'world' && sc !== 'cityScr') return;
    // finish constructions whose time is up
    for (const bl of this.builds()) if (Date.now() >= bl.b.bld.end) this.finishBuild(bl.c, bl.k);
    if (sc === 'cityScr') this.renderLive();
  }

  // ---------- Thailand map ----------
  showWorld() {
    this.show('world'); setTimeout(() => this.prefetchCities(), 300);
    if ($('wUp')) $('wUp').style.visibility = 'hidden'; // ride upgrades were taken out; the empty slot keeps the bottom row centred
    const m = this.save.meta;
    if ($('wGo')) $('wGo').style.visibility = !this.save.runs && !m.cityIn ? 'hidden' : ''; // no journey to continue yet on the very first visit
    if ($('wGo')) $('wGo').parentNode.querySelector('[data-pass]').style.visibility = !this.save.runs && !m.cityIn ? 'hidden' : '';
    let html = '';
    CITIES.forEach((c, i) => {
      const open = m.reveal.includes(c.id); // every destination is on the map from the start: the locked ones half hidden under the clouds
      const pend = open ? this.cityPending(c) : 0;
      const ag = open && this.hasAgent(c), L = PIN_LAB[c.id] || { up: 1, dx: 0 }, pc = open ? this.pct(c) : 0;
      const money = pend > 0 ? `<span class="bag${ag ? ' agent' : ''}" data-bag="${c.id}" role="button">${COIN}${fmt(pend)}</span>` : '';
      html += `<button class="pin${open ? '' : ' lock'}${L.left ? ' sidel' : L.side ? ' side' : L.up ? ' up' : ' down'}" data-c="${c.id}" style="left:${c.pin[0] * 100}%;top:${c.pin[1] * 100}%">
        <span class="mk">${open ? PIN_SVG : PIN_LOCK}</span>
        <span class="lab" style="--dx:${L.dx || 0}px;--c1:${(PIN_COL[c.id] || [])[0]};--c2:${(PIN_COL[c.id] || [])[1]}"><span class="plate"><span class="pico"><i class="ic ic-${open ? PIN_IC[c.id] || 'temple' : 'lock'}"></i></span><b>${c.name}</b>${open ? `<span class="pct${pc >= 100 ? ' full' : ''}">${pc >= 100 ? '<i class="ic ic-medal"></i>' : pc + '%'}</span>` : ''}</span>${money}</span></button>`;
    });
    $('pins').innerHTML = html;
    this.panWorld(0, 0);
    for (const p of $('pins').querySelectorAll('.pin')) p.onclick = () => {
      const c = this.city(p.dataset.c); this.sound.click();
      if (!m.reveal.includes(c.id)) { this.openTravel(c); return; }
      p.classList.add('tap'); m.city = c.id; this.persist(); this.showCity();
    };
    for (const b of $('pins').querySelectorAll('.bag')) b.onclick = (e) => {
      e.stopPropagation();
      const c = this.city(b.dataset.bag); let sum = 0;
      // no agent yet: the money waits in the city, so the bag takes you there to collect it
      if (!this.hasAgent(c)) { this.sound.click(); m.city = c.id; this.persist(); this.showCity(); this.toast(`💡 כשכל 4 העסקים כאן יגיעו לרמה 4 · הסוכן של <img class="stl" src="assets/st_logo_w.webp" alt="SIAM TOURS"> יאסוף בשבילך ישר מהמפה`, 3200); return; }
      for (const k of BIZ_ORDER) sum += this.collect(c, k);
      if (sum > 0) { this.flyCoins(b); this.sound.bigCoin(); this.toast(`🧑‍💼 הסוכן אסף בשבילך ב${c.name}: +${fmt(sum)} ${COIN}`); }
      b.remove(); setTimeout(() => { this.setBars(); this.bump('[data-wallet]'); }, 600);
    };
    this.drawFog(0);
    this.dailyGift();
  }
  // what it takes to move on: level + ticket (baht and stars)
  openTravel(c) {
    const m = this.save.meta, t = c.travel;
    const okL = m.lvl >= c.level, okB = this.save.wallet >= t.baht, okS = m.stars >= t.stars;
    const all = okL && okB && okS && c.ready;
    this.openSheet(`<div class="em">${t.icon}</div><h3>${t.kind} ל${c.name}</h3>
      <div class="req"><span>רמה ${c.level}</span><b class="${okL ? 'ok' : 'no'}">${okL ? '✓' : `אתה ברמה ${m.lvl}`}</b></div>
      <div class="req"><span>כרטיס ${t.kind}</span><b class="${okB ? 'ok' : 'no'}">${COIN}${fmt(t.baht)}</b></div>
      <div class="req"><span>כוכבים</span><b class="${okS ? 'ok' : 'no'}">${STAR}${t.stars}</b></div>
      ${!okB ? `<p class="small">חסרים ${fmt(t.baht - this.save.wallet)} ฿</p>` : ''}
      <button class="big" id="tGo" ${all ? '' : 'disabled'}>${c.ready ? `${t.icon} ${t.kind}!` : `${c.name} נבנית · בקרוב`}</button>
      <button class="cta" id="ctaReal">רוצה את החופשה הזאת באמת?</button>`, () => {
      $('ctaReal').onclick = (e) => e.preventDefault(); // link to be added later
      $('tGo').onclick = () => {
        if (!all) return;
        this.save.wallet -= t.baht; m.stars -= t.stars; m.reveal.push(c.id); (m.visit = m.visit || {})[c.id] = Date.now(); m.city = c.id; this.persist(); track.trip(c.id);
        this.closeSheet(); this.showWorld(); setTimeout(() => this.maybeCta(c, true), 1800);
      };
    });
  }
  // first visit: a short illustrated story (4 still frames with a slow camera drift and one line each)
  welcome(onOpen) {
    const slides = [
      ['assets/story1.webp', 'אוי ואבוי! נחתת בבנגקוק... והמזוודות שלך לא הגיעו.'],
      ['assets/story2b.webp', 'בלי בגדים, בלי כסף. רק אתה, החום והרחוב.'],
      ['assets/story3.webp', 'אבל יש טוק־טוק פנוי ועבודה מחכה. מרוויחים כסף, פותחים עסקים, בונים את החופשה.'],
      ['assets/story4b.webp', 'ומי יודע... אולי בסוף תישאר בתאילנד לתמיד?'],
    ];
    const pre = slides.map(([src]) => { const im = new Image(); im.src = src; return im; });
    const el = document.createElement('div'); el.id = 'story';
    el.innerHTML = `<div class="st-img"></div><div class="st-img b"></div>
      <button class="st-skip">דלג</button>
      <div class="st-cap"><p></p><div class="st-dots">${slides.map(() => '<i></i>').join('')}</div><button class="big st-go"></button></div>`;
    // the story opens only once its first picture is in, so the poster stays up instead of an empty screen
    const first = pre[0], open = () => { if (el.isConnected) return; $('stage').appendChild(el); next(); if (onOpen) setTimeout(onOpen, 60); };
    let i = -1, front = 0;
    const imgs = el.querySelectorAll('.st-img');
    const finish = () => { this.sound.click(); this.sound.storyMood = 'dark'; this.save.meta.intro = true; this.save.meta.city = 'bkk'; this.persist(); el.classList.add('out'); setTimeout(() => el.remove(), 500); this.showWorld(); this.worldIntro(); };
    const next = () => {
      if (i >= slides.length - 1) { finish(); return; }
      i++; this.sound.click(); this.sound.storyMood = i >= 2 ? 'rise' : 'dark'; this.sound.storyHit && this.sound.storyHit();
      const im = imgs[front ^ 1]; im.style.backgroundImage = `url(${slides[i][0]})`;
      im.classList.remove('on'); void im.offsetWidth; im.classList.add('on'); imgs[front].classList.remove('on'); front ^= 1;
      const p = el.querySelector('.st-cap p'); p.textContent = slides[i][1]; p.classList.remove('in'); void p.offsetWidth; p.classList.add('in');
      el.querySelectorAll('.st-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
      el.querySelector('.st-go').textContent = i === slides.length - 1 ? 'יוצאים לדרך!' : 'המשך';
    };
    el.querySelector('.st-skip').onclick = (e) => { e.stopPropagation(); finish(); };
    el.querySelector('.st-go').onclick = (e) => { e.stopPropagation(); next(); };
    el.onclick = () => next();
    if (first.complete && first.naturalWidth) open(); else { first.onload = open; first.onerror = open; setTimeout(open, 8000); }
  }
  // the very first look at the Thailand map: the SIAM TOURS agent says hello and points at Bangkok; the player taps it to start
  worldIntro() {
    const seen = this.save.meta.tour || (this.save.meta.tour = {});
    if (seen.world) return;
    setTimeout(() => {
      if (this.screen !== 'world' || $('tour')) return;
      const bkk = () => $('pins').querySelector('.pin[data-c="bkk"] .lab');
      this.runTour([
        { t: `שלום, אני הסוכן של ${'<img class="stl" src="assets/st_logo_n.webp" alt="SIAM TOURS">'}`, x: 'המזוודות שלך הלכו לאיבוד, אבל אל דאגה: ביחד נבנה לך חופשת חלומות בתאילנד.' },
        { el: bkk, t: 'המסע מתחיל בבנגקוק', x: 'כאן מרוויחים את הכסף הראשון ופותחים את העסקים הראשונים. שאר היעדים מחכים מתחת לעננים, ונפתחים ככל שמתקדמים.', tap: 'הקש על בנגקוק' },
      ], () => { seen.world = 1; this.persist(); });
    }, 700);
  }
  dailyGift() {
    const m = this.save.meta, today = new Date().toDateString();
    // the gift starts on the second day of play: the first day already has the story, the agent and the first rides
    if (!m.day1) { m.day1 = this.save.runs ? 'before' : today; this.persist(); }
    if (m.gift === today || m.day1 === today || !this.save.runs || $('tour')) return;
    m.gift = today; const amt = 5000 * m.lvl, st = 5; this.save.wallet += amt; m.stars += st; this.persist();
    setTimeout(() => this.openSheet(`<div class="gifthd"><span class="gico"><img src="assets/st_icon_w.webp" alt=""></span><span class="gbox">🎁</span></div><h3>מתנה יומית מ־<img class="stl" src="assets/st_logo_n.webp" alt="SIAM TOURS"></h3><p class="line">+${fmt(amt)} ฿ · +${st} ★</p><button class="big" id="gOk">קבל את המתנה!</button>`, () => {
      const take = () => { this.sound.gift && this.sound.gift(); this.setBars(); this.bump('.pill'); const b = $('gOk'); if (b) this.flyCoins(b); };
      $('gOk').onclick = () => { take(); this.closeSheet(); };
    }), 500);
  }
  // clouds cover everything that is not yet revealed; new reveals open up with an animation
  drawFog(instant) {
    const cv = $('fog'), W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const m = this.save.meta; m.seen = Array.isArray(m.seen) ? m.seen : [];
    const fresh = m.reveal.filter((id) => !m.seen.includes(id));
    if (!this.clouds) { let s = 7; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280); this.clouds = Array.from({ length: 70 }, () => [rnd(), rnd(), 0.06 + rnd() * 0.12]); }
    const paint = (k) => {
      ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(215,230,248,0.42)'; ctx.fillRect(0, 0, W, H);
      for (const [x, y, r] of this.clouds) { const g = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * W * 1.6); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(245,248,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x * W, y * H, r * W * 1.6, 0, 7); ctx.fill(); }
      ctx.globalCompositeOperation = 'destination-out';
      for (const id of m.reveal) {
        const c = this.city(id), f = fresh.includes(id) ? k : 1; if (f <= 0) continue;
        const R = 0.4 * W * f, x = c.pin[0] * W, y = c.pin[1] * H;
        const g = ctx.createRadialGradient(x, y, R * 0.35, x, y, R); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
      }
    };
    cancelAnimationFrame(this.fogRaf);
    if (!fresh.length || instant) { paint(1); return; }
    const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 2200), e = 1 - Math.pow(1 - k, 3); paint(e); if (k < 1) this.fogRaf = requestAnimationFrame(step); };
    this.fogRaf = requestAnimationFrame(step);
    m.seen.push(...fresh); this.persist();
    if (this.sound.stageUp) setTimeout(() => this.sound.stageUp(), 300);
  }

  // ---------- city map ----------
  // every picture the city screen needs at once: the map, both route cards, each business at its level and the next one,
  // the building site and the passenger's face. They are fetched and decoded before the screen opens, so it appears whole
  cityPics(c) {
    const cs = this.cs(c.id), r = this.rider(), out = [c.img, `assets/card_${c.id}_street.webp`, `assets/rider_${r.id}.webp`];
    if (SEA[c.id]) out.push(`assets/card_${c.id}_sea.webp`);
    if (c.sprites) {
      out.push('assets/biz_bld.webp');
      for (const k of BIZ_ORDER) { const lv = cs.biz[k].lv; if (lv) out.push(this.spr(c, k, lv)); if (lv < 4) out.push(this.spr(c, k, lv + 1)); }
    }
    return out;
  }
  prepCity(c) {
    const pics = (this._pics = this._pics || {});
    const one = (src) => pics[src] || (pics[src] = new Promise((res) => {
      const im = new Image(); im.decoding = 'async';
      const done = () => { (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => res(im)); };
      im.onload = done; im.onerror = () => { delete pics[src]; res(null); }; im.src = src;
    }));
    return Promise.all(this.cityPics(c).map((src) => one(src).then((im) => { if (pics[src]) pics[src].done = true; return im; })));
  }
  // quietly get every open city ready while the player looks at the map, so a tap on a city opens it at once
  prefetchCities() { for (const c of CITIES) if (this.save.meta.reveal.includes(c.id)) this.prepCity(c); }
  showCity() {
    const c = this.city(), token = (this._cityTok = (this._cityTok || 0) + 1);
    // not everything is in yet: stay on the current screen (the tapped pin pulses) and open the city whole once it is
    const pics = this._pics || {}, ready = this._forceCity === c.id || this.cityPics(c).every((src) => pics[src] && pics[src].done);
    this._forceCity = null;
    if (!ready) {
      document.body.classList.add('cityload');
      // a slow connection never leaves the player stuck: after 5 seconds the city opens with whatever has arrived
      Promise.race([this.prepCity(c), new Promise((r) => setTimeout(r, 5000))]).then(() => {
        document.body.classList.remove('cityload');
        if (token === this._cityTok && this.city().id === c.id) { this._forceCity = c.id; this.showCity(); }
      });
      return;
    }
    this.show('cityScr'); if (this.fxCity) this.fxCity.setCity(c.id);
    if (!this.save.meta.cityIn) { this.save.meta.cityIn = 1; this.persist(); }
    if (this.onCityShown) this.onCityShown();
    $('cityView').classList.add('loading'); $('cityBg').onload = () => $('cityView').classList.remove('loading'); $('cityBg').src = c.img; if ($('cityBg').complete) $('cityView').classList.remove('loading');
    { const sea = !!SEA[c.id], lockd = sea && !this.seaOpen(c); // both route cards from the start; the water one opens after a few street rides
      $('seaBtn').classList.toggle('locked', lockd);
      { let lb = $('seaBtn').querySelector('.lockb'); if (lockd) { if (!lb) { lb = document.createElement('span'); lb.className = 'lockb'; $('seaBtn').appendChild(lb); } lb.innerHTML = `🔒 ${Math.min(this.cs(c.id).rides || 0, this.seaNeed(c))}/${this.seaNeed(c)}`; } else if (lb) lb.remove(); }
      $('rideBtn').querySelector('b').textContent = CARD[c.id] ? CARD[c.id][0] : `נסיעה ב${c.street}`;
      $('rideBtn').querySelector('.art').style.backgroundImage = `url(assets/card_${c.id}_street.webp)`;
      $('seaBtn').style.display = sea ? '' : 'none'; $('seaBtn').parentNode.classList.toggle('one', !sea);
      if (SEA[c.id]) { $('seaBtn').querySelector('b').textContent = CARD[c.id] ? CARD[c.id][1] : SEA[c.id].name; $('seaBtn').querySelector('.art').style.backgroundImage = `url(assets/card_${c.id}_sea.webp)`; } }
    this.setupPan();
    this.renderCity();
    if (this.goalMsgs && this.goalMsgs.length) { const g = this.goalMsgs.splice(0); setTimeout(() => this.celebrate(g), 500); }
    const cs = this.cs(c.id);
    if (this.hasAgent(c) && !cs.agent) { cs.agent = 1; this.persist(); setTimeout(() => this.agentIntro(c), 500); } // the agent's welcome takes this visit's SIAM TOURS moment
    else this.maybeCta(c);
    this.maybeTour();
  }
  agentIntro(c) {
    this.sound.stageUp && this.sound.stageUp();
    this.openSheet(`${this.agentFace('fb')}<h3>הסוכן של <img class="stl" src="assets/st_logo_n.webp" alt="SIAM TOURS"> הצטרף אליך ב${c.name}!</h3>
      <p class="line">כל ארבעת העסקים שלך כאן ברמה הכי גבוהה. מעכשיו הסוכן אוסף בשבילך את הכסף מכולם.</p>
      <p class="line small">במפת תאילנד יופיע הסוכן מעל ${c.name} עם הסכום שאסף. לחיצה אחת עליו, והכסף אצלך.</p>
      <button class="big" id="agOk">מעולה! 🤝</button>`, () => { $('agOk').onclick = () => this.closeSheet(); });
  }
  // the city map is bigger than the screen: drag to look around (a drag never counts as a tap)
  // the city map is bigger than the screen: drag to look around, pinch (or mouse wheel) to zoom; a drag never counts as a tap
  setupPan() {
    const view = $('cityView'), pan = $('cityPan'), Z = 1.12;
    // the bottom bar (passenger card + ride button) covers the map: the map may scroll up past it by its height, never past the top
    const BOT = () => { const b = document.querySelector('#cityScr .bottombar'); return b ? Math.max(0, b.offsetHeight - 24) : 120; };
    const TOP = () => { const t = document.querySelector('#cityScr .tb2') || document.querySelector('#cityScr .topbar'); if (!t) return 0; const r = t.getBoundingClientRect(), v = view.getBoundingClientRect(); return Math.max(0, Math.min(60, r.bottom - v.top - 10)); }; // a little slack, so a sign at the top edge can come out from under the bar
    const W = view.clientWidth, H = view.clientHeight; if (!W) return;
    if (this.panCity !== this.city().id || this.panW !== W) { this.zoom = 1; }
    const size = () => { const pw = W * Z * this.zoom; return [pw, pw * (1344 / 752)]; };
    const apply = () => {
      const [pw, ph] = size();
      pan.style.width = pw + 'px'; pan.style.height = ph + 'px';
      this.px = Math.min(0, Math.max(W - pw, this.px)); this.py = Math.min(0, Math.max(H - ph - BOT(), this.py)); // the top edge never comes into view; the bottom one melts into the bar
      { const zb = $('zoomOut'); if (zb) zb.classList.toggle('on', this.zoom > 1.05); }
      pan.style.transform = `translate(${this.px}px,${this.py}px)`;
      this.fitCoach();
    };
    // zoom so that the map point under (cx, cy) stays under the finger
    const zoomAt = (z, cx, cy) => {
      const [pw0, ph0] = size(), ix = (cx - this.px) / pw0, iy = (cy - this.py) / ph0;
      this.zoom = Math.max(1, Math.min(2.4, z));
      const [pw, ph] = size(); this.px = cx - ix * pw; this.py = cy - iy * ph; apply();
    };
    if (this.panCity !== this.city().id || this.panW !== W) { const [pw, ph] = size(); this.px = (W - pw) / 2; this.py = H - BOT() - 70 - ph * 0.81; this.panCity = this.city().id; this.panW = W; }
    apply();
    this.applyPan = apply;
    if (this.panBound) return; this.panBound = true;
    // a way back that always works: when the map is zoomed in, a button brings it back to the full view
    { const zb = document.createElement('button'); zb.id = 'zoomOut'; zb.setAttribute('aria-label', 'חזרה לתצוגה מלאה');
      zb.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M15.5 15.5L21 21M7.5 10.5h6" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>';
      zb.onclick = (e) => { e.stopPropagation(); this.sound.click(); const r = view.getBoundingClientRect(); zoomAt(1, r.width / 2, r.height / 2); };
      $('cityScr').appendChild(zb); }
    const pts = new Map(); let st = null, pinch = null; this.dragged = false;
    const local = (e) => { const r = view.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    let tp = null; const scr = $('cityScr');
    const tl = (t) => { const r = view.getBoundingClientRect(); return [t.clientX - r.left, t.clientY - r.top]; };
    scr.addEventListener('touchstart', (e) => {
      if (e.touches.length >= 2 && !$('sheet').classList.contains('on')) { const a = tl(e.touches[0]), b = tl(e.touches[1]); tp = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: this.zoom }; pts.clear(); pinch = null; st = null; this.dragged = true; }
    }, { passive: true });
    scr.addEventListener('touchmove', (e) => {
      if (!tp || e.touches.length < 2) return; e.preventDefault();
      const a = tl(e.touches[0]), b = tl(e.touches[1]);
      zoomAt(tp.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / tp.d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }, { passive: false });
    const tEnd = (e) => { if (e.touches.length < 2) tp = null; if (!e.touches.length) { pts.clear(); pinch = null; st = null; setTimeout(() => (this.dragged = false), 0); } };
    scr.addEventListener('touchend', tEnd); scr.addEventListener('touchcancel', tEnd);
    view.addEventListener('pointerdown', (e) => {
      if (e.isPrimary) { pts.clear(); pinch = null; } // a new touch: forget anything left from the last one
      if (tp) return; // two fingers: the touch handler above zooms
      if (e.pointerType === 'touch' && pts.size >= 1) return; // a second finger never turns into a pointer pinch on phones
      pts.set(e.pointerId, local(e));
      if (pts.size === 1) { st = { x: e.clientX, y: e.clientY, px: this.px, py: this.py }; this.dragged = false; }
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: this.zoom }; st = null; this.dragged = true;
        for (const id of pts.keys()) { try { view.setPointerCapture(id); } catch (er) {} }
      }
    });
    view.addEventListener('pointermove', (e) => {
      if (tp || !pts.has(e.pointerId)) return;
      pts.set(e.pointerId, local(e));
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        zoomAt(pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        return;
      }
      if (!st) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!this.dragged && Math.hypot(dx, dy) < 8) return;
      if (!this.dragged) { this.dragged = true; try { view.setPointerCapture(e.pointerId); } catch (er) {} }
      this.px = st.px + dx; this.py = st.py + dy; apply();
    });
    const end = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 1) { const [p] = [...pts.values()]; const r = view.getBoundingClientRect(); st = { x: p[0] + r.left, y: p[1] + r.top, px: this.px, py: this.py }; }
      if (!pts.size) { st = null; setTimeout(() => (this.dragged = false), 0); }
    };
    view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
    window.addEventListener('pointerup', (e) => { if (pts.has(e.pointerId)) end(e); });
    view.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = local(e); zoomAt(this.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), x, y); }, { passive: false });
    view.addEventListener('dblclick', (e) => { const [x, y] = local(e); zoomAt(this.zoom > 1.5 ? 1 : 2, x, y); });
    view.addEventListener('click', (e) => { if (this.dragged) { e.stopPropagation(); e.preventDefault(); } }, true);
    window.addEventListener('resize', () => { if (this.screen === 'city') this.setupPan(); });
  }
  sign(c, k, lv) {
    const t = this.bizName(c, k, lv);
    return t ? `<span class="sign s${lv}">${t}</span>` : '';
  }
  spr(c, k, lv) { return `assets/biz_${c.id}_${k}${lv}.webp`; }
  // new players see the city a step at a time: first the ride, then the first business, then stars and goals, then upgrades
  obStage() {
    const m = this.save.meta, runs = this.save.runs;
    const owned = CITIES.some((c) => BIZ_ORDER.some((k) => { const b = this.cs(c.id).biz[k]; return b.lv > 0 || b.bld; }));
    return runs === 0 ? 0 : !owned ? 1 : runs < 3 ? 2 : 3;
  }
  renderCity() {
    const c = this.city(), cs = this.cs(c.id), ob = this.obStage(), m0 = this.save.meta;
    if ($('cityScr').dataset.ob !== String(ob)) {
      if (this.screen === 'city' && (ob === 2 || ob === 3)) this.maybeTour(); // a new part of the screen opened: the agent explains it
    }
    $('cityScr').dataset.ob = ob;
    const cur = nextGoal(cs);
    let html = '';
    for (const k of BIZ_ORDER) {
      const p = c.spots[k];
      html += `<button class="biz" data-k="${k}" style="left:${p[0] * 100}%;top:${p[1] * 100}%"></button>`;
    }
    $('cityItems').innerHTML = html;
    const left = cs.goal.filter((x) => !x).length;
    for (const g of document.querySelectorAll('[data-goals] em')) { g.textContent = left; g.style.display = left ? '' : 'none'; }
    for (const g of document.querySelectorAll('[data-pct]')) g.textContent = this.pct(c) + '%';
    if (!this.sheetOpen()) this.checkFull(c);
    for (const e of $('cityItems').querySelectorAll('.biz')) { e.onclick = () => { this.sound.click(); this.openBiz(e.dataset.k); }; e.dataset.v = ''; }
    this.maybeVip();
    this.renderLive();
    const r = this.rider();
    if (!(this._pre = this._pre || {})[r.id]) { this._pre[r.id] = [new Image(), new Image()]; this._pre[r.id][0].src = `assets/rider_${r.id}_h.webp`; this._pre[r.id][1].src = `assets/rider_${r.id}_s.webp`; } // both end-screen faces are ready
    $('riderBox').innerHTML = `${riderFace(r, 'fs')}<span>${r.name}</span><span class="pi">🔄</span>`;
    $('riderBox').classList.toggle('hint', !this.save.meta.pickSeen && this.save.runs >= 1);
  }
  // businesses: icon, level dots / price / construction timer, coin bubble (refreshed every second)
  renderLive() {
    const c = this.city(), cs = this.cs(c.id), now = Date.now();
    // the 'tap to collect' hint, until the first collection: one business only, the first with money waiting
    const hintK = this.save.meta.collected1 ? null : BIZ_ORDER.find((k) => cs.biz[k].lv && !cs.biz[k].bld && this.pending(c, k) >= this.showMin(c));
    for (const e of $('cityItems').querySelectorAll('.biz')) {
      const k = e.dataset.k, b = cs.biz[k], p = this.pending(c, k), full = b.lv && now - b.t >= CAP_H * HOUR;
      const nextCost = b.lv < 4 ? this.cost(c, k, b.lv + 1) : 0, vip = this.vip && this.vip.k === k && !b.bld;
      let state, inner;
      if (b.bld) {
        const left = b.bld.end - now, tot = this.buildMs(k, b.bld.to), pct = Math.max(0, Math.min(100, (1 - left / tot) * 100));
        state = 'bld' + Math.floor(left / 1000);
        e.className = 'biz bld';
        inner = c.sprites
          ? `<img class="spr" src="assets/biz_bld.webp" alt=""><i class="dust"></i><i class="dust d2" style="--dx:-10px"></i><i class="dust d3"></i><span class="under"><span class="bar2"><i style="width:${pct.toFixed(1)}%"></i></span><span class="timer">${tfmt(left)}</span></span>`
          : `<span class="b"><span>🏗️</span></span><span class="timer">${tfmt(left)}</span>`;
      } else if (!b.lv) {
        const ok = this.save.wallet >= nextCost;
        state = `lot|${ok}|${this.obStage()}`;
        e.className = 'biz no';
        const coach = this.obStage() === 1 && k === 'shake' ? '<span class="coach first"><b>👆 פתח כאן את העסק הראשון שלך</b><small>העסק הראשון מתוך 4 בעיר</small></span>' : '';
        inner = coach + `<span class="lot"><span class="sale"><span class="post"></span><span class="board"><b>למכירה</b><span class="what">${this.bizIcon(c, k)} ${signText(c, k, 1) || this.bizName(c, k, 1)}</span><span class="pr ${ok ? '' : 'no'}">${COIN}${fmt(nextCost)}</span></span></span></span>`;
      } else {
        state = `${b.lv}|${p}|${full}|${vip}|${k === hintK}`;
        e.className = 'biz' + (this.popK === k ? ' pop' : '');
        inner = (c.sprites ? `<img class="spr" src="${this.spr(c, k, b.lv)}" alt="">` : `<span class="b">${this.bizIcon(c, k)}</span>`)
          // the income bubble sits on the corner of the business's own name sign, so a tall building never pushes it
          // under the top bar or onto a neighbour's sign
          + `<span class="under"><span class="bplate" style="--c1:${bizKind(c.id, k).c[0]};--c2:${bizKind(c.id, k).c[1]}"><span class="pico"><i class="ic ic-${bizKind(c.id, k).ic}"></i></span><b>${this.bizName(c, k, b.lv)}</b></span>${vip ? '<span class="vipb" data-vip="1">⭐ אורח VIP</span>' : ''}${p >= this.step(c) ? `<span class="coinb${full ? ' full' : ''}" data-col="1">${COIN}${fmt(p)}${k === hintK ? '<span class="coach">הקש כאן לאסוף</span>' : ''}</span>` : ''}`
          + `<span class="lv">${[1, 2, 3, 4].map((i) => `<span class="${i <= b.lv ? 'on' : ''}"></span>`).join('')}</span></span>`

      }
      // bigger levels stand bigger on their plot
      // a built place stands with the centre of its base on the centre of its circle, and its base about fills the circle
      const an = c.sprites && (b.bld || b.lv) ? BIZ_ANCH[b.bld ? 'bld' : `${c.id}_${k}${b.lv}`] : null;
      if (an) {
        const sp = c.spots[k], depth = 1.02 - 0.05 * Math.max(0, Math.min(1, (sp[1] - 0.26) / 0.55)); // a touch smaller toward the front
        const tw = (b.bld ? 30 : [30, 31.5, 33, 34.5][b.lv - 1]) * (b.bld ? 1 : (BIZ_SIZE[k] || [1, 1, 1, 1])[b.lv - 1]) * depth;
        e.style.width = Math.min(tw / an[2], tw * 1.25).toFixed(1) + '%';
        e.style.transform = `translate(${(-an[0] * 100).toFixed(1)}%,${(-an[1] * 100).toFixed(1)}%)`;
      } else {
        e.style.width = ((b.lv || b.bld ? 30 : 36) * (b.bld ? 0.9 : b.lv ? LV_SCALE[b.lv - 1] : 1)).toFixed(1) + '%';
        e.style.transform = '';
      }
      if (e.dataset.v === state) continue;
      e.dataset.v = state; e.innerHTML = inner; requestAnimationFrame(() => this.fitCoach());
      // the VIP guest and the money are two separate things on the sign: each has its own tap
      const vb = e.querySelector('[data-vip]'); if (vb) vb.onclick = (ev) => { ev.stopPropagation(); this.claimVip(vb); };
      const btn = e.querySelector('[data-col]');
      if (btn) btn.onclick = (ev) => {
        ev.stopPropagation();
        const got = this.collect(c, k);
        if (got > 0) { this.flyCoins(btn); this.toast(`+${fmt(got)} ${COIN}`); this.sound.bigCoin(); setTimeout(() => { this.setBars(); this.bump('[data-wallet]'); this.renderLive(); }, 600); }
      };
    }
  }
  collect(city, k) {
    const b = this.cs(city.id).biz[k]; if (!b.lv) return 0; const got = this.takePending(city, k);
    this.save.wallet += got; if (got > 0) this.save.meta.collected1 = true; this.persist(); return got;
  }
  // a VIP guest shows up at one of your businesses now and then: one tap, one hour of income
  maybeVip() {
    const c = this.city(), cs = this.cs(c.id), m = this.save.meta;
    const owned = BIZ_ORDER.filter((k) => cs.biz[k].lv && !cs.biz[k].bld);
    if (this.vip && this.vip.city !== c.id) this.vip = null;
    if (this.vip || !owned.length || Date.now() - (m.vipT || 0) < 3 * HOUR) return;
    if (Math.random() < 0.5) { m.vipT = Date.now() - 2 * HOUR; this.persist(); return; }
    this.vip = { city: c.id, k: owned[Math.floor(Math.random() * owned.length)] };
  }
  claimVip(el) {
    const c = this.city(), k = this.vip.k, st = this.step(c), amt = Math.max(st, Math.round(this.rate(c, k, this.cs(c.id).biz[k].lv) / st) * st);
    this.vip = null; this.save.meta.vipT = Date.now(); this.save.wallet += amt; this.persist();
    this.flyCoins(el); this.toast(`⭐ אורח VIP! +${fmt(amt)} ${COIN}`);
    setTimeout(() => { this.setBars(); this.bump('[data-wallet]'); this.renderLive(); }, 600);
  }

  // ---------- building ----------
  startBuild(k) {
    const c = this.city(), b = this.cs(c.id).biz[k], nx = b.lv + 1; if (nx > 4 || b.bld) return;
    const cost = this.cost(c, k, nx); if (this.save.wallet < cost) return;
    if (this.crewsBusy()) { this.toast('כל צוותי הבנייה עסוקים'); return; }
    if (b.lv) { this.save.wallet += this.takePending(c, k); } // bank what was waiting
    this.save.wallet -= cost; b.bld = { to: nx, end: Date.now() + this.buildMs(k, nx), cost };
    this.persist(); this.sound.click(); track.biz();
    this.closeSheet(); this.setBars(); this.renderLive();
    this.toast(`הבנייה התחילה · ${tfmt(this.buildMs(k, nx))}`);
  }
  finishBuild(c, k) {
    const b = this.cs(c.id).biz[k]; if (!b.bld) return;
    const to = b.bld.to, cost = b.bld.cost || this.cost(c, k, to);
    if (b.lv) this.save.wallet += this.takePending(c, k);
    b.lv = to; b.t = Date.now(); delete b.bld; this.persist();
    if (this.screen === 'city' && this.city().id === c.id) { this.popK = k; this.renderLive(); setTimeout(() => { this.popK = null; }, 900); this.toast(`✨ ${this.bizName(c, k, to)} מוכן!`); }
    this.sound.stageUp && this.sound.stageUp();
    this.addXp(BUILD_XP(cost));
    this.checkGoals(c);
  }
  skipBuild(k) {
    const c = this.city(), b = this.cs(c.id).biz[k]; if (!b.bld) return;
    const need = SKIP_STARS(b.bld.end - Date.now()), m = this.save.meta;
    if (m.stars < need) return;
    m.stars -= need; this.closeSheet(); this.finishBuild(c, k); this.setBars();
  }

  // ---------- sheets ----------
  openSheet(html, bind, scroll = false) { if (!/class="shx/.test(html)) html = `<button class="shx shx-a" aria-label="סגור"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 6l12 12M18 6L6 18" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/></svg></button>` + html; $('sheet').innerHTML = html; { const x = $('sheet').querySelector('.shx-a'); if (x) x.onclick = () => { this.sound.click(); this.closeSheet(); }; } $('sheet').classList.toggle('scrolly', !!scroll); $('sheet').scrollTop = 0; $('sheet').classList.add('on'); $('sheetBg').classList.add('on'); bind && bind(); }
  sheetOpen() { return $('sheet') && $('sheet').classList.contains('on'); }
  // end card: who rides next (a new random passenger), tap to swipe through them and go
  fillNextRider(el, rb) {
    if (!el) return; this._nextEl = el;
    if (this.obStage() === 0) { el.innerHTML = ''; return; }
    const r = this.rider();
    el.innerHTML = `<button class="onext" aria-label="החלפת נוסע">${riderFace(r, 'fm')}<span class="ont"><small>הנוסע הבא</small><b>${r.name}</b></span><span class="onc">החלף נוסע</span></button>`;
    const open = () => { this.sound.click(); this.openBrief(); };
    el.querySelector('.onext').onclick = open;
    if (rb) rb.onclick = open;
  }
  closeSheet() { $('sheet') && $('sheet').classList.remove('on'); $('sheetBg') && $('sheetBg').classList.remove('on'); clearInterval(this.sheetTick); if (this._nextEl && this._nextEl.isConnected && this._nextEl.offsetParent) this.fillNextRider(this._nextEl); }
  openBiz(k) {
    const c = this.city(), b = this.cs(c.id).biz[k], lv = b.lv, nx = lv + 1;
    if (b.bld) { // under construction: wait or pay stars (the sheet is built once, then only its numbers update)
      const tot = this.buildMs(k, b.bld.to);
      this.openSheet(`${c.sprites ? '<img class="sprbig" src="assets/biz_bld.webp" alt="">' : '<div class="em">🏗️</div>'}<h3>בונים: ${this.bizName(c, k, b.bld.to)}</h3>
        <div class="bar"><i id="sBar"></i></div><p class="line">נשאר <b id="sLeft"></b></p>
        <button class="big" id="bSkip">סיים עכשיו · <span id="sNeed"></span> ${STAR}</button><p class="small" id="sWarn"></p>
        <button class="alt" id="bWait">אחכה</button>`, () => { $('bSkip').onclick = () => this.skipBuild(k); $('bWait').onclick = () => this.closeSheet(); });
      const upd = () => {
        const left = b.bld ? b.bld.end - Date.now() : 0; if (!b.bld || left <= 0) { this.closeSheet(); return; }
        const need = SKIP_STARS(left);
        $('sBar').style.width = (1 - left / tot) * 100 + '%'; $('sLeft').textContent = tfmt(left); $('sNeed').textContent = need;
        $('bSkip').disabled = this.save.meta.stars < need;
        const nx = this.nextTravel();
        if (nx) { const after = this.save.meta.stars - need; $('sWarn').innerHTML = after < nx.travel.stars ? `⚠️ אחרי זה יישארו לך ${Math.max(0, after)} ${STAR}. לטיסה ל${nx.name} צריך ${nx.travel.stars}` : ''; }
      };
      upd(); clearInterval(this.sheetTick); this.sheetTick = setInterval(upd, 1000);
      return;
    }
    const cost = nx <= 4 ? this.cost(c, k, nx) : 0, can = nx <= 4 && this.save.wallet >= cost;
    const p = this.pending(c, k), cap = this.rate(c, k, lv) * CAP_H, busy = this.crewsBusy(), crewCost = CREW_COST[this.crews()];
    const body = lv
      ? `<p class="line small" style="margin:2px 6px 6px">${story(c, k, lv)}</p>
         <p class="line">מכניס <b>${fmt(this.rate(c, k, lv))} ฿</b> לשעה</p>
         <div class="bar"><i style="width:${cap ? Math.min(100, (p / cap) * 100) : 0}%"></i></div><p class="small">בקופה ${fmt(p)} מתוך ${fmt(cap)} ฿</p>
`
      : `<p class="line small" style="margin:2px 6px 6px">${story(c, k, 1)}</p><p class="line">יכניס <b>${fmt(this.rate(c, k, 1))} ฿</b> לשעה, גם כשלא משחקים</p>`;
    const next = nx <= 4 ? `<p class="small">זמן בנייה ${tfmt(this.buildMs(k, nx))} · ${BUILD_XP(cost)} XP</p>` : '';
    const btn = nx <= 4
      ? `<button class="big" id="bBuy" ${can && !busy ? '' : 'disabled'}>${lv ? 'שדרוג ל' + this.bizName(c, k, nx) : 'בנייה'} · ${COIN}${fmt(cost)}</button>
         ${busy ? `<p class="small">${this.crews() > 1 ? `כל ${this.crews()} צוותי הבנייה עסוקים` : 'צוות הבנייה עסוק בעסק אחר'}</p>${crewCost ? `<button class="alt" id="bCrew" ${this.save.meta.stars >= crewCost ? '' : 'disabled'}>צוות בנייה נוסף · ${crewCost} ${STAR}</button><p class="small">צוות נוסף נשאר שלך לתמיד ובונה במקביל${this.save.meta.stars >= crewCost ? '' : ` · חסרים ${crewCost - this.save.meta.stars} ${STAR}`}</p>` : ''}` : can ? '' : `<p class="small">חסרים ${fmt(cost - this.save.wallet)} ฿</p>`}`
      : '<p class="line"><b>רמה מקסימלית!</b></p>';
    const head = c.sprites ? `<img class="sprbig" src="${this.spr(c, k, Math.max(1, lv))}" alt="">` : `<div class="em">${this.bizIcon(c, k)}</div>`;
    const prev = lv && nx <= 4 ? `<div class="nextbox">${c.sprites ? `<img src="${this.spr(c, k, nx)}" alt="">` : ''}<div><b>ברמה הבאה: ${this.bizName(c, k, nx)}</b><span>${story(c, k, nx)}</span><em>${fmt(this.rate(c, k, nx))} ฿ לשעה</em></div></div>` : '';
    this.openSheet(`${head}<h3>${this.bizName(c, k, Math.max(1, lv))}</h3>${body}${prev}${next}${btn}`, () => {
      const bb = $('bBuy'); if (bb) bb.onclick = () => this.startBuild(k);
      const bc = $('bCrew'); if (bc) bc.onclick = () => { this.closeSheet(); this.buyCrew(k); };
    });
  }
  openGoals() {
    const c = this.city(), cs = this.cs(c.id);
    const rows = GOAL_ORDER.map((i) => [GOALS[i], i]).map(([g, i]) => `<div class="req"><span>${cs.goal[i] ? '✅' : g.icon} ${g.txt(c)}</span><b class="${cs.goal[i] ? 'ok' : ''}">${cs.goal[i] ? 'הושלם' : i === 3 ? `${this.ridersDone(c)}/${RIDERS.length}` : `+${g.stars} ${STAR} · ${g.xp} XP`}</b></div>`).join('');
    this.openSheet(`<div class="em">🎯</div><h3>משימות ב${c.name}</h3>${rows}<p class="small">כל משימה נותנת כוכבים ו־XP פעם אחת</p><button class="alt" id="gClose">סגור</button>`, () => { $('gClose').onclick = () => this.closeSheet(); });
  }
  // a picture of the last ride to send to friends (WhatsApp / Facebook), with a link to the game
  async share(g) {
    const c = this.city(), W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d'), F = "'Rubik',Arial,sans-serif";
    const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b2a6b'); bg.addColorStop(1, '#0b6f88'); x.fillStyle = bg; x.fillRect(0, 0, W, H);
    try { const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'assets/story3.webp'; }); x.globalAlpha = 0.35; x.drawImage(im, 0, 0, W, W * im.height / im.width); x.globalAlpha = 1; } catch (e) {}
    const shade = x.createLinearGradient(0, 300, 0, H); shade.addColorStop(0, 'rgba(11,42,107,0)'); shade.addColorStop(0.5, 'rgba(11,42,107,.92)'); x.fillStyle = shade; x.fillRect(0, 0, W, H);
    x.textAlign = 'center'; x.direction = 'rtl';
    try { const lg = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'assets/logo.webp'; }); const lw = 380; x.drawImage(lg, (W - lw) / 2, 18, lw, lw * lg.height / lg.width); }
    catch (e) { x.fillStyle = '#ffc928'; x.font = `900 110px ${F}`; x.fillText('SIAM RUSH', W / 2, 200); }
    x.fillStyle = '#fff'; x.font = `700 44px ${F}`; x.fillText(`${c.name} · ${this.onWater() ? SEA[c.id].name : c.street}`, W / 2, 452);
    const HEAD = { gold: 'תפסתי את כרטיס הזהב!', record: 'שיא אישי חדש!', perfect: 'נסיעה מושלמת!', finish: 'סיימתי את המסלול!', ride: 'יצאתי לנסיעה' };
    x.fillStyle = '#ffc928'; x.font = `800 82px ${F}`; x.fillText(HEAD[g.achv] || HEAD.ride, W / 2, 560);
    x.fillStyle = '#fff'; x.font = `800 120px ${F}`; x.fillText(`${fmt(g.earnings)} ฿`, W / 2, 720);
    const stats = [[`${Math.min(100, Math.round((g.dist / g.stageLen) * 100))}%`, 'מסלול'], [`x${g.maxMult || 1}`, 'מכפיל'], [`${g.hitsTaken || 0}`, 'התנגשויות']];
    stats.forEach(([v, l], i) => { const cx = W / 2 + (1 - i) * 300; x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(cx - 130, 790, 260, 190); x.fillStyle = '#ffc928'; x.font = `800 84px ${F}`; x.fillText(v, cx, 900); x.fillStyle = '#bfe7fb'; x.font = `600 40px ${F}`; x.fillText(l, cx, 955); });
    x.fillStyle = '#fff'; x.font = `700 60px ${F}`; x.fillText('חושבים שאתם יכולים יותר?', W / 2, 1090);
    x.fillStyle = '#fff'; x.font = `600 34px ${F}`; x.fillText('שחקו בחינם: ' + GAME_URL.replace('https://', ''), W / 2, 1190);
    x.fillStyle = '#bfe7fb'; x.font = `600 36px ${F}`; x.fillText('Powered by SIAM TOURS', W / 2, 1265);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const file = new File([blob], 'siam-rush.png', { type: 'image/png' });
    const text = `הרווחתי ${fmt(g.earnings)} ฿ בנסיעה אחת ב־SIAM RUSH! חושבים שאתם יכולים יותר? ${GAME_URL}`;
    // inside Claude the page saves through the downloads capability (on iPhone this opens the share sheet); a plain browser uses Web Share
    try {
      const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
      if (dl) { await dl.save({ filename: 'siam-rush.png', data: blob }); this.toast('📤 שלח את התמונה לחברים'); return; }
    } catch (e) { if (e && e.code === 'declined') return; }
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    this.toast('לא ניתן לשתף מכאן · צלם מסך ושלח');
  }
  nextTravel() { const m = this.save.meta; return CITIES.find((c) => c.travel && !m.reveal.includes(c.id)); }
  openLevel() {
    const m = this.save.meta, nx = CITIES.find((c) => c.level > m.lvl);
    let tm = false; try { tm = localStorage.getItem('tl_test') === '1'; } catch (e) {}
    const avs = Object.keys(AVATARS);
    this.openSheet(`<button class="shx" id="lX" aria-label="סגור"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 6l12 12M18 6L6 18" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/></svg></button><div class="profhead"><span class="pav big"><img src="assets/${AVATARS[m.avatar] ? m.avatar : 'av_t0'}.webp" alt=""></span><b class="plv" id="lEm">${m.lvl}</b></div>
      <label class="pnlab" for="pName">✏️ השם שלך · הקש כדי לשנות</label>
      <div class="pnamebox"><span class="pnin"><input id="pName" maxlength="14" value="${(m.pname || 'המטייל').replace(/"/g, '')}" placeholder="הקלד את השם שלך" aria-label="השם שלך"><i class="pnpen">✏️</i></span><button class="big pnsave" id="pSave">שמור</button></div>
      <p class="pnlab">🖼️ בחר תמונה</p>
      ${avs.length > 1 ? `<div class="avgrid">${avs.map((k) => `<button class="avpick${k === (AVATARS[m.avatar] ? m.avatar : 'av_t0') ? ' on' : ''}" data-av="${k}"><img src="assets/${k}.webp" alt="${AVATARS[k]}"></button>`).join('')}</div>` : ''}
      <h3>רמה ${m.lvl}</h3>
      <div class="bar"><i style="width:${(m.xp / xpFor(m.lvl)) * 100}%"></i></div><p class="small">${fmt(m.xp)} / ${fmt(xpFor(m.lvl))} XP</p>
      <p class="line">מקבלים XP מנסיעות, מבנייה ומשימות</p>
      ${nx ? `<p class="small">${nx.name} נפתחת ברמה ${nx.level}</p>` : ''}
      <button class="alt" id="lSet">⚙️ הגדרות ועזרה</button>
      `, () => {
      $('lSet').onclick = () => { this.sound.click(); this.openSettings(); };
      $('lX').onclick = () => { this.sound.click(); this.closeSheet(); };
      $('pSave').onclick = () => { const v = $('pName').value.replace(/\s+/g, ' ').trim().slice(0, 14); m.pname = v || 'המטייל'; $('pName').blur(); this.persist(); this.setBars(); this.sound.click(); this.closeSheet(); this.toast('השם נשמר'); };
      for (const ev of ['keydown', 'keyup', 'keypress']) $('pName').addEventListener(ev, (e) => e.stopPropagation());
      $('pName').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('pSave').click(); } };
      for (const b of document.querySelectorAll('.avpick')) b.onclick = () => { m.avatar = b.dataset.av; this.persist(); this.setBars(); this.sound.click(); this.openLevel(); };
    }, true);
  }
  // settings and help: the agent's tour, the opening story, questions and answers, and (hidden) test tools
  openSettings() {
    const m = this.save.meta;
    let tm = false; try { tm = localStorage.getItem('tl_test') === '1'; } catch (e) {}
    const faq = [
      ['איך מרוויחים כסף?', 'יוצאים לנסיעות בכביש או במים, אוספים מטבעות ומשלימים את המשימה של הנוסע בשביל טיפ. עסקים שקונים מרוויחים בשבילך גם כשאתה לא משחק.'],
      ['מה עושים עם הכסף?', 'קונים עסקים בעיר ומשדרגים אותם עד רמה 4. כל עסק מכניס כסף כל הזמן, עד 6 שעות, אז כדאי לחזור ולאסוף.'],
      ['למה צריך כוכבים?', 'כוכבים מקבלים על נסיעות טובות ומשימות. בעזרתם מקצרים בנייה ומשלמים על הטיסה ליעד הבא.'],
      ['איך פותחים יעד חדש?', 'במפת תאילנד מקישים על יעד מעורפל ורואים מה צריך: רמה מסוימת, כרטיס בבאט וכוכבים.'],
      ['איך נפתח מסלול המים?', 'בכל יעד מתחילים בכביש. אחרי כמה נסיעות בכביש נפתח גם מסלול המים, עם כלי שייט ומכשולים משלו.'],
      ['מה זה הנוסעים?', 'לכל נוסע יש בקשה משלו, ואם עומדים בה מקבלים טיפ גדול. מי שמרצה את כל הנוסעים ביעד משלים משימה.'],
      ['ההתקדמות שלי נשמרת?', 'כן, הכול נשמר אוטומטית במכשיר הזה, ושינויים במשחק מתעדכנים לבד.'],
    ];
    this.openSheet(`<div class="em" id="sEm">⚙️</div><h3>הגדרות ועזרה</h3>
      <button class="alt sett" id="lTour"><span class="sti"><img src="assets/agent.webp" alt=""></span><span class="stx"><b>סיור עם הסוכן של <img class="stl" src="assets/st_logo_n.webp" alt="SIAM TOURS"></b><small>הסוכן עובר איתך שוב על כל חלקי המסך ומסביר מה כל דבר עושה</small></span></button>
      <button class="alt sett" id="lStory"><span class="sti big">🎬</span><span class="stx"><b>לצפות שוב בסיפור הפתיחה</b><small>איך הכול התחיל: המזוודות שנעלמו בבנגקוק</small></span></button>
      <button class="alt sett" id="lSnd"><span class="sti big">${this.save.muted ? '🔇' : '🔊'}</span><span class="stx"><b>${this.save.muted ? 'הצליל כבוי' : 'הצליל פועל'}</b><small>הקש כדי ${this.save.muted ? 'להפעיל' : 'לכבות'} מוזיקה וצלילים</small></span></button>
      <h3 class="fqh">שאלות ותשובות</h3>
      <div class="faq">${faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>
      <button class="alt" id="lTools" style="display:${tm ? 'flex' : 'none'}">🧪 כלי בדיקה</button><div id="lTest" style="display:none"><button class="alt" id="lStats">📊 נתוני המשחק במכשיר הזה</button><button class="alt" id="lCnx">🧪 מצב בדיקה: סיימתי את בנגקוק</button>
      <button class="alt" id="lHkt">🧪 מצב בדיקה: סיימתי את צ׳אנג מאי</button>
      <button class="alt" id="lUsm">🧪 מצב בדיקה: סיימתי את פוקט</button>
      <button class="alt" id="lKpg">🧪 מצב בדיקה: סיימתי את קוסמוי</button>
      <button class="alt" id="lPty">🧪 מצב בדיקה: סיימתי את קופנגן</button>
      <button class="alt" id="lBoss">🧪 מצב יוצר: 50 מיליון ฿ ורמה 40</button>
      <button class="alt" id="lFull">🧪 מצב בדיקה: השלם את העיר הנוכחית ל־100%</button></div>
      <button class="alt" id="lNew" style="border-color:#d43a5a;color:#d43a5a;box-shadow:0 4px 0 #d43a5a">משחק חדש מההתחלה</button>
      <button class="alt" id="lBack">חזרה לפרופיל</button><p class="small" style="margin:10px 0 0;opacity:.6">גרסה 12.12 · 18:00</p>`, () => {
      $('lBack').onclick = () => { this.sound.click(); this.openLevel(); };
      $('lSnd').onclick = () => { this.save.muted = !this.save.muted; this.persist(); this.sound.setMuted && this.sound.setMuted(this.save.muted); this.sound.click(); this.openSettings(); };
      for (const d of document.querySelectorAll('.faq details')) d.addEventListener('toggle', () => { if (d.open) { this.sound.click(); for (const o of document.querySelectorAll('.faq details')) if (o !== d) o.open = false; } });
      // test mode is hidden from players: five taps on the medal show or hide the test buttons (remembered on this device)
      let taps = 0; $('sEm').onclick = () => { if (++taps < 5) return; taps = 0; const on = $('lTools').style.display === 'none'; $('lTools').style.display = on ? 'flex' : 'none'; $('lTest').style.display = 'none'; try { localStorage.setItem('tl_test', on ? '1' : '0'); } catch (e) {} this.toast(on ? '🧪 מצב בדיקה פעיל' : 'מצב בדיקה כבוי', 1400); };
      $('lTools').onclick = () => { const o = $('lTest').style.display === 'none'; $('lTest').style.display = o ? 'contents' : 'none'; this.sound.click(); };
      $('lStats').onclick = () => {
        const a = summary(), q = Object.entries(a.quitAt).sort((x, y) => y[1] - x[1])[0];
        const row = (k, v) => `<div class="req"><span>${k}</span><b>${v}</b></div>`;
        this.openSheet(`<div class="em">📊</div><h3>נתוני משחק</h3>
          ${row('ימים ששיחק', a.daysPlayed)}${row('כניסות למשחק', a.sessions)}${row('נסיעות', `${a.rides} (כביש ${a.street} · מים ${a.sea})`)}
          ${row('נסיעות שהגיעו לסוף', a.rides ? Math.round((a.finished / a.rides) * 100) + '%' : '—')}${row('עסקים ושדרוגים שנקנו', a.biz)}
          ${row('ערים שנפתחו', a.cities.length)}${row('איפה הכי הרבה נפסלים', q ? `${q[0] * 10}%–${q[0] * 10 + 10}% מהמסלול` : '—')}
          ${row('שחקן מאז', new Date(a.first).toLocaleDateString('he-IL'))}
          <button class="alt" id="sClose">סגור</button>`, () => { $('sClose').onclick = () => this.closeSheet(); });
      };
      $('lStory').onclick = () => { this.closeSheet(); this.welcome(); };
      $('lTour').onclick = () => { this.closeSheet(); if (this.screen === 'world') { m.city = m.city || 'bkk'; this.persist(); this.showCity(); setTimeout(() => this.maybeTour(true), 400); } else this.maybeTour(true); };
      // testing only (remove before launch): jump to 'Bangkok finished, flown to Chiang Mai'
      $('lBoss').onclick = () => { this.closeSheet(); this.creatorBoost(); };
      $('lCnx').onclick = () => {
        const b = $('lCnx');
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'לדלג לצ׳אנג מאי? לחץ שוב לאישור'; return; }
        const bk = this.cs('bkk'), now = Date.now();
        for (const k of BIZ_ORDER) bk.biz[k] = { lv: 4, t: now };
        bk.goal = bk.goal.map(() => true);
        m.lvl = Math.max(m.lvl, 8); m.xp = 0; m.stars = Math.max(m.stars, 40);
        this.save.wallet = Math.max(this.save.wallet, 120000); this.save.runs = Math.max(this.save.runs, 10);
        if (!m.reveal.includes('cnx')) m.reveal.push('cnx');
        m.city = 'cnx'; m.cta = m.cta || {}; m.cta.cnx = 1; this.persist();
        this.closeSheet(); this.showCity(); this.toast('✈️ ברוך הבא לצ׳אנג מאי', 2200);
      };
      $('lHkt').onclick = () => {
        const b = $('lHkt');
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'לדלג לפוקט? לחץ שוב לאישור'; return; }
        const now = Date.now();
        for (const id of ['bkk', 'cnx']) { const cs = this.cs(id); for (const k of BIZ_ORDER) cs.biz[k] = { lv: 4, t: now }; cs.goal = cs.goal.map(() => true); }
        m.lvl = Math.max(m.lvl, 14); m.xp = 0; m.stars = Math.max(m.stars, 60);
        this.save.wallet = Math.max(this.save.wallet, 250000); this.save.runs = Math.max(this.save.runs, 20);
        for (const id of ['cnx', 'hkt']) if (!m.reveal.includes(id)) m.reveal.push(id);
        m.city = 'hkt'; m.cta = m.cta || {}; m.cta.cnx = 1; m.cta.hkt = 1; this.persist();
        this.closeSheet(); this.showCity(); this.toast('✈️ ברוך הבא לפוקט', 2200);
      };
      $('lUsm').onclick = () => {
        const b = $('lUsm');
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'לדלג לקוסמוי? לחץ שוב לאישור'; return; }
        const now = Date.now();
        for (const id of ['bkk', 'cnx', 'hkt']) { const cs = this.cs(id); for (const k of BIZ_ORDER) cs.biz[k] = { lv: 4, t: now }; cs.goal = cs.goal.map(() => true); }
        m.lvl = Math.max(m.lvl, 20); m.xp = 0; m.stars = Math.max(m.stars, 80);
        this.save.wallet = Math.max(this.save.wallet, 1500000); this.save.runs = Math.max(this.save.runs, 30);
        m.visit = m.visit || {}; for (const id of ['cnx', 'hkt', 'usm']) { if (!m.reveal.includes(id)) m.reveal.push(id); if (!m.visit[id]) m.visit[id] = now; }
        m.city = 'usm'; m.cta = m.cta || {}; m.cta.cnx = 1; m.cta.hkt = 1; m.cta.usm = 1; this.persist();
        this.closeSheet(); this.showCity(); this.toast('✈️ ברוך הבא לקוסמוי', 2200);
      };
      $('lKpg').onclick = () => {
        const b = $('lKpg');
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'לדלג לקופנגן? לחץ שוב לאישור'; return; }
        const now = Date.now();
        for (const id of ['bkk', 'cnx', 'hkt', 'usm']) { const cs = this.cs(id); for (const k of BIZ_ORDER) cs.biz[k] = { lv: 4, t: now }; cs.goal = cs.goal.map(() => true); }
        m.lvl = Math.max(m.lvl, 26); m.xp = 0; m.stars = Math.max(m.stars, 100);
        this.save.wallet = Math.max(this.save.wallet, 4000000); this.save.runs = Math.max(this.save.runs, 40);
        m.visit = m.visit || {}; for (const id of ['cnx', 'hkt', 'usm', 'kpg']) { if (!m.reveal.includes(id)) m.reveal.push(id); if (!m.visit[id]) m.visit[id] = now; }
        m.city = 'kpg'; m.cta = m.cta || {}; for (const id of ['cnx', 'hkt', 'usm', 'kpg']) m.cta[id] = 1; this.persist();
        this.closeSheet(); this.showCity(); this.toast('⛴️ ברוך הבא לקופנגן', 2200);
      };
      $('lPty').onclick = () => {
        const b = $('lPty');
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'לדלג לפאטיה? לחץ שוב לאישור'; return; }
        const now = Date.now();
        for (const id of ['bkk', 'cnx', 'hkt', 'usm', 'kpg']) { const cs = this.cs(id); for (const k of BIZ_ORDER) cs.biz[k] = { lv: 4, t: now }; cs.goal = cs.goal.map(() => true); }
        m.lvl = Math.max(m.lvl, 32); m.xp = 0; m.stars = Math.max(m.stars, 120);
        this.save.wallet = Math.max(this.save.wallet, 8000000); this.save.runs = Math.max(this.save.runs, 50);
        m.visit = m.visit || {}; for (const id of ['cnx', 'hkt', 'usm', 'kpg', 'pty']) { if (!m.reveal.includes(id)) m.reveal.push(id); if (!m.visit[id]) m.visit[id] = now; }
        m.city = 'pty'; m.cta = m.cta || {}; for (const id of ['cnx', 'hkt', 'usm', 'kpg', 'pty']) m.cta[id] = 1; this.persist();
        this.closeSheet(); this.showCity(); this.toast('✈️ ברוך הבא לפאטיה', 2200);
      };
      $('lFull').onclick = () => {
        const c = this.city(), cs = this.cs(c.id), now = Date.now();
        for (const k of BIZ_ORDER) cs.biz[k] = { lv: 4, t: now }; cs.goal = cs.goal.map(() => true); for (const r of RIDERS) cs.rd[r.id] = 1; cs.full = 0; this.persist();
        this.closeSheet(); this.showCity();
      };
      $('lNew').onclick = () => {
        const b = $('lNew');
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'בטוח? כל ההתקדמות תימחק. לחץ שוב'; return; }
        try { localStorage.removeItem('thaiLife.v1'); } catch (e) {}
        try { window.__resetting = true; window.renderer && window.renderer.dispose(); window.renderer && window.renderer.forceContextLoss(); } catch (e) {} // hand the phone's graphics memory back before the reload
        setTimeout(() => location.reload(), 150);
      };
    }, true);
  }
  openUpgrades() {
    const m = this.save.meta;
    const rows = UPGRADES.map((u) => {
      const l = this.upLevel(u.id), mx = upMax(u), locked = m.lvl < u.lvl, cost = l < mx ? u.cost[l] : 0;
      const pips = Array.from({ length: mx }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('');
      const now = l > 0 ? u.txt(u.val[l]) : '';
      const next = l < mx ? `הבא: ${u.txt(u.val[l + 1])}` : 'שדרוג מלא';
      const btn = locked ? `<span class="ulock"><i class="ic ic-lock"></i>רמה ${u.lvl}</span>`
        : l < mx ? `<button class="ubuy" data-u="${u.id}" ${this.save.wallet >= cost ? '' : 'disabled'}>${COIN}<bdi dir="ltr">${fmt(cost)}</bdi></button>` : '<span class="umax">מקסימום</span>';
      return `<div class="ucard${locked ? ' locked' : ''}" style="--c1:${u.c[0]};--c2:${u.c[1]}"><span class="uic"><i class="ic ic-${u.ic}"></i></span>
        <span class="utx"><b>${u.name}</b><small>${locked || !l ? u.desc : `עכשיו: ${now}`}</small>${locked ? '' : `<small class="unx">${next}</small>`}<span class="upips">${pips}</span></span>${btn}</div>`;
    }).join('');
    this.openSheet(`<button class="shx" id="uX" aria-label="סגור"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 6l12 12M18 6L6 18" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/></svg></button>
      <h3>שדרוגי מסע</h3><p class="small" style="margin:2px 0 10px">שדרג את היכולות שלך וצא לדרך</p>${rows}<button class="alt" id="uClose" style="margin-top:12px">סגור</button>`, () => {
      $('uClose').onclick = () => this.closeSheet();
      $('uX').onclick = () => { this.sound.click(); this.closeSheet(); };
      for (const b of $('sheet').querySelectorAll('[data-u]')) b.onclick = () => {
        const u = UPGRADES.find((x) => x.id === b.dataset.u), l = this.upLevel(u.id);
        if (l >= upMax(u) || m.lvl < u.lvl || this.save.wallet < u.cost[l]) return;
        const top = $('sheet').scrollTop;
        this.save.wallet -= u.cost[l]; m.up[u.id] = l + 1; this.persist();
        this.sound.stageUp && this.sound.stageUp(); this.setBars(); this.renderLive(); this.openUpgrades();
        $('sheet').scrollTop = top;
        this.toast(`${u.name}: ${u.txt(u.val[l + 1])}`, 1800);
      };
    });
  }
  // the closest thing within reach, for the game-over card: "you're almost there, one more ride"
  // (business you can now afford or nearly afford, the next trip, the next level, the last passengers) - existing numbers only
  nearGoal() {
    const c = this.city(), cs = this.cs(c.id), m = this.save.meta, w = this.save.wallet, out = [];
    const nx = CITIES[CITIES.indexOf(c) + 1], cut = (v) => Math.max(0, Math.min(1, v));
    for (const k of BIZ_ORDER) {
      const b = cs.biz[k]; if (b.lv >= 4 || b.bld) continue;
      const cost = this.cost(c, k, b.lv + 1), name = this.bizName(c, k, b.lv + 1) || this.bizName(c, k, 1), ic = this.bizIcon(c, k);
      if (w >= cost) out.push({ p: 2, ready: true, icon: ic, head: 'יש לך מספיק כסף!', txt: b.lv ? `לשדרג ל${name}` : `לפתוח ${name}`, frac: 1, act: { biz: k }, cta: b.lv ? 'לשדרוג' : 'לקנייה' });
      else out.push({ p: cut(w / cost), icon: ic, head: 'אתה ממש קרוב!', txt: `חסרים לך רק ${fmt(cost - w)} ฿ ${b.lv ? 'לשדרוג ל' : 'ל'}${name}`, frac: cut(w / cost) });
    }
    if (nx && !m.reveal.includes(nx.id) && nx.travel) {
      const t = nx.travel, need = [];
      if (m.lvl < nx.level) need.push(`רמה ${nx.level}`);
      if (w < t.baht) need.push(`${fmt(t.baht - w)} ฿`);
      if (m.stars < t.stars) need.push(`${t.stars - m.stars} ${STAR}`);
      const fr = Math.min(m.lvl >= nx.level ? 1 : (m.lvl - 1 + m.xp / xpFor(m.lvl)) / (nx.level - 1), cut(w / t.baht), cut(m.stars / t.stars));
      if (!need.length) out.push({ p: 3, ready: true, icon: t.icon, head: `אפשר לטוס ל${nx.name}!`, txt: 'כל הדרישות מוכנות, היעד הבא מחכה לך במפה', frac: 1, act: { world: true }, cta: 'למפה' });
      else out.push({ p: fr + 0.05, icon: t.icon, head: `${nx.name} מתקרבת!`, txt: `חסרים לך ${need.join(' · ')}`, frac: fr });
    }
    const xl = xpFor(m.lvl) - m.xp, xf = cut(m.xp / xpFor(m.lvl));
    // (no XP line here: on the end card it was a number nobody could read)
    const rd = this.ridersDone(c);
    if (rd >= RIDERS.length - 3 && rd < RIDERS.length) out.push({ p: rd / RIDERS.length, icon: '🧑‍🤝‍🧑', head: `כמעט סיימת את ${c.name}!`, txt: `עוד ${RIDERS.length - rd} ${RIDERS.length - rd === 1 ? 'נוסע מרוצה' : 'נוסעים מרוצים'} להשלמת העיר`, frac: rd / RIDERS.length });
    out.sort((a, b) => b.p - a.p);
    return out[0] || null;
  }
  // shown on the game-over card
  overSummary() {
    const c = this.city(), cs = this.cs(c.id), i = nextGoal(cs), m = this.save.meta;
    const nx = CITIES.find((x) => x.level > m.lvl);
    return { veh: c.veh || '🛺', city: c.name, next: i >= 0 ? `המשימה הבאה: ${GOALS[i].txt(c)}` : '' };
  }
}
