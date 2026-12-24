#!/usr/bin/env bash
# Vibe Shipped MCP Context-Tax PR Audit
# Zero-dependency: needs only bash, curl and standard coreutils (all on GitHub-hosted runners).
# Sends the repo's MCP config(s) to https://vibeshipped.io/api/audit and reports the
# context-token cost (tools/list) and A-F grade.
set -uo pipefail

API_URL="${VS_AUDIT_API_URL:-https://vibeshipped.io/api/audit}"
IN_CONFIG_PATH="${INPUT_CONFIG_PATH:-mcp.json}"
IN_MAX_TOKENS="${INPUT_MAX_TOKENS:-}"
IN_FAIL="${INPUT_FAIL_ON_EXCEED:-false}"
IN_COMMENT="${INPUT_POST_COMMENT:-true}"
MARKER="<!-- vibeshipped-mcp-context-tax-audit -->"

WORK="${RUNNER_TEMP:-/tmp}/vibeshipped-mcp-audit"
mkdir -p "$WORK"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"

lower() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }
fail() { echo "::error::$*"; exit 1; }

set_output() {
  [ -n "${GITHUB_OUTPUT:-}" ] && printf '%s=%s\n' "$1" "$2" >> "$GITHUB_OUTPUT"
  return 0
}

# ---------------------------------------------------------------- inputs
IN_MAX_TOKENS="$(printf '%s' "$IN_MAX_TOKENS" | tr -d ' _,')"
if [ -n "$IN_MAX_TOKENS" ] && ! printf '%s' "$IN_MAX_TOKENS" | grep -Eq '^[0-9]+$'; then
  fail "max-tokens must be a whole number, got '$IN_MAX_TOKENS'."
fi
case "$(lower "$IN_FAIL")" in true|1|yes) FAIL_ON_EXCEED=1 ;; *) FAIL_ON_EXCEED=0 ;; esac
case "$(lower "$IN_COMMENT")" in false|0|no) POST_COMMENT=0 ;; *) POST_COMMENT=1 ;; esac

# ---------------------------------------------------------------- find config files
FILES=()
add_file() {
  local f="$1" x
  for x in "${FILES[@]:-}"; do [ "$x" = "$f" ] && return 0; done
  FILES+=("$f")
}
MISSING=()
IFS=',' read -r -a WANTED <<< "$IN_CONFIG_PATH"
EXPLICIT=1
[ "$(printf '%s' "$IN_CONFIG_PATH" | tr -d ' ')" = "mcp.json" ] && EXPLICIT=0
for p in "${WANTED[@]}"; do
  p="$(printf '%s' "$p" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
  [ -z "$p" ] && continue
  if [ -f "$p" ]; then add_file "$p"; else MISSING+=("$p"); fi
done

if [ "$EXPLICIT" = 0 ]; then
  # Default: audit every standard MCP config that exists.
  for p in mcp.json .mcp.json .cursor/mcp.json; do
    [ -f "$p" ] && add_file "$p"
  done
elif [ "${#MISSING[@]}" -gt 0 ]; then
  fail "MCP config not found: ${MISSING[*]} (config-path: $IN_CONFIG_PATH)."
fi

if [ "${#FILES[@]}" -eq 0 ]; then
  MSG="No MCP config found (looked for mcp.json, .mcp.json, .cursor/mcp.json). Nothing to audit. Set config-path if your config lives elsewhere."
  echo "$MSG"
  { echo "## MCP Context-Tax Audit"; echo; echo "$MSG"; } >> "$SUMMARY"
  set_output grade "n/a"
  set_output estimated-tokens "0"
  {
    echo "report<<VS_REPORT_EOF"
    echo "$MSG"
    echo "VS_REPORT_EOF"
  } >> "${GITHUB_OUTPUT:-/dev/null}"
  exit 0
fi
echo "Auditing: ${FILES[*]}"

