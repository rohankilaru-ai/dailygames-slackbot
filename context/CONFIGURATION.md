# Configuration Reference

## Environment Variables

### Required

| Variable | Format | Example | Purpose |
|----------|--------|---------|---------|
| `SLACK_BOT_TOKEN` | `xoxb-...` | `xoxb-123-456-abc` | Bot User OAuth Token from OAuth & Permissions |
| `SLACK_SIGNING_SECRET` | hex string | `a1b2c3d4e5f6...` | Signing Secret from Basic Information |
| `SLACK_APP_TOKEN` | `xapp-...` | `xapp-1-ABC-xyz` | App-Level Token for Socket Mode |

### Optional

| Variable | Format | Default | Purpose |
|----------|--------|---------|---------|
| `DAILY_GAMES_CHANNEL_ID` | Channel ID(s) | (none) | Default channel(s) for daily posts. Comma-separated for multiple. |
| `LEADERBOARD_FILE` | File path | `data/leaderboard.json` | Location of persistent data file |
| `PUZZLE_FALLBACK_DATE` | `YYYY-MM-DD` | (none) | Pin "today" to a specific date (testing only) |

### Puzzle Overrides (Testing/Debug)

| Variable | Game | Example |
|----------|------|---------|
| `PUZZLE_OVERRIDE_WORDLE` | Wordle | `1718` |
| `PUZZLE_OVERRIDE_CONNECTIONS` | Connections | `530` |
| `PUZZLE_OVERRIDE_STATPAD_BASEBALL` | Statpad Baseball | `25` |
| `PUZZLE_OVERRIDE_STATPAD_NFL` | Statpad NFL | `10` |
| `PUZZLE_OVERRIDE_IMMACULATE_BASEBALL` | Immaculate Baseball | `42` |
| `PUZZLE_OVERRIDE_IMMACULATE_BASKETBALL` | Immaculate Basketball | `150` |
| `PUZZLE_OVERRIDE_IMMACULATE_FOOTBALL` | Immaculate Football | `200` |
| `PUZZLE_OVERRIDE_IMMACULATE_FOOTY` | Immaculate Footy | `300` |

### Test Mode

| Variable | Value | Purpose |
|----------|-------|---------|
| `RUN_TESTS` | `1` | Run inline tests instead of starting bot |

## Slack App Configuration

### OAuth & Permissions → Bot Token Scopes

```
app_mentions:read    - Receive @mentions
chat:write           - Send messages
channels:history     - Read channel message history (for thread scanning)
im:history           - Read DM history
users:read           - Get user display names for leaderboards
commands             - Handle slash commands
```

### Socket Mode

Enable Socket Mode and create an App-Level Token with:
```
connections:write
```

### Event Subscriptions

Subscribe to bot events:
```
app_mention           - User @mentions the bot
member_joined_channel - Bot joins a channel (auto-register)
```

### Slash Commands

| Command | Description |
|---------|-------------|
| `/dailygame` | Get today's daily game links |

## File Structure

```
dailygames-slackbot/
├── src/
│   ├── app.js           # Main application
│   └── puzzleDates.js   # Puzzle ID calculation
├── data/
│   └── leaderboard.json # Persistent storage
├── test/
│   └── puzzleDates.test.js
├── scripts/
│   ├── fix-statpad-football-25.js
│   └── railway-push-env.sh
├── package.json
├── .env.example
├── .env                 # (not committed)
├── Dockerfile
├── README.md
├── DEPLOY.md
├── RAILWAY.md
└── TROUBLESHOOTING.md
```

## Railway Configuration

### Variables

Set in Railway dashboard → Service → Variables:

```bash
SLACK_BOT_TOKEN=xoxb-...
SLACK_SIGNING_SECRET=...
SLACK_APP_TOKEN=xapp-...
DAILY_GAMES_CHANNEL_ID=C0AKX14F6L8
LEADERBOARD_FILE=/data/leaderboard.json
```

### Volume

Create a volume and mount at `/data` to persist `leaderboard.json` across deploys.

### Build Settings

- **Builder:** Nixpacks (auto-detected)
- **Start Command:** `npm start`
- **Health Check:** Not needed (Socket Mode, no HTTP)

## Docker Configuration

### Environment Variables

Pass via `-e` or `--env-file`:

```bash
docker run -d \
  -e SLACK_BOT_TOKEN=xoxb-... \
  -e SLACK_SIGNING_SECRET=... \
  -e SLACK_APP_TOKEN=xapp-... \
  -e DAILY_GAMES_CHANNEL_ID=C0AKX14F6L8 \
  -v $(pwd)/data:/app/data \
  dailygames-slackbot
```

### Volume Mount

Mount `./data` to persist leaderboard:

```bash
-v $(pwd)/data:/app/data
```

## Local Development

### Setup

```bash
cp .env.example .env
# Edit .env with your Slack tokens

npm install
npm run dev  # Auto-restart on file changes
```

### Testing

```bash
npm test                    # Run puzzleDates tests
RUN_TESTS=1 node src/app.js # Run inline app.js tests
```

### Manual Testing

1. Invite bot to a test channel
2. Try `/dailygame`
3. Try `@BotName help`
4. Try `@BotName post today`
5. Test logging a result

## Cron Schedule

Daily posts at 3 AM Pacific:

```javascript
cron.schedule('0 3 * * *', () => {
  postDailyGames();
}, {
  timezone: 'America/Los_Angeles',
});
```

## Timezone Handling

All date calculations use Pacific Time:

```javascript
const TZ = 'America/Los_Angeles';
const today = DateTime.now().setZone(TZ).toFormat('yyyy-LL-dd');
```

Rollover times:
- **Midnight:** Wordle, Connections
- **3 AM:** Statpad, Immaculate (matches when games actually refresh)
