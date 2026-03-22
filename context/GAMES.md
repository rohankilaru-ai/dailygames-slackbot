# Supported Games Reference

## Game Summary

| Game | Puzzle Type | Rollover | Share Format | Leaderboard Metric |
|------|-------------|----------|--------------|-------------------|
| Wordle | Daily puzzle | Midnight PT | `Wordle 1,718 5/6` | Quality score (attempts) |
| Connections: Sports Edition | Daily puzzle | Midnight PT | Timer + colored squares | Time (daily), quality (overall) |
| Statpad Baseball | Daily game | 3 AM PT | Percentile + BA | Percentile + guesses |
| Statpad NFL | Daily game | 3 AM PT | Percentile + Total Score | Percentile + guesses |
| Immaculate Baseball | Daily grid | 3 AM PT | `X/9` + Rarity | Rarity + guesses |
| Immaculate Basketball | Daily grid | 3 AM PT | `X/9` + Rarity | Rarity + guesses |
| Immaculate Football | Daily grid | 3 AM PT | `X/9` + Rarity | Rarity + guesses |
| Immaculate Footy | Daily grid | 3 AM PT | `X/9` + Rarity | Rarity + guesses |

## Wordle

### URLs
- Play: http://nytimes.com/games/wordle/index.html

### Share Format
```
Wordle 1,718 5/6

⬛🟨⬛⬛⬛
⬛🟨⬛🟨⬛
🟨⬛🟨⬛🟨
🟩🟩🟩🟩⬛
🟩🟩🟩🟩🟩
```

### Parsing (`parseGameResult`)
```javascript
const wordleMatch = text.match(/Wordle\s+([\d,]+)\s+([1-6X])\/6/i);
// puzzleId: "1718" (commas stripped)
// solved: true if not "X"
// attempts: parseInt(scoreToken) or null
```

### Puzzle ID Calculation
```javascript
const WORDLE_EPOCH = '2021-06-20';
// Puzzle #1722 on 2026-03-07
// Uses midnight Pacific rollover
```

### Leaderboard: Quality Score
```javascript
// Per-puzzle quality: (7 - attempts) / 6
// q = 1.0 for 1 guess, 0.167 for 6 guesses, 0 for fail
// Volume-adjusted: score = avgQ * (0.3 + 0.7 * min(1, n/10)) * 100
```

---

## Connections: Sports Edition

### URLs
- Play: https://www.nytimes.com/athletic/connections-sports-edition/

### Share Format (Success with Timer)
```
Connections: Sports Edition
Puzzle #530
Time: 1:23

🟣🟣🟣🟣
🟢🟢🟢🟢
🟡🟡🟡🟡
🔵🔵🔵🔵
```

### Share Format (Fail)
```
Connections: Sports Edition
This puzzle was a tough one! Can you solve it?
🟣🟢🟡🔵
```

### Parsing
```javascript
// Detect: /Connections:\s*Sports Edition/i
// Puzzle ID: /puzzle\s*#\s*(\d+)/i or 'unknown' for fails
// Time: /^Time:\s*(\d+):(\d{2})(?::(\d{2}))?/im → seconds
// Fail: /tough one! can you solve it\?/i
```

### Puzzle ID Calculation
```javascript
const CONNECTIONS_EPOCH = '2024-09-24';
// Puzzle #530 on 2026-03-07
// Uses midnight Pacific rollover
```

### Leaderboard
- **Daily:** Fastest time (for those with timer)
- **Overall:** Quality score based on relative rank within each puzzle

---

## Statpad Baseball

### URLs
- Play: https://www.statpadgame.com/

### Share Format
```
⚾ StatpadGame #25 ⚾
Average Score: .339 BA
Guesses: 7
Percentile: 92.5%
https://www.statpadgame.com/
```

### Parsing
```javascript
// Detect: /StatpadGame\s*#\s*\d+/i
// Game ID: /StatpadGame\s*#\s*(\d+)/i
// Percentile: /Percentile:\s*([\d.]+)\s*%?/i
// Guesses: /Guesses:\s*(\d+)/i
// Avg (BA): /Average Score:\s*([.\d]+)[\s\S]*?BA/i
// Baseball vs NFL: emoji ⚾, "BA", "SV", or URL check
```

### Game ID Calculation
```javascript
const STATPAD_BASEBALL_EPOCH = '2026-02-11';
// Uses 3 AM Pacific rollover (not midnight!)
```

### Leaderboard
- **Daily:** Percentile + guesses (5 = baseline; more = penalty)
- **Overall:** Volume-adjusted quality from percentile

