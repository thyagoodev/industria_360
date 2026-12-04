/**
 * Segurança do Trabalho na manutenção: Normas Regulamentadoras (NRs) do MTE.
 *
 * Base de consulta usada para sugerir, em cada ordem de serviço, preventiva ou corretiva,
 * quais NRs se aplicam e quais cuidados tomar. As NRs são escolhidas por:
 *   1. tipo de manutenção (Corretiva, Preventiva, Preditiva, Inspeção, Melhoria);
 *   2. palavras-chave no equipamento (nome, categoria, descrição) e na descrição do serviço.
 *
 * É uma orientação de referência: não substitui a Análise de Risco (APR), o PGR
 * e o SESMT/engenheiro de segurança da empresa. Textos oficiais em LINK_NRS_OFICIAIS.
 */

export type CodigoNR = 'NR-1' | 'NR-6' | 'NR-10' | 'NR-11' | 'NR-12' | 'NR-13' | 'NR-20' | 'NR-26' | 'NR-33' | 'NR-35';

export interface NormaNR {
  codigo: CodigoNR;
  titulo: string;
  /** Em que situação da manutenção a norma entra. */
  quandoAplica: string;
  /** Principais exigências e boas práticas na manutenção. */
  recomendacoes: string[];
  /** EPIs/EPCs usuais (a definição final vem da análise de risco). */
  protecao: string[];
  /** Capacitação ou habilitação exigida de quem executa. */
  capacitacao: string;
  /** Normas de risco alto aparecem em destaque. */
  risco: 'alto' | 'medio' | 'geral';
}

export const LINK_NRS_OFICIAIS =
  'https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-partitaria-permanente/normas-regulamentadora/normas-regulamentadoras-vigentes';

