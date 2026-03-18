# Data Model Reference

## Root Structure

```json
{
  "channels": { /* per-channel game data */ },
  "dailyChannels": [ /* channel IDs for daily posts */ ]
}
```

## Channel Data (`emptyChannelData()`)

Each channel gets this structure when first accessed:

```javascript
function emptyChannelData() {
  return {
    wordle: { perPuzzle: {}, perUser: {} },
    connections: { perPuzzle: {}, perUser: {} },
    statpadBaseball: { perPuzzle: {}, perUser: {} },
    statpadFootball: { perPuzzle: {}, perUser: {} },
    immaculateBaseball: { perGrid: {}, perUser: {} },
    immaculateBasketball: { perGrid: {}, perUser: {} },
    immaculateFootball: { perGrid: {}, perUser: {} },
    immaculateFooty: { perGrid: {}, perUser: {} },
  };
}
```

## Game Data Structures

### Wordle

```json
{
  "wordle": {
    "perPuzzle": {
      "1718": {
        "submissions": {
          "U0AJZA0BMEZ": {
            "solved": true,
            "attempts": 4
          },
          "U0BKXYZ1234": {
            "solved": false,
            "attempts": null
          }
        }
      }
    },
    "perUser": {
      "U0AJZA0BMEZ": {
        "solvedCount": 15,
        "lastSubmissionDate": "2026-03-16"
      }
    }
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `perPuzzle[id].submissions[userId].solved` | boolean | Whether puzzle was solved |
| `perPuzzle[id].submissions[userId].attempts` | number\|null | Guesses (1-6), null if X/6 |
| `perUser[userId].solvedCount` | number | Lifetime solved puzzles |
| `perUser[userId].lastSubmissionDate` | string | YYYY-MM-DD (Pacific) |

### Connections (Sports Edition)

```json
{
  "connections": {
    "perPuzzle": {
      "530": {
        "submissions": {
          "U0AJZA0BMEZ": {
            "solved": true,
            "timeSeconds": 83,
            "hasTimer": true
          },
          "U0BKXYZ1234": {
            "solved": false,
            "timeSeconds": null,
            "hasTimer": false
          }
        }
      }
    },
    "perUser": {
      "U0AJZA0BMEZ": {
        "solvedCount": 10,
        "lastSubmissionDate": "2026-03-16"
      }
    }
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `solved` | boolean | Whether all 4 groups found |
| `timeSeconds` | number\|null | Time in seconds (if timer enabled) |
| `hasTimer` | boolean | Whether share included time |

### Statpad Baseball

```json
{
  "statpadBaseball": {
    "perPuzzle": {
      "25": {
        "submissions": {
          "U0AJZA0BMEZ": {
            "avg": 0.339,
            "percentile": 92.5,
            "guesses": 7
          }
        }
      }
    },
    "perUser": {
      "U0AJZA0BMEZ": {
        "lastSubmissionDate": "2026-03-16"
      }
    }
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `avg` | number\|null | Batting average (from "Average Score: .339 BA") |
| `percentile` | number\|null | Percentile ranking (0-100) |
| `guesses` | number\|null | Number of guesses |

### Statpad Football (NFL)

```json
{
  "statpadFootball": {
    "perPuzzle": {
      "10": {
        "submissions": {
          "U0AJZA0BMEZ": {
            "totalScore": 164,
            "percentile": 54.4,
            "guesses": 8
          }
        }
      }
    },
    "perUser": {
      "U0AJZA0BMEZ": {
        "lastSubmissionDate": "2026-03-16"
      }
    }
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `totalScore` | number\|null | Total score (from "Total Score: 164") |
| `percentile` | number\|null | Percentile ranking (0-100) |
| `guesses` | number\|null | Number of guesses |

### Immaculate Grid (Baseball, Basketball, Football, Footy)

All four Immaculate variants share the same structure:

```json
{
  "immaculateBaseball": {
    "perGrid": {
      "42": {
        "submissions": {
          "U0AJZA0BMEZ": {
            "rarity": 0.001,
            "guesses": 5,
            "solved": true
          }
        }
      }
    },
    "perUser": {
      "U0AJZA0BMEZ": {
        "solvedCount": 8,
        "lastSubmissionDate": "2026-03-16"
      }
    }
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `rarity` | number\|null | Rarity score (lower = better) |
| `guesses` | number\|null | Correct guesses (0-9), null if X/9 |
| `solved` | boolean | Whether grid was completed |

## Daily Channels List

```json
{
  "dailyChannels": [
    "C0AKX14F6L8",
    "C1BXYZ98765"
  ]
}
```

Channels registered for daily 3 AM PT posts. Populated by:

1. `DAILY_GAMES_CHANNEL_ID` env var (comma-separated)
2. `member_joined_channel` event when bot joins a channel

## Data Migration

### Legacy Format → Multi-Channel

Old format (pre-channel support):

```json
{
  "wordle": { "perPuzzle": {}, "perUser": {} },
  "connections": { "perPuzzle": {}, "perUser": {} }
}
```

Migration (in `loadData()`):

```javascript
// Migrates to first channel ID from env or '__legacy__'
const targetId = DAILY_GAMES_CHANNEL_IDS[0] || '__legacy__';
migrated.channels[targetId] = legacy;
```

### Statpad Football #25 Fix

One-time migration removes mistaken game #25 entries (baseball logged as football):

```javascript
function removeStatpadFootballPuzzle25(payload) {
  // Deletes perPuzzle['25'].submissions and perUser[*].lastSubmissionDate
}
```

## Constraints

### One Submission Per Day

Each user can submit only once per game per day (Pacific time):

```javascript
if (perUser.lastSubmissionDate === today) {
  return { alreadySubmittedToday: true };
}
```

### One Submission Per Puzzle

Each user can submit only once per puzzle/grid:

```javascript
if (perPuzzle.submissions[userId]) {
  return { alreadySubmitted: true };
}
```

### Today's Puzzle Only

Results are rejected if not from today's puzzle:

```javascript
if (parsed.puzzleId !== todayWordle) {
  return { allowed: false, message: `That doesn't look like today's Wordle...` };
}
```

## File Location

Default: `data/leaderboard.json`

Override: `LEADERBOARD_FILE` env var (e.g., `/data/leaderboard.json` for Railway volume)

```javascript
const DATA_FILE =
  process.env.LEADERBOARD_FILE ||
  path.join(__dirname, '..', 'data', 'leaderboard.json');
```
