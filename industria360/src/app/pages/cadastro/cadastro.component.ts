import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IconComponent, LogoComponent } from '../../shared/components';
import { AuthService } from '../../core/services';
import { campoInvalido, mensagemErro, naoVazio } from '../../shared/utils/formulario';

/** As duas senhas precisam ser iguais. */
function senhasIguais(g: AbstractControl): ValidationErrors | null {
  const senha = g.get('senha')?.value;
  const conf = g.get('confirmacao');
  if (conf && conf.value && conf.value !== senha) {
    conf.setErrors({ ...(conf.errors ?? {}), diferente: true });
  } else if (conf?.hasError('diferente')) {
    const { diferente: _, ...resto } = conf.errors ?? {};
    conf.setErrors(Object.keys(resto).length ? resto : null);
  }
  return null;
}

/** Cadastro público: cria a empresa e o primeiro usuário (Administrador). */
@Component({
  selector: 'app-cadastro',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, IconComponent, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cadastro.component.html',
  styleUrls: ['../login/login.component.css', './cadastro.component.css'],
})
export class CadastroComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  readonly erro = signal('');
  readonly enviado = signal(false);
  readonly salvando = signal(false);
  readonly mostrarSenha = signal(false);
  readonly ano = new Date().getFullYear();

  readonly form = this.fb.nonNullable.group({
    empresa: ['', [Validators.required, naoVazio, Validators.minLength(2), Validators.maxLength(150)]],
    cnpj: ['', Validators.pattern(/^(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})?$/)],
    nome: ['', [Validators.required, naoVazio, Validators.minLength(3), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    senha: ['', [Validators.required, Validators.minLength(6)]],
    confirmacao: ['', Validators.required],
  }, { validators: senhasIguais });

  constructor() {
    if (this.auth.autenticado()) this.router.navigate(['/dashboard']);
  }

  inv(c: string) { return campoInvalido(this.form, c, this.enviado()); }
  msg(c: string) {
    const ctrl = this.form.get(c);
    if (c === 'confirmacao' && ctrl?.hasError('diferente')) return 'As senhas não conferem.';
    if (c === 'cnpj' && ctrl?.hasError('pattern')) return 'Use o formato 00.000.000/0000-00.';
    return mensagemErro(this.form, c);
  }

  /** Máscara de CNPJ durante a digitação. */
  formatarCnpj() {
    const d = this.form.controls.cnpj.value.replace(/\D/g, '').slice(0, 14);
    let f = d;
    if (d.length > 2) f = `${d.slice(0, 2)}.${d.slice(2)}`;
    if (d.length > 5) f = `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
    if (d.length > 8) f = `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
    if (d.length > 12) f = `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
    this.form.controls.cnpj.setValue(f, { emitEvent: false });
  }

  async cadastrar() {
    this.enviado.set(true);
    this.erro.set('');
    this.form.updateValueAndValidity();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erro.set('Verifique os campos destacados.');
      return;
    }
    const v = this.form.getRawValue();
    this.salvando.set(true);
    try {
      // Em caso de sucesso o site recarrega já logado, no Dashboard
      await this.auth.cadastrarEmpresa({ empresa: v.empresa.trim(), cnpj: v.cnpj, nome: v.nome.trim(), email: v.email, senha: v.senha });
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : 'Não foi possível concluir o cadastro.');
      this.salvando.set(false);
    }
  }
}
