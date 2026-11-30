/**
 * Mapeamento entre os objetos do site (camelCase) e as tabelas do MySQL (snake_case).
 *
 * Cada campo é descrito como [coluna, tipo, modificador]:
 *   tipo:  'str' (texto) | 'num' | 'bool' | 'date' (YYYY-MM-DD) | 'datetime' (ISO 8601)
 *          | 'ref:<tabela>' (id de outro cadastro; vira NULL se o registro não existir)
 *   modificador (quando o valor no banco é NULL):
 *          '?'  → o campo é omitido do objeto (campos opcionais no site)
 *          '!'  → devolve texto vazio ''
 *          (nada) → devolve null
 *
 * `filhos` são listas que ficam em tabelas próprias (históricos, movimentações...).
 */
const ENTIDADES = {
  equipamentos: {
    tabela: 'equipamentos',
    campos: {
      codigo: ['codigo', 'str'],
      nome: ['nome', 'str'],
      categoria: ['categoria', 'str', '!'],
      fabricante: ['fabricante', 'str', '!'],
      modelo: ['modelo', 'str', '!'],
      numeroSerie: ['numero_serie', 'str', '!'],
      setor: ['setor', 'str', '!'],
      localizacao: ['localizacao', 'str', '!'],
      dataAquisicao: ['data_aquisicao', 'date', '!'],
      ultimaManutencao: ['ultima_manutencao', 'date', '!'],
      proximaManutencao: ['proxima_manutencao', 'date', '!'],
      situacao: ['situacao', 'str'],
      descricao: ['descricao', 'str', '!'],
      criadoEm: ['criado_em', 'datetime', '!'],
    },
    filhos: [],
  },

  tecnicos: {
    tabela: 'tecnicos',
    campos: {
      nome: ['nome', 'str'],
      matricula: ['matricula', 'str'],
      especialidade: ['especialidade', 'str', '!'],
      setor: ['setor', 'str', '!'],
      telefone: ['telefone', 'str', '!'],
      email: ['email', 'str', '!'],
      situacao: ['situacao', 'str'],
    },
    filhos: [],
  },

  'ordens-servico': {
    tabela: 'ordens_servico',
    campos: {
      numero: ['numero', 'str'],
      equipamentoId: ['equipamento_id', 'ref:equipamentos'],
      tipo: ['tipo', 'str'],
      descricao: ['descricao', 'str', '!'],
      tecnicoId: ['tecnico_id', 'ref:tecnicos'],
      prioridade: ['prioridade', 'str'],
      dataAbertura: ['data_abertura', 'datetime'],
      prazo: ['prazo', 'date', '!'],
      status: ['status', 'str'],
      dataConclusao: ['data_conclusao', 'datetime', '?'],
      chamadoId: ['chamado_id', 'ref:chamados', '?'],
    },
    filhos: [{
      prop: 'historico', tabela: 'os_historico', fk: 'ordem_servico_id',
      campos: {
        data: ['data', 'datetime'],
        acao: ['acao', 'str'],
        de: ['de', 'str', '?'],
        para: ['para', 'str', '?'],
        responsavel: ['responsavel', 'str'],
        observacao: ['observacao', 'str', '?'],
      },
    }],
  },

  chamados: {
    tabela: 'chamados',
    campos: {
      protocolo: ['protocolo', 'str'],
      solicitante: ['solicitante', 'str'],
      equipamentoId: ['equipamento_id', 'ref:equipamentos'],
      setor: ['setor', 'str', '!'],
      localizacao: ['localizacao', 'str', '!'],
      categoria: ['categoria', 'str', '!'],
      descricao: ['descricao', 'str', '!'],
      prioridade: ['prioridade', 'str'],
      dataHora: ['data_hora', 'datetime'],
      status: ['status', 'str'],
      ordemServicoId: ['ordem_servico_id', 'ref:ordens_servico', '?'],
    },
    filhos: [],
  },

  preventivas: {
    tabela: 'preventivas',
    campos: {
      equipamentoId: ['equipamento_id', 'ref:equipamentos'],
      tipoManutencao: ['tipo_manutencao', 'str'],
      dataProgramada: ['data_programada', 'date', '!'],
      tecnicoId: ['tecnico_id', 'ref:tecnicos'],
      frequencia: ['frequencia', 'str'],
      ultimaManutencao: ['ultima_manutencao', 'date'],
      proximaManutencao: ['proxima_manutencao', 'date', '!'],
      situacao: ['situacao', 'str'],
      observacoes: ['observacoes', 'str', '!'],
    },
    filhos: [{
      prop: 'execucoes', tabela: 'preventiva_execucoes', fk: 'preventiva_id',
      campos: {
        data: ['data', 'date'],
        responsavel: ['responsavel', 'str'],
        observacao: ['observacao', 'str', '?'],
      },
    }],
  },

  corretivas: {
    tabela: 'corretivas',
    campos: {
      equipamentoId: ['equipamento_id', 'ref:equipamentos'],
      descricaoFalha: ['descricao_falha', 'str', '!'],
      dataOcorrencia: ['data_ocorrencia', 'datetime'],
      prioridade: ['prioridade', 'str'],
      tecnicoId: ['tecnico_id', 'ref:tecnicos'],
      tempoParadaHoras: ['tempo_parada_horas', 'num'],
      causa: ['causa', 'str', '!'],
      solucao: ['solucao', 'str', '!'],
      status: ['status', 'str'],
      dataConclusao: ['data_conclusao', 'datetime', '?'],
      ordemServicoId: ['ordem_servico_id', 'ref:ordens_servico', '?'],
    },
    filhos: [{
      prop: 'andamento', tabela: 'corretiva_andamento', fk: 'corretiva_id',
      campos: {
        data: ['data', 'datetime'],
        status: ['status', 'str'],
        nota: ['nota', 'str', '!'],
        responsavel: ['responsavel', 'str'],
      },
    }],
  },

  pecas: {
    tabela: 'pecas',
    campos: {
      codigo: ['codigo', 'str'],
      nome: ['nome', 'str'],
      categoria: ['categoria', 'str', '!'],
      quantidade: ['quantidade', 'num'],
      estoqueMinimo: ['estoque_minimo', 'num'],
      unidade: ['unidade', 'str'],
      localizacao: ['localizacao', 'str', '!'],
      fornecedor: ['fornecedor', 'str', '!'],
    },
    filhos: [{
      prop: 'movimentacoes', tabela: 'estoque_movimentacoes', fk: 'peca_id',
      campos: {
        data: ['data', 'datetime'],
        tipo: ['tipo', 'str'],
        quantidade: ['quantidade', 'num'],
        saldo: ['saldo', 'num'],
        motivo: ['motivo', 'str'],
        responsavel: ['responsavel', 'str'],
        ordemServico: ['ordem_servico', 'str', '?'],
      },
    }],
  },

  sugestoes: {
    tabela: 'sugestoes',
    campos: {
      tipo: ['tipo', 'str'],
      modulo: ['modulo', 'str'],
      titulo: ['titulo', 'str'],
      descricao: ['descricao', 'str'],
      autorNome: ['autor_nome', 'str'],
      autorEmail: ['autor_email', 'str'],
      dataEnvio: ['data_envio', 'datetime'],
      status: ['status', 'str'],
      resposta: ['resposta', 'str', '?'],
      respondidoPor: ['respondido_por', 'str', '?'],
      dataResposta: ['data_resposta', 'datetime', '?'],
    },
    filhos: [],
  },
};

/** Ordem segura para importar/apagar (pais antes dos filhos). */
const ORDEM_RECURSOS = ['equipamentos', 'tecnicos', 'chamados', 'ordens-servico', 'preventivas', 'corretivas', 'pecas', 'sugestoes'];

module.exports = { ENTIDADES, ORDEM_RECURSOS };
