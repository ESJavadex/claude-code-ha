# Changelog

## 2.5.17

### 🐛 Bug Fix - Wrong Window Names in the Window Bar and Session Picker
- **A window no longer changes its name to `[tmux]` while it is scrolled back.** tmux renames a window while it is in copy mode, and the add-on took any name that differed from the running command for one set by hand. It now asks tmux whether the window was renamed by hand (`Ctrl-b ,` turns `automatic-rename` off)
- **A Claude that is starting or waiting at login shows as `claude`**, not the container's host name. That is tmux's default title until Claude sets its own; only a title with Claude's status mark (`✳`) in front now counts as a conversation name
- The session picker no longer drops an accented first letter from a conversation's name (`Überprüfe…` showed as `berprüfe…`)
- Both window name fixes follow owine/claude-terminal-home-assistant#661 and #663. New cases in `tests/test-windows-api.mjs` and `tests/test-session-picker.sh`

### 🐛 Bug Fix - Auth Helper's Code Options Removed
- **The auth helper no longer offers to type the login code in or read it from `/config/auth-code.txt`.** Both passed the code to a new Claude, which can never log in with it: a login code only works in the Claude that showed its link. The new Claude took the code as the first message of a conversation instead, and kept it in that conversation's history. The manual option also saved it in `/tmp/claude-auth-code`, which the helper now removes. Found and tested by owine (owine/claude-terminal-home-assistant#707)
- The helper now gives tips for getting the code in (the panel's 📋 button, Ctrl+Shift+V, the "Claude Code login" notification), then starts the standard login. Its menu is **1) Start the login** and **2) Exit**
- An old `/config/auth-code.txt` is named with the command to delete it, never read or deleted
- New `tests/test-auth-helper.sh`

### 🐛 Bug Fix - Voice Input Says When It Isn't Hearing Anything
- **With the browser's own speech recognition (no `voice_stt_provider`), a second recording on an iPhone could sit on "Listening…" and never hear anything**, with no hint why. After 8 seconds without any text, or on **Stop Recording**, the dialog now says that nothing was heard and what to try. The silence itself is a fault in iOS 27, which the add-on can't fix. Waiting a minute or two, or setting `voice_stt_provider`, gets round it
- **Stop Recording** waits at most 4 seconds for the browser to finish, then keeps the text so far and lets you try again. It used to wait for ever on "Transcribing…"
- "Listening…" now appears only when the browser says it has started, and the dialog says so if it doesn't start
- Other errors now include the browser's reason
- **Docs**: the iOS 27 fault and the ways round it
- **Tests**: `tests/test-voice-recognition.mjs` checks these against a stand-in browser recogniser

## 2.5.16

### ✨ New Feature - Use Other Add-ons' MCP Servers
- **Add-on MCP bridge**: Claude can now use the MCP servers of other add-ons, such as the ESPHome Device Builder's. Those servers are only reachable through Home Assistant ingress, which an add-on can't open with its own Supervisor token, so a small bridge on `127.0.0.1:7682` opens an ingress session with a long-lived access token and forwards Claude's requests, streamed replies included
  - Off by default. New options `mcp_bridge_addons` (slugs to bridge, optionally `slug:/path`) and `mcp_bridge_token` (a token from an admin user, ideally one made for it)
  - Each start, the log lists the installed add-ons that announce an MCP server. Only those also listed in `mcp_bridge_addons` are bridged, registered with Claude as `addon-<name>` (for example `addon-esphome`). Entries the add-on made are removed when no longer listed; MCP servers added by hand are never touched, even one with the same name
  - Only each listed add-on's MCP endpoint is forwarded, so the bridge can't be used to reach other add-ons' ingress
  - Works with SSL turned on in Home Assistant, and a stream cut by an add-on restart ends for Claude instead of hanging
  - The ingress session comes from Home Assistant's WebSocket API, as the HA frontend gets it, is checked at most once a minute and replaced when refused. A refusal reaches Claude as a bridge error, never a 401, so Claude doesn't start a sign-in of its own; its **Authenticate** option says no sign-in is needed
  - Failed requests are logged with the reply and the MCP method only, never the request's contents, which can hold secrets such as Wi-Fi passwords
- **Docs**: setting it up, the token's reach (anything its user can do, and stored in backups), and `ask` rules so Claude always asks before the Device Builder's tools that change configurations or flash devices
- **Tests**: `tests/test-mcp-bridge.mjs` checks the bridge against a stand-in Home Assistant and Supervisor; `tests/test-mcp-bridge-setup.sh` checks the start-up step: entries added and removed, user servers and an unreadable `~/.claude.json` left alone, no rewrite when nothing changed, no proxy and no log of the token

## 2.5.15

### 🐛 Bug Fix - Login Notification With Newer Claude Code
- **The Home Assistant notification with the login link was no longer posted.** Claude Code 2.1.334 and later print a short link, `https://claude.ai/oauth/authorize?<code>`, in place of the long one with `redirect_uri`, `code_challenge` and `state`. Since 2.5.8 the watcher only posted a link with all three, so it skipped the new one. The link still worked in the terminal, but the notification is the way to open it from the Companion app, where the terminal's link can't be tapped
- The watcher now also accepts the short form: a code of at least 44 characters after `authorize?` (a short prefix and the 43-character security code), optionally followed by parameters such as `login_hint`, and rebuilt when it wraps onto a second row. Short-form details from owine/claude-terminal-home-assistant#614. A link cut off after its first row, or ending in `…`, is still not posted. The long form is still accepted for older Claude Code
- Checked against Claude Code 2.1.341 on Alpine, at phone width, for both `claude auth login` and `/login` inside Claude; new cases in `tests/test-login-url-watcher.sh`

## 2.5.14

### ✨ New Feature - Terminal Text Size
- **An Aa button in the panel's header** opens A− / size / A+ for the terminal's text size, from 8 to 32 px; tapping the size goes back to 13. Until now it was fixed at ttyd's default, 13 px, small on a 4K screen and for some on phones too (#101), and browser zoom also enlarges the rest of Home Assistant
- The size is kept per browser (localStorage), so a phone, a 1080p and a 4K screen each keep their own, and applies at once: the panel sets xterm's `fontSize` and refits the terminal. ttyd's `--client-option fontSize` is not used, since it would give every screen the same size
- One button rather than two, so the header still fits on a phone. A second after the last change the popup closes and the terminal gets the focus back, so a row of taps doesn't keep opening a phone's keyboard

## 2.5.13

### ✨ New Feature - Window Bar for More Than One Claude
- **Tabs for the terminal's windows in the panel header**: the session picker can now list and switch windows (below), but nothing in the panel showed they existed, and a phone has no `Ctrl-b` keys
  - Each tab shows the window's number and what it runs: a Claude by its conversation's name, otherwise `claude`, `picker` or `bash`, or a name given with `Ctrl-b ,`. Long names are shortened on the tab and shown in full in the tooltip and the phone list
  - A green dot marks another window that is busy: a Claude that is working (its footer shows "esc to interrupt") or still running a command in the background ("1 shell"), or a shell running a command
  - **+** opens a window that starts like the first one (Claude, or the session picker with **Start Claude automatically** off). With less than about 1 GB of memory free, it asks first
  - **✕** closes a window after asking, naming it. Closing a busy window gets a warning in an amber frame, with Cancel selected so Enter doesn't close it by habit. It shows on the current tab, on hover with a mouse, and on each row of the phone list. The last window can't be closed this way, even when two devices close windows at the same moment: closes run one at a time, each checking the windows afresh
  - On a phone, or when the tabs don't fit, one button (`🪟 2/3 ▾`) opens a list of the windows with their memory use, **+ New window** and the free memory
  - Every device shows the same windows, as before: switching on one switches all, and a new device opens where you were. Windows opened or switched with the tmux keys show up within a few seconds
- The header's title now shortens with "…" to make room for the tabs
- On phones the header's buttons sit closer together and are a little narrower, and the empty status area no longer takes room, so the windows button, Copy link (always shown while remote control's link is on screen) and one more button still fit from 360px up

### 🛠️ Improvement - Session Picker Helps With More Than One Claude
- **The picker lists the other windows and can switch to one**: a second Claude (or a shell) could already run in another tmux window, useful while the first is busy running a long command, but only the `Ctrl-b` keys reached it, which a phone doesn't have. Under its menu the picker now shows "Other windows: 2 claude, 3 bash" and offers `w) Switch to another window`
  - A Claude is shown by its conversation's name once it has one (the topic Claude sets as the terminal title, usually the name `/resume` lists). tmux calls every window started by the add-on "bash", so the picker looks at what actually runs in each window
- **Memory check**: each Claude uses roughly 450–500 MB, and the add-on has no memory limit of its own, so on a small Pi or HA Green several could run the host out of memory. With less than about 1 GB free, the picker asks before starting Claude
- **Update Claude Code** warns when Claude is running in another window (it keeps the old version until restarted, and could fail if it loads a file the update changes) and runs one update at a time, since two npm installs into one folder can break it
- **Docs**: the "Running More Than One Claude" section now covers the window bar and the picker's window list, memory check and update warning

## 2.5.12

### 🐛 Bug Fix - No "Reload Site?" Prompt
- **Reloading or closing the terminal tab no longer asks "Reload site? Changes that you made may not be saved"**: the prompt came from ttyd, the terminal inside the panel, which warns that leaving ends the running command. Here tmux keeps Claude and your shells running when the tab closes, and reopening it picks up where you left off, so there was nothing to lose
- ttyd now starts with its leave alert turned off (`--client-option disableLeaveAlert=true`)

## 2.5.11

### 🛠️ Improvement - Upload Message Fades
- **The header no longer keeps the full path of the last upload**: after a paste, drop or 📎 upload, the panel typed the path at the prompt and also showed it in the header until something else replaced it. The path is already at the prompt, and on a phone the message took up half the header
  - When the path is typed at the prompt, the header now shows `📋 Inserted <file name>` for 5 seconds, like other messages
  - Only when the path couldn't be typed at the prompt does the full path stay, and a tap copies it
- **Fixed: tapping the header could copy an old path**: the tap-to-copy action stayed after a later message replaced the upload message. It now goes with the message, and an earlier message's 5-second timer can no longer clear a newer one
- New browser test (Chromium and WebKit) covering both cases

## 2.5.10

### 📚 Documentation - Running More Than One Claude
- **New DOCS section, "Running More Than One Claude"**: the terminal's tmux session can already hold several windows, for example a second Claude while the first is busy, but the docs didn't say how to reach them
  - How every device shows the same windows, and follows when you switch on one of them
  - The tmux keys for windows (`Ctrl-b c`, `1`…`9`, `n`/`p`, `w`, `,`, `&`), with the usual traps: Caps Lock turns `Ctrl-b c` into the options screen, and `Ctrl-b d` disconnects the panel
  - What to expect: memory per Claude, a shared `/config` and shared usage limits

