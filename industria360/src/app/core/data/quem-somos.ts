/**
 * Conteúdo da página "Quem somos".
 * Para mudar algum texto (incluir a função de cada integrante, a escola ou a turma),
 * basta editar este arquivo: a página se monta sozinha a partir daqui.
 */

export interface Integrante {
  nome: string;
  /** O que a pessoa fez no projeto. Vazio = não aparece. */
  funcao: string;
}

export const EQUIPE: Integrante[] = [
  { nome: 'Thyago Vinicius', funcao: '' },
  { nome: 'Felype Gabriel', funcao: '' },
  { nome: 'David Gabriel', funcao: '' },
];

/** Escola e turma. Campos vazios não aparecem na página. */
export const ESCOLA = {
  unidade: 'Programa Autonomia e Renda Petrobras / SENAI',
  cidade: 'Aracaju – SE',
  curso: 'Programador Full Stack',
  turma: 'Turma QPR 210.001',
};

export const OBJETIVO = {
  frase: 'A manutenção da sua fábrica, sob controle: do chamado ao indicador, tudo conectado num só lugar.',
  problemas: [
    'Máquina parada custa caro e a fábrica só descobre o motivo depois: falta histórico de falhas, causas e consertos de cada equipamento.',
    'Pedidos de manutenção se perdem: o operador avisa por mensagem ou de boca, sem protocolo, prazo nem responsável.',
    'A manutenção só "apaga incêndio": preventivas são esquecidas, a peça falta no estoque na hora do reparo e o gestor não tem MTTR, MTBF nem disponibilidade para decidir.',
  ],
  solucao: 'O vazamento numa bomba vira chamado, o chamado vira ordem de serviço, o técnico usa a peça do estoque, registra causa e solução, e o resultado aparece no MTTR e na disponibilidade, sem planilha nem trabalho manual.',
};

export const DESAFIO = {
  programas: ['Integra SENAI Petrobras', 'Programa Autonomia e Renda Petrobras', 'Saga SENAI de Inovação'],
  texto: 'O INDUSTRIA360 nasceu no Integra SENAI Petrobras, dentro do Programa Autonomia e Renda Petrobras, e faz parte da Saga SENAI de Inovação. '
    + 'Escolhemos um problema real do chão de fábrica, a manutenção controlada em papel, planilha e WhatsApp, e transformamos em um sistema completo, pronto para ser usado por qualquer indústria.',
};

export const TECNOLOGIAS = [
  { nome: 'Angular 17', papel: 'Site: telas, gráficos e formulários', icone: 'camadas' },
  { nome: 'Node.js + Express', papel: 'API: regras, login e permissões', icone: 'raio' },
  { nome: 'MySQL 8', papel: 'Banco de dados, com os dados de cada empresa separados', icone: 'arquivo' },
  { nome: 'JWT + bcrypt', papel: 'Login seguro e senhas protegidas', icone: 'cadeado' },
  { nome: 'Chart.js', papel: 'Gráficos do Dashboard', icone: 'tendencia' },
  { nome: 'Pix (BR Code)', papel: 'Pagamento das assinaturas por QR Code', icone: 'banco' },
];

export const LINHA_DO_TEMPO = [
  { data: '18/11/2026', titulo: 'Início do projeto', texto: 'Primeira versão do site em Angular, com os módulos de manutenção e a aba Sugestões.' },
  { data: '19/11/2026', titulo: 'API e banco de dados', texto: 'Os dados passam a ficar no MySQL, através de uma API em Node.js + Express.' },
  { data: '23/11/2026', titulo: 'Roteiro do vídeo', texto: 'Roteiro da demonstração contando a história da Bomba P-101, do vazamento ao indicador.' },
  { data: '27/11/2026', titulo: 'Lean Canvas', texto: 'Modelo de negócio: problema, proposta de valor, clientes e assinatura mensal.' },
  { data: '30/11/2026', titulo: 'Login seguro e Financeiro', texto: 'Cadastro de empresas, recuperação de senha por e-mail, planos, faturas e pagamento por Pix.' },
  { data: '01/12/2026', titulo: 'Permissões por perfil', texto: 'Administrador, Planejamento, Técnico e Operador, cada um com o que pode fazer.' },
  { data: '04/12/2026', titulo: 'Segurança do Trabalho', texto: 'Normas Regulamentadoras (NRs) indicadas em cada ordem de serviço e manutenção.' },
];
