import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { BadgeComponent, EmptyStateComponent, IconComponent, ModalComponent } from '../../shared/components';
import { ApiService, AuthService, ConfirmacaoService, NotificacaoService } from '../../core/services';
import { UsuarioEquipe } from '../../core/models';
import { PERFIS_USUARIO } from '../../core/constants/opcoes';
import { campoInvalido, mensagemErro, naoVazio } from '../../shared/utils/formulario';
import { iniciais } from '../../shared/utils/codigos';

/** Equipe da empresa: criar contas, mudar perfil, redefinir senha e desativar. Somente Administrador. */
@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, DatePipe, IconComponent, BadgeComponent, ModalComponent, EmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Usuários da empresa</div>
          <div class="card-subtitle">Quem pode entrar no sistema · cada pessoa usa o próprio e-mail e senha</div>
        </div>
        <button class="btn btn-primary btn-sm" (click)="novo()"><app-icon name="mais" [size]="14" /> Novo usuário</button>
      </div>

      @if (carregando()) {
        <p class="muted small pad">Carregando…</p>
      } @else {
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th>Desde</th><th class="text-right">Ações</th></tr></thead>
            <tbody>
              @for (u of usuarios(); track u.id) {
                <tr [class.inativo]="!u.ativo">
                  <td><div class="row"><span class="avatar">{{ iniciais(u.nome) }}</span><span class="cell-main">{{ u.nome }}</span>
                    @if (u.id === auth.usuario()?.id) { <span class="tag">você</span> }</div></td>
                  <td>{{ u.email }}</td>
                  <td>
                    <select class="select sm" [ngModel]="u.perfil" (ngModelChange)="mudarPerfil(u, $event)" aria-label="Perfil">
                      @for (p of perfis; track p) { <option [value]="p">{{ p }}</option> }
                    </select>
                  </td>
                  <td><app-badge [value]="u.ativo ? 'Ativo' : 'Inativo'" /></td>
                  <td class="nowrap">{{ u.criadoEm | date: 'dd/MM/yyyy' }}</td>
                  <td class="text-right"><div class="actions">
                    <button class="icon-btn" title="Redefinir senha" (click)="abrirSenha(u)"><app-icon name="cadeado" [size]="16" /></button>
                    @if (u.id !== auth.usuario()?.id) {
                      <button class="icon-btn" [class.danger]="u.ativo" [title]="u.ativo ? 'Desativar acesso' : 'Reativar acesso'" (click)="alternarAtivo(u)">
                        <app-icon [name]="u.ativo ? 'desligar' : 'check-circulo'" [size]="16" />
                      </button>
                    }
                  </div></td>
                </tr>
              } @empty {
                <tr><td colspan="6"><app-empty-state icon="equipe" title="Nenhum usuário" message="" /></td></tr>
              }
            </tbody>
          </table>
        </div>
      }
      <div class="alert alert-info mt-16">
        <app-icon name="info" [size]="16" />
        <div><b>Administrador</b> gerencia usuários, backup e sugestões. Os demais perfis usam todas as telas de operação.
          Um usuário desativado perde o acesso na hora.</div>
      </div>
    </div>

    @if (formAberto()) {
      <app-modal title="Novo usuário" icon="usuario" size="md" subtitle="A pessoa entra com este e-mail e a senha inicial" (close)="formAberto.set(false)">
        <form id="formUsu" [formGroup]="form" (ngSubmit)="criar()" novalidate class="form-grid">
          <div class="field full">
            <label for="unome">Nome completo <span class="req">*</span></label>
            <input id="unome" class="input" formControlName="nome" [class.invalid]="inv('nome')" />
            @if (inv('nome')) { <span class="error-msg">{{ erro('nome') }}</span> }
          </div>
          <div class="field full">
            <label for="uemail">E-mail <span class="req">*</span></label>
            <input id="uemail" type="email" class="input" formControlName="email" placeholder="nome@gmail.com" [class.invalid]="inv('email')" />
            @if (inv('email')) { <span class="error-msg">{{ erro('email') }}</span> }
          </div>
          <div class="field">
            <label for="uperfil">Perfil <span class="req">*</span></label>
            <select id="uperfil" class="select" formControlName="perfil">
              @for (p of perfis; track p) { <option [value]="p">{{ p }}</option> }
            </select>
          </div>
          <div class="field">
            <label for="usenha">Senha inicial <span class="req">*</span></label>
            <input id="usenha" class="input" formControlName="senha" placeholder="Mín. 6 caracteres" [class.invalid]="inv('senha')" />
            @if (inv('senha')) { <span class="error-msg">{{ erro('senha') }}</span> }
            @else { <span class="hint">Repasse à pessoa; ela pode trocar em Minha conta.</span> }
          </div>
        </form>
        <div modal-footer>
          <button type="button" class="btn" (click)="formAberto.set(false)">Cancelar</button>
          <button type="submit" form="formUsu" class="btn btn-primary" [disabled]="salvando()"><app-icon name="check" [size]="16" /> Criar usuário</button>
        </div>
      </app-modal>
    }

    @if (redefinindo(); as u) {
      <app-modal title="Redefinir senha" icon="cadeado" size="sm" [subtitle]="u.nome + ' · ' + u.email" (close)="redefinindo.set(null)">
        <div class="field">
          <label for="rsenha">Nova senha</label>
          <input id="rsenha" class="input" placeholder="Mín. 6 caracteres" [ngModel]="novaSenha()" (ngModelChange)="novaSenha.set($event)" />
          <span class="hint">Repasse a nova senha à pessoa.</span>
        </div>
        <div modal-footer>
          <button type="button" class="btn" (click)="redefinindo.set(null)">Cancelar</button>
          <button type="button" class="btn btn-primary" [disabled]="salvando() || novaSenha().length < 6" (click)="salvarSenha(u)"><app-icon name="check" [size]="16" /> Salvar senha</button>
        </div>
      </app-modal>
    }
  `,
  styles: [`
    .pad { padding: 12px 0; }
    .select.sm { height: 32px; font-size: 12.5px; min-width: 140px; }
    tr.inativo td { opacity: .55; }
    .tag { margin-left: 6px; }
  `],
})
export class UsuariosComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly notif = inject(NotificacaoService);
  private readonly confirmacao = inject(ConfirmacaoService);
  readonly auth = inject(AuthService);

  readonly perfis = PERFIS_USUARIO;
  readonly iniciais = iniciais;
  readonly usuarios = signal<UsuarioEquipe[]>([]);
  readonly carregando = signal(true);
  readonly salvando = signal(false);

  readonly formAberto = signal(false);
  readonly enviado = signal(false);
  readonly form = this.fb.nonNullable.group({
    nome: ['', [Validators.required, naoVazio, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    perfil: ['Planejamento', Validators.required],
    senha: ['', [Validators.required, Validators.minLength(6)]],
  });

  readonly redefinindo = signal<UsuarioEquipe | null>(null);
  readonly novaSenha = signal('');

  ngOnInit() { this.recarregar(); }

  inv(c: string) { return campoInvalido(this.form, c, this.enviado()); }
  erro(c: string) { return mensagemErro(this.form, c); }

  async recarregar() {
    try {
      this.usuarios.set(await this.api.listarUsuarios());
    } catch (e) {
      this.notif.erro(e instanceof Error ? e.message : 'Falha ao carregar os usuários.');
    } finally {
      this.carregando.set(false);
    }
  }

  novo() {
    this.enviado.set(false);
    this.form.reset({ nome: '', email: '', perfil: 'Planejamento', senha: '' });
    this.formAberto.set(true);
  }

  async criar() {
    this.enviado.set(true);
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.salvando.set(true);
    try {
      await this.api.criarUsuario({ ...v, nome: v.nome.trim(), email: v.email.trim().toLowerCase() });
      this.notif.sucesso(`${v.nome.trim()} já pode entrar com ${v.email.trim().toLowerCase()}.`, 'Usuário criado');
      this.formAberto.set(false);
      await this.recarregar();
    } catch (e) {
      this.notif.erro(e instanceof Error ? e.message : 'Falha ao criar o usuário.');
    } finally {
      this.salvando.set(false);
    }
  }

  async mudarPerfil(u: UsuarioEquipe, perfil: string) {
    await this.atualizar(u, { perfil }, `${u.nome} agora é ${perfil}.`);
  }

  async alternarAtivo(u: UsuarioEquipe) {
    if (u.ativo) {
      const ok = await this.confirmacao.confirmar({
        titulo: 'Desativar usuário', mensagem: `${u.nome} não conseguirá mais entrar no sistema. Você pode reativar depois.`,
        textoConfirmar: 'Desativar', perigo: true,
      });
      if (!ok) return;
    }
    await this.atualizar(u, { ativo: !u.ativo }, u.ativo ? `${u.nome} foi desativado(a).` : `${u.nome} foi reativado(a).`);
  }

  abrirSenha(u: UsuarioEquipe) {
    this.novaSenha.set('');
    this.redefinindo.set(u);
  }

  async salvarSenha(u: UsuarioEquipe) {
    if (await this.atualizar(u, { senha: this.novaSenha() }, `Senha de ${u.nome} redefinida.`)) this.redefinindo.set(null);
  }

  private async atualizar(u: UsuarioEquipe, dados: Parameters<ApiService['atualizarUsuario']>[1], sucesso: string): Promise<boolean> {
    this.salvando.set(true);
    try {
      await this.api.atualizarUsuario(u.id, dados);
      this.notif.sucesso(sucesso);
      return true;
    } catch (e) {
      this.notif.erro(e instanceof Error ? e.message : 'Falha ao atualizar o usuário.');
      return false;
    } finally {
      this.salvando.set(false);
      await this.recarregar(); // reflete o estado real (ou desfaz a mudança na tela, em caso de erro)
    }
  }
}