## 2.5.9

### 🐛 Bug Fix - No "Adding a New Directory" Question at Every Start
- **Claude no longer asks to trust `/data/uploads` each time it starts**: the add-on starts Claude with `--add-dir /data/uploads` so it can read files you paste, drop or upload. From Claude Code 2.1.327, Claude asks whether to trust each added folder it has no trust record for, and the answer lasts only for that session, so the question came up at every start, from the first window and from the session picker
- At start-up the add-on now records `/data/uploads` as trusted in `~/.claude.json`, the same record Claude writes when you accept its trust question. The rest of the file is left as it was, and a file that can't be read as JSON is never rewritten. The new file is written beside the old one and renamed into place, so a failed write can't leave a cut-off file, and a folder you have told Claude not to trust (`hasTrustDialogAccepted: false`) stays untrusted
- Only the upload folder is trusted, not `/data`, which also holds your login. Uploads are saved flat with cleaned-up names, so no Claude settings can be placed in that folder

## 2.5.8

### 🐛 Bug Fix - Login Notifications
- Reassemble wrapped Claude login links from tmux and skip incomplete OAuth links when posting Home Assistant notifications.

### 🔧 Technical - GitHub CLI
- Install GitHub CLI from Alpine's signed package repository to avoid GitHub API rate limits during image builds.

## 2.5.7

### ✨ New Feature - Paste Button
- **📥 Paste in the header, next to Copy**: a phone or tablet has no paste key, and a long-press on the terminal shows no Paste menu, so there was no easy way to paste text, such as Claude's login code, on an iPhone or iPad
  - Over HTTPS it pastes the clipboard straight away. A copied image is uploaded and its path typed at the prompt, as with 📎
  - So a screenshot can go straight to Claude without being saved first: on an iPhone or iPad, tap the screenshot's thumbnail, then **✓ → Copy and Delete**, then 📥
  - Over plain HTTP, where browsers don't let a page read the clipboard, or if the browser refuses, it opens a box to paste into, then **Insert in Terminal**. Images pasted there are uploaded too
  - On an iPhone or iPad, iOS refuses the first read while **Paste from Other Apps** is on Ask (the default), so the box offers **Paste from Clipboard**, which then works. Setting it to **Allow** for the Home Assistant app (or Safari) makes it one tap
  - In the Home Assistant app on a Mac, where Cmd+V doesn't paste at all, right-click → Paste in the box now gives a way to paste
  - Text copied from a web page, which may be on the clipboard only as HTML or a link, is pasted as plain text
  - Line breaks are kept. Control characters are removed, as they are for copying
- Ctrl+V on a Mac now uses the same clipboard code, with no change in behaviour

## 2.5.6

