# Cloudflare in front of GitHub Pages

**Status: not switched on yet (checked 26 December 2026).** Until `sh docs/check-cloudflare.sh`
passes, the live site sends none of the headers below, and nothing may say it does. What it has
today is the Content-Security-Policy in a `<meta>` tag on each page, and https from GitHub.
When the check passes, change this paragraph and tick the boxes in `CHECKLIST.md` section 6.

GitHub Pages can't send headers of our choosing. Cloudflare can add them on the way past: visitors
reach Cloudflare, Cloudflare fetches the page from GitHub Pages, and one rule adds the headers.
GitHub Pages stays the host, and `./run.sh pages` still publishes. The free plan covers all of it.

## Where things stand

- The domain is registered at Cloudflare, and its DNS is already there (`apollo` and `robin`
  `.ns.cloudflare.com`). There are no nameservers to move and nothing to change at a registrar.
- The website's records point straight at GitHub ("DNS only", grey cloud), so Cloudflare
  isn't handling the visits yet.
- GitHub's certificate covers `codingsqurl.com` and `www`, and runs out on **25 March 2027**.

## The headers

One rule sends these on every response. `SnapshotTest` checks they match `SECURITY_HEADERS` in
`Server.java`, and `check-cloudflare.sh` compares the live site with this same list. After
changing one here, change it in the Cloudflare rule too: nothing does that for you.

```headers
Content-Security-Policy: default-src 'self'; img-src 'self' data: https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Frame-Options: DENY
```

- **Why the header says `'unsafe-inline'` for styles and scripts:** each page carries its styles and
  `theme.js` inside it, and its meta tag names their exact fingerprints. Those change whenever the
  files do, so a copy in Cloudflare would go stale, and the next publish would lose its styles or
  its colour switch. Browsers enforce the header and the meta tag together, so the meta tag's
  stricter rule still wins on every page: no other inline script can run. Never take the meta tag
  out. Everything else matches it, plus `frame-ancestors`, which only works as a header. A
  scanner that only reads headers may mark this down.
- **`X-Frame-Options`** says the same as `frame-ancestors 'none'`, for old browsers.
- **`Strict-Transport-Security`** makes browsers refuse plain http for a year, on every subdomain
  too. It can't be taken back quickly, so any subdomain added later has to have https.
- If the AI agent is ever switched on (`AGENT_ORIGIN` in `Server.java`), its address has to go in
  `connect-src` here and in the Cloudflare rule, or browsers will block it.

## Switching it on

The order matters. Steps 1 to 4 change nothing for visitors, because the records are still grey.
All of it is at dash.cloudflare.com, on `codingsqurl.com`.

1. **Check the certificate is ready.** SSL/TLS → Edge Certificates: the Universal certificate for
   `codingsqurl.com` and `*.codingsqurl.com` must say **Active**. If it doesn't, wait. Going on
   without it would show visitors a certificate error.
2. **Set the encryption.** SSL/TLS → Overview → Configure → Custom SSL/TLS → **Full (strict)**.
   Never "Flexible": GitHub redirects http to https, so it would loop forever.
3. **Settings to change:**
   - SSL/TLS → Edge Certificates: **Always Use HTTPS on**. Leave the HSTS setting there off,
     because the rule below sends that header.
   - Caching → Configuration: Browser Cache TTL to **Respect Existing Headers**, so browsers
     don't keep old files longer than GitHub says.
   - Security → Settings: **Email Address Obfuscation off**. It rewrites the email links and
     adds a script to the pages.
   - Leave Rocket Loader, Bot Fight Mode and the "Add security headers" managed transform off.
     The first two add scripts, and the last sends different values from ours.
4. **Add the headers.** Rules → Overview → Create rule → **Response Header Transform Rule**.
   Name it `Security headers`, choose **All incoming requests**, and for each of the eight lines
   above choose **Set static**, with the part before the first colon as the name and the rest as
   the value. Then Deploy.
5. **Turn on `www` first.** DNS → Records → edit `www` → Proxied (orange cloud) → Save. Wait
   five minutes and open https://www.codingsqurl.com/. It should land on https://codingsqurl.com/.
6. **Turn on the main address.** Do the same for every `codingsqurl.com` record of type A, AAAA or
   CNAME, one straight after another. Don't touch the MX and TXT records: they're the email.
7. **Check it.** Wait five minutes, then run `sh docs/check-cloudflare.sh`. Open the site and the
   resume PDF in a browser too, and look for blocked files in the console.
8. **Turn off Web Analytics** if Cloudflare switched it on: Web Analytics → Manage site → Disable.
   It adds a script that our policy blocks anyway.

**To undo it:** set the same records back to DNS only (grey cloud). Visitors go straight to GitHub
again within about five minutes, over GitHub's own certificate. So don't let that one run out.

### The DNS records

These are already right except for the cloud. Only change that.

| Type | Name | Content | Cloud |
|---|---|---|---|
| A | `@` | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` (one record each) | Proxied |
| AAAA | `@` | `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153` (one record each) | Proxied |
| CNAME | `www` | `codingsqurl.github.io` | Proxied |

If `@` is a single CNAME to `codingsqurl.github.io` instead, that's fine: Cloudflare turns it into
those same addresses ("CNAME flattening"). Leave it as it is and make it Proxied.

## What has to stay on GitHub

In the repo's Settings → Pages: the source (`gh-pages`, `/`), the custom domain `codingsqurl.com`,
and **Enforce HTTPS** ticked. Once Cloudflare is on, GitHub may warn that the domain isn't pointing
at it. That's expected. Don't remove the domain or untick anything to make the warning go away:
removing the domain can take the site down.

## Before 25 March 2027: renew GitHub's certificate

This is the one real catch. Full (strict) needs GitHub's certificate to be valid, and GitHub's own
[domain check](https://github.com/github/pages-health-check/blob/main/lib/github-pages-health-check/domain.rb)
(`https_eligible?`) counts a domain as not eligible for one while it points at anyone else's
addresses, Cloudflare's included. So expect it not to renew by itself. If it runs out, visitors
get Cloudflare's error 526 instead of the site.

`check-cloudflare.sh` fails when there are fewer than 30 days left. Set a reminder for
**1 March 2027**, and again for each new date after that:

1. Set the website's records to DNS only (grey). The site stays up, without the added headers.
2. Wait until this shows a later date. It can take a day or more:
   `gh api repos/codingsqurl/portfolio/pages --jq .https_certificate`
3. If it hasn't moved after two days, in Settings → Pages remove the custom domain and add the
   same one straight back, which asks GitHub for a new certificate. The site can be down for
   a few minutes, and Enforce HTTPS may need ticking again.
4. Set the records back to Proxied, and run the check.

If it's ever about to run out and won't renew, changing Full (strict) to **Full** keeps the site up,
because Full doesn't check the certificate's date. Change it back once it's renewed.
