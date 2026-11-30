import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IconComponent, LogoComponent } from '../../shared/components';
import { ApiService, NotificacaoService } from '../../core/services';

/**
 * "Esqueci minha senha" (#/esqueci-senha) e "Criar nova senha" (#/redefinir-senha?token=...).
 * O link com o token chega por e-mail e vale por 1 hora.
 */
@Component({
  selector: 'app-recuperar-senha',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tela">
      <form class="card-login" (ngSubmit)="token() ? redefinir() : pedir()" novalidate>
        <app-logo [size]="44" />

        @if (!token()) {
          <h2>Esqueci minha senha</h2>
          <p class="sub">Informe o e-mail da sua conta. Vamos enviar um link para você criar uma nova senha.</p>

          @if (mensagem()) {
            <div class="alert alert-info"><app-icon name="email" [size]="16" /><div>{{ mensagem() }} Confira também a caixa de spam.</div></div>
          } @else {
            <div class="field">
              <label for="remail">E-mail</label>
              <div class="input-ic">
                <app-icon name="email" [size]="16" />
                <input id="remail" name="email" type="email" class="input" autocomplete="email" placeholder="seuemail@gmail.com"
                  [ngModel]="email()" (ngModelChange)="email.set($event)" />
              </div>
            </div>
          }
        } @else {
          <h2>Criar nova senha</h2>
          <p class="sub">Escolha uma senha com pelo menos 6 caracteres.</p>
          <div class="field">
            <label for="rsenha">Nova senha</label>
            <div class="input-ic">
              <app-icon name="cadeado" [size]="16" />
              <input id="rsenha" name="senha" [type]="mostrar() ? 'text' : 'password'" class="input" autocomplete="new-password"
                [ngModel]="senha()" (ngModelChange)="senha.set($event)" />
              <button type="button" class="toggle" (click)="mostrar.set(!mostrar())" aria-label="Mostrar senha"><app-icon name="ver" [size]="16" /></button>
            </div>
          </div>
          <div class="field">
            <label for="rconf">Repita a nova senha</label>
            <div class="input-ic">
              <app-icon name="cadeado" [size]="16" />
              <input id="rconf" name="confirmacao" [type]="mostrar() ? 'text' : 'password'" class="input" autocomplete="new-password"
                [ngModel]="confirmacao()" (ngModelChange)="confirmacao.set($event)" />
            </div>
          </div>
        }

        @if (erro()) { <div class="alert alert-danger"><app-icon name="alerta" [size]="16" /> {{ erro() }}</div> }

        @if (!mensagem()) {
          <button type="submit" class="btn btn-primary btn-block lg" [disabled]="enviando()">
            {{ enviando() ? 'Aguarde…' : token() ? 'Salvar nova senha' : 'Enviar link' }}
          </button>
        }
        <div class="alt"><a routerLink="/login">Voltar para o login</a></div>
      </form>
    </div>
  `,
  styles: [`
    .tela { min-height: 100vh; display: grid; place-items: center; padding: 16px;
      background: radial-gradient(800px 400px at 50% -10%, rgba(245,158,11,.12), transparent 60%), var(--bg); }
    .card-login { width: 100%; max-width: 420px; display: flex; flex-direction: column; gap: 16px; padding: 32px; background: var(--surface);
      border: 1px solid var(--border); border-radius: var(--radius-lg); box-shadow: var(--shadow-lg); --logo-text: var(--text); --logo-muted: var(--text-muted); }
    h2 { font-size: 22px; margin-top: 8px; }
    .sub { color: var(--text-muted); font-size: 13px; margin-top: -10px; }
    .input-ic { position: relative; }
    .input-ic > app-icon { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; }
    .input-ic .input { padding-left: 38px; height: 44px; }
    .toggle { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); border: 0; background: transparent; color: var(--text-muted); cursor: pointer; padding: 8px; }
    .btn.lg { height: 46px; font-size: 14.5px; }
    .alt { text-align: center; font-size: 13px; }
    .alt a { color: var(--orange); font-weight: 700; }
  `],
})
export class RecuperarSenhaComponent {
  private readonly api = inject(ApiService);
  private readonly notif = inject(NotificacaoService);
  private readonly router = inject(Router);

  /** Vem da URL: #/redefinir-senha?token=... */
  readonly tokenUrl = input<string | undefined>(undefined, { alias: 'token' });
  readonly token = computed(() => this.tokenUrl() ?? '');

  readonly email = signal('');
  readonly senha = signal('');
  readonly confirmacao = signal('');
  readonly mostrar = signal(false);
  readonly erro = signal('');
  readonly mensagem = signal('');
  readonly enviando = signal(false);

  async pedir() {
    this.erro.set('');
    const email = this.email().trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { this.erro.set('Informe um e-mail válido.'); return; }
    await this.executar(async () => this.mensagem.set(await this.api.esqueciSenha(email)));
  }

  async redefinir() {
    this.erro.set('');
    if (this.senha().length < 6) { this.erro.set('A senha deve ter pelo menos 6 caracteres.'); return; }
    if (this.senha() !== this.confirmacao()) { this.erro.set('As duas senhas não são iguais.'); return; }
    await this.executar(async () => {
      await this.api.redefinirSenha(this.token(), this.senha());
      this.notif.sucesso('Senha alterada. Entre com a nova senha.', 'Pronto');
      this.router.navigate(['/login']);
    });
  }

  private async executar(acao: () => Promise<unknown>) {
    this.enviando.set(true);
    try {
      await acao();
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : 'Não foi possível concluir.');
    } finally {
      this.enviando.set(false);
    }
  }
}
