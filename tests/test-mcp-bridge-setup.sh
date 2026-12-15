#!/usr/bin/env bash
# setup_mcp_bridge: registers the bridged add-ons in ~/.claude.json, removes
# only its own entries when the options are cleared, never rewrites the file
# when nothing changed or when it isn't a JSON object, starts the proxy only
# with a token, and never logs the token. Uses a fake `node` for the bridge.
set -euo pipefail

repo_root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT

fail() {
    echo "FAIL (mcp bridge setup): $*" >&2
    exit 1
}

LOG="$tmp_dir/log"
bashio::log.info() { printf '%s\n' "$*" >> "$LOG"; }
bashio::log.warning() { printf '%s\n' "$*" >> "$LOG"; }
bashio::log.error() { printf '%s\n' "$*" >> "$LOG"; }

config_token=''
config_addons='[]'
bashio::config() {
    case "$1" in
        mcp_bridge_token) printf '%s\n' "$config_token" ;;
        mcp_bridge_addons) printf '%s\n' "$config_addons" ;;
        *) printf '%s\n' "${2:-}" ;;
    esac
}

export CLAUDE_RUN_SH_SKIP_MAIN=true
# shellcheck source=/dev/null
source "$repo_root/claude-terminal/run.sh"

export HOME="$tmp_dir/home"
mkdir -p "$HOME"
config="$HOME/.claude.json"

# Fake node: "discover" prints $PLAN; "serve" records that it ran and whether
# it got the token and add-ons.
export MCP_BRIDGE_SCRIPT="$tmp_dir/mcp-bridge.mjs" CALLS="$tmp_dir/calls"
touch "$MCP_BRIDGE_SCRIPT"
mkdir -p "$tmp_dir/bin"
cat > "$tmp_dir/bin/node" <<'SH'
#!/usr/bin/env bash
case "$2" in
    discover) printf '%s\n' "$PLAN" ;;
    serve) echo "serve token=${MCP_BRIDGE_TOKEN:+set} addons=$MCP_BRIDGE_ADDONS" >> "$CALLS" ;;
esac
SH
chmod +x "$tmp_dir/bin/node"
export PATH="$tmp_dir/bin:$PATH"

esphome='{"slug":"5c53de3b_esphome","name":"ESPHome Device Builder","state":"started","ingressEntry":"/api/hassio_ingress/x"}'
export PLAN="{\"found\":[$esphome],\"bridged\":[${esphome%\}},\"path\":null,\"server\":\"addon-esphome\"}],\"skipped\":[]}"
export PLAN_NONE="{\"found\":[$esphome],\"bridged\":[],\"skipped\":[]}"

run_setup() {
    : > "$CALLS"
    setup_mcp_bridge
    wait
}
inode() { ls -i "$config" | awk '{print $1}'; }

# A user's own server and other settings are in the file already.
printf '%s\n' '{"theme":"dark","mcpServers":{"mine":{"type":"http","url":"https://example.com/mcp"}}}' > "$config"
chmod 600 "$config"

# 1. Token and add-on set: our entry is added, the rest kept, the proxy started.
config_token='secret-llat-value'
config_addons='["5c53de3b_esphome"]'
run_setup
[ "$(jq -r '.mcpServers["addon-esphome"].url' "$config")" = "http://127.0.0.1:7682/mcp/5c53de3b_esphome" ] || fail "addon-esphome not registered"
[ "$(jq -r '.mcpServers["addon-esphome"].type' "$config")" = http ] || fail "addon-esphome is not an http server"
[ "$(jq -r '.mcpServers.mine.url' "$config")" = "https://example.com/mcp" ] || fail "user server changed"
[ "$(jq -r .theme "$config")" = dark ] || fail "other settings changed"
[ "$(stat -c %a "$config" 2>/dev/null || stat -f %Lp "$config")" = 600 ] || fail "file permissions changed"
grep -q 'serve token=set addons=\["5c53de3b_esphome"\]' "$CALLS" || fail "proxy not started with token and add-ons"
grep -q 'MCP-capable add-on: 5c53de3b_esphome (ESPHome Device Builder) — bridged as addon-esphome' "$LOG" || fail "found add-on not logged"

# 2. Nothing changed: the file is not rewritten.
before=$(inode)
run_setup
[ "$(inode)" = "$before" ] || fail "file rewritten although nothing changed"

# 3. A server that only looks like ours (other address) is never removed.
jq '.mcpServers["addon-custom"] = {type: "http", url: "http://127.0.0.1:9999/mcp"}' "$config" > "$config.new" && mv "$config.new" "$config"

# 3b. A user's own server with the name we would use is kept as it is.
cp -p "$config" "$config.bak"
jq '.mcpServers["addon-esphome"] = {type: "http", url: "https://esphome.example/mcp"}' "$config" > "$config.new" && mv "$config.new" "$config"
run_setup
[ "$(jq -r '.mcpServers["addon-esphome"].url' "$config")" = "https://esphome.example/mcp" ] || fail "user server with our name overwritten"
mv "$config.bak" "$config"

# 4. Options cleared: only our entry is removed, and the proxy doesn't start.
config_token=''
config_addons='[]'
export PLAN="$PLAN_NONE"
run_setup
jq -e '.mcpServers | has("addon-esphome") | not' "$config" >/dev/null || fail "addon-esphome not removed"
[ "$(jq -r '.mcpServers.mine.url' "$config")" = "https://example.com/mcp" ] || fail "user server removed"
jq -e '.mcpServers | has("addon-custom")' "$config" >/dev/null || fail "look-alike server removed"
[ ! -s "$CALLS" ] || fail "proxy started without a token"

# 5. Token but no add-ons listed: nothing registered, no proxy.
config_token='secret-llat-value'
run_setup
[ ! -s "$CALLS" ] || fail "proxy started with no add-ons"
jq -e '.mcpServers | has("addon-esphome") | not' "$config" >/dev/null || fail "entry registered with no add-ons"

# 6. When only our entries were there, mcpServers is removed entirely.
printf '%s\n' '{"theme":"dark"}' > "$config"
config_addons='["5c53de3b_esphome"]'
PLAN=$(printf '%s' "$PLAN_NONE" | jq -c --argjson e "$esphome" '.bridged = [$e + {path: null, server: "addon-esphome"}]')
export PLAN
run_setup
config_token=''
config_addons='[]'
export PLAN="$PLAN_NONE"
run_setup
jq -e 'has("mcpServers") | not' "$config" >/dev/null || fail "empty mcpServers left behind"

# 7. A file that isn't one JSON object is left alone.
printf 'not json\n' > "$config"
config_token='secret-llat-value'
config_addons='["5c53de3b_esphome"]'
PLAN=$(printf '%s' "$PLAN_NONE" | jq -c --argjson e "$esphome" '.bridged = [$e + {path: null, server: "addon-esphome"}]')
export PLAN
run_setup
[ "$(cat "$config")" = "not json" ] || fail "unreadable file rewritten"

# 8. No settings file yet: it is created with our entry, private to root.
rm -f "$config"
run_setup
[ "$(jq -r '.mcpServers["addon-esphome"].url' "$config")" = "http://127.0.0.1:7682/mcp/5c53de3b_esphome" ] || fail "new file without our entry"
[ "$(stat -c %a "$config" 2>/dev/null || stat -f %Lp "$config")" = 600 ] || fail "new file not 600"

# The token never reaches the log.
! grep -q 'secret-llat-value' "$LOG" || fail "token written to the log"

echo "All MCP bridge setup tests passed"
