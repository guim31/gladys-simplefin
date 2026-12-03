# SimpleFIN

Deine Kontostände in Gladys: der Kontostand und der verfügbare Betrag jedes deiner Konten (Girokonto,
Sparkonto, Kreditkarten, Kredite…), gelesen über [SimpleFIN Bridge](https://beta-bridge.simplefin.org), den
Dienst, der Tausende von Banken verbindet, vor allem in den USA und Kanada, für etwa 1,50 $ im Monat.

Die Integration liest nur Kontostände, schreibt nie in SimpleFIN, fragt nie Umsätze ab und sieht nie deine
Bankzugangsdaten (sie bleiben bei SimpleFIN Bridge). Nicht mit SimpleFIN verbunden.

## Was du bekommst

- Ein **Gerät pro Konto**: Kontostand, verfügbarer Betrag, Währung und Datum des Kontostands (so wie die Bank
  es gesetzt hat), mit dem Verlauf der Beträge.
- Ein **Dashboard-Widget**: die zu Gladys hinzugefügten Konten, die Summen pro Währung und die Meldungen von
  SimpleFIN.
- Zwei **Szenenauslöser**: Der verfügbare Betrag eines Kontos fällt unter eine Schwelle; SimpleFIN meldet ein
  Problem mit einer Bankverbindung (oft eine Anmeldung, die erneuert werden muss).
- Eine **Szenenaktion**: die Kontostände vorlesen, als Satz zum Senden per Nachricht oder zum Vorlesen.
- Eine Schaltfläche **SimpleFIN jetzt abfragen** in der Konfiguration, um die Verbindung zu testen.

## Voraussetzungen

- Gladys Assistant 5.1 oder neuer, mit Internetzugang (SimpleFIN Bridge ist ein Online-Dienst).
- Ein Konto bei [SimpleFIN Bridge](https://beta-bridge.simplefin.org) mit mindestens einer verbundenen Bank.

## Konfiguration

### Ein Setup-Token bekommen

1. Melde dich bei SimpleFIN Bridge an und verbinde dort deine Banken.
2. Erstelle ein Setup-Token für eine neue App-Verbindung: eine lange Zeile aus Buchstaben und Ziffern.
3. Füge es in das Feld **Setup-Token** der Integration ein und speichere.

Ein Setup-Token kann **nur einmal** verwendet werden: Gladys tauscht es gegen einen privaten Zugang (die
„Access URL“), den sie in ihrem eigenen Speicher behält, nie in der Oberfläche angezeigt und nie in die
Protokolle geschrieben. Das Token ist danach verbraucht: Es erneut einzufügen ändert nichts. Um den Zugang zu
ändern, erstelle ein neues Token in der Bridge und füge es ein. Hast du schon eine Access URL (aus einer
anderen App), kannst du sie statt eines Tokens einfügen.

### Einstellungen

- **Abfrageintervall**: von stündlich bis einmal am Tag (Standard: alle 4 Stunden). SimpleFIN Bridge erwartet
  höchstens 24 Anfragen pro Tag und aktualisiert die Banken etwa einmal am Tag: häufiger abzufragen bringt
  nichts Neues.
- **Schwelle für niedrigen Kontostand**: ein Betrag, zum Beispiel `500` oder `1.000,50`. Leer: Der Auslöser für
  niedrigen Kontostand ist aus. Er wird mit dem verfügbaren Betrag verglichen, in der Währung jedes Kontos.
- **Sprache der Namen und Meldungen**: Sprache der Funktionsnamen, der Szenensätze und des Status.

## Geräte

Nach der ersten Abfrage erscheinen die Konten im Tab **Entdecken**: Füge die gewünschten hinzu. Jedes
Kontogerät hat:

| Funktion              | Inhalt                                                                     |
| --------------------- | -------------------------------------------------------------------------- |
| Kontostand            | der Kontostand (negativ bei einer Kreditkarte oder einem Kredit)           |
| Verfügbarer Betrag    | was du ausgeben kannst; der Kontostand, wenn die Bank nichts anderes gibt  |
| Währung               | der Währungscode (USD, CAD…) oder der Name einer eigenen Währung (Meilen…) |
| Datum des Kontostands | wann die Bank den Kontostand gesetzt hat, in der Zeitzone von Gladys       |

Beträge in US-Dollar, Euro und Pfund tragen die Gladys-Einheit; andere Währungen haben ihren Code im
Funktionsnamen, zum Beispiel „Kontostand (CAD)“. Nur die hinzugefügten Geräte bekommen Werte, Auslöser und
einen Platz im Widget. Ein in Gladys umbenanntes Konto bleibt erhalten.

## Dashboard-Widget

**SimpleFIN-Kontostände**: eine Zeile pro hinzugefügtem Konto (der in Gladys vergebene Name, der Kontostand und
der verfügbare Betrag, wenn er abweicht, ein Abzeichen „Niedrig“ unter der Schwelle), die Summen pro Währung
bei mehreren Konten und die Zeit der letzten Abfrage mit den Meldungen von SimpleFIN. Zwei Einstellungen
blenden den verfügbaren Betrag und die Summen aus.

## Szenenauslöser

- **SimpleFIN: Kontostand unter der Schwelle**: Der verfügbare Betrag eines hinzugefügten Kontos fällt unter
  die Schwelle der Konfiguration. Einmal pro Unterschreitung: Er feuert erst wieder, nachdem der Betrag
  darüber gestiegen ist. Die erste Abfrage eines Kontos ist der Ausgangspunkt, kein Ereignis. Variablen:
  Konto, verfügbarer Betrag, Schwelle, Währung und ein fertiger Satz. Filter: das Konto (optional).
- **SimpleFIN: Fehler der Bankverbindung**: SimpleFIN meldet ein Problem mit einer Bankverbindung oder mit dem
  Zugang, typischerweise eine Bankanmeldung, die in der Bridge erneuert werden muss. Einmal pro Problem,
  solange es besteht. Variablen: Verbindung, Fehlercode, Meldung von SimpleFIN und ein fertiger Satz.

## Szenenaktionen

**SimpleFIN: Kontostände vorlesen**: die verfügbaren Beträge der zu Gladys hinzugefügten Konten (oder eines
Kontos), aus der letzten Abfrage, ohne je eine Anfrage des Kontingents zu verbrauchen. Ausgaben: der Satz, die
Summe (wenn alle Konten dieselbe Währung haben, sonst 0) und ihre Währung.

## Szenenbeispiele

- **Morgendliche Übersicht**: jeden Tag um 8 Uhr „SimpleFIN: Kontostände vorlesen“, dann den Satz per Telegram
  senden.
- **Warnung bei niedrigem Kontostand**: „SimpleFIN: Kontostand unter der Schwelle“ auf dem Girokonto, dann eine
  Benachrichtigung mit dem Satz.
- **Bankanmeldung erneuern**: „SimpleFIN: Fehler der Bankverbindung“, dann eine Nachricht mit dem Satz, damit
  die Kontostände nicht unbemerkt stehen bleiben.

## Datenschutz und Daten

- Die Integration löst das Setup-Token ein (`POST` auf die Einlöse-Adresse) und liest dann
  `GET <Zugang>/accounts?version=2&balances-only=1`: nur Kontostände, nie Umsätze, über HTTPS mit geprüften
  Zertifikaten. Die Integration schreibt nie in SimpleFIN.
- Die Access URL wird von Gladys in der internen Konfiguration der Integration gespeichert (nie angezeigt).
  Unter `/data` behält die Integration die Zeiten ihrer Anfragen der letzten 24 Stunden (das Kontingent
  übersteht einen Neustart) und den Zustand der Auslöser (ein Hash des Kontos, kein Betrag).
- Die Protokolle enthalten nie einen Betrag, einen Konto- oder Banknamen, das Token oder die Access URL, auch
  nicht im Debug-Modus.
- Deine Kontostände gehen von deinen Banken zu SimpleFIN Bridge und dann zu Gladys: kein anderer Dienst.

## Fehlerbehebung

- **„SimpleFIN hat das Setup-Token abgelehnt“**: Es wurde schon verwendet (von Gladys oder einer anderen App),
  oder jemand anderes hat es eingelöst. Deaktiviere es in der Bridge, wie SimpleFIN empfiehlt, erstelle ein
  neues und füge es ein.
- **„SimpleFIN hat den Zugriff abgelehnt“**: Der Zugang von Gladys wurde in der Bridge deaktiviert. Erstelle
  ein neues Setup-Token.
- **„SimpleFIN verlangt eine Zahlung“**: Verlängere dein SimpleFIN-Bridge-Abo.
- **„Das tägliche Anfragebudget ist aufgebraucht“**: Die Integration zählt ihre eigenen Anfragen und geht nie
  über 24 in 24 Stunden, die Grenze von SimpleFIN (darüber kann die Bridge den Zugang deaktivieren). Warte:
  Die letzten Kontostände bleiben.
- **Die Kontostände ändern sich nicht**: Die Bridge aktualisiert die meisten Banken einmal am Tag; prüfe das
  Datum des Kontostands. Eine Bank, die eine neue Anmeldung braucht, zeigt eine Meldung im Widget und löst den
  Auslöser für Verbindungsfehler aus.
- Mehr Details: Setze `LOG_LEVEL=debug` für die Integration und lies ihre Protokolle.

## Grenzen

- Nur lesend, nur Kontostände: keine Umsätze, keine Depotpositionen.
- Eigene Währungen (Meilen, Punkte) werden mit dem Ende ihrer Adresse angezeigt, ohne Umrechnung; die Summen
  gelten pro Währung.
- Das Widget zeigt höchstens 8 Konten (die Summen zählen alle).
- Die Kontostände sind so aktuell wie die Bridge: meist einmal am Tag.
- Getestet mit der öffentlichen Demo von SimpleFIN Bridge, nicht mit einem echten Bankkonto: Rückmeldungen
  willkommen.
- Nicht mit SimpleFIN verbunden.
