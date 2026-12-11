#!/bin/bash
# login-url-watcher - background loop that spots Claude Code's OAuth login URL
# in the 'claude' tmux session and posts it as a clickable Home Assistant
# persistent notification, then dismisses it once login succeeds.
#
# Why: the login URL is long and wraps across lines, so clicking it in the
# terminal opens a truncated link, and selecting it on a phone is awkward. A
# notification also reaches the Companion app. The authorization code the
# browser shows afterwards still has to be pasted into the terminal: the
# container's localhost callback can't be reached from the browser.
#
# Adapted from heytcass/home-assistant-addons (2.5.2/2.5.3, contributed by
# @heman22union). Started once from run.sh; cheap when idle, since it only
# polls a local tmux pane.

NOTIFICATION_ID="claude_login_url"
POLL_INTERVAL="${LOGIN_WATCHER_POLL_INTERVAL:-3}"
SUPERVISOR_URL="${LOGIN_WATCHER_SUPERVISOR_URL:-http://supervisor}"

# Rebuild the URL from the pane. Claude hard-wraps it with real line breaks
# (which capture-pane -J does not rejoin) and may indent it or draw a border
# round it, so join following rows that contain only a URL fragment.
# Only a complete OAuth authorize link counts:
# Remote Control session links and doc links are also claude.ai URLs.
# Two forms are accepted: the long link (with redirect_uri, code_challenge
# and state), and the short one Claude Code prints from 2.1.334:
# authorize?<code>[&name=value...]. The code packs a one- or two-character
# client and scope prefix and the 43-character PKCE challenge, so it is at
# least 44 characters; a shorter one was cut off. Leftover parameters such
# as login_hint can follow it. The long form is still printed when the link
# carries orgUUID or prompt. Short-form analysis from
# owine/claude-terminal-home-assistant#614.
extract_url() {
    tmux capture-pane -p -J -t claude -S -500 2>/dev/null | awk '
        function strip_border(line) {
            sub(/^[[:space:]]*(│[[:space:]]*)?/, "", line)
            sub(/[[:space:]]*(│[[:space:]]*)?$/, "", line)
            return line
        }
        match($0, /https:\/\/(claude\.(com|ai)|console\.anthropic\.com|platform\.claude\.com)\/([A-Za-z0-9_-]+\/)*oauth\/authorize\?[A-Za-z0-9._~:\/?@!$&*+,;=%-]*/) {
            url = substr($0, RSTART, RLENGTH)
            tail = strip_border(substr($0, RSTART + RLENGTH))
            truncated = (tail ~ /^…/)
            collecting = (tail == "")
            next
        }
        collecting {
            chunk = strip_border($0)
            if (chunk ~ /^[A-Za-z0-9._~:\/?@!$&*+,;=%-]+$/ && chunk !~ /:\/\// && url !~ /\.\.\.$/) {
                url = url chunk
            } else {
                if (chunk ~ /^[A-Za-z0-9._~:\/?@!$&*+,;=%-]*…$/) truncated = 1
                collecting = 0
            }
        }
        END {
            if (!truncated && url !~ /(\.\.\.|%[0-9A-Fa-f]?|[?&=])$/) {
                query = substr(url, index(url, "?") + 1)
                count = split(query, params, "&")
                if (params[1] ~ /^[A-Za-z0-9_-]+$/) {
                    if (length(params[1]) < 44) exit
                    for (i = 2; i <= count; i++)
                        if (params[i] !~ /^[A-Za-z0-9_.~-]+=.+/) exit
                    print url
                    exit
                }
                for (i = 1; i <= count; i++) {
                    if (params[i] ~ /^redirect_uri=.+/) redirect = 1
                    if (params[i] ~ /^code_challenge=.+/) challenge = 1
                    if (params[i] ~ /^state=.+/) state = 1
                }
                if (redirect && challenge && state) print url
            }
        }
    '
}

is_logged_in() {
    local cred="$HOME/.claude/.credentials.json"
    [ -f "$cred" ] || return 1
    local expires_at
    expires_at=$(jq -r '.claudeAiOauth.expiresAt // empty' "$cred" 2>/dev/null)
    [ -n "$expires_at" ] && [ "$expires_at" -gt "$(($(date +%s) * 1000))" ] 2>/dev/null
}

# Changes whenever the saved login does: a new login or a token refresh.
# A checksum, so the tokens themselves are never read into the script.
credentials_stamp() {
    local cred="$HOME/.claude/.credentials.json"
    if [ -f "$cred" ]; then
        cksum < "$cred" 2>/dev/null
    else
        echo none
    fi
}

call_service() {
    local service="$1" body="$2"
    curl -s -m 10 -X POST \
        -H "Authorization: Bearer ${SUPERVISOR_TOKEN:-}" \
        -H "Content-Type: application/json" \
        -d "$body" \
        "${SUPERVISOR_URL}/core/api/services/persistent_notification/${service}" >/dev/null 2>&1
}

notify() {
    local url="$1"
    call_service create "$(jq -n --arg url "$url" --arg id "$NOTIFICATION_ID" '{
        title: "Claude Code login",
        message: ("[Click here to authorize Claude Code](" + $url + ")\n\nThen paste the code it shows into the Claude Terminal Pro terminal.\n\nIf the link does not open, copy it instead:\n" + $url),
        notification_id: $id
    }')"
}

dismiss() {
    call_service dismiss "$(jq -n --arg id "$NOTIFICATION_ID" '{notification_id: $id}')"
}

main() {
    # A login URL's state/PKCE challenge belongs to the claude process that
    # printed it, and HA notifications outlive the add-on, so one left over
    # from a previous container would point at a process that no longer
    # exists. Clear it before publishing current ones.
    dismiss

    # Every URL already posted. Never cleared: a used URL stays in
    # scrollback and must not be posted again. A new login always prints a
    # new URL (fresh state), so it is still posted.
    #
    # Links are looked for while logged in too: /login to switch account or
    # renew a login prints one while the old login is still valid. The
    # notification goes once the saved login has changed and is valid.
    local posted=" " notified=0 url stamp=""
    while true; do
        if tmux has-session -t claude 2>/dev/null; then
            if [ "$notified" = "1" ] && [ "$(credentials_stamp)" != "$stamp" ] && is_logged_in; then
                dismiss
                notified=0
                echo "Login complete; notification dismissed"
            fi
            url=$(extract_url)
            if [ -n "$url" ] && [[ "$posted" != *" $url "* ]]; then
                notify "$url"
                posted="$posted$url "
                notified=1
                stamp=$(credentials_stamp)
                echo "Login link posted as a Home Assistant notification"
            fi
        fi
        sleep "$POLL_INTERVAL"
    done
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
    main "$@"
fi