# ---------------------------------------------------------------- JSON helpers (no jq)
# json_get <file> <key>: first value of "key" (strings unquoted; null -> empty).
json_get() {
  tr '\n' ' ' < "$1" \
    | grep -oE "\"$2\"[[:space:]]*:[[:space:]]*(\"([^\"\\\\]|\\\\.)*\"|-?[0-9]+|null|true|false)" \
    | head -n1 \
    | sed -E "s/^\"$2\"[[:space:]]*:[[:space:]]*//; s/^\"//; s/\"$//"
}
# strip_jsonc <file>: drop // and /* */ comments and trailing commas outside strings,
# so JSONC configs (e.g. .cursor/mcp.json) are sent as plain JSON. Character loop, no regex.
strip_jsonc() {
  LC_ALL=C awk '
  BEGIN { RS="\1"; s=""; }
  { s = s $0 }
  END {
    n = length(s); i = 1; instr = 0; pending = 0;
    while (i <= n) {
      c = substr(s, i, 1); d = substr(s, i + 1, 1)
      if (instr) {
        printf "%s", c
        if (c == "\\") { printf "%s", d; i += 2; continue }
        if (c == "\"") instr = 0
        i++; continue
      }
      if (c == "/" && d == "/") { while (i <= n && substr(s, i, 1) != "\n") i++; continue }
      if (c == "/" && d == "*") { i += 2; while (i <= n && !(substr(s, i, 1) == "*" && substr(s, i + 1, 1) == "/")) i++; i += 2; continue }
      if (c ~ /[ \t\r\n]/) { printf "%s", c; i++; continue }
      if (c == ",") { pending = 1; i++; continue }
      if (c == "}" || c == "]") { pending = 0; printf "%s", c; i++; continue }
      if (pending) { printf ","; pending = 0 }
      if (c == "\"") instr = 1
      printf "%s", c; i++
    }
    printf "\n"
  }' "$1"
}

# json_escape_file <file>: file contents as a JSON string literal (sed; portable across GNU sed/mawk).
json_escape_file() {
  printf '"'
  sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/\t/\\t/g' -e 's/\r/\\r/g' "$1" | sed -e 's/$/\\n/' | tr -d '\n'
  printf '"'
}
# ---------------------------------------------------------------- audit each file
REPORT=""
GRADES=()
GRADE_PARTS=()
TOKENS_TOTAL=0
i=0
for f in "${FILES[@]}"; do
  i=$((i+1))
  # Wrap the raw file as {"config": "<file text>"}; the API accepts JSON text (// comments tolerated).
  strip_jsonc "$f" > "$WORK/clean-$i.json"
  if ! grep -Eq '^[[:space:]]*[{\[]' "$WORK/clean-$i.json"; then
    fail "$f is not an MCP config (expected a JSON object or array)."
  fi
  if command -v node >/dev/null 2>&1; then
    node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$WORK/clean-$i.json" 2>/dev/null || fail "$f is not valid JSON (after removing comments and trailing commas)."
  elif command -v jq >/dev/null 2>&1; then
    jq -e . "$WORK/clean-$i.json" >/dev/null 2>&1 || fail "$f is not valid JSON (after removing comments and trailing commas)."
  fi
  { printf '{"config": '; json_escape_file "$WORK/clean-$i.json"; printf '}'; } > "$WORK/body-$i.json"

  code_json="$(curl -sS --retry 2 --retry-delay 2 --max-time 60 -o "$WORK/resp-$i.json" -w '%{http_code}' \
    -X POST "$API_URL?format=json" -H 'Content-Type: application/json' -H 'Accept: application/json' \
    -H 'User-Agent: vibeshipped-mcp-audit-action' --data-binary @"$WORK/body-$i.json" || true)"
  if [ "$code_json" != "200" ]; then
    echo "--- response (HTTP $code_json) ---"; cat "$WORK/resp-$i.json"; echo
    msg="$(json_get "$WORK/resp-$i.json" message)"
    fail "Audit of $f failed (HTTP $code_json)${msg:+: $msg}"
  fi
  code_txt="$(curl -sS --retry 2 --retry-delay 2 --max-time 60 -o "$WORK/resp-$i.txt" -w '%{http_code}' \
    -X POST "$API_URL?format=text" -H 'Content-Type: application/json' \
    -H 'User-Agent: vibeshipped-mcp-audit-action' --data-binary @"$WORK/body-$i.json" || true)"
  [ "$code_txt" = "200" ] || cp "$WORK/resp-$i.json" "$WORK/resp-$i.txt"

  g="$(json_get "$WORK/resp-$i.json" grade)"
  t="$(json_get "$WORK/resp-$i.json" total_estimated_tokens)"
  m="$(json_get "$WORK/resp-$i.json" measured_count)"
  { [ -z "$g" ] || [ "$g" = "null" ]; } && g="n/a"
  printf '%s' "$t" | grep -Eq '^[0-9]+$' || t=0
  printf '%s' "$m" | grep -Eq '^[0-9]+$' || m=0
  GRADES+=("$g")
  GRADE_PARTS+=("$f: $g")
  TOKENS_TOTAL=$((TOKENS_TOTAL + t))
  echo "$f: grade $g, ~$t estimated tokens ($m of $(json_get "$WORK/resp-$i.json" input_count) configured servers measured)"

  if [ "${#FILES[@]}" -gt 1 ]; then REPORT+="=== $f ==="$'\n'; fi
  REPORT+="$(cat "$WORK/resp-$i.txt")"$'\n'
  [ "$i" -lt "${#FILES[@]}" ] && REPORT+=$'\n'
