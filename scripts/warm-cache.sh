#!/usr/bin/env bash
# Warm the storefront's page cache: open every page listed in sitemap.xml
# once, so the first real customer after a deploy never waits for a page to
# be built.
#
#   bash scripts/warm-cache.sh                 # the storefront on this server (port 8000)
#   bash scripts/warm-cache.sh http://127.0.0.1:8000
#
# Made for the small production server (1 vCPU, 1 GB RAM):
#   - one page at a time, with a pause between pages (WARM_DELAY seconds);
#   - waits while the server is short of memory (MemAvailable < WARM_MIN_FREE_MB);
#   - only one run at a time (a second run exits at once).
# It downloads the HTML only (like curl always does): no page script runs, so
# product view counts and Google Analytics are NOT affected.
#
# Exit code: 0 when done (failures are listed, not fatal), 1 when the sitemap
# could not be read, so a deploy script never fails because of warming.

set -u

BASE="${1:-${WARM_BASE_URL:-http://127.0.0.1:8000}}"
BASE="${BASE%/}"
SITE="https://tahamsbd.com"
DELAY="${WARM_DELAY:-0.5}"
TIMEOUT="${WARM_TIMEOUT:-30}"
MIN_FREE_MB="${WARM_MIN_FREE_MB:-100}"
LOCK_FILE="${WARM_LOCK_FILE:-/tmp/tahams-warm-cache.lock}"
AGENT="tahams-cache-warmer"

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

# Only one run at a time (where flock exists, i.e. on the Linux server).
if command -v flock >/dev/null 2>&1; then
  exec 9>"$LOCK_FILE"
  if ! flock -n 9; then
    log "Another warm-up is already running; exiting."
    exit 0
  fi
fi

# Pause while the server is short of memory, at most ~1 minute per page.
wait_for_memory() {
  [ -r /proc/meminfo ] || return 0
  local i avail
  for i in $(seq 1 30); do
    avail=$(awk '/^MemAvailable:/ { print int($2 / 1024) }' /proc/meminfo)
    [ -z "$avail" ] && return 0
    [ "$avail" -ge "$MIN_FREE_MB" ] && return 0
    [ "$i" -eq 1 ] && log "Low memory (${avail} MB free), waiting..."
    sleep 2
  done
  log "Memory still low; continuing slowly."
}

# After a restart the storefront needs a moment: wait up to ~2 minutes.
code=000
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w '%{http_code}' -m 10 -A "$AGENT" "$BASE/sitemap.xml")
  [ "$code" = "200" ] && break
  sleep 2
done
if [ "$code" != "200" ]; then
  log "Could not read $BASE/sitemap.xml (HTTP $code). Nothing warmed."
  exit 1
fi

sitemap=$(curl -s -m 60 -A "$AGENT" "$BASE/sitemap.xml")
# <loc>https://tahamsbd.com/...</loc> -> /..., XML escapes undone.
paths=$(printf '%s\n' "$sitemap" \
  | grep -o '<loc>[^<]*</loc>' \
  | sed -e 's#^<loc>##' -e 's#</loc>$##' \
        -e 's#&lt;#<#g' -e 's#&gt;#>#g' -e 's#&quot;#"#g' -e "s#&apos;#'#g" -e 's#&amp;#\&#g' \
  | grep "^$SITE/" \
  | sed "s#^$SITE##")

total=$(printf '%s\n' "$paths" | grep -c .)
if [ "$total" -eq 0 ]; then
  log "The sitemap lists no pages. Nothing warmed."
  exit 1
fi

log "Warming $total pages on $BASE (one at a time, ${DELAY}s apart)..."
start=$(date +%s)
ok=0
failed=0
failures=""
while IFS= read -r path; do
  [ -z "$path" ] && continue
  wait_for_memory
  code=$(curl -s -o /dev/null -w '%{http_code}' -m "$TIMEOUT" -A "$AGENT" "$BASE$path")
  if [ "$code" = "200" ]; then
    ok=$((ok + 1))
  else
    failed=$((failed + 1))
    failures="${failures}  HTTP ${code} ${path}"$'\n'
  fi
  sleep "$DELAY"
done <<< "$paths"

log "Done in $(( $(date +%s) - start ))s: $ok warmed, $failed failed."
[ "$failed" -gt 0 ] && printf 'Failed pages:\n%s' "$failures"
exit 0
