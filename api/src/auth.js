/**
 * Autenticação e usuários (multiempresa).
 *
 * - POST /api/auth/cadastro   → cria empresa + primeiro usuário (Administrador) e já faz login
 * - POST /api/auth/login      → { email, senha } → { token, usuario }
 * - GET  /api/auth/eu         → usuário do token
 * - POST /api/auth/senha      → troca a própria senha
 * - POST /api/auth/esqueci    → { email } envia link para criar nova senha (válido por 1 hora)
 * - POST /api/auth/redefinir  → { token, senha } cria a nova senha
 * - GET/POST/PATCH /api/usuarios → equipe da empresa (somente Administrador)
 *
 * O token (JWT) vai no cabeçalho "Authorization: Bearer <token>" e identifica
 * o usuário e a empresa em todas as outras rotas.
 */
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool, transacao } = require('./db');
const { ErroApi } = require('./repositorio');
const financeiro = require('./financeiro');
const { enviarEmail } = require('./email');

const VALIDADE_REDEFINICAO_MIN = 60;
const escaparHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hashToken = t => crypto.createHash('sha256').update(String(t)).digest('hex');

const PERFIL_ADMIN = 'Administrador';
const PERFIS = [PERFIL_ADMIN, 'Planejamento', 'Técnico', 'Operador'];
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VALIDADE_TOKEN = '7d';

let SEGREDO = process.env.JWT_SEGREDO;
if (!SEGREDO) {
  SEGREDO = crypto.randomBytes(32).toString('hex');
  console.warn('ATENÇÃO: JWT_SEGREDO não definido no .env — os logins serão perdidos quando a API reiniciar.');
}

const rota = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function normalizarEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

function validarSenha(senha) {
  if (String(senha ?? '').length < 6) throw new ErroApi(400, 'A senha deve ter pelo menos 6 caracteres.');
}

function validarEmail(email) {
  if (!EMAIL_VALIDO.test(email) || email.length > 150) throw new ErroApi(400, 'Informe um e-mail válido.');
}

/** Dados públicos do usuário (enviados ao site). */
function publico(u) {
  return {
    id: u.id, nome: u.nome, email: u.email, perfil: u.perfil,
    empresaId: u.empresa_id, empresaNome: u.empresa_nome, donoPlataforma: !!u.dono_plataforma,
  };
}

const SQL_USUARIO = `SELECT u.*, e.nome AS empresa_nome FROM usuarios u JOIN empresas e ON e.id = u.empresa_id`;

/**
 * O token leva a "versão da sessão" do usuário. Quando a senha muda (ou o usuário é
 * desativado), a versão sobe e todos os logins abertos com a versão antiga deixam de valer.
 */
function emitirToken(u) {
  return jwt.sign({ sub: u.id, v: u.sessao_versao ?? 0 }, SEGREDO, { expiresIn: VALIDADE_TOKEN });
}

/** Encerra todos os logins abertos do usuário (em outros computadores/celulares). */
function encerrarSessoes(executor, usuarioId) {
  return executor.query('UPDATE usuarios SET sessao_versao = sessao_versao + 1 WHERE id = ?', [usuarioId]);
}

// ---------------------------------------------------------------------
// Limite de tentativas de login (contra quem tenta adivinhar a senha)
//  - 5 erros seguidos no mesmo e-mail  → e-mail bloqueado por 15 minutos
//  - 20 erros vindos do mesmo endereço → endereço bloqueado por 15 minutos
// Fica na memória da API: reiniciar a API zera a contagem.
// ---------------------------------------------------------------------
const JANELA_MS = 15 * 60 * 1000;
const LIMITE_EMAIL = 5;
const LIMITE_IP = 20;
const falhas = new Map(); // chave → { n, desde }

function tentativa(chave) {
  const f = falhas.get(chave);
  if (f && Date.now() - f.desde > JANELA_MS) { falhas.delete(chave); return undefined; }
  return f;
}

function conferirBloqueio(email, ip) {
  for (const [chave, limite] of [[`e:${email}`, LIMITE_EMAIL], [`ip:${ip}`, LIMITE_IP]]) {
    const f = tentativa(chave);
    if (f && f.n >= limite) {
      const min = Math.max(1, Math.ceil((f.desde + JANELA_MS - Date.now()) / 60000));
      throw new ErroApi(429, `Muitas tentativas de login erradas. Tente de novo em ${min} minuto(s) ou use "Esqueci minha senha".`);
    }
  }
}

