import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from './icon.component';
import { analisarSeguranca, LINK_NRS_OFICIAIS } from '../../core/data/normas-seguranca';

/**
 * Painel "Segurança do trabalho": mostra as NRs aplicáveis e os cuidados para a manutenção,
 * calculados a partir do tipo de manutenção e dos textos (equipamento, descrição do serviço…).
 *
 * Uso: <app-seguranca-nr [tipo]="'Preventiva'" [textos]="[equipamento.nome, equipamento.categoria, descricao]" />
 */
@Component({
  selector: 'app-seguranca-nr',
  standalone: true,
  imports: [IconComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="seg" aria-label="Segurança do trabalho">
      <header class="seg-head">
        <span class="seg-ic"><app-icon name="escudo" [size]="18" /></span>
        <div class="seg-tit">
          <strong>Segurança do trabalho</strong>
          <span>NRs aplicáveis a esta manutenção {{ analise().tipo ? '(' + analise().tipo + ')' : '' }}</span>
        </div>
        <div class="seg-chips">
          @for (n of analise().normas; track n.norma.codigo) {
            <span class="nr-chip" [class.alto]="n.norma.risco === 'alto'" [title]="n.norma.titulo">{{ n.norma.codigo }}</span>
          }
        </div>
      </header>

      <ul class="cuidados">
        @for (c of analise().cuidados; track c) {
          <li><app-icon name="alerta" [size]="14" /> <span>{{ c }}</span></li>
        }
      </ul>

      <div class="nrs">
        @for (n of analise().normas; track n.norma.codigo) {
          <details class="nr" [open]="abrirAltos() && n.norma.risco === 'alto' && n.motivos.length > 0 && !ehSoTipo(n.motivos)">
            <summary>
              <span class="nr-cod" [class.alto]="n.norma.risco === 'alto'">{{ n.norma.codigo }}</span>
              <span class="nr-tit">{{ n.norma.titulo }}</span>
              <span class="nr-mot">{{ n.motivos.join(' · ') }}</span>
            </summary>
            <div class="nr-body">
              <p class="quando">{{ n.norma.quandoAplica }}</p>
              <ul class="recs">
                @for (r of n.norma.recomendacoes; track r) { <li>{{ r }}</li> }
              </ul>
              <div class="meta">
                <div><span class="lbl">Proteção</span> {{ n.norma.protecao.join(', ') }}</div>
                <div><span class="lbl">Capacitação</span> {{ n.norma.capacitacao }}</div>
              </div>
            </div>
          </details>
        }
      </div>

      <footer class="seg-foot">
        Orientação de referência: não substitui a APR, o PGR e o SESMT da empresa.
        <a routerLink="/seguranca">Ver todas as NRs</a> ·
        <a [href]="linkOficial" target="_blank" rel="noopener">Textos oficiais (gov.br)</a>
      </footer>
    </section>
  `,
  styles: [`
    .seg { border: 1px solid rgba(245,158,11,.35); background: rgba(245,158,11,.05); border-radius: var(--radius); padding: 14px; display: grid; gap: 10px; }
    .seg-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .seg-ic { width: 32px; height: 32px; border-radius: 8px; display: grid; place-items: center; background: rgba(245,158,11,.16); color: var(--orange); flex: none; }
    .seg-tit { display: grid; flex: 1; min-width: 180px; }
    .seg-tit strong { font-size: 14px; }
    .seg-tit span { font-size: 12px; color: var(--text-muted); }
    .seg-chips { display: flex; gap: 6px; flex-wrap: wrap; }
    .nr-chip { font: 600 11px var(--mono); padding: 3px 7px; border-radius: 6px; border: 1px solid var(--border-strong); color: var(--text-soft); }
    .nr-chip.alto, .nr-cod.alto { border-color: rgba(220,38,38,.5); color: var(--red); background: rgba(220,38,38,.08); }
    .cuidados { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    .cuidados li { display: flex; gap: 8px; font-size: 13px; color: var(--text-soft); align-items: flex-start; }
    .cuidados app-icon { color: var(--orange); margin-top: 2px; }
    .nrs { display: grid; gap: 6px; }
    .nr { border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface); }
    .nr summary { cursor: pointer; display: flex; gap: 8px; align-items: baseline; padding: 8px 10px; flex-wrap: wrap; list-style-position: inside; }
    .nr-cod { font: 600 11px var(--mono); padding: 2px 6px; border-radius: 5px; border: 1px solid var(--border-strong); flex: none; }
    .nr-tit { font-size: 13px; font-weight: 600; flex: 1; min-width: 160px; }
    .nr-mot { font-size: 11.5px; color: var(--text-muted); }
    .nr-body { padding: 0 12px 12px; display: grid; gap: 8px; }
    .quando { font-size: 12.5px; color: var(--text-muted); margin: 0; }
    .recs { margin: 0; padding-left: 18px; display: grid; gap: 4px; font-size: 13px; }
    .meta { display: grid; gap: 4px; font-size: 12.5px; color: var(--text-soft); }
    .lbl { font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--text-muted); font-weight: 600; margin-right: 6px; }
    .seg-foot { font-size: 11.5px; color: var(--text-muted); }
    .seg-foot a { color: var(--orange); }
  `],
})
export class SegurancaNrComponent {
  /** Tipo de manutenção: Corretiva, Preventiva, Preditiva, Inspeção ou Melhoria. */
  readonly tipo = input<string>('Corretiva');
  /** Textos usados para identificar riscos (equipamento, categoria, descrição do serviço…). */
  readonly textos = input<(string | null | undefined)[]>([]);
  /** Abre automaticamente as NRs de risco alto detectadas pelo equipamento/descrição. */
  readonly abrirAltos = input<boolean>(true);

  readonly linkOficial = LINK_NRS_OFICIAIS;
  readonly analise = computed(() => analisarSeguranca(this.tipo(), this.textos()));

  /** A NR foi indicada só por causa do tipo de manutenção (não por um risco detectado). */
  ehSoTipo(motivos: string[]) { return motivos.every(m => m.startsWith('manutenção')); }
}
