/**
 * Acesso ao banco: converte objetos do site <-> linhas das tabelas,
 * usando o mapeamento de entidades.js.
 *
 * MULTIEMPRESA: toda leitura e escrita recebe o `empresaId` do usuário logado
 * e só enxerga/altera registros dessa empresa.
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
/**
 * Lista os registros de uma empresa.
 * `empresaId = null` lista de TODAS as empresas (usado só para o dono da plataforma
 * ver as sugestões) e inclui o nome da empresa em cada item.
 */
async function listar(recurso, empresaId, conn = pool) {
  const ent = entidade(recurso);
  const todas = empresaId === null;
  const [linhas] = await conn.query(
    `SELECT t.*, e.nome AS _empresa_nome FROM ${ent.tabela} t JOIN empresas e ON e.id = t.empresa_id
     ${todas ? '' : 'WHERE t.empresa_id = ?'} ORDER BY t.seq DESC`,
    todas ? [] : [empresaId]
  );
  const itens = linhas.map(l => ({
    id: l.id, ...linhaParaObjeto(l, ent.campos), ...(todas ? { empresaNome: l._empresa_nome } : {}),
  }));

  for (const f of ent.filhos) {
    const [filhas] = await conn.query(
      `SELECT f.* FROM ${f.tabela} f JOIN ${ent.tabela} p ON p.id = f.${f.fk}
       ${todas ? '' : 'WHERE p.empresa_id = ?'} ORDER BY f.${f.fk}, f.ordem`,
      todas ? [] : [empresaId]
    );
    const grupos = new Map();
    for (const l of filhas) {
      if (!grupos.has(l[f.fk])) grupos.set(l[f.fk], []);
      grupos.get(l[f.fk]).push(linhaParaObjeto(l, f.campos));
    }
    for (const item of itens) item[f.prop] = grupos.get(item.id) ?? [];
  }
  return itens;
}

async function obter(recurso, id, empresaId) {
  const ent = entidade(recurso);
  const [linhas] = await pool.query(`SELECT * FROM ${ent.tabela} WHERE id = ? AND empresa_id = ?`, [id, empresaId]);
  if (!linhas.length) throw new ErroApi(404, 'Registro não encontrado.');
  const item = { id, ...linhaParaObjeto(linhas[0], ent.campos) };
  for (const f of ent.filhos) {
    const [filhas] = await pool.query(`SELECT * FROM ${f.tabela} WHERE ${f.fk} = ? ORDER BY ordem`, [id]);
    item[f.prop] = filhas.map(l => linhaParaObjeto(l, f.campos));
  }
  return item;
}

/** Empresa dona de um registro (ou null se não existir). */
async function empresaDoRegistro(recurso, id) {
  const ent = entidade(recurso);
  const [[l]] = await pool.query(`SELECT empresa_id FROM ${ent.tabela} WHERE id = ?`, [id]);
  return l ? l.empresa_id : null;
}

// ---------------------------------------------------------------------
// Escrita
// ---------------------------------------------------------------------
async function referenciaExiste(conn, tabela, id, empresaId) {
  const [r] = await conn.query(`SELECT 1 FROM ${tabela} WHERE id = ? AND empresa_id = ? LIMIT 1`, [id, empresaId]);
  return r.length > 0;
}

/**
 * Grava um registro completo (cria se não existir, atualiza se existir)
 * e substitui as listas filhas (histórico, movimentações...).
 */
