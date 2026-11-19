/**
 * Acesso ao banco: converte objetos do site <-> linhas das tabelas,
 * usando o mapeamento de entidades.js.
 */
const { pool, transacao } = require('./db');
const { ENTIDADES, ORDEM_RECURSOS } = require('./entidades');

class ErroApi extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

const ID_VALIDO = /^[A-Za-z0-9_-]{1,40}$/;

function entidade(recurso) {
  const e = ENTIDADES[recurso];
  if (!e) throw new ErroApi(404, `Recurso "${recurso}" não existe.`);
  return e;
}

// ---------------------------------------------------------------------
// Conversão de valores
// ---------------------------------------------------------------------
function paraBanco(valor, tipo) {
  if (tipo === 'str') return valor === undefined || valor === null ? null : String(valor);
  if (valor === undefined || valor === null || valor === '') return null;
  if (tipo === 'num') {
    const n = Number(valor);
    return Number.isFinite(n) ? n : null;
  }
  if (tipo === 'bool') return valor ? 1 : 0;
  if (tipo === 'date') return /^\d{4}-\d{2}-\d{2}/.test(String(valor)) ? String(valor).slice(0, 10) : null;
  if (tipo === 'datetime') {
    const d = new Date(valor);
    return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 23).replace('T', ' ');
  }
  return String(valor); // ref
}

function paraApi(valor, tipo) {
  if (valor === null || valor === undefined) return null;
  if (tipo === 'bool') return !!valor;
  if (tipo === 'datetime') return String(valor).replace(' ', 'T') + 'Z';
  return valor;
}

function linhaParaObjeto(linha, campos) {
  const obj = {};
  for (const [prop, [coluna, tipo, mod]] of Object.entries(campos)) {
    const v = paraApi(linha[coluna], tipo);
    if (v === null) {
      if (mod === '?') continue;
      obj[prop] = mod === '!' ? '' : null;
    } else {
      obj[prop] = v;
    }
  }
  return obj;
}

// ---------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------
async function listar(recurso, conn = pool) {
  const ent = entidade(recurso);
  const [linhas] = await conn.query(`SELECT * FROM ${ent.tabela} ORDER BY seq DESC`);
  const itens = linhas.map(l => ({ id: l.id, ...linhaParaObjeto(l, ent.campos) }));

  for (const f of ent.filhos) {
    const [filhas] = await conn.query(`SELECT * FROM ${f.tabela} ORDER BY ${f.fk}, ordem`);
    const grupos = new Map();
    for (const l of filhas) {
      if (!grupos.has(l[f.fk])) grupos.set(l[f.fk], []);
      grupos.get(l[f.fk]).push(linhaParaObjeto(l, f.campos));
    }
    for (const item of itens) item[f.prop] = grupos.get(item.id) ?? [];
  }
  return itens;
}

async function obter(recurso, id) {
  const ent = entidade(recurso);
  const [linhas] = await pool.query(`SELECT * FROM ${ent.tabela} WHERE id = ?`, [id]);
  if (!linhas.length) throw new ErroApi(404, 'Registro não encontrado.');
  const item = { id, ...linhaParaObjeto(linhas[0], ent.campos) };
  for (const f of ent.filhos) {
    const [filhas] = await pool.query(`SELECT * FROM ${f.tabela} WHERE ${f.fk} = ? ORDER BY ordem`, [id]);
    item[f.prop] = filhas.map(l => linhaParaObjeto(l, f.campos));
  }
  return item;
}

// ---------------------------------------------------------------------
// Escrita
// ---------------------------------------------------------------------
async function referenciaExiste(conn, tabela, id) {
  const [r] = await conn.query(`SELECT 1 FROM ${tabela} WHERE id = ? LIMIT 1`, [id]);
  return r.length > 0;
}

/**
 * Grava um registro completo (cria se não existir, atualiza se existir)
 * e substitui as listas filhas (histórico, movimentações...).
 */
