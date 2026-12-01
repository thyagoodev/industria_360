import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import {
  Assinatura, CadastroEmpresa, Chamado, Fatura, PagamentoFatura, PainelFinanceiro, Plano, Recebimento, Configuracao, Corretiva, Entidade, Equipamento, OrdemServico, Peca,
  Preventiva, Sessao, Sugestao, Tecnico, UsuarioEquipe
} from '../models';
import { NotificacaoService } from './notificacao.service';
import { StorageService } from './storage.service';

/** Recursos (tabelas) disponíveis na API. */
export interface DadosSistema {
  configuracao: Configuracao;
  equipamentos: Equipamento[];
  tecnicos: Tecnico[];
  'ordens-servico': OrdemServico[];
  chamados: Chamado[];
  preventivas: Preventiva[];
  corretivas: Corretiva[];
  pecas: Peca[];
  sugestoes: Sugestao[];
  /** Plano e uso da empresa (somente leitura; muda pela tela Financeiro). */
  assinatura: Assinatura | null;
}

export type RecursoApi = Exclude<keyof DadosSistema, 'configuracao' | 'assinatura'>;

export const CHAVE_SESSAO = 'sessao';

/** Envia o token do usuário logado em todas as chamadas à API. */
export const tokenInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(StorageService).get<Sessao>(CHAVE_SESSAO)?.token;
  return next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);
};

