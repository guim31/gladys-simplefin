// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): `balances`.
//
// The accounts added in Gladys, under the name given there: a `card-list`
// (balance, available balance when it differs, a "Low" badge under the
// threshold), the totals per currency in a `status` list, and a caption with
// the time of the reading and the problems SimpleFIN reports. The totals and
// the available balances can be hidden (settings `show_totals`,
// `show_available`). Budget: 1 card-list, 1 status, 2 texts at most.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { WIDGET_KEY } from './monitor.js';
import { formatAmount, formatDate } from './texts.js';

export const MAX_ACCOUNTS = 8;
export const MAX_TOTALS = 4;
export const TTL_SECONDS = 600;

export const TEXT = {
  waiting: {
    en: 'Waiting for SimpleFIN…',
    fr: 'En attente de SimpleFIN…',
    de: 'Warte auf SimpleFIN…',
    es: 'Esperando a SimpleFIN…',
  },
  empty: {
    en: 'Add your accounts to Gladys',
    fr: 'Ajoutez vos comptes',
    de: 'Füge deine Konten hinzu',
    es: 'Añada sus cuentas',
  },
  notConfigured: {
    en: 'Configure the integration',
    fr: "Configurez l'intégration",
    de: 'Konfiguriere die Integration',
    es: 'Configure la integración',
  },
  refused: {
    en: 'Access refused',
    fr: 'Accès refusé',
    de: 'Zugriff abgelehnt',
    es: 'Acceso rechazado',
  },
  payment: {
    en: 'Subscription to renew',
    fr: 'Abonnement à renouveler',
    de: 'Abo verlängern',
    es: 'Suscripción a renovar',
  },
  unreachable: {
    en: 'SimpleFIN does not answer',
    fr: 'SimpleFIN ne répond pas',
    de: 'SimpleFIN antwortet nicht',
    es: 'SimpleFIN no responde',
  },
  quota: {
    en: 'Daily quota used up',
    fr: 'Quota du jour épuisé',
    de: 'Tageskontingent erschöpft',
    es: 'Cuota diaria agotada',
  },
  available: { en: 'available', fr: 'disponible', de: 'verfügbar', es: 'disponible' },
  total: { en: 'Total', fr: 'Total', de: 'Summe', es: 'Total' },
  low: { en: 'Low', fr: 'Bas', de: 'Niedrig', es: 'Bajo' },
  readAt: { en: 'Read', fr: 'Lu le', de: 'Gelesen', es: 'Leído' },
  messages: {
    en: 'message(s) from SimpleFIN',
    fr: 'message(s) de SimpleFIN',
    de: 'Meldung(en) von SimpleFIN',
    es: 'mensaje(s) de SimpleFIN',
  },
};

const t = (text, language) => text[language] ?? text.en;
const clip = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);

const PROBLEM_TEXT = {
  noToken: TEXT.notConfigured,
  badToken: TEXT.notConfigured,
  claimRefused: TEXT.refused,
  revoked: TEXT.refused,
  payment: TEXT.payment,
  unreachable: TEXT.unreachable,
  quota: TEXT.quota,
};

/** The short text of a problem of the monitor (see STATUS for the long one). */
export const problemText = (problem, language) =>
  t(PROBLEM_TEXT[problem] ?? TEXT.unreachable, language);

const shown = (setting) => setting !== false && setting !== 'false';

/** The total of each currency, custom currencies apart. */
export function totals(accounts) {
  const sums = new Map();
  for (const { account } of accounts) {
    const key = `${account.currency.custom}|${account.currency.code}`;
    const entry = sums.get(key) ?? { currency: account.currency, sum: 0 };
    entry.sum += account.balance;
    sums.set(key, entry);
  }
  return [...sums.values()];
}

export const WIDGETS = {
  [WIDGET_KEY]: {
    async get(monitor, { language = 'en', settings = {} } = {}) {
      const lang = TEXT.total[language] ? language : 'en';
      const problem = monitor.currentProblem();
      if (!monitor.snapshot) {
        const text = problem ? problemText(problem, lang) : t(TEXT.waiting, lang);
        return { ttl_seconds: 60, components: [{ type: 'text', variant: 'heading', text }] };
      }
      const accounts = monitor.created();
      const components = [];
      if (accounts.length === 0) {
        components.push({ type: 'text', variant: 'heading', text: t(TEXT.empty, lang) });
      } else {
        const threshold = monitor.config.threshold;
        components.push({
          type: 'card-list',
          display: 'list',
          items: accounts.slice(0, MAX_ACCOUNTS).map(({ name, account }) => {
            const amount = (value) => formatAmount(value, account.currency, lang);
            const available =
              shown(settings.show_available) && account.available !== account.balance
                ? ` · ${amount(account.available)} ${t(TEXT.available, lang)}`
                : '';
            const low = threshold !== null && account.available < threshold;
            return {
              title: clip(name, 60),
              subtitle: clip(`${amount(account.balance)}${available}`, 80),
              ...(low ? { badge: { text: t(TEXT.low, lang), color: WIDGET_COLORS.DANGER } } : {}),
            };
          }),
        });
        if (shown(settings.show_totals) && accounts.length > 1) {
          components.push({
            type: 'status',
            items: totals(accounts)
              .slice(0, MAX_TOTALS)
              .map(({ currency, sum }) => ({
                label: `${t(TEXT.total, lang)} ${currency.code}`,
                value: clip(formatAmount(sum, currency, lang), 40),
                icon: 'dollar-sign',
                color: sum < 0 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.NEUTRAL,
              })),
          });
        }
      }
      const notes = [
        ...(monitor.snapshot.errors.length > 0
          ? [`${monitor.snapshot.errors.length} ${t(TEXT.messages, lang)}`]
          : []),
        ...(problem ? [problemText(problem, lang)] : []),
      ];
      components.push({
        type: 'text',
        variant: 'caption',
        text: clip(
          [
            `SimpleFIN · ${t(TEXT.readAt, lang)} ${formatDate(monitor.lastSuccessAt, lang)}`,
            ...notes,
          ].join(' · '),
          120,
        ),
      });
      return { ttl_seconds: TTL_SECONDS, components };
    },
  },
};
