
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const dataDirectory = path.join(__dirname, '..', 'data');

if (!fs.existsSync(dataDirectory)) {
    fs.mkdirSync(dataDirectory, { recursive: true });
}

const databasePath = path.join(dataDirectory, 'tracker.db');

const db = new DatabaseSync(databasePath);

db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS assets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        asset_tag TEXT NOT NULL UNIQUE,
        hostname TEXT NOT NULL,
        device_type TEXT NOT NULL,
        manufacturer TEXT,
        model TEXT,
        serial_number TEXT UNIQUE,
        operating_system TEXT,
        os_version TEXT,
        ip_address TEXT,
        assigned_user TEXT,
        department TEXT,
        location TEXT,
        purchase_date TEXT,
        warranty_expiry TEXT,
        status TEXT NOT NULL DEFAULT 'Active',
        notes TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS patches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patch_code TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        description TEXT,
        severity TEXT NOT NULL,
        release_date TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS asset_patches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        asset_id INTEGER NOT NULL,
        patch_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'Pending',
        installed_date TEXT,
        notes TEXT,
        FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
        FOREIGN KEY (patch_id) REFERENCES patches(id) ON DELETE CASCADE,
        UNIQUE(asset_id, patch_id)
    );

    CREATE TABLE IF NOT EXISTS backup_checks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        asset_id INTEGER NOT NULL,
        backup_date TEXT NOT NULL,
        status TEXT NOT NULL,
        verified_by TEXT,
        notes TEXT,
        FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS maintenance_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        asset_id INTEGER NOT NULL,
        maintenance_date TEXT NOT NULL,
        maintenance_type TEXT NOT NULL,
        description TEXT NOT NULL,
        technician TEXT,
        status TEXT DEFAULT 'Completed',
        FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id INTEGER,
        description TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'Administrator',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_assets_hostname
        ON assets(hostname);

    CREATE INDEX IF NOT EXISTS idx_assets_department
        ON assets(department);

    CREATE INDEX IF NOT EXISTS idx_asset_patches_status
        ON asset_patches(status);

    CREATE INDEX IF NOT EXISTS idx_backup_checks_date
        ON backup_checks(backup_date);

    CREATE INDEX IF NOT EXISTS idx_users_username
        ON users(username);
`);

module.exports = db;
