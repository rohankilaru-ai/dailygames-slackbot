# Data Migration Guide

## Automatic Migrations

### 1. Legacy to Multi-Channel Format

**When:** On `loadData()` if old format detected.

**Old Format:**
```json
{
  "wordle": { "perPuzzle": {}, "perUser": {} },
  "connections": { "perPuzzle": {}, "perUser": {} },
  "statpadBaseball": { "perPuzzle": {}, "perUser": {} },
  "statpadFootball": { "perPuzzle": {}, "perUser": {} }
}
```

**New Format:**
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

**Logic:**
```javascript
// Detected by: no .channels property, but has .wordle/.connections
const targetId = DAILY_GAMES_CHANNEL_IDS[0] || '__legacy__';
migrated.channels[targetId] = legacy;
```

### 2. Statpad Football #25 Cleanup

**When:** On startup, one-time.

**Problem:** Early bug logged baseball results as football for game #25.

**Fix:**
```javascript
function removeStatpadFootballPuzzle25(payload) {
  Object.keys(payload.channels || {}).forEach((channelId) => {
    const puzzle25 = payload.channels[channelId]?.statpadFootball?.perPuzzle?.['25'];
    if (puzzle25?.submissions) {
      Object.keys(puzzle25.submissions).forEach((userId) => {
        delete puzzle25.submissions[userId];
      });
      delete payload.channels[channelId].statpadFootball.perPuzzle['25'];
    }
  });
}
```

### 3. Daily Channels Sync

**When:** On startup if `dailyChannels` empty but env has channel IDs.

**Logic:**
```javascript
if (!data.dailyChannels.length && DAILY_GAMES_CHANNEL_IDS.length) {
  DAILY_GAMES_CHANNEL_IDS.forEach((channelId) => {
    data.dailyChannels.push(channelId);
    data.channels[channelId] = emptyChannelData();
  });
  saveData(data);
}
```

## Manual Migrations

### Adding a New Game to Existing Data

**Scenario:** Adding a new game (e.g., "NewPuzzle") to existing channels.

**Option 1: Let it Auto-Initialize**

The bot auto-creates missing game keys via `emptyChannelData()`:

```javascript
function emptyChannelData() {
  return {
    wordle: { perPuzzle: {}, perUser: {} },
    // ... existing games ...
    newPuzzle: { perPuzzle: {}, perUser: {} },  // Add here
  };
}
```

Existing channels get the key on first access.

**Option 2: Manual Migration Script**

```javascript
#!/usr/bin/env node
const fs = require('fs');
const dataPath = process.env.LEADERBOARD_FILE || 'data/leaderboard.json';

const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

Object.keys(data.channels || {}).forEach((channelId) => {
  if (!data.channels[channelId].newPuzzle) {
    data.channels[channelId].newPuzzle = { perPuzzle: {}, perUser: {} };
  }
});

fs.writeFileSync(dataPath, JSON.stringify(data, null, 2), 'utf8');
console.log('Added newPuzzle to all channels');
```

### Merging Channel Data

**Scenario:** Combine data from two channels into one.

```javascript
#!/usr/bin/env node
const fs = require('fs');
const dataPath = 'data/leaderboard.json';
const SOURCE_CHANNEL = 'C_OLD';
const TARGET_CHANNEL = 'C_NEW';

const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const source = data.channels[SOURCE_CHANNEL];
const target = data.channels[TARGET_CHANNEL];

if (!source || !target) {
  console.error('Channel not found');
  process.exit(1);
}

// Merge each game
['wordle', 'connections', 'statpadBaseball', 'statpadFootball'].forEach(game => {
  const srcPuzzles = source[game]?.perPuzzle || {};
  const tgtPuzzles = target[game]?.perPuzzle || {};
  
  Object.keys(srcPuzzles).forEach(puzzleId => {
    if (!tgtPuzzles[puzzleId]) {
      tgtPuzzles[puzzleId] = srcPuzzles[puzzleId];
    } else {
      // Merge submissions (don't overwrite existing)
      Object.keys(srcPuzzles[puzzleId].submissions || {}).forEach(userId => {
        if (!tgtPuzzles[puzzleId].submissions[userId]) {
          tgtPuzzles[puzzleId].submissions[userId] = srcPuzzles[puzzleId].submissions[userId];
        }
      });
    }
  });
  target[game].perPuzzle = tgtPuzzles;
  
  // Merge perUser (take higher counts)
  const srcUsers = source[game]?.perUser || {};
  const tgtUsers = target[game]?.perUser || {};
  
  Object.keys(srcUsers).forEach(userId => {
    if (!tgtUsers[userId]) {
      tgtUsers[userId] = srcUsers[userId];
    } else {
      tgtUsers[userId].solvedCount = Math.max(
        tgtUsers[userId].solvedCount || 0,
        srcUsers[userId].solvedCount || 0
      );
    }
  });
  target[game].perUser = tgtUsers;
});

// Same for Immaculate games with perGrid instead of perPuzzle
// ...

delete data.channels[SOURCE_CHANNEL];
fs.writeFileSync(dataPath, JSON.stringify(data, null, 2), 'utf8');
console.log(`Merged ${SOURCE_CHANNEL} into ${TARGET_CHANNEL}`);
```

