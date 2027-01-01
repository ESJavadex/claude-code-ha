#!/usr/bin/env bash
# Auth helper: tips and the standard login only. The code is never piped into
# a new claude (it can't log in there, and ends up in its history).
set -euo pipefail

repo_root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
helper="$repo_root/claude-terminal/scripts/claude-auth-helper.sh"
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT

fail() {
    echo "FAIL (auth helper): $*" >&2
    exit 1
}

# A stand-in claude that records its arguments and anything piped to it
cat > "$tmp_dir/claude" <<'CLAUDE'
#!/bin/bash
echo "args:[$*]" >> "$CLAUDE_LOG"
if [ ! -t 0 ]; then
    input=$(cat)
    [ -z "$input" ] || echo "stdin:[$input]" >> "$CLAUDE_LOG"
fi
CLAUDE
chmod +x "$tmp_dir/claude"
export CLAUDE_BIN="$tmp_dir/claude" CLAUDE_LOG="$tmp_dir/claude.log" TERM=dumb
export AUTH_CODE_FILE="$tmp_dir/auth-code.txt"

run() { printf '%s\n' "$@" | bash "$helper" 2>&1; }

out=$(run 2)
grep -q '1) 🔄 Start the login' <<<"$out" || fail "offers the standard login"
grep -q '2) ❌ Exit' <<<"$out" || fail "offers Exit"
! grep -qiE 'manual input|read code from file' <<<"$out" || fail "no manual input or code file options"
grep -q 'Ctrl+Shift+V' <<<"$out" || fail "paste tips shown"
[ ! -e "$CLAUDE_LOG" ] || fail "Exit must not start claude"
! grep -q 'no longer used' <<<"$out" || fail "no warning without an old code file"

run 1 >/dev/null
[ "$(cat "$CLAUDE_LOG")" = "args:[]" ] || fail "choice 1 starts claude with no arguments and nothing piped (got: $(cat "$CLAUDE_LOG"))"

# Old numbers: 3 and 4 are no longer choices
rm -f "$CLAUDE_LOG"
out=$(run 3 4 2)
[ "$(grep -c 'Invalid choice' <<<"$out")" = 2 ] || fail "3 and 4 are invalid now"
[ ! -e "$CLAUDE_LOG" ] || fail "old numbers must not start claude"

# An old code file is named, never read or deleted
echo 'secret-code-123' > "$AUTH_CODE_FILE"
out=$(run 1)
grep -q "rm $AUTH_CODE_FILE" <<<"$out" || fail "names the old code file and how to delete it"
[ -f "$AUTH_CODE_FILE" ] || fail "the old code file is left alone"
! grep -q 'secret-code-123' <<<"$out" "$CLAUDE_LOG" || fail "the code is never shown or passed on"

# End of input (Ctrl+D) leaves quietly
rm -f "$CLAUDE_LOG"
bash "$helper" </dev/null >/dev/null 2>&1 || fail "end of input exits 0"
[ ! -e "$CLAUDE_LOG" ] || fail "end of input must not start claude"

echo "Auth helper tests passed"
