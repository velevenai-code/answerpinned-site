#!/usr/bin/env bash
# Legal rule (2026-12-07): app-privacy.html must carry the same body text as privacy.html, and app-terms.html must follow terms.html.
# privacy: compares the visible text of <main> in both files and exits 1 if they differ.
# terms: app-terms.html is intentionally different (no prices), so this only prints a reminder when terms.html was last changed in git after app-terms.html.
# Run from anywhere: scripts/check-app-copies.sh
set -u
cd "$(dirname "$0")/.."
status=0
visible_text() {
python3 - "$1" <<'PY'
import re, sys
from html.parser import HTMLParser
class T(HTMLParser):
    def __init__(s): super().__init__(); s.t = []; s.skip = 0
    def handle_starttag(s, tag, a):
        if tag in ("script", "style"): s.skip += 1
        if tag in ("p", "li", "h1", "h2", "h3", "div", "ul", "ol", "br"): s.t.append("\n")
    def handle_endtag(s, tag):
        if tag in ("script", "style"): s.skip -= 1
    def handle_data(s, d):
        if not s.skip: s.t.append(d)
m = re.search(r"<main.*?</main>", open(sys.argv[1], encoding="utf-8").read(), re.S)
p = T(); p.feed(m.group(0))
lines = [re.sub(r"\s+", " ", l).strip() for l in "".join(p.t).split("\n")]
print("\n".join(l for l in lines if l))
PY
}
a=$(visible_text privacy.html | sha256sum | cut -d' ' -f1)
b=$(visible_text app-privacy.html | sha256sum | cut -d' ' -f1)
if [ "$a" = "$b" ]; then
  echo "OK: privacy.html and app-privacy.html have identical visible text ($a)"
else
  echo "FAIL: privacy.html and app-privacy.html differ. Update app-privacy.html in the SAME commit (Legal rule, 2026-12-07)."
  diff <(visible_text privacy.html) <(visible_text app-privacy.html) | head -20
  status=1
fi
t=$(git log -1 --format=%ct -- terms.html 2>/dev/null || echo 0)
at=$(git log -1 --format=%ct -- app-terms.html 2>/dev/null || echo 0)
if [ "${t:-0}" -gt "${at:-0}" ]; then
  echo "REMINDER: terms.html was changed in git after app-terms.html. Review app-terms.html and update it in the same commit (Legal rule, 2026-12-07)."
else
  echo "OK: app-terms.html is not older than terms.html in git (still review it by hand: it is a price-free copy)."
fi
if grep -q '\$' app-terms.html app-privacy.html app-support.html; then echo "FAIL: a dollar sign is present in an app-*.html page."; status=1; fi
exit $status
