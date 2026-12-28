// The words of the interface in the traveller's language. Words that belong to a plan come from the server.
import type { Lang } from "../../shared/plan";

const en = {
  tune: "Trip options", who: "Travelling", solo: "Solo", couple: "Couple", family: "Family", friends: "Friends", pace: "Pace", slow: "Slow", balanced: "Balanced", full: "Full",
  when: "First day", meals: "Meals", three: "Three meals", brunch: "Brunch and dinner", love: "You'd like", moroccan: "Moroccan food", history: "History", nature: "Gardens", pool: "Pool", hammam: "Hammam", sea: "Sea view", terrace: "Terraces", riad: "Riads", quiet: "Quiet",
  vegetarian: "Vegetarian", easy: "Less walking", clear: "Clear", close: "Close",
  listen: "Listen", pause: "Pause", play: "Play", route: "Directions", check: "Check today", late: "Running late", rain: "It's raining", tired: "I'm tired", more: "Add a stop", phrases: "Speak Darija",
  ask: "Ask about it", askAbout: (n: string) => `Tell me about ${n}. What should I not miss, and what should I know before going?`,
  checkAsk: (d: string) => `Check ${d} of my plan: opening hours, the weather, and anything closed or happening near these stops.`,
  web: "Checked on the web", noWeb: "Not checked on the web. Please confirm before you go.", yourPhoto: "Your photo", spoken: "Your question",
  share: "Share", send: "Send on WhatsApp", copy: "Copy link", copyPlan: "Copy the plan", copied: "Copied.", calendar: "Add to calendar", pickDate: "Choose the first day to add it to a calendar.",
  resume: "Your last trip:", open: "Open", satellite: "Satellite view", drawn: "Drawn map", noVoice: "This device has no voice for this language.", preparing: "Preparing the voice", hello: "Tap a phrase to hear it.",
};
export type Words = typeof en;
const fr: Words = {
  tune: "Options du voyage", who: "Vous voyagez", solo: "Seul(e)", couple: "En couple", family: "En famille", friends: "Entre amis", pace: "Rythme", slow: "Tranquille", balanced: "Équilibré", full: "Intense",
  when: "Premier jour", meals: "Repas", three: "Trois repas", brunch: "Brunch et dîner", love: "Vous aimeriez", moroccan: "Cuisine marocaine", history: "Histoire", nature: "Jardins", pool: "Piscine", hammam: "Hammam", sea: "Vue mer", terrace: "Terrasses", riad: "Riads", quiet: "Le calme",
  vegetarian: "Végétarien", easy: "Moins de marche", clear: "Effacer", close: "Fermer",
  listen: "Écouter", pause: "Pause", play: "Lire", route: "Itinéraire", check: "Vérifier ce jour", late: "En retard", rain: "Il pleut", tired: "Fatigué(e)", more: "Ajouter une étape", phrases: "Parler darija",
  ask: "En savoir plus", askAbout: (n) => `Parlez-moi de ${n}. Que faut-il voir, et que faut-il savoir avant d'y aller ?`,
  checkAsk: (d) => `Vérifiez ${d} de mon plan : horaires, météo, fermetures et événements près de ces étapes.`,
  web: "Vérifié sur le web", noWeb: "Non vérifié sur le web. Confirmez avant d'y aller.", yourPhoto: "Votre photo", spoken: "Votre question",
  share: "Partager", send: "Envoyer sur WhatsApp", copy: "Copier le lien", copyPlan: "Copier le plan", copied: "Copié.", calendar: "Ajouter au calendrier", pickDate: "Choisissez le premier jour pour l'ajouter au calendrier.",
  resume: "Votre dernier voyage :", open: "Ouvrir", satellite: "Vue satellite", drawn: "Carte dessinée", noVoice: "Cet appareil n'a pas de voix pour cette langue.", preparing: "Préparation de la voix", hello: "Touchez une phrase pour l'écouter.",
};
const ar: Words = {
  tune: "خيارات الرحلة", who: "المسافرون", solo: "وحدي", couple: "زوجان", family: "عائلة", friends: "أصدقاء", pace: "الإيقاع", slow: "هادئ", balanced: "متوازن", full: "مليء",
  when: "اليوم الأول", meals: "الوجبات", three: "ثلاث وجبات", brunch: "فطور متأخر وعشاء", love: "تفضّل", moroccan: "الأكل المغربي", history: "التاريخ", nature: "الحدائق", pool: "مسبح", hammam: "حمام", sea: "إطلالة على البحر", terrace: "الأسطح", riad: "الرياضات", quiet: "الهدوء",
  vegetarian: "نباتي", easy: "مشي أقل", clear: "مسح", close: "إغلاق",
  listen: "استمع", pause: "إيقاف", play: "تشغيل", route: "الاتجاهات", check: "تحقق من اليوم", late: "أنا متأخر", rain: "الجو ممطر", tired: "أنا متعب", more: "أضف محطة", phrases: "تكلم بالدارجة",
  ask: "اسأل عنه", askAbout: (n) => `حدثني عن ${n}. ما الذي لا يفوّت، وماذا يجب أن أعرف قبل الذهاب؟`,
  checkAsk: (d) => `تحقق من ${d} في خطتي: أوقات العمل والطقس وما هو مغلق أو ما يُقام قرب هذه المحطات.`,
  web: "تم التحقق على الويب", noWeb: "لم يتم التحقق على الويب. تأكد قبل الذهاب.", yourPhoto: "صورتك", spoken: "سؤالك",
  share: "مشاركة", send: "أرسل عبر واتساب", copy: "نسخ الرابط", copyPlan: "نسخ الخطة", copied: "تم النسخ.", calendar: "أضف إلى التقويم", pickDate: "اختر اليوم الأول لإضافته إلى التقويم.",
  resume: "رحلتك الأخيرة:", open: "فتح", satellite: "صور الأقمار الصناعية", drawn: "خريطة مرسومة", noVoice: "لا يوجد صوت لهذه اللغة على جهازك.", preparing: "تحضير الصوت", hello: "اضغط على عبارة لسماعها.",
};
const es: Words = {
  tune: "Opciones del viaje", who: "Viajas", solo: "Solo/a", couple: "En pareja", family: "En familia", friends: "Con amigos", pace: "Ritmo", slow: "Tranquilo", balanced: "Equilibrado", full: "Completo",
  when: "Primer día", meals: "Comidas", three: "Tres comidas", brunch: "Brunch y cena", love: "Te gustaría", moroccan: "Cocina marroquí", history: "Historia", nature: "Jardines", pool: "Piscina", hammam: "Hammam", sea: "Vistas al mar", terrace: "Terrazas", riad: "Riads", quiet: "La calma",
  vegetarian: "Vegetariano", easy: "Caminar menos", clear: "Borrar", close: "Cerrar",
  listen: "Escuchar", pause: "Pausa", play: "Reproducir", route: "Cómo llegar", check: "Comprobar el día", late: "Voy tarde", rain: "Está lloviendo", tired: "Estoy cansado/a", more: "Añadir una parada", phrases: "Habla dariya",
  ask: "Saber más", askAbout: (n) => `Háblame de ${n}. ¿Qué no debo perderme y qué debo saber antes de ir?`,
  checkAsk: (d) => `Comprueba ${d} de mi plan: horarios, tiempo, cierres y eventos cerca de estas paradas.`,
  web: "Comprobado en la web", noWeb: "Sin comprobar en la web. Confírmalo antes de ir.", yourPhoto: "Tu foto", spoken: "Tu pregunta",
  share: "Compartir", send: "Enviar por WhatsApp", copy: "Copiar enlace", copyPlan: "Copiar el plan", copied: "Copiado.", calendar: "Añadir al calendario", pickDate: "Elige el primer día para añadirlo al calendario.",
  resume: "Tu último viaje:", open: "Abrir", satellite: "Vista satélite", drawn: "Mapa dibujado", noVoice: "Este dispositivo no tiene voz para este idioma.", preparing: "Preparando la voz", hello: "Toca una frase para oírla.",
};
export const UI: Record<Lang, Words> = { en, fr, ar, es };

