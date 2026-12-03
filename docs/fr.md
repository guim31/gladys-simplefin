# SimpleFIN

Les soldes de vos comptes bancaires dans Gladys : le solde et le solde disponible de chacun de vos comptes
(courant, épargne, cartes de crédit, prêts…), lus via [SimpleFIN Bridge](https://beta-bridge.simplefin.org), le
service qui relie des milliers de banques, surtout aux États-Unis et au Canada, pour environ 1,50 $ par mois.

L'intégration ne fait que lire des soldes : elle n'écrit jamais dans SimpleFIN, ne demande jamais les
opérations, et ne voit jamais vos identifiants bancaires (ils restent chez SimpleFIN Bridge). Non affiliée à
SimpleFIN.

## Ce que vous obtenez

- Un **appareil par compte** : solde, solde disponible, devise et date du solde (telle que la banque l'a
  datée), avec l'historique des montants.
- Un **widget de tableau de bord** : les comptes ajoutés à Gladys, les totaux par devise et les messages de
  SimpleFIN.
- Deux **déclencheurs de scène** : le solde disponible d'un compte passe sous un seuil ; SimpleFIN signale un
  problème sur une connexion bancaire (souvent un identifiant à renouveler).
- Une **action de scène** : lire les soldes, en une phrase à envoyer par message ou à faire lire à voix haute.
- Un bouton **Lire SimpleFIN maintenant** dans la configuration, pour tester la connexion.

## Prérequis

- Gladys Assistant 5.1 ou plus récent, avec un accès à internet (SimpleFIN Bridge est un service en ligne).
- Un compte sur [SimpleFIN Bridge](https://beta-bridge.simplefin.org) avec au moins une banque connectée.

## Configuration

### Obtenir un jeton de configuration

1. Connectez-vous à SimpleFIN Bridge et reliez-y vos banques.
2. Créez un jeton de configuration (setup token) pour une nouvelle connexion d'application : une longue
   ligne de lettres et de chiffres.
3. Collez-le dans le champ **Jeton de configuration** de l'intégration et enregistrez.

Un jeton de configuration ne sert **qu'une fois** : Gladys l'échange contre un accès privé (l'« Access URL »)
qu'elle garde dans son propre stockage, jamais affiché dans l'interface ni écrit dans les journaux. Le jeton
est alors consommé : le recoller ne change rien. Pour changer d'accès, créez un nouveau jeton sur le Bridge et
collez-le. Si vous avez déjà une Access URL (d'une autre application), vous pouvez la coller à la place d'un
jeton.

### Réglages

- **Intervalle de lecture** : de toutes les heures à une fois par jour (par défaut : toutes les 4 heures).
  SimpleFIN Bridge attend 24 requêtes par jour au plus et met à jour les banques environ une fois par jour :
  lire plus souvent n'apporte rien de neuf.
- **Seuil de solde bas** : un montant, par exemple `500` ou `1 000,50`. Vide : le déclencheur de solde bas est
  désactivé. Il est comparé au solde disponible, dans la devise de chaque compte.
- **Langue des noms et des messages** : langue des noms de fonctionnalités, des phrases de scène et du statut.

## Appareils

Après la première lecture, les comptes apparaissent dans l'onglet **Découverte** : ajoutez ceux que vous
voulez. Chaque appareil de compte a :

| Fonctionnalité   | Contenu                                                                   |
| ---------------- | ------------------------------------------------------------------------- |
| Solde            | le solde (négatif pour une carte de crédit ou un prêt que vous devez)     |
| Solde disponible | ce que vous pouvez dépenser ; le solde si la banque ne donne rien d'autre |
| Devise           | le code de la devise (USD, CAD…) ou le nom d'une devise maison (miles…)   |
| Date du solde    | quand la banque a daté le solde, dans le fuseau horaire de Gladys         |

Les montants en dollars américains, euros et livres portent l'unité de Gladys ; les autres devises ont leur
code dans le nom de la fonctionnalité, par exemple « Solde (CAD) ». Seuls les appareils ajoutés reçoivent des
valeurs, des déclencheurs et une place dans le widget. Renommer un compte dans Gladys le conserve.

## Widget de tableau de bord

**Soldes SimpleFIN** : une ligne par compte ajouté (le nom donné dans Gladys, le solde et le solde disponible
s'il diffère, un badge « Bas » sous le seuil), les totaux par devise quand il y a plusieurs comptes, et l'heure
de la dernière lecture avec les messages de SimpleFIN. Deux réglages masquent le solde disponible et les
totaux.

## Déclencheurs de scène

- **SimpleFIN : solde sous le seuil** : le solde disponible d'un compte ajouté passe sous le seuil de la
  configuration. Une fois par franchissement : il ne repart qu'après être remonté au-dessus. La première
  lecture d'un compte est le point de départ, pas un événement. Variables : compte, solde disponible, seuil,
  devise et une phrase toute faite. Filtre : le compte (facultatif).
- **SimpleFIN : erreur de connexion bancaire** : SimpleFIN signale un problème sur une connexion bancaire ou
  sur l'accès, typiquement un identifiant bancaire à renouveler sur le Bridge. Une fois par problème tant
  qu'il dure. Variables : connexion, code d'erreur, message de SimpleFIN et une phrase toute faite.

## Actions de scène

**SimpleFIN : lire les soldes** : les soldes disponibles des comptes ajoutés à Gladys (ou d'un seul compte),
d'après la dernière lecture : elle ne consomme jamais de requête du quota. Sorties : la phrase, le total
(quand tous les comptes partagent une devise, sinon 0) et sa devise.

## Exemples de scènes

- **Résumé du matin** : chaque jour à 8 h, « SimpleFIN : lire les soldes », puis envoyer la phrase par
  Telegram.
- **Alerte de solde bas** : « SimpleFIN : solde sous le seuil » sur le compte courant, puis une notification
  avec la phrase.
- **Identifiant bancaire à renouveler** : « SimpleFIN : erreur de connexion bancaire », puis un message avec la
  phrase, pour que les soldes ne se figent pas en silence.

## Données et vie privée

- L'intégration réclame le jeton de configuration (`POST` sur l'adresse de réclamation), puis lit
  `GET <accès>/accounts?version=2&balances-only=1` : les soldes seulement, jamais les opérations, en HTTPS
  avec des certificats vérifiés. Elle n'écrit jamais dans SimpleFIN.
- L'Access URL est gardée par Gladys dans la configuration interne de l'intégration (jamais affichée). Sous
  `/data`, l'intégration garde l'heure de ses requêtes des dernières 24 heures (le quota survit à un
  redémarrage) et l'état des déclencheurs (une empreinte du compte, aucun montant).
- Les journaux ne contiennent jamais de montant, de nom de compte ou de banque, ni le jeton ni l'Access URL,
  même en debug.
- Vos soldes vont de vos banques à SimpleFIN Bridge, puis à Gladys : aucun autre service.

## Dépannage

- **« SimpleFIN a refusé le jeton de configuration »** : il a déjà servi (à Gladys ou à une autre
  application), ou quelqu'un d'autre l'a réclamé. Désactivez-le sur le Bridge, comme SimpleFIN le recommande,
  créez-en un nouveau et collez-le.
- **« SimpleFIN a refusé l'accès »** : l'accès de Gladys a été désactivé sur le Bridge. Créez un nouveau jeton
  de configuration.
- **« SimpleFIN demande un paiement »** : renouvelez votre abonnement SimpleFIN Bridge.
- **« Le budget quotidien de requêtes est épuisé »** : l'intégration compte ses propres requêtes et ne dépasse
  jamais 24 sur 24 heures, la limite de SimpleFIN (au-delà, le Bridge peut désactiver l'accès). Patientez : les
  derniers soldes restent.
- **Les soldes ne bougent pas** : le Bridge met à jour la plupart des banques une fois par jour ; regardez la
  date du solde. Une banque qui demande une nouvelle connexion affiche un message dans le widget et lance le
  déclencheur d'erreur de connexion.
- Plus de détails : réglez `LOG_LEVEL=debug` sur l'intégration et lisez ses journaux.

## Limites

- Lecture seule, soldes seulement : ni opérations, ni positions.
- Les devises maison (miles, points) sont affichées par la fin de leur adresse, sans conversion ; les totaux
  sont par devise.
- Le widget liste 8 comptes au plus (les totaux les comptent tous).
- Les soldes sont aussi frais que le Bridge : en général une fois par jour.
- Testée contre la démo publique de SimpleFIN Bridge, pas avec un vrai compte bancaire : vos retours sont
  bienvenus.
- Non affiliée à SimpleFIN.
