/**
 * INDUSTRIA360 – API REST (multiempresa)
 * ---------------------------------------------------------------------
 * Públicas:
 *   GET    /api/saude                 → verifica API e banco
 *   POST   /api/auth/cadastro         → cria empresa + administrador
 *   POST   /api/auth/login            → { email, senha } → { token, usuario }
 *
 * Com login (cabeçalho Authorization: Bearer <token>) — sempre na empresa do usuário:
 *   GET    /api/auth/eu               → usuário logado
 *   POST   /api/auth/senha            → troca a própria senha
 *   GET/POST/PATCH /api/usuarios      → equipe (Administrador)
 *   GET    /api/dados                 → todos os dados da empresa (carga inicial do site)
 *   DELETE /api/dados                 → apaga os registros da empresa (Administrador)
 *   GET    /api/backup                → exporta backup JSON (Administrador)
 *   POST   /api/backup                → importa backup JSON (Administrador)
 *   /api/financeiro/...               → planos, assinatura e faturas (ver financeiro.js)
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
const { pool, config } = require('./db');
const repo = require('./repositorio');
const auth = require('./auth');
const financeiro = require('./financeiro');
const permissoes = require('./permissoes');

const app = express();
app.use(cors());
app.use(express.json({ limit: '25mb' }));

/** Envolve rotas async para enviar os erros ao tratador central. */
const rota = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

app.get('/api/saude', rota(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true, banco: config.database });
}));

app.use('/api', auth.publicas);
app.use('/api', auth.exigirLogin);
app.use('/api', financeiro.bloquearSeInativa);
app.use('/api', auth.privadas);
app.use('/api', financeiro.rotas);

const empresa = req => req.usuario.empresaId;
const ehAdmin = req => req.usuario.perfil === auth.PERFIL_ADMIN;
/** O dono da plataforma vê e responde as sugestões de todas as empresas. */
const donoPlataforma = req => req.usuario.donoPlataforma;

app.get('/api/dados', rota(async (req, res) => {
  const dados = await repo.todosOsDados(empresa(req), { sugestoesDeTodas: donoPlataforma(req) });
  res.json({ ...dados, assinatura: await financeiro.resumo(empresa(req)) });
}));
app.delete('/api/dados', auth.exigirAdmin, rota(async (req, res) => { await repo.apagarTudo(empresa(req)); res.status(204).end(); }));

app.get('/api/backup', auth.exigirAdmin, rota(async (req, res) => {
  res.json({ _sistema: 'INDUSTRIA360', _versao: 3, _exportadoEm: new Date().toISOString(), ...(await repo.todosOsDados(empresa(req), { incluirSugestoes: false })) });
}));
app.post('/api/backup', auth.exigirAdmin, rota(async (req, res) => {
  // O backup substitui todos os equipamentos: o total não pode passar do limite do plano
  const qtd = Array.isArray(req.body?.equipamentos) ? req.body.equipamentos.length : 0;
  await financeiro.verificarTotal(empresa(req), 'equipamentos', qtd);
  await repo.importar(req.body, empresa(req));
  res.status(204).end();
}));

app.get('/api/configuracao', rota(async (req, res) => res.json(await repo.obterConfiguracao(empresa(req)))));
app.put('/api/configuracao', auth.exigirAdmin, rota(async (req, res) => res.json(await repo.salvarConfiguracao(req.body, empresa(req)))));

// ---------------------------------------------------------------------
// Sugestões: regras próprias
//  - qualquer usuário pode ENVIAR (autor = usuário logado, status "Nova");
//  - só Administrador altera/exclui as da própria empresa;
//  - o dono da plataforma lista e altera as de todas as empresas.
// ---------------------------------------------------------------------
app.get('/api/sugestoes', rota(async (req, res) => {
  res.json(await repo.listar('sugestoes', donoPlataforma(req) ? null : empresa(req)));
}));

app.put('/api/sugestoes/:id', rota(async (req, res) => {
  const id = req.params.id;
  const dona = await repo.empresaDoRegistro('sugestoes', id);
  if (dona === null) {
    const item = {
      ...req.body, id, status: 'Nova', autorNome: req.usuario.nome, autorEmail: req.usuario.email,
      resposta: undefined, respondidoPor: undefined, dataResposta: undefined,
    };
    return res.json(await repo.salvar('sugestoes', id, item, empresa(req)));
  }
  const podeAlterar = donoPlataforma(req) || (ehAdmin(req) && dona === empresa(req));
  if (!podeAlterar) throw new repo.ErroApi(403, 'Somente o Administrador pode alterar sugestões.');
  res.json(await repo.salvar('sugestoes', id, req.body, dona));
}));

app.delete('/api/sugestoes/:id', rota(async (req, res) => {
  const dona = await repo.empresaDoRegistro('sugestoes', req.params.id);
  if (dona !== null) {
    const pode = donoPlataforma(req) || (ehAdmin(req) && dona === empresa(req));
    if (!pode) throw new repo.ErroApi(403, 'Somente o Administrador pode excluir sugestões.');
    await repo.excluir('sugestoes', req.params.id, dona);
  }
  res.status(204).end();
}));

// ---------------------------------------------------------------------
// Demais cadastros (sempre na empresa do usuário logado)
// ---------------------------------------------------------------------
app.get('/api/:recurso', rota(async (req, res) => res.json(await repo.listar(req.params.recurso, empresa(req)))));
app.get('/api/:recurso/:id', rota(async (req, res) => res.json(await repo.obter(req.params.recurso, req.params.id, empresa(req)))));
/** Recusa a ação se o perfil do usuário não puder fazê-la (ver permissoes.js). */
function exigirPermissao(req, acao) {
  const { perfil } = req.usuario;
  if (!permissoes.pode(perfil, req.params.recurso, acao)) throw new repo.ErroApi(403, permissoes.mensagemNegada(perfil, acao));
}

app.put('/api/:recurso/:id', rota(async (req, res) => {
  const novo = (await repo.empresaDoRegistro(req.params.recurso, req.params.id)) === null;
  exigirPermissao(req, novo ? 'criar' : 'editar');
  // Equipamento novo conta no limite do plano
  if (novo && req.params.recurso === 'equipamentos') await financeiro.verificarLimite(empresa(req), 'equipamentos');
  res.json(await repo.salvar(req.params.recurso, req.params.id, req.body, empresa(req)));
}));
app.delete('/api/:recurso/:id', rota(async (req, res) => {
  exigirPermissao(req, 'excluir');
  await repo.excluir(req.params.recurso, req.params.id, empresa(req));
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
  if (['ECONNREFUSED', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(err?.code)) {
    console.error('[BANCO]', err.message);
    return res.status(503).json({ erro: 'Banco de dados indisponível ou desatualizado. Rode "npm run db:criar" na pasta api.' });
  }
  console.error(err);
  res.status(500).json({ erro: 'Erro interno no servidor.' });
});

// PORTA vem do api/.env; na hospedagem (Railway), a porta chega em PORT.
const porta = Number(process.env.PORTA || process.env.PORT || 3000);
app.listen(porta, async () => {
  console.log(`INDUSTRIA360 API rodando em http://localhost:${porta}`);
  try {
    await pool.query('SELECT 1 FROM empresas LIMIT 1');
    console.log(`Conectado ao MySQL (banco "${config.database}").`);
  } catch (e) {
    console.error(`ATENÇÃO: problema no banco: ${e.message}`);
    console.error('Confira o arquivo api/.env e rode "npm run db:criar".');
  }
});
