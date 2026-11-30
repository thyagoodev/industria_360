/**
 * Envio de e-mails (SMTP), usado no "Esqueci minha senha".
 *
 * Configure no api/.env (ex.: Gmail com "senha de app"):
 *   SMTP_HOST=smtp.gmail.com
 *   SMTP_PORTA=465
 *   SMTP_USUARIO=seuemail@gmail.com
 *   SMTP_SENHA=senha-de-app-de-16-letras
 *   SMTP_REMETENTE="INDUSTRIA360 <seuemail@gmail.com>"
 *
 * Sem SMTP configurado, o e-mail não é enviado: o conteúdo aparece no
 * terminal da API (útil para testar na sala de aula).
 */
const nodemailer = require('nodemailer');

const configurado = () => !!(process.env.SMTP_HOST && process.env.SMTP_USUARIO && process.env.SMTP_SENHA);

let transporte = null;
function obterTransporte() {
  if (!transporte) {
    const porta = Number(process.env.SMTP_PORTA || 465);
    transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: porta,
      secure: porta === 465,
      auth: { user: process.env.SMTP_USUARIO, pass: process.env.SMTP_SENHA },
    });
  }
  return transporte;
}

/** Envia um e-mail. Retorna true se enviou de verdade. */
async function enviarEmail({ para, assunto, texto, html }) {
  if (!configurado()) {
    console.log('\n[E-MAIL NÃO ENVIADO: configure SMTP no api/.env]');
    console.log(`Para: ${para}\nAssunto: ${assunto}\n${texto}\n`);
    return false;
  }
  await obterTransporte().sendMail({
    from: process.env.SMTP_REMETENTE || process.env.SMTP_USUARIO,
    to: para, subject: assunto, text: texto, html,
  });
  return true;
}

module.exports = { enviarEmail, emailConfigurado: configurado };
