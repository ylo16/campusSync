const mysql = require('mysql2/promise');

// dateStrings keeps DATE/TIME/DATETIME values as plain strings so the API never
// shifts a due date because of server time zone differences.
const config = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'cs',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'campussync',
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
};

// On Cloud Run, Cloud SQL is reached through a unix socket instead of host/port.
if (process.env.DB_SOCKET_PATH) {
  config.socketPath = process.env.DB_SOCKET_PATH;
  delete config.host;
  delete config.port;
}

// Hosted MySQL services (such as TiDB Cloud's free tier) require TLS.
if (process.env.DB_SSL === 'true') {
  config.ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: true };
}

const pool = mysql.createPool(config);

module.exports = pool;
