# Claude Terminal Pro

An enhanced terminal interface for Anthropic's Claude Code CLI in Home Assistant.

## About

Claude Terminal Pro is an enhanced fork of the original Claude Terminal add-on, providing a web-based terminal with Claude Code CLI pre-installed plus persistent package management capabilities. Access Claude's powerful AI capabilities directly from your Home Assistant dashboard with the added benefit of installing and persisting custom packages across restarts.

## Installation

You need a Claude subscription that includes Claude Code, or an Anthropic Console
account with API billing. Claude Code isn't included in the free Claude plan. See
[Claude Code account requirements](https://code.claude.com/docs/en/quickstart).

1. Add this repository to your Home Assistant add-on store:
   - Go to Settings → Add-ons → Add-on Store
   - Click the menu (⋮) and select Repositories
   - Add: `https://github.com/esjavadex/claude-code-ha`
2. Install the Claude Terminal Pro add-on
3. Start the add-on
4. Click "OPEN WEB UI" to access the terminal
5. On first use, follow the login prompts and sign in with your Claude plan or Anthropic Console account

## Configuration

The add-on offers several configuration options:

### Auto Launch Claude
- **Default**: `true`
- When enabled, Claude starts automatically when you open the terminal
- When disabled, shows an interactive session picker menu

### Working Directory
- **Default**: empty (starts in `/config`)
- The folder the terminal and Claude start in, e.g. `/config/my_repo`
- Claude asks its one-time "do you trust this folder?" question the first time
  it sees a new directory, then remembers the answer
- A path that doesn't exist logs a warning and falls back to `/config`

### Claude Code OAuth Token
- **Default**: empty (log in through the browser as usual)
- A long-lived token from `claude setup-token` (run it on any machine where
  you're logged in), for setups where the browser login is impractical
- Masked in the Home Assistant UI and never written to the log, but like every
  add-on option it is stored in the add-on configuration, which is included in
  Home Assistant backups
- Can't be used for Remote Control (below), which needs the normal login

### Dangerously Skip Permissions
- **Default**: `false`
- When enabled, Claude runs with `--dangerously-skip-permissions` flag
- **⚠️ WARNING**: This gives Claude unrestricted file system access, and
  removes the last human checkpoint: a misunderstanding, or a prompt injection
  in any file or web page Claude reads, can change your configuration without
  asking you first
- Use only if you understand the security implications (see [Security](#security))
- Useful for advanced users who need full file access

### Enable Remote Control
- **Default**: `false`
- Launches Claude with `--remote-control`, so the same session also appears as
  "Home Assistant" in the Claude mobile app and at
  [claude.ai/code](https://claude.ai/code), where you can drive it from another
  device. The browser terminal keeps working as usual: it's one session
- Applies to every Claude launch, including those from the session picker
- Needs a normal claude.ai login (Pro/Max/Team/Enterprise), not
  `claude_code_oauth_token` or an API key. Claude asks a one-time
  "Enable Remote Control?" question per directory
- **⚠️ With Dangerously Skip Permissions on**, any device signed in to your
  Claude account can drive a root shell that runs tools without asking

### Claude Extra Args
- **Default**: empty
- Extra flags added to every Claude launch, e.g. `--model claude-sonnet-5-5`
- Parsed like a shell command line, so quoting works:
  `--append-system-prompt 'be terse'` arrives as one argument

### tmux Mouse Mode
- **Default**: `false`
- Keep disabled for reliable native browser copy/paste in the ttyd terminal, including OAuth codes
- Enable only if you prefer tmux mouse selection, scrolling, and pane controls

### Your Own tmux Settings
- `~/.tmux.conf` is rewritten from the add-on's options on every start, so edits there don't last. Put your settings in `~/.tmux.local.conf` (`/data/home/.tmux.local.conf`) instead: it's read last, so it wins over the add-on's defaults (including **tmux Mouse Mode**) and survives restarts and updates
- Restart the add-on, or run `tmux source-file ~/.tmux.conf`, to apply a change

### New Line Without Sending
- **Shift+Enter** starts a new line in Claude's prompt instead of sending it. The terminal types `\` + Enter for it, which Claude Code reads as a line break (and bash as a line continuation)
- Claude's `/terminal-setup` isn't needed, and can't configure this browser terminal

### Files Sidebar
- The **🗂️ Files** button in the header (or the rail on the right edge) opens a sidebar with a tree of `/config`. Hide it with » and drag its left edge to resize it. Click a file to preview it and **Insert path** to type its path at the prompt
- **Recent changes** lists the files in `/config` changed in the last hour, day or week, so you can see what Claude edited
- **✓ Check HA configuration** runs Home Assistant's configuration check (`ha core check`) before you restart
- **± Changes** lists what changed in `/config` since the last checkpoint, with a coloured diff per file. **↩ Revert file** restores a file (two clicks) and **✓ Accept all changes** saves a new checkpoint. It uses git: if `/config` isn't a repository yet, the tab offers to create a local one (leaving out `secrets.yaml`, `.storage`, databases and logs). Nothing is pushed anywhere
- Files and Recent are read-only. Changes only writes when you click Revert, Accept or Start tracking. Everything is limited to `/config`

### Giving Claude Files
- Paste (Cmd/Ctrl+V), drag-and-drop onto the terminal, or **📎 Upload** to send images, PDFs, text, YAML, CSV, logs, code or any other file. Several at once work too. Each file is saved to `/data/uploads` and its path is typed at the prompt, ready for your question
- Names are kept, cleaned up for the prompt and given a time stamp, e.g. `/data/uploads/20261020-141233-automations.yaml`. Up to 50 MB per file
- Behind a reverse proxy (NGINX, Caddy, a tunnel), the proxy's own upload limit applies first. NGINX allows only 1 MB unless told otherwise, so set `client_max_body_size 55m;` for Home Assistant if larger uploads fail with "413 Request Entity Too Large"
- Pasting a file copied in Finder or Explorer works in Safari and recent Chrome/Edge; drag-and-drop works in every browser. On an iPhone or iPad, use 📎 to pick from Photos or the Files app, or copy an image (such as a screenshot) and tap 📥 Paste (see [Pasting Into the Terminal](#pasting-into-the-terminal))
- Claude is started with `--add-dir /data/uploads`, so it can read uploads without asking. If you start `claude` yourself from a shell, add that flag, or Claude asks before reading each one
- The add-on marks `/data/uploads` as a trusted folder in `~/.claude.json` at start-up, so Claude doesn't ask "Adding a new directory: /data/uploads ... Is this a directory you created or one you trust?" at the start of every session (Claude Code 2.1.327 and later ask about each added folder that isn't recorded as trusted)
- Uploads are left out of Home Assistant backups and removed after 30 days. Files you want to keep belong in `/config` or `/share`

### Copying Text Out of the Terminal

There are four ways, and which ones you need depends on the device:

- **`🔗 Copy link`** appears in the header on its own whenever a link is on
  screen. One tap copies it, and the status line names the host it took. This is
  the quickest way to get an OAuth login URL out, on any device.
- **`📋 Copy`** opens the terminal's text in a box you can select from. On a
  phone this is the only way to copy arbitrary text: xterm.js has no touch
  support in its selection code and draws to a canvas, so a finger cannot select
  anything in the terminal itself. Long-press in the box for the native selection
  handles, or use **Copy all**. The switch chooses the visible screen or the
  whole scrollback.
- **Mouse selection** copies automatically on a computer. The scissors overlay
  (`✂`) appears only when the clipboard was actually written.
- **Claude Code's `/copy`** emits an OSC 52 escape sequence; tmux forwards it
  (`set-clipboard on`) and the browser writes it to the clipboard.

**Long links.** The terminal breaks a long URL across rows, and the add-on puts
it back together — including the case where the tail is re-indented, which would
otherwise leave spaces inside the link. If a link is cut off at the edge of the
screen it is refused rather than copied in half, and the status line says so;
scroll until all of it is visible.

**Plain HTTP.** Over `http://homeassistant.local:8123` browsers do not expose
`navigator.clipboard` at all — that API is restricted to secure contexts. The
add-on falls back to a hidden-textarea copy, which Chrome only permits while it
is handling a user gesture:

- Every **button** works, because your tap is the gesture. So does mouse
  selection, because releasing the button is one.
- **`/copy` does not.** It arrives from the terminal with no tap behind it, so
  the browser refuses it; the add-on says so and points at `📋`. Nothing the page
  can do changes this — it is the browser's security model, not a bug.
- Serving Home Assistant over HTTPS makes `/copy` work too.

### Pasting Into the Terminal

On a computer, Cmd/Ctrl+V works as usual. A phone or tablet has no paste key,
and a long-press on the terminal shows no Paste menu, so use **`📥 Paste`** in
the header (it works on a computer too):

- Over **HTTPS**, it pastes what's on the clipboard straight away. A copied
  **image** is uploaded like one sent with 📎, and its path is typed at the
  prompt.
- Over **plain HTTP** (browsers don't let a page read the clipboard there), and
  in the cases below, a box opens instead. Long-press or right-click in it, choose **Paste**, then
  **Insert in Terminal**. An image pasted into the box is uploaded too.
- **iPhone and iPad:** iOS asks before an app reads what another app copied.
  With its default setting (**Ask**) the first tap is refused, and the box
  opens: tap **Paste from Clipboard**, then iOS's **Paste** bubble. To paste in
  one tap, open iOS **Settings → Apps → Home Assistant** (or **Safari**, if you
  use HA in Safari) and set **Paste from Other Apps** to **Allow**. iOS then
  shows a short "pasted from …" notice each time.
- **Home Assistant app on a Mac:** Cmd+V doesn't paste anywhere in the app,
  and it refuses page clipboard reads. Tap **📥**, then right-click in the box,
  choose **Paste** and **Insert in Terminal**. (In Safari or Chrome on a Mac,
  Cmd+V works as usual.)

This is the easiest way to paste Claude's login code on a phone. Line breaks
are kept, and control characters are removed, as for copying.

**Screenshots without saving them.** On an iPhone or iPad, take a screenshot,
tap its thumbnail, then the **✓** at the top right and **Copy and Delete** (or
share it and choose **Copy**). Back in the panel, tap **📥**: the screenshot is uploaded and its
path typed at the prompt, ready for your question, and nothing is saved to
Photos. On a Mac, **Ctrl+Shift+Cmd+4** puts a screenshot on the clipboard;
paste it with Cmd+V or 📥.

### Terminal Text Size

The **Aa** button in the panel's header opens **A−** / size / **A+**, which make the terminal text smaller or larger, from 8 to 32 px; tap the size to go back to the default, 13 (ttyd's own size). The size is kept in the browser, so a phone, a 1080p and a 4K screen each keep their own, and it applies at once with no restart. Unlike browser zoom, it only changes the terminal, not the rest of Home Assistant. A second after the last change the popup closes and the terminal gets the focus back; it also closes on a tap elsewhere or Escape.

All browsers share one tmux session, and tmux sizes its window to the browser used most recently, so after typing on a phone, a desktop browser that is still open shows the phone's width until you type there.

### Scrolling on a Phone or Touch Screen

Swipe up and down over the terminal. A mouse wheel has always worked, but touch
did not: xterm.js ignores touch entirely while the program in the terminal has
taken over the mouse, which Claude Code does. Swipes are now translated into
wheel events, so they behave the same as a wheel.

Pinch-zoom and horizontal panning still belong to the browser, and putting a
second finger down stops the scroll — so a pinch is not read as a drag.

### Keys for a Phone or Tablet

On a touch screen, a row of keys sits above the on-screen keyboard, for the
keys Claude Code uses that the keyboard doesn't have:

| Key | What it does in Claude Code |
|-----|-----------------------------|
| **Esc** | Stops Claude, or closes a menu |
| **↑ / ↓** | Moves through menu options and earlier prompts |
| **Tab** | Accepts Claude's suggested prompt, or completes a file name or command |
| **⇧Tab** | Switches mode (auto-accept edits, plan mode) |
| **^C** | Ctrl+C: clears what you've typed, or cancels. Two in a row would quit Claude, so after one tap the key shows *wait* for two seconds and ignores taps. To quit Claude, type `/exit` |
| **⇧↵** | Starts a new line in the prompt without sending it, like Shift+Enter |
| **↵** | Enter |

Tapping a key leaves the on-screen keyboard open. The row only appears when a
touch screen is the main pointer, so a laptop with a touch screen, or an iPad
with a trackpad, doesn't show it.

### Reading the Clipboard

**Reading** the clipboard *from* the terminal is deliberately not implemented:
OSC 52 read requests (`\e]52;c;?\a`) are swallowed rather than answered, so a
program in the terminal cannot exfiltrate your clipboard.

### Persistent Packages
- Configure APK and pip packages to auto-install on startup
- Packages are stored in `/data/packages` and survive restarts

### Optional Persistent Claude Code
- **Default**: `use_persistent_claude: false`
- When enabled, the add-on will look for a Claude Code install in `/data/npm/` and use it instead of the version baked into the image
- This is intended for advanced users who want a persistent override without changing the default supported behavior
- Installed automatically on the next start if `/data/npm` is empty. It is left out of Home Assistant backups (about 240 MB) and reinstalled after a restore

### Optional Startup Updates
- **Default**: `auto_update_claude_on_start: false`
- Only relevant if `use_persistent_claude: true`
- When enabled, the add-on will update Claude Code in `/data/npm/` on each startup
- Safer default is to keep this off and update manually only when needed

### Home Assistant Plugin for Claude
- **Default**: `home_assistant_plugin: true`
- Installs [homeassistant-config](https://github.com/ESJavadex/claude-homeassistant-plugins), a Claude Code plugin bundled in the image. It teaches Claude the Home Assistant syntax of 2026 (automations, scripts, template entities, blueprints, dashboards), checks every YAML file Claude writes or edits, and adds three commands:
  - `/ha-check`: check the whole configuration (syntax with `!include`/`!secret`, removed and deprecated syntax, dashboards, missing includes, undefined secrets, `ha core check`)
  - `/ha-upgrade`: find outdated syntax and migrate it, with backups, after you approve the plan
  - `/ha-find-duplicates`: duplicate and near-duplicate automations and scripts
- The check after each edit only blocks a broken file (YAML syntax, tabs, duplicate keys). Outdated syntax comes back to Claude as advice, compared with the Home Assistant version you run; if `ha core check` or Repairs disagree, they win
- Files your configuration never loads (archive or draft folders) are skipped by the checks
- Installed on the first start without network access; add-on updates bring newer plugin versions
- Turning the option off disables the plugin. You can also disable it inside Claude with `/plugin`; the add-on keeps that choice across updates

### Add-on MCP Bridge
- **Default**: `mcp_bridge_addons: []`, `mcp_bridge_token: ""` (off)
- Lets Claude use the MCP servers of other add-ons, such as the ESPHome Device Builder. Those servers are only reachable through Home Assistant's ingress, which other add-ons can't open on their own, so the add-on runs a small bridge on `127.0.0.1:7682` inside its own container and registers each bridged add-on with Claude as `addon-<name>` (for example `addon-esphome`)
- **Finding them**: each start, the add-on's **Log** tab lists the installed add-ons that offer an MCP server, with their slugs:
  ```
  MCP-capable add-on: 5c53de3b_esphome (ESPHome Device Builder)
  ```
- **Setting it up**:
  1. In Home Assistant, create a user for the bridge (optional, but it makes the token easy to recognise and revoke). It must be an administrator, because only administrators can open ingress sessions; **Can only log in from the local network** is fine
  2. Logged in as that user, create a token under **Profile → Security → Long-lived access tokens**
  3. In this add-on's Configuration, add each add-on's slug to **Add-on MCP bridge add-ons** and paste the token into **Add-on MCP bridge token**, then restart the add-on
  4. In Claude, `/mcp` lists `addon-esphome` as connected, with its tools. Claude shows "not signed in" and an **Authenticate** option for it: ignore them, the bridge signs in to Home Assistant for Claude
- An add-on is only bridged if it announces an MCP server. The bridge tries `/api/mcp`, then `/mcp`; write `slug:/path` for one served somewhere else
- Removing an add-on from the list, or emptying the token, removes its entry from Claude at the next start. MCP servers you added to Claude yourself are never touched
- **Keep the prompts for tools that change things.** The Device Builder's tools can edit device configurations, set secrets and flash devices (`install`). In auto mode Claude approves low-risk calls such as `list_devices` by itself. To have it always ask before a change, add `ask` rules, with `/permissions` → **Ask** (choose **User settings**) or in `~/.claude/settings.json`. User settings apply whichever folder Claude starts in, unlike a project's `.claude/settings.local.json`, and an `ask` rule wins over any `allow` rule:
  ```json
  "permissions": {
    "ask": [
      "mcp__addon-esphome__install",
      "mcp__addon-esphome__update_config",
      "mcp__addon-esphome__add_component",
      "mcp__addon-esphome__create_device",
      "mcp__addon-esphome__set_secret",
      "mcp__addon-esphome__upsert_automation",
      "mcp__addon-esphome__delete_automation"
    ]
  }
  ```
  (`list_secret_names` shows only the names of your ESPHome secrets, never their values)
  `~/.claude` is `/data/home/.claude`, inside this add-on's private storage, so file editors in other add-ons (such as Studio Code Server) can't see it; the `.claude/settings.json` they show is `/config/.claude/settings.json`, the settings for the `/config` folder only
- See [Security](#security) for what the token can do

### Init Commands
- **Default**: `init_commands: []`
- Shell commands run once on every start, as root, after persistent packages are installed and before the terminal starts. Each runs in `/config`, and its output appears in the add-on log
- Each command gets 120 seconds. A command that never ends is stopped so the panel can start, so start services in the background and send their output to your own log:

```yaml
init_commands:
  - nohup /config/claude-bridge/start-bridge.sh > /config/claude-bridge/bridge.log 2>&1 &
  - git config --global user.name "Home Assistant"
```

- A failing command is logged as a warning and the add-on carries on
- Only the add-on configuration is used. Scripts in `/config` are never run automatically, because other add-ons can write there

**Example Configuration**:
```yaml
auto_launch_claude: false
tmux_mouse: false
dangerously_skip_permissions: true
persistent_apk_packages:
  - python3
  - git
persistent_pip_packages:
  - requests
use_persistent_claude: true
auto_update_claude_on_start: false
```

Your login is stored in the add-on's own `/data` (`/data/.config/claude`), outside `/config`, and persists across add-on updates and restarts, so you won't need to log in again.

If you enable `use_persistent_claude`, the add-on installs Claude Code into `/data/npm` on the next start if nothing is there yet. `/data/npm` is left out of Home Assistant backups, so after a restore it is installed again the same way. To install or reinstall it by hand from a shell inside the add-on:

```bash
NPM_CONFIG_PREFIX=/data/npm npm install -g @anthropic-ai/claude-code@latest --prefer-online
```

After that, restarts will continue using the persistent version automatically.

## Usage

### Voice Input

Open **Voice Input** to dictate text, review and edit it, then **Copy Text**
or **Insert in Terminal**. Insertion never presses Enter, and strips control
characters and line breaks so a transcript cannot submit a shell command.

For Firefox, or a Companion app WebView without browser speech recognition,
configure a Home Assistant speech-to-text engine (for example Whisper) and set:

```yaml
voice_stt_provider: stt.faster_whisper
voice_language: de
```

Use your actual STT entity ID from **Settings → Devices & services → Entities**
(filter by the speech-to-text domain), and a language supported by that engine.
Legacy STT provider names are also accepted. An empty `voice_language` uses
your browser language; you can change the language in the dialog. The add-on
matches regional codes such as `de-DE` to `de` if the engine supports it.
It does not automatically choose or run an Assist conversation pipeline.

Microphone access requires **HTTPS** (or localhost) and browser/app permission.
In the Companion app, check both the app's OS microphone permission and the
WebView's permission prompt. Availability still depends on the app/WebView.
The add-on cannot enable microphone access that the browser or app blocks.

Each recording is limited to 60 seconds and kept in memory. Audio goes through
the Supervisor to the configured HA STT engine; neither audio nor transcripts
are written to add-on storage or logs. A cloud STT engine may send audio to its
own service under your HA configuration; choose a local engine to keep it local.
The Supervisor token is never sent to the browser. Close the dialog to cancel.

With `voice_stt_provider` empty, browsers supporting the Web Speech API use
their own speech service, which may be online. Firefox needs the HA option.
An invalid or unavailable configured HA provider never silently falls back to
the browser's speech service.

**iPhone and iPad on iOS 27:** a fault in iOS can make the browser's speech
recognition hear nothing after the first recording, in Safari, Chrome and the
Companion app. Waiting a minute or two, or closing and reopening the app,
usually gets it working again. WebKit
[merged a fix](https://github.com/WebKit/WebKit/pull/84786) in December 2026,
which needs an iOS update to reach your device. Setting `voice_stt_provider`
avoids the fault, but the text then appears only after you press **Stop
Recording**, not as you speak.

If transcription fails, check the configured entity and language, that its
engine supports 16 kHz mono PCM audio, and that Home Assistant is reachable.

Claude launches automatically when you open the terminal. You can also start Claude manually with:

```bash
node /usr/local/bin/claude
```

### Fullscreen Mode

Inside Claude Code, use `/tui fullscreen` to enable its fullscreen renderer or
`/tui default` to return to the classic renderer. Claude saves this preference
in `~/.claude/settings.json` under `/data/home`, so it survives add-on restarts
and updates.

### Home Assistant Status Line

A status bar under Claude's prompt for the session and the home. The default
is two short lines that fit a phone. Each piece hides itself when there's
nothing to say, so on a quiet day it looks like this:

```text
Opus 5.5 │ ✍️  37% │ config (main*) │ 5h 62% │ 7d 81%
🏠 ✓
```

When something needs a look, the home line says what:

```text
🏠 🚨 Kitchen smoke │ 🤖 3 broken │ 💾 9d │ ⬆ HA 2026.11.0 │ 🔋 Door sensor
```

To try it in a shell: `ha-statusline --preview`.

**Pieces.** The `statusline` option is a list of pieces, in display order.
Leave it empty for the layout above, which is `model context folder usage`,
a new line, then `alerts repairs automations backup disk core updates battery`.

| Piece | Shows | When |
| --- | --- | --- |
| `model` | Model name | Always |
| `context` | ✍️ context window left (green → orange → yellow → red) | Always |
| `folder` | Folder and git branch, `*` with uncommitted changes | In a folder |
| `duration` | Session time | After a minute |
| `lines` | Lines added and removed | Once Claude edits |
| `usage` | claude.ai plans: the 5-hour and 7-day limits left, with the reset time once half is used. API keys: the session cost | After the first reply |
| `tokens` | Input and output tokens in the context | After the first reply |
| `alerts` | Smoke, gas, carbon monoxide, water and safety sensors that are on, in red | When one is on |
| `repairs` | Supervisor issues, by name when there is one (`ha resolution info` shows them); red if the system is unhealthy. A missing full backup is left to `backup` | When there are any |
| `automations` | Automations that failed to load | When there are any |
| `backup` | Age of the latest backup | Over 2 days (yellow), over 7 (red) |
| `disk` | Disk use | From 80% |
| `core` | A new Home Assistant version | When there is one |
| `updates` | Pending updates (core, OS, add-ons, HACS) | When there are any |
| `unavailable` | Unavailable entities. Not in the default: devices that are off often count too | When there are any |
| `battery` | Batteries under 20%. One that hasn't reported for a day is skipped, since its level is old | When there are any |
| `people` | People home | Not in the default |
| `weather` | The first weather entity, e.g. ☀ 18°C | Not in the default |
| `sensor.x` or `Label=sensor.x` | Any entity's state | Always |
| `---` | New line | |
| `-sensor.x` or `-sensor.car_*` | Leaves matching entities out of the home pieces (`*` matches anything) | |
| `off` | Turns the status line off | |

For example, one line with the essentials and your CO₂ sensor:

```yaml
statusline:
  - model
  - context
  - usage
  - "---"
  - alerts
  - backup
  - people
  - CO₂=sensor.living_room_co2
```

**Leave things out.** A coffee machine that is only on when in use, or a car
that stops reporting its battery once parked, shows up in `unavailable` or
`battery` without anything being wrong. Add a line starting with `-` for each:

```yaml
statusline:
  - unavailable
  - battery
  - -switch.coffee_machine
  - -sensor.car_*
  - -media_player.*
```

With only `-` lines, the default layout is kept and they apply to it. They
don't hide an entity you add as a piece. For a precise "offline" count, make a
template sensor with your own rules and add it as a piece, e.g.
`Offline=sensor.offline_devices`.

**On a phone.** The bar is the same on every device: the panel is one terminal
session, shared by every browser that opens it. For a narrow screen, keep a
short list, like `model context usage --- alerts backup battery`.

Every piece works on every install: backups, disk, versions and repairs come
from the Supervisor, which the add-on always has.

**Make your own status line.** Run `/statusline` in Claude and describe what
you want, for example `/statusline the model, the session cost and the output
of ha-statusline --home`. Claude writes a script in `~/.claude` and points your
settings at it. The add-on never replaces a status line you made: it only sets
up its own when there is none, and `off` only removes its own.
`ha-statusline --home` prints the home pieces on one line for your script.
`ha-statusline --refresh` fetches the data now and prints any error.

Home Assistant is never queried while the line is drawn. A background refresh
reads the states every 30 seconds, and the backups, disk and repairs every 5
minutes, into `/tmp/ha-statusline`, so it stays light on a Raspberry Pi. Entity
names and states have control characters removed before they reach the
terminal, and the Supervisor token is only ever sent to the Supervisor. The
style is based on [susomejias/claude-statusline](https://github.com/susomejias/claude-statusline).

### Session Picker

The session picker is the menu for starting Claude and the tools around it.

- **`auto_launch_claude: true`** (the default): Claude starts as soon as you
  open the terminal, and the picker appears when you exit Claude (`/exit`, or
  Ctrl+C twice).
- **`auto_launch_claude: false`**: the picker is the first thing you see.

Whatever you start from the picker, you come back to it when that ends.

```text
Claude Code version: 2.1.316 (Claude Code)

Choose your Claude session type:

  1) 🆕 New interactive session (default)
  2) ⏩ Continue most recent conversation (-c)
  3) 📋 Resume from conversation list (-r)
  4) 🔧 Custom Claude command (manual flags)
  5) 🔐 Claude authentication helper
  6) 🐙 GitHub CLI login (gh auth)
  7) 🔄 Update Claude Code (2.1.316, up to date)
  8) 🐚 Drop to bash shell
  9) ❌ Exit
```

| Option | What it does |
| --- | --- |
| 1 New interactive session | Starts `claude` in a new conversation. Pressing Enter on its own picks this. |
| 2 Continue most recent conversation | `claude -c`: reopens the latest conversation in the working directory with its full context |
| 3 Resume from conversation list | `claude -r`: lists earlier conversations to pick from |
| 4 Custom Claude command | Asks for your own arguments, e.g. `--model claude-sonnet-5-5` or `-p "summarise automations.yaml"` for a one-off answer. Empty input starts a new session. |
| 5 Claude authentication helper | Other ways to log in when pasting the code into the terminal doesn't work: type the code in, or read it from `/config/auth-code.txt`, which the helper deletes after use. |
| 6 GitHub CLI login | `gh auth login` by browser or personal access token, so Claude can use `gh` for issues and pull requests. The login is kept in `/data`. |
| 7 Update Claude Code | Installs the latest Claude Code into `/data/npm` and shows whether an update is available (checked at most once an hour). Only shown with `use_persistent_claude: true`; without it, the options below move up one number. |
| 8 Drop to bash shell | A plain shell in the working directory, for `ha`, `git`, `persist-install` and so on. `exit` returns to the menu. |
| 9 Exit | Closes the picker and ends the terminal session. Reload the panel to start a new one. |

Options 1 to 4 add the flags from your configuration: `enable_remote_control`,
`claude_extra_args` and `dangerously_skip_permissions`. Option 4 shows them
before it runs.

The terminal runs in a tmux session that outlives the browser tab. Closing the
tab, or opening the panel on another device, reattaches to the same running
session. You don't need option 2 for that.

For the `gh` token login, the picker suggests the `repo`, `read:org` and
`workflow` scopes. A fine-grained token limited to the repositories you want
Claude to work on is safer.

### Running More Than One Claude

The terminal's tmux session can hold several windows, each with its own
Claude or shell, for example a second Claude while the first is busy running
a long command, or a shell beside a Claude whose command you don't want to
interrupt. They all keep running when you switch away or close the panel.

**Every device shows the same windows.** The panel on each phone, tablet and
computer attaches to the same tmux session, so a window opened on one device
appears on the others, and switching windows on one device switches the
others too. That is what lets you start something on one device and carry on
from another. It also means two devices can't show different windows at the
same time.

**The window bar.** The panel header shows a tab for each window, labelled
with its number and what it runs: a Claude by its conversation's name once
Claude has given it one (the topic it shows as the terminal title, usually
the name `/resume` lists), otherwise `claude`, `picker` or `bash`, or a name
you gave the window. Long names are shortened on the tab; the tooltip and
the phone list show them in full. A green dot marks a busy window you aren't
looking at: a Claude that is working (its footer shows "esc to interrupt")
or still running a command in the background ("1 shell"), or a shell running
a command. On a phone, or when the tabs don't fit, one button (`🪟 2/3 ▾`)
opens the same list, with each window's memory use.
- **+** (or **New window** in the list) opens a window that starts like the
  first one: Claude straight away with **Start Claude automatically** on, the
  session picker with it off. If less than about 1 GB of memory is free, it
  asks first. Each Claude uses roughly 450–500 MB, which matters on a 2–4 GB
  Pi or HA Green
- **✕** closes a window after asking. It shows on the current tab (and on
  hover with a mouse), and on each row of the phone list. Whatever the window
  is running ends; a Claude's conversation is saved, and `claude -r` resumes
  it. The last window can't be closed this way, since that would end the
  session

**The session picker** lists the other windows under its menu (a Claude by
its conversation's name once it has one) and offers `w) Switch to another
window`. It asks before starting Claude when less than about 1 GB of memory
is free. Its **Update Claude Code** option warns when Claude is running in
another window (that Claude keeps the old version until restarted) and runs
one update at a time.

**tmux keys**, for a keyboard (the phone key bar has no `Ctrl-b`):

| Keys | What it does |
| --- | --- |
| `Ctrl-b c` | New shell window. Run `pwd` to check its working directory and `claude-session-picker` to open the menu |
| `Ctrl-b 1` … `9` | Go to that window |
| `Ctrl-b n` / `Ctrl-b p` | Next / previous window |
| `Ctrl-b w` | List all windows with what each is running; pick one with the arrows and Enter |
| `Ctrl-b ,` | Rename the window (shown in the window bar and the status bar) |
| `Ctrl-b &` | Close the window, after asking |

- The status bar at the bottom lists the windows: `*` marks the current one
  and `-` the one before. A window running Claude from the session picker
  (including the first one) is listed as `bash`, because tmux names a window
  after the shell that started it; rename it with `Ctrl-b ,`
- Use lower case: `Ctrl-b C` (capital, for example with Caps Lock on) opens
  tmux's options screen instead. Press `q` to leave it
- Avoid `Ctrl-b d` (detach): the panel shows a disconnected terminal until it
  reconnects
- `tmux new-window claude-session-picker` opens a window that closes when you
  exit the picker, with no shell to exit afterwards
- With **tmux Mouse Mode** on, clicking a window name in the status bar
  switches too

Each Claude uses roughly 450–500 MB of memory, which matters on a 2–4 GB Pi or
HA Green. Two Claudes share `/config`, so they can overwrite each other's
changes, and one can restart Home Assistant under the other. They also share
your plan's usage limits.

### Logging In

The first time Claude starts it shows a login link. There are two ways to
open it:

- **Home Assistant notification**: the add-on posts the link as a "Claude Code
  login" notification as soon as it appears, including in the Companion app.
  Tap it to sign in. This includes running `/login` again to renew a login
  or switch account while you're still logged in. The notification
  disappears by itself once the new login is saved, and a stale one left
  over from before a restart is cleared on startup. The add-on watches the
  window Claude starts in, so run `/login` there.
- **`🔗 Copy link`** in the terminal header (see below).

Either way, the browser then shows an **authorization code**: paste it into
the terminal at Claude's prompt (on a phone or tablet, with **📥 Paste** in the
header). That step can't be automated, because Claude
receives the code through a callback inside the container, which your browser
can't reach.

Notifications are visible to every Home Assistant user, not only admins. The
link alone can't log anyone in, since the code still has to be pasted into
your terminal. No link is posted when you use `claude_code_oauth_token`.

### Common Commands

- `claude -i` - Start an interactive Claude session
- `claude --help` - See all available commands
- `claude "your prompt"` - Ask Claude a single question
- `claude process myfile.py` - Have Claude analyze a file
- `claude --editor` - Start an interactive editor session

The terminal starts directly in your `/config` directory, giving you immediate access to all your Home Assistant configuration files. This makes it easy to get help with your configuration, create automations, and troubleshoot issues.

These folders are also mounted, read/write:

- `/addons`: local add-ons, for developing your own
- `/share`: the folder shared between add-ons and Home Assistant
- `/media`: the media folder

`/backup`, `/ssl` and `/addon_configs` are not mounted. Anyone who can open
this terminal can read and change everything it mounts (see
[Security](#security)). Those folders hold every backup, your TLS private keys
and other add-ons' state, such as Z-Wave network keys and Matter credentials.
Use Studio Code Server or the Samba share if you need them.

## Features

### Core Features
- **Web Terminal**: Access a full terminal environment via your browser
- **Auto-Launching**: Claude starts automatically when you open the terminal
- **Claude AI**: Access Claude's AI capabilities for programming, troubleshooting and more
- **Direct Config Access**: Terminal starts in `/config` for immediate access to all Home Assistant files
- **Simple Setup**: Uses OAuth for easy authentication
- **Home Assistant Integration**: Access directly from your dashboard

### Enhanced Features (Pro)
- **Persistent Packages**: Install system (APK) and Python (pip) packages that survive restarts
- **Auto-Install Configuration**: Set packages to auto-install on startup
- **Simple Management**: Use `persist-install` command for easy package installation
- **Python Virtual Environment**: Isolated Python environment in `/data/packages`

## Troubleshooting

- If Claude doesn't start automatically, try running `node /usr/local/bin/claude -i` manually
- If you see permission errors, try restarting the add-on
- If you have authentication issues, try logging out and back in
- Check the add-on logs for any error messages

### Typing Lags or Pauses for a Few Seconds, Then Catches Up

This has been traced to Home Assistant's own ingress layer (not this add-on):
requests to the terminal panel are proxied through Home Assistant's ingress
reverse proxy and appear to pass through the frontend's service worker
(Workbox), which can occasionally add several seconds of latency without
dropping the underlying WebSocket connection - the input just queues and then
flushes all at once.

Both ports are closed by default. To try bypassing ingress, open the add-on's
**Configuration** tab, set a host port under **Network** for 7680 (this add-on's
own web UI, still proxied to ttyd, with image paste) or 7681 (ttyd directly),
then restart the add-on and open `http://<home-assistant-host>:<port>/`. If
the lag disappears, it confirms the ingress layer rather than anything in this
add-on. **Read [Security](#security) first**: neither port has a login.

## Security

**This add-on gives Claude a lot of power by design**: it runs as root in its
container, has read/write access to `/config`, `/addons`, `/share` and
`/media`, and can call the Supervisor and Home Assistant APIs.

**Any Home Assistant user can reach the terminal, not just administrators.**
`panel_admin: true` hides the sidebar entry from non-admins, but it does not
restrict the ingress URL behind it. That is how ingress works in Home Assistant
generally, not something this add-on can switch off: any signed-in user can get
an ingress session and the add-on's ingress URL (see
[core#60120](https://github.com/home-assistant/core/pull/60120)). Here that
means a non-admin account is one URL away from a root shell that can write
anywhere in those folders and drive the Supervisor API. Treat every account on
your instance as trusted while this add-on is installed.

**Publishing port 7680 or 7681 exposes an unauthenticated root shell.** Both
ports are closed by default and ingress needs neither. If you map one to your
host, anyone who can reach that port on your network gets the same shell with
no Home Assistant account involved at all. Leave them unset unless the port is
firewalled off and you accept that. While a port is unpublished, the add-on
also refuses connections to it from other add-ons on Home Assistant's internal
network.

**The add-on MCP bridge token is an administrator's token.** Home Assistant
can't limit a long-lived access token to ingress, so the token can do anything
its user can do, in every add-on with ingress and in Home Assistant itself, not
just reach the bridged MCP servers. It is stored in the add-on configuration and
in backups. Give it a user of its own so you can revoke it by deleting that
user, and leave the option empty if you don't use the bridge.

## Community Guides

[Running Claude Code inside Home Assistant](https://nsleigh.github.io/home-assistant-claude-code.html)
by Neil Sleightholm describes his personal setup with this add-on, MCP servers,
configuration history and security precautions. It is an independent guide.

## Credits

**Original Creator:** Tom Cassady ([@heytcass](https://github.com/heytcass))
**Fork Maintainer:** Javier Santos ([@esjavadex](https://github.com/esjavadex))

This add-on was created and enhanced with the assistance of Claude Code itself! The development process, debugging, and documentation were all completed using Claude's AI capabilities - a perfect demonstration of what this add-on can help you accomplish.
