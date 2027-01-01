#!/bin/bash

# Claude Authentication Helper: tips for getting the login code into the
# terminal, then the standard login.
#
# It used to offer two more ways, typing the code in or reading it from
# /config/auth-code.txt, and piped the code into a new `claude`. That can
# never log anyone in: a login code only works in the Claude that showed its
# link. The new Claude took the code as the first message of a conversation
# instead, and kept it in the conversation's history. Found and tested by
# owine (owine/claude-terminal-home-assistant#707).

# Tests stand in for these
AUTH_CODE_FILE=${AUTH_CODE_FILE:-/config/auth-code.txt}
CLAUDE_BIN=${CLAUDE_BIN:-claude}

show_auth_menu() {
    clear
    echo "╔══════════════════════════════════════════════════════════════╗"
    echo "║               🔐 Claude Authentication Helper                 ║"
    echo "╚══════════════════════════════════════════════════════════════╝"
    echo ""
    echo "Having trouble getting the login code into the terminal?"
    echo ""
    echo "• Paste with the panel's 📋 button, Ctrl+Shift+V or right-click"
    echo "• On a phone, open the link from the \"Claude Code login\""
    echo "  notification in Home Assistant"
    echo "• Paste the code into the Claude that showed the link: it"
    echo "  doesn't work in any other"
    echo ""
    # Left by the old file option. Named, never read or deleted: it is
    # the user's file
    if [ -f "$AUTH_CODE_FILE" ]; then
        echo "⚠️  $AUTH_CODE_FILE is no longer used. Delete it with:"
        echo "    rm $AUTH_CODE_FILE"
        echo ""
    fi
    echo "Options:"
    echo "  1) 🔄 Start the login"
    echo "  2) ❌ Exit"
    echo ""
}

main() {
    # The old manual option saved the code here
    rm -f /tmp/claude-auth-code 2>/dev/null
    while true; do
        show_auth_menu

        echo -n "Enter your choice [1-2]: "
        read -r choice || exit 0

        case "$choice" in
            1)
                exec "$CLAUDE_BIN"
                ;;
            2)
                echo "👋 Exiting..."
                exit 0
                ;;
            *)
                echo "❌ Invalid choice"
                sleep 1
                ;;
        esac
    done
}

main "$@"
