/**
 * Financeiro: planos de assinatura, assinatura de cada empresa e faturas mensais.
 *
 * Administrador da empresa:
 *   GET  /api/financeiro/planos                → planos disponíveis
 *   GET  /api/financeiro/assinatura            → plano atual, uso e faturas da empresa
 *   PUT  /api/financeiro/assinatura            → { planoId } contrata ou muda de plano
 *
 * Dono da plataforma (quem vende o sistema):
 *   GET   /api/financeiro/painel               → assinantes, faturamento mensal (MRR) e faturas
 *   POST  /api/financeiro/planos               → cria plano
 *   PUT   /api/financeiro/planos/:id           → altera valor, limites, descrição, ativo
 *   PATCH /api/financeiro/assinaturas/:empresa → { status?, planoId?, diaVencimento? }
 *   POST  /api/financeiro/faturas/gerar        → { competencia: 'AAAA-MM' } gera as faturas do mês
 *   PATCH /api/financeiro/faturas/:id          → { status, formaPagamento? } dar baixa / cancelar
 *   PUT   /api/financeiro/recebimento          → chave Pix e conta bancária onde os clientes pagam
 *
 * Pagamento (Administrador da empresa dona da fatura, ou o dono da plataforma):
 *   GET  /api/financeiro/recebimento             → dados para pagamento (Pix, conta bancária)
 *   GET  /api/financeiro/faturas/:id/pagamento   → Pix copia e cola + QR Code com o valor da fatura
 *   POST /api/financeiro/faturas/:id/informar    → { forma, observacao } "já paguei"
 *
 * Pix e transferência caem direto na conta da plataforma, sem intermediador.
 * Como o banco não avisa o sistema, o cliente informa o pagamento e o dono da
 * plataforma confere o extrato e dá baixa. Cartão e boleto automáticos exigem
 * um intermediador de pagamento (ver docs/pagamentos.md).
 */
const express = require('express');
const { pool, transacao } = require('./db');
const { ErroApi } = require('./repositorio');
const pix = require('./pix');

const PERFIL_ADMIN = 'Administrador';
const DIAS_TESTE = 14;
const STATUS_ASSINATURA = ['Teste', 'Ativa', 'Suspensa', 'Cancelada'];
const STATUS_FATURA = ['Em aberto', 'Paga', 'Cancelada'];
const FORMAS_PAGAMENTO = ['Pix', 'Boleto', 'Cartão de crédito', 'Transferência'];

const rota = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function exigirAdmin(req, _res, next) {
  if (req.usuario?.perfil !== PERFIL_ADMIN && !req.usuario?.donoPlataforma) {
    return next(new ErroApi(403, 'Somente o Administrador pode ver o financeiro.'));
  }
  next();
}

function exigirDono(req, _res, next) {
  if (!req.usuario?.donoPlataforma) return next(new ErroApi(403, 'Somente a administração da plataforma pode fazer isso.'));
  next();
}

// ---------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------
const hoje = () => new Date().toISOString().slice(0, 10);
const competenciaAtual = () => hoje().slice(0, 7);
const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;

const PRAZO_MINIMO_DIAS = 5;

/**
 * Data de vencimento da fatura de uma competência (dia limitado a 28).
 * Se esse dia já passou (ex.: contratou no fim do mês), vence em 5 dias.
 */
function vencimentoDe(competencia, dia) {
  const d = Math.min(Math.max(Number(dia) || 10, 1), 28);
  const data = `${competencia}-${String(d).padStart(2, '0')}`;
  if (data >= hoje()) return data;
  const minimo = new Date(Date.now() + PRAZO_MINIMO_DIAS * 864e5);
  return minimo.toISOString().slice(0, 10);
}

function valorValido(v) {
  const n = Math.round(Number(v) * 100) / 100;
  if (!Number.isFinite(n) || n < 0 || n > 99999999) throw new ErroApi(400, 'Valor mensal inválido.');
  return n;
}

