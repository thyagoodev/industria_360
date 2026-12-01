import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

/**
 * Aviso embaixo de um campo de seleção cuja lista ainda está vazia
 * (setores, categorias, especialidades, prioridades), com link para Configurações.
 * Uso: <app-lista-vazia [itens]="config.config().setores" nome="setor" aba="setores" />
 */
@Component({
  selector: 'app-lista-vazia',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!itens().length) {
      <span class="hint vazia">Nenhum(a) {{ nome() }} cadastrado(a).
        @if (auth.ehAdmin()) {
          <a [routerLink]="['/configuracoes']" [queryParams]="{ aba: aba() }">Cadastrar em Configurações</a>
        } @else { Peça ao Administrador para cadastrar em Configurações. }</span>
    }
  `,
  styles: [`
    .vazia { color: var(--yellow); }
    a { color: var(--orange); font-weight: 600; text-decoration: underline; }
  `],
})
export class ListaVaziaComponent {
  readonly auth = inject(AuthService);
  readonly itens = input.required<readonly unknown[]>();
  readonly nome = input.required<string>();
  readonly aba = input.required<'setores' | 'categorias' | 'prioridades'>();
}
