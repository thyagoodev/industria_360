import { RecursoApi } from '../services/api.service';

export type AcaoPermissao = 'criar' | 'editar' | 'excluir';

/** Cadastros controlados por perfil (sugestões têm regras próprias). */
const RECURSOS: RecursoApi[] = ['equipamentos', 'tecnicos', 'ordens-servico', 'chamados', 'preventivas', 'corretivas', 'pecas'];

/**
 * O que cada perfil pode fazer. Cópia da tabela da API (api/src/permissoes.js):
 * aqui serve só para esconder botões; quem garante a regra é a API.
 *
 *   Administrador → tudo
 *   Planejamento  → cria, edita e exclui os cadastros (não mexe em configurações nem usuários)
 *   Técnico       → edita registros existentes, abre chamados e registra falhas; não exclui
 *   Operador      → só abre chamados
 */
const PERMISSOES: Record<string, Record<AcaoPermissao, RecursoApi[]>> = {
  Planejamento: { criar: RECURSOS, editar: RECURSOS, excluir: RECURSOS },
  'Técnico': { criar: ['chamados', 'corretivas'], editar: RECURSOS, excluir: [] },
  Operador: { criar: ['chamados'], editar: [], excluir: [] },
};

export function perfilPode(perfil: string | undefined, recurso: RecursoApi, acao: AcaoPermissao): boolean {
  if (perfil === 'Administrador') return true;
  if (recurso === 'sugestoes') return true;
  return !!perfil && !!PERMISSOES[perfil]?.[acao]?.includes(recurso);
}