/** Limite: vazio/null = ilimitado; senão inteiro >= 1. */
function limiteValido(v, rotulo) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new ErroApi(400, `Limite de ${rotulo} inválido (deixe vazio para ilimitado).`);
  return n;
}

const planoPublico = p => ({
  id: p.id, nome: p.nome, descricao: p.descricao, valorMensal: p.valor_mensal,
  limiteUsuarios: p.limite_usuarios, limiteEquipamentos: p.limite_equipamentos, ativo: !!p.ativo, ordem: p.ordem,
});

/** Fatura "Em aberto" com vencimento passado aparece como "Atrasada". */
const faturaPublica = f => ({
  id: f.id, empresaId: f.empresa_id, empresaNome: f.empresa_nome, planoNome: f.plano_nome,
  competencia: f.competencia, valor: f.valor, vencimento: f.vencimento,
  status: f.status === 'Em aberto' && f.vencimento < hoje() ? 'Atrasada' : f.status,
  pagoEm: f.pago_em, formaPagamento: f.forma_pagamento,
  informadoEm: f.informado_em ? String(f.informado_em).replace(' ', 'T') + 'Z' : null,
  informadoForma: f.informado_forma, informadoObs: f.informado_obs,
});

const SQL_ASSINATURA = `
  SELECT a.*, p.nome AS plano_nome, p.valor_mensal, p.limite_usuarios, p.limite_equipamentos
  FROM assinaturas a JOIN planos p ON p.id = a.plano_id`;

function assinaturaPublica(a) {
  if (!a) return null;
  const testeVencido = a.status === 'Teste' && a.fim_teste && a.fim_teste < hoje();
  return {
    planoId: a.plano_id, planoNome: a.plano_nome, valorMensal: a.valor_mensal,
    limiteUsuarios: a.limite_usuarios, limiteEquipamentos: a.limite_equipamentos,
    status: a.status, inicio: a.inicio, fimTeste: a.fim_teste, testeVencido: !!testeVencido,
    diaVencimento: a.dia_vencimento,
    bloqueada: estaBloqueada(a),
  };
}

/** Sem plano pago: teste vencido, suspensa ou cancelada. O sistema fica somente leitura. */
function estaBloqueada(a) {
  if (!a) return false;
  return a.status === 'Suspensa' || a.status === 'Cancelada' || (a.status === 'Teste' && !!a.fim_teste && a.fim_teste < hoje());
}

/**
 * Middleware: com a assinatura bloqueada, só deixa LER os dados.
 * Continuam liberados: login/conta, o Financeiro (para contratar e pagar) e as Sugestões.
 * O dono da plataforma nunca é bloqueado.
 */
