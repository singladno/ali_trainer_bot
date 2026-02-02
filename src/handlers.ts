/** Message and callback handlers for the bot. */
import TelegramBot from 'node-telegram-bot-api';
import { DatabaseManager } from './database';
import { BotContext, User } from './types';

// Persistent reply keyboards (always visible at bottom)
export function getTrainerReplyKeyboard() {
    return {
        keyboard: [
            [{ text: '📅 Установить рабочие часы' }, { text: '📋 Посмотреть расписание' }],
            [{ text: '🕐 Мои рабочие часы' }, { text: '🍽️ Установить недоступное время' }]
        ],
        resize_keyboard: true,
        persistent: true
    };
}

export function getClientReplyKeyboard() {
    return {
        keyboard: [
            [{ text: '📅 Посмотреть доступные слоты' }, { text: '📋 Мои записи' }]
        ],
        resize_keyboard: true,
        persistent: true
    };
}

export function showTrainerMenu(ctx: BotContext): Promise<any> {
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
    
    return ctx.reply(welcomeText, { 
        reply_markup: getTrainerReplyKeyboard()
    });
}

export function showClientMenu(ctx: BotContext): Promise<any> {
    const welcomeText = 
        '👋 Здравствуйте!\n\n' +
        'Я бот для записи на тренировки по боксу к тренеру Али.\n\n' +
        '📋 Что вы можете сделать:\n' +
        '• 📅 Посмотреть доступные слоты для записи\n' +
        '• 📋 Посмотреть свои записи\n' +
        '• ⏰ Получать напоминания за час до тренировки\n\n' +
        'Используйте кнопки ниже для навигации.';
    
    return ctx.reply(welcomeText, { 
        reply_markup: getClientReplyKeyboard()
    });
}

export function showDaySelection(ctx: BotContext): Promise<any> {
    const days = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
    const buttons = days.map((day, i) => 
        [{ text: day, callback_data: `day_${i}` }]
    );
    buttons.push([{ text: '📅 Все дни', callback_data: 'day_all' }]);
    buttons.push([{ text: '🔙 Назад', callback_data: 'back_to_trainer_menu' }]);

    const keyboard = { inline_keyboard: buttons };
    return ctx.editMessageText('Выберите день для установки рабочих часов:', { reply_markup: keyboard });
}

export function showDaySelectionForUnavailable(ctx: BotContext): Promise<any> {
    const days = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
    const buttons = days.map((day, i) => 
        [{ text: day, callback_data: `unavailable_day_${i}` }]
    );
    buttons.push([{ text: '📅 Все дни', callback_data: 'unavailable_day_all' }]);
    buttons.push([{ text: '🔙 Назад', callback_data: 'back_to_trainer_menu' }]);

    const keyboard = { inline_keyboard: buttons };
    return ctx.editMessageText('Выберите день для установки недоступного времени (обед, перерывы):', { reply_markup: keyboard });
}


