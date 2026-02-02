/** Main bot file. */
import TelegramBot from 'node-telegram-bot-api';
import cron from 'node-cron';
import { TELEGRAM_BOT_TOKEN, TRAINER_USER_ID } from './config';
import { DatabaseManager } from './database';
import {
    showTrainerMenu,
    showClientMenu,
    showDaySelection,
    showDaySelectionForUnavailable,
    showTrainerSchedule,
    showTrainerWorkingHours,
    showAvailableSlots,
    showTimeSlotsForDate,
    showClientBookings,
    bookSession,
    getTrainerReplyKeyboard,
    getClientReplyKeyboard
} from './handlers';
import { sendDailySchedule, sendSessionReminders } from './notifications';
import { BotContext } from './types';

// Initialize database
const db = new DatabaseManager('training_scheduler.db');

// Create bot instance
const bot = new TelegramBot(TELEGRAM_BOT_TOKEN, { polling: true });

// Store user context for working hours input
interface UserContext {
    selectedDay?: number;
    allDays?: boolean;
    settingUnavailable?: boolean; // true if setting unavailable time, false if setting working hours
}
const userContext: Record<number, UserContext> = {};

// Handle /myid command - shows user's Telegram ID
bot.onText(/\/myid/, async (msg) => {
    if (!msg.from) {
        return;
    }
    
    const userId = msg.from.id;
    const username = msg.from.username || 'No username';
    const firstName = msg.from.first_name || '';
    const lastName = msg.from.last_name || '';
    const fullName = `${firstName} ${lastName}`.trim() || 'No name';
    
    await bot.sendMessage(
        msg.chat.id,
        `👤 Ваш Telegram ID:\n\n` +
        `🆔 ID: \`${userId}\`\n` +
        `👤 Имя: ${fullName}\n` +
        `@${username}\n\n` +
        `Скопируйте ID и добавьте в файл .env:\n` +
        `TRAINER_USER_ID=${userId}`,
        { parse_mode: 'Markdown' }
    );
});

// Handle /test_client command - switch to client role for testing
bot.onText(/\/test_client/, async (msg) => {
    if (!msg.from) {
        return;
    }
    
    const userId = msg.from.id;
    const chatId = msg.chat.id;
    
    console.log(`[TEST_CLIENT] User ${userId} switching to client role for testing`);
    
    const user = db.getUser(userId);
    if (!user) {
        await bot.sendMessage(chatId, 'Пожалуйста, сначала используйте /start');
        return;
    }
    
    // Switch to client role
    db.updateUserRole(userId, false);
    console.log(`[TEST_CLIENT] User ${userId} role updated to client`);
    
    const welcomeText = 
        '👋 Здравствуйте!\n\n' +
        'Я бот для записи на тренировки по боксу к тренеру Али.\n\n' +
        '📋 Что вы можете сделать:\n' +
        '• 📅 Посмотреть доступные слоты для записи\n' +
        '• 📋 Посмотреть свои записи\n' +
        '• ⏰ Получать напоминания за час до тренировки\n\n' +
        'Используйте кнопки ниже для навигации.';
    
    await bot.sendMessage(chatId, welcomeText, {
        reply_markup: getClientReplyKeyboard()
    });
});

