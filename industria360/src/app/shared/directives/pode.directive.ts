import { computed, Directive, inject, input } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { RecursoApi } from '../../core/services/api.service';
import { AcaoPermissao } from '../../core/constants/permissoes';

/**
 * Esconde o elemento se o perfil do usuário não puder fazer a ação.
 *
 *   <button podeFazer="equipamentos:excluir">Excluir</button>
 */
@Directive({
  selector: '[podeFazer]',
  standalone: true,
  host: { '[style.display]': "permitido() ? null : 'none'" },
})
export class PodeFazerDirective {
  private readonly auth = inject(AuthService);
  readonly podeFazer = input.required<`${RecursoApi}:${AcaoPermissao}`>();

  readonly permitido = computed(() => {
    const [recurso, acao] = this.podeFazer().split(':') as [RecursoApi, AcaoPermissao];
    return this.auth.pode(recurso, acao);
  });
}