const LIBERADAS = [/^\/auth\//, /^\/financeiro\//, /^\/sugestoes\//];
const bloquearSeInativa = rota(async (req, _res, next) => {
  if (req.method === 'GET' || !req.usuario || req.usuario.donoPlataforma || LIBERADAS.some(r => r.test(req.path))) return next();
  const [[a]] = await pool.query(`${SQL_ASSINATURA} WHERE a.empresa_id = ?`, [req.usuario.empresaId]);
  if (!estaBloqueada(a)) return next();
  const motivo = a.status === 'Teste' ? 'O teste grátis terminou' : `A assinatura está ${a.status.toLowerCase()}`;
  throw new ErroApi(402, `${motivo}. O sistema está somente para consulta: o Administrador pode contratar um plano em Financeiro.`);
});

async function contarUso(empresaId, conn = pool) {
  const [[{ usuarios }]] = await conn.query('SELECT COUNT(*) AS usuarios FROM usuarios WHERE empresa_id = ? AND ativo = 1', [empresaId]);
  const [[{ equipamentos }]] = await conn.query('SELECT COUNT(*) AS equipamentos FROM equipamentos WHERE empresa_id = ?', [empresaId]);
  return { usuarios, equipamentos };
}

/** Resumo da assinatura + uso (vai junto na carga inicial do site). */
async function resumo(empresaId) {
  const [[a]] = await pool.query(`${SQL_ASSINATURA} WHERE a.empresa_id = ?`, [empresaId]);
  if (!a) return null;
  return { ...assinaturaPublica(a), uso: await contarUso(empresaId) };
}

/** Cria a assinatura de uma empresa nova: primeiro plano ativo, em teste. */
async function criarAssinaturaInicial(conn, empresaId) {
  const [[p]] = await conn.query('SELECT id FROM planos WHERE ativo = 1 ORDER BY ordem, id LIMIT 1');
  if (!p) return;
  await conn.query(
    `INSERT IGNORE INTO assinaturas (empresa_id, plano_id, status, inicio, fim_teste)
     VALUES (?, ?, 'Teste', CURDATE(), DATE_ADD(CURDATE(), INTERVAL ? DAY))`,
    [empresaId, p.id, DIAS_TESTE]
  );
}

/**
 * Impede passar do limite do plano. tipo = 'usuarios' | 'equipamentos'.
 * `novos` = quantos registros a operação vai acrescentar.
 */
async function verificarLimite(empresaId, tipo, novos = 1) {
  const [[a]] = await pool.query(`${SQL_ASSINATURA} WHERE a.empresa_id = ?`, [empresaId]);
  const limite = tipo === 'usuarios' ? a?.limite_usuarios : a?.limite_equipamentos;
  if (limite === null || limite === undefined) return;
  const uso = await contarUso(empresaId);
  if (uso[tipo] + novos > limite) {
    const nome = tipo === 'usuarios' ? 'usuários ativos' : 'equipamentos';
    throw new ErroApi(403, `O plano ${a.plano_nome} permite até ${limite} ${nome}. Mude de plano em Financeiro para cadastrar mais.`);
  }
}

/** Para importação de backup: o total final não pode passar do limite do plano. */
async function verificarTotal(empresaId, tipo, total) {
  const [[a]] = await pool.query(`${SQL_ASSINATURA} WHERE a.empresa_id = ?`, [empresaId]);
  const limite = tipo === 'usuarios' ? a?.limite_usuarios : a?.limite_equipamentos;
  if (limite === null || limite === undefined || total <= limite) return;
  throw new ErroApi(403, `Este backup tem ${total} equipamentos e o plano ${a.plano_nome} permite ${limite}. Mude de plano em Financeiro antes de importar.`);
}

async function planoAtivo(conn, id) {
  const [[p]] = await conn.query('SELECT * FROM planos WHERE id = ?', [Number(id)]);
  if (!p) throw new ErroApi(404, 'Plano não encontrado.');
  return p;
}

/** Gera (se ainda não existir) a fatura do mês de uma empresa com assinatura ativa. */
async function gerarFatura(conn, empresaId, competencia) {
  const [[a]] = await conn.query(`${SQL_ASSINATURA} WHERE a.empresa_id = ?`, [empresaId]);
  if (!a || a.status !== 'Ativa') return false;
  const [r] = await conn.query(
    `INSERT IGNORE INTO faturas (empresa_id, plano_nome, competencia, valor, vencimento) VALUES (?, ?, ?, ?, ?)`,
    [empresaId, a.plano_nome, competencia, a.valor_mensal, vencimentoDe(competencia, a.dia_vencimento)]
  );
  return r.affectedRows > 0;
}

/** Atualiza a fatura em aberto do mês atual quando o plano muda. */
async function ajustarFaturaAberta(conn, empresaId) {
  const [[a]] = await conn.query(`${SQL_ASSINATURA} WHERE a.empresa_id = ?`, [empresaId]);
  await conn.query(
    `UPDATE faturas SET plano_nome = ?, valor = ? WHERE empresa_id = ? AND competencia = ? AND status = 'Em aberto'`,
    [a.plano_nome, a.valor_mensal, empresaId, competenciaAtual()]
  );
}

/** Empresa(s) do dono da plataforma: não são clientes, ficam fora do faturamento. */
const SQL_EH_PLATAFORMA = `EXISTS (SELECT 1 FROM usuarios u WHERE u.empresa_id = e.id AND u.dono_plataforma = 1)`;

// ---------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------
const rotas = express.Router();

rotas.get('/financeiro/planos', exigirAdmin, rota(async (req, res) => {
  const filtro = req.usuario.donoPlataforma ? '' : 'WHERE ativo = 1';
  const [linhas] = await pool.query(`SELECT * FROM planos ${filtro} ORDER BY ordem, id`);
  res.json(linhas.map(planoPublico));
}));

rotas.get('/financeiro/assinatura', exigirAdmin, rota(async (req, res) => {
  const empresaId = req.usuario.empresaId;
  const [faturas] = await pool.query(
    'SELECT * FROM faturas WHERE empresa_id = ? ORDER BY competencia DESC LIMIT 24', [empresaId]
  );
  res.json({ assinatura: await resumo(empresaId), faturas: faturas.map(faturaPublica) });
}));

rotas.put('/financeiro/assinatura', exigirAdmin, rota(async (req, res) => {
  const empresaId = req.usuario.empresaId;
  await transacao(async conn => {
    const p = await planoAtivo(conn, req.body?.planoId);
    if (!p.ativo) throw new ErroApi(400, 'Este plano não está mais disponível.');

    // Não deixa mudar para um plano menor do que o uso atual
    const uso = await contarUso(empresaId, conn);
    if (p.limite_usuarios !== null && uso.usuarios > p.limite_usuarios) {
      throw new ErroApi(400, `A empresa tem ${uso.usuarios} usuários ativos e o plano ${p.nome} permite ${p.limite_usuarios}. Desative usuários antes de mudar.`);
    }
    if (p.limite_equipamentos !== null && uso.equipamentos > p.limite_equipamentos) {
      throw new ErroApi(400, `A empresa tem ${uso.equipamentos} equipamentos e o plano ${p.nome} permite ${p.limite_equipamentos}.`);
    }

    const [[atual]] = await conn.query('SELECT status FROM assinaturas WHERE empresa_id = ? FOR UPDATE', [empresaId]);
    if (atual?.status === 'Suspensa') throw new ErroApi(403, 'Assinatura suspensa. Fale com o suporte do INDUSTRIA360.');
    if (atual) {
      await conn.query(`UPDATE assinaturas SET plano_id = ?, status = 'Ativa' WHERE empresa_id = ?`, [p.id, empresaId]);
    } else {
      await conn.query(`INSERT INTO assinaturas (empresa_id, plano_id, status, inicio) VALUES (?, ?, 'Ativa', CURDATE())`, [empresaId, p.id]);
    }
    // Contratou agora: já gera a fatura do mês; se já existia, atualiza o valor
    if (!(await gerarFatura(conn, empresaId, competenciaAtual()))) await ajustarFaturaAberta(conn, empresaId);
  });
  res.json(await resumo(empresaId));
}));

// --- Dono da plataforma ------------------------------------------------
rotas.get('/financeiro/painel', exigirDono, rota(async (_req, res) => {
  const [assinantes] = await pool.query(`
    SELECT e.id AS empresa_id, e.nome AS empresa_nome, e.cnpj, e.criado_em,
           a.status, a.inicio, a.fim_teste, a.dia_vencimento, a.plano_id, p.nome AS plano_nome, p.valor_mensal,
           (SELECT COUNT(*) FROM usuarios u WHERE u.empresa_id = e.id AND u.ativo = 1) AS usuarios,
           (SELECT COUNT(*) FROM equipamentos q WHERE q.empresa_id = e.id) AS equipamentos,
           (SELECT u.email FROM usuarios u WHERE u.empresa_id = e.id AND u.perfil = ? ORDER BY u.id LIMIT 1) AS contato
    FROM empresas e
    LEFT JOIN assinaturas a ON a.empresa_id = e.id
    LEFT JOIN planos p ON p.id = a.plano_id
    WHERE NOT ${SQL_EH_PLATAFORMA}
    ORDER BY e.nome`, [PERFIL_ADMIN]);

  const [faturas] = await pool.query(`
    SELECT f.*, e.nome AS empresa_nome FROM faturas f JOIN empresas e ON e.id = f.empresa_id
    WHERE f.competencia >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 11 MONTH), '%Y-%m')
    ORDER BY f.competencia DESC, e.nome`);

  const lista = assinantes.map(a => ({
    empresaId: a.empresa_id, empresaNome: a.empresa_nome, cnpj: a.cnpj, contato: a.contato,
    planoId: a.plano_id, planoNome: a.plano_nome ?? '—', valorMensal: a.valor_mensal ?? 0,
    status: a.status ?? 'Sem assinatura', inicio: a.inicio, fimTeste: a.fim_teste,
    testeVencido: a.status === 'Teste' && !!a.fim_teste && a.fim_teste < hoje(),
    diaVencimento: a.dia_vencimento, usuarios: a.usuarios, equipamentos: a.equipamentos,
  }));
  res.json({ assinantes: lista, faturas: faturas.map(faturaPublica), formasPagamento: FORMAS_PAGAMENTO });
}));

rotas.post('/financeiro/planos', exigirDono, rota(async (req, res) => {
  const nome = String(req.body?.nome ?? '').trim();
  if (nome.length < 2 || nome.length > 60) throw new ErroApi(400, 'Informe o nome do plano.');
  const [[{ ordem }]] = await pool.query('SELECT COALESCE(MAX(ordem), 0) + 1 AS ordem FROM planos');
  const [r] = await pool.query(
    'INSERT INTO planos (nome, descricao, valor_mensal, limite_usuarios, limite_equipamentos, ordem) VALUES (?, ?, ?, ?, ?, ?)',
    [nome, String(req.body?.descricao ?? '').slice(0, 255), valorValido(req.body?.valorMensal),
      limiteValido(req.body?.limiteUsuarios, 'usuários'), limiteValido(req.body?.limiteEquipamentos, 'equipamentos'), ordem]
  );
  res.status(201).json({ id: r.insertId });
}));

rotas.put('/financeiro/planos/:id', exigirDono, rota(async (req, res) => {
  const p = await planoAtivo(pool, req.params.id);
  const nome = String(req.body?.nome ?? p.nome).trim();
  if (nome.length < 2 || nome.length > 60) throw new ErroApi(400, 'Informe o nome do plano.');
  await pool.query(
    'UPDATE planos SET nome = ?, descricao = ?, valor_mensal = ?, limite_usuarios = ?, limite_equipamentos = ?, ativo = ? WHERE id = ?',
    [nome, String(req.body?.descricao ?? p.descricao).slice(0, 255), valorValido(req.body?.valorMensal ?? p.valor_mensal),
      limiteValido(req.body?.limiteUsuarios, 'usuários'), limiteValido(req.body?.limiteEquipamentos, 'equipamentos'),
      req.body?.ativo === false ? 0 : 1, p.id]
  );
  res.status(204).end();
}));

rotas.patch('/financeiro/assinaturas/:empresaId', exigirDono, rota(async (req, res) => {
  const empresaId = Number(req.params.empresaId);
  await transacao(async conn => {
    const [[a]] = await conn.query('SELECT * FROM assinaturas WHERE empresa_id = ? FOR UPDATE', [empresaId]);
    if (!a) throw new ErroApi(404, 'Assinatura não encontrada.');
    const mudancas = {};
    if (req.body?.status !== undefined) {
      if (!STATUS_ASSINATURA.includes(req.body.status)) throw new ErroApi(400, 'Status inválido.');
      mudancas.status = req.body.status;
    }
    if (req.body?.planoId !== undefined) mudancas.plano_id = (await planoAtivo(conn, req.body.planoId)).id;
    if (req.body?.diaVencimento !== undefined) {
      const d = Number(req.body.diaVencimento);
      if (!Number.isInteger(d) || d < 1 || d > 28) throw new ErroApi(400, 'Dia de vencimento deve ser de 1 a 28.');
      mudancas.dia_vencimento = d;
    }
    const cols = Object.keys(mudancas);
    if (!cols.length) return;
    await conn.query(`UPDATE assinaturas SET ${cols.map(c => `\`${c}\` = ?`).join(', ')} WHERE empresa_id = ?`, [...Object.values(mudancas), empresaId]);
    if (mudancas.plano_id) await ajustarFaturaAberta(conn, empresaId);
  });
  res.status(204).end();
}));

rotas.post('/financeiro/faturas/gerar', exigirDono, rota(async (req, res) => {
  const competencia = String(req.body?.competencia ?? competenciaAtual());
  if (!COMPETENCIA.test(competencia)) throw new ErroApi(400, 'Competência inválida (use AAAA-MM).');
  const geradas = await transacao(async conn => {
    const [ativas] = await conn.query(`
      SELECT a.empresa_id FROM assinaturas a JOIN empresas e ON e.id = a.empresa_id
      WHERE a.status = 'Ativa' AND NOT ${SQL_EH_PLATAFORMA}`);
    let n = 0;
    for (const { empresa_id } of ativas) if (await gerarFatura(conn, empresa_id, competencia)) n++;
    return n;
  });
  res.json({ geradas });
}));

rotas.patch('/financeiro/faturas/:id', exigirDono, rota(async (req, res) => {
  const status = String(req.body?.status ?? '');
  if (!STATUS_FATURA.includes(status)) throw new ErroApi(400, 'Status inválido.');
  const forma = req.body?.formaPagamento ? String(req.body.formaPagamento).slice(0, 40) : null;
  if (status === 'Paga' && !forma) throw new ErroApi(400, 'Informe a forma de pagamento.');
  const [r] = await pool.query(
    `UPDATE faturas SET status = ?, pago_em = ?, forma_pagamento = ?,
       informado_em = IF(? = 'Em aberto', NULL, informado_em),
       informado_forma = IF(? = 'Em aberto', NULL, informado_forma),
       informado_obs = IF(? = 'Em aberto', NULL, informado_obs)
     WHERE id = ?`,
    [status, status === 'Paga' ? hoje() : null, status === 'Paga' ? forma : null, status, status, status, Number(req.params.id)]
  );
  if (!r.affectedRows) throw new ErroApi(404, 'Fatura não encontrada.');
  res.status(204).end();
}));

// ---------------------------------------------------------------------
// Recebimento: onde os clientes pagam (Pix e transferência)
// ---------------------------------------------------------------------
async function lerRecebimento() {
  const [[r]] = await pool.query('SELECT * FROM recebimento_plataforma WHERE id = 1');
  return {
    nomeRecebedor: r?.nome_recebedor ?? '', documento: r?.documento ?? '', chavePix: r?.chave_pix ?? '',
    cidade: r?.cidade ?? '', banco: r?.banco ?? '', agencia: r?.agencia ?? '', conta: r?.conta ?? '',
    tipoConta: r?.tipo_conta ?? 'Corrente', emailFinanceiro: r?.email_financeiro ?? '', instrucoes: r?.instrucoes ?? '',
  };
}

const temPix = r => !!(r.chavePix && r.nomeRecebedor && r.cidade);
const temConta = r => !!(r.banco && r.agencia && r.conta && r.nomeRecebedor);

rotas.get('/financeiro/recebimento', exigirAdmin, rota(async (_req, res) => {
  const r = await lerRecebimento();
  res.json({ ...r, temPix: temPix(r), temConta: temConta(r), formasPagamento: FORMAS_PAGAMENTO });
}));

rotas.put('/financeiro/recebimento', exigirDono, rota(async (req, res) => {
  const b = req.body ?? {};
  const txt = (v, max) => String(v ?? '').trim().slice(0, max);
  const chave = pix.normalizarChave(txt(b.chavePix, 100));
  if (chave && (!txt(b.nomeRecebedor, 100) || !txt(b.cidade, 60))) {
    throw new ErroApi(400, 'Para receber por Pix informe também o nome do recebedor e a cidade.');
  }
  const email = txt(b.emailFinanceiro, 150);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ErroApi(400, 'E-mail financeiro inválido.');
  await pool.query(
    `INSERT INTO recebimento_plataforma (id, nome_recebedor, documento, chave_pix, cidade, banco, agencia, conta, tipo_conta, email_financeiro, instrucoes)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) AS novo
     ON DUPLICATE KEY UPDATE nome_recebedor = novo.nome_recebedor, documento = novo.documento, chave_pix = novo.chave_pix,
       cidade = novo.cidade, banco = novo.banco, agencia = novo.agencia, conta = novo.conta, tipo_conta = novo.tipo_conta,
       email_financeiro = novo.email_financeiro, instrucoes = novo.instrucoes`,
    [txt(b.nomeRecebedor, 100), txt(b.documento, 20), chave, txt(b.cidade, 60), txt(b.banco, 80), txt(b.agencia, 20),
      txt(b.conta, 30), txt(b.tipoConta, 20) || 'Corrente', email, txt(b.instrucoes, 500)]
  );
  res.status(204).end();
}));

/** Fatura que o usuário pode pagar: da própria empresa (ou qualquer uma, para o dono). */
async function faturaDoUsuario(req) {
  const [[f]] = await pool.query(
    'SELECT f.*, e.nome AS empresa_nome FROM faturas f JOIN empresas e ON e.id = f.empresa_id WHERE f.id = ?', [Number(req.params.id)]
  );
  if (!f || (f.empresa_id !== req.usuario.empresaId && !req.usuario.donoPlataforma)) throw new ErroApi(404, 'Fatura não encontrada.');
  return f;
}

rotas.get('/financeiro/faturas/:id/pagamento', exigirAdmin, rota(async (req, res) => {
  const f = await faturaDoUsuario(req);
  const r = await lerRecebimento();
  let dadosPix = null;
  if (temPix(r) && f.status === 'Em aberto') {
    const id = `I360F${f.id}`;
    const texto = pix.copiaECola({
      chave: r.chavePix, nome: r.nomeRecebedor, cidade: r.cidade, valor: f.valor, txid: id, descricao: `Fatura ${f.competencia}`,
    });
    dadosPix = { copiaECola: texto, qrCode: await pix.qrCode(texto), identificador: id };
  }
  const { chavePix, ...semChave } = r;
  res.json({ fatura: faturaPublica(f), pix: dadosPix, recebimento: { ...semChave, temPix: temPix(r), temConta: temConta(r) }, formasPagamento: FORMAS_PAGAMENTO });
}));

rotas.post('/financeiro/faturas/:id/informar', exigirAdmin, rota(async (req, res) => {
  const f = await faturaDoUsuario(req);
  if (f.status !== 'Em aberto') throw new ErroApi(400, 'Esta fatura não está em aberto.');
  const forma = String(req.body?.forma ?? '');
  if (!FORMAS_PAGAMENTO.includes(forma)) throw new ErroApi(400, 'Escolha a forma de pagamento usada.');
  await pool.query(
    'UPDATE faturas SET informado_em = UTC_TIMESTAMP(3), informado_forma = ?, informado_obs = ? WHERE id = ?',
    [forma, String(req.body?.observacao ?? '').trim().slice(0, 255) || null, f.id]
  );
  res.status(204).end();
}));

module.exports = { rotas, resumo, criarAssinaturaInicial, verificarLimite, verificarTotal, bloquearSeInativa, FORMAS_PAGAMENTO };