function registrarFalha(email, ip) {
  for (const chave of [`e:${email}`, `ip:${ip}`]) {
    const f = tentativa(chave);
    if (f) f.n++; else falhas.set(chave, { n: 1, desde: Date.now() });
  }
}

// Limpa as contagens vencidas a cada 15 minutos (sem segurar a API aberta)
setInterval(() => { for (const chave of falhas.keys()) tentativa(chave); }, JANELA_MS).unref();

/**
 * Exige login. Confere o usuário no banco a cada requisição, para que
 * desativações e mudanças de perfil valham imediatamente.
 */
const exigirLogin = rota(async (req, res, next) => {
  const cab = req.headers.authorization ?? '';
  const token = cab.startsWith('Bearer ') ? cab.slice(7) : '';
  let dados;
  try {
    dados = jwt.verify(token, SEGREDO);
  } catch {
    return res.status(401).json({ erro: 'Sessão expirada. Entre novamente.' });
  }
  const [[u]] = await pool.query(`${SQL_USUARIO} WHERE u.id = ? AND u.ativo = 1`, [dados.sub]);
  if (!u) return res.status(401).json({ erro: 'Usuário desativado ou inexistente.' });
  if ((dados.v ?? 0) !== (u.sessao_versao ?? 0)) return res.status(401).json({ erro: 'Sua senha foi alterada. Entre novamente.' });
  req.usuario = publico(u);
  next();
});

function exigirAdmin(req, _res, next) {
  if (req.usuario?.perfil !== PERFIL_ADMIN) return next(new ErroApi(403, 'Somente o Administrador pode fazer isso.'));
  next();
}

// ---------------------------------------------------------------------
// Rotas públicas
// ---------------------------------------------------------------------
const publicas = express.Router();

publicas.post('/auth/cadastro', rota(async (req, res) => {
  const empresa = String(req.body?.empresa ?? '').trim();
  const cnpj = String(req.body?.cnpj ?? '').trim();
  const nome = String(req.body?.nome ?? '').trim();
  const email = normalizarEmail(req.body?.email);
  const senha = String(req.body?.senha ?? '');

  if (empresa.length < 2 || empresa.length > 150) throw new ErroApi(400, 'Informe o nome da empresa.');
  if (cnpj.length > 20) throw new ErroApi(400, 'CNPJ inválido.');
  if (nome.length < 3 || nome.length > 120) throw new ErroApi(400, 'Informe seu nome completo.');
  validarEmail(email);
  validarSenha(senha);

  const hash = await bcrypt.hash(senha, 10);
  const usuarioId = await transacao(async conn => {
    const [ja] = await conn.query('SELECT 1 FROM usuarios WHERE email = ?', [email]);
    if (ja.length) throw new ErroApi(409, 'Este e-mail já está cadastrado. Use "Entrar".');
    // A primeira conta criada no sistema é a dona da plataforma
    const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM usuarios FOR UPDATE');
    const [e] = await conn.query('INSERT INTO empresas (nome, cnpj) VALUES (?, ?)', [empresa, cnpj]);
    await conn.query('INSERT INTO configuracao (empresa_id) VALUES (?)', [e.insertId]);
    await financeiro.criarAssinaturaInicial(conn, e.insertId);
    const [u] = await conn.query(
      'INSERT INTO usuarios (empresa_id, nome, email, senha_hash, perfil, dono_plataforma) VALUES (?, ?, ?, ?, ?, ?)',
      [e.insertId, nome, email, hash, PERFIL_ADMIN, n === 0 ? 1 : 0]
    );
    return u.insertId;
  });

  const [[u]] = await pool.query(`${SQL_USUARIO} WHERE u.id = ?`, [usuarioId]);
  res.status(201).json({ token: emitirToken(u), usuario: publico(u) });
}));

publicas.post('/auth/login', rota(async (req, res) => {
  const email = normalizarEmail(req.body?.email);
  const senha = String(req.body?.senha ?? '');
  const ip = req.ip || req.socket?.remoteAddress || '?';
  conferirBloqueio(email, ip);
  const [[u]] = await pool.query(`${SQL_USUARIO} WHERE u.email = ?`, [email]);
  if (!u || !(await bcrypt.compare(senha, u.senha_hash))) {
    registrarFalha(email, ip);
    return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
  }
  falhas.delete(`e:${email}`);
  if (!u.ativo) return res.status(403).json({ erro: 'Este usuário foi desativado. Fale com o administrador da sua empresa.' });
  res.json({ token: emitirToken(u), usuario: publico(u) });
}));

