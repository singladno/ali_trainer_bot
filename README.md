# Training Scheduler Telegram Bot

A Telegram bot for scheduling training sessions between trainers and clients, built with TypeScript and Node.js.

## Features

### Trainer Features

- Set working hours for each day of the week
- View upcoming schedule
- Receive notifications when a client books a session
- Receive daily schedule for the next day (sent in the evening at 8 PM)
- Receive reminders 1 hour before each session

### Client Features

- View available time slots
- Book training sessions
- View their bookings
- Receive reminders 1 hour before each session

## Setup

1. **Install Node.js** (v18 or higher recommended)

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Create a Telegram bot:**

   - Open Telegram and search for @BotFather
   - Send `/newbot` and follow the instructions
   - Copy the bot token you receive

4. **Configure the bot:**

   - Create a `.env` file in the project root
   - Add your bot token to `.env`:
     ```
     TELEGRAM_BOT_TOKEN=your_bot_token_here
     ```
   - (Optional) Add trainer's Telegram user ID to automatically set them as trainer:
     ```
     TRAINER_USER_ID=123456789
     ```
     
     **To find a user's Telegram ID:**
     - **Easiest way**: Have the user send `/myid` command to your bot - it will display their ID
     - **Alternative**: Send a message to @userinfobot on Telegram (works for your own ID)
     - **For other users**: They need to interact with your bot first, then use `/myid` command

5. **Build the TypeScript code:**

   ```bash
   npm run build
   ```

6. **Run the bot:**

   ```bash
   npm start
   ```

   Or for development with auto-reload:

   ```bash
   npm run dev
   ```

## Usage

1. Start the bot by sending `/start` to your bot
2. The bot will detect if you're a trainer or client:
   - If your Telegram user ID is set in `TRAINER_USER_ID` environment variable, you'll automatically be set as a trainer
   - Otherwise, you'll start as a client
3. Use the menu buttons to navigate:
   - **Trainers**: Set working hours, view schedule
   - **Clients**: View available slots, book sessions, view bookings

### Commands

- `/start` - Start the bot and show the main menu
- `/myid` - Display your Telegram user ID (useful for finding IDs to add to `TRAINER_USER_ID`)

## Switching Roles

Trainers can switch to client mode using the menu:

- Trainers can click "Become Client" to switch to client mode

**Note:** 
- Only users with their ID set in `TRAINER_USER_ID` environment variable can be trainers
- If your user ID is set in `TRAINER_USER_ID`, the bot will automatically set you as a trainer whenever you interact with it, even if you switch to client mode
- Regular users cannot become trainers through the menu

## Database

The bot uses SQLite database (`training_scheduler.db`) to store:

- Users (trainers and clients)
- Working hours
- Booked sessions

The database is automatically created on first run.

## Scheduled Tasks

- **Daily Schedule**: Sent to trainers every evening at 8 PM with next day's schedule
- **Session Reminders**: Checked every 5 minutes, sends reminders 1 hour before sessions

## Notes

- The bot currently shows available slots from the first available trainer
- In a production environment, you'd want to add trainer selection for clients
- All times are in the bot's local timezone
- The bot uses `node-telegram-bot-api` for Telegram integration
- Scheduled tasks use `node-cron` for timing

## Development

The project uses TypeScript for type safety. Source files are in `src/` and compiled JavaScript goes to `dist/`.

- `npm run build` - Compile TypeScript to JavaScript
- `npm run dev` - Run with ts-node (development)
- `npm run watch` - Watch for changes and recompile
- `npm start` - Run the compiled bot

## Dependencies

- `node-telegram-bot-api`: Telegram Bot API wrapper
- `better-sqlite3`: SQLite database
- `dotenv`: Environment variable management
- `node-cron`: Cron job scheduling
- `typescript`: TypeScript compiler
- `ts-node`: TypeScript execution for development
