// -----------------------------------------------------------------------------
// Texts produced by the container, in the four languages of Gladys (the
// language of the configuration for the feature names, the scene texts and
// the status, the language of the dashboard for the widget), and the number
// and date formats.
// -----------------------------------------------------------------------------

export const LOCALES = { en: 'en-US', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' };
export const LANGS = Object.keys(LOCALES);

// Feature names, frozen at creation in Gladys, keyed by feature key (src/devices.js).
export const NAMES = {
  en: {
    balance: 'Balance',
    available: 'Available balance',
    currency: 'Currency',
    balance_date: 'Balance date',
  },
  fr: {
    balance: 'Solde',
    available: 'Solde disponible',
    currency: 'Devise',
    balance_date: 'Date du solde',
  },
  de: {
    balance: 'Kontostand',
    available: 'Verfügbarer Betrag',
    currency: 'Währung',
    balance_date: 'Datum des Kontostands',
  },
  es: {
    balance: 'Saldo',
    available: 'Saldo disponible',
    currency: 'Moneda',
    balance_date: 'Fecha del saldo',
  },
};

// The connection status of the configuration screen, and the reasons an
// action fails. Functions take `p`.
export const STATUS = {
  en: {
    noToken: 'Paste a SimpleFIN setup token in the configuration.',
    badToken: 'This is not a SimpleFIN setup token: copy it again from the SimpleFIN Bridge.',
    claimRefused:
      'SimpleFIN refused the setup token: it was already used, or may be compromised. Disable it on the SimpleFIN Bridge and paste a new one.',
    revoked:
      'SimpleFIN refused the access: it was disabled on the SimpleFIN Bridge. Paste a new setup token.',
    payment: 'SimpleFIN asks for payment: check your SimpleFIN Bridge subscription.',
    unreachable: 'SimpleFIN does not answer. The integration will try again.',
    quota:
      'The daily request budget of SimpleFIN (24 per day) is used up: the last balances are kept, try again later.',
    initFailed: 'The integration could not start: see the logs.',
    summary: (p) => `SimpleFIN answers: ${p.accounts} account(s), read ${p.date}.`,
    bridgeErrors: 'Messages from SimpleFIN:',
    cached: (p) => `Last reading ${p.date} (less than 10 minutes ago, not repeated).`,
  },
  fr: {
    noToken: 'Collez un jeton de configuration SimpleFIN dans la configuration.',
    badToken:
      "Ce n'est pas un jeton de configuration SimpleFIN : copiez-le à nouveau depuis SimpleFIN Bridge.",
    claimRefused:
      'SimpleFIN a refusé le jeton de configuration : il a déjà servi, ou il est peut-être compromis. Désactivez-le sur SimpleFIN Bridge et collez-en un nouveau.',
    revoked:
      "SimpleFIN a refusé l'accès : il a été désactivé sur SimpleFIN Bridge. Collez un nouveau jeton de configuration.",
    payment: 'SimpleFIN demande un paiement : vérifiez votre abonnement SimpleFIN Bridge.',
    unreachable: "SimpleFIN ne répond pas. L'intégration réessaiera.",
    quota:
      'Le budget quotidien de requêtes SimpleFIN (24 par jour) est épuisé : les derniers soldes sont gardés, réessayez plus tard.',
    initFailed: "L'intégration n'a pas pu démarrer : voir les journaux.",
    summary: (p) => `SimpleFIN répond : ${p.accounts} compte(s), lu ${p.date}.`,
    bridgeErrors: 'Messages de SimpleFIN :',
    cached: (p) => `Dernière lecture ${p.date} (il y a moins de 10 minutes, non répétée).`,
  },
  de: {
    noToken: 'Füge in der Konfiguration ein SimpleFIN-Setup-Token ein.',
    badToken: 'Das ist kein SimpleFIN-Setup-Token: Kopiere es erneut aus der SimpleFIN Bridge.',
    claimRefused:
      'SimpleFIN hat das Setup-Token abgelehnt: Es wurde schon verwendet oder ist vielleicht kompromittiert. Deaktiviere es in der SimpleFIN Bridge und füge ein neues ein.',
    revoked:
      'SimpleFIN hat den Zugriff abgelehnt: Er wurde in der SimpleFIN Bridge deaktiviert. Füge ein neues Setup-Token ein.',
    payment: 'SimpleFIN verlangt eine Zahlung: Prüfe dein SimpleFIN-Bridge-Abo.',
    unreachable: 'SimpleFIN antwortet nicht. Die Integration versucht es erneut.',
    quota:
      'Das tägliche Anfragebudget von SimpleFIN (24 pro Tag) ist aufgebraucht: Die letzten Kontostände bleiben, versuche es später erneut.',
    initFailed: 'Die Integration konnte nicht starten: siehe Protokolle.',
    summary: (p) => `SimpleFIN antwortet: ${p.accounts} Konto/Konten, gelesen ${p.date}.`,
    bridgeErrors: 'Meldungen von SimpleFIN:',
    cached: (p) => `Letzte Abfrage ${p.date} (vor weniger als 10 Minuten, nicht wiederholt).`,
  },
  es: {
    noToken: 'Pegue un token de configuración de SimpleFIN en la configuración.',
    badToken:
      'Esto no es un token de configuración de SimpleFIN: cópielo de nuevo desde SimpleFIN Bridge.',
    claimRefused:
      'SimpleFIN rechazó el token de configuración: ya se usó o puede estar comprometido. Desactívelo en SimpleFIN Bridge y pegue uno nuevo.',
    revoked:
      'SimpleFIN rechazó el acceso: se desactivó en SimpleFIN Bridge. Pegue un nuevo token de configuración.',
    payment: 'SimpleFIN pide un pago: revise su suscripción a SimpleFIN Bridge.',
    unreachable: 'SimpleFIN no responde. La integración lo volverá a intentar.',
    quota:
      'El presupuesto diario de solicitudes de SimpleFIN (24 al día) está agotado: se conservan los últimos saldos, inténtelo más tarde.',
    initFailed: 'La integración no pudo iniciarse: consulte los registros.',
    summary: (p) => `SimpleFIN responde: ${p.accounts} cuenta(s), leído ${p.date}.`,
    bridgeErrors: 'Mensajes de SimpleFIN:',
    cached: (p) => `Última lectura ${p.date} (hace menos de 10 minutos, no repetida).`,
  },
};

// Sentences of the scene action and of the scene triggers. Functions take `p`.
export const PHRASES = {
  en: {
    balances: (p) => `Balances: ${p.list}.`,
    noAccount: 'No SimpleFIN account is added to Gladys.',
    lowBalance: (p) => `${p.account}: balance below ${p.threshold}, now ${p.balance}.`,
    connectionError: (p) => `SimpleFIN: ${p.connection} needs attention. ${p.message}`,
  },
  fr: {
    balances: (p) => `Soldes : ${p.list}.`,
    noAccount: "Aucun compte SimpleFIN n'est ajouté à Gladys.",
    lowBalance: (p) => `${p.account} : solde sous ${p.threshold}, à ${p.balance}.`,
    connectionError: (p) => `SimpleFIN : ${p.connection} demande votre attention. ${p.message}`,
  },
  de: {
    balances: (p) => `Kontostände: ${p.list}.`,
    noAccount: 'Kein SimpleFIN-Konto ist zu Gladys hinzugefügt.',
    lowBalance: (p) => `${p.account}: Kontostand unter ${p.threshold}, jetzt ${p.balance}.`,
    connectionError: (p) => `SimpleFIN: ${p.connection} braucht deine Aufmerksamkeit. ${p.message}`,
  },
  es: {
    balances: (p) => `Saldos: ${p.list}.`,
    noAccount: 'No hay ninguna cuenta de SimpleFIN añadida a Gladys.',
    lowBalance: (p) => `${p.account}: saldo por debajo de ${p.threshold}, ahora ${p.balance}.`,
    connectionError: (p) => `SimpleFIN: ${p.connection} requiere su atención. ${p.message}`,
  },
};

// A connection error without connection name (a general error).
export const ALL_CONNECTIONS = {
  en: 'the connection',
  fr: 'la connexion',
  de: 'die Verbindung',
  es: 'la conexión',
};

/** The same entry of a table in the four languages: `{ en, fr, de, es }`. */
export function render(table, key, params) {
  return Object.fromEntries(
    LANGS.map((language) => {
      const entry = table[language][key];
      return [language, typeof entry === 'function' ? entry(params ?? {}) : entry];
    }),
  );
}

/** An amount in its currency: "$25,584.47", "25 584,47 $US", "1 200 miles". */
export function formatAmount(value, currency, language) {
  if (value === null || value === undefined) {
    return '–';
  }
  const locale = LOCALES[language] ?? LOCALES.en;
  if (currency && !currency.custom) {
    try {
      return new Intl.NumberFormat(locale, { style: 'currency', currency: currency.code }).format(
        value,
      );
    } catch {
      // An unknown code: the number and the code.
    }
  }
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
  return currency ? `${number} ${currency.code}` : number;
}

/** A date and time in the time zone of Gladys (TZ): "Dec 2, 2026, 7:00 PM". */
export function formatDate(ms, language) {
  if (ms === null || ms === undefined) {
    return '–';
  }
  return new Intl.DateTimeFormat(LOCALES[language] ?? LOCALES.en, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(ms));
}
