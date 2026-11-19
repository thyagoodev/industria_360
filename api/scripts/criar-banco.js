/**
 * Cria o banco "industria360", as tabelas e os usuários iniciais.
 * Uso:  npm run db:criar
 * Pode ser executado de novo sem perder dados (só cria o que falta).
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { config } = require('../src/db');

const USUARIOS_INICIAIS = [
  { nome: 'Supervisor de Manutenção', login: 'admin', senha: 'admin123', perfil: 'Administrador' },
  { nome: 'Planejador de Manutenção', login: 'planejador', senha: 'plan123', perfil: 'Planejamento' },
];

async function main() {
  if (config.database !== 'industria360') {
    console.warn(`Aviso: DB_NOME="${config.database}", mas o schema.sql cria o banco "industria360".`);
  }
  const conn = await mysql.createConnection({
    host: config.host, port: config.port, user: config.user, password: config.password,
    multipleStatements: true, charset: 'utf8mb4',
  });
  try {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8');
    await conn.query(sql);
    console.log('Banco e tabelas OK.');

    for (const u of USUARIOS_INICIAIS) {
      const [existe] = await conn.query('SELECT 1 FROM usuarios WHERE login = ?', [u.login]);
      if (existe.length) continue;
      const hash = await bcrypt.hash(u.senha, 10);
      await conn.query('INSERT INTO usuarios (nome, login, senha_hash, perfil) VALUES (?, ?, ?, ?)', [u.nome, u.login, hash, u.perfil]);
      console.log(`Usuário criado: ${u.login} / ${u.senha} (${u.perfil})`);
    }
    console.log('Pronto! Agora rode "npm start" para iniciar a API.');
  } finally {
    await conn.end();
  }
}

main().catch(e => {
  console.error('Falha ao criar o banco:', e.message);
  process.exit(1);
});
