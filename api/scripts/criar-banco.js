/**
 * Cria o banco "industria360" e as tabelas.
 * Uso:  npm run db:criar
 * Pode ser executado de novo sem perder dados (só cria o que falta).
 *
 * Não cria usuários: a primeira conta é criada pela tela "Cadastrar empresa"
 * do site — e essa primeira conta passa a ser a dona da plataforma.
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { config } = require('../src/db');

async function main() {
  if (config.database !== 'industria360') {
    console.warn(`Aviso: DB_NOME="${config.database}", mas o schema.sql cria o banco "industria360".`);
  }
  const conn = await mysql.createConnection({
    host: config.host, port: config.port, user: config.user, password: config.password,
    multipleStatements: true, charset: 'utf8mb4',
  });
  try {
    // Versão 1 do banco (empresa única, login por usuário) → recria a estrutura
    const [[antigo]] = await conn.query(
      `SELECT COUNT(*) AS n FROM information_schema.tables t
       WHERE t.table_schema = 'industria360' AND t.table_name = 'usuarios'
         AND NOT EXISTS (SELECT 1 FROM information_schema.columns c
                         WHERE c.table_schema = 'industria360' AND c.table_name = 'usuarios' AND c.column_name = 'empresa_id')`
    );
    if (antigo.n > 0) {
      console.log('Banco da versão anterior (empresa única) encontrado: recriando a estrutura multiempresa...');
      await conn.query('DROP DATABASE industria360');
    }

    const sql = fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8');
    await conn.query(sql);

    // Colunas criadas depois da primeira versão de cada tabela
    // (CREATE TABLE IF NOT EXISTS não altera uma tabela que já existe)
    const garantirColuna = async (tabela, coluna, definicao) => {
      const [[{ n }]] = await conn.query(
        'SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ?',
        ['industria360', tabela, coluna]
      );
      if (!n) {
        await conn.query(`ALTER TABLE industria360.${tabela} ADD COLUMN ${coluna} ${definicao}`);
        console.log(`Coluna ${tabela}.${coluna} adicionada.`);
      }
    };
    await garantirColuna('faturas', 'informado_em', 'DATETIME(3) NULL AFTER forma_pagamento');
    await garantirColuna('faturas', 'informado_forma', 'VARCHAR(40) NULL AFTER informado_em');
    await garantirColuna('faturas', 'informado_obs', 'VARCHAR(255) NULL AFTER informado_forma');
    await garantirColuna('usuarios', 'sessao_versao', 'INT UNSIGNED NOT NULL DEFAULT 0 AFTER dono_plataforma');
    console.log('Banco e tabelas OK.');

    const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM industria360.usuarios');
    if (n === 0) {
      console.log('Nenhuma conta ainda. Abra o site e use "Cadastrar empresa" para criar a primeira.');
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
