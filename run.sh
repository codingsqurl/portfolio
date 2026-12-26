#!/bin/sh
# Builds and runs the Java server on this computer.
#
#   ./run.sh           start the server at http://127.0.0.1:8000
#   ./run.sh dev       same, but edits show up on refresh (for working on the site)
#   ./run.sh refresh   update the backup cards and graph saved in the HTML files
#   ./run.sh test      run the tests (they never call GitHub)
#   ./run.sh pages     rebuild the GitHub Pages copy with fresh GitHub data and publish it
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
if [ -z "$GITHUB_TOKEN" ] && command -v gh >/dev/null 2>&1; then
  GITHUB_TOKEN="$(gh auth token 2>/dev/null || true)"
  export GITHUB_TOKEN
fi

if [ "$1" = "test" ]; then
  # The tests sit beside the server code but never go in the container.
  rm -rf build-test
  javac -d build-test --release 21 $(find server/src server/test -name '*.java')
  # The agent's answers (brain.js) are JavaScript, so Node runs their tests.
  if command -v node >/dev/null 2>&1; then
    node --test --test-reporter=spec server/test/brain.test.js
  else
    echo "Skipped the agent's tests (server/test/brain.test.js): they need Node."
  fi
  exec java -cp build-test portfolio.AllTests
fi

if [ "$1" = "pages" ]; then
  # Build the static copy, then commit it to the gh-pages branch and push.
  # GitHub Pages publishes that branch within a minute or so.
  rm -rf build-pages .pages-worktree
  java -cp build portfolio.Snapshot build-pages "https://codingsqurl.com/"
  git fetch -q origin gh-pages
  git worktree add -q .pages-worktree origin/gh-pages --detach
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
  git worktree remove .pages-worktree
  rm -rf build-pages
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
