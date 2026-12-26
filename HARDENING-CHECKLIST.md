# Hardening checklist

Hardening means shrinking what an attacker can reach and what they can do if they get in. This covers the server, the container and the Fly.io setup. For accounts and devices, see `SECURITY-CHECKLIST.md`.

**This isn't the live site.** The live site is a static copy on GitHub Pages, so there's no server, container or firewall of ours behind it. A ticked box here means the code does it when the Java server runs. For the live site's headers, see `docs/cloudflare.md`.

## 1. Network and firewall
- [x] Only web traffic reaches the server. Fly opens ports 80 and 443 and nothing else, so there's no SSH or database port to attack
- [x] Plain `http://` is redirected to `https://` (`force_https` in `fly.toml`)
- [x] An application firewall checks every request before the server does (`server/src/portfolio/Firewall.java`):
  - [x] Only `GET` and `HEAD` are allowed. Everything else gets `405`
  - [x] Requests for any other site name get `421`. This stops bots that scan raw IP addresses
  - [x] Addresses longer than 2,048 characters get `414`
  - [x] Requests that carry a body get `413`
  - [x] Each IP gets 60 requests straight away, then 2 a second. Past that, `429`
  - [x] Probes for things like `/wp-login.php`, `/.env`, `/.git` or `../` get `403`, and that IP is banned for an hour
  - [x] The firewall reads the visitor's IP from `Fly-Client-IP`, which Fly sets itself, so it can't be faked to dodge a ban
- [x] The firewall answers to `codingsqurl.com` and `www.codingsqurl.com`. For any other domain, add it to `ALLOWED_HOSTS` under `[env]` in `fly.toml`, or the firewall will turn its visitors away
- [ ] If the server ever goes live, keep Cloudflare (free plan) in front of it. It absorbs big floods that would overwhelm one small machine. The firewall would then need to read the visitor's IP from Cloudflare, or it would see everyone as a few addresses

## 2. What the server will serve
- [x] Only an explicit list of files can be served. The README, checklists and server code can't be reached, even by guessing
- [x] Only the public site files are copied into the container (`Dockerfile`), so notes never reach the live server
- [x] There's no framework, so there are no automatic admin, docs or debug pages to find
- [x] Missing pages get the plain `404.html`, never an error message showing code or file paths
- [x] Everything from GitHub (repo names, descriptions, contribution counts) is HTML-escaped before it goes on the page

## 3. Browser protections
The Java server sends all of these. The live site has only the Content-Security-Policy, in a meta tag, without the rule against framing, until Cloudflare is on.
- [x] Content-Security-Policy: only this site's files load (plus Google Analytics, once a visitor accepts cookies), the only inline script that can run is `theme.js` (named by its fingerprint), and no other site can frame it
- [x] Strict-Transport-Security, on subdomains too, so browsers never fall back to plain http
- [x] X-Content-Type-Options, Referrer-Policy, Permissions-Policy and Cross-Origin-Opener-Policy
- [x] Refusals from the firewall carry the same headers
- [ ] Once Cloudflare has sent the headers for a few months with no problems, consider adding `; preload` to Strict-Transport-Security
- [ ] Re-scan at securityheaders.com and observatory.mozilla.org after any change to the headers

## 4. The container
- [x] Built on the small `eclipse-temurin` Java 21 JRE `alpine` image. It can run Java but not compile it, so there are fewer programs inside to exploit
- [x] The source code stays in the build step. Only the compiled classes go in the image that runs
- [x] Java's memory is capped so a flood can't push the machine past its 256 MB
- [x] The server runs as a regular user (`web`), not root
- [x] Responses don't announce the server software (Java's built-in server sends no `Server` header)
- [x] No secrets are stored in the image
- [x] The base images are pinned to an exact version and fingerprint in the `Dockerfile`, so a deploy can't silently pull a changed image. Dependabot opens a pull request each month if there's a newer one

## 5. Dependencies
- [x] No libraries at all. The server is built only from what comes with Java 21, so there are no packages to trust or patch
- [ ] Keep Java itself updated: `brew upgrade openjdk@21` on your Mac, and redeploy every month or two so Fly pulls the latest `21-jre-alpine` image with its security fixes
- [ ] Turn on Dependabot alerts, which also watch the Docker base image

## 6. Fly.io
- [x] One small machine that stops when idle, which also limits how much a flood can cost you
- [x] Fly checks `/healthz` every 30 seconds and restarts the server if it stops answering
- [ ] Add a spending limit or billing alert in the Fly dashboard
- [ ] Two-factor login on the Fly account (see `SECURITY-CHECKLIST.md`)
- [ ] Deploy only from your own machine with `fly deploy`. GitHub Actions runs the tests and nothing more: it has no keys, and nothing else holds a Fly token

## 7. Keep it hard
- [x] Automated tests check the firewall, the security headers, what can and can't be reached, and that text from GitHub is escaped (`server/test/`)
- [ ] After every change to the server, run `./run.sh test` and only deploy if it says 0 failed
- [ ] Re-read this list every few months. Anything new you add, like a form, a script or a database, needs its own row here