export const NORMAS: Record<CodigoNR, NormaNR> = {
  'NR-1': {
    codigo: 'NR-1',
    titulo: 'Disposições Gerais e Gerenciamento de Riscos Ocupacionais (GRO/PGR)',
    quandoAplica: 'Toda atividade de manutenção: o serviço precisa estar coberto pelo inventário de riscos do PGR.',
    recomendacoes: [
      'Fazer a Análise de Risco (APR) da tarefa antes de começar, principalmente em serviços não rotineiros.',
      'Conferir se o risco da atividade está no inventário de riscos do PGR da empresa; se não estiver, avisar o SESMT.',
      'Informar o trabalhador sobre os riscos e as medidas de prevenção (ordem de serviço de segurança).',
      'Considerar também fatores psicossociais (pressão por prazo, jornada, trabalho isolado), incluídos no GRO pela atualização em vigor desde maio de 2026.',
      'Garantir o direito de recusa: o trabalhador pode interromper a tarefa diante de risco grave e iminente.',
    ],
    protecao: ['Medidas coletivas antes das individuais (hierarquia de controle)'],
    capacitacao: 'Treinamento sobre os riscos da função, com registro (pode ser aproveitado entre empresas, conforme a NR-1).',
    risco: 'geral',
  },
  'NR-6': {
    codigo: 'NR-6',
    titulo: 'Equipamentos de Proteção Individual (EPI)',
    quandoAplica: 'Sempre que o risco não puder ser eliminado por medidas coletivas ou administrativas.',
    recomendacoes: [
      'Usar somente EPI com Certificado de Aprovação (CA) válido e adequado ao risco da tarefa.',
      'Registrar a entrega do EPI ao técnico (ficha ou sistema) e orientar o uso, a guarda e a conservação.',
      'Inspecionar o EPI antes do uso; substituir imediatamente se estiver danificado ou vencido.',
    ],
    protecao: ['Capacete', 'Óculos de segurança', 'Luvas adequadas ao risco', 'Calçado de segurança', 'Protetor auricular'],
    capacitacao: 'Orientação sobre uso correto, limitações e conservação de cada EPI.',
    risco: 'geral',
  },
  'NR-10': {
    codigo: 'NR-10',
    titulo: 'Segurança em Instalações e Serviços em Eletricidade',
    quandoAplica: 'Serviços em painéis, motores, inversores, quadros, subestações ou qualquer circuito elétrico, incluindo termografia em painéis energizados.',
    recomendacoes: [
      'Trabalhar desenergizado sempre que possível, seguindo a sequência: seccionamento, impedimento de reenergização, constatação da ausência de tensão, aterramento temporário, proteção dos elementos energizados próximos e sinalização de impedimento.',
      'Aplicar bloqueio e etiquetagem (cadeado + etiqueta com nome, data e motivo) no ponto de seccionamento.',
      'Somente profissional qualificado, habilitado ou capacitado e autorizado pela empresa pode intervir.',
      'Serviço com equipamento energizado só com procedimento específico, ferramentas isoladas e vestimenta adequada ao arco elétrico.',
      'Manter os diagramas unifilares e o Prontuário de Instalações Elétricas atualizados após a intervenção.',
    ],
    protecao: ['Vestimenta antichama (ATPV adequado)', 'Luvas isolantes com luva de cobertura', 'Protetor facial contra arco', 'Ferramentas isoladas', 'Detector de tensão', 'Kit de bloqueio (cadeado e etiqueta)'],
    capacitacao: 'Curso NR-10 Básico (40 h) com reciclagem a cada 2 anos; curso SEP (40 h) para o Sistema Elétrico de Potência.',
    risco: 'alto',
  },
  'NR-11': {
    codigo: 'NR-11',
    titulo: 'Transporte, Movimentação, Armazenagem e Manuseio de Materiais',
    quandoAplica: 'Manutenção em empilhadeiras, pontes rolantes, talhas e guindastes, ou quando a tarefa exige içar ou movimentar cargas pesadas.',
    recomendacoes: [
      'Operar equipamentos de movimentação somente com operador treinado e identificado (cartão de identificação com foto e validade).',
      'Respeitar a capacidade máxima de carga indicada no equipamento.',
      'Inspecionar cabos, correntes, ganchos e cintas antes de içar; descartar acessórios danificados.',
      'Isolar a área abaixo da carga suspensa; ninguém deve permanecer sob a carga.',
    ],
    protecao: ['Capacete com jugular', 'Luvas de vaqueta', 'Calçado com biqueira', 'Isolamento e sinalização da área'],
    capacitacao: 'Treinamento específico do operador do equipamento de transporte.',
    risco: 'medio',
  },
  'NR-12': {
    codigo: 'NR-12',
    titulo: 'Segurança no Trabalho em Máquinas e Equipamentos',
    quandoAplica: 'Toda manutenção, inspeção, ajuste ou limpeza em máquinas e equipamentos.',
    recomendacoes: [
      'Executar a manutenção com a máquina parada e todas as fontes de energia isoladas e descarregadas (elétrica, pneumática, hidráulica, mecânica e térmica).',
      'Bloquear na posição desligado e sinalizar com etiqueta (LOTO), impedindo a religação acidental.',
      'Travar mecanicamente partes suspensas, basculantes ou sustentadas por sistemas hidráulicos e pneumáticos.',
      'Ao terminar, recolocar todas as proteções e testar os dispositivos de segurança (parada de emergência, intertravamentos, cortinas de luz) antes de liberar a máquina.',
      'Registrar a manutenção preventiva e corretiva em livro, ficha ou sistema informatizado. O histórico da OS no INDUSTRIA360 serve para isso.',
    ],
    protecao: ['Kit de bloqueio (cadeado, garra multibloqueio e etiqueta)', 'Luvas contra cortes', 'Óculos de segurança', 'Calçado de segurança'],
    capacitacao: 'Capacitação específica para manutenção da máquina, com o trabalhador formalmente autorizado.',
    risco: 'alto',
  },
  'NR-13': {
    codigo: 'NR-13',
    titulo: 'Caldeiras, Vasos de Pressão, Tubulações e Tanques Metálicos de Armazenamento',
    quandoAplica: 'Caldeiras, compressores e reservatórios de ar, autoclaves, vasos de pressão e linhas de vapor.',
    recomendacoes: [
      'Despressurizar, drenar e resfriar o equipamento antes de abrir ou intervir.',
      'Cumprir os prazos de inspeção de segurança periódica (interna e externa), feita por Profissional Legalmente Habilitado (PLH).',
      'Manter o prontuário e o Registro de Segurança atualizados, anotando reparos e alterações.',
      'Não alterar, travar ou remover válvulas de segurança; elas devem estar calibradas e com teste em dia.',
      'Reparos e alterações devem seguir o código de projeto e ter projeto sob responsabilidade do PLH.',
    ],
    protecao: ['Luvas térmicas', 'Protetor facial', 'Vestimenta contra respingos e calor', 'Bloqueio de válvulas'],
    capacitacao: 'Operador com treinamento de segurança na operação de caldeiras ou de unidades de processo; inspeção feita por PLH.',
    risco: 'alto',
  },
  'NR-20': {
    codigo: 'NR-20',
    titulo: 'Segurança e Saúde no Trabalho com Inflamáveis e Combustíveis',
    quandoAplica: 'Manutenção em instalações com inflamáveis, gases ou combustíveis, e trabalho a quente (solda, corte, esmerilhamento) nessas áreas.',
    recomendacoes: [
      'Emitir Permissão de Trabalho para trabalho a quente, com medição de gases inflamáveis antes e durante a tarefa.',
      'Retirar ou proteger materiais inflamáveis próximos e manter extintor e observador durante a tarefa.',
      'Usar ferramentas antifaísca e equipamentos elétricos adequados para atmosfera explosiva.',
      'Drenar, purgar e limpar linhas e tanques antes de intervir.',
    ],
    protecao: ['Vestimenta antichama', 'Detector de gases', 'Extintor no local', 'Ferramentas antifaísca'],
    capacitacao: 'Curso NR-20 conforme a classe da instalação e a atividade (básico, intermediário, avançado ou específico).',
    risco: 'alto',
  },
  'NR-26': {
    codigo: 'NR-26',
    titulo: 'Sinalização e Identificação de Segurança',
    quandoAplica: 'Isolar e sinalizar a área de manutenção e identificar produtos químicos utilizados (óleos, solventes, graxas).',
    recomendacoes: [
      'Isolar e sinalizar a área de trabalho (fitas, cones, placas "Em manutenção").',
      'Usar produtos químicos com rotulagem e Ficha com Dados de Segurança (FDS) disponível.',
    ],
    protecao: ['Fitas zebradas e cones', 'Placas de advertência'],
    capacitacao: 'Orientação sobre a leitura de rótulos e da FDS dos produtos usados.',
    risco: 'geral',
  },
  'NR-33': {
    codigo: 'NR-33',
    titulo: 'Segurança e Saúde nos Trabalhos em Espaços Confinados',
    quandoAplica: 'Entrada em tanques, silos, reservatórios, poços, galerias, dutos ou qualquer espaço com entrada restrita e ventilação insuficiente.',
    recomendacoes: [
      'Emitir a Permissão de Entrada e Trabalho (PET) antes de entrar, válida somente para aquela entrada e turno.',
      'Medir a atmosfera antes e durante o trabalho (oxigênio, inflamáveis e gases tóxicos) com detector calibrado.',
      'Ventilar o espaço e isolar todas as energias e linhas (bloqueio, raquetes, desconexão).',
      'Manter vigia do lado de fora o tempo todo e supervisor de entrada responsável pela PET.',
      'Ter procedimento e equipe de resgate prontos antes da entrada.',
    ],
    protecao: ['Detector multigás', 'Ventilador ou exaustor', 'Cinto com tripé de resgate', 'Respirador adequado à atmosfera', 'Rádio de comunicação'],
    capacitacao: 'Trabalhador autorizado e vigia: 16 h. Supervisor de entrada: 40 h. Reciclagem anual. Atestado de Saúde Ocupacional (ASO) apto.',
    risco: 'alto',
  },
  'NR-35': {
    codigo: 'NR-35',
    titulo: 'Trabalho em Altura',
    quandoAplica: 'Toda atividade acima de 2 m do nível inferior com risco de queda: pontes rolantes, telhados, torres, plataformas, escadas.',
    recomendacoes: [
      'Fazer Análise de Risco e, em atividade não rotineira, emitir Permissão de Trabalho.',
      'Usar cinturão tipo paraquedista com talabarte duplo, conectado o tempo todo a ancoragem segura.',
      'Inspecionar cinturão, talabartes, trava-quedas e ancoragens antes de cada uso.',
      'Isolar e sinalizar a área abaixo e proteger contra queda de ferramentas.',
      'Ter plano de resgate e meios de emergência definidos antes de subir.',
    ],
    protecao: ['Cinturão paraquedista', 'Talabarte duplo com absorvedor', 'Trava-quedas', 'Capacete com jugular', 'Linha de vida / ancoragem'],
    capacitacao: 'Treinamento NR-35 (8 h) com reciclagem a cada 2 anos e ASO apto para trabalho em altura.',
    risco: 'alto',
  },
};