done

if [ "${#FILES[@]}" -eq 1 ]; then
  GRADE="${GRADES[0]}"
else
  GRADE="$(IFS=';'; echo "${GRADE_PARTS[*]}")"
fi

# ---------------------------------------------------------------- threshold
EXCEEDED=0
THRESHOLD_NOTE=""
if [ -n "$IN_MAX_TOKENS" ]; then
  if [ "$TOKENS_TOTAL" -gt "$IN_MAX_TOKENS" ]; then
    EXCEEDED=1
    THRESHOLD_NOTE="Estimated tokens (~$TOKENS_TOTAL) exceed max-tokens ($IN_MAX_TOKENS)."
  else
    THRESHOLD_NOTE="Estimated tokens (~$TOKENS_TOTAL) are within max-tokens ($IN_MAX_TOKENS)."
  fi
  echo "$THRESHOLD_NOTE"
fi

# ---------------------------------------------------------------- outputs
fmt_tokens() { printf "%'d" "$1" 2>/dev/null || printf "%d" "$1"; }
set_output grade "$GRADE"
set_output estimated-tokens "$TOKENS_TOTAL"
{
  echo "report<<VS_REPORT_EOF"
  printf '%s' "$REPORT"
  echo "VS_REPORT_EOF"
} >> "${GITHUB_OUTPUT:-/dev/null}"

HEADLINE="Grade: **$GRADE** · Estimated context tokens before prompt #1: **~$(fmt_tokens "$TOKENS_TOTAL")**"
[ "${#FILES[@]}" -gt 1 ] && HEADLINE+=" (sum across ${#FILES[@]} config files)"
{
  echo "## MCP Context-Tax Audit"
  echo
  echo "$HEADLINE"
  [ -n "$THRESHOLD_NOTE" ] && { echo; echo "$THRESHOLD_NOTE"; }
  echo
  echo '```text'
  printf '%s' "$REPORT"
  echo '```'
  echo
  echo "Audited with the [Vibe Shipped MCP Context-Tax Auditor](https://vibeshipped.io/audit) · [token-cost benchmark](https://vibeshipped.io/directory/token-cost)"
} >> "$SUMMARY"

