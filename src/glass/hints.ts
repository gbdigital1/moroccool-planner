// Instant, on-device reading of the sentence while the traveller types. Gemini does the real reading on submit.
export type City = "marrakech" | "fes" | "casablanca" | "rabat" | "tanger" | "agadir" | "meknes" | "essaouira";
export const CITIES: { id: City; label: string; focus: [number, number]; re: string }[] = [
  { id: "marrakech", label: "Marrakech", focus: [0.68, 0.4], re: "marr?ak[ei](?:ch|sh|sch)|marraquech|مراكش|马拉喀什" },
  { id: "fes", label: "Fes", focus: [0.5, 0.5], re: "f[eèé][sz]|فاس|非斯" },
  { id: "tanger", label: "Tangier", focus: [0.47, 0.5], re: "tanger|t[aá]nger|tangiers?|طنجة|丹吉尔" },
  { id: "essaouira", label: "Essaouira", focus: [0.35, 0.5], re: "essaouira|mogador|الصويرة|索维拉" },
  { id: "casablanca", label: "Casablanca", focus: [0.68, 0.5], re: "casablanca|الدار البيضاء|كازا|卡萨布兰卡" },
  { id: "rabat", label: "Rabat", focus: [0.33, 0.5], re: "rabat|الرباط|رباط|拉巴特" },
  { id: "agadir", label: "Agadir", focus: [0.6, 0.5], re: "agadir|أكادير|اكادير|阿加迪尔" },
  { id: "meknes", label: "Meknes", focus: [0.5, 0.5], re: "mekn[eèé]s|مكناس|梅克内斯" },
];
const NUM: Record<string, number> = { one: 1, un: 1, una: 1, two: 2, deux: 2, dos: 2, three: 3, trois: 3, tres: 3, four: 4, quatre: 4, cuatro: 4, five: 5, cinq: 5, cinco: 5, six: 6, seis: 6, seven: 7, sept: 7, siete: 7 };
const wrap = (re: string) => new RegExp(`(?<!\\p{L})(?:[فبل])?(${re})(?!\\p{L})`, "iu");
const DAYS = new RegExp(`(?<!\\p{L})(\\d{1,2}|${Object.keys(NUM).join("|")})(?:\\s+\\p{L}+)?\\s*(?:days?|nights?|jours?|nuits?|d[ií]as?|noches?|tage?|giorni|أيام|ايام|ليالي|يوم|天)(?!\\p{L})`, "iu");
const WEEKEND = /(?<!\p{L})(week-?\s?end|fin de semana|يومين)(?!\p{L})/iu;
const WISHES = [
  "pool|piscine|piscina|مسبح|بيسين", "hammam|حمام", "spa", "riad|رياض", "sea(?: view)?|vue mer|mer|mar|beach|plage|playa|البحر",
  "family|famille|familia|kids|children|enfants|niños|العائلة|الأولاد", "couple|honeymoon|romantic|romantique", "slow|calm|quiet|calme|tranquilo",
  "food|restaurants?|cuisine|gastronomie|comida|الماكلة", "medina|médina|old town|المدينة القديمة", "history|histoire|historia|museums?|musées?", "patio|garden|jardin|terrace|terrasse",
].map(wrap);

export const langOf = (s: string): "en" | "fr" | "ar" | "es" => /[\u0600-\u06ff]/.test(s) ? "ar"
  : /(?<!\p{L})(jours?|une?|avec|et|nuits?|séjour|week-end à|vue mer)(?!\p{L})/iu.test(s) ? "fr"
  : /(?<!\p{L})(días?|con|noches?|y|playa|una?)(?!\p{L})/iu.test(s) ? "es" : "en";

export function read(text: string) {
  const s = text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));
  const city = CITIES.map((c) => ({ c, m: wrap(c.re).exec(s) })).filter((x) => x.m).sort((x, y) => x.m!.index - y.m!.index)[0];
  const d = DAYS.exec(s), w = WEEKEND.exec(s);
  const days = d ? Number(d[1]) || NUM[d[1].toLowerCase()] : w ? 2 : null;
  const found = [
    ...(city ? [{ i: city.m!.index, t: city.m![1] }] : []),
    ...(d ? [{ i: d.index, t: d[0] }] : w ? [{ i: w.index, t: w[1] }] : []),
    ...WISHES.map((re) => re.exec(s)).filter((m) => m).map((m) => ({ i: m!.index, t: m![1] })),
  ].sort((x, y) => x.i - y.i);
  const words = found.map((f) => f.t.trim());
  return { city: city?.c.id ?? null, days, words: words.filter((x, i) => words.indexOf(x) === i).slice(0, 6) };
}