/** Cuidados de segurança próprios de cada tipo de manutenção e NRs sempre ligadas a ele. */
export const SEGURANCA_POR_TIPO: Record<string, { cuidados: string[]; normas: CodigoNR[] }> = {
  Corretiva: {
    normas: ['NR-12', 'NR-1', 'NR-6', 'NR-26'],
    cuidados: [
      'A pressa da quebra é a maior causa de acidentes: faça a APR mesmo em emergência.',
      'Nunca ligue "jumper" nem desative proteções para testar; isole e bloqueie as energias antes de diagnosticar.',
      'Investigue a causa da falha antes de religar e registre no histórico.',
    ],
  },
  Preventiva: {
    normas: ['NR-12', 'NR-1', 'NR-6', 'NR-26'],
    cuidados: [
      'Siga o procedimento padrão da tarefa e a lista de verificação do plano.',
      'Bloqueie e etiquete todas as fontes de energia antes de começar.',
      'Ao terminar, confira se todas as proteções voltaram ao lugar e teste a parada de emergência.',
    ],
  },
  Preditiva: {
    normas: ['NR-12', 'NR-6', 'NR-1'],
    cuidados: [
      'A medição costuma ser feita com o equipamento em operação: mantenha distância de partes móveis e não remova proteções.',
      'Termografia em painel energizado exige profissional autorizado NR-10 e vestimenta contra arco elétrico.',
      'Use pontos de medição fixos e seguros, definidos no procedimento.',
    ],
  },
  'Inspeção': {
    normas: ['NR-12', 'NR-1', 'NR-6'],
    cuidados: [
      'Verifique os dispositivos de segurança: parada de emergência, intertravamentos, proteções fixas e móveis.',
      'Registre não conformidades e bloqueie o equipamento que oferecer risco grave e iminente.',
      'Confira os prazos legais de inspeção (vasos de pressão, equipamentos de içamento, ancoragens).',
    ],
  },
  Melhoria: {
    normas: ['NR-12', 'NR-1', 'NR-26'],
    cuidados: [
      'Toda modificação na máquina exige nova apreciação de riscos e, se necessário, atualização do PGR.',
      'Atualize o manual, os diagramas e os procedimentos após a mudança.',
      'Modificações estruturais, elétricas ou em sistemas pressurizados precisam de responsável técnico (projeto/ART).',
    ],
  },
};