export function showTrainerSchedule(ctx: BotContext, db: DatabaseManager, userId: number): Promise<any> {
    const sessions = db.getUpcomingSessions(userId, true);

    if (sessions.length === 0) {
        return ctx.editMessageText('📋 Ваше расписание\n\nНет предстоящих сессий.');
    }

    let text = '📋 Ваше расписание\n\n';
    sessions.forEach(session => {
        const client = db.getUserById(session.client_id);
        if (!client) return;
        const clientName = client.first_name || client.username || `Клиент ${client.telegram_id}`;
        const sessionTime = new Date(session.session_datetime).toLocaleString('ru-RU', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
        text += `📅 ${sessionTime}\n👤 Клиент: ${clientName}\n\n`;
    });

    return ctx.editMessageText(text);
}

export function showTrainerWorkingHours(ctx: BotContext, db: DatabaseManager, userId: number): Promise<any> {
    const workingHours = db.getWorkingHours(userId);
    const unavailableTimes = db.getUnavailableTimes(userId);

    if (workingHours.length === 0) {
        return ctx.editMessageText('🕐 Ваши рабочие часы\n\nРабочие часы не установлены.');
    }

    const days = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
    let text = '🕐 Ваши рабочие часы\n\n';

    // Helper function to parse time string to minutes
    const timeToMinutes = (timeStr: string): number => {
        const [hours, minutes] = timeStr.split(':').map(Number);
        return hours * 60 + minutes;
    };

    // Helper function to format minutes to time string
    const minutesToTime = (minutes: number): string => {
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    };

    // Helper function to subtract unavailable intervals from working hours
    const subtractUnavailable = (workingIntervals: Array<{start: string, end: string}>, unavailableIntervals: Array<{start: string, end: string}>): Array<{start: string, end: string}> => {
        if (unavailableIntervals.length === 0) {
            return workingIntervals;
        }

        const result: Array<{start: string, end: string}> = [];

        for (const working of workingIntervals) {
            const workStart = timeToMinutes(working.start);
            const workEnd = timeToMinutes(working.end);
            
            // Collect all unavailable periods that overlap with this working interval
            const overlappingUnavailable: Array<{start: number, end: number}> = [];
            for (const unavailable of unavailableIntervals) {
                const unavStart = timeToMinutes(unavailable.start);
                const unavEnd = timeToMinutes(unavailable.end);
                
                // Check if unavailable period overlaps with working hours
                if (unavStart < workEnd && unavEnd > workStart) {
                    overlappingUnavailable.push({
                        start: Math.max(unavStart, workStart),
                        end: Math.min(unavEnd, workEnd)
                    });
                }
            }

            // Sort unavailable periods by start time
            overlappingUnavailable.sort((a, b) => a.start - b.start);

            // Build available intervals by subtracting unavailable periods
            let currentStart = workStart;
            for (const unav of overlappingUnavailable) {
                if (currentStart < unav.start) {
                    // Add available interval before unavailable period
                    result.push({
                        start: minutesToTime(currentStart),
                        end: minutesToTime(unav.start)
                    });
                }
                currentStart = Math.max(currentStart, unav.end);
            }
            
            // Add remaining available interval after last unavailable period
            if (currentStart < workEnd) {
                result.push({
                    start: minutesToTime(currentStart),
                    end: minutesToTime(workEnd)
                });
            }
        }

        return result;
    };

    // Group working hours by day
    const hoursByDay: Record<number, Array<{start: string, end: string}>> = {};
    workingHours.forEach(wh => {
        if (!hoursByDay[wh.day_of_week]) {
            hoursByDay[wh.day_of_week] = [];
        }
        hoursByDay[wh.day_of_week].push({ start: wh.start_time, end: wh.end_time });
    });

    // Group unavailable times by day
    const unavailableByDay: Record<number, Array<{start: string, end: string}>> = {};
    unavailableTimes.forEach(ut => {
        if (!unavailableByDay[ut.day_of_week]) {
            unavailableByDay[ut.day_of_week] = [];
        }
        unavailableByDay[ut.day_of_week].push({ start: ut.start_time, end: ut.end_time });
    });

    // Display available intervals for each day (working hours minus unavailable times)
    for (let day = 0; day < 7; day++) {
        if (hoursByDay[day]) {
            const availableIntervals = subtractUnavailable(
                hoursByDay[day],
                unavailableByDay[day] || []
            );
            
            if (availableIntervals.length > 0) {
                const intervalsStr = availableIntervals.map(interval => `${interval.start}-${interval.end}`).join(', ');
                text += `📅 ${days[day]}: ${intervalsStr}\n\n`;
            }
        }
    }

    return ctx.editMessageText(text);
}

// Helper function to generate available slots for a trainer
function generateAvailableSlots(trainer: User, db: DatabaseManager, targetDate?: Date): Array<{ datetime: Date; trainer: User }> {
    const workingHoursList = db.getWorkingHours(trainer.id);
    const unavailableTimes = db.getUnavailableTimes(trainer.id);
    const now = new Date();
    const availableSlots: Array<{ datetime: Date; trainer: User }> = [];

    const daysToCheck = targetDate ? 1 : 7;
    const startOffset = targetDate ? 
        Math.floor((targetDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : 0;

    for (let dayOffset = startOffset; dayOffset < startOffset + daysToCheck; dayOffset++) {
        const checkDate = new Date(now);
        checkDate.setDate(checkDate.getDate() + dayOffset);
        checkDate.setHours(0, 0, 0, 0);
        const dayOfWeek = checkDate.getDay() === 0 ? 6 : checkDate.getDay() - 1; // Convert to Monday=0 format

        // Find all working hours intervals for this day
        const dayWorkingHours = workingHoursList.filter(wh => wh.day_of_week === dayOfWeek);
        if (dayWorkingHours.length === 0) continue;

        // Find unavailable times for this day
        const dayUnavailableTimes = unavailableTimes.filter(ut => ut.day_of_week === dayOfWeek);

        // Process each working hours interval
        for (const workingHours of dayWorkingHours) {
            // Parse times
            const [startHour, startMin] = workingHours.start_time.split(':').map(Number);
            const [endHour, endMin] = workingHours.end_time.split(':').map(Number);

            const startDatetime = new Date(checkDate);
            startDatetime.setHours(startHour, startMin, 0, 0);
            const endDatetime = new Date(checkDate);
            endDatetime.setHours(endHour, endMin, 0, 0);

            // Generate 1-hour slots
            let currentSlot = new Date(startDatetime);
            while (currentSlot < endDatetime) {
                // Check if slot is in the future
                if (currentSlot > now) {
                    // Check if slot is in unavailable time
                    const isUnavailable = dayUnavailableTimes.some(ut => {
                        const [utStartHour, utStartMin] = ut.start_time.split(':').map(Number);
                        const [utEndHour, utEndMin] = ut.end_time.split(':').map(Number);
                        const utStart = new Date(checkDate);
                        utStart.setHours(utStartHour, utStartMin, 0, 0);
                        const utEnd = new Date(checkDate);
                        utEnd.setHours(utEndHour, utEndMin, 0, 0);
                        return currentSlot >= utStart && currentSlot < utEnd;
                    });

                    if (!isUnavailable) {
                        // Check if slot is already booked
                        const existing = db.checkSessionExists(trainer.id, currentSlot.toISOString());
                        if (!existing) {
                            availableSlots.push({
                                datetime: new Date(currentSlot),
                                trainer: trainer
                            });
                        }
                    }
                }
                currentSlot.setHours(currentSlot.getHours() + 1);
            }
        }
    }

    return availableSlots;
}

export function showAvailableSlots(ctx: BotContext, db: DatabaseManager): Promise<any> {
    const trainers = db.getTrainers();

    if (trainers.length === 0) {
        return ctx.editMessageText('В данный момент нет доступных тренеров.');
    }

    // For simplicity, show slots for the first trainer
    const trainer = trainers[0];
    const workingHoursList = db.getWorkingHours(trainer.id);

    if (workingHoursList.length === 0) {
        return ctx.editMessageText('Тренеры еще не установили рабочие часы.');
    }

    // Generate available slots for next 14 days and group by date
    const now = new Date();
    const slotsByDate: Record<string, Array<{ datetime: Date; trainer: User }>> = {};

    for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
        const checkDate = new Date(now);
        checkDate.setDate(checkDate.getDate() + dayOffset);
        checkDate.setHours(0, 0, 0, 0);
        
        const dateKey = checkDate.toISOString().split('T')[0]; // YYYY-MM-DD
        const slots = generateAvailableSlots(trainer, db, checkDate);
        
        if (slots.length > 0) {
            slotsByDate[dateKey] = slots;
        }
    }

    if (Object.keys(slotsByDate).length === 0) {
        return ctx.editMessageText('В данный момент нет доступных слотов.');
    }

    // Show date selection
    const dateNames: string[] = [];
    const buttons: any[] = [];
    
    Object.keys(slotsByDate).sort().forEach((dateKey, index) => {
        const date = new Date(dateKey + 'T00:00:00');
        const slotsCount = slotsByDate[dateKey].length;
        
        // Format date nicely
        const dayName = date.toLocaleDateString('ru-RU', { weekday: 'short' });
        const dateStr = date.toLocaleDateString('ru-RU', { 
            day: 'numeric', 
            month: 'long' 
        });
        
        const isToday = dateKey === now.toISOString().split('T')[0];
        const isTomorrow = dateKey === new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        
        let displayText = '';
        if (isToday) {
            displayText = `Сегодня, ${dateStr} (${slotsCount} слотов)`;
        } else if (isTomorrow) {
            displayText = `Завтра, ${dateStr} (${slotsCount} слотов)`;
        } else {
            displayText = `${dayName}, ${dateStr} (${slotsCount} слотов)`;
        }
        
        buttons.push([{
            text: displayText,
            callback_data: `select_date_${dateKey}`
        }]);
    });

    buttons.push([{ text: '🔙 Назад', callback_data: 'back_to_client_menu' }]);

    const text = 'Выберите дату для записи:\n\nДоступны слоты на ближайшие 14 дней.';
    const keyboard = { inline_keyboard: buttons };
    return ctx.editMessageText(text, { reply_markup: keyboard });
}

export function showTimeSlotsForDate(ctx: BotContext, db: DatabaseManager, dateKey: string): Promise<any> {
    const trainers = db.getTrainers();
    if (trainers.length === 0) {
        return ctx.editMessageText('В данный момент нет доступных тренеров.');
    }

    const trainer = trainers[0];
    const targetDate = new Date(dateKey + 'T00:00:00');
    const slots = generateAvailableSlots(trainer, db, targetDate);

    if (slots.length === 0) {
        const dateStr = targetDate.toLocaleDateString('ru-RU', { 
            day: 'numeric', 
            month: 'long',
            weekday: 'long'
        });
        return ctx.editMessageText(`На ${dateStr} нет доступных слотов.`, {
            reply_markup: {
                inline_keyboard: [[{ text: '🔙 Назад к выбору даты', callback_data: 'view_slots' }]]
            }
        });
    }

    // Format date nicely
    const dateStr = targetDate.toLocaleDateString('ru-RU', { 
        day: 'numeric', 
        month: 'long',
        weekday: 'long'
    });

    // Group slots by time and create buttons (2 columns for better UX)
    const buttons: any[] = [];
    const timeButtons: any[] = [];
    
    slots.forEach((slot, index) => {
        const timeStr = slot.datetime.toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit'
        });
        
        if (index % 2 === 0) {
            // Start new row
            timeButtons.push([{
                text: timeStr,
                callback_data: `book_${slot.datetime.getTime()}_${slot.trainer.id}`
            }]);
        } else {
            // Add to existing row
            timeButtons[timeButtons.length - 1].push({
                text: timeStr,
                callback_data: `book_${slot.datetime.getTime()}_${slot.trainer.id}`
            });
        }
    });

    buttons.push(...timeButtons);
    buttons.push([{ text: '🔙 Назад к выбору даты', callback_data: 'view_slots' }]);

    const text = `${dateStr}\n\nВыберите время для записи:`;
    const keyboard = { inline_keyboard: buttons };
    return ctx.editMessageText(text, { reply_markup: keyboard });
}

