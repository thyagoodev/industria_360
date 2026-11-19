-- =====================================================================
-- INDUSTRIA360 – Estrutura do banco de dados (MySQL 8)
-- ---------------------------------------------------------------------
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
-- Usuários do sistema (senhas guardadas com hash bcrypt)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS usuarios (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nome        VARCHAR(120) NOT NULL,
  login       VARCHAR(60)  NOT NULL UNIQUE,
  senha_hash  VARCHAR(100) NOT NULL,
  perfil      VARCHAR(40)  NOT NULL,
  ativo       TINYINT(1)   NOT NULL DEFAULT 1,
  criado_em   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- ---------------------------------------------------------------------
-- Configurações gerais (sempre uma única linha, id = 1)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS configuracao (
  id                      TINYINT UNSIGNED PRIMARY KEY,
  empresa                 VARCHAR(150) NOT NULL DEFAULT '',
  unidade                 VARCHAR(150) NOT NULL DEFAULT '',
  cnpj                    VARCHAR(20)  NOT NULL DEFAULT '',
  endereco                VARCHAR(255) NOT NULL DEFAULT '',
  tema                    ENUM('dark','light') NOT NULL DEFAULT 'dark',
  dias_alerta_preventiva  SMALLINT UNSIGNED NOT NULL DEFAULT 7,
  atraso_automatico_os    TINYINT(1) NOT NULL DEFAULT 1,
  exibir_aviso_demo       TINYINT(1) NOT NULL DEFAULT 0,
  horas_operacao_dia      TINYINT UNSIGNED NOT NULL DEFAULT 24,
  atualizado_em           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT ck_configuracao_unica CHECK (id = 1)
);

INSERT IGNORE INTO configuracao (id) VALUES (1);

-- Listas auxiliares: setores, categorias e especialidades
CREATE TABLE IF NOT EXISTS cadastros_auxiliares (
  id     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tipo   ENUM('setores','categoriasEquipamento','categoriasChamado','categoriasPeca','especialidades') NOT NULL,
  nome   VARCHAR(120) NOT NULL,
  ordem  INT NOT NULL DEFAULT 0,
  UNIQUE KEY uk_cadastro (tipo, nome)
);

-- Prioridades (a última da lista é a crítica)
CREATE TABLE IF NOT EXISTS prioridades (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nome         VARCHAR(60) NOT NULL UNIQUE,
  cor          CHAR(7)     NOT NULL,
  prazo_horas  INT UNSIGNED NOT NULL,
  ordem        INT NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------------
-- Cadastros principais
-- (o "id" é gerado pelo site; "seq" guarda a ordem de cadastro)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS equipamentos (
  id                  VARCHAR(40) PRIMARY KEY,
  seq                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  codigo              VARCHAR(30)  NOT NULL UNIQUE,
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
  criado_em           DATETIME(3)  NULL
);

CREATE TABLE IF NOT EXISTS tecnicos (
  id             VARCHAR(40) PRIMARY KEY,
  seq            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  nome           VARCHAR(150) NOT NULL,
  matricula      VARCHAR(30)  NOT NULL UNIQUE,
  especialidade  VARCHAR(120) NOT NULL DEFAULT '',
  setor          VARCHAR(120) NOT NULL DEFAULT '',
  telefone       VARCHAR(30)  NOT NULL DEFAULT '',
  email          VARCHAR(150) NOT NULL DEFAULT '',
  situacao       VARCHAR(30)  NOT NULL
);

CREATE TABLE IF NOT EXISTS ordens_servico (
  id              VARCHAR(40) PRIMARY KEY,
  seq             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  numero          VARCHAR(30)  NOT NULL UNIQUE,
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
  protocolo         VARCHAR(30)  NOT NULL UNIQUE,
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
  CONSTRAINT fk_ch_equipamento FOREIGN KEY (equipamento_id)   REFERENCES equipamentos(id)   ON DELETE SET NULL,
  CONSTRAINT fk_ch_os          FOREIGN KEY (ordem_servico_id) REFERENCES ordens_servico(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS preventivas (
  id                  VARCHAR(40) PRIMARY KEY,
  seq                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  equipamento_id      VARCHAR(40)  NULL,
  tipo_manutencao     VARCHAR(120) NOT NULL,
  data_programada     DATE NULL,
  tecnico_id          VARCHAR(40)  NULL,
  frequencia          VARCHAR(20)  NOT NULL,
  ultima_manutencao   DATE NULL,
  proxima_manutencao  DATE NULL,
  situacao            VARCHAR(20)  NOT NULL,
  observacoes         TEXT NULL,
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
  codigo          VARCHAR(30)  NOT NULL UNIQUE,
  nome            VARCHAR(150) NOT NULL,
  categoria       VARCHAR(120) NOT NULL DEFAULT '',
  quantidade      DECIMAL(12,3) NOT NULL DEFAULT 0,
  estoque_minimo  DECIMAL(12,3) NOT NULL DEFAULT 0,
  unidade         VARCHAR(10)  NOT NULL,
  localizacao     VARCHAR(150) NOT NULL DEFAULT '',
  fornecedor      VARCHAR(150) NOT NULL DEFAULT ''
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
  tipo            VARCHAR(40)  NOT NULL,
  modulo          VARCHAR(60)  NOT NULL,
  titulo          VARCHAR(150) NOT NULL,
  descricao       TEXT NOT NULL,
  autor_nome      VARCHAR(150) NOT NULL,
  autor_login     VARCHAR(60)  NOT NULL,
  data_envio      DATETIME(3)  NOT NULL,
  status          VARCHAR(30)  NOT NULL,
  resposta        TEXT NULL,
  respondido_por  VARCHAR(150) NULL,
  data_resposta   DATETIME(3)  NULL,
  INDEX ix_sugestoes_status (status),
  INDEX ix_sugestoes_autor (autor_login)
);

SET FOREIGN_KEY_CHECKS = 1;
