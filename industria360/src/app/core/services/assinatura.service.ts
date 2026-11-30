import { computed, inject, Injectable, signal } from '@angular/core';
import { Assinatura } from '../models';
import { ApiService } from './api.service';

/**
 * Plano contratado pela empresa logada.
 * Carregado junto com os dados (GET /api/dados) e atualizado pela tela Financeiro.
 * A API é quem garante os limites; aqui eles só servem para avisar antes.
 */
@Injectable({ providedIn: 'root' })
export class AssinaturaService {
  private readonly api = inject(ApiService);
  readonly assinatura = signal<Assinatura | null>(this.api.inicial('assinatura') ?? null);

  /** Dias que faltam para o teste grátis acabar (null se não estiver em teste). */
  readonly diasDeTeste = computed(() => {
    const a = this.assinatura();
    if (a?.status !== 'Teste' || !a.fimTeste) return null;
    const fim = new Date(`${a.fimTeste}T23:59:59`).getTime();
    return Math.max(0, Math.ceil((fim - Date.now()) / 864e5));
  });

  atualizar(a: Assinatura | null) {
    this.assinatura.set(a);
  }

  /** Mensagem de bloqueio se cadastrar mais um equipamento passar do limite do plano. */
  limiteEquipamentos(quantidadeAtual: number): string | null {
    const a = this.assinatura();
    if (!a || a.limiteEquipamentos === null || quantidadeAtual < a.limiteEquipamentos) return null;
    return `O plano ${a.planoNome} permite até ${a.limiteEquipamentos} equipamentos. Mude de plano em Financeiro para cadastrar mais.`;
  }
}
