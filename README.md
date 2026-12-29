# portfolio

My web dev portfolio: hand-written HTML and CSS with a little JavaScript (GSAP
animations and a cookie consent banner), and a small Java server that uses only what
comes with Java 21, with no framework or libraries.

Live at https://codingsqurl.com/ (a static copy on GitHub Pages;
see "Deploy" below). It has six pages: the
home page, `/work`, `/activity`, `/resume`, `/contact` and `/terminal`. Each is its own HTML file, and
the frame round them (tabs, terminal, links, statusline) is repeated in each, so change it
in all of them; a test fails if they stop matching.

Going from one tab to another swaps only the page's content (`tabs.js`), so nothing loads again. Code
that runs on a page has to clean up when the page is swapped out: see `startPage(life)` in
`motion.js`. Every page still works on its own, and without JavaScript the tabs are plain links.

## What the server does

This is the Java server, which runs on my computer. The live site is only the files it builds, so
the firewall, the headers and the 10-minute refresh aren't part of it.

- Serves the pages, plus an explicit list of public files. Nothing else in the repo is reachable.
- Fills the work page with cards for my public GitHub repos, plus client work whose repo is private (`PRIVATE` in `Projects.java`; no link to the code) (the home page gets a hand-written entry for Quiet Professional, a private game with screenshots and no link, then the newest two, never this site's own repo: `NOT_ON_HOME`), refreshed every 10 minutes.
- Draws my GitHub contribution graph for the current year (January to December, like picking the year on my GitHub profile) in the site's own green, refreshed every 10 minutes. With a `GITHUB_TOKEN` that has the `read:user` permission it includes private work, so it matches my profile exactly. `./run.sh` uses my `gh` login for that automatically; on Fly.io, set it with `fly secrets set GITHUB_TOKEN=...` (a classic token with only `read:user`).
- Runs every request through a firewall (`server/src/portfolio/Firewall.java`) that blocks floods, scanners and anything that isn't a plain page visit.
- Never makes a visitor wait for GitHub: they get the copy there is, and a fresh one is made in the background.
- Sends the security headers and caching rules with every response.
- Logs each request with the time, how long it took and the browser, and errors with their full stack trace.

## Security

The live site is static files on GitHub Pages, over https, with a strict Content-Security-Policy in
a meta tag on every page. GitHub Pages can't send the server's other security headers. Cloudflare will add
them once it's switched on in front, which hasn't happened yet.

- `docs/cloudflare.md`: the Cloudflare settings and headers, and the steps to switch it on.
  `sh docs/check-cloudflare.sh` checks what's really live
- `CHECKLIST.md`: going live
- `SECURITY-CHECKLIST.md`: accounts, devices, phishing and what to do if something goes wrong
- `HARDENING-CHECKLIST.md`: the server, container, firewall and Fly.io setup

## Work on the design

Run `./run.sh dev`, open http://127.0.0.1:8000, and refresh after each save.

After changing `resume.html`, run `./run.sh resume` to print it to `resume.pdf` again (it needs
Chrome). The share picture, `og-image.png`, is a picture of `art/og-image.html`. Anything marked
`TODO` in a comment is waiting for a fact from me; visitors never see those.

The colours are all at the top of `style.css`, once for each colour scheme: `rasta` (the one
visitors get) and `quiet`. `theme.js` switches them and remembers the choice in the browser.
The switch is in the statusline on computers and in the links sheet on phones, or type
`:colorscheme quiet` to the agent.

## Run the real server locally

You need Java 21 (`brew install openjdk@21`). Then:

```
./run.sh
```

Then open http://127.0.0.1:8000. After changing a `.java` file, stop it with
Ctrl-C and run it again.

To update the backup project cards and contribution graph saved in the HTML files
(what the site shows if GitHub can't be reached):

```
./run.sh refresh
```

## The code

All in `server/src/portfolio/`:

- `Server.java`: starts the server, picks the page for each address, adds the headers
- `Firewall.java`: turns away bad requests before they reach the site
- `Projects.java`: the project cards, from GitHub's list of repos
- `Contributions.java`: the contribution graph
- `Network.java`: the network of my projects (`network.js` draws it). The Discord link in the middle is `DISCORD_URL` at the top
- `Json.java`: reads GitHub's repo list (Java has no JSON reader built in)
- `Html.java`: makes text from GitHub safe to put in the page
- `Minify.java`: takes the comments out of the pages, styles and scripts as they're sent, so they load faster
- `Refresh.java`: what `./run.sh refresh` runs

## Deploy (GitHub Pages)

The live site is a static copy on GitHub Pages at
https://codingsqurl.com/, published from the `gh-pages` branch
(GitHub Actions runs the tests, but never publishes). To publish changes, and to update its cards and
contribution graph with the latest from GitHub:

```
./run.sh pages
```

It only publishes the latest `main` with nothing uncommitted, and only if every test passes.
It's live a minute or so later. It can't refresh itself, so the GitHub data is
as fresh as the last time this ran. My `gh` login is used only while it builds,
so the graph includes private work; the token never goes in the published files.

## Tests

```
./run.sh test
```

The Java tests are in `server/test/portfolio/`, using a small runner (`Check.java`) instead
of a test library. They start a real copy of the server and send it real
requests, so they cover:

- The firewall: every kind of request it refuses, bans, rate limits, and that
  real visitors still get through
- The security headers (and that the list for Cloudflare matches), caching, gzip, HEAD and 304 replies
- That nothing outside the public files can be reached
- That text from GitHub is escaped before it reaches the page
- The JSON reader, the project cards and the contribution graph

- That pages never wait for GitHub, and keep the last good data if it goes down
- The agent, both the built-in answers and the optional AI (these need Node)
- The pages in a real Chrome: my name shows and the top bar fits at phone sizes, and the
  colour schemes switch and are remembered (needs Node and Chrome)

They never call GitHub, so they work offline. They also run on every pull request
(`.github/workflows/test.yml`).

## Running the server on Fly.io (not in use)

The Java server can also run on Fly.io, with its firewall and a refresh every
10 minutes. It isn't deployed right now. To use it later:

```
fly apps create codingsqurl
fly deploy
```

Fly builds the container on its own servers, so Docker doesn't need to be running.
