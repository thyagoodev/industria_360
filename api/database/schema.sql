-- =====================================================================
-- INDUSTRIA360 – Estrutura do banco de dados (MySQL 8) – multiempresa
-- ---------------------------------------------------------------------
-- Cada empresa cadastrada na plataforma tem seus próprios dados:
-- todas as tabelas principais possuem a coluna empresa_id.
--
-- Pode ser executado quantas vezes for preciso: só cria o que não existe.
--   • Pelo terminal:   cd api  →  npm run db:criar
--   • Pelo Workbench:  abra este arquivo e execute tudo (⚡)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS industria360
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_0900_ai_ci;

USE industria360;

-- Permite criar as tabelas em qualquer ordem (há referências cruzadas
-- entre ordens de serviço, chamados e corretivas).
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- Empresas e usuários
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS empresas (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nome       VARCHAR(150) NOT NULL,
  cnpj       VARCHAR(20)  NOT NULL DEFAULT '',
  criado_em  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Login por e-mail; senhas guardadas com hash bcrypt.
-- dono_plataforma = 1: vê as sugestões de todas as empresas (primeira conta criada).
CREATE TABLE IF NOT EXISTS usuarios (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  empresa_id       INT UNSIGNED NOT NULL,
  nome             VARCHAR(120) NOT NULL,
  email            VARCHAR(150) NOT NULL UNIQUE,
  senha_hash       VARCHAR(100) NOT NULL,
  perfil           VARCHAR(40)  NOT NULL,
  ativo            TINYINT(1)   NOT NULL DEFAULT 1,
  dono_plataforma  TINYINT(1)   NOT NULL DEFAULT 0,
  sessao_versao    INT UNSIGNED NOT NULL DEFAULT 0,   -- sobe quando a senha muda: derruba os logins abertos
  criado_em       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_usuario_empresa FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- Configurações (uma linha por empresa)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS configuracao (
  empresa_id              INT UNSIGNED PRIMARY KEY,
  unidade                 VARCHAR(150) NOT NULL DEFAULT '',
  endereco                VARCHAR(255) NOT NULL DEFAULT '',
  tema                    ENUM('dark','light') NOT NULL DEFAULT 'dark',
  dias_alerta_preventiva  SMALLINT UNSIGNED NOT NULL DEFAULT 7,
  atraso_automatico_os    TINYINT(1) NOT NULL DEFAULT 1,
  exibir_aviso_demo       TINYINT(1) NOT NULL DEFAULT 0,
  horas_operacao_dia      TINYINT UNSIGNED NOT NULL DEFAULT 24,
  atualizado_em           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_config_empresa FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
);

-- Listas auxiliares: setores, categorias e especialidades
CREATE TABLE IF NOT EXISTS cadastros_auxiliares (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  empresa_id  INT UNSIGNED NOT NULL,
  tipo        ENUM('setores','categoriasEquipamento','categoriasChamado','categoriasPeca','especialidades') NOT NULL,
  nome        VARCHAR(120) NOT NULL,
  ordem       INT NOT NULL DEFAULT 0,
  UNIQUE KEY uk_cadastro (empresa_id, tipo, nome),
  CONSTRAINT fk_aux_empresa FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
);

-- Prioridades (a última da lista é a crítica)
CREATE TABLE IF NOT EXISTS prioridades (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  empresa_id   INT UNSIGNED NOT NULL,
  nome         VARCHAR(60) NOT NULL,
  cor          CHAR(7)     NOT NULL,
  prazo_horas  INT UNSIGNED NOT NULL,
  ordem        INT NOT NULL DEFAULT 0,
  UNIQUE KEY uk_prioridade (empresa_id, nome),
  CONSTRAINT fk_prio_empresa FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- Cadastros principais
-- (o "id" é gerado pelo site; "seq" guarda a ordem de cadastro)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS equipamentos (
  id                  VARCHAR(40) PRIMARY KEY,
  seq                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  empresa_id          INT UNSIGNED NOT NULL,
  codigo              VARCHAR(30)  NOT NULL,
  nome                VARCHAR(150) NOT NULL,
  categoria           VARCHAR(120) NOT NULL DEFAULT '',
  fabricante          VARCHAR(120) NOT NULL DEFAULT '',
  modelo              VARCHAR(120) NOT NULL DEFAULT '',
  numero_serie        VARCHAR(120) NOT NULL DEFAULT '',
  setor               VARCHAR(120) NOT NULL DEFAULT '',
  localizacao         VARCHAR(150) NOT NULL DEFAULT '',
  data_aquisicao      DATE NULL,
  ultima_manutencao   DATE NULL,
  proxima_manutencao  DATE NULL,
  situacao            VARCHAR(30)  NOT NULL,
  descricao           TEXT NULL,
  criado_em           DATETIME(3)  NULL,
  UNIQUE KEY uk_equipamento_codigo (empresa_id, codigo),
  CONSTRAINT fk_eq_empresa FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tecnicos (
  id             VARCHAR(40) PRIMARY KEY,
  seq            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  empresa_id     INT UNSIGNED NOT NULL,
  nome           VARCHAR(150) NOT NULL,
  matricula      VARCHAR(30)  NOT NULL,
  especialidade  VARCHAR(120) NOT NULL DEFAULT '',
  setor          VARCHAR(120) NOT NULL DEFAULT '',
  telefone       VARCHAR(30)  NOT NULL DEFAULT '',
  email          VARCHAR(150) NOT NULL DEFAULT '',
  situacao       VARCHAR(30)  NOT NULL,
  UNIQUE KEY uk_tecnico_matricula (empresa_id, matricula),
  CONSTRAINT fk_tec_empresa FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ordens_servico (
  id              VARCHAR(40) PRIMARY KEY,
  seq             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  empresa_id      INT UNSIGNED NOT NULL,
  numero          VARCHAR(30)  NOT NULL,
  equipamento_id  VARCHAR(40)  NULL,
  tipo            VARCHAR(40)  NOT NULL,
  descricao       TEXT NULL,
  tecnico_id      VARCHAR(40)  NULL,
  prioridade      VARCHAR(60)  NOT NULL,
  data_abertura   DATETIME(3)  NOT NULL,
  prazo           DATE NULL,
  status          VARCHAR(40)  NOT NULL,
  data_conclusao  DATETIME(3)  NULL,
  chamado_id      VARCHAR(40)  NULL,
  UNIQUE KEY uk_os_numero (empresa_id, numero),
  CONSTRAINT fk_os_empresa     FOREIGN KEY (empresa_id)     REFERENCES empresas(id)     ON DELETE CASCADE,
  CONSTRAINT fk_os_equipamento FOREIGN KEY (equipamento_id) REFERENCES equipamentos(id) ON DELETE SET NULL,
  CONSTRAINT fk_os_tecnico     FOREIGN KEY (tecnico_id)     REFERENCES tecnicos(id)     ON DELETE SET NULL,
  CONSTRAINT fk_os_chamado     FOREIGN KEY (chamado_id)     REFERENCES chamados(id)     ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS os_historico (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ordem_servico_id  VARCHAR(40) NOT NULL,
  ordem             INT NOT NULL,
  data              DATETIME(3) NOT NULL,
  acao              VARCHAR(120) NOT NULL,
  de                VARCHAR(150) NULL,
  para              VARCHAR(150) NULL,
  responsavel       VARCHAR(150) NOT NULL,
  observacao        TEXT NULL,
  CONSTRAINT fk_hist_os FOREIGN KEY (ordem_servico_id) REFERENCES ordens_servico(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS chamados (
  id                VARCHAR(40) PRIMARY KEY,
  seq               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  empresa_id        INT UNSIGNED NOT NULL,
  protocolo         VARCHAR(30)  NOT NULL,
  solicitante       VARCHAR(150) NOT NULL,
  equipamento_id    VARCHAR(40)  NULL,
  setor             VARCHAR(120) NOT NULL DEFAULT '',
  localizacao       VARCHAR(150) NOT NULL DEFAULT '',
  categoria         VARCHAR(120) NOT NULL DEFAULT '',
  descricao         TEXT NULL,
  prioridade        VARCHAR(60)  NOT NULL,
  data_hora         DATETIME(3)  NOT NULL,
  status            VARCHAR(40)  NOT NULL,
  ordem_servico_id  VARCHAR(40)  NULL,
  UNIQUE KEY uk_chamado_protocolo (empresa_id, protocolo),
  CONSTRAINT fk_ch_empresa     FOREIGN KEY (empresa_id)       REFERENCES empresas(id)       ON DELETE CASCADE,
  CONSTRAINT fk_ch_equipamento FOREIGN KEY (equipamento_id)   REFERENCES equipamentos(id)   ON DELETE SET NULL,
  CONSTRAINT fk_ch_os          FOREIGN KEY (ordem_servico_id) REFERENCES ordens_servico(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS preventivas (
  id                  VARCHAR(40) PRIMARY KEY,
  seq                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  empresa_id          INT UNSIGNED NOT NULL,
  equipamento_id      VARCHAR(40)  NULL,
  tipo_manutencao     VARCHAR(120) NOT NULL,
  data_programada     DATE NULL,
  tecnico_id          VARCHAR(40)  NULL,
  frequencia          VARCHAR(20)  NOT NULL,
  ultima_manutencao   DATE NULL,
  proxima_manutencao  DATE NULL,
  situacao            VARCHAR(20)  NOT NULL,
  observacoes         TEXT NULL,
  CONSTRAINT fk_pv_empresa     FOREIGN KEY (empresa_id)     REFERENCES empresas(id)     ON DELETE CASCADE,
  CONSTRAINT fk_pv_equipamento FOREIGN KEY (equipamento_id) REFERENCES equipamentos(id) ON DELETE SET NULL,
  CONSTRAINT fk_pv_tecnico     FOREIGN KEY (tecnico_id)     REFERENCES tecnicos(id)     ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS preventiva_execucoes (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  preventiva_id  VARCHAR(40) NOT NULL,
  ordem          INT NOT NULL,
  data           DATE NOT NULL,
  responsavel    VARCHAR(150) NOT NULL,
  observacao     TEXT NULL,
  CONSTRAINT fk_exec_pv FOREIGN KEY (preventiva_id) REFERENCES preventivas(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS corretivas (
  id                  VARCHAR(40) PRIMARY KEY,
  seq                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  empresa_id          INT UNSIGNED NOT NULL,
  equipamento_id      VARCHAR(40)  NULL,
  descricao_falha     TEXT NULL,
  data_ocorrencia     DATETIME(3)  NOT NULL,
  prioridade          VARCHAR(60)  NOT NULL,
  tecnico_id          VARCHAR(40)  NULL,
  tempo_parada_horas  DECIMAL(10,2) NOT NULL DEFAULT 0,
  causa               TEXT NULL,
  solucao             TEXT NULL,
  status              VARCHAR(40)  NOT NULL,
  data_conclusao      DATETIME(3)  NULL,
  ordem_servico_id    VARCHAR(40)  NULL,
  CONSTRAINT fk_co_empresa     FOREIGN KEY (empresa_id)       REFERENCES empresas(id)       ON DELETE CASCADE,
  CONSTRAINT fk_co_equipamento FOREIGN KEY (equipamento_id)   REFERENCES equipamentos(id)   ON DELETE SET NULL,
  CONSTRAINT fk_co_tecnico     FOREIGN KEY (tecnico_id)       REFERENCES tecnicos(id)       ON DELETE SET NULL,
  CONSTRAINT fk_co_os          FOREIGN KEY (ordem_servico_id) REFERENCES ordens_servico(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS corretiva_andamento (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  corretiva_id  VARCHAR(40) NOT NULL,
  ordem         INT NOT NULL,
  data          DATETIME(3) NOT NULL,
  status        VARCHAR(40) NOT NULL,
  nota          TEXT NULL,
  responsavel   VARCHAR(150) NOT NULL,
  CONSTRAINT fk_and_co FOREIGN KEY (corretiva_id) REFERENCES corretivas(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pecas (
  id              VARCHAR(40) PRIMARY KEY,
  seq             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  empresa_id      INT UNSIGNED NOT NULL,
  codigo          VARCHAR(30)  NOT NULL,
  nome            VARCHAR(150) NOT NULL,
  categoria       VARCHAR(120) NOT NULL DEFAULT '',
  quantidade      DECIMAL(12,3) NOT NULL DEFAULT 0,
  estoque_minimo  DECIMAL(12,3) NOT NULL DEFAULT 0,
  unidade         VARCHAR(10)  NOT NULL,
  localizacao     VARCHAR(150) NOT NULL DEFAULT '',
  fornecedor      VARCHAR(150) NOT NULL DEFAULT '',
  UNIQUE KEY uk_peca_codigo (empresa_id, codigo),
  CONSTRAINT fk_pc_empresa FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS estoque_movimentacoes (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  peca_id        VARCHAR(40) NOT NULL,
  ordem          INT NOT NULL,
  data           DATETIME(3) NOT NULL,
  tipo           ENUM('Entrada','Saída') NOT NULL,
  quantidade     DECIMAL(12,3) NOT NULL,
  saldo          DECIMAL(12,3) NOT NULL,
  motivo         VARCHAR(255) NOT NULL,
  responsavel    VARCHAR(150) NOT NULL,
  ordem_servico  VARCHAR(30)  NULL,
  CONSTRAINT fk_mov_peca FOREIGN KEY (peca_id) REFERENCES pecas(id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- Sugestões e relatos de erro enviados pelos usuários
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sugestoes (
  id              VARCHAR(40) PRIMARY KEY,
  seq             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  empresa_id      INT UNSIGNED NOT NULL,
  tipo            VARCHAR(40)  NOT NULL,
  modulo          VARCHAR(60)  NOT NULL,
  titulo          VARCHAR(150) NOT NULL,
  descricao       TEXT NOT NULL,
  autor_nome      VARCHAR(150) NOT NULL,
  autor_email     VARCHAR(150) NOT NULL,
  data_envio      DATETIME(3)  NOT NULL,
  status          VARCHAR(30)  NOT NULL,
  resposta        TEXT NULL,
  respondido_por  VARCHAR(150) NULL,
  data_resposta   DATETIME(3)  NULL,
  INDEX ix_sugestoes_status (status),
  INDEX ix_sugestoes_autor (autor_email),
  CONSTRAINT fk_sg_empresa FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- Financeiro: planos, assinaturas das empresas e faturas mensais
-- (os planos valem para a plataforma inteira; quem edita é o dono da plataforma)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS planos (
  id                   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nome                 VARCHAR(60)   NOT NULL UNIQUE,
  descricao            VARCHAR(255)  NOT NULL DEFAULT '',
  valor_mensal         DECIMAL(10,2) NOT NULL,
  limite_usuarios      INT UNSIGNED  NULL,          -- NULL = ilimitado
  limite_equipamentos  INT UNSIGNED  NULL,          -- NULL = ilimitado
  ativo                TINYINT(1)    NOT NULL DEFAULT 1,
  ordem                INT           NOT NULL DEFAULT 0
);

-- Uma assinatura por empresa
CREATE TABLE IF NOT EXISTS assinaturas (
  empresa_id      INT UNSIGNED PRIMARY KEY,
  plano_id        INT UNSIGNED NOT NULL,
  status          ENUM('Teste','Ativa','Suspensa','Cancelada') NOT NULL DEFAULT 'Teste',
  inicio          DATE NOT NULL,
  fim_teste       DATE NULL,
  dia_vencimento  TINYINT UNSIGNED NOT NULL DEFAULT 10,
  atualizado_em   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ass_empresa FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_ass_plano   FOREIGN KEY (plano_id)   REFERENCES planos(id)
);

-- Uma fatura por empresa e mês (competência AAAA-MM).
-- plano_nome guarda o plano da época, caso o plano mude depois.
CREATE TABLE IF NOT EXISTS faturas (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  empresa_id       INT UNSIGNED  NOT NULL,
  plano_nome       VARCHAR(60)   NOT NULL,
  competencia      CHAR(7)       NOT NULL,
  valor            DECIMAL(10,2) NOT NULL,
  vencimento       DATE          NOT NULL,
  status           ENUM('Em aberto','Paga','Cancelada') NOT NULL DEFAULT 'Em aberto',
  pago_em          DATE          NULL,
  forma_pagamento  VARCHAR(40)   NULL,
  informado_em     DATETIME(3)   NULL,           -- cliente avisou que pagou (aguarda conferência)
  informado_forma  VARCHAR(40)   NULL,
  informado_obs    VARCHAR(255)  NULL,
  criado_em        DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_fatura_mes (empresa_id, competencia),
  INDEX ix_fatura_status (status, vencimento),
  CONSTRAINT fk_fat_empresa FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
);

-- Dados de recebimento da plataforma (linha única, id = 1):
-- chave Pix e conta bancária onde os clientes pagam as faturas
CREATE TABLE IF NOT EXISTS recebimento_plataforma (
  id                TINYINT UNSIGNED PRIMARY KEY,
  nome_recebedor    VARCHAR(100) NOT NULL DEFAULT '',
  documento         VARCHAR(20)  NOT NULL DEFAULT '',   -- CPF ou CNPJ do recebedor
  chave_pix         VARCHAR(100) NOT NULL DEFAULT '',
  cidade            VARCHAR(60)  NOT NULL DEFAULT '',
  banco             VARCHAR(80)  NOT NULL DEFAULT '',
  agencia           VARCHAR(20)  NOT NULL DEFAULT '',
  conta             VARCHAR(30)  NOT NULL DEFAULT '',
  tipo_conta        VARCHAR(20)  NOT NULL DEFAULT 'Corrente',
  email_financeiro  VARCHAR(150) NOT NULL DEFAULT '',
  instrucoes        VARCHAR(500) NOT NULL DEFAULT '',
  atualizado_em     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
);
INSERT IGNORE INTO recebimento_plataforma (id) VALUES (1);

-- Planos iniciais (valores sugeridos; podem ser alterados na tela Financeiro)
INSERT IGNORE INTO planos (nome, descricao, valor_mensal, limite_usuarios, limite_equipamentos, ordem) VALUES
  ('Básico',       'Para começar: uma equipe pequena controlando os equipamentos principais.', 199.00, 5,    50,   1),
  ('Profissional', 'Para a fábrica inteira: mais usuários, mais equipamentos e relatórios completos.', 499.00, 20, 300, 2),
  ('Empresarial',  'Sem limites de usuários e equipamentos, para plantas grandes.', 999.00, NULL, NULL, 3);

-- Empresas que ainda não têm assinatura começam no primeiro plano, em teste de 14 dias
INSERT IGNORE INTO assinaturas (empresa_id, plano_id, status, inicio, fim_teste)
SELECT e.id,
       (SELECT p.id FROM planos p WHERE p.ativo = 1 ORDER BY p.ordem, p.id LIMIT 1),
       'Teste', DATE(e.criado_em), DATE_ADD(DATE(e.criado_em), INTERVAL 14 DAY)
FROM empresas e
WHERE EXISTS (SELECT 1 FROM planos p WHERE p.ativo = 1);

-- ---------------------------------------------------------------------
-- "Esqueci minha senha": códigos de redefinição (guardados como hash SHA-256)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS redefinicoes_senha (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT UNSIGNED NOT NULL,
  token_hash  CHAR(64)     NOT NULL UNIQUE,
  expira_em   DATETIME(3)  NOT NULL,
  usado_em    DATETIME(3)  NULL,
  criado_em   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_red_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

SET FOREIGN_KEY_CHECKS = 1;
