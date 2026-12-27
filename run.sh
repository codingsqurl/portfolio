#!/bin/sh
# Builds and runs the Java server on this computer.
#
#   ./run.sh           start the server at http://127.0.0.1:8000
#   ./run.sh dev       same, but edits show up on refresh (for working on the site)
#   ./run.sh refresh   update the backup cards and graph saved in the HTML files
#   ./run.sh test      run the tests (they never call GitHub)
#   ./run.sh resume    make resume.pdf again, after changing resume.html (needs Chrome)
#   ./run.sh pages     test, then rebuild the GitHub Pages copy with fresh GitHub data and publish
#                      it. Only from an up-to-date main with nothing uncommitted.
#
# It needs Java 21: brew install openjdk@21
set -e
cd "$(dirname "$0")"

# Use Homebrew's Java if it isn't already on the PATH.
if [ -x /opt/homebrew/opt/openjdk@21/bin/javac ]; then
  PATH="/opt/homebrew/opt/openjdk@21/bin:$PATH"
fi

# Compile every .java file into build/. It takes a second or two.
rm -rf build
javac -d build --release 21 $(find server/src -name '*.java')

# Use my GitHub login (from the gh tool), so the contribution graph includes private
# work like my profile does. The token is only used to ask GitHub; it never goes into
# the page or the published files. The tests don't use it: they never call GitHub.
#
# My gh login can do far more than this needs (it can change my repos). To give the server
# only what it uses, make a classic token with just read:user ticked, at
# https://github.com/settings/tokens, and set GITHUB_TOKEN to it: then gh isn't asked.
# The Fly.io server must only ever get a token like that, never the gh login.
if [ -z "$GITHUB_TOKEN" ] && command -v gh >/dev/null 2>&1; then
  GITHUB_TOKEN="$(gh auth token 2>/dev/null || true)"
  export GITHUB_TOKEN
fi

run_tests() {
  # The tests sit beside the server code but never go in the container.
  rm -rf build-test
  javac -d build-test --release 21 $(find server/src server/test -name '*.java')
  # The agent's answers (brain.js) and its AI (worker.js) are JavaScript, so Node runs their tests.
  if command -v node >/dev/null 2>&1; then
    # browser.test.js opens the pages in Chrome, to check the phone bar, the colour schemes, what
    # plays once a visit, and that the page rests when nothing moves.
    node --test --test-reporter=spec server/test/brain.test.js server/test/worker.test.js server/test/browser.test.js
  else
    echo "Skipped the agent's and the browser's tests (server/test/*.test.js): they need Node."
  fi
  java -cp build-test portfolio.AllTests
}

if [ "$1" = "test" ]; then
  run_tests
  exit 0
fi

# Prints resume.html to resume.pdf, using the print styles at the end of style.css. It prints a
# copy with the scripts taken out, because the heading's animation would be caught halfway.
# Set CHROME if yours is somewhere else.
if [ "$1" = "resume" ]; then
  CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
  trap 'rm -f .resume-print.html' EXIT
  grep -v '<script src=' resume.html > .resume-print.html
  "$CHROME" --headless --no-pdf-header-footer \
    --print-to-pdf="$PWD/resume.pdf" "file://$PWD/.resume-print.html"
  exit 0
fi

if [ "$1" = "pages" ]; then
  # What goes live must be exactly what's on GitHub's main, so it's always been reviewed and
  # anyone can see what's running. Stop if this copy is anything else.
  git fetch -q origin main gh-pages
  if [ -n "$(git status --porcelain)" ]; then
    echo "Not published: there are changes here that aren't committed." >&2
    git status --short >&2
    exit 1
  fi
  if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
    echo "Not published: this isn't the latest main. Run: git switch main && git pull" >&2
    exit 1
  fi

  # A failing test stops here, before anything is built or pushed.
  run_tests

  # Build the static copy, then commit it to the gh-pages branch and push.
  # GitHub Pages publishes that branch within a minute or so.
  # Whatever happens from here, tidy up on the way out, so a run that was stopped halfway
  # can't get in the way of the next one.
  tidy() {
    git worktree remove --force .pages-worktree 2>/dev/null || true
    rm -rf .pages-worktree build-pages
    git worktree prune
  }
  tidy
  trap tidy EXIT
  java -cp build portfolio.Snapshot build-pages "https://codingsqurl.com/"
  git worktree add -q .pages-worktree origin/gh-pages --detach
  # Empty the old copy first, so a file that's gone from the site is gone from the live one too.
  # (git keeps the history, and .git stays: only the files are swapped.)
  find .pages-worktree -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
  cp -R build-pages/. .pages-worktree/
  cd .pages-worktree
  git add -A
  if git diff --cached --quiet; then
    echo "GitHub Pages is already up to date."
  else
    git commit -q -m "Refresh the GitHub Pages copy with the latest GitHub data"
    git push -q origin HEAD:gh-pages
    echo "Published. It'll be live at https://codingsqurl.com/ in a minute or so."
  fi
  cd ..
  exit 0
fi

# Dev mode: edits to the HTML, CSS and JS show up on a normal refresh.
if [ "$1" = "dev" ]; then
  DEV=1 HOST="${HOST:-127.0.0.1}" PORT="${PORT:-8000}" exec java -cp build portfolio.Server
fi

if [ "$1" = "refresh" ]; then
  exec java -cp build portfolio.Refresh
fi
HOST="${HOST:-127.0.0.1}" PORT="${PORT:-8000}" exec java -cp build portfolio.Server
