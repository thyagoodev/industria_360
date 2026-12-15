# Como colocar o INDUSTRIA360 na internet (Railway)

O projeto já está preparado: no Railway, **um serviço Node** roda a API e entrega o site compilado no mesmo
endereço, e **um serviço MySQL** guarda os dados. Não é preciso mudar código.

> **Quando fazer:** a apresentação é em **10/02/2027** e o teste grátis do Railway dura **30 dias** a partir da
> criação da conta. Comece por volta de **20/01/2027**: o teste vai até ~19/02 e sobram 3 semanas para ajustes.

## O que já está pronto no projeto

| Arquivo | Para que serve |
|---|---|
| `railway.json` | Diz ao Railway como compilar (`npm run deploy:build`) e como ligar (`npm run deploy:start`), e onde testar se está vivo (`/api/saude`) |
| `package.json` (pasta principal) | `deploy:build` instala tudo e compila o site; `deploy:start` cria/atualiza as tabelas e liga a API. Node 20 |
| `api/src/db.js` | Usa o MySQL do Railway automaticamente (variáveis `MYSQLHOST`, `MYSQLPORT`, `MYSQLUSER`, `MYSQLPASSWORD`) |
| `api/src/server.js` | Usa a porta que o Railway der (variável `PORT`) |

Testado em 15/12/2026 numa cópia limpa do projeto: compila, cria as tabelas, responde em `/api/saude` e abre o site.

## Passo a passo

### 1. Mandar o código para o GitHub
O Railway lê o projeto do GitHub (`github.com/thyagoodev/industria_360`). Confira se o último código está lá
(`git push`) e **em qual branch** (hoje o trabalho está na `angular-17`).

> O arquivo `api/.env` **não** vai para o GitHub (está no `.gitignore`), e é assim que deve ser: ele tem a senha
> do seu MySQL. No Railway as configurações são feitas pelo painel (passo 4).

### 2. Criar a conta e o projeto
1. Entre em **railway.com** → **Login** → **Login with GitHub**.
2. **New Project** → **Deploy from GitHub repo** → escolha `industria_360`.
3. Se pedir, autorize o Railway a ver o repositório.
4. No serviço criado, em **Settings → Source**, escolha a branch certa (ex.: `angular-17`).

### 3. Criar o banco MySQL
1. Dentro do projeto: **+ Create** (ou **New**) → **Database** → **MySQL**.
2. Espere ficar verde. Ele já vem com usuário e senha.

### 4. Configurar as variáveis do serviço Node
Clique no serviço do site (não no MySQL) → aba **Variables** → **New Variable** (ou **Raw Editor**) e cole:

```
MYSQLHOST=${{MySQL.MYSQLHOST}}
MYSQLPORT=${{MySQL.MYSQLPORT}}
MYSQLUSER=${{MySQL.MYSQLUSER}}
MYSQLPASSWORD=${{MySQL.MYSQLPASSWORD}}
JWT_SEGREDO=cole-aqui-uma-chave-longa
SITE_URL=https://SEU-ENDERECO.up.railway.app
```

* As 4 primeiras **ligam o site ao banco** (o `${{MySQL....}}` copia o valor do serviço MySQL; se o seu serviço de
  banco tiver outro nome, troque `MySQL` pelo nome dele).
* **JWT_SEGREDO**: gere uma chave no terminal do seu computador e cole o resultado:
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
  Sem ela, todo mundo é deslogado a cada atualização do site.
* **SITE_URL**: preencha depois do passo 5, com o endereço gerado (é usado no link do "Esqueci minha senha").

**Opcional – e-mail do "Esqueci minha senha"** (sem isso o link aparece só nos logs do Railway):

```
SMTP_HOST=smtp.gmail.com
SMTP_PORTA=465
SMTP_USUARIO=email-da-equipe@gmail.com
SMTP_SENHA=senha-de-app-de-16-letras
SMTP_REMETENTE=INDUSTRIA360 <email-da-equipe@gmail.com>
```
(Gmail: ative a verificação em 2 etapas e crie uma "senha de app" em myaccount.google.com/apppasswords.)

### 5. Gerar o endereço público
No serviço do site → **Settings → Networking → Generate Domain**. Vai aparecer algo como
`industria360-production.up.railway.app`. Copie e coloque em `SITE_URL` (passo 4).

### 6. Acompanhar o primeiro deploy
Aba **Deployments** → clique no deploy → **View logs**. Está tudo certo quando aparecer:

```
Banco e tabelas OK.
INDUSTRIA360 API rodando em http://localhost:XXXX
Conectado ao MySQL (banco "industria360").
```

O primeiro deploy demora alguns minutos (instala tudo e compila o site).

### 7. Criar a primeira conta — logo em seguida!
Abra o endereço público → **Cadastrar empresa**. **A primeira conta criada vira a dona da plataforma**
(vê todos os assinantes e as faturas). Crie a da equipe antes de mandar o link para qualquer pessoa.

Depois disso, em **Financeiro → Recebimento**, cadastre a chave Pix se forem demonstrar o pagamento.

## Atualizar o site depois
Cada `git push` na branch escolhida faz o Railway compilar e publicar de novo sozinho. Os dados do banco continuam.

## Se der errado

| Sintoma nos logs | O que fazer |
|---|---|
| `Falha ao criar o banco: connect ECONNREFUSED` ou `ENOTFOUND` | As variáveis `MYSQL...` não estão no serviço do site (passo 4), ou o nome do serviço de banco não é `MySQL` |
| `ATENÇÃO: JWT_SEGREDO não definido` | Falta a variável `JWT_SEGREDO` |
| Build falha em `ng build` | Veja a primeira linha com `ERROR` no log; costuma ser erro de código que também aparece no `npm start` local |
| Site abre, mas "Sem conexão com o servidor" | Abra `https://SEU-ENDERECO/api/saude`: se der erro, é o banco (linha 1 desta tabela) |
| "Application failed to respond" | Espere o fim do deploy; se continuar, veja se o log mostra "API rodando" |

## Custo
Teste grátis: US$ 5 de crédito por 30 dias, sem cartão. Para manter no ar depois: plano Hobby, cerca de US$ 5/mês
(confira em railway.com/pricing). Se não assinar, o site simplesmente sai do ar quando o teste acabar.
