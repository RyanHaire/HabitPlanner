const { DatabaseSync } = require('node:sqlite');

const dataKeys = new Set([
  'habit-plan.habits',
  'habit-plan.project',
  'habit-plan.projects',
  'habit-plan.timer',
]);
const migrationKey = 'legacy-import-complete';

function openDatabase(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS app_data (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    ) STRICT;
  `);

  const read = db.prepare('SELECT value FROM app_data WHERE key = ?');
  const insert = db.prepare('INSERT OR IGNORE INTO app_data (key, value) VALUES (?, ?)');
  const upsert = db.prepare(`
    INSERT INTO app_data (key, value) VALUES (?, ?)
    ON CONFLICT (key) DO UPDATE SET value = excluded.value
  `);

  function requireDataKey(key) {
    if (!dataKeys.has(key)) throw new Error('Unknown storage key');
  }

  return {
    needsImport() {
      return !read.get(migrationKey);
    },
    importLegacy(entries) {
      db.exec('BEGIN IMMEDIATE');
      try {
        if (!read.get(migrationKey)) {
          for (const key of dataKeys) {
            const value = entries[key];
            if (typeof value === 'string') insert.run(key, value);
          }
          insert.run(migrationKey, 'true');
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    getItem(key) {
      requireDataKey(key);
      return read.get(key)?.value ?? null;
    },
    setItem(key, value) {
      requireDataKey(key);
      if (typeof value !== 'string') throw new Error('Storage value must be a string');
      upsert.run(key, value);
    },
    close() {
      db.close();
    },
  };
}

module.exports = { openDatabase };
