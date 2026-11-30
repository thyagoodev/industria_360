# INDUSTRIA360 – API (Node.js + Express + MySQL)

A plataforma é **multiempresa**: cada empresa cadastrada tem seus próprios dados, separados das demais.

## Primeira vez

1. Confira se o **MySQL** está rodando (serviço `MySQL82`).
2. Copie `.env.example` para `.env` e preencha:
   - `DB_SENHA`: a senha do MySQL;
   - `JWT_SEGREDO`: uma chave secreta (o próprio `.env.example` mostra o comando que gera uma).
3. No terminal, dentro da pasta `api`:

   ```
   npm install
   npm run db:criar
   ```

   Esse comando cria o banco `industria360` e as tabelas. Ele **não cria usuários**.

4. Abra o site e clique em **Cadastrar empresa**. A **primeira conta criada** vira a
   **dona da plataforma**: é ela que vê as sugestões de todas as empresas.

## Dia a dia (dois terminais)

| Terminal | Pasta          | Comando     | Endereço                 |
|----------|----------------|-------------|--------------------------|
| 1 – API  | `api`          | `npm start` | http://localhost:3000    |
| 2 – Site | `industria360` | `npm start` | **http://localhost:4200** |

Também dá para usar um terminal só: rode `npm run build` na pasta `industria360` e
depois `npm start` na pasta `api`. A API passa a servir o site em http://localhost:3000.

## Contas e permissões

- **Login:** com e-mail (Gmail ou qualquer outro) e senha. As senhas ficam salvas com hash bcrypt.
- **Cadastro de empresa:** cria a empresa e o primeiro usuário, que é **Administrador**.
- **Administrador:** cria e desativa usuários, muda perfis, redefine senhas, faz backup e
  apaga os dados da empresa (Configurações → Usuários / Dados e backup).
- **Todos os usuários:** trocam a própria senha em Configurações → Minha conta.
- **Token:** após o login, a API devolve um token (JWT, válido por 7 dias). Toda rota de dados
  exige esse token e só mostra os registros da empresa do usuário.

**Esqueceu a senha?** O Administrador da empresa pode redefinir. Se for o único Administrador,
dá para gerar uma senha nova direto no banco:

```
node -e "console.log(require('bcryptjs').hashSync('NOVA_SENHA', 10))"
```

e, no MySQL Workbench: `UPDATE usuarios SET senha_hash = '<hash gerado>' WHERE email = 'seu@gmail.com';`

## Rotas

| Método | Rota                     | Acesso         | Descrição                                   |
|--------|--------------------------|----------------|---------------------------------------------|
| GET    | `/api/saude`             | pública        | Testa a API e o banco                       |
| POST   | `/api/auth/cadastro`     | pública        | Cria empresa + Administrador                |
| POST   | `/api/auth/login`        | pública        | `{ email, senha }` → `{ token, usuario }`   |
| GET    | `/api/auth/eu`           | login          | Usuário logado                              |
| POST   | `/api/auth/senha`        | login          | Troca a própria senha                       |
| GET    | `/api/usuarios`          | Administrador  | Lista a equipe                              |
| POST   | `/api/usuarios`          | Administrador  | Cria um usuário                             |
| PATCH  | `/api/usuarios/:id`      | Administrador  | Altera perfil, situação ou senha            |
| GET    | `/api/dados`             | login          | Todos os dados da empresa                   |
| DELETE | `/api/dados`             | Administrador  | Apaga os registros da empresa               |
| GET    | `/api/backup`            | Administrador  | Exporta um backup em JSON                   |
| POST   | `/api/backup`            | Administrador  | Importa um backup                           |
| GET    | `/api/configuracao`      | login          | Configurações                               |
| PUT    | `/api/configuracao`      | login          | Salva as configurações                      |
| GET    | `/api/financeiro/planos` | Administrador  | Planos e valor mensal                       |
| GET    | `/api/financeiro/assinatura` | Administrador | Plano atual, uso e faturas da empresa    |
| PUT    | `/api/financeiro/assinatura` | Administrador | `{ planoId }` contrata ou muda de plano  |
| GET    | `/api/financeiro/painel` | dono da plataforma | Assinantes, faturas e faturamento       |
| POST/PUT | `/api/financeiro/planos[/:id]` | dono da plataforma | Cria/edita plano (valor, limites)  |
| PATCH  | `/api/financeiro/assinaturas/:empresaId` | dono da plataforma | Situação, plano, dia de vencimento |
| POST   | `/api/financeiro/faturas/gerar` | dono da plataforma | `{ competencia: 'AAAA-MM' }` gera faturas |
| PATCH  | `/api/financeiro/faturas/:id` | dono da plataforma | Registra pagamento, cancela ou reabre |
| GET    | `/api/:recurso`          | login          | Lista os registros                          |
| PUT    | `/api/:recurso/:id`      | login          | Cria ou atualiza um registro                |
| DELETE | `/api/:recurso/:id`      | login          | Exclui um registro                          |

Recursos: `equipamentos`, `tecnicos`, `ordens-servico`, `chamados`, `preventivas`,
`corretivas`, `pecas`, `sugestoes`.

Nas sugestões, qualquer usuário pode enviar. Só o Administrador altera ou exclui as da
própria empresa, e a dona da plataforma vê e responde as de todas as empresas.
