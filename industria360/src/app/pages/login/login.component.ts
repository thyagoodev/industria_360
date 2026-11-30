import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IconComponent, LogoComponent } from '../../shared/components';
import { AuthService } from '../../core/services';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, IconComponent, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  readonly erro = signal('');
  readonly enviado = signal(false);
  readonly entrando = signal(false);
  readonly mostrarSenha = signal(false);
  readonly ano = new Date().getFullYear();

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', Validators.required],
  });

  constructor() {
    if (this.auth.autenticado()) this.router.navigate(['/dashboard']);
  }

  async entrar() {
    this.enviado.set(true);
    this.erro.set('');
    if (this.form.invalid) {
      this.erro.set(this.form.controls.email.hasError('email') ? 'Informe um e-mail válido.' : 'Informe e-mail e senha.');
      return;
    }
    const { email, senha } = this.form.getRawValue();
    this.entrando.set(true);
    try {
      // Em caso de sucesso o site recarrega já no Dashboard
      if (!(await this.auth.entrar(email, senha))) {
        this.erro.set('E-mail ou senha inválidos.');
        this.entrando.set(false);
      }
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : 'Não foi possível entrar.');
      this.entrando.set(false);
    }
  }
}