// Handle /test_trainer command - switch back to trainer role
bot.onText(/\/test_trainer/, async (msg) => {
    if (!msg.from) {
        return;
    }
    
    const userId = msg.from.id;
    const chatId = msg.chat.id;
    
    console.log(`[TEST_TRAINER] User ${userId} switching to trainer role for testing`);
    
    const user = db.getUser(userId);
    if (!user) {
        await bot.sendMessage(chatId, 'Пожалуйста, сначала используйте /start');
        return;
    }
    
    // Switch to trainer role
    db.updateUserRole(userId, true);
    console.log(`[TEST_TRAINER] User ${userId} role updated to trainer`);
    
    const welcomeText = 
        '🐉 Здравствуйте, шифу. Это я - воин дракона, ваш личный помощник в организации тренерской деятельности.\n\n' +
        '📋 Что вы можете сделать:\n' +
        '• 📅 Установить рабочие часы (можно указать несколько интервалов)\n' +
        '• 🕐 Посмотреть свои рабочие часы\n' +
        '• 🍽️ Установить недоступное время (обед, перерывы)\n' +
        '• 📋 Посмотреть расписание с записанными клиентами\n' +
        '• 🔔 Получать уведомления о новых записях\n' +
        '• ⏰ Получать напоминания за час до тренировки\n' +
        '• 📅 Получать ежедневное расписание на следующий день (в 20:00)\n\n' +
        'Используйте кнопки ниже для навигации.';
    
    await bot.sendMessage(chatId, welcomeText, {
        reply_markup: getTrainerReplyKeyboard()
    });
});

// Handle /start command
bot.onText(/\/start/, async (msg) => {
    if (!msg.from) {
        return;
    }
    
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const username = msg.from.username;
    const firstName = msg.from.first_name;
    const lastName = msg.from.last_name;

    // Check if user is the trainer (from env)
    const isTrainer = TRAINER_USER_ID !== undefined && userId === TRAINER_USER_ID;
    console.log(`[START] User ${userId} (${username || firstName || 'unknown'}) - TRAINER_USER_ID: ${TRAINER_USER_ID}, isTrainer: ${isTrainer}`);

    // Get or create user
    let user = db.getUser(userId);
    if (!user) {
        console.log(`[START] Creating new user ${userId} as ${isTrainer ? 'trainer' : 'client'}`);
        user = db.createUser(userId, username, firstName, lastName, isTrainer);
    } else {
        console.log(`[START] Existing user ${userId} - current role: ${user.is_trainer ? 'trainer' : 'client'}`);
        // Update role based on TRAINER_USER_ID
        if (isTrainer && !user.is_trainer) {
            // If user exists but should be trainer, update their role
            console.log(`[START] Updating user ${userId} to trainer role`);
            db.updateUserRole(userId, true);
            user = db.getUser(userId)!;
        } else if (!isTrainer && user.is_trainer) {
            // If TRAINER_USER_ID is removed and user was trainer, update to client
            console.log(`[START] TRAINER_USER_ID not set or doesn't match. Updating user ${userId} to client role`);
            db.updateUserRole(userId, false);
            user = db.getUser(userId)!;
        }
    }

    // Show appropriate menu with persistent keyboard
    const ctx: BotContext = {
        reply: (text: string, options?: any) => bot.sendMessage(chatId, text, options),
        editMessageText: async () => {} // Not used in /start
    };

    if (user.is_trainer) {
        const welcomeText = 
            '🐉 Здравствуйте, шифу. Это я - воин дракона, ваш личный помощник в организации тренерской деятельности.\n\n' +
            '📋 Что вы можете сделать:\n' +
            '• 📅 Установить рабочие часы (можно указать несколько интервалов)\n' +
            '• 🕐 Посмотреть свои рабочие часы\n' +
            '• 🍽️ Установить недоступное время (обед, перерывы)\n' +
            '• 📋 Посмотреть расписание с записанными клиентами\n' +
            '• 🔔 Получать уведомления о новых записях\n' +
            '• ⏰ Получать напоминания за час до тренировки\n' +
            '• 📅 Получать ежедневное расписание на следующий день (в 20:00)\n\n' +
            'Используйте кнопки ниже для навигации.';
        
        await bot.sendMessage(chatId, welcomeText, {
            reply_markup: getTrainerReplyKeyboard()
        });
    } else {
        const welcomeText = 
            '👋 Здравствуйте!\n\n' +
            'Я бот для записи на тренировки по боксу к тренеру Али.\n\n' +
            '📋 Что вы можете сделать:\n' +
            '• 📅 Посмотреть доступные слоты для записи\n' +
            '• 📋 Посмотреть свои записи\n' +
            '• ⏰ Получать напоминания за час до тренировки\n\n' +
            'Используйте кнопки ниже для навигации.';
        
        await bot.sendMessage(chatId, welcomeText, {
            reply_markup: getClientReplyKeyboard()
        });
    }
});