/**
 * Comunicação com a API REST (Node.js + Express + MySQL).
 *
 * - Depois do login, todos os dados da empresa são carregados de uma vez (`carregar`).
 * - As gravações são enviadas em FILA, uma de cada vez e na ordem em que
 *   aconteceram (ex.: o chamado é gravado antes da OS que aponta para ele).
 *   A tela é atualizada na hora; se o banco recusar, o usuário é avisado.
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly notif = inject(NotificacaoService);
  private readonly storage = inject(StorageService);
  private readonly base = '/api';

  private dados: Partial<DadosSistema> = {};
  private fila: Promise<unknown> = Promise.resolve();

  readonly status = signal<'carregando' | 'ok' | 'offline'>('carregando');
  readonly erroConexao = signal('');
  /** Quantidade de gravações ainda não confirmadas pelo banco. */
  readonly pendentes = signal(0);

  constructor() {
    // Avisa antes de fechar a aba se ainda houver algo sendo gravado
    window.addEventListener('beforeunload', ev => {
      if (this.pendentes() > 0) ev.preventDefault();
    });
  }

  /** Carga inicial (executada antes de o site abrir — ver app.config.ts). */
  async carregar(): Promise<void> {
    // Sem login não há o que carregar: o site abre na tela de acesso
    if (!this.storage.get<Sessao>(CHAVE_SESSAO)?.token) {
      this.status.set('ok');
      return;
    }
    try {
      this.dados = await firstValueFrom(this.http.get<DadosSistema>(`${this.base}/dados`));
      this.status.set('ok');
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401) {
        // Token vencido ou usuário desativado: volta para o login
        this.storage.remove(CHAVE_SESSAO);
        this.status.set('ok');
        return;
      }
      this.status.set('offline');
      this.erroConexao.set(this.mensagem(e));
    }
  }

  inicial<K extends keyof DadosSistema>(chave: K): DadosSistema[K] | undefined {
    return this.dados[chave];
  }

  // ------------------------------------------------------------------
  // Gravações em fila
  // ------------------------------------------------------------------
  salvar<T extends Entidade>(recurso: RecursoApi, item: T): void {
    this.enfileirar(() => this.http.put(`${this.base}/${recurso}/${encodeURIComponent(item.id)}`, item));
  }

  remover(recurso: RecursoApi, id: string): void {
    this.enfileirar(() => this.http.delete(`${this.base}/${recurso}/${encodeURIComponent(id)}`));
  }

  salvarConfiguracao(config: Configuracao): void {
    this.enfileirar(() => this.http.put(`${this.base}/configuracao`, config));
  }

  /** Aguarda todas as gravações pendentes terminarem. */
  aguardarFila(): Promise<unknown> {
    return this.fila;
  }

  private enfileirar(requisicao: () => Observable<unknown>): void {
    this.pendentes.update(n => n + 1);
    this.fila = this.fila
      .then(() => firstValueFrom(requisicao()))
      .catch(e => {
        if (e instanceof HttpErrorResponse && e.status === 401) return this.sessaoExpirada();
        if (e instanceof HttpErrorResponse && e.status === 402) {
          this.notif.aviso(this.mensagem(e), 'Sistema somente para consulta');
          return;
        }
        this.notif.erro(`${this.mensagem(e)} Recarregue a página (F5) para ver os dados que estão no banco.`, 'Não foi possível salvar');
      })
      .finally(() => this.pendentes.update(n => n - 1));
  }

  private sessaoExpirada() {
    this.notif.aviso('Sua sessão expirou. Entre novamente.', 'Sessão encerrada');
    this.storage.remove(CHAVE_SESSAO);
    setTimeout(() => { window.location.hash = '#/login'; window.location.reload(); }, 1500);
  }

  // ------------------------------------------------------------------
  // Autenticação
  // ------------------------------------------------------------------
  /** Retorna a sessão, ou null se e-mail/senha estiverem errados. Lança erro com a mensagem da API nos outros casos. */
  async login(email: string, senha: string): Promise<Sessao | null> {
    try {
      return await firstValueFrom(this.http.post<Sessao>(`${this.base}/auth/login`, { email, senha }));
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401) return null;
      throw new Error(this.mensagem(e));
    }
  }

  cadastrarEmpresa(dados: CadastroEmpresa): Promise<Sessao> {
    return this.chamar(this.http.post<Sessao>(`${this.base}/auth/cadastro`, dados));
  }

  /** Pede o link de nova senha por e-mail. Retorna a mensagem da API. */
  async esqueciSenha(email: string): Promise<string> {
    const r = await this.chamar(this.http.post<{ mensagem: string }>(`${this.base}/auth/esqueci`, { email }));
    return r.mensagem;
  }

  redefinirSenha(token: string, senha: string): Promise<unknown> {
    return this.chamar(this.http.post(`${this.base}/auth/redefinir`, { token, senha }));
  }

  /** Troca a senha. Os outros aparelhos são desconectados; a API devolve um login novo para este. */
  trocarMinhaSenha(senhaAtual: string, novaSenha: string): Promise<Sessao> {
    return this.chamar(this.http.post<Sessao>(`${this.base}/auth/senha`, { senhaAtual, novaSenha }));
  }

  // ------------------------------------------------------------------
  // Usuários da empresa (Administrador)
  // ------------------------------------------------------------------
  listarUsuarios(): Promise<UsuarioEquipe[]> {
    return this.chamar(this.http.get<UsuarioEquipe[]>(`${this.base}/usuarios`));
  }

  criarUsuario(dados: { nome: string; email: string; perfil: string; senha: string }): Promise<unknown> {
    return this.chamar(this.http.post(`${this.base}/usuarios`, dados));
  }

  atualizarUsuario(id: number, dados: Partial<{ nome: string; perfil: string; ativo: boolean; senha: string }>): Promise<unknown> {
    return this.chamar(this.http.patch(`${this.base}/usuarios/${id}`, dados));
  }

  // ------------------------------------------------------------------
  // Financeiro (planos, assinatura e faturas)
  // ------------------------------------------------------------------
  listarPlanos(): Promise<Plano[]> {
    return this.chamar(this.http.get<Plano[]>(`${this.base}/financeiro/planos`));
  }

  minhaAssinatura(): Promise<{ assinatura: Assinatura | null; faturas: Fatura[] }> {
    return this.chamar(this.http.get<{ assinatura: Assinatura | null; faturas: Fatura[] }>(`${this.base}/financeiro/assinatura`));
  }

  contratarPlano(planoId: number): Promise<Assinatura> {
    return this.chamar(this.http.put<Assinatura>(`${this.base}/financeiro/assinatura`, { planoId }));
  }

  painelFinanceiro(): Promise<PainelFinanceiro> {
    return this.chamar(this.http.get<PainelFinanceiro>(`${this.base}/financeiro/painel`));
  }

  salvarPlano(plano: Partial<Plano>): Promise<unknown> {
    return plano.id
      ? this.chamar(this.http.put(`${this.base}/financeiro/planos/${plano.id}`, plano))
      : this.chamar(this.http.post(`${this.base}/financeiro/planos`, plano));
  }

  atualizarAssinatura(empresaId: number, dados: { status?: string; planoId?: number; diaVencimento?: number }): Promise<unknown> {
    return this.chamar(this.http.patch(`${this.base}/financeiro/assinaturas/${empresaId}`, dados));
  }

  gerarFaturas(competencia: string): Promise<{ geradas: number }> {
    return this.chamar(this.http.post<{ geradas: number }>(`${this.base}/financeiro/faturas/gerar`, { competencia }));
  }

  atualizarFatura(id: number, status: string, formaPagamento?: string): Promise<unknown> {
    return this.chamar(this.http.patch(`${this.base}/financeiro/faturas/${id}`, { status, formaPagamento }));
  }

  recebimento(): Promise<Recebimento> {
    return this.chamar(this.http.get<Recebimento>(`${this.base}/financeiro/recebimento`));
  }

  salvarRecebimento(dados: Partial<Recebimento>): Promise<unknown> {
    return this.chamar(this.http.put(`${this.base}/financeiro/recebimento`, dados));
  }

  pagamentoFatura(id: number): Promise<PagamentoFatura> {
    return this.chamar(this.http.get<PagamentoFatura>(`${this.base}/financeiro/faturas/${id}/pagamento`));
  }

  informarPagamento(id: number, forma: string, observacao: string): Promise<unknown> {
    return this.chamar(this.http.post(`${this.base}/financeiro/faturas/${id}/informar`, { forma, observacao }));
  }

  // ------------------------------------------------------------------
  // Dados da empresa
  // ------------------------------------------------------------------
  async baixarBackup(): Promise<unknown> {
    await this.aguardarFila();
    return this.chamar(this.http.get(`${this.base}/backup`));
  }

  async importarBackup(dados: unknown): Promise<void> {
    await this.aguardarFila();
    await this.chamar(this.http.post(`${this.base}/backup`, dados));
  }

  async apagarTudo(): Promise<void> {
    await this.aguardarFila();
    await this.chamar(this.http.delete(`${this.base}/dados`));
  }

  /** Executa uma chamada direta, convertendo erros HTTP em mensagens amigáveis. */
  private async chamar<T>(obs: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(obs);
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401 && this.storage.get<Sessao>(CHAVE_SESSAO)) this.sessaoExpirada();
      throw new Error(this.mensagem(e));
    }
  }

  /** Mensagem amigável a partir de um erro HTTP. */
  private mensagem(e: unknown): string {
    if (e instanceof HttpErrorResponse) {
      const foraDoAr = 'Servidor (API) desligado. Abra um terminal na pasta "api" e rode "npm start".';
      if (e.status === 0 || e.status === 504) return foraDoAr;
      const erro = (e.error as { erro?: string } | null)?.erro;
      if (erro) return erro;
      // Erro 500/502/503 sem a mensagem da API = o proxy do "npm start" não achou a API na porta 3000
      if (e.status >= 500) return foraDoAr;
      if (e.status === 404) return 'API não encontrada.';
      return `Erro ${e.status} no servidor.`;
    }
    return e instanceof Error ? e.message : 'Erro desconhecido.';
  }
}
