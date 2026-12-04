import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IconComponent, PageHeaderComponent, SegurancaNrComponent } from '../../shared/components';
import { EquipamentoService } from '../../core/services';
import { TIPOS_MANUTENCAO } from '../../core/constants/opcoes';
import {
  analisarSeguranca, CodigoNR, LINK_NRS_OFICIAIS, NORMAS, SEGURANCA_POR_TIPO
} from '../../core/data/normas-seguranca';

/**
 * Segurança do Trabalho: consulta das NRs aplicadas à manutenção.
 * - simulador (tipo de manutenção + equipamento/serviço → NRs e cuidados);
 * - NRs de risco detectadas em cada equipamento cadastrado;
 * - matriz tipo de manutenção × NR;
 * - resumo de cada NR.
 */
@Component({
  selector: 'app-seguranca',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, PageHeaderComponent, SegurancaNrComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Segurança do Trabalho" icon="escudo"
        subtitle="Normas Regulamentadoras (NRs) aplicadas a cada tipo de manutenção">
        <a class="btn" [href]="linkOficial" target="_blank" rel="noopener"><app-icon name="link" [size]="16" /> Textos oficiais (gov.br)</a>
      </app-page-header>

      <div class="alert alert-warning mb-16">
        <app-icon name="alerta" [size]="16" />
        As recomendações são uma orientação de referência para o planejamento da manutenção. Elas não substituem a Análise de Risco (APR),
        o Programa de Gerenciamento de Riscos (PGR) e o SESMT/engenheiro de segurança da empresa.
      </div>

      <!-- Simulador -->
      <div class="card mb-16">
        <div class="card-header"><div><div class="card-title">Consultar NRs para uma manutenção</div>
          <div class="card-subtitle">Escolha o tipo e descreva o equipamento ou o serviço (ex.: "troca do motor da ponte rolante", "inspeção da caldeira")</div></div></div>
        <div class="sim">
          <select class="select" [ngModel]="simTipo()" (ngModelChange)="simTipo.set($event)" aria-label="Tipo de manutenção">
            @for (t of tipos; track t) { <option [value]="t">{{ t }}</option> }
          </select>
          <select class="select" [ngModel]="simEquip()" (ngModelChange)="simEquip.set($event)" aria-label="Equipamento">
            <option value="">Sem equipamento cadastrado</option>
            @for (e of eqSvc.itens(); track e.id) { <option [value]="e.id">{{ e.codigo }} · {{ e.nome }}</option> }
          </select>
          <input class="input" placeholder="Descreva o serviço…" [ngModel]="simTexto()" (ngModelChange)="simTexto.set($event)" />
        </div>
        <app-seguranca-nr [tipo]="simTipo()" [textos]="simTextos()" />
      </div>

      <!-- Equipamentos x NRs -->
      <div class="card mb-16">
        <div class="card-header"><div><div class="card-title">NRs de risco nos seus equipamentos</div>
          <div class="card-subtitle">Identificadas pelo nome, categoria, descrição e localização do equipamento. A NR-12 vale para todos.</div></div></div>
        @if (equipamentosRisco().length) {
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>Equipamento</th><th>Categoria</th><th>NRs específicas</th></tr></thead>
              <tbody>
                @for (l of equipamentosRisco(); track l.id) {
                  <tr>
                    <td><div class="cell-main">{{ l.rotulo }}</div></td>
                    <td>{{ l.categoria || '—' }}</td>
                    <td><div class="chips-nr">
                      @for (n of l.normas; track n.codigo) { <span class="nr-chip" [title]="n.motivo">{{ n.codigo }} · {{ n.motivo }}</span> }
                    </div></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="muted vazio">
            @if (eqSvc.itens().length) { Nenhum equipamento com risco específico identificado (elétrico, pressão, altura, espaço confinado, inflamáveis ou içamento). }
            @else { Cadastre equipamentos em <a routerLink="/equipamentos">Equipamentos</a> para ver as NRs de cada um. }
          </p>
        }
      </div>

      <!-- Matriz -->
      <div class="card mb-16">
        <div class="card-header"><div><div class="card-title">Matriz: tipo de manutenção × NR</div>
          <div class="card-subtitle">● sempre se aplica ao tipo · ○ se aplica conforme o equipamento ou o serviço</div></div></div>
        <div class="table-wrap">
          <table class="table matriz">
            <thead><tr><th>NR</th>@for (t of tipos; track t) { <th class="text-center">{{ t }}</th> }</tr></thead>
            <tbody>
              @for (n of normas; track n.codigo) {
                <tr>
                  <td><span class="mono strong">{{ n.codigo }}</span> <span class="muted small">{{ n.titulo }}</span></td>
                  @for (t of tipos; track t) {
                    <td class="text-center" [class.on]="sempre(t, n.codigo)">{{ sempre(t, n.codigo) ? '●' : '○' }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- NRs -->
      <h3 class="section-title">As NRs da manutenção</h3>
      <div class="grid-2 nrs">
        @for (n of normas; track n.codigo) {
          <div class="card nr-card" [class.alto]="n.risco === 'alto'">
            <div class="nr-top">
              <span class="nr-cod">{{ n.codigo }}</span>
              @if (n.risco === 'alto') { <span class="badge badge-danger">Risco alto</span> }
            </div>
            <h4>{{ n.titulo }}</h4>
            <p class="muted small">{{ n.quandoAplica }}</p>
            <ul>@for (r of n.recomendacoes; track r) { <li>{{ r }}</li> }</ul>
            <div class="small"><strong>Proteção:</strong> {{ n.protecao.join(', ') }}</div>
            <div class="small"><strong>Capacitação:</strong> {{ n.capacitacao }}</div>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .sim { display: grid; grid-template-columns: 180px 260px 1fr; gap: 10px; margin-bottom: 12px; }
    @media (max-width: 860px) { .sim { grid-template-columns: 1fr; } }
    .chips-nr { display: flex; gap: 6px; flex-wrap: wrap; }
    .nr-chip { font-size: 11.5px; padding: 3px 8px; border-radius: 6px; border: 1px solid rgba(220,38,38,.45); color: var(--red); background: rgba(220,38,38,.07); white-space: nowrap; }
    .vazio { padding: 4px 0; }
    .matriz td.on { color: var(--orange); font-weight: 700; }
    .matriz td { color: var(--text-muted); }
    .nrs { align-items: start; }
    .nr-card { display: grid; gap: 8px; }
    .nr-card.alto { border-color: rgba(220,38,38,.35); }
    .nr-top { display: flex; align-items: center; gap: 8px; }
    .nr-cod { font: 700 13px var(--mono); color: var(--orange); }
    .nr-card h4 { font-size: 15px; margin: 0; }
    .nr-card ul { margin: 0; padding-left: 18px; display: grid; gap: 4px; font-size: 13px; }
    .nr-card p { margin: 0; }
  `],
})
export class SegurancaComponent {
  readonly eqSvc = inject(EquipamentoService);
  readonly tipos = TIPOS_MANUTENCAO;
  readonly linkOficial = LINK_NRS_OFICIAIS;
  readonly normas = Object.values(NORMAS);

  readonly simTipo = signal<string>('Corretiva');
  readonly simEquip = signal('');
  readonly simTexto = signal('');
  readonly simTextos = computed(() => [...this.eqSvc.textosSeguranca(this.simEquip()), this.simTexto()]);

  /** Equipamentos com NRs de risco específico (detectadas pelas palavras-chave, não pelo tipo). */
  readonly equipamentosRisco = computed(() =>
    this.eqSvc.itens()
      .map(e => {
        const a = analisarSeguranca('', this.eqSvc.textosSeguranca(e.id));
        const normas = a.normas
          .filter(n => n.motivos.some(m => !m.startsWith('manutenção')))
          .map(n => ({ codigo: n.norma.codigo, motivo: n.motivos.filter(m => !m.startsWith('manutenção')).join(', ') }));
        return { id: e.id, rotulo: `${e.codigo} · ${e.nome}`, categoria: e.categoria, normas };
      })
      .filter(l => l.normas.length > 0)
  );

  sempre(tipo: string, nr: CodigoNR) { return SEGURANCA_POR_TIPO[tipo]?.normas.includes(nr) ?? false; }
}
