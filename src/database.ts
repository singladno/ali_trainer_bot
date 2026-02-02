/** Database models and setup for the training scheduler bot. */
import Database from 'better-sqlite3';
import { User, WorkingHours, Session, UnavailableTime } from './types';

export class DatabaseManager {
    private db: Database.Database;

    constructor(dbPath: string = 'training_scheduler.db') {
        this.db = new Database(dbPath);
        this.initTables();
    }

    private initTables(): void {
        // Users table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                telegram_id INTEGER UNIQUE NOT NULL,
                username TEXT,
                first_name TEXT,
                last_name TEXT,
                is_trainer INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Working hours table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS working_hours (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                trainer_id INTEGER NOT NULL,
                day_of_week INTEGER NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (trainer_id) REFERENCES users(id) ON DELETE CASCADE
            )
        `);

        // Unavailable times table (for lunch breaks, etc.)
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS unavailable_times (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                trainer_id INTEGER NOT NULL,
                day_of_week INTEGER NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (trainer_id) REFERENCES users(id) ON DELETE CASCADE
            )
        `);

        // Sessions table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                trainer_id INTEGER NOT NULL,
                client_id INTEGER NOT NULL,
                session_datetime DATETIME NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                reminder_sent INTEGER DEFAULT 0,
                FOREIGN KEY (trainer_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE CASCADE
            )
        `);

        // Create indexes for better performance
        this.db.exec(`
            CREATE INDEX IF NOT EXISTS idx_sessions_trainer_datetime 
            ON sessions(trainer_id, session_datetime);
            
            CREATE INDEX IF NOT EXISTS idx_sessions_client_datetime 
            ON sessions(client_id, session_datetime);
            
            CREATE INDEX IF NOT EXISTS idx_working_hours_trainer_day 
            ON working_hours(trainer_id, day_of_week);
            
