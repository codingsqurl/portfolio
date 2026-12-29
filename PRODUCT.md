# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences, weighted equally:

- **Employers:** hiring managers and recruiters looking at a self-taught full-stack developer who is open to work. They skim, often on a phone, and look for proof over claims.
- **Small-business clients:** owners who might want a site, a staff portal or tools built. They want to see real work for businesses like theirs.

Both arrive cold, usually from a shared link, GitHub or LinkedIn, and decide within a few screens whether this person is worth remembering.

## Product Purpose

A personal portfolio for Abel Garcia, aka "coding_squrl", a self-taught full-stack developer who builds websites, web apps and tools for small businesses and also works in the terminal. It exists to make people remember the person behind the work and to send them to the work itself.

Success, as confirmed:

1. **Remember me:** the visitor leaves with a distinct impression of the person (the squirrel, the terminal, the personality).
2. **Check my GitHub:** the visitor goes to the repos and code as proof.
3. **Support me:** the visitor follows, or buys a coffee (buymeacoffee.com/coding_squrl).

The page also says "Open to work", and its contact section points to GitHub. Reaching out to hire wasn't chosen as a success measure, so how much weight to give a direct hiring call to action is an open decision.

## Positioning

The whole site is a working demonstration of the person's craft. It's laid out as an agentic coding session in Neovim, with a live terminal page. A hand-written Java server with no framework builds the live copy, and can also serve the site itself, behind its own firewall. The live GitHub data is real, and the projects were shipped for real small-business clients. A template portfolio can't truthfully copy any of this.

## Operating Context

- Visitors read it in a browser on desktop and phones. On phones, the statusline is the only fixed bar: it links back to the page tabs and to the `:terminal` page, and opens the agent and links as sheets.
- Live at https://codingsqurl.com/ (a static copy on GitHub Pages, published with `./run.sh pages`, which is the only refresh of its GitHub data). The Java server (`./run.sh`) refreshes project cards and the contribution graph from GitHub every 10 minutes when it's running.
- Pages: home (`index.html`: intro, about, strengths and the newest projects), work (`work.html`: three case studies, every project, then contact), activity (`activity.html`), resume (`resume.html`, also printed as `resume.pdf`), contact (`contact.html`), the terminal page (`terminal.html`), and the 404 page (`404.html`). Phones and computers get the same pages.

## Capabilities and Constraints

- **Every page as an nvim session:** the tabline is the nav, the editor holds the content, an agent pane answers questions about the work, a terminal runs a command per section, and a statusline sits at the bottom.
- **Live data:** project cards from public GitHub repos, and the contribution graph for the current year (3D, 2D and ASCII views), including private work via the `gh` login at build time. The token never ships.
- **Speed:** the headline and buttons show with the first paint, and nothing may hide them to animate them in. `Server.finish` puts the styles inside each page, preloads the font and takes the comments out, for the server and the GitHub Pages copy alike.
- **Project network:** the top of the activity page is a 3D graph with no box round it (network.js, no library): Discord in the middle, public projects around it, and the languages, tools and topics they share.
- **Motion:** GSAP, plus ascii.js, which draws the ASCII intro (squirrel solving a Rubik's cube on its monitor), heading decodes, the ASCII graph and the 404 scene. The intro, the heading decodes and the agent's typed opening play once a visit (session storage), then show finished. The cube is drawn by a worker, and everything rests while it can't be seen or the page is scrolling. Everything works without JavaScript. Reduced motion is honoured throughout.
- **Security (binding):** a strict Content Security Policy (the only inline script allowed is `theme.js`, which picks the colour scheme before anything is drawn, named by its fingerprint in the policy; the only inline styles allowed are the page's own copy of `style.css`, named by its fingerprint in the policy, and the 404 page's), no outside scripts until cookies are accepted (GA4 only after consent), and only whitelisted files are served (`Server.PUBLIC_FILES`, `Snapshot.FILES`). New public files must be added to both. On the live site the policy is a meta tag. The other security headers will come from Cloudflare, and the site mustn't claim them until `docs/check-cloudflare.sh` passes (`docs/cloudflare.md`).
- **Stack in use:** hand-written HTML, CSS and JavaScript with no build step to run (the server takes out the comments as it sends them), and a Java 21 server using only the standard library. This is how it's built today, but it wasn't confirmed as a hard rule for future work.

## Brand Commitments

- **Name:** Abel Garcia, aka "coding_squrl". `coding_squrl` is the brand in the logo, tabs and page titles; the real name is in the home hero, the About answer, the contact page, the resume heading, the structured data and meta author. Nothing more personal than that (no phone, address or other email).
- **Identity (binding):** the terminal/Neovim coding-session concept and the squirrel persona (`squirrel.png`: a hacker squirrel with headphones at a laptop) are the site's identity. Future work keeps them.
- **Voice:** plain, direct, first person, honest about weaknesses ("Knowing when to stop polishing"). It reads like someone who'd rather ship than talk about it.
- **Code comments (binding):** plain-English comments that explain the why, readable by a beginner, in HTML, CSS, JS and Java alike. New code follows the same style.

## Evidence on Hand

- Client work: Woodchuckers (private repo; marketing site and staff portal for a Colorado Springs tree service, a Next.js port of a Go server on the same SQLite database), EandE (site for an electrical and property maintenance crew), woodlinktree (bilingual link-in-bio), and a mobile notary's CRM mentioned in the copy.
- This site itself, with its source public at github.com/codingsqurl/portfolio.
- The live GitHub contribution graph and activity overview.
- Links: GitHub, LinkedIn, Discord, Buy Me a Coffee.
- The squirrel artwork: `squirrel.png`, currently a 96px copy. A full-size original is to be supplied.
- No client testimonials, metrics or press exist. Don't invent any. The testimonials section on the home page stays hidden until there are real quotes.

## Product Principles

1. **Show, don't claim.** Every strength points at real, checkable proof: a repo, a live site, the graph, the site's own engineering.
2. **The site is the portfolio piece.** Its craft, security and performance are part of the pitch, so they can't regress.
3. **Memorable, then useful.** Personality leads (squirrel, terminal, ASCII), but the work and the links stay one move away for a skimming visitor.
4. **Private and safe by default.** Nothing third-party runs without consent, and nothing is reachable that isn't meant to be.
5. **Legible to learners.** The code is written to be read, with comments that teach.

## Accessibility & Inclusion

What the site already does, to be kept: it works without JavaScript, decorative motion is hidden from screen readers, reduced-motion preferences get still or minimal versions, there's a skip link and visible focus rings, and phone layouts have no sideways scroll.
