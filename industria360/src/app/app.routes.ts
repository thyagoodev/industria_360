import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { ShellComponent } from './core/layout/shell.component';
import { authGuard } from './core/guards/auth.guard';

const t = (pagina: string) => `${pagina} | INDUSTRIA360`;

/** Financeiro: só Administrador da empresa ou dono da plataforma. */
const somenteAdmin = () => {
  const auth = inject(AuthService);
  return auth.ehAdmin() || auth.donoPlataforma() ? true : inject(Router).createUrlTree(['/dashboard']);
};

export const routes: Routes = [
  {
    path: 'login',
    title: t('Acesso'),
    loadComponent: () => import('./pages/login/login.component').then(m => m.LoginComponent),
  },
  {
    path: 'cadastro',
    title: t('Cadastrar empresa'),
    loadComponent: () => import('./pages/cadastro/cadastro.component').then(m => m.CadastroComponent),
  },
  {
    path: 'esqueci-senha',
    title: t('Esqueci minha senha'),
    loadComponent: () => import('./pages/login/recuperar-senha.component').then(m => m.RecuperarSenhaComponent),
  },
  {
    path: 'redefinir-senha',
    title: t('Criar nova senha'),
    loadComponent: () => import('./pages/login/recuperar-senha.component').then(m => m.RecuperarSenhaComponent),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: t('Dashboard'), loadComponent: () => import('./pages/dashboard/dashboard.component').then(m => m.DashboardComponent) },
      { path: 'equipamentos', title: t('Equipamentos'), loadComponent: () => import('./pages/equipamentos/equipamentos.component').then(m => m.EquipamentosComponent) },
      { path: 'ordens-servico', title: t('Ordens de Serviço'), loadComponent: () => import('./pages/ordens-servico/ordens-servico.component').then(m => m.OrdensServicoComponent) },
      { path: 'chamados', title: t('Chamados'), loadComponent: () => import('./pages/chamados/chamados.component').then(m => m.ChamadosComponent) },
      { path: 'preventiva', title: t('Manutenção Preventiva'), loadComponent: () => import('./pages/preventiva/preventiva.component').then(m => m.PreventivaComponent) },
      { path: 'corretiva', title: t('Manutenção Corretiva'), loadComponent: () => import('./pages/corretiva/corretiva.component').then(m => m.CorretivaComponent) },
      { path: 'seguranca', title: t('Segurança do Trabalho'), loadComponent: () => import('./pages/seguranca/seguranca.component').then(m => m.SegurancaComponent) },
      { path: 'estoque', title: t('Estoque e Peças'), loadComponent: () => import('./pages/estoque/estoque.component').then(m => m.EstoqueComponent) },
      { path: 'tecnicos', title: t('Técnicos'), loadComponent: () => import('./pages/tecnicos/tecnicos.component').then(m => m.TecnicosComponent) },
      { path: 'relatorios', title: t('Relatórios'), loadComponent: () => import('./pages/relatorios/relatorios.component').then(m => m.RelatoriosComponent) },
      { path: 'financeiro', title: t('Financeiro'), canActivate: [somenteAdmin], loadComponent: () => import('./pages/financeiro/financeiro.component').then(m => m.FinanceiroComponent) },
      { path: 'sugestoes', title: t('Sugestões'), loadComponent: () => import('./pages/sugestoes/sugestoes.component').then(m => m.SugestoesComponent) },
      { path: 'configuracoes', title: t('Configurações'), loadComponent: () => import('./pages/configuracoes/configuracoes.component').then(m => m.ConfiguracoesComponent) },
      { path: 'quem-somos', title: t('Quem somos'), loadComponent: () => import('./pages/quem-somos/quem-somos.component').then(m => m.QuemSomosComponent) },
    ],
  },
  { path: '**', redirectTo: '' },
];
