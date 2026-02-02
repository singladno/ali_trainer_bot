/** Notification and scheduling functions. */
import TelegramBot from 'node-telegram-bot-api';
import { DatabaseManager } from './database';

export function sendDailySchedule(bot: TelegramBot, db: DatabaseManager): void {
    const trainers = db.getTrainers();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);

    trainers.forEach(async (trainer) => {
        const sessions = db.getSessionsForDate(trainer.id, tomorrow);

        let message: string;
        if (sessions.length === 0) {
            message = `📅 Расписание на ${tomorrow.toLocaleDateString(
                'ru-RU'
            )}\n\nНет запланированных сессий.`;
        } else {
            message = `📅 Расписание на ${tomorrow.toLocaleDateString('ru-RU')}\n\n`;
            sessions.forEach((session) => {
                const client = db.getUserById(session.client_id);
                if (!client) return;
                const clientName =
                    client.first_name ||
                    client.username ||
                    `Клиент ${client.telegram_id}`;
                const sessionTime = new Date(
                    session.session_datetime
                ).toLocaleTimeString('ru-RU', {
                    hour: '2-digit',
                    minute: '2-digit',
                });
                message += `🕐 ${sessionTime} - ${clientName}\n`;
            });
        }

        try {
            await bot.sendMessage(trainer.telegram_id, message);
        } catch (error) {
            console.error(
                `Error sending daily schedule to trainer ${trainer.telegram_id}:`,
                error
            );
        }
    });
}

export function sendSessionReminders(bot: TelegramBot, db: DatabaseManager): void {
    const sessions = db.getSessionsNeedingReminder();

    sessions.forEach(async (session) => {
        const trainer = db.getUserById(session.trainer_id);
        const client = db.getUserById(session.client_id);

        if (!trainer || !client) {
            console.error(`Error: Trainer or client not found for session ${session.id}`);
            return;
        }

        const sessionTime = new Date(session.session_datetime).toLocaleString(
            'ru-RU',
            {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
            }
        );

        // Notify trainer
        const trainerMessage = `⏰ Напоминание: У вас сессия через 1 час!\n\n📅 ${sessionTime}\n👤 Клиент: ${
            client.first_name || client.username || `Клиент ${client.telegram_id}`
        }`;

        // Notify client
        const clientMessage = `⏰ Напоминание: У вас тренировка через 1 час!\n\n📅 ${sessionTime}\n👨‍🏫 Тренер: ${
            trainer.first_name || trainer.username || `Тренер ${trainer.telegram_id}`
        }`;

        try {
            await bot.sendMessage(trainer.telegram_id, trainerMessage);
            await bot.sendMessage(client.telegram_id, clientMessage);
            db.markReminderSent(session.id);
        } catch (error) {
            console.error(`Error sending reminder for session ${session.id}:`, error);
        }
    });
}

