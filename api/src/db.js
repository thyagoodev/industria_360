const path = require('path');
const mysql = require('mysql2/promise');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const config = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORTA || 3306),
  user: process.env.DB_USUARIO || 'root',
  password: process.env.DB_SENHA || '',
  database: process.env.DB_NOME || 'industria360',
};

/**
 * Pool de conexões com o MySQL.
 * - timezone 'Z': datas/horas são gravadas em UTC (o site envia ISO 8601).
 * - dateStrings: DATE/DATETIME voltam como texto, sem conversão de fuso.
 * - decimalNumbers: DECIMAL volta como número (e não como texto).
 */
const pool = mysql.createPool({
  ...config,
  charset: 'utf8mb4',
  timezone: 'Z',
  dateStrings: true,
  decimalNumbers: true,
  connectionLimit: 10,
});

/** Executa `fn` dentro de uma transação (commit automático ou rollback em caso de erro). */
async function transacao(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const resultado = await fn(conn);
    await conn.commit();
    return resultado;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

module.exports = { pool, transacao, config };
