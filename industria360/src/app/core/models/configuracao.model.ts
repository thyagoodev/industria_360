export interface PrioridadeConfig {
  nome: string;
  cor: string; // hexadecimal
  prazoHoras: number; // SLA sugerido para OS
}

export interface Configuracao {
  empresa: string;
  unidade: string;
  cnpj: string;
  endereco: string;
  setores: string[];
  categoriasEquipamento: string[];
  categoriasChamado: string[];
  categoriasPeca: string[];
  especialidades: string[];
  prioridades: PrioridadeConfig[];
  // Configurações gerais
  tema: 'dark' | 'light';
  diasAlertaPreventiva: number;
  atrasoAutomaticoOS: boolean;
  exibirAvisoDemo: boolean;
  horasOperacaoDia: number; // base para indicadores de disponibilidade
}

/** Usuário logado (devolvido pela API no login/cadastro). */
export interface Usuario {
  id: number;
  nome: string;
  email: string;
  perfil: string;
  empresaId: number;
  empresaNome: string;
  /** Primeira conta da plataforma: vê as sugestões de todas as empresas. */
  donoPlataforma: boolean;
}

/** Sessão salva no navegador: token JWT + usuário. */
export interface Sessao {
  token: string;
  usuario: Usuario;
}

/** Usuário da equipe, na tela de gestão de usuários. */
export interface UsuarioEquipe {
  id: number;
  nome: string;
  email: string;
  perfil: string;
  ativo: boolean;
  criadoEm: string;
}

/** Dados do formulário "Cadastrar empresa". */
export interface CadastroEmpresa {
  empresa: string;
  cnpj: string;
  nome: string;
  email: string;
  senha: string;
}
