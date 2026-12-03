# SimpleFIN for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) integration that brings the balances of your bank accounts into
Gladys through [SimpleFIN Bridge](https://beta-bridge.simplefin.org), the service that connects thousands of
banks, mostly in the United States and Canada.

Read only: it never writes to SimpleFIN, never reads transactions, and never sees your bank credentials. Not
affiliated with SimpleFIN.

## Features

- One device per bank account: balance, available balance, currency and date of the balance.
- A dashboard widget: the balances of the accounts added, the totals per currency, the messages of SimpleFIN.
- Scene triggers: an available balance goes below a threshold; SimpleFIN reports a problem with a bank
  connection.
- A scene action: read the balances as a sentence to send or have read aloud.
- Respects the quota of SimpleFIN Bridge: never more than 24 requests over 24 hours, whatever asks.
- English, French, German and Spanish.

## Requirements

- Gladys Assistant 5.1 or later, with internet access.
- A [SimpleFIN Bridge](https://beta-bridge.simplefin.org) account (about $1.50 a month) with your banks
  connected, and a setup token created there for Gladys.

## Installation

1. In Gladys, open **Integrations → Install from GitHub** and enter
   `https://github.com/guim31/gladys-simplefin` (or install it from the catalog once it is listed).
2. In **Configuration**, paste the setup token, then save. **Read SimpleFIN now** tests the connection.
3. Open the **Discover** tab and add the accounts you want: only the devices added are followed.

The user guide is in [`docs/en.md`](docs/en.md) ([français](docs/fr.md), [Deutsch](docs/de.md),
[español](docs/es.md)); Gladys links it from the Configuration screen.

## How it works

The setup token is the base64 of a claim URL. The integration claims it once (`POST`), which returns an Access
URL with credentials; that Access URL is kept in the internal configuration of the integration in Gladys,
never shown nor logged. Every few hours (default 4), it reads
`GET <access>/accounts?version=2&balances-only=1` over HTTPS, publishes the accounts in the Discover tab and the
states of the added ones. Each request is counted under `/data` over a sliding 24 hours, so the integration
stays within the 24 daily requests SimpleFIN expects, even across restarts.

## Limitations

- Balances only: no transactions, no holdings.
- Custom currencies (miles, points) are shown by the end of their URL, without conversion.
- The balances are as fresh as the Bridge, which refreshes most banks once a day.
- Tested against the public demo of SimpleFIN Bridge, not with a real bank account: feedback welcome.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run against the fake Gladys of the SDK and a fake SimpleFIN Bridge serving the answers recorded on
the public demo of the Bridge (`test/fixtures/simplefin`). See [`CLAUDE.md`](CLAUDE.md) for the rules of the
project.

## Credits

- [SimpleFIN](https://www.simplefin.org), its open protocol and SimpleFIN Bridge by Matt Haggard and
  contributors. The logo on the cover is SimpleFIN's, from simplefin.org.
- The SimpleFIN integration of Home Assistant (Apache 2.0) and its library
  [simplefin4py](https://github.com/jeeftor/simplefin4py) by Jeff Stein were the reference of the request; no
  code is copied from them.
- Built on the [Gladys integration SDK](https://github.com/GladysAssistant/integration-sdk-js) and the official
  JavaScript template.

## License

[Apache 2.0](LICENSE).
