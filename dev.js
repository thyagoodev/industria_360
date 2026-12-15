/**
 * npm run dev  →  liga a API (porta 3000) e o site (porta 4200) no mesmo terminal.
 * Ctrl+C desliga os dois.
 */
const { spawn } = require('child_process');
const path = require('path');

const partes = [
  { nome: 'API ', pasta: 'api', cor: '\x1b[36m' },
  { nome: 'SITE', pasta: 'industria360', cor: '\x1b[33m' },
];

const processos = partes.map(({ nome, pasta, cor }) => {
  const p = spawn('npm', ['start'], { cwd: path.join(__dirname, pasta), shell: true });
  const escrever = dados => {
    for (const linha of dados.toString().split(/\r?\n/)) {
      if (linha.trim()) console.log(`${cor}[${nome}]\x1b[0m ${linha}`);
    }
  };
  p.stdout.on('data', escrever);
  p.stderr.on('data', escrever);
  p.on('exit', codigo => console.log(`${cor}[${nome}]\x1b[0m parou (código ${codigo}).`));
  return p;
});

console.log('Ligando a API (http://localhost:3000) e o site (http://localhost:4200)... Ctrl+C desliga os dois.');

const desligar = () => {
  for (const p of processos) {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(p.pid), '/T', '/F']);
    else p.kill('SIGINT');
  }
  setTimeout(() => process.exit(0), 500);
};
process.on('SIGINT', desligar);
process.on('SIGTERM', desligar);
