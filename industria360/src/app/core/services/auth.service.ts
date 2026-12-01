import { computed, inject, Injectable, signal } from '@angular/core';
import { CadastroEmpresa, Sessao, Usuario } from '../models';
import { StorageService } from './storage.service';
import { ApiService, CHAVE_SESSAO, RecursoApi } from './api.service';
import { AcaoPermissao, perfilPode } from '../constants/permissoes';

/** Perfil com acesso total na empresa (usuários, backup, sugestões). */
export const PERFIL_ADMIN = 'Administrador';

/** Sessão salva por versões antigas (sem token) é descartada. */
function lerSessao(storage: StorageService): Sessao | null {
  const s = storage.get<Sessao>(CHAVE_SESSAO);
  return s?.token && s.usuario?.email ? s : null;
}

/**
 * Autenticação: e-mail e senha são conferidos pela API (senhas com hash bcrypt)
 * e a API devolve um token JWT, salvo neste navegador.
 *
 * Ao entrar ou sair, o site é recarregado: assim os dados da empresa são
 * carregados do zero e nada de uma empresa fica na memória de outra.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly storage = inject(StorageService);
  private readonly api = inject(ApiService);
  private readonly sessao = signal<Sessao | null>(lerSessao(this.storage));

  readonly usuario = computed<Usuario | null>(() => this.sessao()?.usuario ?? null);
  readonly autenticado = computed(() => this.sessao() !== null);
  readonly ehAdmin = computed(() => this.usuario()?.perfil === PERFIL_ADMIN);
  readonly donoPlataforma = computed(() => !!this.usuario()?.donoPlataforma);

  /** O perfil do usuário logado pode fazer esta ação? (ex.: pode('equipamentos', 'excluir')) */
  pode(recurso: RecursoApi, acao: AcaoPermissao): boolean {
    return perfilPode(this.usuario()?.perfil, recurso, acao);
  }

  /** Troca o login salvo sem recarregar o site (ex.: depois de trocar a própria senha). */
  atualizarSessao(sessao: Sessao) {
    this.storage.set(CHAVE_SESSAO, sessao);
    this.sessao.set(sessao);
  }

  /** Nome do usuário logado, usado como "responsável" nos históricos. */
  nomeResponsavel(): string {
    return this.usuario()?.nome ?? 'Usuário';
  }

  /** true = acesso liberado (o site recarrega); false = e-mail/senha inválidos. Lança erro nos demais casos. */
  async entrar(email: string, senha: string): Promise<boolean> {
    const sessao = await this.api.login(email.trim().toLowerCase(), senha);
    if (!sessao) return false;
    this.iniciarSessao(sessao);
    return true;
  }

  /** Cria a empresa e o usuário administrador, e já entra no sistema. */
  async cadastrarEmpresa(dados: CadastroEmpresa): Promise<void> {
    this.iniciarSessao(await this.api.cadastrarEmpresa({ ...dados, email: dados.email.trim().toLowerCase() }));
  }

  sair() {
    this.storage.remove(CHAVE_SESSAO);
    this.recarregarEm('#/login');
  }

  private iniciarSessao(sessao: Sessao) {
    this.storage.set(CHAVE_SESSAO, sessao);
    this.sessao.set(sessao);
    this.recarregarEm('#/dashboard');
  }

  private recarregarEm(hash: string) {
    window.location.hash = hash;
    window.location.reload();
  }
}