/**
 * Esqueci minha senha. A resposta é sempre a mesma, exista o e-mail ou não,
 * para ninguém descobrir quais e-mails têm conta.
 */
publicas.post('/auth/esqueci', rota(async (req, res) => {
  const email = normalizarEmail(req.body?.email);
  validarEmail(email);
  const [[u]] = await pool.query('SELECT id, nome, email FROM usuarios WHERE email = ? AND ativo = 1', [email]);
  if (u) {
    // Evita vários e-mails seguidos: no máximo um pedido a cada 2 minutos
    const [[recente]] = await pool.query(
      'SELECT 1 AS ok FROM redefinicoes_senha WHERE usuario_id = ? AND criado_em > NOW(3) - INTERVAL 2 MINUTE', [u.id]
    );
    if (!recente) {
      const token = crypto.randomBytes(32).toString('hex');
      await pool.query('UPDATE redefinicoes_senha SET usado_em = NOW(3) WHERE usuario_id = ? AND usado_em IS NULL', [u.id]);
      await pool.query(
        'INSERT INTO redefinicoes_senha (usuario_id, token_hash, expira_em) VALUES (?, ?, NOW(3) + INTERVAL ? MINUTE)',
        [u.id, hashToken(token), VALIDADE_REDEFINICAO_MIN]
      );
      const site = (process.env.SITE_URL || 'http://localhost:4200').replace(/\/$/, '');
      const link = `${site}/#/redefinir-senha?token=${token}`;
      try {
        await enviarEmail({
          para: u.email,
          assunto: 'INDUSTRIA360 – criar nova senha',
          texto: `Olá, ${u.nome}.\n\nRecebemos um pedido para criar uma nova senha no INDUSTRIA360.\n`
            + `Abra o link abaixo (vale por 1 hora):\n${link}\n\nSe não foi você, ignore este e-mail: sua senha continua a mesma.`,
          html: `<p>Olá, ${escaparHtml(u.nome)}.</p><p>Recebemos um pedido para criar uma nova senha no <b>INDUSTRIA360</b>.</p>`
            + `<p><a href="${link}">Clique aqui para criar a nova senha</a> (vale por 1 hora).</p>`
            + `<p>Se não foi você, ignore este e-mail: sua senha continua a mesma.</p>`,
        });
      } catch (e) {
        console.error('[E-MAIL] Falha ao enviar:', e.message);
        throw new ErroApi(503, 'Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos.');
      }
    }
  }
  res.json({ mensagem: 'Se este e-mail tiver conta, você vai receber um link para criar uma nova senha.' });
}));

