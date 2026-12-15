import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { IconComponent, PageHeaderComponent } from '../../shared/components';
import { DESAFIO, EQUIPE, ESCOLA, LINHA_DO_TEMPO, OBJETIVO, TECNOLOGIAS } from '../../core/data/quem-somos';

/** Quem somos: equipe, objetivo, desafio e como o INDUSTRIA360 foi criado (textos em core/data/quem-somos.ts). */
@Component({
  selector: 'app-quem-somos',
  standalone: true,
  imports: [IconComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Quem somos" icon="equipe"
        subtitle="A equipe, o objetivo e a história do INDUSTRIA360" />

      <!-- Objetivo -->
      <section class="card hero mb-16">
        <span class="ic"><app-icon name="lampada" [size]="22" /></span>
        <div>
          <div class="rot">Nosso objetivo</div>
          <p class="frase">{{ objetivo.frase }}</p>
          <p class="muted">{{ objetivo.solucao }}</p>
        </div>
      </section>

      <div class="grid-2 mb-16">
        <!-- Quem criou -->
        <section class="card">
          <div class="card-header"><div>
            <div class="card-title">Quem criou</div>
            <div class="card-subtitle">A equipe por trás do INDUSTRIA360</div>
          </div></div>
          <ul class="equipe">
            @for (p of equipe; track p.nome) {
              <li>
                <span class="avatar grande">{{ iniciais(p.nome) }}</span>
                <div>
                  <strong>{{ p.nome }}</strong>
                  @if (p.funcao) { <span class="muted small">{{ p.funcao }}</span> }
                </div>
              </li>
            }
          </ul>
          @if (escola.length) {
            <div class="escola">
              @if (logoPetrobras() && citaPetrobras(escola.join(' '))) {
                <img class="logo-pb" [src]="LOGO_PETROBRAS" alt="Petrobras" (error)="logoPetrobras.set(false)" />
              } @else {
                <app-icon name="fabrica" [size]="16" />
              }
              <span>{{ escola.join(' · ') }}</span>
            </div>
          }
        </section>

        <!-- Desafio -->
        <section class="card">
          <div class="card-header"><div>
            <div class="card-title">O desafio</div>
            <div class="card-subtitle">De onde o projeto nasceu</div>
          </div></div>
          <div class="chips mb-16">
            @for (p of desafio.programas; track p) { <span class="tag"><app-icon name="estrela" [size]="13" /> {{ p }}</span> }
          </div>
          <p class="texto">{{ desafio.texto }}</p>
          <div class="rot mt-16">O problema que escolhemos</div>
          <ul class="problemas">
            @for (p of objetivo.problemas; track p) {
              <li><app-icon name="alerta" [size]="15" /> <span>{{ p }}</span></li>
            }
          </ul>
        </section>
      </div>

      <!-- Como criou -->
      <div class="grid-2">
        <section class="card">
          <div class="card-header"><div>
            <div class="card-title">Como criamos</div>
            <div class="card-subtitle">As tecnologias usadas no sistema</div>
          </div></div>
          <ul class="tecs">
            @for (t of tecnologias; track t.nome) {
              <li>
                <span class="tec-ic"><app-icon [name]="t.icone" [size]="18" /></span>
                <div><strong>{{ t.nome }}</strong><span class="muted small">{{ t.papel }}</span></div>
              </li>
            }
          </ul>
        </section>

        <section class="card">
          <div class="card-header"><div>
            <div class="card-title">Linha do tempo</div>
            <div class="card-subtitle">Como o projeto foi crescendo</div>
          </div></div>
          <ol class="timeline">
            @for (e of linha; track e.data) {
              <li>
                <div class="t-title">{{ e.titulo }}</div>
                <div class="t-meta">{{ e.data }}</div>
                <div class="t-note">{{ e.texto }}</div>
              </li>
            }
          </ol>
        </section>
      </div>
    </div>
  `,
  styles: [`
    .hero { display: flex; gap: 16px; align-items: flex-start; }
    .ic, .tec-ic { display: grid; place-items: center; flex: none; color: var(--orange);
      background: linear-gradient(135deg, rgba(245,158,11,.22), rgba(245,158,11,.06)); border: 1px solid rgba(245,158,11,.3); }
    .ic { width: 48px; height: 48px; border-radius: 12px; }
    .tec-ic { width: 38px; height: 38px; border-radius: 10px; }
    .rot { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; color: var(--text-muted); }
    .frase { font-size: 19px; font-weight: 700; line-height: 1.35; margin: 4px 0 8px; }
    .texto { line-height: 1.6; margin: 0; }
    .equipe, .tecs, .problemas { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
    .equipe li, .tecs li { display: flex; align-items: center; gap: 12px; }
    .equipe li > div, .tecs li > div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .avatar.grande { width: 44px; height: 44px; font-size: 15px; }
    .escola { display: flex; align-items: center; gap: 8px; margin-top: 16px; padding-top: 14px;
      border-top: 1px dashed var(--border-strong); color: var(--text-soft); font-size: 13px; }
    .problemas { margin-top: 8px; gap: 8px; }
    .problemas li { display: flex; gap: 8px; align-items: flex-start; font-size: 13.5px; line-height: 1.5; }
    .problemas app-icon { color: var(--orange); margin-top: 2px; flex: none; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; }
    /* Logo oficial em public/logos/petrobras.png (fundo branco para manter as cores da marca no tema escuro) */
    .logo-pb { height: 22px; width: auto; flex: none; background: #fff; border-radius: 3px; padding: 2px 3px; }
    @media (max-width: 900px) { .grid-2 { grid-template-columns: 1fr; } }
  `],
})
export class QuemSomosComponent {
  readonly equipe = EQUIPE;
  readonly objetivo = OBJETIVO;
  readonly desafio = DESAFIO;
  readonly tecnologias = TECNOLOGIAS;
  readonly linha = LINHA_DO_TEMPO;
  readonly escola = [ESCOLA.unidade, ESCOLA.cidade, ESCOLA.curso, ESCOLA.turma].filter(Boolean);

  /** Logo oficial da Petrobras: coloque o arquivo em public/logos/petrobras.png. Sem o arquivo, mostra o ícone padrão. */
  readonly LOGO_PETROBRAS = 'logos/petrobras.png';
  readonly logoPetrobras = signal(true);

  citaPetrobras(texto: string): boolean {
    return /petrobras/i.test(texto);
  }

  iniciais(nome: string): string {
    const partes = nome.trim().split(/\s+/);
    return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes.at(-1)![0] : '')).toUpperCase();
  }
}