### 🔧 Technical - Harden the Clipboard, Start-up and Legacy Login Migration
Four fixes from owine/claude-terminal-home-assistant's security audit (#542, #533, #531, #543), adapted here. Each closes a way for another add-on or a Samba user, who can write to `/config`, or a program in the terminal, to reach further than it should.
- **Clipboard text has its control characters removed**: a program can set the clipboard through OSC 52 (as Claude's `/copy` does), and a file in `/config` can have control characters in its name (**Copy path**). Pasted back into the terminal, an escape and a carriage return could end the paste early and run a command. Tabs and line breaks are kept
- **tmux no longer answers a program's request to read the clipboard**: with its default setting it replied with whatever was last copied in tmux. Programs can still set the clipboard
- **Start-up runs from `/` instead of `/config`**: Python looks in the current folder first, so a `venv.py` placed in `/config` would have run as root when the add-on rebuilt the persist-install venv. `persist-install` now runs Python isolated (`python3 -I`) for the same reason, since the terminal opens in `/config`
- **The legacy login migration runs once**: it copied `/config/claude-config` into Claude's config folder on every start, replacing files already there. Claude Code reads profiles from that folder (with credentials and the API server address), so anything written there later would have been picked up. Now it copies only what's missing, once, and records that in `/data`

## 2.5.5

### 🐛 Bug Fix - The Login Notification Also Appears for `/login` While Logged In
- **Running `/login` to renew a login or switch account now posts the link as a Home Assistant notification too**: the add-on only looked for a login link while Claude was logged out, so while the old login was still valid the new link was never posted
- The notification is now dismissed once the saved login has changed and is valid, rather than as soon as any valid login exists. A link already posted is still never posted again, and a stale one is still cleared at start-up

## 2.5.4

### 🐛 Bug Fix - The Session Picker Fits a Phone Screen
- **The picker no longer wraps into a broken layout on a phone**: its box banner and menu labels need 64 columns, and a phone in portrait shows about 45, so the box frame broke up and several options wrapped onto a second line
- Below 64 columns the picker now shows a one-line header and shorter labels (the Update option's version goes on its own line). Wider terminals look exactly as before, and the option numbers are unchanged
- The menu redraws when the terminal's width changes. At start-up it is drawn before any browser is attached, at tmux's default 80 columns, so opening the panel on a phone, resizing a window or rotating the phone now switches the layout
- Option 4 (Custom command) now shows 🔧 instead of ⚙️. ⚙️ is drawn one cell wide in some terminals and two in others, so with one space it ran into the text in some views and with two it left a gap in others. 🔧 is always two cells, like the other icons

## 2.5.3

### 🐛 Bug Fix - The Terminal Reconnects After Sleep, a Network Drop or a Home Assistant Restart
- **The panel now retries when ttyd gives up**: ttyd tries once to reconnect, straight away, and then stops at "Press ⏎ to Reconnect". That one try often comes too early: after sleep the network isn't back yet, or Home Assistant's ingress session has expired (the Supervisor log shows "No valid ingress session") and Home Assistant's page only creates a new one when it next checks, up to a minute later. While Home Assistant restarts, the add-on can't be reached at all. Pressing Enter failed the same way, and only leaving the dashboard and coming back worked
- While that message shows, the panel asks the add-on if it's reachable after 1, 2 and 5 s, then every 10 s, and at once when the browser is back online or the tab is shown again. When the add-on answers, it reloads the terminal, which attaches to the same tmux session. When Claude restarts Home Assistant itself (say with `ha core restart` after a configuration change), or you restart it from Settings, the terminal now comes back by itself once Home Assistant is up, with Claude's session where it left off
- Health checks time out after 10 seconds, and recovery keeps retrying if the terminal frame fails to load after a successful check, spacing repeated reloads at 10, 20, 40 and then 60 seconds
- Each try is logged in the browser console as `[terminal-reconnect]`
- Removed ttyd's `--client-option reconnect=5`: ttyd 1.7.7 has no such option, so it did nothing

## 2.5.2

### 🔧 Improvement - Dashboard Findings Say Where They Are
- **The Home Assistant plugin is updated to 2.1.4.** Dashboards built in the UI are stored as JSON without line numbers, so a finding only gave a path like `views[1].sections[1].cards[0]`. Each dashboard finding now names what you see in the editor: the view title and tab, the section heading, and the card number and type (e.g. `view "Living Room" (tab 2) > section "Lights" > card 2 (tile)`). Reported in #82
- A sections view with `cards: []`, which the UI editor writes on every new one, no longer gets a warning
- Installs that already have the plugin are updated on the next start; if you turned it off, it stays off

## 2.5.1

### 🐛 Bug Fix - An Old `claude update` No Longer Pins Claude Code in the Shell
- **`claude` in the add-on's shell runs the image's Claude Code again.** A `claude update` run inside the add-on leaves a native copy in `/data`, and `~/.local/bin` comes first in `PATH`. That copy was kept for good, so once the image moved past it, typing `claude` in bash (and the add-on's own `claude plugin` setup) still ran the old version. On one install it was 2.1.38 from February, which can't read the bundled plugin's manifest, while the panel ran the image's 2.1.316
- At startup, a native copy older than the image's, or one that no longer runs, is replaced by a link to the image's Claude Code and its ~250 MB binary is removed. A `claude update` newer than the image is still kept
- The panel's own launch command already used the image's Claude Code, so sessions started from the panel were not affected

## 2.5.0

### ✨ New Feature - Home Assistant Plugin for Claude, Preinstalled
- **Claude now knows current Home Assistant syntax out of the box.** The
  add-on ships the [homeassistant-config](https://github.com/ESJavadex/claude-homeassistant-plugins)
  plugin (2.1.3) and installs it on the first start, with no network needed:
  - current syntax up to Home Assistant 2026.11 (purpose-specific triggers,
    modern template entities, `color_temp_kelvin`, sections dashboards,
    `perform-action`), written for the version you run;
  - a check of every YAML file Claude writes or edits. A broken file
    (syntax error, tabs, duplicate keys) goes straight back to Claude to fix;
    outdated syntax comes back as advice, compared with the Home Assistant
    version you run. It also works when you have installed Python packages
    (it falls back to the system Python);
  - `/ha-check`, `/ha-upgrade` (it can also list what the next HA update will
    break) and `/ha-find-duplicates`. They skip files your configuration
    never loads, and count old-style items in imported blueprints instead of
    listing them;
  - passwords and keys are masked in everything the checks print, and
    backups go to git (when `/config` is a repository) or to
    `/config/.claude-backups`, never as `.bak` files next to your config.
- **New option `home_assistant_plugin`** (on by default) to turn it off. If
  you disable the plugin with `/plugin` instead, add-on updates keep it
  disabled.
- The plugin is pinned to a release tag in the Dockerfile
  (`HA_PLUGINS_REF`); add-on releases bring newer versions.
- README, Info page and Documentation say the plugin is included. The
  Documentation tab now says where your login really lives (`/data`, not
  `/config/claude-config`).

## 2.4.11

### ✨ Improvement - A Shorter, Quieter Status Line (#77)
- **Two lines by default instead of three**, short enough for a phone: model, context, folder and plan limits, then the home. Duration, lines and tokens are still there to add
- **Plan limits without the dots**: `5h 62% │ 7d 81%`, and the reset time only once half a limit is used
- **`unavailable` is no longer in the default.** Devices that turn off on their own (a coffee machine, a TV) made it count all the time. Add it back with `unavailable`
- **A battery that hasn't reported for a day is not shown as low**: a parked car keeps its last level for days
- **Leave entities out with `-`**: `-switch.coffee_machine` or `-sensor.car_*` in the option removes them from the home pieces. On their own they keep the default layout
- **Repairs say what they are**: one Supervisor issue shows its name (`🩺 multiple data disks`) instead of `1 repair`. "No current backup" is left out: the Supervisor raises it when backups skip a folder, with nothing to fix in the UI, and the backup piece already shows the backup's age
- Thanks to @nsleigh for the report

## 2.4.10

### 🐛 Bug Fix - Status Line Context Icon Overlapped the Percentage
- **A second space after ✍️**: the hand is a one-cell character turned into a two-cell emoji by a variation selector. The panel's terminal leaves one cell for it, so the emoji ran into the percentage after it. The extra space is the cell it now draws into

## 2.4.9

### 📚 Documentation - Info Page, README and Old Files
- **A new screenshot, and it shows on the add-on's Info page again.** The old
  one dated from 1.0.0; the new one shows the panel today: the session picker,
  the toolbar and the Changes sidebar. Home Assistant renders the README on its
  own, so the relative `screenshot.png` link showed only the alt text. It now
  uses the full GitHub URL.
- **The Info page is up to date.** It had stopped at 1.0.2. It now lists what
  the add-on does today, has a short guide to the options, and links to the
  full documentation from the top, pointing at the Documentation tab.
  - Removed: the 1.0.x version history (the Changelog link covers it), the
    development setup (see DEVELOPMENT.md), and the `claude-auth` and
    `claude-logout` commands, which don't exist.
  - Fixed: credentials are in the add-on's `/data`, not `/config/claude-config`.
  - All links are full URLs, since relative ones led nowhere in Home Assistant.
- **The repository README** links to the documentation from the top, and lists
  the voice options, the phone key bar, Shift+Enter and the status line. The
  plugin install uses Claude Code's `/plugin` commands, and two tips about
  2.1.13 are gone.
- **Removed out-of-date files from the top of the repository.** Nothing linked
  to any of them:
  - `DOCS.md`: the 1.0.0 documentation, with paths and commands that no longer
    exist. Home Assistant shows `claude-terminal/DOCS.md`.
  - `DEVELOPMENT_STATUS.md`: notes from building the session picker in 2025.
  - `MAC_CLIPBOARD_MONITOR.md` and `mac-clipboard-monitor.py`: they only
    worked with port 7680 published, which exposes a root shell with no login,
    and the panel now pastes, drops and uploads files itself.

## 2.4.8

### ✨ New Feature - Home Assistant Status Line
- **A status bar under Claude's prompt** with the model, context left, folder
  and git branch, session time, lines changed, the claude.ai 5-hour and 7-day
  limits (or the session cost with an API key) and the tokens in context.
- **The home on one line, only when something needs a look**: safety alerts,
  Supervisor repairs, automations that failed to load, an old backup, a full
  disk, a new Home Assistant version, pending updates, unavailable entities
  and low batteries. Otherwise it's just `🏠 ✓`. Backups, disk and repairs come
  from the Supervisor, so they work on every install.
- **Pick and order the pieces** with the new `statusline` option, add any
  entity (`CO₂=sensor.living_room_co2`), `---` for a new line, `off` to remove
  it. Empty is the default layout. Try it with `ha-statusline --preview`.
- **Your own status line wins.** One made with `/statusline` or by hand is
  never replaced. Include the home in yours with `ha-statusline --home`.
- Light on a Raspberry Pi: Home Assistant is read by a background refresh,
  never while the line is drawn. Entity text has control characters removed,
  and the Supervisor token is only sent to the Supervisor.
- Style based on susomejias/claude-statusline.

## 2.4.7

### 🔧 Technical - Build Metadata in the Dockerfile
- Replaced deprecated `build.yaml` with the official multi-architecture Home
  Assistant base image and OCI labels in the Dockerfile. The Alpine 3.24 base
  and amd64/aarch64 support are retained.
- Supervisor and CI supply the version from `config.yaml`; CI checks the labels
  on each built image. The image source now points at this repository.
- Added Neil Sleightholm's independent community guide and documented Claude's
  persistent fullscreen preference.

## 2.4.6

### 🐛 Bug Fix - No "Failed to connect to terminal" Right After Starting
- **Opening the panel just after starting the add-on could leave "Failed to
  connect to terminal" on screen** until you went to another page and back.
  Home Assistant opens the panel as soon as the add-on's web page answers,
  and the terminal (ttyd) starts about three seconds later. The panel now
  shows "Starting the terminal…" and reloads every second until the terminal
  is up.

## 2.4.5

### 🛠️ Improvement - Labels and Help Text for Every Option
- **The Configuration tab now names and explains each option** instead of
  showing raw keys such as `claude_extra_args`. The text comes from the new
  `translations/en.yaml`, the file Home Assistant reads for add-on labels.
- The Network tab's warnings about ports 7680 and 7681 moved there from
  `ports_description` in `config.yaml`, with the same wording.
- `scripts/check-addon-metadata.py` (run in CI) fails if an option or port has
  no entry, or an entry has no name or description, so a new option can't be
  added without one.
- Based on owine/claude-terminal-home-assistant#489.

## 2.4.4

### 🐛 Bug Fix - Uploads Over 16 MB Work in the Panel
- **Files between 16 MB and the 50 MB limit failed to upload through Home
  Assistant.** Home Assistant's Supervisor reads each upload into memory
  before passing it on, and turns away anything over 16 MiB, so the request
  never reached the add-on and the panel showed a brief, unclear error. The
  add-on now sets `ingress_stream`, so uploads are streamed through instead.
  The 50 MB limit and its "File too large" message still apply.
- DOCS now notes that a reverse proxy in front of Home Assistant has its own
  upload limit (NGINX allows 1 MB by default), and how to raise it.
- Found by owine (owine/claude-terminal-home-assistant#487).

## 2.4.3

### ✨ New Feature - Keys for a Phone or Tablet
- **A row of keys above the on-screen keyboard**: Esc, ↑, ↓, Tab, ⇧Tab, ^C,
  a new-line key and Enter. These are the keys Claude Code uses for stopping,
  menus, accepting a suggested prompt, switching mode and multi-line prompts,
  and a phone keyboard doesn't have them. Tapping one keeps the keyboard open.
- **^C is guarded**: two Ctrl+C in a row quit Claude, and that's an easy
  double tap on a phone, so after one the key shows *wait* for two seconds.
  To quit Claude, type `/exit`.
- **⇧↵ starts a new line** without sending the prompt, because an on-screen
  keyboard has no Shift+Enter.
- Touch activation is checked in Chromium and WebKit: only `mousedown` is
  cancelled to preserve focus, so WebKit can still dispatch a tap's `click`.
- The arrows follow the terminal's cursor-key mode, so they also work in
  full-screen programs such as `less` and vim.
- Shown only when a touch screen is the main pointer, so desktops, touch
  laptops and an iPad with a trackpad don't see it.
- Adapted from Claude Workbench 3.5.0 (Eifel-Joe/claude-workbench), with the
  cursor-key handling from mattbsea's fork (ed215953).

## 2.4.2

### ✨ New Feature - Shift+Enter for a New Line, and Your Own tmux Settings
- **Shift+Enter starts a new line in Claude's prompt** instead of sending it.
  The browser terminal sent a plain Enter for it, and Claude's
  `/terminal-setup` can't configure this terminal. The panel now types
  `\` + Enter, which Claude Code reads as a line break. Plain Enter and other
  combinations (Ctrl, Alt, Cmd) are unchanged.
- **Your tmux settings can go in `~/.tmux.local.conf`.** `~/.tmux.conf` is
  rewritten on every start, so edits there were lost. It now reads
  `~/.tmux.local.conf` last, so your settings win and survive restarts.
- **tmux passes focus events through** (`focus-events on`), so Claude Code
  and vim notice when the terminal regains focus.
- From heytcass/home-assistant-addons: 721f40b (Shift+Enter, an idea from
  mattbsea's fork, 6e44e41) and f4b4294 (`~/.tmux.local.conf` and
  `focus-events`, adapted from owine's fork, #381 and 1e0a33e).

## 2.4.1

### 🐛 Bug Fix - Updates Show Without a Hard Refresh
- **The panel's page and scripts are now served with `Cache-Control: no-cache`.**
  Without it, a browser could keep running the old page or JavaScript after an
  add-on update until you forced a refresh. It now checks with the add-on on
  every load, and gets a quick "not modified" reply when nothing has changed.
- Idea from owine (67dd7e5), via Eifel-Joe/claude-workbench.

## 2.4.0

### ✨ New Feature - Home Assistant Speech-to-Text
- Voice input can use your Home Assistant STT engine in Firefox and other
  browsers without Web Speech recognition, including compatible Companion
  app WebViews. Set `voice_stt_provider` to your STT entity ID and open HA over
  HTTPS; microphone permission is required in the browser/app.
- `voice_language` sets the speech language; an empty value uses the browser
  language. You can also change it in the voice dialog before recording.
- Record up to 60 seconds, review/edit the transcript, then copy it or insert
  it at the terminal prompt. Insertion strips control characters and line
  breaks and never presses Enter.
- Recordings stay in memory and are sent only to the configured HA STT engine
  via the Supervisor. The Supervisor token stays on the server. Requests and
  responses are size limited, transcription has a timeout and only one runs
  at a time. Closing the dialog cancels recording and pending requests.
- When no HA STT engine is configured, browsers with Web Speech support keep
  using their browser speech service. No new package or API permission is
  needed. Fixes #53.

## 2.3.9

### 🔧 Technical
- **armv7 (32-bit ARM) is no longer supported.** Home Assistant Core was last
  built for armv7 in 2025.11, and Home Assistant stopped publishing armv7 base
  images after November 2025, so armv7 was stuck on Alpine 3.21 (end of life
  on 1 November 2026). Every armv7 tool was also pinned to an old release
  (Claude Code 1.0.128, HA CLI 4.46.0, GitHub CLI 2.96.0).
  - **Existing armv7 installs keep the version they have.** The add-on store
    no longer offers updates to them.
  - The add-on now builds for amd64 and aarch64 only. The Dockerfile's 32-bit
    paths, the armv7 CI build under QEMU and the armv7 docs are gone, and
    `run.sh` calls bashio's `bashio::app.*` functions directly, since every
    image now uses the 3.24 base.
  - Discussed in #55.

## 2.3.8

### 🔧 Technical
- **Alpine 3.24 base image on amd64 and aarch64.** Alpine 3.21 reaches end of
  life on 1 November 2026. This brings Node.js 24, Python 3.14 and tmux 3.7c;
  ttyd stays at 1.7.7. armv7 stays on 3.21: Home Assistant stopped publishing
  armv7 base images after November 2025.
- **Security fixes between base image releases.** The image runs
  `apk upgrade` before installing packages.
- **Startup survives an unreachable Supervisor API.** On 3.24, bashio makes an
  option read fail instead of returning empty, and `run.sh` runs under
  `set -e`, so the first option read would have ended startup. Every option
  read now falls back to its default. bashio's renamed `bashio::app.*`
  functions are used where the image has them, so the log shows no
  deprecation warnings.

### 🛠 Fixes
- **Python packages installed with `persist-install` survive the Python
  upgrade.** Their venv in `/data` belongs to the Python that created it, so
  after 3.12 → 3.14 its packages no longer imported and its `pip` broke. At
  startup the add-on now notices the version change, rebuilds the venv and
  reinstalls what it held from PyPI (this needs the network; each package
  gives up after a short timeout, so an offline boot isn't held up).
  Packages installed from a URL, a path or a wheel aren't reinstalled by
  name, which could fetch an unrelated package. Those, and anything that
  fails, are named in the log and kept in
  `/data/packages/python/reinstall-needed.txt`.
- **A warning for system packages installed by hand with `persist-install`.**
  They are copies from the Alpine release they were installed on. After the
  base image moves to a new release, the log lists them so they can be
  reinstalled. Packages listed in the add-on options are reinstalled at every
  start anyway.

Adapted from heytcass/home-assistant-addons (2ec549c, 78d7b12 and 6641bfe),
which took the base image move from @owine's fork.

## 2.3.7

### ✨ Added
- **Upload any file, not just images.** Paste, drag-and-drop and 📎 now take
  PDFs, text, YAML, CSV, logs, code and anything else Claude can read, and
  several at once. Each file's path is typed at the prompt as before.
  - Files keep a cleaned-up version of their name, e.g.
    `/data/uploads/20261020-141233-automations.yaml`, so Claude can tell
    what kind of file it is. The limit is 50 MB per file (was 10 MB).
  - On an iPhone or iPad, 📎 now opens the Files picker as well as Photos.
  - Claude is started with `--add-dir /data/uploads`, so it reads uploaded
    files without asking for permission each time.
  - Pasting a file copied in Finder or Explorer works in Safari and recent
    Chrome/Edge.
  - Dropping a file onto the terminal itself uploads it. Before, the drop
    reached the terminal's frame and the browser opened the file in a new
    tab instead.
- **Uploads stay out of backups and are cleaned up.** `/data/uploads` (and
  `/data/images`, where pasted images went before) are left out of Home
  Assistant backups, and files older than 30 days are removed on startup.

## 2.3.6

### 🛠 Fixes
- **Phones and tablets: the terminal shrinks as soon as the keyboard opens.** In
  Home Assistant the panel runs in the ingress iframe, and iOS (and Chromium by
  default) shrinks only the top window's visual viewport for the keyboard, so
  the prompt stayed behind it until a keystroke made the browser scroll. The
  panel now also follows the top window's viewport (ingress is same-origin)
  and fits the terminal to the part of the frame above the keyboard. It only
  does so while the keyboard (or a pinch-zoom) makes that viewport shorter than
  the window, so a panel embedded lower down a dashboard keeps its full size.

## 2.3.5

### ✨ Added
- The installed add-on version is shown in the panel header and in `/health`.

## 2.3.4

### 🛠 Fixes
- `image-service/package.json` still pointed `main` and `npm start` at the
  removed `server.js`; now `server.mjs`. The add-on itself was unaffected
  (`run.sh` starts `server.mjs` directly).
- CI now builds the real amd64 image and checks that the image service
  starts, and the metadata check verifies `main`/`start` files exist.

## 2.3.3

### 🔒 Security - Maintained dependencies in the image service
- **`http-proxy-middleware` 2.x → 4.x**: 2.x no longer receives updates;
  the proxy core was rewritten (`httpxy`) and pulls many fixes. The
  `/terminal` proxy behaves exactly as before: HTTP paths with the mount
  prefix stripped and WebSocket upgrades forwarded as `/ws`, verified with
  real HTTP and WebSocket round-trip tests against a stand-in terminal.
- **`multer` 1.x → 2.x**: the maintained line; upload behaviour unchanged
  (same limits, MIME filter and error handling, covered by the tests).
- The image service now runs as an ES module (`server.mjs`), required by
  `http-proxy-middleware` 4.x. No other behavior change.
- `npm audit` is now a blocking CI check. Its single tolerated finding is
  the unfixable `braces` advisory (GHSA-vfj7-8cjw-p6xm, CVE-2026-93687),
  waived with rationale in `scripts/npm-audit-gate.py`: no fixed release
  exists upstream and the add-on never feeds attacker-controlled globs to
  `braces`. Any other vulnerability fails the build.

## 2.3.2

### ✨ New Feature - More Home Assistant folders mounted
- **`/addons`, `/share` and `/media` are now mounted read/write**, so
  Claude can work on local add-ons, shared files and media, not only
  `/config`. `/addons` is where local add-ons are developed on the box.
- **`/backup`, `/ssl` and `/addon_configs` are deliberately not mounted**:
  any signed-in Home Assistant user can reach this root shell through
  ingress. Those folders hold every backup, the TLS private keys and other
  add-ons' state, such as Z-Wave network keys and Matter fabric credentials.
  Adapted from heytcass/home-assistant-addons#145, which mounts all of them
  (the Studio Code Server set).
- The README listed `/addons` as mounted before it was; it now matches.

## 2.3.1

### 🔒 Security - Secrets never go into a checkpoint
- An existing `/config` repository may not ignore `secrets.yaml`. The Changes
  tab now never lists, diffs, reverts or commits secrets, `.storage`,
  `.cloud`, databases, keys, `.env` or `.git-credentials`, whatever the
  repository's `.gitignore` says, so a checkpoint you push later can't
  publish them.
- `.git` is hidden from the Files tab and can't be previewed: remote URLs in
  `.git/config` can contain access tokens.

## 2.3.0

### ✨ New Feature - Changes tab: see and undo what Claude edited
- **± Changes** in the sidebar lists every file in `/config` that changed
  since the last checkpoint (M modified, A added, D deleted). Click one to see
  the diff, coloured line by line.
- **↩ Revert file** puts a file back as it was at the last checkpoint,
  including files Claude deleted. It takes two clicks. New files are never
  deleted for you.
- **✓ Accept all changes** saves the current state as the new checkpoint (a
  local git commit; nothing is ever pushed). Also two clicks.
- **No git yet?** The tab offers to start tracking `/config`: a local
  repository with a `.gitignore` that leaves out `secrets.yaml`, `.storage`,
  databases and logs. An existing repository is used as it is, with your own
  git identity if you have one.
- Restored files keep their original owner. git runs without a shell, every
  path must stay inside `/config`, and a repository rooted above `/config` is
  ignored.

## 2.2.1

### 🛠️ Improvement - Sidebar on the right, collapses to a rail
- The Files sidebar now sits on the right of the terminal.
- Hiding it (») leaves a thin rail with buttons to open it again on Files or
  Recent changes, instead of making it disappear.
- Drag its left edge to resize it; the width is remembered.

### 🐛 Bug Fix - White band down the terminal's right edge
- The browser drew xterm's scrollbar in light mode. The page and the terminal
  now use a dark color scheme.

## 2.2.0

### ✨ New Feature - Files sidebar
- **🗂️ Files button** in the header opens a sidebar next to the terminal (it
  covers the terminal on phones). It remembers whether it was open.
- **Files tab**: a tree of `/config`. Click a file to preview it, then
  **Insert path** types its path at the prompt so you can hand it to Claude.
  Hidden files are off by default.
- **Recent changes tab**: files in `/config` changed in the last hour, day or
  week, newest first, so you can see what Claude just edited. Folders HA
  rewrites on its own (`.storage`, `deps`, `tts`, databases, logs) are left
  out.
- **✓ Check HA configuration**: runs `ha core check` and shows the result, so
  you can validate Claude's edits before restarting Home Assistant.
- Read-only: the sidebar never writes files. Paths are resolved with
  `realpath` and must stay inside `/config`, so symlinks can't reach other
  folders and `/data` (where your Claude login lives) is not browsable. Like
  the terminal, it is only reachable through ingress.

## 2.1.14

### ✨ New option - `init_commands` (#33)
- Shell commands run once on every start, after persistent packages and
  before the terminal, with their output in the add-on log. Thanks
  @heizie78 for the idea and the clear use case.
- Each command gets 120 seconds, so one that never ends can't keep the panel
  down. Start services in the background (`nohup ... &`).
- Only the add-on configuration is used. Nothing in `/config` is run
  automatically, because other add-ons can write there.

### 🐛 Bug Fix
- A list option missing from the stored configuration is treated as empty
  instead of the text `null`.

## 2.1.13

This release brings the community work from
[nsleigh/claude-code-ha](https://github.com/nsleigh/claude-code-ha) (2.1.0 to
2.1.12 below) into the main repository. Thank you @nsleigh, @PeterLinuxOSS
and @mmackenzie2026.

### ⚠️ Upgrading from 2.0.x: direct ports are now closed by default
- Ports 7680 and 7681 are no longer published. Both served a root shell with
  no login, and the sidebar panel (ingress) needs neither. The panel works as
  before.
- If you opened the terminal at `http://<ha>:7681` or `:7680`, set the port
  again under the add-on's **Network** settings. It then works as before (and
  the log warns that it has no login of its own).
- More in 2.1.6 below.

### 🐛 Bug Fix - Session picker ignores the keyboard (#32, #36)
- When Claude Code exits without restoring the terminal (a crash, a kill, an
  out-of-memory restart), it leaves the terminal in raw mode with extended
  keyboard reporting on. The menu then never sees Enter and nothing echoes.
- The session picker now resets the terminal every time it draws the menu.

### 🐛 Bug Fix - `persist-install` didn't persist anything (#34, #38)
- `apk info -L` prints paths without a leading slash, so no file ever matched
  and nothing was copied to `/data/packages`, although the script reported
  success. Fixed in `persist-install` (#38 by @mmackenzie2026) and in
  `persistent-packages.sh`.

### 🔒 Security
- The login link watcher only posts Claude's OAuth authorize link, not other
  claude.ai links in the terminal (Remote Control sessions, docs). It does not
  run at all when `claude_code_oauth_token` is set.
- Uploaded images get their file extension from the MIME type instead of the
  browser's file name, because the path is typed at the prompt.

### 🛠️ Robustness
- The image build gives `claude --version` 60 seconds, so a binary that spins
  on a CPU without AVX can't hang the build.
- Reinstalling the `use_persistent_claude` copy at startup is capped at 5
  minutes, so an offline boot can't keep the panel down.
- The startup health check counts every failed check instead of stopping at
  the first one.

## 2.1.12

### 🛠️ Improvement - Smaller Home Assistant backups
- Most of the backup size was already fixed in 2.1.7, which stopped the npm
  cache piling up in `/data` (backups of 1-2 GB or more). This release trims
  what is left.
- **Downloadable files are left out of backups** (`backup_exclude`): the
  `use_persistent_claude` install in `/data/npm` (about 240 MB), old Claude
  binaries from `claude update`, and caches. Login, settings, sessions,
  skills, plugins and `persist-install` packages are still backed up.
- **The persistent Claude install comes back by itself**: with
  `use_persistent_claude` on and nothing in `/data/npm` (after a restore, or
  when first enabled), startup now installs it instead of only logging a
  warning and using the image's copy. An install that exists but fails its
  check is still left alone.
- The image itself (about 240 MB compressed) is still in every backup,
  because Home Assistant builds the add-on locally and saves locally built
  images with it.

## 2.1.11

### 🐛 Bug Fix - Session picker alignment
- **Header box**: the "Interactive Session Picker" line was one space short,
  so its right border sat one column left of the rest of the box.
- **Menu option 4**: removed the extra space after the ⚙️ icon so "Custom
  Claude command" lines up with the other options.

## 2.1.10

### 🐛 Bug Fix - Add-on build can no longer hang forever installing Claude Code
- **The image no longer runs `https://claude.ai/install.sh`**: its final
  `claude install` step is an interactive screen, and in a build with no
  terminal it could wait forever with no error anywhere. The `npm` fallback
  never ran, because nothing failed (ESJavadex/claude-code-ha#44, thanks
  @faignartvercouter-web and @Solidus756).
- **Claude Code is now downloaded directly**: the native musl binary for the
  latest version comes straight from the npm registry, the same binary the
  installer would have fetched. If that fails the build falls back to
  `npm install`, and if both fail the build now stops with an error instead
  of producing an image without Claude. Approach adapted from
  heytcass/home-assistant-addons 2.5.1.
- **`/data/home/.local/bin/claude` now links to `/usr/local/bin/claude`**: the
  old link pointed at the installer's `/root/.local/bin/claude`, so on
  existing installs it is replaced on the next start. A link made by
  `claude update` is left alone. armv7 is unchanged (npm, 1.0.128).

## 2.1.9

### ✨ New Feature - Login link as a Home Assistant notification
- **Claude's OAuth login link is posted as a clickable notification** the
  moment it appears in the terminal, so you can open it from the Home
  Assistant UI or the Companion app instead of copying a long wrapped URL. The
  notification is dismissed automatically once login succeeds, and any left
  over from before a restart (whose link can no longer work) is cleared on
  startup. You still paste the authorization code into the terminal.
- **A used link is never posted again**: unlike the original, the watcher
  remembers which links it has posted, so when the access token later expires
  it doesn't re-post the dead link still in the terminal's scrollback.
  Adapted from heytcass/home-assistant-addons 2.5.2 and 2.5.3 (contributed
  there by @heman22union).

## 2.1.8

### ✨ New Feature - Four new options from the original add-on
- **`working_directory`**: start the terminal and Claude somewhere other than
  `/config`, e.g. `/config/my_repo`. A path that doesn't exist logs a warning
  and falls back to `/config`.
- **`claude_code_oauth_token`**: log in non-interactively with a token from
  `claude setup-token`. It reaches every Claude in the session through the
  environment, is masked in the UI and never logged, but is stored in the
  add-on configuration and so in backups.
- **`enable_remote_control`**: launch Claude with `--remote-control`, so the
  session also appears as "Home Assistant" in the Claude app and at
  claude.ai/code. Needs a normal claude.ai login; the log warns if it is
  combined with a token or with `dangerously_skip_permissions`.
- **`claude_extra_args`**: extra flags for every Claude launch, e.g.
  `--model ...`. Quoting works: `--append-system-prompt 'be terse'` arrives as
  one argument.
- All launch flags now apply to the session picker's New / Continue / Resume /
  custom options too, not only to auto-launch.
  Adapted from heytcass/home-assistant-addons 2.3.0, 2.5.4, 2.5.5 and 2.6.0.

## 2.1.7

### 🐛 Bug Fix - Startup and backup fixes from the original add-on
- **Startup no longer needs the network**: ttyd and tmux are now part of the
  image instead of being installed with `apk` on every boot. Before, a boot
  with no internet (or a slow Alpine mirror) stopped the add-on before the
  terminal started.
- **Much smaller backups**: npm and pip caches no longer go into `/data`,
  which is included in every Home Assistant backup. Every Claude update
  through npm (`auto_update_claude_on_start`, which runs on every start, or
  the session picker's update option) added the downloaded package to
  `/data/home/.npm`, and nothing ever removed it, so backups grew with every
  update: 2.3 GB on a heavily updated 2.1.5 install. `persist-install
  --python` likewise left pip's cache in `/data/.cache/pip`. Both are deleted
  on the next start.
- **Old Claude Code versions pruned**: each native `claude update` leaves a
  ~250 MB binary in `/data`. On startup, all but the active version and the
  newest one are removed.
- **Missing AVX is reported**: Claude Code needs AVX on x86-64, and VMs using
  a generic CPU type (Proxmox/QEMU `kvm64` or `qemu64`) hide it, so every
  `claude` command hangs at 100% CPU with nothing in the log. The add-on log
  and health check now say so and name the fix: set the VM's CPU type to
  `host`, then fully shut the VM down and start it again.
- **Health check runs Claude instead of only finding it**: it now runs
  `claude --version` (with a 10 second timeout) and shows the error, so a
  binary that exists but can't run is no longer reported as fine.
  Adapted from heytcass/home-assistant-addons 2.3.0, 2.5.3 and 2.5.4.

## 2.1.6

### 🔒 Security - Close the unauthenticated ports and drop an unused permission
- **Ports 7680 and 7681 are no longer published by default**: both serve a
  root shell with no login of their own, so anyone on the local network could
  open one without a Home Assistant account. Ingress (the sidebar panel) does
  not need either. If you used them to work around ingress typing lag, map them
  again under Configuration → Network; the log warns while they are published.
  Installs that changed the port mapping keep their setting.
- **Unpublished ports are now closed to other add-ons too**: the web UI
  accepts only Home Assistant's ingress proxy unless 7680 is published, and
  ttyd binds to loopback unless 7681 is published. Before, any add-on on the
  internal hassio network could reach the shell.
- **`auth_api` permission dropped**: it only allows checking Home Assistant
  usernames and passwords, and nothing in the add-on uses it.
- **Security section in DOCS.md**: explains that any signed-in Home Assistant
  user, not only admins, can open the terminal through its ingress URL.
  Adapted from heytcass/home-assistant-addons 2.2.1 and 2.5.4.

## 2.1.5

### 🐛 Bug Fix - Image and text paste in the web terminal
- **Pasting an image while the terminal has focus now uploads it**: the paste
  listener is now attached inside the terminal iframe (re-attached on every
  ttyd reconnect). Before, paste events fired inside the iframe and the page
  never saw them.
- **Ctrl+V no longer shows "No image found in clipboard"**: Ctrl+V is kept
  away from xterm.js, so Claude Code no longer receives `^V` and tries to read
  the container's empty clipboard. On Windows/Linux the browser's normal paste
  runs, so Shift+Ctrl+V is no longer needed for text. On macOS, Ctrl+V reads
  the clipboard through the async Clipboard API (needs HTTPS and a one-time
  permission).
- **Text paste is reliable after an image upload**: the uploaded path is
  inserted at the prompt with xterm's own `term.paste()`. The user's clipboard
  is no longer overwritten, and the synthetic keypress/input events that could
  repeat or garble terminal input have been removed.

## 2.1.4

### 🛠️ Improvement - Update menu option shows whether an update is available
- **The "Update Claude Code" line now includes versions**: `(2.1.226 → 2.1.277
  available)`, `(2.1.277, up to date)`, or `(latest version unknown)` when the
  registry cannot be reached.
- The latest version comes from the npm registry, cached for an hour in
  `/data/.cache/claude-latest-version` so the menu redraw does not hit the
  network each time (3 second timeout on a cold lookup). On ARMv7, where the
  install is pinned to `1.0.128`, it compares against the pin instead.
- Running the update clears the cache so the menu reflects the new version
  straight away.

## 2.1.3

### 🐛 Bug Fix - Version shown in the session picker looked stuck/hardcoded
- **The banner's version check now resolves `/usr/local/bin/claude` directly**
  instead of a bare `claude` lookup through `PATH`. `PATH` puts the image's
  baked-in default binary (`/data/home/.local/bin/claude`) ahead of
  `/usr/local/bin/claude` — the binary the persistent-Claude update actually
  changes — so the version line never reflected an update and looked hardcoded.

## 2.1.2

### ✨ New Feature - Manual "Update Claude Code" menu option
- **New session picker option** to update Claude Code on demand, without waiting
  for a container restart. It only appears when `use_persistent_claude` is
  enabled — otherwise there's no persistent install for it to update, so the
  menu is unchanged.
- Runs the same `npm install -g <spec> --prefer-online` into `/data/npm` that
  `setup_persistent_claude()` uses on startup, then re-links `/usr/local/bin/claude`
  and prints the resulting version. `run.sh` now exports `USE_PERSISTENT_CLAUDE`,
  `PERSISTENT_CLAUDE_ROOT`, `CLAUDE_BIN_LINK`, and `CLAUDE_NPM_SPEC` so the picker
  reuses the exact same install path and architecture-resolved package spec
  instead of duplicating that logic.

## 2.1.1

### 🐛 Bug Fix - Persistent Claude update ignored until you exited the session once
- **Auto-launch now calls `/usr/local/bin/claude` directly.** The startup command
  built by `get_claude_launch_command()` ran a bare `claude`, which `PATH`
  resolved to `/data/home/.local/bin/claude` — the image's baked-in default —
  ahead of `/usr/local/bin/claude`, the binary `setup_persistent_claude()` keeps
  up to date when `use_persistent_claude`/`auto_update_claude_on_start` are
  enabled. The session picker already used the absolute path, which is why
  exiting back to the menu and relaunching showed the updated version while the
  very first launch after a restart did not.

## 2.1.0

### 🐛 Bug Fix - Copying out of the terminal did nothing (#30)
- **Mouse selection now really reaches the clipboard.** ttyd 1.7.7 — the newest
  release, and the one Alpine 3.21 ships — copies a selection with
  `document.execCommand('copy')`. xterm.js keeps its selection internally and
  paints it on a canvas, so there is no DOM selection to copy: the call was a
  no-op, yet ttyd showed its `✂` overlay every time. Selections are now read with
  `terminal.getSelection()` and written with `navigator.clipboard.writeText()`,
  falling back to a hidden textarea where that API does not exist.
- **`/copy` works.** ttyd 1.7.7 loads no clipboard addon, so the OSC 52 sequence
  Claude Code emits was silently discarded. The add-on now registers its own
  OSC 52 handler on ttyd's terminal, sharing the same clipboard writer.
- **tmux forwards OSC 52.** `set -g set-clipboard on` replaces tmux's default
  `external`, which drops what applications in the pane send, and
  `set -as terminal-features ',*:clipboard'` makes tmux emit the sequence outwards
  without depending on `$TERM`'s terminfo carrying `Ms`.
- **The `✂` overlay is now honest** — it appears only after the clipboard write
  actually succeeded, instead of on every selection.
- **No ttyd fork and no frontend rebuild.** ttyd exports its xterm.js instance as
  `window.term` and is already proxied same-origin at `/terminal/`, so the fix is
  one vanilla-JS file, `image-service/public/terminal-clipboard.js`. Upgrading ttyd
  would not have helped: 1.7.7 is the latest release and still has both bugs.

### ✨ New Feature - Copying on a phone
- **`📋 Copy` button and dialog.** xterm.js registers no touch handlers in its
  selection service and paints to a canvas, so a finger can select nothing in the
  terminal at all — on a phone there was no way to copy anything. The button reads
  the text out of the xterm.js buffer into a textarea, where a long-press gives
  the native selection handles, with a one-tap "Copy all" and a
  visible-screen/full-scrollback switch.
- **`🔗 Copy link` appears by itself when a link is on screen.** Copying an OAuth
  login URL is one tap, no selecting. It names the host it copied, since a phone
  has no hover to check with.
- **Split links are put back together.** A link that the terminal broke across
  rows used to be copied as whatever fitted on one row. Rebuilding it needs the
  row geometry, and three different splits were measured live in this add-on's
  own terminal, each leaving a different trace:
  - a hard wrap fills the row and re-indents the remainder, so joining rows
    verbatim drops the indent into the middle of the URL;
  - Claude Code's renderer breaks a long URL at a `/` when the next segment would
    not fit, leaving a row that is *not* full;
  - and it lays its output out one column short of the pane, so any rule keyed on
    the pane width never fires. The wrap column is now measured from the rows
    themselves rather than assumed.
- **A cut-off link is refused, not copied.** Trailing `…`, a cut percent-escape,
  a dangling `?`/`&`/`=`, or a link still running at the edge of the rows read all
  mean "widen the search, then say it is cut off" — pasting half a URL fails with
  nothing on screen explaining why.
- **Swiping scrolls the terminal.** xterm.js 5.5 drops `touchstart`/`touchmove`
  outright while the application has mouse reporting on, and never turns touch
  into a mouse report — so on a phone or a touch PC the history could not be
  scrolled at all. The wheel has its own code path, which is why a mouse always
  worked. Swipes are now translated into wheel events, so xterm.js encodes them
  exactly as it would a real wheel. Vertical is claimed only once a full row of
  movement has built up; pinch-zoom and horizontal panning stay with the browser.
  A swipe is ignored when the buffer has no scrollback: xterm.js turns a wheel
  event into arrow keys there and sends them as *input*, so under tmux every
  swipe walked Claude Code's message history into the prompt. Scrolling a
  full-screen app needs real mouse reporting — turn on the `tmux_mouse` option.
- **The on-screen keyboard no longer covers the prompt.** It shrinks the visual
  viewport but leaves `100vh` alone, so the terminal kept its full height and its
  bottom rows — where you type — sat behind the keyboard. The page follows
  `visualViewport` instead, which makes ttyd refit to what is actually visible.


### 🔧 Technical
- Header buttons have a fixed height and a separately sized icon. Emoji sit on a
  larger em box than the label text, so each button was taking its height and
  width from its own glyph and the row came out ragged.
- Plain-HTTP limitation documented in `DOCS.md`: `navigator.clipboard` is a
  secure-context API, so over `http://homeassistant.local:8123` the fallback needs
  a user gesture. Every button tap is one; an OSC 52 sequence arriving from the
  terminal is not, so `/copy` is refused there and the page says so in words and
  points at `📋`. Serving Home Assistant over HTTPS enables it.
- OSC 52 *read* requests are swallowed instead of answered, so a program running
  in the terminal cannot read the host clipboard.
- New regression coverage: 72 Node tests for the clipboard bridge
  (`tests/test-terminal-clipboard.js`, wired into `tests/run-tests.sh`) plus tmux
  clipboard assertions in `tests/test-production-run.sh`. The link-rebuilding
  fixtures are the literal rows captured from a running terminal.

## 2.0.13

### Bug fixes
- Disabled tmux mouse capture by default so browser paste, including OAuth codes, is reliable; added the `tmux_mouse` option for users who want it (#26).
- Fixed configured APK and pip package installation by handling Bashio's newline-separated list output directly instead of parsing it as JSON (#25).
- Updated persistent Claude detection for current npm releases, which provide `bin/claude` instead of the removed `cli.js` entry point (#21).
- Restored ARMv7 builds after upstream asset changes: Claude Code uses the final portable JavaScript release (`1.0.128`), HA CLI stays on the last release that still ships the ARMv7 asset (`4.46.0`), and GitHub CLI uses its ARMv6-compatible binary pinned to a version verified to publish it. The 64-bit builds continue using current native releases.
- Fixed the architecture detection at the root: the Dockerfile now resolves the target from Home Assistant's `BUILD_ARCH` build argument (falling back to BuildKit's `TARGETARCH`/`TARGETVARIANT` and finally `uname`). The previous `TARGETARCH = "arm/v7"` check never matched — BuildKit reports 32-bit ARM as `TARGETARCH=arm` with `TARGETVARIANT=v7` — so ARMv7 builds silently fell through to the "unsupported architecture" error and the Claude version pin was ignored.
- Persistent Claude overrides are now activated only after the installed binary passes a version check (run under a `timeout` so a hung `--version` cannot block startup); 32-bit ARM startup updates stay on the portable release instead of replacing it with an unsupported native wrapper.

## 2.0.12

### 🐛 Bug Fix - Claude Code ≥2.1.181 crashes with `statx: symbol not found`
- **Bumped base image from Alpine 3.19 to Alpine 3.21** (musl 1.2.4 → musl 1.2.5)
  - Claude Code's native Bun binary began referencing the `statx` libc wrapper at
    v2.1.181. musl only added this wrapper in 1.2.5 (Alpine 3.20+); Alpine 3.19
    (musl 1.2.4) does not export it, causing every version ≥2.1.181 to fail at
    dynamic-link time with `Error relocating … statx: symbol not found` (exit 127).
  - The host Linux kernel has had the `statx` *syscall* since 4.11; only the
    userspace musl wrapper was missing.
  - With musl 1.2.5 present, Claude Code ≥2.1.181 (and the current latest) loads
    and runs correctly.
- **Note on AVX2**: The crash was a linker error, **not** a CPU instruction issue.
  The existing 2.1.179 binary already runs on non-AVX2 hardware (e.g. AMD GX-415).

## 2.0.11

### ✨ New Feature - Optional Persistent Claude Code Override
- **Safe-by-default persistent Claude support**: Added optional `use_persistent_claude` mode that lets advanced users run a Claude Code version installed under `/data/npm/`
  - **Default remains unchanged**: the add-on still uses the Claude version baked into the image unless explicitly enabled
  - **Official startup-managed symlink**: `/usr/local/bin/claude` now points to the persistent install during startup when present
  - **No self-modifying menu scripts**: persistent override is handled in `run.sh`, keeping behavior deterministic and easier to support
- **Optional startup updates**: Added `auto_update_claude_on_start` (default: `false`)
  - When enabled together with `use_persistent_claude`, the add-on runs `npm install -g @anthropic-ai/claude-code@latest` into `/data/npm/` at startup
  - If the update fails, startup continues and uses the previously installed persistent version when available
- **Session picker version visibility**: Interactive menu now shows the active Claude Code version at the top

## 2.0.10

### 🐛 Bug Fix - CPU Compatibility with AVX Fallback
- **Native installer with automatic npm fallback**: Fixed Docker build failure on CPUs without AVX support (#5)
  - **How it works**: Tries native installer first (Bun-based, recommended by Anthropic); if it fails (e.g., CPU lacks AVX), automatically falls back to npm installation
  - **Affected hardware**: Older NUCs, Intel Atom/Celeron processors, some virtualized environments (Proxmox, VirtualBox on older hosts)
  - **Modern hardware**: No change — continues using the native installer as before
  - **Result**: Add-on now builds on all CPUs without sacrificing the recommended install method for capable hardware

## 2.0.9

### 🐛 Bug Fix - First Connection Drop on Terminal Load
- **Removed invalid ttyd client options**: `enableReconnect` and `reconnectInterval` are hterm options not supported by ttyd 1.7.4 (xterm.js-based), causing the WebSocket client to error and disconnect on first load
  - Kept only valid options: `--ping-interval 30` and `--client-option reconnect=5`
  - First connection now establishes cleanly without requiring a retry

## 2.0.8

### 🐛 Bug Fix - Image Service Crash on WebSocket Errors (#8)
- **Fixed `res.status is not a function` crash**: The proxy `onError` handler in `server.js` now checks whether `res` is an Express response (HTTP) or a raw socket (WebSocket) before calling `.status()`
  - Previously, WebSocket proxy errors crashed the entire image service process
  - Now gracefully handles both HTTP and WebSocket error scenarios

### 🐛 Bug Fix - Disable Auto-Update Nag Inside Container (#7)
- **Suppressed Claude CLI update prompts**: Set `DISABLE_AUTOUPDATER=1` in both runtime environment and profile script
  - Claude Code binary is baked into the container image; updates are delivered via add-on releases
  - Eliminates the persistent "update available" banner on every session start

### 🐛 Bug Fix - Session Reconnection After Disconnect (#6)
- **Fixed "Press return to reconnect" not working**: Removed `exec` from session picker launch functions so Claude exiting returns to the menu instead of terminating the process
  - When Claude CLI exits (via `/exit`, Escape, or crash), the session picker menu now reappears automatically
  - Bash shell sessions also return to menu on `exit`
  - Removed aggressive EXIT trap that was killing the session picker prematurely
- **Added ttyd keepalive and auto-reconnect**: Configured `--ping-interval 30` and client-side reconnect options to prevent WebSocket idle disconnects and automatically recover from network interruptions

## 2.0.7

### 🐛 Bug Fix - Native Install Path Mismatch
- **Fixed "installMethod is native, but directory does not exist" error**: Claude binary now available at `$HOME/.local/bin/claude` at runtime
  - **Root cause**: Native installer places Claude at `/root/.local/bin/claude` during Docker build, but at runtime `HOME=/data/home`, so Claude's self-check looks in `/data/home/.local/bin/claude` which didn't exist
  - **Solution**: Symlink created from `/data/home/.local/bin/claude` → `/root/.local/bin/claude` on startup
  - **PATH updated**: Added `/data/home/.local/bin` to PATH in both runtime and profile script
  - **Result**: Claude native binary resolves correctly regardless of HOME directory change

## 2.0.6

### 🛠️ Improvement - Native Claude Code Installation
- **Migrated to native installer**: Claude Code now installed using Anthropic's recommended native binary installer
  - Replaces npm installation (`@anthropic-ai/claude-code`) with `curl -fsSL https://claude.ai/install.sh | bash`
  - More reliable builds (no npm retry logic needed)
  - Follows Anthropic's official distribution method
  - npm installation is deprecated by Anthropic
- **Updated health checks**: Network connectivity now validates `claude.ai` instead of npm registry
- **Simplified run.sh**: Removed `node $(which claude)` wrapper, now calls `claude` directly

## 2.0.5

### 🐛 Bug Fix - Claude CLI Not Found
- **Fixed session picker failing to launch Claude**: Used full path `/usr/local/bin/claude`
  - ttyd bash sessions don't inherit full PATH from parent process
  - All claude invocations now use absolute path for reliability

## 2.0.4

### ✨ New Feature - GitHub CLI Pre-installed
- **GitHub CLI (gh) included**: GitHub's official CLI tool now pre-installed in Docker image
  - Create, view, and manage GitHub issues and pull requests
  - Work with GitHub repositories directly from the terminal
  - Authenticate with `gh auth login`
  - Essential for git workflows: `gh pr create`, `gh issue list`, `gh repo clone`
  - Automatically fetches latest version during build

### 🛠️ Improvement - Persistent GitHub Authentication
- **GitHub credentials survive reboots**: `GH_CONFIG_DIR` set to `/data/.config/gh`
  - Login once with `gh auth login`, credentials persist across container restarts
  - Consistent with Claude credential persistence approach
  - No need to re-authenticate after Home Assistant updates
- **Session picker menu option**: New "🐙 GitHub CLI login" option (choice 6)
  - Guided authentication flow with browser or token options
  - Shows current auth status before prompting
  - Instructions for creating GitHub personal access tokens

## 2.0.3

### ✨ New Features - Enhanced Developer Toolkit
- **Pre-installed Python libraries**: Common libraries for Home Assistant scripting
  - `py3-requests` - HTTP library for API calls
  - `py3-aiohttp` - Async HTTP client/server
  - `py3-yaml` - YAML parsing for HA configuration
  - `py3-beautifulsoup4` - HTML/XML parsing
- **Additional system tools**: More utilities available out-of-the-box
  - `vim` - Advanced text editor
  - `wget` - File download utility
  - `tree` - Directory tree visualization
  - `yq` - YAML processor (essential for Home Assistant configs)

### 📚 Documentation
- **Community Tools section**: Added links to community-built tools in README
  - Featured: `ha-ws-client-go` by @schoolboyqueue for WebSocket API access

### 🔗 PR Attribution
- Incorporates contributions from PR #1 (adapted to current codebase)

## 2.0.2

### 🐛 Bug Fix - Claude CLI Launch Failure
- **Fixed session picker dropping to Node.js REPL**: Claude Code CLI now launches correctly
  - **Root cause**: Scripts incorrectly used `node "$(which claude)"` which passes the claude binary path to Node.js as if it were a JS file to execute
  - **Symptom**: Selecting "New interactive session" showed `Welcome to Node.js v20.15.1` and `>` prompt instead of launching Claude
  - **Solution**: Changed all invocations to use `exec claude $flags` directly, since `claude` is already a properly wrapped executable
  - **Affected scripts**: `claude-session-picker.sh`, `claude-auth-helper.sh`
  - **Result**: All session picker options now correctly launch Claude Code CLI

## 2.0.1

### 🐛 Bug Fix - Build Error
- **Removed unpublished plugin from Dockerfile**: Fixed Docker build failure
  - Plugin `@ESJavadex/claude-homeassistant-plugins` not yet in registry
  - Plugins now recommended for manual installation
  - Build process works correctly again

## 2.0.0

### 🎉 Major Release - Enhanced Developer Experience

### ✨ New Features

- **Git Pre-installed**: Git version control included in base Docker image
  - No need to use `persist-install git` anymore
  - Available immediately on fresh installs
  - Enables version control workflows within the terminal

### 📦 Recommended Plugins

For an enhanced experience, manually install the Claude Home Assistant Plugins:

```bash
npx claude-plugins install @ESJavadex/claude-homeassistant-plugins/homeassistant-config
```

See [claude-homeassistant-plugins](https://github.com/ESJavadex/claude-homeassistant-plugins) for details.

## 1.7.1

### ✨ Improvement - Auto-Copy & Focus for Image Uploads
- **Streamlined image workflow**: Path automatically copied and terminal focused after upload
  - **Auto-copy to clipboard**: File path instantly copied when image uploaded
  - **Auto-focus terminal**: Terminal iframe automatically focused and ready
  - **Auto-paste attempt**: Tries to paste path directly (may be blocked by browser security)
  - **Clear status**: Shows "Ready to use! (path in clipboard)"
  - **Workflow**: Upload image → Press Cmd+V → Done!
  - **Fallback**: If auto-paste blocked, just press Cmd+V (clipboard already has path)

**How it works now**:
1. Paste/drag/upload an image
2. Path is automatically copied to clipboard
3. Terminal is automatically focused
4. Just press Cmd+V to paste the path
5. Ask Claude to analyze it!

This makes the image workflow nearly seamless - you don't need to click anything after uploading!

## 1.7.0

### ✨ New Feature - Voice Input with Web Speech API
- **Talk to Claude instead of typing**: Built-in speech-to-text using Chrome's Web Speech API
  - **Press-to-talk button**: Click 🎤 Voice Input button in header
  - **Real-time transcription**: See your speech converted to text as you speak
  - **Continuous recording**: Keeps listening until you stop
  - **Editable transcript**: Edit the transcribed text before copying
  - **Copy to clipboard**: One-click copy to paste into Claude Terminal
  - **Keyboard shortcuts**:
    - `Space` - Start/stop recording
    - `Enter` - Copy transcript
    - `Escape` - Close modal
  - **Error handling**: Clear messages for microphone issues, permissions, etc.
  - **No external services**: Uses browser's built-in speech recognition (Chrome, Edge, Safari)
  - **Perfect for**: Long questions, complex queries, hands-free operation

- **How to use**:
  1. Click 🎤 Voice Input button
  2. Click "Start Recording" and speak
  3. Click "Stop Recording" when done
  4. Edit text if needed
  5. Click "Copy Text"
  6. Paste into Claude Terminal!

**Browser support**: Chrome, Edge, Safari (requires microphone permissions)

## 1.6.6

### 🐛 Bug Fix - Clipboard API in Home Assistant Ingress
- **Fixed clipboard copy in iframe context**: Added fallback methods for copying file path
  - **Root cause**: `navigator.clipboard` API is blocked in Home Assistant ingress iframes
  - **Error**: "Cannot read properties of undefined (reading 'writeText')"
  - **Solution**: Multi-tier fallback approach:
    1. Try modern Clipboard API if available
    2. Fallback to `document.execCommand('copy')` with text selection
    3. Final fallback: Select text for manual Cmd+C copy
  - **User feedback**: Shows "✓ Copied!" or "✓ Selected! Press Cmd+C to copy"
  - **Result**: Path copying now works in all contexts (direct access, ingress, iframes)

**Technical note**: Browser security restrictions prevent clipboard access in cross-origin iframes. The new implementation uses progressive enhancement to provide the best experience available in each context.

## 1.6.5

### ✨ UX Improvement - Better Path Visibility for Manual Copy
- **Enhanced upload status display**: Full file path now shown prominently with click-to-copy functionality
  - **Previous**: Only showed filename ("Uploaded: pasted-123.png")
  - **Now**: Shows full path with icon ("📋 /data/images/pasted-123.png (click to copy)")
  - **Persistent display**: Path remains visible until next upload (no auto-hide)
  - **Click-to-copy**: Click the status text to copy path to clipboard
  - **Visual feedback**: Shows "✓ Copied to clipboard!" confirmation
  - **Fallback**: If clipboard API fails, shows error and allows manual selection
  - **User-friendly**: Hover effect and cursor pointer indicate clickability

This improvement addresses the issue where users couldn't easily see or copy the full file path to manually paste into Claude Code CLI.

## 1.6.4

### 🐛 Critical Fix - Home Assistant Ingress Compatibility
- **Fixed 404 errors and config loading failures**: Changed all paths to relative for ingress compatibility
  - **Root cause**: Absolute paths (`/config`, `/terminal/`, `/upload`) don't work with Home Assistant ingress
  - **Impact**: All API endpoints returned 404, terminal wouldn't load, uploads failed
  - **Solution**: Changed to relative paths (`config`, `terminal/`, `upload`)
  - **Why**: Home Assistant ingress adds path prefix `/api/hassio_ingress/TOKEN/` to all requests
  - **Result**: All features now work correctly through Home Assistant ingress

**Technical note**: This is a common Home Assistant add-on issue. When using ingress, all fetch calls and iframe sources must use relative paths (without leading `/`) to work correctly with the ingress path prefix.

## 1.6.3

### 🐛 Bug Fix - Image Service Startup Logging
- **Improved error visibility**: Node.js console output now shown directly in add-on logs
  - **Previous issue**: Errors were hidden in /var/log/image-service.log
  - **Solution**: Pipe Node.js stdout/stderr directly to add-on logs with `[Image Service]` prefix
  - **Added checks**: Verify server.js and node_modules exist before starting
  - **Auto-recovery**: Attempt `npm install` if node_modules is missing
  - **Result**: All startup errors now visible in `ha addons logs`

This will help diagnose why the image service isn't starting properly.

## 1.6.2

### 🐛 Critical Bug Fix - Express Route Order
- **Fixed 404 errors on API endpoints**: API routes now registered before static file middleware
  - **Root cause**: Static file middleware was placed before API routes in Express app
  - **Impact**: `/config` returned HTML instead of JSON, `/terminal` returned 404
  - **Solution**: Moved all API routes (/health, /config, /upload, /terminal) before static middleware
  - **Result**: All endpoints now work correctly

This is a common Express.js gotcha - middleware order matters! Static file middleware should come AFTER API routes to prevent it from intercepting API requests.

## 1.6.1

### 🐛 Bug Fixes - Image Paste Service
- **Fixed upload JSON parse errors**: Server now returns proper JSON error responses instead of HTML
  - **Root cause**: Multer errors were not caught, Express returned default HTML error pages
  - **Solution**: Added Multer-specific error handling middleware
  - **Impact**: Upload errors now show clear, actionable messages

- **Fixed terminal not loading through Home Assistant ingress**: Terminal now loads via proxy endpoint
  - **Root cause**: iframe tried to access ttyd on port 7681 directly, incompatible with ingress
  - **Solution**: Added http-proxy-middleware with WebSocket support, created /terminal/ proxy endpoint
  - **Impact**: Terminal works correctly through Home Assistant ingress

- **Improved paste event detection**: Better debugging and compatibility
  - Added detailed console logging for troubleshooting
  - Added window-level paste handler as fallback
  - Enhanced error handling in upload function

### 📦 Dependencies
- Added `http-proxy-middleware@^2.0.6` for WebSocket-capable terminal proxying

## 1.6.0

### ✨ New Feature - Image Paste Support
- **Paste images directly in the terminal**: Upload images via paste (Ctrl+V), drag-drop, or upload button
  - **Lightweight Node.js service**: ~10MB RAM overhead, ARM-compatible for Raspberry Pi
  - **Multiple upload methods**: Clipboard paste, drag-and-drop, or button click
  - **Persistent storage**: Images saved to `/data/images/` (survives restarts)
  - **Claude integration**: Use uploaded images with Claude Code CLI for analysis, OCR, etc.
  - **File formats**: Supports JPEG, PNG, GIF, WebP, SVG (10MB limit)

- **Architecture changes**:
  - New image upload service on port 7680 (Express + Multer)
  - Custom HTML interface embeds ttyd terminal (port 7681)
  - Home Assistant ingress now points to port 7680
  - Both services run concurrently in the container

- **User experience**:
  - Copy image → Paste in terminal → Automatic upload
  - File path shown in status bar: `/data/images/pasted-<timestamp>.png`
  - Use with Claude: `analyze /data/images/pasted-123.png`

### 📚 Documentation
- Added `IMAGE_PASTE.md` with complete feature documentation
- Updated CLAUDE.md with image paste development notes
- Documented troubleshooting and browser compatibility

### 🔧 Technical Details
- Dependencies: Express (4.18.2), Multer (1.4.5-lts.1)
- Security: MIME type validation, 10MB size limit, isolated storage
- Performance: Minimal CPU usage, only active during uploads
- Compatibility: All supported architectures (amd64, aarch64, armv7)

## 1.5.2

### 🐛 Critical Bug Fix - Persistent Packages PATH
- **Fixed persistent packages not available in terminal**: Packages installed via `persist-install` are now correctly available in all bash sessions
  - **Root cause**: Environment variables (PATH, LD_LIBRARY_PATH) were only set in parent run.sh process
  - **Solution**: Created `/etc/profile.d/persistent-packages.sh` which is auto-sourced by all bash shells
  - **Impact**: `python3`, `ha`, and other installed packages now work immediately after installation
  - **Affected versions**: 1.4.0 - 1.5.1 (packages were installed correctly but not in PATH)

- **Technical details**:
  - ttyd spawns bash sessions that don't inherit parent process environment variables
  - Standard Linux solution: Use `/etc/profile.d/` for system-wide environment configuration
  - Profile script sets HOME, XDG variables, and persistent package paths for all sessions
  - No changes needed to existing installations - automatic on container restart

### 📚 Documentation Updates
- Added troubleshooting section for PATH issues in CLAUDE.md
- Documented the fix and migration path from older versions
- Updated development notes with container testing workflow

## 1.5.1

### 🐛 Bug Fixes
- Improved Home Assistant CLI installation verification
- Enhanced error handling for ha command checks

## 1.5.0

### ✨ New Features
- **Official Home Assistant CLI support**: Install with `persist-install --ha-cli`
  - Auto-detects architecture (amd64, aarch64, armv7, armhf, i386)
  - Downloads binary from official GitHub releases
  - Provides full access to Home Assistant management commands
  - Alternative to Supervisor REST API for programmatic access

## 1.4.0

### ✨ New Features - Persistent Package System
- **`persist-install` command**: Install packages that survive container restarts!
  - Simple syntax: `persist-install python3 git vim`
  - Python packages: `persist-install --python homeassistant-cli requests`
  - List installed: `persist-install --list`
  - Packages stored in `/data/packages` (persistent Home Assistant storage)
  - No need to rebuild Docker image for new tools

- **Auto-install packages on startup**: Configure packages in add-on settings
  - `persistent_apk_packages`: System packages (git, vim, htop, etc.)
  - `persistent_pip_packages`: Python packages (homeassistant-cli, requests, etc.)
  - Automatically installed on every container startup
  - Perfect for your essential toolkit

- **Python virtual environment**: Persistent Python environment
  - Located at `/data/packages/python/venv`
  - Automatically activated when packages are installed
  - Survives reboots and container recreations

### 🏗️ Architecture Improvements
- **Scalable package management**: No longer requires Dockerfile modifications
  - Add packages via terminal command or config
  - Instant package installation without rebuilding
  - Reduced image size (only core tools in image)
  - User-specific package installations

- **Smart PATH management**: Persistent binaries take priority
  - `/data/packages/bin` added to PATH
  - Python venv automatically activated
  - Library paths configured for compiled packages

### 📚 Documentation
- **Container architecture explained**: Comprehensive guide to persistence
  - Why runtime installations (apk add) disappear
  - Difference between image layers and volume layers
  - How persistent storage solves the problem
  - Migration from Dockerfile-based approach to persistent storage

## 1.3.2

### 🐛 Bug Fixes
- **Improved installation reliability** (#16): Enhanced resilience for network issues during installation
  - Added retry logic (3 attempts) for npm package installation
  - Configured npm with longer timeouts for slow/unstable connections
  - Explicitly set npm registry to avoid DNS resolution issues
  - Added 10-second delay between retry attempts

### 🛠️ Improvements
- **Enhanced network diagnostics**: Better troubleshooting for connection issues
  - Added DNS resolution checks to identify network configuration problems
  - Check connectivity to GitHub Container Registry (ghcr.io)
  - Extended connection timeouts for virtualized environments
  - More detailed error messages with specific solutions
- **Better virtualization support**: Improved guidance for VirtualBox and Proxmox users
  - Enhanced VirtualBox detection with detailed configuration requirements
  - Added Proxmox/QEMU environment detection
  - Specific network adapter recommendations for VM installations
  - Clear guidance on minimum resource requirements (2GB RAM, 8GB disk)

## 1.3.1

### 🐛 Critical Fix
- **Restored config directory access**: Fixed regression where add-on couldn't access Home Assistant configuration files
  - Re-added `config:rw` volume mapping that was accidentally removed in 1.2.0
  - Users can now properly access and edit their configuration files again

## 1.3.0

### ✨ New Features
- **Full Home Assistant API Access**: Enabled complete API access for automations and entity control
  - Added `hassio_api`, `homeassistant_api`, and `auth_api` permissions
  - Set `hassio_role` to 'manager' for full Supervisor access
  - Created comprehensive API examples script (`ha-api-examples.sh`)
  - Includes Supervisor API, Core API, and WebSocket examples
  - Python and bash code examples for entity control

### 🐛 Bug Fixes
- **Fixed authentication paste issues** (#14): Added authentication helper for clipboard problems
  - New authentication helper script with multiple input methods
  - Manual code entry option when clipboard paste fails
  - File-based authentication via `/config/auth-code.txt`
  - Integrated into session picker as menu option

### 🛠️ Improvements
- **Enhanced diagnostics** (#16): Added comprehensive health check system
  - System resource monitoring (memory, disk space)
  - Permission and dependency validation
  - VirtualBox-specific troubleshooting guidance
  - Automatic health check on startup
  - Improved error handling with strict mode

## 1.2.1

### 🔧 Internal Changes
- Fixed YAML formatting issues for better compatibility
- Added document start marker and fixed line lengths

## 1.2.0

### 🔒 Authentication Persistence Fix (PR #15)
- **Fixed OAuth token persistence**: Tokens now survive container restarts
  - Switched from `/config` to `/data` directory (Home Assistant best practice)
  - Implemented XDG Base Directory specification compliance
  - Added automatic migration for existing authentication files
  - Removed complex symlink/monitoring systems for simplicity
  - Maintains full backward compatibility

## 1.1.4

### 🧹 Maintenance
- **Cleaned up repository**: Removed erroneously committed test files (thanks @lox!)
- **Improved codebase hygiene**: Cleared unnecessary temporary and test configuration files

## 1.1.3

### 🐛 Bug Fixes
- **Fixed session picker input capture**: Resolved issue with ttyd intercepting stdin, preventing proper user input
- **Improved terminal interaction**: Session picker now correctly captures user choices in web terminal environment

## 1.1.2

### 🐛 Bug Fixes
- **Fixed session picker input handling**: Improved compatibility with ttyd web terminal environment
- **Enhanced input processing**: Better handling of user input with whitespace trimming
- **Improved error messages**: Added debugging output showing actual invalid input values
- **Better terminal compatibility**: Replaced `echo -n` with `printf` for web terminals

## 1.1.1

### 🐛 Bug Fixes  
- **Fixed session picker not found**: Moved scripts from `/config/scripts/` to `/opt/scripts/` to avoid volume mapping conflicts
- **Fixed authentication persistence**: Improved credential directory setup with proper symlink recreation
- **Enhanced credential management**: Added proper file permissions (600) and logging for debugging
- **Resolved volume mapping issues**: Scripts now persist correctly without being overwritten

## 1.1.0

### ✨ New Features
- **Interactive Session Picker**: New menu-driven interface for choosing Claude session types
  - 🆕 New interactive session (default)
  - ⏩ Continue most recent conversation (-c)
  - 📋 Resume from conversation list (-r) 
  - ⚙️ Custom Claude command with manual flags
  - 🐚 Drop to bash shell
  - ❌ Exit option
- **Configurable auto-launch**: New `auto_launch_claude` setting (default: true for backward compatibility)
- **Added nano text editor**: Enables `/memory` functionality and general text editing

### 🛠️ Architecture Changes
- **Simplified credential management**: Removed complex modular credential system
- **Streamlined startup process**: Eliminated problematic background services
- **Cleaner configuration**: Reduced complexity while maintaining functionality
- **Improved reliability**: Removed sources of startup failures from missing script dependencies

### 🔧 Improvements
- **Better startup logging**: More informative messages about configuration and setup
- **Enhanced backward compatibility**: Existing users see no change in behavior by default
- **Improved error handling**: Better fallback behavior when optional components are missing

## 1.0.2

### 🔒 Security Fixes
- **CRITICAL**: Fixed dangerous filesystem operations that could delete system files
- Limited credential searches to safe directories only (`/root`, `/home`, `/tmp`, `/config`)
- Replaced unsafe `find /` commands with targeted directory searches
- Added proper exclusions and safety checks in cleanup scripts

### 🐛 Bug Fixes
- **Fixed architecture mismatch**: Added missing `armv7` support to match build configuration
- **Fixed NPM package installation**: Pinned Claude Code package version for reliable builds
- **Fixed permission conflicts**: Standardized credential file permissions (600) across all scripts
- **Fixed race conditions**: Added proper startup delays for credential management service
- **Fixed script fallbacks**: Implemented embedded scripts when modules aren't found

### 🛠️ Improvements
- Added comprehensive error handling for all critical operations
- Improved build reliability with better package management
- Enhanced credential management with consistent permission handling
- Added proper validation for script copying and execution
- Improved startup logging for better debugging

### 🧪 Development
- Updated development environment to use Podman instead of Docker
- Added proper build arguments for local testing
- Created comprehensive testing framework with Nix development shell
- Added container policy configuration for rootless operation

## 1.0.0

- First stable release of Claude Terminal add-on:
  - Web-based terminal interface using ttyd
  - Pre-installed Claude Code CLI
  - User-friendly interface with clean welcome message
  - Simple claude-logout command for authentication
  - Direct access to Home Assistant configuration
  - OAuth authentication with Anthropic account
  - Auto-launches Claude in interactive mode
