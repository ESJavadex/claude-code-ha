#!/usr/bin/env bash
set -euo pipefail

tests_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)

"$tests_dir/test-production-run.sh"
"$tests_dir/test-persistent-packages.sh"
"$tests_dir/test-ha-plugin.sh"
"$tests_dir/test-login-url-watcher.sh"
"$tests_dir/test-statusline.sh"
"$tests_dir/test-native-claude.sh"
"$tests_dir/test-session-picker.sh"
"$tests_dir/test-auth-helper.sh"
node "$tests_dir/test-terminal-clipboard.js"
node "$tests_dir/test-key-bar.js"
node "$tests_dir/test-terminal-reconnect.js"
node "$tests_dir/test-terminal-font-size.js"
node "$tests_dir/test-sidebar-api.mjs"
node "$tests_dir/test-uploads.mjs"
node "$tests_dir/test-voice-audio.mjs"
node "$tests_dir/test-voice-recognition.mjs"
node "$tests_dir/test-windows-api.mjs"
node "$tests_dir/test-mcp-bridge.mjs"
"$tests_dir/test-mcp-bridge-setup.sh"
# Runs the real image service, so it needs its npm dependencies. CI runs it
# inside the built image (docker-build job).
if [ -d "$tests_dir/../claude-terminal/image-service/node_modules" ]; then
    node "$tests_dir/test-upload-concurrency.mjs"
    node "$tests_dir/test-voice-api.mjs"
    node "$tests_dir/test-terminal-starting.mjs"
    node "$tests_dir/test-upload-streamed.mjs"
    node "$tests_dir/test-static-cache.mjs"
else
    echo "skip the image service tests (run npm install in claude-terminal/image-service)"
fi

echo "All regression suites passed"