---

## Statpad NFL

### URLs
- Play: https://www.statpadgame.com/NFL

### Share Format
```
🏈 StatpadGame #10 🏈
Total Score: 164
Guesses: 8
Percentile: 54.4%
https://www.statpadgame.com/NFL
```

### Parsing
```javascript
// Same base regex as baseball
// NFL indicators: emoji 🏈, "Total Score:", "/NFL" in URL, word "NFL"
// totalScore: /Total Score:\s*(\d+)/i
```

### Game ID Calculation
```javascript
const STATPAD_NFL_EPOCH = '2026-02-28';
// Uses 3 AM Pacific rollover
```

### Disambiguation (Baseball vs NFL)

Priority order:
1. Compare puzzle ID to today's baseball/football IDs
2. Emoji: ⚾ → baseball, 🏈 → football
3. Keywords: "Average Score" + "BA" → baseball; "Total Score" + no BA/SV → football
4. URL: `/NFL` → football
5. Fallback: baseball

---

## Immaculate Grid (Baseball)

### URLs
- Play: https://www.sports-reference.com/immaculate-grid/

### Share Format
```
Immaculate Grid 42 5/9
Rarity: 0.001
```

### Parsing
```javascript
// Detect: /Immaculate\s+Grid/i
// Pattern: /(Immaculate\s+Grid(?:\s*\(Men's\))?|Immaculate\s+Footy)\s+(\d+)\s+([0-9X])\/9/i
// gridId: group 2
// guesses: parseInt(group 3) or null if X
// rarity: /Rarity:\s*([0-9.]+)/i
```

### Grid ID Calculation
```javascript
const IMMACULATE_BASEBALL_EPOCH = '2023-03-31';
// Uses 3 AM Pacific rollover
```

### Leaderboard
- **Daily:** Lowest rarity, tiebreak by fewer guesses
- **Overall:** Quality = R * G where R = 1/(1+rarity/10), G = 1/(1+0.3*(guesses-1))

---

## Immaculate Grid (Men's Basketball)

### URLs
- Play: https://www.sports-reference.com/immaculate-grid/basketball/mens

### Share Format
```
Immaculate Grid (Men's) 150 7/9
Rarity: 2.5
```

### Disambiguation
- Label includes "(Men's)" or URL contains "basketball/mens"

### Grid ID Calculation
```javascript
const IMMACULATE_BASKETBALL_EPOCH = '2023-07-22';
```

---

## Immaculate Grid (Football)

### URLs
- Play: https://www.sports-reference.com/immaculate-grid/football

### Share Format
```
Immaculate Grid 200 6/9
Rarity: 1.2
```

### Disambiguation
- URL contains "football" or "nfl", or :football: emoji

### Grid ID Calculation
```javascript
const IMMACULATE_FOOTBALL_EPOCH = '2023-07-17';
```

---

## Immaculate Footy (Soccer)

### URLs
- Play: https://www.sports-reference.com/immaculate-footy/

### Share Format
```
Immaculate Footy 300 8/9
Rarity: 0.5
```

### Disambiguation
- Label is "Immaculate Footy" (not "Immaculate Grid")

### Grid ID Calculation
```javascript
const IMMACULATE_FOOTY_EPOCH = '2023-08-13';
```

---

## Adding a New Game

### Checklist

1. **`puzzleDates.js`**
   - [ ] Add epoch constant
   - [ ] Create `getNewGamePuzzleIdToday()` function
   - [ ] Export it

2. **`app.js` - Data**
   - [ ] Add to `emptyChannelData()`
   - [ ] Add to `ensurePuzzleIsFromToday()`

3. **`app.js` - Parsing**
   - [ ] Add regex block in `parseGameResult()`
   - [ ] Return `{ game: 'newGame', puzzleId, ...stats }`

4. **`app.js` - Recording**
   - [ ] Create `recordNewGameResult()` function
   - [ ] Handle duplicate/date checks

5. **`app.js` - Leaderboards**
   - [ ] Create `buildNewGameDailyLeaderboard()`
   - [ ] Create `buildNewGameOverallLeaderboard()`

6. **`app.js` - Routing**
   - [ ] Add to `DAILY_GAMES_LIST`
   - [ ] Add to `handleLeaderboardQuery()`
   - [ ] Add to `app_mention` handler
   - [ ] Add to `HELP_RESPONSE`
   - [ ] Optionally add to `/dailygame` command

7. **Tests**
   - [ ] Add parsing tests in `runTests()`
   - [ ] Add date tests in `test/puzzleDates.test.js`
