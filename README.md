# Daily Games Slack Bot

A Slack bot that suggests a **daily game** for your workspace—great for team icebreakers and quick fun in channels.

## What it does

- **Daily posts (12:00 AM PT)** — Automatically posts score and discussion threads in your `#daily-games` channel for:
  - Wordle (`http://nytimes.com/games/wordle/index.html`)
  - Connections: Sports Edition (`https://www.nytimes.com/athletic/connections-sports-edition/`)
  - Statpad Baseball (`https://www.statpadgame.com/`)
  - Statpad NFL (`https://www.statpadgame.com/NFL`)
- **Result tracking** — Users reply in those threads with their shared result messages and `@mention` the bot. The bot parses:
  - Wordle share messages (e.g. `Wordle 1,718 5/6` or `Wordle 1,721 X/6`)
  - Connections: Sports Edition shares (with or without timer, including fails)
  - Statpad Baseball and Statpad NFL share messages
- **Leaderboards**
  - Wordle: lifetime leaderboard by *number of puzzles solved*
  - Connections: Sports — per-puzzle daily leaderboard by *fastest time* (for shares with timer) and lifetime leaderboard by *number of puzzles solved*
  - Statpad Baseball / Statpad NFL: per-puzzle daily leaderboard based on *percentile* (with BA/total score as tiebreaker) and season leaderboard where daily top 3 earn points (3/2/1)
- **Commands / mentions**
  - `/dailygame` — Shows links to today’s four puzzles
  - `@bot leaderboard wordle` — Wordle overall leaderboard
  - `@bot leaderboard connections` — Connections daily + overall leaderboards
  - `@bot leaderboard statpad` — Statpad Baseball daily + season leaderboards
  - `@bot leaderboard statpad nfl` — Statpad NFL daily + season leaderboards
  - `@bot post today` — Manually post today’s daily game threads (useful for testing)

### Per-channel behavior (multiple workspaces / channels)

- **Leaderboards and logged results are stored per channel.** Each channel has its own Wordle, Sports Connections, Statpad, and Immaculate leaderboards; they do not merge across channels or workspaces.
- **When you add the bot to a channel** (“Add apps” → choose the bot), the bot automatically registers that channel: it will receive daily puzzle threads at 3 AM PT and will store results for that channel only. No need to edit `.env` for each new channel.
- **New workspace:** You do *not* need `DAILY_GAMES_CHANNEL_ID`. Set only the three Slack tokens; invite the bot to channel(s) to register them. No errors.
- You can optionally set `DAILY_GAMES_CHANNEL_ID` in `.env` for a default channel (e.g. the first one). That channel is included in the daily post list and, on first run, any existing legacy leaderboard data is migrated into it.

## Setup

### 1. Create a Slack app

1. Go to [api.slack.com/apps](https://api.slack.com/apps) and click **Create New App** → **From scratch**.
2. Name it (e.g. "Daily Games") and pick your workspace.

### 2. Enable Socket Mode

1. In the app, open **Settings** → **Socket Mode** and turn it **On**.
2. Create an **App-Level Token** with scope `connections:write`.
3. Copy the token (starts with `xapp-`) into `.env` as `SLACK_APP_TOKEN`.

### 3. Bot token and signing secret

1. **OAuth & Permissions**: Add these **Bot Token Scopes**:
   - `app_mentions:read`
   - `chat:write`
   - `channels:history`
   - `im:history`
   - `users:read`
   - `commands`
2. **Install to Workspace** and copy the **Bot User OAuth Token** (`xoxb-...`) into `.env` as `SLACK_BOT_TOKEN`.
3. **Basic Information** → **App Credentials**: copy **Signing Secret** into `.env` as `SLACK_SIGNING_SECRET`.

### 4. Slash command

1. **Slash Commands** → **Create New Command**.
2. Command: `/dailygame`, Short description: `Get today's daily game`.
3. Save.

### 5. Subscribe to events (for @mentions)

1. **Event Subscriptions** → turn **Enable Events** On.
2. **Subscribe to bot events**: add `app_mention` and `member_joined_channel`.
3. Save.

### 6. Run the bot

```bash
cp .env.example .env
# Edit .env: set SLACK_BOT_TOKEN, SLACK_SIGNING_SECRET, SLACK_APP_TOKEN (DAILY_GAMES_CHANNEL_ID is optional)

npm install
npm start
```

For development with auto-restart:

```bash
npm run dev
```

Invite the app to a channel (e.g. `/invite @Daily Games`) and try:

- `/dailygame`
- @mention the bot and say "game" or "today"

## Environment variables

| Variable               | Description                          |
|------------------------|--------------------------------------|
| `SLACK_BOT_TOKEN`      | Bot User OAuth Token (`xoxb-...`)          |
| `SLACK_SIGNING_SECRET` | Signing Secret from app settings           |
| `SLACK_APP_TOKEN`      | App-Level Token for Socket Mode            |
| `DAILY_GAMES_CHANNEL_ID` | Optional. Default channel for daily posts (e.g. `C0123456789`). If unset, add the bot to a channel to register it. |

## Troubleshooting / dev notes

- **Reply behavior:** When someone asks for a leaderboard or help in the channel (not in a thread), the bot replies with an ephemeral message so only they see it. In code, `replyToUser()` uses `sendEphemeral()` when there is no thread; that branch must **never** call `replyToUser()` again, or the bot can hit "Maximum call stack size exceeded."

## Running 24/7 on a server

- **Railway (recommended):** See **[RAILWAY.md](RAILWAY.md)** for step-by-step setup.
- **Other options (Fly.io, VPS):** See **[DEPLOY.md](DEPLOY.md)**.

## License

MIT
