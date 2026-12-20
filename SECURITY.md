# Security policy

## Supported versions

| Version | Supported |
|---|---|
| The latest 0.x release | Yes |
| Older 0.x releases | No: upgrade to the latest |

While the package is in 0.x, fixes ship in a new release only; there are no backports.

## Reporting a vulnerability

Please don't open a public issue, pull request or discussion for a vulnerability.

Report it privately through GitHub: **Security** tab → **Report a vulnerability**, or
<https://github.com/foldspace-ai/agentic-ui/security/advisories/new>. Only the maintainers see the report.

Helpful to include:

- the version (from `npm ls @foldspace_npm/agentic-ui`, or the version in your script tag's path),
- which form you use (script tag, JS mount, import map, React),
- the steps or a minimal page that shows the problem, and what an attacker gains.

What to expect: we acknowledge the report, agree the details with you in the private advisory, fix it, publish the
release, and then publish the advisory, crediting you unless you ask us not to.

## Scope

In scope: the code in this repository and what it publishes (the npm package). For example, data
that escapes the "text as text" rule, an unsafe URL that isn't dropped, a way around the Content-Security-Policy
rules (no inline styles, no HTML strings), or anything that lets one component's data reach another page.

Out of scope: the apps and agents that use the package, and vulnerabilities in third-party dependencies that don't
affect this package's use of them (report those upstream).
