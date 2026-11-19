/**
 * INDUSTRIA360 – API REST
 * ---------------------------------------------------------------------
 * Rotas:
 *   GET    /api/saude                 → verifica API e banco
 *   POST   /api/auth/login            → { login, senha } → usuário
 *   GET    /api/dados                 → todos os dados (carga inicial do site)
 *   DELETE /api/dados                 → apaga todos os registros (mantém usuários)
 *   GET    /api/backup                → exporta backup JSON
 *   POST   /api/backup                → importa backup JSON (substitui tudo)
 *   GET    /api/configuracao          → configurações
 *   PUT    /api/configuracao          → salva configurações
 *   GET    /api/:recurso              → lista (equipamentos, tecnicos, ordens-servico, chamados,
 *   GET    /api/:recurso/:id             preventivas, corretivas, pecas, sugestoes)
 *   PUT    /api/:recurso/:id          → cria ou atualiza o registro completo
 *   DELETE /api/:recurso/:id          → exclui
 *
 * Se o site já tiver sido compilado (ng build), ele também é servido aqui.
 */
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const { pool, config } = require('./db');
const repo = require('./repositorio');

const app = express();
app.use(cors());
app.use(express.json({ limit: '25mb' }));

/** Envolve rotas async para enviar os erros ao tratador central. */
const rota = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

app.get('/api/saude', rota(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true, banco: config.database });
}));

app.post('/api/auth/login', rota(async (req, res) => {
  const login = String(req.body?.login ?? '').trim().toLowerCase();
  const senha = String(req.body?.senha ?? '');
  const [[u]] = await pool.query('SELECT nome, login, perfil, senha_hash FROM usuarios WHERE login = ? AND ativo = 1', [login]);
  if (!u || !(await bcrypt.compare(senha, u.senha_hash))) {
    return res.status(401).json({ erro: 'Usuário ou senha inválidos.' });
  }
  res.json({ nome: u.nome, login: u.login, perfil: u.perfil });
}));

app.get('/api/dados', rota(async (_req, res) => res.json(await repo.todosOsDados())));
app.delete('/api/dados', rota(async (_req, res) => { await repo.apagarTudo(); res.status(204).end(); }));

app.get('/api/backup', rota(async (_req, res) => {
  res.json({ _sistema: 'INDUSTRIA360', _versao: 2, _exportadoEm: new Date().toISOString(), ...(await repo.todosOsDados()) });
}));
app.post('/api/backup', rota(async (req, res) => { await repo.importar(req.body); res.status(204).end(); }));

app.get('/api/configuracao', rota(async (_req, res) => res.json(await repo.obterConfiguracao())));
app.put('/api/configuracao', rota(async (req, res) => res.json(await repo.salvarConfiguracao(req.body))));

app.get('/api/:recurso', rota(async (req, res) => res.json(await repo.listar(req.params.recurso))));
app.get('/api/:recurso/:id', rota(async (req, res) => res.json(await repo.obter(req.params.recurso, req.params.id))));
app.put('/api/:recurso/:id', rota(async (req, res) => res.json(await repo.salvar(req.params.recurso, req.params.id, req.body))));
app.delete('/api/:recurso/:id', rota(async (req, res) => {
  await repo.excluir(req.params.recurso, req.params.id);
  res.status(204).end();
}));

app.use('/api', (_req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

// Site compilado (opcional): npm run build na pasta industria360
const site = path.join(__dirname, '..', '..', 'industria360', 'dist', 'industria360', 'browser');
if (fs.existsSync(site)) {
  app.use(express.static(site));
  app.get('*', (_req, res) => res.sendFile(path.join(site, 'index.html')));
}

// Tratamento central de erros
app.use((err, _req, res, _next) => {
  if (err instanceof repo.ErroApi) return res.status(err.status).json({ erro: err.message });
  if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ erro: 'Já existe um registro com este código/número.' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ erro: 'JSON inválido.' });
  if (['ER_BAD_NULL_ERROR', 'WARN_DATA_TRUNCATED', 'ER_DATA_TOO_LONG', 'ER_TRUNCATED_WRONG_VALUE'].includes(err?.code)) {
    return res.status(400).json({ erro: `Dados inválidos: ${err.sqlMessage}` });
  }
  if (['ECONNREFUSED', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR'].includes(err?.code)) {
    console.error('[BANCO]', err.message);
    return res.status(503).json({ erro: 'Banco de dados indisponível. Verifique o MySQL e o arquivo api/.env.' });
  }
  console.error(err);
  res.status(500).json({ erro: 'Erro interno no servidor.' });
});

const porta = Number(process.env.PORTA || 3000);
app.listen(porta, async () => {
  console.log(`INDUSTRIA360 API rodando em http://localhost:${porta}`);
  try {
    await pool.query('SELECT 1');
    console.log(`Conectado ao MySQL (banco "${config.database}").`);
  } catch (e) {
    console.error(`ATENÇÃO: não foi possível conectar ao MySQL: ${e.message}`);
    console.error('Confira o arquivo api/.env e rode "npm run db:criar".');
  }
});
