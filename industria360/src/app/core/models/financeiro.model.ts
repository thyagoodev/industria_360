/** Plano de assinatura da plataforma (limite null = ilimitado). */
export interface Plano {
  id: number;
  nome: string;
  descricao: string;
  valorMensal: number;
  limiteUsuarios: number | null;
  limiteEquipamentos: number | null;
  ativo: boolean;
  ordem: number;
}

export type StatusAssinatura = 'Teste' | 'Ativa' | 'Suspensa' | 'Cancelada';
export type StatusFatura = 'Em aberto' | 'Atrasada' | 'Paga' | 'Cancelada';

/** Assinatura da empresa logada (vem na carga inicial e na tela Financeiro). */
export interface Assinatura {
  planoId: number;
  planoNome: string;
  valorMensal: number;
  limiteUsuarios: number | null;
  limiteEquipamentos: number | null;
  status: StatusAssinatura;
  inicio: string;
  fimTeste: string | null;
  testeVencido: boolean;
  diaVencimento: number;
  /** Teste vencido, suspensa ou cancelada: o sistema fica somente para consulta. */
  bloqueada: boolean;
  uso: { usuarios: number; equipamentos: number };
}

export interface Fatura {
  id: number;
  empresaId: number;
  empresaNome?: string;
  planoNome: string;
  competencia: string;   // AAAA-MM
  valor: number;
  vencimento: string;    // AAAA-MM-DD
  status: StatusFatura;
  pagoEm: string | null;
  formaPagamento: string | null;
  /** O cliente avisou que pagou (aguarda conferência do dono da plataforma). */
  informadoEm: string | null;
  informadoForma: string | null;
  informadoObs: string | null;
}

/** Onde os clientes pagam: chave Pix e conta bancária da plataforma. */
export interface Recebimento {
  nomeRecebedor: string;
  documento: string;
  chavePix?: string;
  cidade: string;
  banco: string;
  agencia: string;
  conta: string;
  tipoConta: string;
  emailFinanceiro: string;
  instrucoes: string;
  temPix: boolean;
  temConta: boolean;
  formasPagamento?: string[];
}

/** Dados para pagar uma fatura (tela "Pagar"). */
export interface PagamentoFatura {
  fatura: Fatura;
  pix: { copiaECola: string; qrCode: string; identificador: string } | null;
  recebimento: Recebimento;
  formasPagamento: string[];
}

/** Linha da lista de assinantes (visão do dono da plataforma). */
export interface Assinante {
  empresaId: number;
  empresaNome: string;
  cnpj: string;
  contato: string | null;
  planoId: number | null;
  planoNome: string;
  valorMensal: number;
  status: StatusAssinatura | 'Sem assinatura';
  inicio: string | null;
  fimTeste: string | null;
  testeVencido: boolean;
  diaVencimento: number | null;
  usuarios: number;
  equipamentos: number;
}

export interface PainelFinanceiro {
  assinantes: Assinante[];
  faturas: Fatura[];
  formasPagamento: string[];
}