async function gravar(conn, recurso, item, empresaId, { verificarReferencias = true } = {}) {
  const ent = entidade(recurso);
  if (!item || typeof item !== 'object') throw new ErroApi(400, 'Corpo da requisição inválido.');
  if (!ID_VALIDO.test(String(item.id ?? ''))) throw new ErroApi(400, 'Identificador (id) inválido.');

  const colunas = ['id', 'empresa_id'];
  const valores = [item.id, empresaId];
  for (const [prop, [coluna, tipo, mod]] of Object.entries(ent.campos)) {
    let v = paraBanco(item[prop], tipo.startsWith('ref:') ? 'ref' : tipo);
    if (v === null && tipo === 'str' && mod === '!') v = '';
    if (v !== null && tipo.startsWith('ref:') && verificarReferencias) {
      // Referência a registro excluído (ou de outra empresa): grava como "sem vínculo"
      if (!(await referenciaExiste(conn, tipo.slice(4), v, empresaId))) v = null;
    }
    colunas.push(coluna);
    valores.push(v);
  }

  // Atualiza se o id já existe; senão, insere. (Não usamos ON DUPLICATE KEY porque
  // ele também dispararia em códigos únicos repetidos, sobrescrevendo outro registro.)
  const [existe] = await conn.query(`SELECT empresa_id FROM ${ent.tabela} WHERE id = ? FOR UPDATE`, [item.id]);
  if (existe.length) {
    if (existe[0].empresa_id !== empresaId) throw new ErroApi(404, 'Registro não encontrado.');
    await conn.query(
      `UPDATE ${ent.tabela} SET ${colunas.slice(2).map(c => `\`${c}\` = ?`).join(', ')} WHERE id = ?`,
      [...valores.slice(2), item.id]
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

async function salvar(recurso, id, item, empresaId) {
  if (item?.id !== id) throw new ErroApi(400, 'O id do corpo não confere com o id da URL.');
  await transacao(conn => gravar(conn, recurso, item, empresaId));
  return obter(recurso, id, empresaId);
}

async function excluir(recurso, id, empresaId) {
  const ent = entidade(recurso);
  await pool.query(`DELETE FROM ${ent.tabela} WHERE id = ? AND empresa_id = ?`, [id, empresaId]);
}

// ---------------------------------------------------------------------
// Configuração (uma linha por empresa + listas auxiliares + prioridades)
// O nome da empresa e o CNPJ ficam na tabela `empresas`.
// ---------------------------------------------------------------------
const LISTAS = ['setores', 'categoriasEquipamento', 'categoriasChamado', 'categoriasPeca', 'especialidades'];

async function obterConfiguracao(empresaId, conn = pool) {
  const [[e]] = await conn.query('SELECT nome, cnpj FROM empresas WHERE id = ?', [empresaId]);
  const [[c]] = await conn.query('SELECT * FROM configuracao WHERE empresa_id = ?', [empresaId]);
  const [aux] = await conn.query('SELECT tipo, nome FROM cadastros_auxiliares WHERE empresa_id = ? ORDER BY tipo, ordem', [empresaId]);
  const [prio] = await conn.query('SELECT nome, cor, prazo_horas FROM prioridades WHERE empresa_id = ? ORDER BY ordem', [empresaId]);
  const cfg = {
    empresa: e?.nome ?? '',
    cnpj: e?.cnpj ?? '',
    unidade: c?.unidade ?? '',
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

async function gravarConfiguracao(conn, cfg, empresaId) {
  if (!cfg || typeof cfg !== 'object') throw new ErroApi(400, 'Configuração inválida.');
  const nomeEmpresa = String(cfg.empresa ?? '').trim();
  if (nomeEmpresa) {
    await conn.query('UPDATE empresas SET nome = ?, cnpj = ? WHERE id = ?', [nomeEmpresa.slice(0, 150), String(cfg.cnpj ?? '').slice(0, 20), empresaId]);
  }
  await conn.query(
    `INSERT INTO configuracao (empresa_id, unidade, endereco, tema, dias_alerta_preventiva,
       atraso_automatico_os, exibir_aviso_demo, horas_operacao_dia)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) AS novo
     ON DUPLICATE KEY UPDATE unidade = novo.unidade, endereco = novo.endereco, tema = novo.tema,
       dias_alerta_preventiva = novo.dias_alerta_preventiva, atraso_automatico_os = novo.atraso_automatico_os,
       exibir_aviso_demo = novo.exibir_aviso_demo, horas_operacao_dia = novo.horas_operacao_dia`,
    [
      empresaId, String(cfg.unidade ?? ''), String(cfg.endereco ?? ''),
      cfg.tema === 'light' ? 'light' : 'dark',
      Number(cfg.diasAlertaPreventiva) || 7,
      cfg.atrasoAutomaticoOS === false ? 0 : 1,
      cfg.exibirAvisoDemo ? 1 : 0,
      Number(cfg.horasOperacaoDia) || 24,
    ]
  );

  await conn.query('DELETE FROM cadastros_auxiliares WHERE empresa_id = ?', [empresaId]);
  const aux = [];
  for (const l of LISTAS) {
    const vistos = new Set();
    (Array.isArray(cfg[l]) ? cfg[l] : []).forEach((nome, i) => {
      const n = String(nome).trim();
      if (n && !vistos.has(n.toLowerCase())) { vistos.add(n.toLowerCase()); aux.push([empresaId, l, n, i]); }
    });
  }
  if (aux.length) await conn.query('INSERT INTO cadastros_auxiliares (empresa_id, tipo, nome, ordem) VALUES ?', [aux]);

  await conn.query('DELETE FROM prioridades WHERE empresa_id = ?', [empresaId]);
  const vistas = new Set();
  const prio = (Array.isArray(cfg.prioridades) ? cfg.prioridades : [])
    .filter(p => p && String(p.nome ?? '').trim())
    .filter(p => { const k = String(p.nome).trim().toLowerCase(); if (vistas.has(k)) return false; vistas.add(k); return true; })
    .map((p, i) => [empresaId, String(p.nome).trim(), String(p.cor || '#64748B').slice(0, 7), Math.max(1, Number(p.prazoHoras) || 1), i]);
  if (prio.length) await conn.query('INSERT INTO prioridades (empresa_id, nome, cor, prazo_horas, ordem) VALUES ?', [prio]);
}

async function salvarConfiguracao(cfg, empresaId) {
  await transacao(conn => gravarConfiguracao(conn, cfg, empresaId));
  return obterConfiguracao(empresaId);
}

// ---------------------------------------------------------------------
// Todos os dados (carga inicial do site, backup, importação e limpeza)
// ---------------------------------------------------------------------
async function todosOsDados(empresaId, { sugestoesDeTodas = false, incluirSugestoes = true } = {}) {
  const dados = { configuracao: await obterConfiguracao(empresaId) };
  for (const r of incluirSugestoes ? ORDEM_RECURSOS : RECURSOS_DA_EMPRESA) {
    dados[r] = await listar(r, r === 'sugestoes' && sugestoesDeTodas ? null : empresaId);
  }
  return dados;
}

/** Remove vínculos com registros que não existem (ou são de outra empresa). */
async function limparReferencias(conn, empresaId) {
  for (const ent of Object.values(ENTIDADES)) {
    for (const [coluna, tipo] of Object.values(ent.campos)) {
      if (!tipo.startsWith('ref:')) continue;
      const alvo = tipo.slice(4);
      await conn.query(
        `UPDATE ${ent.tabela} t LEFT JOIN ${alvo} r ON t.\`${coluna}\` = r.id AND r.empresa_id = t.empresa_id
         SET t.\`${coluna}\` = NULL WHERE t.empresa_id = ? AND t.\`${coluna}\` IS NOT NULL AND r.id IS NULL`,
        [empresaId]
      );
    }
  }
}