// Handle callback queries
bot.on('callback_query', async (query) => {
    if (!query.message || !('chat' in query.message)) {
        return;
    }

    const message = query.message;
    const chatId = message.chat.id;
    const userId = query.from.id;
    const data = query.data;

    if (!data) {
        await bot.answerCallbackQuery(query.id);
        return;
    }

    // Check if user is the trainer (from env) and update role if needed
    const isTrainer = TRAINER_USER_ID !== undefined && userId === TRAINER_USER_ID;
    console.log(`[CALLBACK] User ${userId} - TRAINER_USER_ID: ${TRAINER_USER_ID}, isTrainer: ${isTrainer}`);
    if (isTrainer) {
        const existingUser = db.getUser(userId);
        if (existingUser && !existingUser.is_trainer) {
            console.log(`[CALLBACK] Updating user ${userId} to trainer role`);
            db.updateUserRole(userId, true);
        }
    } else {
        const existingUser = db.getUser(userId);
        if (existingUser && existingUser.is_trainer) {
            console.log(`[CALLBACK] TRAINER_USER_ID not set or doesn't match. Updating user ${userId} to client role`);
            db.updateUserRole(userId, false);
        }
    }

    // Create context object for handlers
    const ctx: BotContext = {
        editMessageText: (text: string, options?: any) => bot.editMessageText(text, {
            chat_id: chatId,
            message_id: message.message_id,
            ...options
        }),
        reply: (text: string, options?: any) => bot.sendMessage(chatId, text, options)
    };

    const user = db.getUser(userId);
    
    if (!user) {
        // User doesn't exist, send start message
        await bot.sendMessage(chatId, 'Пожалуйста, используйте /start для начала.');
        await bot.answerCallbackQuery(query.id);
        return;
    }

    try {
        console.log(`[CALLBACK] User ${userId} - action: ${data}, is_trainer: ${user.is_trainer}`);
        if (data === 'set_working_hours') {
            if (!user.is_trainer) {
                console.log(`[CALLBACK] User ${userId} tried to set working hours but is not a trainer`);
                await ctx.editMessageText('Вы должны быть тренером, чтобы устанавливать рабочие часы.');
                return;
            }
            console.log(`[CALLBACK] Showing day selection for user ${userId}`);
            await showDaySelection(ctx);
        } else if (data === 'view_schedule') {
            if (!user.is_trainer) {
                await ctx.editMessageText('Вы должны быть тренером, чтобы просматривать расписание.');
                return;
            }
            await showTrainerSchedule(ctx, db, user.id);
        } else if (data === 'view_slots') {
            await showAvailableSlots(ctx, db);
        } else if (data.startsWith('select_date_')) {
            const dateKey = data.substring(12); // Remove "select_date_" prefix
            await showTimeSlotsForDate(ctx, db, dateKey);
        } else if (data === 'my_bookings') {
            await showClientBookings(ctx, db, user.id);
        } else if (data === 'day_all') {
            userContext[userId] = { allDays: true, settingUnavailable: false };
            await ctx.editMessageText(
                `Введите рабочие часы для всех дней в формате:\n` +
                `ЧЧ:ММ-ЧЧ:ММ или несколько интервалов через запятую\n\n` +
                `Пример: 09:00-17:00\n` +
                `Пример с несколькими интервалами: 09:00-13:00, 15:00-18:00`
            );
        } else if (data.startsWith('day_')) {
            const day = parseInt(data.split('_')[1]);
            userContext[userId] = { selectedDay: day, settingUnavailable: false };
            const dayNames = ['понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу', 'воскресенье'];
            await ctx.editMessageText(
                `Введите рабочие часы для ${dayNames[day]} в формате:\n` +
                `ЧЧ:ММ-ЧЧ:ММ или несколько интервалов через запятую\n\n` +
                `Пример: 09:00-17:00\n` +
                `Пример с несколькими интервалами: 09:00-13:00, 15:00-18:00`
            );
        } else if (data === 'unavailable_day_all') {
            userContext[userId] = { allDays: true, settingUnavailable: true };
            await ctx.editMessageText(
                `Введите недоступное время для всех дней в формате:\n` +
                `ЧЧ:ММ-ЧЧ:ММ или несколько интервалов через запятую\n\n` +
                `Пример: 13:00-14:00 (обед)\n` +
                `Пример с несколькими интервалами: 13:00-14:00, 16:00-16:30`
            );
        } else if (data.startsWith('unavailable_day_')) {
            const day = parseInt(data.split('_')[2]);
            userContext[userId] = { selectedDay: day, settingUnavailable: true };
            const dayNames = ['понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу', 'воскресенье'];
            await ctx.editMessageText(
                `Введите недоступное время для ${dayNames[day]} в формате:\n` +
                `ЧЧ:ММ-ЧЧ:ММ или несколько интервалов через запятую\n\n` +
                `Пример: 13:00-14:00 (обед)\n` +
                `Пример с несколькими интервалами: 13:00-14:00, 16:00-16:30`
            );
        } else if (data.startsWith('book_')) {
            const sessionData = data.substring(5); // Remove "book_" prefix
            await bookSession(ctx, db, user.id, sessionData, bot);
        } else if (data === 'back_to_trainer_menu') {
            const welcomeText = 
                '🐉 Здравствуйте, шифу. Это я - воин дракона, ваш личный помощник в организации тренерской деятельности.\n\n' +
                '📋 Что вы можете сделать:\n' +
                '• 📅 Установить рабочие часы (можно указать несколько интервалов)\n' +
                '• 🕐 Посмотреть свои рабочие часы\n' +
                '• 🍽️ Установить недоступное время (обед, перерывы)\n' +
                '• 📋 Посмотреть расписание с записанными клиентами\n' +
                '• 🔔 Получать уведомления о новых записях\n' +
                '• ⏰ Получать напоминания за час до тренировки\n' +
                '• 📅 Получать ежедневное расписание на следующий день (в 20:00)\n\n' +
                'Используйте кнопки ниже для навигации.';
            
            await bot.sendMessage(chatId, welcomeText, {
                reply_markup: getTrainerReplyKeyboard()
            });
        } else if (data === 'back_to_client_menu') {
            const welcomeText = 
                '👋 Здравствуйте!\n\n' +
                'Я бот для записи на тренировки по боксу к тренеру Али.\n\n' +
                '📋 Что вы можете сделать:\n' +
                '• 📅 Посмотреть доступные слоты для записи\n' +
                '• 📋 Посмотреть свои записи\n' +
                '• ⏰ Получать напоминания за час до тренировки\n\n' +
                'Используйте кнопки ниже для навигации.';
            
            await bot.sendMessage(chatId, welcomeText, {
                reply_markup: getClientReplyKeyboard()
            });
        }
        } catch (error) {
            console.error('Error handling callback:', error);
            try {
                await bot.answerCallbackQuery(query.id, { text: 'Произошла ошибка', show_alert: true });
            } catch (e) {
                console.error('Error answering callback:', e);
            }
        }

    // Answer callback query to remove loading state
    try {
        await bot.answerCallbackQuery(query.id);
    } catch (e) {
        // Ignore if already answered
    }
});

