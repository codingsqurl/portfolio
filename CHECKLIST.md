# Going live checklist

Your site is plain HTML and CSS with no forms, no JavaScript and no server code, so there is very little to hack on the page itself. The real risks are the accounts around it: GitHub, your domain and your host. If someone gets into one of those, they can replace the whole site.

## 1. Lock down your accounts first
- [ ] Turn on two-factor login for GitHub, using an authenticator app or a passkey rather than SMS
      (GitHub → Settings → Password and authentication)
- [ ] Save the GitHub recovery codes somewhere safe, like a password manager
- [ ] Use a password manager with a unique password for each account (GitHub, domain, host, email)
- [ ] Turn on two-factor login for the email account these logins use. Whoever controls that email can reset everything else
- [x] Set your commit email to your GitHub noreply address so your real email isn't public in the commit history
      `git config --global user.email "254838988+codingsqurl@users.noreply.github.com"`
      (the exact address is under GitHub → Settings → Emails)
- [ ] Turn on GitHub → Settings → Emails → "Block command line pushes that expose my email"

## 2. Clean up the repo before it goes public
- [x] Decide whether the repo stays private. Cloudflare Pages and Netlify can deploy a private repo for free. GitHub Pages needs a public repo unless you pay for GitHub Pro
- [x] Remove `.claude/launch.json` from git, or ignore it. It's harmless, but it's local tooling that shouldn't be published
      `git rm --cached -r .claude` then add `.claude/` to a new `.gitignore`
- [x] Add a `.gitignore` covering `.DS_Store`, `.claude/`, `.env` and `node_modules/`
- [x] Check that no secrets, keys or private notes are anywhere in the git history
- [ ] Protect the `main` branch so it can't be force-pushed or deleted (it isn't yet: GitHub shows no rules on it as of December 2026)
      (repo → Settings → Rules → add a ruleset for `main`)

## 3. Host: GitHub Pages
The live site is a static copy on GitHub Pages, published with `./run.sh pages`. The Java server can also run on Fly.io, but isn't deployed (see the README).
- [x] Choose a host: **GitHub Pages**, with Cloudflare to go in front for the security headers (`docs/cloudflare.md`)
- [x] Publish the site and confirm it loads at https://codingsqurl.com/

## 4. Domain
- [x] Buy a domain from a registrar that doesn't charge a markup: `codingsqurl.com`, at Cloudflare
- [ ] Turn on two-factor login at Cloudflare. It holds the domain, the DNS and soon the headers
- [x] Turn on registrar lock (transfer lock) so nobody can move the domain away from you
- [ ] Check WHOIS privacy is on, so your name, address and phone number aren't public
- [ ] Check auto-renew is on. An expired domain can be bought by someone else, who then serves whatever they want on it
- [x] Point the domain at your host and add it as a custom domain there
- [x] Decide between `www` and the bare domain, and redirect the other one to it (`www` goes to `codingsqurl.com`)

## 5. HTTPS
- [x] Confirm GitHub issued a certificate and the site loads over `https://`
- [x] Force all `http://` traffic to redirect to `https://` (Enforce HTTPS, in the repo's Pages settings)
- [ ] Turn on HSTS so browsers never try plain http again. It comes with the Cloudflare headers in step 6
- [ ] By 1 March 2027, if Cloudflare is on: help GitHub renew its certificate, which runs out on 25 March (steps in `docs/cloudflare.md`)

## 6. Security headers
GitHub Pages can't send these, so the live site doesn't have them yet. The Java server sends them (`SECURITY_HEADERS` in `server/src/portfolio/Server.java`), and Cloudflare will add the same ones to the live site.
- [x] Put the Content-Security-Policy in a meta tag on every live page. Loosen it if you later add Google Fonts, scripts or embeds, or they'll be blocked
- [ ] Switch on Cloudflare, following `docs/cloudflare.md`, for the Content-Security-Policy, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy, X-Frame-Options and Strict-Transport-Security headers
- [ ] Run `sh docs/check-cloudflare.sh` until everything passes. Only then may the site or the docs say the headers are live
- [ ] Check that the page still looks right with the headers on (open the browser console and look for blocked resources)
- [ ] Scan the live site at securityheaders.com and aim for an A
- [ ] Scan it at observatory.mozilla.org as well

## 7. Things that make it feel like a real site
- [x] Favicon (`favicon.ico` or an SVG icon) linked in `<head>`
- [x] Open Graph tags (`og:title`, `og:description`, `og:image`) so links look good when shared
- [x] A `404.html` page
- [x] `robots.txt` and a `sitemap.xml`
- [x] Add `rel="noopener"` to any link that opens in a new tab (`target="_blank"`)
- [ ] A real way to contact you. A `mailto:` link is the simplest and needs no server. If you add a contact form later, use a form service with spam protection rather than building your own backend
- [ ] Test on your phone, plus at least Safari and Chrome
- [ ] Run Lighthouse in Chrome DevTools and fix anything flagged under accessibility or performance
- [ ] Compress images and set `width` and `height` on them

## 8. Getting found on Google
Done in the code:
- [x] A title and description that name the role and main tools employers search for
- [x] A canonical address, so Google knows which copy of the site is the official one
- [x] Structured data (schema.org Person) linking the site to my GitHub and other profiles
- [x] `sitemap.xml`, listed in `robots.txt`
- [x] Link previews (Open Graph) with a title, description and image
- [x] Fast, readable on phones, no broken links, and the 404 page is hidden from search

Yours to do (Google needs your own account for these):
- [ ] Add the site in Google Search Console (search.google.com/search-console): choose "URL prefix", enter the live address, pick the "HTML tag" check, and send Claude the `google-site-verification` code to add to the page
- [ ] Once it's verified, submit the sitemap there (`sitemap.xml`) and use "Request indexing" on the home page. Google usually lists a new site within a few days to a couple of weeks
- [ ] Do the same in Bing Webmaster Tools (bing.com/webmasters). It can import straight from Google Search Console, and it covers DuckDuckGo and Yahoo too
- [ ] Link the site everywhere you have a profile: GitHub (Settings → Profile → URL), LinkedIn, Discord. Every link to it helps Google trust it
- [ ] When you move to Fly.io or your own domain, add the new address in Search Console too. The canonical tag and sitemap update themselves

## 9. After launch
- [ ] Set up a free uptime check, such as UptimeRobot, that emails you if the site goes down
- [ ] Turn on GitHub Dependabot alerts (repo → Settings → Advanced Security). They only send alerts, and no code runs. The server has no libraries, so they matter less now, but they also cover the Docker base image
- [ ] Look over your GitHub, registrar and host accounts every few months: active sessions, connected apps and access tokens
- [ ] Re-scan the security headers whenever you add a script, font or embed