async function gravar(conn, recurso, item, { verificarReferencias = true } = {}) {
  const ent = entidade(recurso);
  if (!item || typeof item !== 'object') throw new ErroApi(400, 'Corpo da requisição inválido.');
  if (!ID_VALIDO.test(String(item.id ?? ''))) throw new ErroApi(400, 'Identificador (id) inválido.');

  const colunas = ['id'];
  const valores = [item.id];
  for (const [prop, [coluna, tipo, mod]] of Object.entries(ent.campos)) {
    let v = paraBanco(item[prop], tipo.startsWith('ref:') ? 'ref' : tipo);
    if (v === null && tipo === 'str' && mod === '!') v = '';
    if (v !== null && tipo.startsWith('ref:') && verificarReferencias) {
      // Referência a um registro que foi excluído: grava como "sem vínculo"
      if (!(await referenciaExiste(conn, tipo.slice(4), v))) v = null;
    }
    colunas.push(coluna);
    valores.push(v);
  }

  // Atualiza se o id já existe; senão, insere. (Não usamos ON DUPLICATE KEY porque
  // ele também dispararia em códigos únicos repetidos, sobrescrevendo outro registro.)
  const [existe] = await conn.query(`SELECT 1 FROM ${ent.tabela} WHERE id = ? FOR UPDATE`, [item.id]);
  if (existe.length) {
    await conn.query(
      `UPDATE ${ent.tabela} SET ${colunas.slice(1).map(c => `\`${c}\` = ?`).join(', ')} WHERE id = ?`,
      [...valores.slice(1), item.id]
    );
  } else {
    await conn.query(
      `INSERT INTO ${ent.tabela} (${colunas.map(c => `\`${c}\``).join(', ')}) VALUES (${colunas.map(() => '?').join(', ')})`,
      valores
    );
  }

  for (const f of ent.filhos) {
    await conn.query(`DELETE FROM ${f.tabela} WHERE ${f.fk} = ?`, [item.id]);
    const lista = Array.isArray(item[f.prop]) ? item[f.prop] : [];
    if (!lista.length) continue;
    const cols = [f.fk, 'ordem', ...Object.values(f.campos).map(c => c[0])];
    const linhas = lista.map((filho, i) => [
      item.id, i, ...Object.entries(f.campos).map(([prop, [, tipo, mod]]) => {
        const v = paraBanco(filho?.[prop], tipo);
        return v === null && tipo === 'str' && mod === '!' ? '' : v;
      }),
    ]);
    await conn.query(`INSERT INTO ${f.tabela} (${cols.map(c => `\`${c}\``).join(', ')}) VALUES ?`, [linhas]);
  }
}

async function salvar(recurso, id, item) {
  if (item?.id !== id) throw new ErroApi(400, 'O id do corpo não confere com o id da URL.');
  await transacao(conn => gravar(conn, recurso, item));
  return obter(recurso, id);
}

async function excluir(recurso, id) {
  const ent = entidade(recurso);
  await pool.query(`DELETE FROM ${ent.tabela} WHERE id = ?`, [id]);
}

// ---------------------------------------------------------------------
// Configuração (linha única + listas auxiliares + prioridades)
// ---------------------------------------------------------------------
const LISTAS = ['setores', 'categoriasEquipamento', 'categoriasChamado', 'categoriasPeca', 'especialidades'];

async function obterConfiguracao(conn = pool) {
  const [[c]] = await conn.query('SELECT * FROM configuracao WHERE id = 1');
  const [aux] = await conn.query('SELECT tipo, nome FROM cadastros_auxiliares ORDER BY tipo, ordem');
  const [prio] = await conn.query('SELECT nome, cor, prazo_horas FROM prioridades ORDER BY ordem');
  const cfg = {
    empresa: c?.empresa ?? '',
    unidade: c?.unidade ?? '',
    cnpj: c?.cnpj ?? '',
    endereco: c?.endereco ?? '',
    tema: c?.tema ?? 'dark',
    diasAlertaPreventiva: c?.dias_alerta_preventiva ?? 7,
    atrasoAutomaticoOS: !!(c?.atraso_automatico_os ?? 1),
    exibirAvisoDemo: !!(c?.exibir_aviso_demo ?? 0),
    horasOperacaoDia: c?.horas_operacao_dia ?? 24,
    prioridades: prio.map(p => ({ nome: p.nome, cor: p.cor, prazoHoras: p.prazo_horas })),
  };
  for (const l of LISTAS) cfg[l] = aux.filter(a => a.tipo === l).map(a => a.nome);
  return cfg;
}

async function gravarConfiguracao(conn, cfg) {
  if (!cfg || typeof cfg !== 'object') throw new ErroApi(400, 'Configuração inválida.');
  await conn.query(
    `INSERT INTO configuracao (id, empresa, unidade, cnpj, endereco, tema, dias_alerta_preventiva,
       atraso_automatico_os, exibir_aviso_demo, horas_operacao_dia)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?) AS novo
     ON DUPLICATE KEY UPDATE empresa = novo.empresa, unidade = novo.unidade, cnpj = novo.cnpj,
       endereco = novo.endereco, tema = novo.tema, dias_alerta_preventiva = novo.dias_alerta_preventiva,
       atraso_automatico_os = novo.atraso_automatico_os, exibir_aviso_demo = novo.exibir_aviso_demo,
       horas_operacao_dia = novo.horas_operacao_dia`,
    [
      String(cfg.empresa ?? ''), String(cfg.unidade ?? ''), String(cfg.cnpj ?? ''), String(cfg.endereco ?? ''),
      cfg.tema === 'light' ? 'light' : 'dark',
      Number(cfg.diasAlertaPreventiva) || 7,
      cfg.atrasoAutomaticoOS === false ? 0 : 1,
      cfg.exibirAvisoDemo ? 1 : 0,
      Number(cfg.horasOperacaoDia) || 24,
    ]
  );

  await conn.query('DELETE FROM cadastros_auxiliares');
  const aux = [];
  for (const l of LISTAS) {
    const vistos = new Set();
    (Array.isArray(cfg[l]) ? cfg[l] : []).forEach((nome, i) => {
      const n = String(nome).trim();
      if (n && !vistos.has(n.toLowerCase())) { vistos.add(n.toLowerCase()); aux.push([l, n, i]); }
    });
  }
  if (aux.length) await conn.query('INSERT INTO cadastros_auxiliares (tipo, nome, ordem) VALUES ?', [aux]);

  await conn.query('DELETE FROM prioridades');
  const prio = (Array.isArray(cfg.prioridades) ? cfg.prioridades : [])
    .filter(p => p && String(p.nome ?? '').trim())
    .map((p, i) => [String(p.nome).trim(), String(p.cor || '#64748B').slice(0, 7), Math.max(1, Number(p.prazoHoras) || 1), i]);
  if (prio.length) await conn.query('INSERT INTO prioridades (nome, cor, prazo_horas, ordem) VALUES ?', [prio]);
}

async function salvarConfiguracao(cfg) {
  await transacao(conn => gravarConfiguracao(conn, cfg));
  return obterConfiguracao();
}

// ---------------------------------------------------------------------
// Todos os dados (carga inicial do site, backup, importação e limpeza)
// ---------------------------------------------------------------------
async function todosOsDados() {
  const dados = { configuracao: await obterConfiguracao() };
  for (const r of ORDEM_RECURSOS) dados[r] = await listar(r);
  return dados;
}

/** Remove vínculos com registros que não existem mais (usado após importar). */
async function limparReferencias(conn) {
  for (const ent of Object.values(ENTIDADES)) {
    for (const [coluna, tipo] of Object.values(ent.campos)) {
      if (!tipo.startsWith('ref:')) continue;
      const alvo = tipo.slice(4);
      await conn.query(
        `UPDATE ${ent.tabela} t LEFT JOIN ${alvo} r ON t.\`${coluna}\` = r.id
         SET t.\`${coluna}\` = NULL WHERE t.\`${coluna}\` IS NOT NULL AND r.id IS NULL`
      );
    }
  }
}

