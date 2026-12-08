const pool = require('./db');

const statements = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX (token_hash),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS courses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(255) NOT NULL,
    instructor VARCHAR(255) NULL,
    days VARCHAR(40) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    type ENUM('practice','game','work','club') NOT NULL,
    event_date DATE NULL,
    weekly_days VARCHAR(40) NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    course_id INT NULL,
    title VARCHAR(255) NOT NULL,
    due_date DATETIME NOT NULL,
    priority ENUM('high','medium','low') NOT NULL DEFAULT 'medium',
    estimated_hours DECIMAL(4,1) NULL,
    completed TINYINT(1) NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL
  )`,
];

// Columns added after the first release. CREATE TABLE IF NOT EXISTS will not add them to
// an existing table, and MySQL 8 has no ADD COLUMN IF NOT EXISTS, so check first.
const migrations = [
  ['assignments', 'kind', "ENUM('assignment','exam','quiz','project') NOT NULL DEFAULT 'assignment'"],
  ['users', 'reminders_enabled', 'TINYINT(1) NOT NULL DEFAULT 1'],
  ['users', 'reminder_hours', 'INT NOT NULL DEFAULT 24'],
  ['users', 'exam_reminder_hours', 'INT NOT NULL DEFAULT 72'],
];

async function addMissingColumns() {
  for (const [table, column, definition] of migrations) {
    // eslint-disable-next-line no-await-in-loop
    const [rows] = await pool.query(
      'SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?',
      [table, column],
    );
    if (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }
}

// The database container may still be starting, so retry for a while.
async function initSchema(retries = 20, delayMs = 3000) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      for (const sql of statements) {
        // eslint-disable-next-line no-await-in-loop
        await pool.query(sql);
      }
      await addMissingColumns();
      console.log('Database schema ready');
      return;
    } catch (err) {
      console.error(`Schema init attempt ${attempt}/${retries} failed: ${err.message}`);
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  console.error('Giving up on schema initialization; API will report db: down');
}

module.exports = { initSchema };