### Removing a User's Data (GDPR Request)

```javascript
#!/usr/bin/env node
const fs = require('fs');
const dataPath = 'data/leaderboard.json';
const USER_TO_REMOVE = 'U0AJZA0BMEZ';

const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

Object.keys(data.channels || {}).forEach((channelId) => {
  const ch = data.channels[channelId];
  
  // Remove from all puzzle-based games
  ['wordle', 'connections', 'statpadBaseball', 'statpadFootball'].forEach(game => {
    if (ch[game]?.perUser?.[USER_TO_REMOVE]) {
      delete ch[game].perUser[USER_TO_REMOVE];
    }
    Object.keys(ch[game]?.perPuzzle || {}).forEach(puzzleId => {
      if (ch[game].perPuzzle[puzzleId].submissions?.[USER_TO_REMOVE]) {
        delete ch[game].perPuzzle[puzzleId].submissions[USER_TO_REMOVE];
      }
    });
  });
  
  // Remove from grid-based games
  ['immaculateBaseball', 'immaculateBasketball', 'immaculateFootball', 'immaculateFooty'].forEach(game => {
    if (ch[game]?.perUser?.[USER_TO_REMOVE]) {
      delete ch[game].perUser[USER_TO_REMOVE];
    }
    Object.keys(ch[game]?.perGrid || {}).forEach(gridId => {
      if (ch[game].perGrid[gridId].submissions?.[USER_TO_REMOVE]) {
        delete ch[game].perGrid[gridId].submissions[USER_TO_REMOVE];
      }
    });
  });
});

fs.writeFileSync(dataPath, JSON.stringify(data, null, 2), 'utf8');
console.log(`Removed all data for user ${USER_TO_REMOVE}`);
```

### Changing Puzzle ID Numbering

**Scenario:** Epoch date was wrong, need to shift all puzzle IDs.

```javascript
#!/usr/bin/env node
const fs = require('fs');
const dataPath = 'data/leaderboard.json';
const GAME = 'wordle';
const OFFSET = -5;  // Shift all puzzle IDs by -5

const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

Object.keys(data.channels || {}).forEach((channelId) => {
  const oldPuzzles = data.channels[channelId][GAME]?.perPuzzle || {};
  const newPuzzles = {};
  
  Object.keys(oldPuzzles).forEach(oldId => {
    const newId = String(parseInt(oldId, 10) + OFFSET);
    newPuzzles[newId] = oldPuzzles[oldId];
  });
  
  data.channels[channelId][GAME].perPuzzle = newPuzzles;
});

fs.writeFileSync(dataPath, JSON.stringify(data, null, 2), 'utf8');
console.log(`Shifted all ${GAME} puzzle IDs by ${OFFSET}`);
```

## Backup & Restore

### Create Backup

```bash
cp data/leaderboard.json data/leaderboard.backup.$(date +%Y%m%d).json
```

### Restore from Backup

```bash
cp data/leaderboard.backup.20260315.json data/leaderboard.json
```

### Validate JSON Before Restore

```bash
cat data/leaderboard.backup.20260315.json | jq . > /dev/null && echo "Valid JSON"
```

## Railway Volume Migration

### Export Data

```bash
# Via Railway CLI
railway run cat /data/leaderboard.json > local-backup.json
```

### Import Data

```bash
# Copy to volume
railway run "cat > /data/leaderboard.json" < local-backup.json
```

### Change Volume Path

1. Create new volume
2. Mount at new path (e.g., `/data2`)
3. Copy data:
   ```bash
   railway run cp /data/leaderboard.json /data2/leaderboard.json
   ```
4. Update `LEADERBOARD_FILE` env var
5. Delete old volume

## Schema Evolution

### Adding Fields to Existing Records

**Safe:** Add optional fields - old records without them still work.

```javascript
// Old submission
{ "solved": true, "attempts": 4 }

// New field (optional)
{ "solved": true, "attempts": 4, "shareText": "..." }
```

### Removing Fields

**Safe:** Just stop using the field. Old data can remain.

### Changing Field Types

**Unsafe:** Requires migration script.

Example: Change `attempts` from number to string:
```javascript
Object.values(data.channels).forEach(ch => {
  Object.values(ch.wordle?.perPuzzle || {}).forEach(puzzle => {
    Object.values(puzzle.submissions || {}).forEach(sub => {
      if (typeof sub.attempts === 'number') {
        sub.attempts = String(sub.attempts);
      }
    });
  });
});
```

### Renaming Games

**Complex:** Requires renaming keys throughout.

```javascript
Object.values(data.channels).forEach(ch => {
  if (ch.oldGameName) {
    ch.newGameName = ch.oldGameName;
    delete ch.oldGameName;
  }
});
```