            CREATE INDEX IF NOT EXISTS idx_unavailable_times_trainer_day 
            ON unavailable_times(trainer_id, day_of_week);
        `);
    }

    getUser(telegramId: number): User | undefined {
        const stmt = this.db.prepare('SELECT * FROM users WHERE telegram_id = ?');
        return stmt.get(telegramId) as User | undefined;
    }

    getUserById(internalId: number): User | undefined {
        const stmt = this.db.prepare('SELECT * FROM users WHERE id = ?');
        return stmt.get(internalId) as User | undefined;
    }

    createUser(telegramId: number, username: string | undefined, firstName: string | undefined, lastName: string | undefined, isTrainer: boolean = false): User {
        console.log(`[DB] createUser - telegramId: ${telegramId}, username: ${username}, isTrainer: ${isTrainer}`);
        const stmt = this.db.prepare(`
            INSERT INTO users (telegram_id, username, first_name, last_name, is_trainer)
            VALUES (?, ?, ?, ?, ?)
        `);
        stmt.run(telegramId, username || null, firstName || null, lastName || null, isTrainer ? 1 : 0);
        const user = this.getUser(telegramId);
        if (!user) {
            throw new Error('Failed to create user');
        }
        console.log(`[DB] User created with id: ${user.id}`);
        return user;
    }

    updateUserRole(telegramId: number, isTrainer: boolean): void {
        console.log(`[DB] updateUserRole - telegramId: ${telegramId}, isTrainer: ${isTrainer}`);
        const stmt = this.db.prepare('UPDATE users SET is_trainer = ? WHERE telegram_id = ?');
        const result = stmt.run(isTrainer ? 1 : 0, telegramId);
        console.log(`[DB] Updated ${result.changes} user(s)`);
    }

    setWorkingHours(trainerId: number, dayOfWeek: number, intervals: Array<{start: string, end: string}>): void {
        console.log(`[DB] setWorkingHours - trainerId: ${trainerId}, day: ${dayOfWeek}, intervals: ${JSON.stringify(intervals)}`);
        // Delete existing working hours for this day
        const deleteStmt = this.db.prepare(`
            DELETE FROM working_hours 
            WHERE trainer_id = ? AND day_of_week = ?
        `);
        deleteStmt.run(trainerId, dayOfWeek);

        // Delete unavailable times for this day (working hours override unavailable times)
        // This ensures that when working hours are set, they take precedence over unavailable times
        const deleteUnavailableStmt = this.db.prepare(`
            DELETE FROM unavailable_times 
            WHERE trainer_id = ? AND day_of_week = ?
        `);
        const unavailableDeleted = deleteUnavailableStmt.run(trainerId, dayOfWeek);
        if (unavailableDeleted.changes > 0) {
            console.log(`[DB] Deleted ${unavailableDeleted.changes} unavailable time entries for day ${dayOfWeek}`);
        }

        // Insert new working hours for each interval
        const insertStmt = this.db.prepare(`
            INSERT INTO working_hours (trainer_id, day_of_week, start_time, end_time)
            VALUES (?, ?, ?, ?)
        `);
        for (const interval of intervals) {
            insertStmt.run(trainerId, dayOfWeek, interval.start, interval.end);
        }
        console.log(`[DB] Inserted ${intervals.length} working hour intervals`);
    }

    getUnavailableTimes(trainerId: number): UnavailableTime[] {
        const stmt = this.db.prepare('SELECT * FROM unavailable_times WHERE trainer_id = ?');
        return stmt.all(trainerId) as UnavailableTime[];
    }

    setUnavailableTime(trainerId: number, dayOfWeek: number, intervals: Array<{start: string, end: string}>): void {
        console.log(`[DB] setUnavailableTime - trainerId: ${trainerId}, day: ${dayOfWeek}, intervals: ${JSON.stringify(intervals)}`);
        // Delete existing unavailable times for this day
        const deleteStmt = this.db.prepare(`
            DELETE FROM unavailable_times 
            WHERE trainer_id = ? AND day_of_week = ?
        `);
        deleteStmt.run(trainerId, dayOfWeek);

        // Insert new unavailable times for each interval
        const insertStmt = this.db.prepare(`
            INSERT INTO unavailable_times (trainer_id, day_of_week, start_time, end_time)
            VALUES (?, ?, ?, ?)
        `);
        for (const interval of intervals) {
            insertStmt.run(trainerId, dayOfWeek, interval.start, interval.end);
        }
        console.log(`[DB] Inserted ${intervals.length} unavailable time intervals`);
    }

    deleteUnavailableTimes(trainerId: number, dayOfWeek: number): void {
        const deleteStmt = this.db.prepare(`
            DELETE FROM unavailable_times 
            WHERE trainer_id = ? AND day_of_week = ?
        `);
        deleteStmt.run(trainerId, dayOfWeek);
    }

    getWorkingHours(trainerId: number): WorkingHours[] {
        const stmt = this.db.prepare('SELECT * FROM working_hours WHERE trainer_id = ?');
        return stmt.all(trainerId) as WorkingHours[];
    }

    getTrainers(): User[] {
        const stmt = this.db.prepare('SELECT * FROM users WHERE is_trainer = 1');
        return stmt.all() as User[];
    }

    getUpcomingSessions(userId: number, isTrainer: boolean): Session[] {
        const now = new Date().toISOString();
        const column = isTrainer ? 'trainer_id' : 'client_id';
        const stmt = this.db.prepare(`
            SELECT * FROM sessions 
            WHERE ${column} = ? AND session_datetime >= ?
            ORDER BY session_datetime ASC
        `);
        return stmt.all(userId, now) as Session[];
    }

    createSession(trainerId: number, clientId: number, sessionDatetime: string): number {
        const stmt = this.db.prepare(`
            INSERT INTO sessions (trainer_id, client_id, session_datetime)
            VALUES (?, ?, ?)
        `);
        const result = stmt.run(trainerId, clientId, sessionDatetime);
        return Number(result.lastInsertRowid);
    }

    checkSessionExists(trainerId: number, sessionDatetime: string): Session | undefined {
        const stmt = this.db.prepare(`
            SELECT * FROM sessions 
            WHERE trainer_id = ? AND session_datetime = ?
        `);
        return stmt.get(trainerId, sessionDatetime) as Session | undefined;
    }

    getSessionsForDate(trainerId: number, date: Date): Session[] {
        const startOfDay = new Date(date);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(date);
        endOfDay.setHours(23, 59, 59, 999);

        const stmt = this.db.prepare(`
            SELECT * FROM sessions 
            WHERE trainer_id = ? 
            AND session_datetime >= ? 
            AND session_datetime <= ?
            ORDER BY session_datetime ASC
        `);
        return stmt.all(trainerId, startOfDay.toISOString(), endOfDay.toISOString()) as Session[];
    }

    getSessionsNeedingReminder(): Session[] {
        const now = new Date();
        const reminderTimeStart = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour from now
        const reminderTimeEnd = new Date(reminderTimeStart.getTime() + 5 * 60 * 1000); // 5 minute window

        const stmt = this.db.prepare(`
            SELECT * FROM sessions 
            WHERE session_datetime >= ? 
            AND session_datetime <= ?
            AND reminder_sent = 0
        `);
        return stmt.all(reminderTimeStart.toISOString(), reminderTimeEnd.toISOString()) as Session[];
    }

    markReminderSent(sessionId: number): void {
        const stmt = this.db.prepare('UPDATE sessions SET reminder_sent = 1 WHERE id = ?');
        stmt.run(sessionId);
    }

    close(): void {
        this.db.close();
    }
}