/** Palavras-chave que indicam a NR (comparadas sem acento e em minúsculas). */
const GATILHOS: { nr: CodigoNR; motivo: string; palavras: string[] }[] = [
  { nr: 'NR-33', motivo: 'possível espaço confinado', palavras: ['espaco confinado', 'tanque', 'silo', 'reservatorio', 'cisterna', 'poco', 'galeria', 'digestor', 'moega', 'duto', 'caixa d agua', 'caixa dagua'] },
  { nr: 'NR-35', motivo: 'possível trabalho em altura', palavras: ['altura', 'telhado', 'cobertura', 'ponte rolante', 'torre', 'andaime', 'plataforma elevatoria', 'escada', 'chamine', 'portico', 'mezanino'] },
  { nr: 'NR-10', motivo: 'envolve eletricidade', palavras: ['eletric', 'painel', 'quadro', 'motor', 'inversor', 'transformador', 'subestacao', 'gerador', 'ccm', 'disjuntor', 'clp', 'cabine primaria', 'termografia', 'barramento', 'alta tensao', 'baixa tensao'] },
  { nr: 'NR-13', motivo: 'equipamento sob pressão', palavras: ['caldeira', 'vaso de pressao', 'compressor', 'autoclave', 'reservatorio de ar', 'pulmao', 'vapor', 'pressurizad', 'trocador de calor', 'tubulacao'] },
  { nr: 'NR-20', motivo: 'inflamáveis ou trabalho a quente', palavras: ['inflamave', 'combustive', 'glp', 'gas', 'diesel', 'gasolina', 'solvente', 'thinner', 'solda', 'macarico', 'oxicorte', 'esmerilh', 'trabalho a quente'] },
  { nr: 'NR-11', motivo: 'movimentação de cargas', palavras: ['empilhadeira', 'ponte rolante', 'talha', 'guindaste', 'guincho', 'elevador de carga', 'paleteira', 'icamento', 'portico', 'munck'] },
];

