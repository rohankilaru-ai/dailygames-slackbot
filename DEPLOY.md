# Deploying the bot to a server (24/7 without your computer)

The bot uses **Slack Socket Mode**, so it doesn’t need a public URL or HTTPS. You only need a machine that runs `npm start` and stays on. Below are three ways to do that.

---

## Option 1: Railway (easiest)

[Railway](https://railway.app) can run the bot from GitHub and keep it online.

**→ Full step-by-step: [RAILWAY.md](RAILWAY.md).**

1. **Sign up:** [railway.app](https://railway.app) (GitHub login is fine).

2. **New project:** “New Project” → “Deploy from GitHub repo” → choose your `dailygames slackbot` repo (push the code to GitHub first if needed).

3. **Set env vars:** In the project, open your service → **Variables** and add:
   - `SLACK_BOT_TOKEN` = your `xoxb-...` token  
   - `SLACK_SIGNING_SECRET` = your signing secret  
   - `SLACK_APP_TOKEN` = your `xapp-...` token  
   Optional: `DAILY_GAMES_CHANNEL_ID`, `LEADERBOARD_FILE` if you use them.

4. **Build and run:** Railway will use the Dockerfile (or detect Node and run `npm install` + `npm start`). No port or “web” config needed.

5. **Cost:** Free tier has a monthly credit; the bot is light and usually stays within it. If you run out, you add a card for paid usage.

---

## Option 2: Fly.io (free tier, always-on)

[Fly.io](https://fly.io) can run the app as a small VM with a free allowance.

1. **Install CLI:** [fly.io/docs/hands-on/install-flyctl](https://fly.io/docs/hands-on/install-flyctl).

2. **Log in:** `fly auth login`

3. **In your project folder** (where `Dockerfile` and `package.json` are):

   ```bash
   fly launch --no-deploy
   ```
   When asked for an app name, pick one (e.g. `dailygames-bot`). Say **no** to PostgreSQL and other add-ons.

4. **Set secrets** (env vars):

   ```bash
   fly secrets set SLACK_BOT_TOKEN=xoxb-your-token
   fly secrets set SLACK_SIGNING_SECRET=your-signing-secret
   fly secrets set SLACK_APP_TOKEN=xapp-your-token
   ```
   Optional: `fly secrets set DAILY_GAMES_CHANNEL_ID=C...` etc.

5. **Deploy:**

   ```bash
   fly deploy
   ```

6. **Keep it running:** The free tier allows a few small VMs. The bot doesn’t need a public HTTP port; Fly will keep the process running.

7. **Check logs:** `fly logs`

---

## Option 3: Your own VPS (e.g. DigitalOcean, Linode)

A small Linux server (~$5–6/month) gives you full control.

### One-time setup (Ubuntu example)

1. **Create a server:** DigitalOcean Droplet, Linode, Vultr, etc. Pick Ubuntu 22.04, smallest size.

2. **SSH in:** `ssh root@your-server-ip`

3. **Install Node 20:**

   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

4. **Clone your repo** (or upload the project):

   ```bash
   cd /opt
   git clone https://github.com/YOUR_USERNAME/dailygames-slackbot.git
   cd dailygames-slackbot
   ```

   If you don’t use Git, copy the project (e.g. with `scp -r`) into `/opt/dailygames-slackbot`.

5. **Install deps and env file:**

   ```bash
   npm ci --omit=dev
   cp .env.example .env
   nano .env   # paste your SLACK_BOT_TOKEN, SLACK_SIGNING_SECRET, SLACK_APP_TOKEN
   ```

6. **Run with a process manager** so it restarts on crash and after reboot. Using **systemd**:

   ```bash
   sudo nano /etc/systemd/system/dailygames-bot.service
   ```

   Paste (adjust paths if you put the app elsewhere):

   ```ini
   [Unit]
   Description=Daily Games Slack Bot
   After=network.target

   [Service]
   Type=simple
   User=root
   WorkingDirectory=/opt/dailygames-slackbot
   ExecStart=/usr/bin/node src/app.js
   Restart=always
   RestartSec=10
   Environment=NODE_ENV=production

   [Install]
   WantedBy=multi-user.target
   ```

   Then:

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable dailygames-bot
   sudo systemctl start dailygames-bot
   sudo systemctl status dailygames-bot
   ```

7. **Logs:** `journalctl -u dailygames-bot -f`

### Or run with Docker on the VPS

```bash
cd /opt/dailygames-slackbot
# Add .env with your tokens
docker build -t dailygames-bot .
docker run -d --restart unless-stopped --env-file .env -v $(pwd)/data:/app/data dailygames-bot
```

Data in `./data` (e.g. `leaderboard.json`) is kept on the host so it survives container restarts.

---

## Summary

| Option    | Cost              | Effort | Best for                    |
|----------|-------------------|--------|-----------------------------|
| Railway  | Free tier / low   | Low    | Quick deploy from GitHub    |
| Fly.io   | Free tier         | Medium | Always-on, no card at start |
| VPS      | ~$5–6/month       | Medium | Full control, any provider  |

After deploy, the bot stays connected to Slack and your computer can be off. Invite the bot to channels in that workspace; those channels get daily posts and leaderboards as before.

### Data (leaderboard.json)

- **Railway / Fly.io:** The app writes `data/leaderboard.json` on the server. On a **new deploy** or **restart**, that file may be reset unless the platform gives you a persistent volume. If you need leaderboards to survive redeploys, use Railway/Fly volumes or store the file in external storage and set `LEADERBOARD_FILE` to that path.
- **VPS:** Data in `/opt/dailygames-slackbot/data` (or wherever you run the app) persists across restarts. With Docker, use a bind mount (e.g. `-v $(pwd)/data:/app/data`) so leaderboard.json lives on the host.
