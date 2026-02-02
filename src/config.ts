/** Configuration management. */
import dotenv from 'dotenv';

dotenv.config();

const TELEGRAM_BOT_TOKEN: string = process.env.TELEGRAM_BOT_TOKEN || '';

if (!TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN not found in environment variables');
}

const TRAINER_USER_ID: number | undefined = process.env.TRAINER_USER_ID 
    ? parseInt(process.env.TRAINER_USER_ID, 10) 
    : undefined;

export { TELEGRAM_BOT_TOKEN, TRAINER_USER_ID };