async function apagarRegistros(conn) {
  await conn.query('SET FOREIGN_KEY_CHECKS = 0');
  try {
    for (const r of [...ORDEM_RECURSOS].reverse()) {
      const ent = ENTIDADES[r];
      for (const f of ent.filhos) await conn.query(`DELETE FROM ${f.tabela}`);
      await conn.query(`DELETE FROM ${ent.tabela}`);
    }
  } finally {
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  }
}

/** Apaga todos os registros e volta a configuração ao padrão (usuários são mantidos). */
async function apagarTudo() {
  await transacao(async conn => {
    await apagarRegistros(conn);
    await conn.query('DELETE FROM cadastros_auxiliares');
    await conn.query('DELETE FROM prioridades');
    await conn.query('DELETE FROM configuracao');
    await conn.query('INSERT INTO configuracao (id) VALUES (1)');
  });
}

/**
 * Substitui todos os dados pelo conteúdo de um backup.
 * Aceita tanto o backup gerado pela API quanto o antigo backup do navegador (localStorage).
 */
async function importar(backup) {
  if (!backup || backup._sistema !== 'INDUSTRIA360') throw new ErroApi(400, 'Arquivo de backup inválido.');
  await transacao(async conn => {
    await apagarRegistros(conn);
    if (backup.configuracao) await gravarConfiguracao(conn, backup.configuracao);
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    try {
      for (const r of ORDEM_RECURSOS) {
        const lista = Array.isArray(backup[r]) ? backup[r] : [];
        // Grava do mais antigo para o mais novo, preservando a ordem da lista
        for (const item of [...lista].reverse()) await gravar(conn, r, item, { verificarReferencias: false });
      }
    } finally {
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    }
    await limparReferencias(conn);
  });
}

module.exports = {
  ErroApi, ENTIDADES, listar, obter, salvar, excluir,
  obterConfiguracao, salvarConfiguracao, todosOsDados, apagarTudo, importar,
};
