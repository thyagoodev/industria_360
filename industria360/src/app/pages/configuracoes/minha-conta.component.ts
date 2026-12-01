import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { IconComponent } from '../../shared/components';
import { ApiService, AuthService, NotificacaoService } from '../../core/services';

/** Dados do usuário logado e troca da própria senha. */
@Component({
  selector: 'app-minha-conta',
  standalone: true,
  imports: [ReactiveFormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card">
      <div class="card-header"><div><div class="card-title">Minha conta</div></div></div>
      <div class="dados">
        <div><span>Nome</span><strong>{{ auth.usuario()?.nome }}</strong></div>
        <div><span>E-mail de acesso</span><strong>{{ auth.usuario()?.email }}</strong></div>
        <div><span>Empresa</span><strong>{{ auth.usuario()?.empresaNome }}</strong></div>
        <div><span>Perfil</span><strong>{{ auth.usuario()?.perfil }}{{ auth.donoPlataforma() ? ' · Dono da plataforma' : '' }}</strong></div>
      </div>
    </div>

    <div class="card mt-16">
      <div class="card-header"><div><div class="card-title">Trocar senha</div><div class="card-subtitle">Use pelo menos 6 caracteres</div></div></div>
      <form [formGroup]="form" (ngSubmit)="trocar()" novalidate class="form-grid">
        <div class="field full">
          <label for="satual">Senha atual</label>
          <input id="satual" type="password" class="input" formControlName="atual" autocomplete="current-password" />
        </div>
        <div class="field">
          <label for="snova">Nova senha</label>
          <input id="snova" type="password" class="input" formControlName="nova" autocomplete="new-password" />
        </div>
        <div class="field">
          <label for="sconf">Confirmar nova senha</label>
          <input id="sconf" type="password" class="input" formControlName="confirmacao" autocomplete="new-password" />
        </div>
        @if (erro()) { <div class="full alert alert-danger"><app-icon name="alerta" [size]="16" /> {{ erro() }}</div> }
        <div class="full row-end"><button type="submit" class="btn btn-primary" [disabled]="salvando()"><app-icon name="cadeado" [size]="16" /> Trocar senha</button></div>
      </form>
    </div>
  `,
  styles: [`
    .dados { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
    .dados div { display: flex; flex-direction: column; gap: 2px; padding: 12px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--border); min-width: 0; }
    .dados span { font-size: 11.5px; color: var(--text-muted); text-transform: uppercase; letter-spacing: .05em; font-weight: 600; }
    .dados strong { overflow-wrap: anywhere; }
    .row-end { display: flex; justify-content: flex-end; }
  `],
})
export class MinhaContaComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly notif = inject(NotificacaoService);
  readonly auth = inject(AuthService);

  readonly erro = signal('');
  readonly salvando = signal(false);
  readonly form = this.fb.nonNullable.group({
    atual: ['', Validators.required],
    nova: ['', [Validators.required, Validators.minLength(6)]],
    confirmacao: ['', Validators.required],
  });

  async trocar() {
    this.erro.set('');
    const v = this.form.getRawValue();
    if (!v.atual || !v.nova) return this.erro.set('Preencha a senha atual e a nova senha.');
    if (v.nova.length < 6) return this.erro.set('A nova senha deve ter pelo menos 6 caracteres.');
    if (v.nova !== v.confirmacao) return this.erro.set('A confirmação não confere com a nova senha.');
    this.salvando.set(true);
    try {
      this.auth.atualizarSessao(await this.api.trocarMinhaSenha(v.atual, v.nova));
      this.notif.sucesso('Use a nova senha no próximo acesso. Os outros computadores e celulares foram desconectados.', 'Senha alterada');
      this.form.reset();
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : 'Não foi possível trocar a senha.');
    } finally {
      this.salvando.set(false);
    }
  }
}