/** Ordem de exibição: riscos específicos primeiro, gerais por último. */
const ORDEM: CodigoNR[] = ['NR-33', 'NR-35', 'NR-10', 'NR-13', 'NR-20', 'NR-11', 'NR-12', 'NR-1', 'NR-6', 'NR-26'];

export interface NormaAplicavel {
  norma: NormaNR;
  /** Por que a NR foi indicada (ex.: "tipo Preventiva", "envolve eletricidade"). */
  motivos: string[];
}

export interface AnaliseSeguranca {
  tipo: string;
  cuidados: string[];
  normas: NormaAplicavel[];
}

/** Remove acentos e passa para minúsculas, para comparar palavras-chave. */
export function normalizarTexto(t: string): string {
  return ` ${t} `.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
}

/**
 * Indica as NRs e os cuidados para uma manutenção.
 * @param tipo  tipo de manutenção (Corretiva, Preventiva, Preditiva, Inspeção, Melhoria)
 * @param textos nome/categoria/descrição do equipamento, descrição do serviço, tipo da preventiva…
 */
export function analisarSeguranca(tipo: string, textos: (string | null | undefined)[]): AnaliseSeguranca {
  const motivos = new Map<CodigoNR, string[]>();
  const add = (nr: CodigoNR, motivo: string) => {
    const lista = motivos.get(nr) ?? [];
    if (!lista.includes(motivo)) lista.push(motivo);
    motivos.set(nr, lista);
  };

  const base = SEGURANCA_POR_TIPO[tipo] ?? SEGURANCA_POR_TIPO['Corretiva'];
  base.normas.forEach(nr => add(nr, `manutenção ${tipo || 'corretiva'}`.toLowerCase()));

  // Cada palavra-chave precisa começar uma palavra do texto (" motor" casa "motor" e "motores", não "promotor")
  const texto = normalizarTexto(textos.filter(Boolean).join(' '));
  for (const g of GATILHOS) {
    if (g.palavras.some(p => texto.includes(' ' + normalizarTexto(p).trim()))) add(g.nr, g.motivo);
  }

  return {
    tipo,
    cuidados: base.cuidados,
    normas: ORDEM.filter(nr => motivos.has(nr)).map(nr => ({ norma: NORMAS[nr], motivos: motivos.get(nr)! })),
  };
}
