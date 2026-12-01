# INDUSTRIA360 – Gestão Industrial Inteligente

Plataforma **EAM (Enterprise Asset Management)** para gestão de manutenção industrial: fábricas, refinarias,
plataformas de óleo e gás e grandes plantas industriais. Vendida por **assinatura mensal** (SaaS): cada empresa se
cadastra, testa grátis por 14 dias e contrata um plano.

* **Site:** Angular 17.3 (componentes standalone e Signals), nesta pasta.
* **API:** Node.js + Express, na pasta [`../api`](../api/README.md).
* **Banco:** MySQL 8 (estrutura em [`../api/database/schema.sql`](../api/database/schema.sql)).

> Não há conexão com máquinas, sensores ou CLPs: os dados são cadastrados pelos usuários.

## Como executar

Pré-requisitos: **Node.js 18.18+**, npm e **MySQL 8** rodando.

São **dois terminais abertos ao mesmo tempo**:

```bash
# Terminal 1 – API (na primeira vez: copie api/.env.example para api/.env e preencha a senha do MySQL)
cd api
npm install
npm run db:criar     # cria/atualiza o banco (pode rodar de novo sem perder dados)
npm start            # http://localhost:3000

# Terminal 2 – site
cd industria360
npm install
npm start            # http://localhost:4200
```

Na primeira vez, abra o site e clique em **Cadastrar empresa**. A **primeira conta criada** vira a
**dona da plataforma**: vê todos os assinantes, as faturas e define os valores dos planos.

Se aparecer "Sem conexão com o servidor", o terminal da API está fechado ou o MySQL está parado.

Build de produção (gera `dist/industria360/browser`; a API serve o site compilado em http://localhost:3000):

```bash
npm run build
```

## Funcionalidades

| Módulo | Destaques |
|---|---|
| Acesso | Cadastro da empresa, login por e-mail e senha (bcrypt + JWT), "Esqueci minha senha" por e-mail, perfis Administrador / Planejamento / Técnico / Operador |
| Dashboard | 8 indicadores calculados, 5 gráficos (Chart.js), atividades recentes, próximas preventivas, alertas de estoque |
| Equipamentos | CRUD, código automático, busca em tempo real, filtros (categoria, setor, situação), detalhes com histórico |
| Ordens de Serviço | Número automático `OS-AAAA-0000`, histórico auditável (status, técnico, prioridade, prazo), prazo sugerido pelo SLA, marcação automática de atraso |
| Chamados | Protocolo automático `CH-AAAAMMDD-0000`, destaque de críticos, conversão em OS (chamado resolvido ao concluir a OS) |
| Preventiva | Status calculado (em dia / próxima do vencimento / atrasada), registro de execução que recalcula datas e atualiza o equipamento, geração de OS |
| Corretiva | Etapas com barra de progresso, linha do tempo, causa/solução, tempo de parada, MTTR |
| Estoque e Peças | Níveis Normal / Baixo / Zerado, entradas e saídas com saldo e validação, histórico de movimentações |
| Técnicos | Cards com carga de trabalho, máscara de telefone, validação de e-mail, bloqueio de exclusão com OS ativa |
| Relatórios | Filtros por período/setor/equipamento, disponibilidade, MTTR, MTBF, ranking de ocorrências, impressão/PDF, CSV e JSON |
| Financeiro | Planos com valor mensal e limites, teste grátis de 14 dias, faturas mensais, pagamento por **Pix (QR Code / copia e cola)** ou transferência, "Já paguei" e baixa pelo dono da plataforma |
| Sugestões | Usuários relatam erros e sugerem melhorias; a administração responde |
| Configurações | Empresa/unidade, setores, categorias, especialidades, prioridades (cor + SLA), usuários, tema claro/escuro, backup/restauração |

### Perfis e permissões

| Perfil | Pode |
|---|---|
| **Administrador** | Tudo: configurações da empresa, usuários, backup, financeiro |
| **Planejamento** | Criar, editar e excluir equipamentos, OS, chamados, preventivas, corretivas, estoque e técnicos |
| **Técnico** | Ver tudo; editar registros existentes (andamento/conclusão de OS e corretivas, execução de preventiva, entrada e saída de peças); abrir chamados e registrar falhas; não exclui |
| **Operador** | Ver tudo; abrir chamados |

A regra é conferida pela **API** (`api/src/permissoes.js`); o site só esconde os botões
(`core/constants/permissoes.ts` e a diretiva `podeFazer`). Fora o Administrador, em Configurações cada usuário vê
apenas **Minha conta**; o tema claro/escuro escolhido por eles fica salvo só no navegador.

### Segurança do login

* Senhas com hash **bcrypt**; login por token **JWT** válido por 7 dias.
* **5 senhas erradas** seguidas no mesmo e-mail (ou 20 vindas do mesmo endereço) bloqueiam o login por **15 minutos**.
* Trocar a senha (ou redefinir pelo "Esqueci minha senha", ou o Administrador definir uma nova) **desconecta todos os
  aparelhos** que estavam com a conta aberta.

### Assinatura e limites

* Empresa nova: plano mais barato em **teste grátis de 14 dias**.
* Teste vencido, assinatura suspensa ou cancelada: o sistema fica **somente para consulta** (aviso vermelho no
  topo); continuam liberados o Financeiro (para contratar e pagar), as Sugestões e a conta do usuário.
* Os limites do plano (usuários ativos e equipamentos) são conferidos pela API, inclusive na importação de backup.
* Pagamentos: veja [`../docs/pagamentos.md`](../docs/pagamentos.md).

## Arquitetura

```
src/app/
├── core/
│   ├── models/          Interfaces TypeScript (contrato com a API)
│   ├── constants/       Listas de opções (status, tipos, frequências, perfis)
│   ├── data/            Configuração padrão de uma empresa nova
│   ├── services/        ApiService (HTTP + fila de gravações), AuthService, AssinaturaService e 1 serviço por módulo
│   ├── guards/          authGuard (exige login)
│   └── layout/          Shell (com aviso de assinatura bloqueada), Sidebar e Header
├── shared/
│   ├── components/      Icon, Logo, Badge, Modal, ConfirmDialog, Toasts, PageHeader, KpiCard, Chart, EmptyState,
│   │                    ListaEditavel, ListaVazia (aviso "cadastre em Configurações")
│   └── utils/           Datas, códigos/protocolos, cores de status, exportação CSV/JSON, validação de formulários
├── pages/               login (+ recuperar senha), cadastro, dashboard, equipamentos, ordens-servico, chamados,
│                        preventiva, corretiva, estoque, tecnicos, relatorios, financeiro, sugestoes, configuracoes
├── app.routes.ts        Rotas com lazy loading
└── app.config.ts        Router (hash), HttpClient com token, locale pt-BR
```

* **Dados no MySQL:** depois do login, `GET /api/dados` traz tudo da empresa de uma vez. Cada alteração aparece na
  tela na hora e é enviada à API numa **fila** (uma de cada vez, na ordem); se o banco recusar, o usuário é avisado.
* **Multiempresa:** o token identifica o usuário e a empresa; a API só devolve e grava dados da empresa do usuário.
* **Estado reativo com Signals:** tabelas, indicadores e gráficos são `computed` e se atualizam sozinhos.
* **Cores de estado centralizadas** em `shared/utils/status-tone.ts`.
