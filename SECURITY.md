# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes.

What the integration holds: the SimpleFIN Access URL (it carries the credentials of the access) is kept by
Gladys in the internal configuration of the integration, never shown in the interface nor written in the logs;
the setup token is spent once claimed. Under `/data`, only the times of the requests of the last 24 hours and
the state of the scene triggers (hashed account ids, no amount, no name). Network: HTTPS only, to the
SimpleFIN server named in the token, with verified certificates; nothing is listened to.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)), and SimpleFIN Bridge and the
banks it connects to.
