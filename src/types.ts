/** Type definitions for the application. */

export interface User {
    id: number;
    telegram_id: number;
    username: string | null;
    first_name: string | null;
    last_name: string | null;
    is_trainer: number; // SQLite stores as 0/1
    created_at: string;
}

export interface WorkingHours {
    id: number;
    trainer_id: number;
    day_of_week: number; // 0=Monday, 6=Sunday
    start_time: string; // HH:MM format
    end_time: string; // HH:MM format
    created_at: string;
}

export interface UnavailableTime {
    id: number;
    trainer_id: number;
    day_of_week: number; // 0=Monday, 6=Sunday
    start_time: string; // HH:MM format
    end_time: string; // HH:MM format
    created_at: string;
}

export interface Session {
    id: number;
    trainer_id: number;
    client_id: number;
    session_datetime: string; // ISO string
    created_at: string;
    reminder_sent: number; // SQLite stores as 0/1
}

export interface BotContext {
    editMessageText: (text: string, options?: any) => Promise<any>;
    reply: (text: string, options?: any) => Promise<any>;
}

