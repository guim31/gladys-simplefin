# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

### Changed

- Declared for the United States and Canada only (`countries: ["US", "CA"]`):
  the Gladys catalog of an instance located elsewhere no longer lists it in its
  browse views (the search still finds it). Requires Gladys 5.3.0 or later.

## [1.0.0] - 2026-12-03

### Added

- The balances of your bank accounts through SimpleFIN Bridge: one device per account with the balance, the
  available balance, the currency and the date of the balance.
- The setup token is claimed once and the access kept privately by Gladys; a token already used is reported.
- A daily request budget: never more than the 24 requests a day SimpleFIN expects, even across restarts.
- A dashboard widget with the balances, the totals per currency and the messages of SimpleFIN.
- Scene triggers "balance below the threshold" and "bank connection error", and the scene action "read the
  balances".
- English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-simplefin/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-simplefin/releases/tag/v1.0.0
