/**
 * O que cada perfil pode fazer nos cadastros da empresa.
 *
 *   Administrador → tudo (inclui configurações, usuários, backup e financeiro)
 *   Planejamento  → cria, edita e exclui equipamentos, OS, chamados, preventivas,
 *                   corretivas, estoque e técnicos
 *   Técnico       → vê tudo; edita registros existentes (andamento e conclusão de OS
 *                   e corretivas, execução de preventiva, entrada/saída de peças);
 *                   abre chamados e registra falhas (corretivas); não exclui nada
 *   Operador      → vê tudo; só abre chamados
 *
 * O Técnico precisa editar registros de vários cadastros porque uma ação puxa outra:
 * iniciar uma OS muda a situação do técnico, executar uma preventiva atualiza o equipamento,
 * concluir uma OS resolve o chamado ligado a ela.
 *
 * Esta tabela é repetida no site (core/constants/permissoes.ts) só para esconder botões.
 * Quem garante a regra é a API.
 */
const RECURSOS = ['equipamentos', 'tecnicos', 'ordens-servico', 'chamados', 'preventivas', 'corretivas', 'pecas'];

const PERMISSOES = {
  Planejamento: { criar: RECURSOS, editar: RECURSOS, excluir: RECURSOS },
  'Técnico': { criar: ['chamados', 'corretivas'], editar: RECURSOS, excluir: [] },
  Operador: { criar: ['chamados'], editar: [], excluir: [] },
};

const VERBOS = { criar: 'criar', editar: 'alterar', excluir: 'excluir' };

/** @param {'criar'|'editar'|'excluir'} acao */
function pode(perfil, recurso, acao) {
  if (perfil === 'Administrador') return true;
  return !!PERMISSOES[perfil]?.[acao]?.includes(recurso);
}

function mensagemNegada(perfil, acao) {
  return `O perfil ${perfil} não tem permissão para ${VERBOS[acao] ?? acao} este registro. Fale com o Administrador.`;
}

module.exports = { pode, mensagemNegada, RECURSOS };
