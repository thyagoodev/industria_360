/**
 * Pix "copia e cola" (BR Code estático) no padrão do Banco Central (EMV QRCPS-MPM).
 *
 * Gera o texto que qualquer app de banco entende: chave Pix do recebedor + valor
 * + identificador da cobrança (txid). Não precisa de intermediador nem de taxa:
 * o dinheiro cai direto na conta dona da chave Pix.
 *
 * Limitação do Pix estático: o banco não avisa o sistema quando o cliente paga.
 * Por isso o cliente clica em "Já paguei" e o dono da plataforma confere o extrato.
 */
const QRCode = require('qrcode');

/** Campo EMV: ID (2 dígitos) + tamanho (2 dígitos) + valor. */
function campo(id, valor) {
  const v = String(valor);
  return id + String(v.length).padStart(2, '0') + v;
}

/** CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF), exigido no fim do BR Code. */
function crc16(texto) {
  let crc = 0xffff;
  for (const byte of Buffer.from(texto, 'utf8')) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Nome e cidade no BR Code: sem acentos, maiúsculas, tamanho máximo do padrão. */
function limpar(texto, max) {
  return String(texto ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
    .toUpperCase().slice(0, max);
}

const CHAVE_ALEATORIA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Deixa a chave Pix no formato que os bancos aceitam:
 *   e-mail            → minúsculas, sem espaços
 *   chave aleatória   → como está (é um UUID, os traços fazem parte)
 *   celular           → "+55 79 99957-0973" vira "+5579999570973"
 *   CPF/CNPJ          → "123.456.789-00" vira "12345678900"
 */
function normalizarChave(chave) {
  const c = String(chave ?? '').trim();
  if (!c) return '';
  if (c.includes('@')) return c.replace(/\s/g, '').toLowerCase();
  if (CHAVE_ALEATORIA.test(c)) return c.toLowerCase();
  const digitos = c.replace(/\D/g, '');
  return c.startsWith('+') ? `+${digitos}` : digitos;
}

/**
 * Monta o Pix copia e cola.
 * @param {{ chave: string, nome: string, cidade: string, valor: number, txid: string, descricao?: string }} p
 */
function copiaECola({ chave, nome, cidade, valor, txid, descricao }) {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', normalizarChave(chave))
    + (descricao ? campo('02', limpar(descricao, 40)) : '');
  const id = String(txid).replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  const semCrc = campo('00', '01')
    + campo('26', conta)
    + campo('52', '0000')
    + campo('53', '986')                       // real brasileiro
    + campo('54', Number(valor).toFixed(2))
    + campo('58', 'BR')
    + campo('59', limpar(nome, 25) || 'RECEBEDOR')
    + campo('60', limpar(cidade, 15) || 'BRASIL')
    + campo('62', campo('05', id))
    + '6304';
  return semCrc + crc16(semCrc);
}

/** Imagem PNG (data URL) do QR Code. */
function qrCode(texto) {
  return QRCode.toDataURL(texto, { errorCorrectionLevel: 'M', margin: 1, width: 280 });
}

module.exports = { copiaECola, qrCode, crc16, normalizarChave };
