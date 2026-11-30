import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  BadgeComponent, EmptyStateComponent, IconComponent, KpiCardComponent, ModalComponent, PageHeaderComponent
} from '../../shared/components';
import { ApiService, AssinaturaService, AuthService, ConfirmacaoService, NotificacaoService } from '../../core/services';
import { Assinante, Assinatura, Fatura, PagamentoFatura, PainelFinanceiro, Plano, Recebimento, StatusAssinatura } from '../../core/models';
import { exportarCSV } from '../../shared/utils/exportacao';

type Aba = 'assinantes' | 'faturas' | 'planos' | 'recebimento';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MOEDA = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Financeiro.
 * - Administrador da empresa: vê o plano contratado, o uso, muda de plano, paga as faturas
 *   (Pix copia e cola / QR Code ou transferência) e avisa "já paguei".
 * - Dono da plataforma: vê todos os assinantes, o faturamento mensal, gera faturas,
 *   confere e registra pagamentos, define o valor de cada plano e a conta de recebimento.
 */
@Component({
  selector: 'app-financeiro',
  standalone: true,
  imports: [FormsModule, DatePipe, PageHeaderComponent, KpiCardComponent, BadgeComponent, IconComponent, ModalComponent, EmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './financeiro.component.html',
  styleUrl: './financeiro.component.css',
})
export class FinanceiroComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly notif = inject(NotificacaoService);
  private readonly confirmacao = inject(ConfirmacaoService);
  readonly auth = inject(AuthService);
  readonly assinaturaSvc = inject(AssinaturaService);

  readonly statusAssinatura: StatusAssinatura[] = ['Teste', 'Ativa', 'Suspensa', 'Cancelada'];
  readonly diasVencimento = [5, 10, 15, 20, 25];
  readonly filtrosFatura = ['', 'Pagamento informado', 'Em aberto', 'Atrasada', 'Paga', 'Cancelada'];
  readonly tiposConta = ['Corrente', 'Poupança', 'Pagamento'];

  readonly carregando = signal(true);
  readonly salvando = signal(false);
  readonly planos = signal<Plano[]>([]);

  // ---- Administrador da empresa ----
  readonly minhasFaturas = signal<Fatura[]>([]);
  readonly assinatura = this.assinaturaSvc.assinatura;
  /** Modal "Pagar fatura" (Pix + conta bancária + "Já paguei"). */
  readonly pagamento = signal<PagamentoFatura | null>(null);
  readonly formaInformada = signal('Pix');
  readonly obsInformada = signal('');
  readonly copiado = signal(false);

  // ---- Dono da plataforma ----
  readonly aba = signal<Aba>('assinantes');
  readonly painel = signal<PainelFinanceiro>({ assinantes: [], faturas: [], formasPagamento: [] });
  readonly competencia = signal(new Date().toISOString().slice(0, 7));
  readonly filtroFatura = signal<string>('');
  readonly pagando = signal<Fatura | null>(null);
  readonly formaPagamento = signal('Pix');
  readonly planoEditado = signal<Partial<Plano> | null>(null);
  readonly recebimento = signal<Recebimento | null>(null);

  readonly kpis = computed(() => {
    const { assinantes, faturas } = this.painel();
    const mesAtual = new Date().toISOString().slice(0, 7);
    const ativos = assinantes.filter(a => a.status === 'Ativa');
    const soma = (lista: Fatura[]) => lista.reduce((t, f) => t + f.valor, 0);
    return {
      mrr: ativos.reduce((t, a) => t + a.valorMensal, 0),
      ativos: ativos.length,
      teste: assinantes.filter(a => a.status === 'Teste').length,
      recebidoMes: soma(faturas.filter(f => f.status === 'Paga' && f.pagoEm?.startsWith(mesAtual))),
      aReceber: soma(faturas.filter(f => f.status === 'Em aberto' || f.status === 'Atrasada')),
      atrasado: soma(faturas.filter(f => f.status === 'Atrasada')),
      qtdAtrasadas: faturas.filter(f => f.status === 'Atrasada').length,
      informadas: faturas.filter(f => this.aguardandoConferencia(f)).length,
    };
  });

  readonly faturasFiltradas = computed(() => {
    const f = this.filtroFatura();
    if (f === 'Pagamento informado') return this.painel().faturas.filter(x => this.aguardandoConferencia(x));
    return this.painel().faturas.filter(x => !f || x.status === f);
  });

  ngOnInit() { this.recarregar(); }

  /** Cliente avisou que pagou e a fatura ainda não teve baixa. */
  aguardandoConferencia(f: Fatura) { return !!f.informadoEm && (f.status === 'Em aberto' || f.status === 'Atrasada'); }
  podePagar(f: Fatura) { return f.status === 'Em aberto' || f.status === 'Atrasada'; }

  // ------------------------------------------------------------------
  // Formatação
  // ------------------------------------------------------------------
  brl(v: number | null | undefined) { return MOEDA.format(v ?? 0); }

  mes(competencia: string) {
    const [a, m] = competencia.split('-');
    return `${MESES.at(Number(m) - 1)}/${a}`;
  }

  limite(v: number | null) { return v === null ? 'Ilimitado' : String(v); }

  /** Percentual de uso para a barra (0–100). */
  pct(uso: number, limite: number | null) { return limite ? Math.min(100, Math.round((uso / limite) * 100)) : 0; }
  tomUso(uso: number, limite: number | null) {
    const p = this.pct(uso, limite);
    return p >= 100 ? 'danger' : p >= 80 ? 'warning' : 'info';
  }

  // ------------------------------------------------------------------
  // Carga
  // ------------------------------------------------------------------
  async recarregar() {
    this.carregando.set(true);
    try {
      this.planos.set(await this.api.listarPlanos());
      if (this.auth.donoPlataforma()) {
        this.painel.set(await this.api.painelFinanceiro());
        if (!this.recebimento()) this.recebimento.set(await this.api.recebimento());
      } else {
        const r = await this.api.minhaAssinatura();
        this.assinaturaSvc.atualizar(r.assinatura);
        this.minhasFaturas.set(r.faturas);
      }
    } catch (e) {
      this.erro(e, 'Falha ao carregar o financeiro.');
    } finally {
      this.carregando.set(false);
    }
  }

  // ------------------------------------------------------------------
  // Administrador da empresa
  // ------------------------------------------------------------------
  async contratar(p: Plano) {
    const a = this.assinatura();
    const mudando = a?.status === 'Ativa';
    const ok = await this.confirmacao.confirmar({
      titulo: mudando ? 'Mudar de plano' : 'Contratar plano',
      mensagem: `${mudando ? 'Mudar para' : 'Contratar'} o plano ${p.nome} por ${this.brl(p.valorMensal)} por mês? `
        + 'A fatura do mês atual será gerada (ou ajustada) com este valor.',
      textoConfirmar: mudando ? 'Mudar de plano' : 'Contratar',
    });
    if (!ok) return;
    await this.executar(async () => {
      this.assinaturaSvc.atualizar(await this.api.contratarPlano(p.id));
      this.notif.sucesso(`Plano ${p.nome} ativo.`, 'Assinatura atualizada');
    });
  }

  async abrirPagar(f: Fatura) {
    try {
      const p = await this.api.pagamentoFatura(f.id);
      this.formaInformada.set(p.pix ? 'Pix' : 'Transferência');
      this.obsInformada.set('');
      this.copiado.set(false);
      this.pagamento.set(p);
    } catch (e) {
      this.erro(e, 'Não foi possível abrir o pagamento.');
    }
  }

  async copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set(true);
      this.notif.sucesso('Código Pix copiado. Cole no app do seu banco, na opção "Pix copia e cola".');
    } catch {
      this.notif.aviso('Não foi possível copiar automaticamente. Selecione o código e copie com Ctrl+C.');
    }
  }

  async informarPagamento(p: PagamentoFatura) {
    await this.executar(async () => {
      await this.api.informarPagamento(p.fatura.id, this.formaInformada(), this.obsInformada());
      this.notif.sucesso('Recebemos seu aviso. A fatura muda para "Paga" assim que o pagamento for conferido.', 'Pagamento informado');
      this.pagamento.set(null);
    });
  }

  ehPlanoAtual(p: Plano, a: Assinatura | null) { return a?.planoId === p.id && a.status === 'Ativa'; }

  // ------------------------------------------------------------------
  // Dono da plataforma
  // ------------------------------------------------------------------
  async mudarStatus(a: Assinante, status: string) {
    await this.executar(async () => {
      await this.api.atualizarAssinatura(a.empresaId, { status });
      this.notif.sucesso(`${a.empresaNome}: assinatura ${status.toLowerCase()}.`);
    });
  }

  async mudarPlano(a: Assinante, planoId: number) {
    await this.executar(async () => {
      await this.api.atualizarAssinatura(a.empresaId, { planoId: Number(planoId) });
      this.notif.sucesso(`${a.empresaNome} agora está no plano ${this.planos().find(p => p.id === Number(planoId))?.nome}.`);
    });
  }

  async mudarDia(a: Assinante, dia: number) {
    await this.executar(() => this.api.atualizarAssinatura(a.empresaId, { diaVencimento: Number(dia) }));
  }

  async gerarFaturas() {
    const c = this.competencia();
    if (!/^\d{4}-\d{2}$/.test(c)) { this.notif.aviso('Escolha o mês.'); return; }
    await this.executar(async () => {
      const { geradas } = await this.api.gerarFaturas(c);
      if (geradas) this.notif.sucesso(`${geradas} fatura(s) de ${this.mes(c)} gerada(s).`, 'Faturas geradas');
      else this.notif.info(`Todas as assinaturas ativas já têm fatura de ${this.mes(c)}.`);
    });
  }

  abrirPagamento(f: Fatura) {
    this.formaPagamento.set(this.painel().formasPagamento[0] ?? 'Pix');
    this.pagando.set(f);
  }

  async confirmarPagamento(f: Fatura) {
    await this.executar(async () => {
      await this.api.atualizarFatura(f.id, 'Paga', this.formaPagamento());
      this.notif.sucesso(`Pagamento de ${f.empresaNome} (${this.mes(f.competencia)}) registrado.`);
      this.pagando.set(null);
    });
  }

  async mudarFatura(f: Fatura, status: 'Em aberto' | 'Cancelada') {
    if (status === 'Cancelada') {
      const ok = await this.confirmacao.confirmar({
        titulo: 'Cancelar fatura', mensagem: `Cancelar a fatura de ${this.mes(f.competencia)} de ${f.empresaNome}?`,
        textoConfirmar: 'Cancelar fatura', perigo: true,
      });
      if (!ok) return;
    }
    await this.executar(() => this.api.atualizarFatura(f.id, status));
  }

  exportarFaturas() {
    exportarCSV('faturas.csv',
      ['Empresa', 'Competência', 'Plano', 'Valor (R$)', 'Vencimento', 'Status', 'Pago em', 'Forma de pagamento'],
      this.faturasFiltradas().map(f => [
        f.empresaNome, this.mes(f.competencia), f.planoNome, f.valor.toFixed(2).replace('.', ','),
        f.vencimento, f.status, f.pagoEm, f.formaPagamento,
      ]));
  }

  campoRec<K extends keyof Recebimento>(campo: K, valor: Recebimento[K]) {
    this.recebimento.update(r => (r ? { ...r, [campo]: valor } : r));
  }

  async salvarRecebimento() {
    const r = this.recebimento();
    if (!r) return;
    await this.executar(async () => {
      await this.api.salvarRecebimento(r);
      this.recebimento.set(await this.api.recebimento());
      this.notif.sucesso('Dados de recebimento salvos. Os clientes já veem o Pix e a conta ao pagar as faturas.');
    });
  }

  novoPlano() {
    this.planoEditado.set({ nome: '', descricao: '', valorMensal: 0, limiteUsuarios: null, limiteEquipamentos: null, ativo: true });
  }

  editarPlano(p: Plano) { this.planoEditado.set({ ...p }); }

  campoPlano<K extends keyof Plano>(campo: K, valor: Plano[K]) {
    this.planoEditado.update(p => ({ ...p, [campo]: valor }));
  }

  /** Campo de limite: vazio = ilimitado. */
  limitePlano(campo: 'limiteUsuarios' | 'limiteEquipamentos', valor: string | number | null) {
    const n = valor === '' || valor === null ? null : Number(valor);
    this.campoPlano(campo, n);
  }

  async salvarPlano(p: Partial<Plano>) {
    if (!p.nome?.trim()) { this.notif.aviso('Informe o nome do plano.'); return; }
    if (!(Number(p.valorMensal) >= 0)) { this.notif.aviso('Informe o valor mensal.'); return; }
    await this.executar(async () => {
      await this.api.salvarPlano({ ...p, nome: p.nome!.trim(), valorMensal: Number(p.valorMensal) });
      this.notif.sucesso(`Plano ${p.nome!.trim()} salvo.`);
      this.planoEditado.set(null);
    });
  }

  /** Executa uma ação, mostra o erro da API se houver e recarrega a tela. */
  private async executar(acao: () => Promise<unknown>) {
    this.salvando.set(true);
    try {
      await acao();
    } catch (e) {
      this.erro(e, 'Não foi possível concluir a operação.');
    } finally {
      this.salvando.set(false);
      await this.recarregar();
    }
  }

  private erro(e: unknown, padrao: string) {
    this.notif.erro(e instanceof Error ? e.message : padrao);
  }
}
