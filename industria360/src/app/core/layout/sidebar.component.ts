import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { IconComponent, LogoComponent } from '../../shared/components';
import {
  AssinaturaService, AuthService, ChamadoService, ConfiguracaoService, EstoqueService, OrdemServicoService, PreventivaService, SugestaoService
} from '../services';

interface ItemMenu {
  rota: string; rotulo: string; icone: string; contador?: () => number; tom?: 'danger' | 'warning' | 'info';
  /** Quando definido, o item só aparece se retornar true. */
  visivel?: () => boolean;
}
interface GrupoMenu { titulo: string; itens: ItemMenu[]; }

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent {
  private readonly os = inject(OrdemServicoService);
  private readonly chamados = inject(ChamadoService);
  private readonly preventivas = inject(PreventivaService);
  private readonly estoque = inject(EstoqueService);
  private readonly sugestoes = inject(SugestaoService);
  private readonly auth = inject(AuthService);
  private readonly assinatura = inject(AssinaturaService);
  readonly config = inject(ConfiguracaoService);
  readonly navegou = output<void>();

  private readonly osAbertas = computed(() => this.os.itens().filter(o => this.os.estaAtiva(o)).length);
  private readonly chamadosAbertos = computed(() => this.chamados.itens().filter(c => c.status === 'Aberto' || c.status === 'Em análise').length);
  private readonly prevPendentes = computed(() => this.preventivas.itens().filter(p => {
    const s = this.preventivas.status(p); return s === 'Atrasada' || s === 'Próxima do vencimento';
  }).length);
  private readonly estoqueAlerta = computed(() => this.estoque.itens().filter(p => this.estoque.nivel(p) !== 'Normal').length);
  /** Só quem gerencia as sugestões (admin ou dono da plataforma) vê o contador de novas. */
  private readonly sugestoesNovas = computed(() => (this.sugestoes.podeGerenciar() ? this.sugestoes.novas() : 0));

  /** Financeiro: só Administrador/dono. O ponto vermelho avisa teste vencido ou assinatura parada. */
  private readonly verFinanceiro = computed(() => this.auth.ehAdmin() || this.auth.donoPlataforma());
  private readonly alertaFinanceiro = computed(() => {
    if (this.auth.donoPlataforma()) return 0;
    const a = this.assinatura.assinatura();
    return a && (a.testeVencido || a.status === 'Suspensa' || a.status === 'Cancelada') ? 1 : 0;
  });

  readonly grupos: GrupoMenu[] = [
    { titulo: 'Visão geral', itens: [
      { rota: '/dashboard', rotulo: 'Dashboard', icone: 'dashboard' },
    ]},
    { titulo: 'Operação', itens: [
      { rota: '/equipamentos', rotulo: 'Equipamentos', icone: 'equipamento' },
      { rota: '/ordens-servico', rotulo: 'Ordens de Serviço', icone: 'os', contador: this.osAbertas, tom: 'info' },
      { rota: '/chamados', rotulo: 'Chamados', icone: 'chamado', contador: this.chamadosAbertos, tom: 'danger' },
    ]},
    { titulo: 'Manutenção', itens: [
      { rota: '/preventiva', rotulo: 'Manutenção Preventiva', icone: 'calendario', contador: this.prevPendentes, tom: 'warning' },
      { rota: '/corretiva', rotulo: 'Manutenção Corretiva', icone: 'ferramenta' },
      { rota: '/seguranca', rotulo: 'Segurança do Trabalho', icone: 'escudo' },
    ]},
    { titulo: 'Recursos', itens: [
      { rota: '/estoque', rotulo: 'Estoque e Peças', icone: 'estoque', contador: this.estoqueAlerta, tom: 'warning' },
      { rota: '/tecnicos', rotulo: 'Técnicos', icone: 'equipe' },
    ]},
    { titulo: 'Gestão', itens: [
      { rota: '/relatorios', rotulo: 'Relatórios', icone: 'relatorio' },
      { rota: '/financeiro', rotulo: 'Financeiro', icone: 'banco', contador: this.alertaFinanceiro, tom: 'danger', visivel: this.verFinanceiro },
      { rota: '/sugestoes', rotulo: 'Sugestões', icone: 'mensagem', contador: this.sugestoesNovas, tom: 'info' },
      { rota: '/configuracoes', rotulo: 'Configurações', icone: 'config' },
    ]},
    { titulo: 'Sobre', itens: [
      { rota: '/quem-somos', rotulo: 'Quem somos', icone: 'info' },
    ]},
  ];
}
