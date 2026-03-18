# Context Documentation

Comprehensive documentation about how the Daily Games Slackbot works.

## Contents

| Document | Description |
|----------|-------------|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System design, components, communication patterns, deployment |
| [DATA_MODEL.md](./DATA_MODEL.md) | JSON structure, game data formats, constraints, migrations |
| [GAMES.md](./GAMES.md) | Supported games, share formats, parsing, leaderboard metrics, adding new games |
| [CONFIGURATION.md](./CONFIGURATION.md) | Environment variables, Slack app setup, Railway/Docker config |
| [SLACK_API.md](./SLACK_API.md) | Slack Bolt patterns, API methods, events, message handling |

## Quick Links

### Understanding the Codebase

1. Start with [ARCHITECTURE.md](./ARCHITECTURE.md) for the big picture
2. Read [DATA_MODEL.md](./DATA_MODEL.md) to understand data storage
3. See [GAMES.md](./GAMES.md) for game-specific logic

### Adding a New Game

See [GAMES.md → Adding a New Game](./GAMES.md#adding-a-new-game) for a complete checklist.

### Configuration

See [CONFIGURATION.md](./CONFIGURATION.md) for all environment variables and setup.

### Slack Integration

See [SLACK_API.md](./SLACK_API.md) for Slack-specific patterns and API usage.

## Key Concepts

- **Per-channel isolation:** Each Slack channel has its own leaderboards and data
- **Puzzle-based vs Grid-based:** Wordle/Connections/Statpad use `perPuzzle`, Immaculate uses `perGrid`
- **Time zones:** All dates are Pacific (America/Los_Angeles)
- **Rollover times:** Wordle/Connections at midnight, Statpad/Immaculate at 3 AM
- **Socket Mode:** Bot uses WebSocket, not HTTP webhooks
