// Texts of the HUD. To add a language: copy a block, translate it, keep the words short (the panel has 28 columns per box).
// Use only characters that are one cell wide (Latin letters, accents are fine).
export const LANGS = {
  en: {
    decimal: ".", days: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], now: "now",
    context: "CONTEXT", week: "WEEK", weekShort: "week", compactsAt: "compacts at", free: "free", expired: "expired",
    thisPc: "this PC", counting: "counting...", noData: "waiting for data", noLimit: "no limit", pending: "pending",
    forecast: "end-of-week estimate", otherChats: "other chats", busy: "working", idleOne: "idle", idleMany: "idle",
    tools: "tools", agents: "agents", lines: "lines",
    tipFive: "5-hour limit is close", tipCompact: "compaction is close: consider /compact", tipWeek: "week almost used up",
  },
  fr: {
    decimal: ",", days: ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"], now: "maintenant",
    context: "CONTEXTE", week: "SEMAINE", weekShort: "sem.", compactsAt: "compacte à", free: "libres", expired: "expiré",
    thisPc: "ce PC", counting: "calcul en cours", noData: "en attente de données", noLimit: "sans limite", pending: "en attente",
    forecast: "estimation en fin de semaine", otherChats: "autres conversations", busy: "au travail", idleOne: "inactive", idleMany: "inactives",
    tools: "outils", agents: "agents", lines: "lignes",
    tipFive: "limite de 5 heures proche", tipCompact: "compactage proche : pensez à /compact", tipWeek: "semaine presque épuisée",
  },
  es: {
    decimal: ",", days: ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"], now: "ahora",
    context: "CONTEXTO", week: "SEMANA", weekShort: "sem.", compactsAt: "compacta a", free: "libres", expired: "caducada",
    thisPc: "este PC", counting: "calculando...", noData: "esperando datos", noLimit: "sin límite", pending: "en espera",
    forecast: "estimación fin de la semana", otherChats: "otros chats", busy: "trabajando", idleOne: "inactivo", idleMany: "inactivos",
    tools: "herramientas", agents: "agentes", lines: "líneas",
    tipFive: "límite de 5 horas cerca", tipCompact: "compactación cerca: considera /compact", tipWeek: "semana casi agotada",
  },
  it: {
    decimal: ",", days: ["dom", "lun", "mar", "mer", "gio", "ven", "sab"], now: "ora",
    context: "CONTESTO", week: "SETTIMANA", weekShort: "sett", compactsAt: "compatta a", free: "liberi", expired: "scaduta",
    thisPc: "mio PC", counting: "conteggio in corso", noData: "in attesa di dati", noLimit: "nessun limite", pending: "in attesa",
    forecast: "stima a fine settimana", otherChats: "altre chat", busy: "al lavoro", idleOne: "ferma", idleMany: "ferme",
    tools: "strumenti", agents: "agenti", lines: "righe",
    tipFive: "limite 5 ore vicino", tipCompact: "compattazione vicina: valuta /compact", tipWeek: "settimana quasi finita",
  },
};

// wanted = "fr", "fr-FR"... ; without it, the language of the operating system; English if not available
export function pickLang(wanted) {
  const code = String(wanted || Intl.DateTimeFormat().resolvedOptions().locale || "en").toLowerCase().slice(0, 2);
  return Object.hasOwn(LANGS, code) ? code : "en";
}
