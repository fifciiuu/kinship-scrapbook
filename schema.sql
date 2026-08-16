PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    display_name TEXT DEFAULT 'Scrapbook Owner',
    bio TEXT DEFAULT 'Capturing memory snapshots',
    avatar_data TEXT,
    current_streak INTEGER DEFAULT 1,
    max_streak INTEGER DEFAULT 1,
    last_login_date TEXT,
    streak_restores_left INTEGER DEFAULT 3,
    last_restore_reset_month INTEGER,
    streak_color_pref TEXT DEFAULT 'purple',
    streak_needs_restore INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    target_id TEXT NOT NULL,
    source_id TEXT,
    score REAL NOT NULL,
    rater_name TEXT,
    rater_message TEXT,
    comm_score REAL,
    trust_score REAL,
    support_score REAL,
    values_score REAL,
    enjoy_score REAL,
    quiz_data TEXT,
    ip_address TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (target_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS roster (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id TEXT NOT NULL,
    album_index INTEGER DEFAULT 1,
    name TEXT NOT NULL,
    score REAL NOT NULL,
    message TEXT,
    image_data TEXT,
    comm_score REAL,
    trust_score REAL,
    support_score REAL,
    values_score REAL,
    enjoy_score REAL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS albums (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id TEXT NOT NULL,
    album_index INTEGER NOT NULL,
    album_name TEXT NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES users(user_id) ON DELETE CASCADE,
    UNIQUE(owner_id, album_index)
);

CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    link TEXT NOT NULL,
    is_read INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_roster_owner_album ON roster(owner_id, album_index);
CREATE INDEX IF NOT EXISTS idx_ratings_target_ip ON ratings(target_id, ip_address);
CREATE INDEX IF NOT EXISTS idx_ratings_target_created ON ratings(target_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_albums_owner_index ON albums(owner_id, album_index);