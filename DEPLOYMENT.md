# Deployment Guide

## Railway.app (Recommended - Easiest)

### Steps:

1. **Create Railway account:**
   - Go to https://railway.app
   - Sign up with GitHub

2. **Deploy from GitHub:**
   - Click "New Project"
   - Select "Deploy from GitHub repo"
   - Choose your repository
   - Railway will auto-detect Node.js

3. **Set Environment Variables (CRITICAL):**
   - Go to your project → **Variables** tab
   - Click **"New Variable"**
   - Add these variables one by one:
     - **Name:** `TELEGRAM_BOT_TOKEN`
       **Value:** Your bot token from @BotFather (e.g., `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)
     - **Name:** `TRAINER_USER_ID` (optional)
       **Value:** Your Telegram user ID (get it with `/myid` command)
     - **Name:** `NODE_ENV`
       **Value:** `production`
   - **Important:** Without `TELEGRAM_BOT_TOKEN`, the bot will crash on startup!

4. **Deploy:**
   - Railway will automatically build and deploy
   - Check **Logs** tab to ensure bot is running
   - You should see: "Bot is running..." instead of errors

### Build Settings:
- Build Command: `npm run build`
- Start Command: `npm start`

---

## Render.com

### Steps:

1. **Create account:** https://render.com

2. **Create Web Service:**
   - New → Web Service
   - Connect GitHub repo
   - Settings:
     - Build Command: `npm install && npm run build`
     - Start Command: `npm start`
     - Environment: Node

3. **Set Environment Variables:**
   - Environment → Environment Variables
   - Add `TELEGRAM_BOT_TOKEN` and `TRAINER_USER_ID`

**Note:** Free tier may sleep after 15 min inactivity. Consider upgrading or using Railway.

---

## Fly.io

### Steps:

1. **Install Fly CLI:**
   ```bash
   curl -L https://fly.io/install.sh | sh
   ```

2. **Login:**
   ```bash
   fly auth login
   ```

3. **Initialize:**
   ```bash
   fly launch
   ```

4. **Set secrets:**
   ```bash
   fly secrets set TELEGRAM_BOT_TOKEN=your_token
   fly secrets set TRAINER_USER_ID=your_id
   ```

5. **Deploy:**
   ```bash
   fly deploy
   ```

---

## Oracle Cloud Always Free

### Steps:

1. **Create Oracle Cloud account** (requires credit card but won't charge)

2. **Create VM:**
   - Compute → Instances → Create
   - Choose "Always Free Eligible" shape
   - Use Ubuntu 22.04

3. **SSH and setup:**
   ```bash
   # Install Node.js
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs

   # Clone repo
   git clone your-repo-url
   cd training-scheduler

   # Install dependencies
   npm install

   # Create .env file
   nano .env
   # Add your variables

   # Build
   npm run build

   # Run with PM2 (install: npm install -g pm2)
   pm2 start dist/bot.js --name telegram-bot
   pm2 save
   pm2 startup
   ```

---

## Environment Variables Required

Make sure to set these in your hosting platform:

- `TELEGRAM_BOT_TOKEN` - Your bot token from @BotFather
- `TRAINER_USER_ID` (optional) - Trainer's Telegram user ID

---

## Database

The bot uses SQLite (`training_scheduler.db`). On most platforms, this file will persist in the filesystem. For production, consider:
- Using a persistent volume (Railway, Fly.io support this)
- Or migrating to PostgreSQL (requires code changes)

---

## Troubleshooting

### Error: "TELEGRAM_BOT_TOKEN not found in environment variables"

**Solution:**
1. Go to Railway → Your Project → **Variables** tab
2. Make sure `TELEGRAM_BOT_TOKEN` is set correctly
3. Check that there are no extra spaces or quotes around the value
4. After adding/updating variables, Railway will automatically redeploy
5. Check the **Logs** tab to verify the bot started successfully

### Bot not responding

1. Check Railway logs for errors
2. Verify `TELEGRAM_BOT_TOKEN` is correct (get a new one from @BotFather if needed)
3. Make sure the bot is running (check Railway dashboard status)

### Database issues

- SQLite database is created automatically on first run
- On Railway, the database persists in the filesystem
- If you need to reset, delete the service and redeploy

---

## Monitoring

After deployment, check:
- Logs to ensure bot started successfully
- Bot responds to `/start` command
- Scheduled tasks are running (check logs at 20:00 for daily schedule)