export function showClientBookings(ctx: BotContext, db: DatabaseManager, userId: number): Promise<any> {
    const sessions = db.getUpcomingSessions(userId, false);

    if (sessions.length === 0) {
        return ctx.editMessageText('📋 Мои записи\n\nНет предстоящих сессий.');
    }

    let text = '📋 Мои записи\n\n';
    sessions.forEach(session => {
        const trainer = db.getUserById(session.trainer_id);
        if (!trainer) return;
        const trainerName = trainer.first_name || trainer.username || `Тренер ${trainer.telegram_id}`;
        const sessionTime = new Date(session.session_datetime).toLocaleString('ru-RU', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
        text += `📅 ${sessionTime}\n👨‍🏫 Тренер: ${trainerName}\n\n`;
    });

    return ctx.editMessageText(text);
}

export async function bookSession(
    ctx: BotContext,
    db: DatabaseManager,
    userId: number,
    sessionData: string,
    bot: TelegramBot
): Promise<any> {
    // Parse session data (timestamp_trainerId)
    const parts = sessionData.split('_');
    if (parts.length !== 2) {
        return ctx.editMessageText('Неверные данные сессии.');
    }

    const slotDatetime = new Date(parseInt(parts[0]));
    const trainerId = parseInt(parts[1]);

    // Check if slot is still available
    const existing = db.checkSessionExists(trainerId, slotDatetime.toISOString());
    if (existing) {
        return ctx.editMessageText('Этот слот больше не доступен.');
    }

    // Create session
    db.createSession(trainerId, userId, slotDatetime.toISOString());

    // Notify trainer
    const trainer = db.getUserById(trainerId);
    const client = db.getUserById(userId);
    if (!trainer || !client) {
        return ctx.editMessageText('Ошибка: Пользователь не найден.');
    }

    const sessionTime = slotDatetime.toLocaleString('ru-RU', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    });
    const clientName = client.first_name || client.username || `Клиент ${client.telegram_id}`;

    try {
        await bot.sendMessage(
            trainer.telegram_id,
            `🔔 Новая запись!\n\n📅 ${sessionTime}\n👤 Клиент: ${clientName}`
        );
    } catch (error) {
        console.error('Error notifying trainer:', error);
    }

    return ctx.editMessageText(`✅ Сессия успешно забронирована!\n\n📅 ${sessionTime}`);
}