/**
 * Registros operacionais da empresa (entram em "apagar tudo", backup e importação).
 * As sugestões ficam de fora: são mensagens para o dono da plataforma.
 */
const RECURSOS_DA_EMPRESA = ORDEM_RECURSOS.filter(r => r !== 'sugestoes');

/** Apaga os registros da empresa (as listas filhas saem junto, por ON DELETE CASCADE). */
async function apagarRegistros(conn, empresaId) {
  for (const r of [...RECURSOS_DA_EMPRESA].reverse()) {
    await conn.query(`DELETE FROM ${ENTIDADES[r].tabela} WHERE empresa_id = ?`, [empresaId]);
  }
}

/** Apaga todos os registros e listas da empresa (mantém a empresa, a unidade e os usuários). */
async function apagarTudo(empresaId) {
  await transacao(async conn => {
    await apagarRegistros(conn, empresaId);
    await conn.query('DELETE FROM cadastros_auxiliares WHERE empresa_id = ?', [empresaId]);
    await conn.query('DELETE FROM prioridades WHERE empresa_id = ?', [empresaId]);
  });
}

/** Substitui todos os dados da empresa pelo conteúdo de um backup. */
async function importar(backup, empresaId) {
  if (!backup || backup._sistema !== 'INDUSTRIA360') throw new ErroApi(400, 'Arquivo de backup inválido.');
  await transacao(async conn => {
    await apagarRegistros(conn, empresaId);
    if (backup.configuracao) await gravarConfiguracao(conn, backup.configuracao, empresaId);
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    try {
      for (const r of RECURSOS_DA_EMPRESA) {
        const lista = Array.isArray(backup[r]) ? backup[r] : [];
        // Grava do mais antigo para o mais novo, preservando a ordem da lista
        for (const item of [...lista].reverse()) {
          try {
            await gravar(conn, r, item, empresaId, { verificarReferencias: false });
          } catch (e) {
            if (e instanceof ErroApi && e.status === 404) {
              throw new ErroApi(409, 'Este backup contém registros que pertencem a outra empresa deste banco.');
            }
            throw e;
          }
        }
      }
    } finally {
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    }
    await limparReferencias(conn, empresaId);
  });
}

module.exports = {
  ErroApi, ENTIDADES, listar, obter, empresaDoRegistro, salvar, excluir,
  obterConfiguracao, salvarConfiguracao, todosOsDados, apagarTudo, importar,
};
