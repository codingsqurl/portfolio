# Splitting the portfolio into pages

**Why:** each page should be short and get straight to the point, on phones and computers.

**What Abel decided:** the site is multipage at every width; contact sits at the end of the
work page and also keeps its own page; about lives with the intro on the home page.

| Address | File | What's on it |
|---|---|---|
| `/` | `index.html` | Intro, about, strengths, the three newest projects with a description |
| `/work` | `work.html` | All projects, then contact |
| `/activity` | `activity.html` | Contribution graph and tools |
| `/contact` | `contact.html` | Email, GitHub and the other links |
| `/terminal` | `terminal.html` | Unchanged, apart from its tabs |

## Rules

- Every page keeps the same frame: tabs, agent, terminal, links, statusline. The open page's
  tab is marked in the HTML, so it works without JavaScript.
- Each page ends with a link to the next one.
- The agent reads its answers from the page that holds them, fetching it when it isn't the
  one that's open, and links there. Nothing is made up.
- Old links (`/#work`, `/#activity`, `/#contact`) forward to the new pages.
- Each page has its own title, summary, official address and sitemap entry.
- Projects and the graph still refresh from GitHub, on the server and in the Pages copy.

## Approaches

1. **One hand-written file per page (chosen).** Fits how the site is made: no build step, and
   each file can be read or opened on its own. The shared frame is repeated, so a test fails
   if the copies drift apart.
2. **Java glues shared parts into templates.** No repetition, but the files stop being
   complete pages and the code gets harder to follow.
3. **One file, with a script hiding the other sections.** Least work, but it isn't really
   multipage: no separate search listings, and nothing without JavaScript.

## Calls made while building (not Abel's)

- "All projects" lifts the four-project limit. `proposals` and `stash-and-ship-preview` stay
  off the page, since they're client proposals and a preview rather than finished projects.
- Built on top of the phone branch (PR 3), as its own pull request.
