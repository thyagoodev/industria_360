# Como o INDUSTRIA360 recebe dos clientes

## O que já funciona (sem intermediador, sem taxa)

| Forma | Como funciona no sistema | O que você precisa |
|---|---|---|
| **Pix** | Cada fatura mostra um **QR Code** e o **Pix copia e cola** com o valor certo e o número da fatura (`I360F<id>`). O dinheiro cai direto na sua conta. | Uma **chave Pix** numa conta bancária. Cadastre em **Financeiro → Recebimento**. |
| **Transferência (TED)** | A fatura mostra banco, agência, conta e favorecido. | Os dados da mesma conta. |

O banco **não avisa o sistema** quando o cliente paga um Pix estático ou uma TED. Por isso:

1. O cliente paga e clica em **Já paguei** (informa a forma e uma observação).
2. Você vê o aviso "cliente(s) avisaram que pagaram" no Financeiro.
3. Confere no extrato do banco e clica em **Registrar pagamento**. A fatura vira **Paga**.

Isso já basta para começar a vender de verdade.

## Para aceitar cartão de crédito e boleto (e dar baixa automática)

Cartão e boleto **não dá para receber sozinho**: é preciso um **intermediador de pagamento** (gateway).
Ele cobra o cliente, desconta uma taxa por transação e repassa o dinheiro para a sua conta. Exemplos
conhecidos no Brasil: **Asaas, Mercado Pago, PagBank, Efí (antiga Gerencianet), Pagar.me, Iugu, Stripe**.
Todos oferecem **Pix com baixa automática, boleto e cartão**, e a maioria tem **cobrança recorrente**
(assinatura mensal), que é o caso do INDUSTRIA360.

### Lista do que vocês precisam

1. **CPF ou CNPJ** do recebedor. Para vender como empresa, o ideal é **CNPJ**. Antes de abrir um MEI,
   confirme com um contador se a atividade de software pode ser MEI; se não puder, o caminho é ME (Simples Nacional).
2. **Conta bancária no mesmo nome/documento** do cadastro no intermediador (para onde o dinheiro é sacado).
3. **Conta no intermediador**, com envio de documentos (RG/CNH, comprovante, contrato social se for CNPJ).
4. **Chaves de API** do intermediador (ele fornece duas: uma de **teste/sandbox** e uma de **produção**).
5. **Site publicado na internet com HTTPS** (domínio + hospedagem). O intermediador avisa o sistema que o
   pagamento caiu por um **webhook**, e ele não consegue chamar `localhost`.
6. **Nota fiscal de serviço (NFS-e)** para cada mensalidade, emitida na prefeitura (alguns intermediadores emitem automaticamente).
7. **Termos de uso e política de privacidade** no site (exigidos pelos intermediadores e pela LGPD).

### Custos a considerar

* Taxa por transação do intermediador (varia por forma de pagamento e por empresa: compare nos sites oficiais).
* Hospedagem do site/API e do MySQL, domínio.
* Contador (se abrir CNPJ).

### Como fica no sistema depois

Com a conta no intermediador, a integração é:

1. Ao gerar a fatura, a API cria a cobrança no intermediador (Pix dinâmico, boleto ou link de cartão).
2. O cliente paga pelo link/QR Code do intermediador.
3. O intermediador chama `POST /api/financeiro/webhook` e a API marca a fatura como **Paga** sozinha.

As tabelas `faturas` e `recebimento_plataforma` já estão prontas para isso; falta escolher o intermediador
e ter as chaves de API.

**Dica para a apresentação:** a maioria dos intermediadores tem **ambiente de teste (sandbox)** gratuito, liberado
com uma conta de desenvolvedor. Dá para demonstrar cartão e boleto funcionando sem movimentar dinheiro de verdade.
