# INDUSTRIA360 – API (Node.js + Express + MySQL)

## Primeira vez

1. Confira se o **MySQL** está rodando (serviço `MySQL82`).
2. Copie `.env.example` para `.env` e preencha a senha do MySQL (`DB_SENHA`).
3. No terminal, dentro da pasta `api`:

   ```
   npm install
   npm run db:criar
   ```

   Isso cria o banco `industria360`, as tabelas e os usuários iniciais:

   | Usuário      | Senha      | Perfil         |
   |--------------|------------|----------------|
   | `admin`      | `admin123` | Administrador  |
   | `planejador` | `plan123`  | Planejamento   |

   Se preferir, você pode executar `database/schema.sql` no MySQL Workbench, mas os
   usuários só são criados pelo `npm run db:criar`.

## Dia a dia (dois terminais)

| Terminal | Pasta          | Comando     | Endereço                 |
|----------|----------------|-------------|--------------------------|
| 1 – API  | `api`          | `npm start` | http://localhost:3000    |
| 2 – Site | `industria360` | `npm start` | **http://localhost:4200** |

O `ng serve` repassa as chamadas `/api` para a porta 3000 (`proxy.conf.json`).

Também dá para usar um terminal só: rode `npm run build` na pasta `industria360` e
depois `npm start` na pasta `api`. A API passa a servir o site em http://localhost:3000.

## Rotas

| Método | Rota                     | Descrição                                     |
|--------|--------------------------|-----------------------------------------------|
| GET    | `/api/saude`             | Testa a API e o banco                         |
| POST   | `/api/auth/login`        | `{ login, senha }` → dados do usuário         |
| GET    | `/api/dados`             | Todos os dados (carga inicial do site)        |
| DELETE | `/api/dados`             | Apaga todos os registros (mantém os usuários) |
| GET    | `/api/backup`            | Exporta um backup em JSON                     |
| POST   | `/api/backup`            | Importa um backup (substitui tudo)            |
| GET    | `/api/configuracao`      | Configurações                                 |
| PUT    | `/api/configuracao`      | Salva as configurações                        |
| GET    | `/api/:recurso`          | Lista os registros                            |
| GET    | `/api/:recurso/:id`      | Busca um registro                             |
| PUT    | `/api/:recurso/:id`      | Cria ou atualiza um registro                  |
| DELETE | `/api/:recurso/:id`      | Exclui um registro                            |

Recursos: `equipamentos`, `tecnicos`, `ordens-servico`, `chamados`, `preventivas`,
`corretivas`, `pecas`, `sugestoes`.

## Limitação conhecida

O login é conferido no banco, mas a API ainda não exige token nas outras rotas.
Por isso, a regra "só o administrador gerencia sugestões" vale apenas na tela.
Para colocar o sistema na internet, o próximo passo é adicionar autenticação JWT.
