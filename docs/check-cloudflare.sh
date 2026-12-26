#!/bin/sh
# Checks the live site really sends the headers listed in docs/cloudflare.md. It only reads.
#
#   sh docs/check-cloudflare.sh
#
# It prints one line per check, and exits with an error if any fails. Before Cloudflare is
# switched on, most of them should fail.
cd "$(dirname "$0")"
SITE="https://codingsqurl.com"
GITHUB_IP="185.199.108.153" # one of GitHub Pages' own addresses, to look behind Cloudflare
failed=0

ok()   { echo "  ok    $1"; }
fail() { echo "  FAIL  $1"; failed=1; }

# The value of one header in $headers. If it was sent twice, both values come back, so a
# duplicate doesn't match either.
value_of() {
  printf '%s\n' "$headers" | awk -v name="$1" '
    { colon = index($0, ":") }
    colon && tolower(substr($0, 1, colon - 1)) == tolower(name) {
      value = substr($0, colon + 1); sub(/^ +/, "", value); print value
    }'
}

# The list of headers, straight from the document, so there's only one copy of it.
expected="$(sed -n '/^```headers$/,/^```$/p' cloudflare.md | grep -v '^```')"
[ -n "$expected" ] || { echo "No headers found in docs/cloudflare.md" >&2; exit 1; }

# Every page, a script, the PDF, and an address that doesn't exist.
for path in / /work /activity /resume /contact /terminal /motion.js /resume.pdf /no-such-page; do
  echo "$SITE$path"
  headers="$(curl -sI -m 20 "$SITE$path" | tr -d '\r')"
  want=200
  [ "$path" = /no-such-page ] && want=404
  status="$(printf '%s\n' "$headers" | awk 'NR == 1 { print $2 }')"
  [ "$status" = "$want" ] && ok "answers $want" || fail "answers $want (got: ${status:-nothing})"
  [ -n "$(value_of cf-ray)" ] && ok "comes through Cloudflare" || fail "comes through Cloudflare"
  # A here-document, not a pipe, so "failed" is still set after the loop.
  while IFS= read -r line; do
    name="${line%%: *}"
    if [ "$(value_of "$name")" = "${line#*: }" ]; then ok "$name"; else
      fail "$name (got: $(value_of "$name"))"
    fi
  done <<LIST
$expected
LIST
done

echo "Redirects"
for from in http://codingsqurl.com/ http://www.codingsqurl.com/ https://www.codingsqurl.com/; do
  end="$(curl -sIL -m 20 -o /dev/null -w '%{http_code} %{url_effective}' "$from")"
  [ "$end" = "200 $SITE/" ] && ok "$from" || fail "$from (ended at: $end)"
done

echo "The home page itself"
page="$(curl -s -m 20 "$SITE/")"
case "$page" in
  *"'unsafe-inline'"*) fail "still has its own stricter policy (it allows any inline code)" ;;
  *'http-equiv="Content-Security-Policy"'*"'sha256-"*) ok "still has its own stricter policy" ;;
  *) fail "still has its own stricter policy" ;;
esac
case "$page" in
  *email-protection*|*cloudflareinsights*|*rocket-loader*|*/cdn-cgi/*) fail "nothing added by Cloudflare" ;;
  *'mailto:squrl@codingsqurl.com'*) ok "nothing added by Cloudflare" ;;
  *) fail "nothing added by Cloudflare (the email link is missing)" ;;
esac

# Full (strict) stops working if this certificate runs out. See "renew GitHub's certificate".
echo "GitHub's certificate, behind Cloudflare"
for host in codingsqurl.com www.codingsqurl.com; do
  cert="$(openssl s_client -connect "$GITHUB_IP:443" -servername "$host" </dev/null 2>/dev/null | openssl x509 2>/dev/null)"
  ends="$(printf '%s\n' "$cert" | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)"
  if [ -n "$cert" ] && printf '%s\n' "$cert" | openssl x509 -noout -checkend 2592000 >/dev/null; then
    ok "$host has 30 days or more left (ends $ends)"
  else
    fail "$host has 30 days or more left (ends ${ends:-unknown})"
  fi
done

echo
if [ "$failed" = 0 ]; then echo "Everything is live."; else echo "Not everything is live. See FAIL above."; fi
exit "$failed"