publicas.post('/auth/redefinir', rota(async (req, res) => {
  const token = String(req.body?.token ?? '');
  const senha = String(req.body?.senha ?? '');
  validarSenha(senha);
  await transacao(async conn => {
    const [[r]] = await conn.query(
      `SELECT r.id, r.usuario_id FROM redefinicoes_senha r JOIN usuarios u ON u.id = r.usuario_id
       WHERE r.token_hash = ? AND r.usado_em IS NULL AND r.expira_em > NOW(3) AND u.ativo = 1 FOR UPDATE`,
      [hashToken(token)]
    );
    if (!r) throw new ErroApi(400, 'Este link é inválido ou já expirou. Peça um novo em "Esqueci minha senha".');
    await conn.query('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [await bcrypt.hash(senha, 10), r.usuario_id]);
    await conn.query('UPDATE redefinicoes_senha SET usado_em = NOW(3) WHERE id = ?', [r.id]);
    await encerrarSessoes(conn, r.usuario_id);
  });
  res.status(204).end();
}));

// ---------------------------------------------------------------------
// Rotas que exigem login
// ---------------------------------------------------------------------
const privadas = express.Router();

privadas.get('/auth/eu', (req, res) => res.json(req.usuario));

privadas.post('/auth/senha', rota(async (req, res) => {
  const atual = String(req.body?.senhaAtual ?? '');
  const nova = String(req.body?.novaSenha ?? '');
  validarSenha(nova);
  const [[u]] = await pool.query('SELECT senha_hash FROM usuarios WHERE id = ?', [req.usuario.id]);
  if (!(await bcrypt.compare(atual, u.senha_hash))) throw new ErroApi(400, 'A senha atual está incorreta.');
  await pool.query('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [await bcrypt.hash(nova, 10), req.usuario.id]);
  // Desconecta os outros aparelhos e devolve um login novo para quem trocou a senha continuar usando
  await encerrarSessoes(pool, req.usuario.id);
  const [[atualizado]] = await pool.query(`${SQL_USUARIO} WHERE u.id = ?`, [req.usuario.id]);
  res.json({ token: emitirToken(atualizado), usuario: publico(atualizado) });
}));

privadas.get('/usuarios', exigirAdmin, rota(async (req, res) => {
  const [linhas] = await pool.query(
    'SELECT id, nome, email, perfil, ativo, criado_em FROM usuarios WHERE empresa_id = ? ORDER BY nome',
    [req.usuario.empresaId]
  );
  res.json(linhas.map(l => ({
    id: l.id, nome: l.nome, email: l.email, perfil: l.perfil, ativo: !!l.ativo,
    criadoEm: String(l.criado_em).replace(' ', 'T') + 'Z',
  })));
}));

privadas.post('/usuarios', exigirAdmin, rota(async (req, res) => {
  const nome = String(req.body?.nome ?? '').trim();
  const email = normalizarEmail(req.body?.email);
  const perfil = String(req.body?.perfil ?? '');
  const senha = String(req.body?.senha ?? '');
  if (nome.length < 3 || nome.length > 120) throw new ErroApi(400, 'Informe o nome completo.');
  validarEmail(email);
  if (!PERFIS.includes(perfil)) throw new ErroApi(400, 'Perfil inválido.');
  validarSenha(senha);
  const [ja] = await pool.query('SELECT 1 FROM usuarios WHERE email = ?', [email]);
  if (ja.length) throw new ErroApi(409, 'Já existe um usuário com este e-mail.');
  await financeiro.verificarLimite(req.usuario.empresaId, 'usuarios');
  const [r] = await pool.query(
    'INSERT INTO usuarios (empresa_id, nome, email, senha_hash, perfil) VALUES (?, ?, ?, ?, ?)',
    [req.usuario.empresaId, nome, email, await bcrypt.hash(senha, 10), perfil]
  );
  res.status(201).json({ id: r.insertId });
}));

privadas.patch('/usuarios/:id', exigirAdmin, rota(async (req, res) => {
  const id = Number(req.params.id);
  const [[alvo]] = await pool.query('SELECT * FROM usuarios WHERE id = ? AND empresa_id = ?', [id, req.usuario.empresaId]);
  if (!alvo) throw new ErroApi(404, 'Usuário não encontrado.');

  const mudancas = {};
  if (req.body?.nome !== undefined) {
    const nome = String(req.body.nome).trim();
    if (nome.length < 3 || nome.length > 120) throw new ErroApi(400, 'Informe o nome completo.');
    mudancas.nome = nome;
  }
  if (req.body?.perfil !== undefined) {
    if (!PERFIS.includes(req.body.perfil)) throw new ErroApi(400, 'Perfil inválido.');
    mudancas.perfil = req.body.perfil;
  }
  if (req.body?.ativo !== undefined) mudancas.ativo = req.body.ativo ? 1 : 0;
  // Reativar alguém conta no limite de usuários do plano
  if (mudancas.ativo === 1 && !alvo.ativo) await financeiro.verificarLimite(req.usuario.empresaId, 'usuarios');
  if (req.body?.senha !== undefined) {
    validarSenha(req.body.senha);
    mudancas.senha_hash = await bcrypt.hash(String(req.body.senha), 10);
  }

  // A empresa nunca pode ficar sem um administrador ativo
  const deixaDeSerAdmin = (mudancas.perfil && mudancas.perfil !== PERFIL_ADMIN) || mudancas.ativo === 0;
  if (alvo.perfil === PERFIL_ADMIN && alvo.ativo && deixaDeSerAdmin) {
    const [[{ n }]] = await pool.query(
      'SELECT COUNT(*) AS n FROM usuarios WHERE empresa_id = ? AND perfil = ? AND ativo = 1',
      [req.usuario.empresaId, PERFIL_ADMIN]
    );
    if (n <= 1) throw new ErroApi(400, 'A empresa precisa ter pelo menos um Administrador ativo.');
  }

  const cols = Object.keys(mudancas);
  if (cols.length) {
    await pool.query(`UPDATE usuarios SET ${cols.map(c => `\`${c}\` = ?`).join(', ')} WHERE id = ?`, [...Object.values(mudancas), id]);
  }
  // Senha trocada pelo Administrador: o usuário precisa entrar de novo com a senha nova
  if (mudancas.senha_hash) await encerrarSessoes(pool, id);
  res.status(204).end();
}));

module.exports = { publicas, privadas, exigirLogin, exigirAdmin, PERFIL_ADMIN };