// Handle text messages (for working hours input and menu buttons)
bot.on('message', async (msg) => {
    // Skip if it's a command
    if (msg.text && msg.text.startsWith('/')) {
        return;
    }

    if (!msg.from) {
        return;
    }

    const userId = msg.from.id;
    const chatId = msg.chat.id;

    // Check if user is the trainer (from env) and update role if needed
    const isTrainer = TRAINER_USER_ID !== undefined && userId === TRAINER_USER_ID;
    console.log(`[MESSAGE] User ${userId} - TRAINER_USER_ID: ${TRAINER_USER_ID}, isTrainer: ${isTrainer}`);
    if (isTrainer) {
        const user = db.getUser(userId);
        if (user && !user.is_trainer) {
            console.log(`[MESSAGE] Updating user ${userId} to trainer role`);
            db.updateUserRole(userId, true);
        }
    } else {
        const user = db.getUser(userId);
        if (user && user.is_trainer) {
            console.log(`[MESSAGE] TRAINER_USER_ID not set or doesn't match. Updating user ${userId} to client role`);
            db.updateUserRole(userId, false);
        }
    }

    const user = db.getUser(userId);
    if (!user) {
        return;
    }

    // Handle menu button clicks from persistent keyboard
    const text = msg.text?.trim();
    console.log(`[MESSAGE] User ${userId} sent text: "${text}"`);
    if (text === '📅 Установить рабочие часы' || text === '📋 Посмотреть расписание' || 
        text === '📅 Посмотреть доступные слоты' || 
        text === '📋 Мои записи' || text === '🍽️ Установить недоступное время' ||
        text === '🕐 Мои рабочие часы') {
        
        const ctx: BotContext = {
            reply: (text: string, options?: any) => bot.sendMessage(chatId, text, options),
            editMessageText: async (text: string, options?: any) => bot.sendMessage(chatId, text, options)
        };

        if (text === '📅 Установить рабочие часы') {
            if (!user.is_trainer) {
                await bot.sendMessage(chatId, 'Вы должны быть тренером, чтобы устанавливать рабочие часы.', {
                    reply_markup: user.is_trainer ? getTrainerReplyKeyboard() : getClientReplyKeyboard()
                });
                return;
            }
            await showDaySelection(ctx);
        } else if (text === '📋 Посмотреть расписание') {
            if (!user.is_trainer) {
                await bot.sendMessage(chatId, 'Вы должны быть тренером, чтобы просматривать расписание.', {
                    reply_markup: user.is_trainer ? getTrainerReplyKeyboard() : getClientReplyKeyboard()
                });
                return;
            }
            await showTrainerSchedule(ctx, db, user.id);
        } else if (text === '🕐 Мои рабочие часы') {
            if (!user.is_trainer) {
                await bot.sendMessage(chatId, 'Вы должны быть тренером, чтобы просматривать рабочие часы.', {
                    reply_markup: user.is_trainer ? getTrainerReplyKeyboard() : getClientReplyKeyboard()
                });
                return;
            }
            await showTrainerWorkingHours(ctx, db, user.id);
        } else if (text === '📅 Посмотреть доступные слоты') {
            await showAvailableSlots(ctx, db);
            // Keyboard already visible, no need to send again
        } else if (text === '📋 Мои записи') {
            await showClientBookings(ctx, db, user.id);
            // Keyboard already visible, no need to send again
        } else if (text === '🍽️ Установить недоступное время') {
            if (!user.is_trainer) {
                await bot.sendMessage(chatId, 'Вы должны быть тренером, чтобы устанавливать недоступное время.', {
                    reply_markup: user.is_trainer ? getTrainerReplyKeyboard() : getClientReplyKeyboard()
                });
                return;
            }
            await showDaySelectionForUnavailable(ctx);
        }
        return;
    }

    // Check if user is in working hours or unavailable time input mode
    if (userContext[userId] && (userContext[userId].selectedDay !== undefined || userContext[userId].allDays)) {
        const user = db.getUser(userId);
        if (!user || !user.is_trainer) {
            delete userContext[userId];
            return;
        }

        try {
            const timeStr = msg.text?.trim();
            if (!timeStr) {
                throw new Error('Empty message');
            }

            // Parse multiple intervals separated by comma
            const intervals: Array<{start: string, end: string}> = [];
            const intervalStrings = timeStr.split(',').map(s => s.trim());
            
            for (const intervalStr of intervalStrings) {
                const [startStr, endStr] = intervalStr.split('-').map(s => s.trim());
                
                if (!startStr || !endStr) {
                    throw new Error('Invalid format');
                }

                // Validate time format
                const startMatch = startStr.match(/^(\d{1,2}):(\d{2})$/);
                const endMatch = endStr.match(/^(\d{1,2}):(\d{2})$/);
                
                if (!startMatch || !endMatch) {
                    throw new Error('Invalid time format');
                }

                intervals.push({ start: startStr, end: endStr });
            }

            if (intervals.length === 0) {
                throw new Error('No intervals provided');
            }

            const context = userContext[userId];
            const intervalsText = intervals.map(i => `${i.start}-${i.end}`).join(', ');
            
            if (context.settingUnavailable) {
                // Setting unavailable time
                console.log(`[MESSAGE] Setting unavailable time for user ${userId}: ${intervalsText}`);
                if (context.allDays) {
                    // Set for all days
                    console.log(`[MESSAGE] Setting unavailable time for all days`);
                    for (let day = 0; day < 7; day++) {
                        db.setUnavailableTime(user.id, day, intervals);
                    }
                    await bot.sendMessage(chatId, `✅ Недоступное время для всех дней установлено: ${intervalsText}`, {
                        reply_markup: getTrainerReplyKeyboard()
                    });
                } else if (context.selectedDay !== undefined) {
                    // Set for specific day
                    const dayNames = ['понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу', 'воскресенье'];
                    const dayName = dayNames[context.selectedDay];
                    console.log(`[MESSAGE] Setting unavailable time for ${dayName}`);
                    db.setUnavailableTime(user.id, context.selectedDay, intervals);
                    await bot.sendMessage(chatId, `✅ Недоступное время для ${dayName} установлено: ${intervalsText}`, {
                        reply_markup: getTrainerReplyKeyboard()
                    });
                }
            } else {
                // Setting working hours
                console.log(`[MESSAGE] Setting working hours for user ${userId}: ${intervalsText}`);
                if (context.allDays) {
                    // Set for all days
                    console.log(`[MESSAGE] Setting working hours for all days`);
                    for (let day = 0; day < 7; day++) {
                        db.setWorkingHours(user.id, day, intervals);
                    }
                    await bot.sendMessage(chatId, `✅ Рабочие часы для всех дней установлены: ${intervalsText}`, {
                        reply_markup: getTrainerReplyKeyboard()
                    });
                } else if (context.selectedDay !== undefined) {
                    // Set for specific day
                    const dayNames = ['понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу', 'воскресенье'];
                    const dayName = dayNames[context.selectedDay];
                    console.log(`[MESSAGE] Setting working hours for ${dayName}`);
                    db.setWorkingHours(user.id, context.selectedDay, intervals);
                    await bot.sendMessage(chatId, `✅ Рабочие часы для ${dayName} установлены: ${intervalsText}`, {
                        reply_markup: getTrainerReplyKeyboard()
                    });
                }
            }
            delete userContext[userId];
        } catch (error) {
            await bot.sendMessage(chatId, '❌ Неверный формат. Используйте формат ЧЧ:ММ-ЧЧ:ММ или несколько интервалов через запятую\nПример: 09:00-17:00\nПример: 09:00-13:00, 15:00-18:00', {
                reply_markup: user.is_trainer ? getTrainerReplyKeyboard() : getClientReplyKeyboard()
            });
        }
    }
});

// Schedule daily schedule notification (evening, 8 PM)
cron.schedule('0 20 * * *', () => {
    console.log('Sending daily schedules...');
    sendDailySchedule(bot, db);
});

// Schedule session reminders (every 5 minutes)
cron.schedule('*/5 * * * *', () => {
    sendSessionReminders(bot, db);
});

// Handle errors
bot.on('polling_error', (error) => {
    console.error('Polling error:', error);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('Shutting down...');
    db.close();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('Shutting down...');
    db.close();
    process.exit(0);
});

console.log('Bot is running...');

