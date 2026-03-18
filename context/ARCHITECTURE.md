# Architecture Overview

## System Design

```
┌─────────────────────────────────────────────────────────────────┐
│                         Slack Workspace                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │ #daily-games │  │ #team-fun    │  │ #sports      │           │
│  │   Channel    │  │   Channel    │  │   Channel    │           │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘           │
└─────────┼─────────────────┼─────────────────┼───────────────────┘
          │                 │                 │
          ▼                 ▼                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Slack Bolt App (Socket Mode)                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                     Event Handlers                       │    │
│  │  • app_mention          → Parse results, record scores   │    │
│  │  • member_joined_channel → Auto-register channel         │    │
│  │  • /dailygame command   → Show today's puzzle links      │    │
│  │  • message (DM)         → Help & leaderboard in DMs      │    │
│  └─────────────────────────────────────────────────────────┘    │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                     Cron Scheduler                       │    │
│  │  • 3:00 AM PT daily     → Post puzzle threads            │    │
│  └─────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Data Layer                                  │
│  ┌─────────────────────┐  ┌─────────────────────────────────┐   │
│  │  puzzleDates.js     │  │  data/leaderboard.json          │   │
│  │  (Puzzle ID calc)   │  │  (Per-channel game state)       │   │
│  └─────────────────────┘  └─────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## Core Components

### 1. Entry Point (`src/app.js`)

Single monolithic file containing all bot logic:

| Section | Lines (approx) | Purpose |
|---------|----------------|---------|
| Imports & Setup | 1-50 | Dependencies, Slack app init |
| Error Handlers | 8-22 | Global uncaught exception handling |
| Data Functions | 80-180 | Load/save JSON, channel data |
| Game Parsers | 200-400 | `parseGameResult()` with regex per game |
| Recorders | 400-700 | `recordXxxResult()` per game |
| Leaderboards | 700-1000 | Build daily/overall rankings |
| Event Handlers | 1000-1400 | app_mention, commands, cron |
| Tests | 1400-1600 | Inline test suite |

### 2. Puzzle Date Calculator (`src/puzzleDates.js`)

Computes "today's" puzzle ID for each game based on:

- **Epoch date** — First puzzle/grid for that game
- **Time zone** — America/Los_Angeles (Pacific)
- **Rollover time** — Midnight (Wordle, Connections) or 3 AM (Statpad, Immaculate)

```javascript
// Example: Wordle puzzle ID
const WORDLE_EPOCH = '2021-06-20';
function getWordlePuzzleIdToday() {
  const day = getMidnightPacificDate();
  return String(daysSince(WORDLE_EPOCH)(day) + 1);
}
```

### 3. Data Storage (`data/leaderboard.json`)

JSON file persisted to disk (or Railway volume):

```json
{
  "channels": {
    "C0AKX14F6L8": {
      "wordle": { "perPuzzle": {}, "perUser": {} },
      "connections": { "perPuzzle": {}, "perUser": {} },
      "statpadBaseball": { "perPuzzle": {}, "perUser": {} },
      "statpadFootball": { "perPuzzle": {}, "perUser": {} },
      "immaculateBaseball": { "perGrid": {}, "perUser": {} },
      "immaculateBasketball": { "perGrid": {}, "perUser": {} },
      "immaculateFootball": { "perGrid": {}, "perUser": {} },
      "immaculateFooty": { "perGrid": {}, "perUser": {} }
    }
  },
  "dailyChannels": ["C0AKX14F6L8"]
}
```

## Communication Patterns

### Socket Mode

Bot uses Slack's Socket Mode (WebSocket) instead of HTTP webhooks:

- **Pros:** No public URL needed, works behind firewalls, simpler deployment
- **Cons:** Single connection, must handle reconnects

### Message Flow

```
User posts: "@SAGBDailyPuzzles Wordle 1,718 5/6"
     │
     ▼
app_mention event received
     │
     ▼
stripMentions() → "Wordle 1,718 5/6"
     │
     ▼
parseGameResult() → { game: 'wordle', puzzleId: '1718', solved: true, attempts: 5 }
     │
     ▼
ensurePuzzleIsFromToday() → { allowed: true }
     │
     ▼
recordWordleResult() → { alreadySubmitted: false, solved: true }
     │
     ▼
saveData() → writes to leaderboard.json
     │
     ▼
replyToUser() → "Recorded your Wordle 1718 result. Nice solve!"
```

## Thread Structure

Daily posts create this thread hierarchy:

```
#daily-games channel
├── "Daily puzzles — 2026-03-16" (main post with links)
├── "Post your scores here" (score submission thread)
├── "Wordle — discussion"
├── "Connections: Sports Edition — discussion"
├── "Statpad Baseball — discussion"
├── "Statpad NFL — discussion"
├── "Immaculate Grid (Baseball) — discussion"
├── "Immaculate Grid (Men's Basketball) — discussion"
├── "Immaculate Grid (Football) — discussion"
├── "Immaculate Footy (Soccer) — discussion"
└── "Leaderboards" (leaderboard commands thread)
```

## Deployment Architecture

### Railway (Recommended)

```
Railway Project
├── Service: dailygames-slackbot
│   ├── Source: GitHub repo
│   ├── Builder: Nixpacks (auto-detects Node.js)
│   └── Start: npm start
├── Volume: /data (persistent storage for leaderboard.json)
└── Variables:
    ├── SLACK_BOT_TOKEN
    ├── SLACK_SIGNING_SECRET
    ├── SLACK_APP_TOKEN
    ├── DAILY_GAMES_CHANNEL_ID (optional)
    └── LEADERBOARD_FILE=/data/leaderboard.json
```

### Docker

```dockerfile
FROM node:20-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
CMD ["npm", "start"]
```

## Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| @slack/bolt | ^3.17.0 | Slack app framework |
| dotenv | ^16.3.1 | Environment variable loading |
| luxon | ^3.5.0 | Date/time handling with timezones |
| node-cron | ^3.0.3 | Scheduled tasks (daily posts) |