/** Everyday Moroccan Darija: written, how it sounds, and what it means. */
export const PHRASES: { ar: string; say: string; mean: Record<Lang, string> }[] = [
  { ar: "السلام عليكم", say: "Salam alikoum", mean: { en: "Hello", fr: "Bonjour", ar: "تحية", es: "Hola" } },
  { ar: "شكراً بزاف", say: "Choukran bezzaf", mean: { en: "Thank you very much", fr: "Merci beaucoup", ar: "شكراً جزيلاً", es: "Muchas gracias" } },
  { ar: "لا، شكراً", say: "La, choukran", mean: { en: "No, thank you", fr: "Non, merci", ar: "لا، شكراً", es: "No, gracias" } },
  { ar: "بشحال هادشي؟", say: "Bch-hal hadchi?", mean: { en: "How much is this?", fr: "C'est combien ?", ar: "كم ثمن هذا؟", es: "¿Cuánto cuesta?" } },
  { ar: "غالي بزاف، نقص شوية", say: "Ghali bezzaf, nqess chwiya", mean: { en: "Too expensive, a little less", fr: "Trop cher, baissez un peu", ar: "غالٍ جداً، خفّض قليلاً", es: "Muy caro, un poco menos" } },
  { ar: "خدم الكونطور عافاك", say: "Khddem l-compteur, 'afak", mean: { en: "Please use the taxi meter", fr: "Mettez le compteur, s'il vous plaît", ar: "شغّل العداد من فضلك", es: "Ponga el taxímetro, por favor" } },
  { ar: "واش قريب من هنا؟", say: "Wach qrib men hna?", mean: { en: "Is it near here?", fr: "C'est près d'ici ?", ar: "هل هو قريب من هنا؟", es: "¿Está cerca de aquí?" } },
  { ar: "ما كناكلش اللحم", say: "Ma kanakoulch l-lhem", mean: { en: "I don't eat meat", fr: "Je ne mange pas de viande", ar: "لا آكل اللحم", es: "No como carne" } },
  { ar: "بنين بزاف!", say: "Bnin bezzaf!", mean: { en: "Delicious!", fr: "Délicieux !", ar: "لذيذ جداً!", es: "¡Delicioso!" } },
  { ar: "الحساب عافاك", say: "L-hsab, 'afak", mean: { en: "The bill, please", fr: "L'addition, s'il vous plaît", ar: "الحساب من فضلك", es: "La cuenta, por favor" } },
  { ar: "عاوني عافاك", say: "'Awenni, 'afak", mean: { en: "Help me, please", fr: "Aidez-moi, s'il vous plaît", ar: "ساعدني من فضلك", es: "Ayúdeme, por favor" } },
];