# ---------------------------------------------------------------- PR comment
comment_pr() {
  [ "$POST_COMMENT" = 1 ] || { echo "PR comment disabled (post-comment: false)."; return 0; }
  case "${GITHUB_EVENT_NAME:-}" in pull_request|pull_request_target) ;; *) echo "Not a pull_request event; skipping PR comment."; return 0 ;; esac
  if [ -z "${GITHUB_TOKEN:-}" ]; then echo "No GITHUB_TOKEN available; skipping PR comment."; return 0; fi
  local ev="${GITHUB_EVENT_PATH:-}"
  [ -f "$ev" ] || { echo "No event payload; skipping PR comment."; return 0; }
  local num repo
  num="$(tr '\n' ' ' < "$ev" | grep -oE '"number"[[:space:]]*:[[:space:]]*[0-9]+' | head -n1 | grep -oE '[0-9]+$')"
  repo="${GITHUB_REPOSITORY:-}"
  if [ -z "$num" ] || [ -z "$repo" ]; then echo "Could not determine PR number; skipping PR comment."; return 0; fi
  local api="${GITHUB_API_URL:-https://api.github.com}"
  local auth=(-H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" -H "X-GitHub-Api-Version: 2022-11-28")

  local body="$WORK/comment.md"
  {
    echo "$MARKER"
    echo "## MCP Context-Tax Audit"
    echo
    echo "$HEADLINE"
    [ -n "$THRESHOLD_NOTE" ] && { echo; echo "$THRESHOLD_NOTE"; }
    echo
    echo '<details><summary>Full report</summary>'
    echo
    echo '```text'
    printf '%s' "$REPORT"
    echo '```'
    echo '</details>'
    echo
    echo "Audited with the [Vibe Shipped MCP Context-Tax Auditor](https://vibeshipped.io/audit) · [token-cost benchmark](https://vibeshipped.io/directory/token-cost)"
  } > "$body"
  { printf '{"body": '; json_escape_file "$body"; printf '}'; } > "$WORK/comment.json"

  # Find an earlier comment carrying the marker (paginate up to 10 pages of 100).
  local existing="" page=1 ids
  while [ "$page" -le 10 ]; do
    local c
    c="$(curl -sS --max-time 30 -o "$WORK/comments-$page.json" -w '%{http_code}' "${auth[@]}" \
      "$api/repos/$repo/issues/$num/comments?per_page=100&page=$page" || true)"
    if [ "$c" != "200" ]; then
      echo "::warning::Could not list PR comments (HTTP $c); skipping PR comment. Does the workflow grant 'pull-requests: write'?"
      return 0
    fi
    ids="$(tr '\n' ' ' < "$WORK/comments-$page.json" | sed 's/}[[:space:]]*,[[:space:]]*{/}\n{/g' | grep -F -e "$MARKER" -e "\u003c!-- vibeshipped-mcp-context-tax-audit" | grep -oE '"id"[[:space:]]*:[[:space:]]*[0-9]+' | head -n1 | grep -oE '[0-9]+$')"
    if [ -n "$ids" ]; then existing="$ids"; break; fi
    local count
    count="$(grep -oE '"id"[[:space:]]*:' "$WORK/comments-$page.json" | wc -l | tr -d ' ')"
    [ "$count" -lt 100 ] && break
    page=$((page+1))
  done

  local rc
  if [ -n "$existing" ]; then
    rc="$(curl -sS --max-time 30 -o "$WORK/comment-resp.json" -w '%{http_code}' -X PATCH "${auth[@]}" \
      "$api/repos/$repo/issues/comments/$existing" --data-binary @"$WORK/comment.json" || true)"
    [ "$rc" = "200" ] && echo "Updated PR #$num comment $existing." || echo "::warning::Could not update PR comment (HTTP $rc)."
  else
    rc="$(curl -sS --max-time 30 -o "$WORK/comment-resp.json" -w '%{http_code}' -X POST "${auth[@]}" \
      "$api/repos/$repo/issues/$num/comments" --data-binary @"$WORK/comment.json" || true)"
    [ "$rc" = "201" ] && echo "Posted PR #$num comment." || echo "::warning::Could not post PR comment (HTTP $rc). Does the workflow grant 'pull-requests: write'? (Tokens on fork PRs are read-only.)"
  fi
  return 0
}
comment_pr

# ---------------------------------------------------------------- result
if [ "$EXCEEDED" = 1 ]; then
  if [ "$FAIL_ON_EXCEED" = 1 ]; then
    fail "$THRESHOLD_NOTE"
  fi
  echo "::warning::$THRESHOLD_NOTE"
fi
exit 0
