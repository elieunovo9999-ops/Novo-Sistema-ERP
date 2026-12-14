import React, { useState, useEffect, useMemo } from 'react';
import {
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  Radio,
  FolderTree,
  FileCode2,
  Compass,
  Briefcase,
  DollarSign,
  Receipt,
  Truck,
  Smartphone,
  AlertTriangle,
  Navigation,
  Wrench,
  CheckCircle2,
  Fuel,
  Disc,
  Users,
  UserCheck,
  UserPlus,
  Clock,
  Calculator,
  TrendingUp,
  BarChart3,
  ShieldCheck,
  LogOut,
  Layers,
  Lock,
  PanelLeftClose,
  X,
  Bot,
  Sparkles,
  Boxes,
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardList,
  Building2,
} from 'lucide-react';
import { isModuleAllowedForUser, isViewAllowedForUser } from '../data/usersData';
import { ModuleId, NexxusUser } from '../types';

export type MainViewMode = 'dashboard' | 'workbench' | 'gps' | 'overview' | 'roadmap';

export interface SubAreaItem {
  id: string;
  name: string;
  shortName: string;
  desc?: string;
  badge?: string;
  badgeColor?: string;
  icon: React.ComponentType<{ className?: string }>;
  targetType: 'view' | 'module';
  viewMode?: MainViewMode;
  moduleId?: ModuleId | 'core';
  subTab?: string;
  isAllowed: (user?: NexxusUser | null) => boolean;
}

export interface AreaDefinition {
  id: string;
  title: string;
  shortTitle: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  badgeBg: string;
  borderColor: string;
  subAreas: SubAreaItem[];
}

interface SidebarProps {
  currentView: MainViewMode;
  onSelectView: (view: MainViewMode) => void;
  selectedModuleId: ModuleId | 'core' | string;
  onSelectModule: (id: ModuleId | 'core' | string, subTab?: string) => void;
  targetSubTab?: string | null;
  currentUser?: NexxusUser | null;
  onLogout?: () => void;
  onClose?: () => void;
  onCloseMobile?: () => void;
  onToggleCollapse?: () => void;
  isDrawerMode?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onSelectView,
  selectedModuleId,
  onSelectModule,
  targetSubTab,
  currentUser,
  onLogout,
  onClose,
  onCloseMobile,
  onToggleCollapse,
  isDrawerMode = false,
}) => {
  // Definition of the Functional Areas and their Sub-Areas
  const areaDefinitions: AreaDefinition[] = useMemo(
    () => [
      {
        id: 'area_dashboard',
        title: 'Torre de Controlo & Gestão',
        shortTitle: 'Torre de Controlo',
        icon: LayoutDashboard,
        color: '#10B981',
        badgeBg: 'rgba(16, 185, 129, 0.15)',
        borderColor: 'rgba(16, 185, 129, 0.4)',
        subAreas: [
          {
            id: 'sub_dash_exec',
            name: 'Dashboard Executivo',
            shortName: 'Dashboard',
            desc: 'Torre de controlo e KPIs da frota em tempo real',
            icon: LayoutDashboard,
            targetType: 'view',
            viewMode: 'dashboard',
            isAllowed: (u) => isViewAllowedForUser(u, 'dashboard'),
          },
          {
            id: 'sub_gps_live',
            name: 'GPS & Telemetria Ao Vivo',
            shortName: 'GPS Ao Vivo',
            desc: 'Monitorização em mapa de viaturas por satélite',
            badge: 'Ao Vivo',
            badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
            icon: Radio,
            targetType: 'view',
            viewMode: 'gps',
            isAllowed: (u) => isViewAllowedForUser(u, 'gps'),
          },
          {
            id: 'sub_topologia',
            name: 'Topologia do Sistema',
            shortName: 'Topologia',
            desc: 'Mapa de nós e interconexão dos 15 módulos',
            icon: FolderTree,
            targetType: 'view',
            viewMode: 'overview',
            isAllowed: (u) => isViewAllowedForUser(u, 'overview'),
          },
          {
            id: 'sub_roadmap',
            name: 'Roadmap Técnico',
            shortName: 'Roadmap',
            desc: 'Fases de implementação e documentação de engenharia',
            icon: FileCode2,
            targetType: 'view',
            viewMode: 'roadmap',
            isAllowed: (u) => isViewAllowedForUser(u, 'roadmap'),
          },
        ],
      },
      {
        id: 'area_comercial',
        title: 'Comercial & Facturação Fiscal',
        shortTitle: 'Comercial & AGT',
        icon: DollarSign,
        color: '#3B82F6',
        badgeBg: 'rgba(59, 130, 246, 0.15)',
        borderColor: 'rgba(59, 130, 246, 0.4)',
        subAreas: [
          {
            id: 'sub_portal_cliente',
            name: 'Portal do Cliente',
            shortName: 'Portal Cliente',
            desc: 'Rastreio de cargas e pedidos diretos do cliente',
            icon: Compass,
            targetType: 'module',
            moduleId: 'portal-cliente',
            isAllowed: (u) => isModuleAllowedForUser(u, 'portal-cliente'),
          },
          {
            id: 'sub_comercial',
            name: 'Comercial & Cotações',
            shortName: 'Cotações & Pedidos',
            desc: 'Tabela de preços por tonelada/km e registo de fretes',
            icon: Briefcase,
            targetType: 'module',
            moduleId: 'comercial',
            isAllowed: (u) => isModuleAllowedForUser(u, 'comercial'),
          },
          {
            id: 'sub_proforma',
            name: 'Proformas & Facturação Fiscal AGT',
            shortName: 'Proformas & AGT',
            desc: 'Emissão de Pró-formas, facturas certificadas FT/FR, IVA e SAF-T AO',
            badge: 'Proformas & AGT',
            badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
            icon: Receipt,
            targetType: 'module',
            moduleId: 'proforma',
            isAllowed: (u) => isModuleAllowedForUser(u, 'proforma'),
          },
        ],
      },
      {
        id: 'area_operacoes',
        title: 'Operações & Despacho',
        shortTitle: 'Operações & Tráfego',
        icon: Truck,
        color: '#E2711D',
        badgeBg: 'rgba(226, 113, 29, 0.15)',
        borderColor: 'rgba(226, 113, 29, 0.4)',
        subAreas: [
          {
            id: 'sub_planeamento',
            name: 'Rotas & Planeamento',
            shortName: 'Planeamento',
            desc: 'Otimização de trajetos, janelas de entrega e despacho',
            icon: Navigation,
            targetType: 'module',
            moduleId: 'planeamento',
            isAllowed: (u) => isModuleAllowedForUser(u, 'planeamento'),
          },
          {
            id: 'sub_app_motorista',
            name: 'App do Motorista',
            shortName: 'App Motorista',
            desc: 'Manifestos de carga digitais e confirmação em rota',
            badge: 'Mobile',
            badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
            icon: Smartphone,
            targetType: 'module',
            moduleId: 'app-motorista',
            isAllowed: (u) => isModuleAllowedForUser(u, 'app-motorista'),
          },
          {
            id: 'sub_ocorrencias',
            name: 'Ocorrências & Incidentes',
            shortName: 'Ocorrências',
            desc: 'Registo de avarias na estrada e gestão de sinistros',
            icon: AlertTriangle,
            targetType: 'module',
            moduleId: 'ocorrencias',
            isAllowed: (u) => isModuleAllowedForUser(u, 'ocorrencias'),
          },
          {
            id: 'sub_gps_operacional',
            name: 'Telemetria & Rastreio',
            shortName: 'Rastreio GPS',
            desc: 'Posicionamento e sensores IoT de viaturas',
            icon: Radio,
            targetType: 'module',
            moduleId: 'gps',
            isAllowed: (u) => isModuleAllowedForUser(u, 'gps'),
          },
        ],
      },
      {
        id: 'area_frota',
        title: 'Frota, Oficina & CMMS',
        shortTitle: 'Frota & Manutenção',
        icon: Wrench,
        color: '#10B981',
        badgeBg: 'rgba(16, 185, 129, 0.15)',
        borderColor: 'rgba(16, 185, 129, 0.4)',
        subAreas: [
          {
            id: 'sub_frota',
            name: 'Gestão de Frota & CMMS',
            shortName: 'Frota & CMMS',
            desc: 'Manutenção preventiva, corretiva e fichas de viaturas',
            icon: Truck,
            targetType: 'module',
            moduleId: 'frota',
            isAllowed: (u) => isModuleAllowedForUser(u, 'frota'),
          },
          {
            id: 'sub_checklist',
            name: 'Checklist Pré-Viagem',
            shortName: 'Checklist 360°',
            desc: 'Inspeção de segurança antes da partida das viaturas',
            icon: CheckCircle2,
            targetType: 'module',
            moduleId: 'checklist',
            isAllowed: (u) => isModuleAllowedForUser(u, 'checklist'),
          },
          {
            id: 'sub_combustivel',
            name: 'Combustível & Anti-Furto',
            shortName: 'Combustível',
            desc: 'Sensores de nível de gasóleo e alertas de furto/dreno',
            badge: 'Anti-Furto',
            badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
            icon: Fuel,
            targetType: 'module',
            moduleId: 'combustivel',
            isAllowed: (u) => isModuleAllowedForUser(u, 'combustivel'),
          },
          {
            id: 'sub_pneus',
            name: 'Gestão de Pneus RFID',
            shortName: 'Pneus & Km',
            desc: 'Controlo de desgaste, pressão, recauchutagem e rotação',
            icon: Disc,
            targetType: 'module',
            moduleId: 'pneus',
            isAllowed: (u) => isModuleAllowedForUser(u, 'pneus'),
          },
        ],
      },
      {
        id: 'area_armazem',
        title: 'Armazém Central & WMS',
        shortTitle: 'Armazém & WMS',
        icon: Boxes,
        color: '#06B6D4',
        badgeBg: 'rgba(6, 182, 212, 0.15)',
        borderColor: 'rgba(6, 182, 212, 0.4)',
        subAreas: [
          {
            id: 'sub_wms_fundacao',
            name: 'Fundação WMS Multicategoria',
            shortName: 'Fundação WMS',
            desc: 'Catálogo universal, UOM, mapa físico, segregação e LPNs',
            badge: 'PRO',
            badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
            icon: Boxes,
            targetType: 'module',
            moduleId: 'armazem',
            subTab: 'fundacao',
            isAllowed: (u) => isModuleAllowedForUser(u, 'armazem'),
          },
          {
            id: 'sub_wms_operacoes_etapa3',
            name: 'Recepção Cega, Putaway & FEFO',
            shortName: 'Recepção & Putaway',
            desc: 'Conferência cega, shelf-life FEFO, putaway Poka-Yoke e reposição',
            badge: 'E3',
            badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
            icon: ClipboardList,
            targetType: 'module',
            moduleId: 'armazem',
            subTab: 'operacoes_etapa3',
            isAllowed: (u) => isModuleAllowedForUser(u, 'armazem'),
          },
          {
            id: 'sub_wms_outbound_etapa4',
            name: 'Picking, Ondas VOR & Entregas',
            shortName: 'Picking & Entregas',
            desc: 'Ondas Cluster/Batch, prioridade VOR, packing, entregas e devoluções',
            badge: 'E4',
            badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
            icon: Truck,
            targetType: 'module',
            moduleId: 'armazem',
            subTab: 'outbound_etapa4',
            isAllowed: (u) => isModuleAllowedForUser(u, 'armazem'),
          },
          {
            id: 'sub_wms_analytics_etapa5',
            name: 'KPIs, Terminal Móvel & Auditoria',
            shortName: 'KPIs & PDA',
            desc: 'Painel executivo, terminal PDA scanner, CSV e validação A–J',
            badge: 'E5',
            badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
            icon: BarChart3,
            targetType: 'module',
            moduleId: 'armazem',
            subTab: 'analytics_etapa5',
            isAllowed: (u) => isModuleAllowedForUser(u, 'armazem'),
          },
          {
            id: 'sub_wms_catalogo',
            name: 'Catálogo & Stock OEM',
            shortName: 'Catálogo & Stock',
            desc: 'Artigos SKU, localização física, PMP e alertas de ruptura',
            badge: 'WMS',
            badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
            icon: Package,
            targetType: 'module',
            moduleId: 'armazem',
            subTab: 'catalogo',
            isAllowed: (u) => isModuleAllowedForUser(u, 'armazem'),
          },
          {
            id: 'sub_wms_entradas',
            name: 'Entradas & Compras',
            shortName: 'Entradas',
            desc: 'Receção de faturas de fornecedores e atualização de stock/PMP',
            icon: ArrowDownLeft,
            targetType: 'module',
            moduleId: 'armazem',
            subTab: 'entradas',
            isAllowed: (u) => isModuleAllowedForUser(u, 'armazem'),
          },
          {
            id: 'sub_wms_saidas',
            name: 'Saídas & Requisições CMMS',
            shortName: 'Saídas CMMS',
            desc: 'Baixa de peças vinculada diretamente às OTs da oficina',
            badge: 'CMMS',
            badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
            icon: ArrowUpRight,
            targetType: 'module',
            moduleId: 'armazem',
            subTab: 'saidas',
            isAllowed: (u) => isModuleAllowedForUser(u, 'armazem'),
          },
          {
            id: 'sub_wms_financeiro',
            name: 'Financeiro, Custos & DRE',
            shortName: 'Custos & DRE',
            desc: 'Apropriação de consumo por viatura, centro de custos e DRE',
            icon: DollarSign,
            targetType: 'module',
            moduleId: 'armazem',
            subTab: 'cmms_financeiro',
            isAllowed: (u) => isModuleAllowedForUser(u, 'armazem'),
          },
          {
            id: 'sub_wms_inventario',
            name: 'Inventário & Auditoria',
            shortName: 'Inventário',
            desc: 'Contagem física, apuramento de desvios e ajustes de stock',
            icon: ClipboardList,
            targetType: 'module',
            moduleId: 'armazem',
            subTab: 'inventario',
            isAllowed: (u) => isModuleAllowedForUser(u, 'armazem'),
          },
          {
            id: 'sub_wms_fornecedores',
            name: 'Fornecedores Credenciados',
            shortName: 'Fornecedores',
            desc: 'Cadastro de fornecedores de peças OEM, NIF e prazos de pagamento',
            icon: Building2,
            targetType: 'module',
            moduleId: 'armazem',
            subTab: 'fornecedores',
            isAllowed: (u) => isModuleAllowedForUser(u, 'armazem'),
          },
        ],
      },
      {
        id: 'area_rh',
        title: 'Recursos Humanos & Pessoal',
        shortTitle: 'RH & Pessoal',
        icon: Users,
        color: '#9381FF',
        badgeBg: 'rgba(147, 129, 255, 0.15)',
        borderColor: 'rgba(147, 129, 255, 0.4)',
        subAreas: [
          {
            id: 'sub_rh_colaboradores',
            name: 'Registo de Colaboradores & Acessos',
            shortName: 'Colaboradores & RBAC',
            desc: 'Cadastro geral, ID de funcionário e controlo de acessos',
            badge: 'Novo RBAC',
            badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
            icon: UserPlus,
            targetType: 'module',
            moduleId: 'motoristas',
            subTab: 'REGISTO_COLABORADORES',
            isAllowed: (u) => isModuleAllowedForUser(u, 'motoristas'),
          },
          {
            id: 'sub_rh_compliance',
            name: 'Motoristas & Compliance',
            shortName: 'Compliance Motoristas',
            desc: 'Regulamento CE 561/2006, validade de CAM e cartões de tacógrafo',
            icon: UserCheck,
            targetType: 'module',
            moduleId: 'motoristas',
            subTab: 'MOTORISTAS_COMPLIANCE',
            isAllowed: (u) => isModuleAllowedForUser(u, 'motoristas'),
          },
          {
            id: 'sub_rh_assiduidade',
            name: 'Assiduidade & Turnos',
            shortName: 'Assiduidade & Ponto',
            desc: 'Registo de presenças, faltas e horas extraordinárias',
            icon: Clock,
            targetType: 'module',
            moduleId: 'motoristas',
            subTab: 'ASSIDUIDADE',
            isAllowed: (u) => isModuleAllowedForUser(u, 'motoristas'),
          },
          {
            id: 'sub_rh_folha',
            name: 'Folha Salarial & IRT (Lei 12/23)',
            shortName: 'Folha Salarial',
            desc: 'Cálculo de salários, escalões de IRT Angola e Segurança Social 3%',
            badge: 'Lei 12/23',
            badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
            icon: DollarSign,
            targetType: 'module',
            moduleId: 'motoristas',
            subTab: 'FOLHA_SALARIAL',
            isAllowed: (u) => isModuleAllowedForUser(u, 'motoristas'),
          },
          {
            id: 'sub_rh_simulador_lgt',
            name: 'Simulador LGT Angola',
            shortName: 'Simulador LGT',
            desc: 'Cálculo legal de indemnizações de despedimento e férias',
            icon: Calculator,
            targetType: 'module',
            moduleId: 'motoristas',
            subTab: 'SIMULADOR_LGT',
            isAllowed: (u) => isModuleAllowedForUser(u, 'motoristas'),
          },
        ],
      },
      {
        id: 'area_inteligencia',
        title: 'Inteligência & Rentabilidade',
        shortTitle: 'Analytics & BI',
        icon: TrendingUp,
        color: '#818CF8',
        badgeBg: 'rgba(129, 140, 248, 0.15)',
        borderColor: 'rgba(129, 140, 248, 0.4)',
        subAreas: [
          {
            id: 'sub_custo_km',
            name: 'Custo por Km (CPK Real)',
            shortName: 'Custo por Km',
            desc: 'Estrutura de custos operacionais e margem por rota',
            icon: TrendingUp,
            targetType: 'module',
            moduleId: 'custo-km',
            isAllowed: (u) => isModuleAllowedForUser(u, 'custo-km'),
          },
          {
            id: 'sub_relatorios',
            name: 'Relatórios Executivos & BI',
            shortName: 'Relatórios & BI',
            desc: 'Dashboards analíticos, auditoria e performance de fretes',
            icon: BarChart3,
            targetType: 'module',
            moduleId: 'relatorios',
            isAllowed: (u) => isModuleAllowedForUser(u, 'relatorios'),
          },
        ],
      },
      {
        id: 'area_governanca',
        title: 'Governação & Direção Geral',
        shortTitle: 'Governação Core',
        icon: ShieldCheck,
        color: '#F59E0B',
        badgeBg: 'rgba(245, 158, 11, 0.15)',
        borderColor: 'rgba(245, 158, 11, 0.4)',
        subAreas: [
          {
            id: 'sub_director_ai',
            name: 'Orquestrador Soberano de IA',
            shortName: 'Orquestrador IA',
            desc: 'Intervenção em tempo real, comandos executivos e diretrizes vivas',
            badge: 'IA Soberana',
            badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
            icon: Bot,
            targetType: 'module',
            moduleId: 'director-ai',
            isAllowed: (u) => isModuleAllowedForUser(u, 'director-ai'),
          },
          {
            id: 'sub_core_governanca',
            name: 'Consola de Alçadas & Despacho',
            shortName: 'Alçadas & Despacho',
            desc: 'Aprovação de orçamentos > 200.000 Kz e desbloqueios de exceção',
            badge: 'Alçadas',
            badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
            icon: ShieldCheck,
            targetType: 'module',
            moduleId: 'core',
            isAllowed: (u) => isModuleAllowedForUser(u, 'core'),
          },
        ],
      },
    ],
    []
  );

  // Filter areas so that only areas with at least one authorized sub-area are shown
  const visibleAreas = useMemo(() => {
    return areaDefinitions
      .map((area) => {
        const allowedSubAreas = area.subAreas.filter((sub) => sub.isAllowed(currentUser));
        return {
          ...area,
          subAreas: allowedSubAreas,
        };
      })
      .filter((area) => area.subAreas.length > 0);
  }, [areaDefinitions, currentUser]);

  // Determine which area contains the active item
  const findActiveAreaId = (): string => {
    if (currentView === 'dashboard') return 'area_dashboard';
    if (currentView === 'gps') return 'area_dashboard';
    if (currentView === 'overview') return 'area_dashboard';
    if (currentView === 'roadmap') return 'area_dashboard';

    if (currentView === 'workbench') {
      for (const area of visibleAreas) {
        const hasModule = area.subAreas.some((s) => s.moduleId === selectedModuleId);
        if (hasModule) return area.id;
      }
    }
    return visibleAreas[0]?.id || 'area_dashboard';
  };

  // State: expanded areas (Accordion behavior: only open when clicked)
  // By default, open the area that contains the active item
  const [expandedAreas, setExpandedAreas] = useState<Record<string, boolean>>(() => {
    const active = findActiveAreaId();
    return { [active]: true };
  });

  // Keep active area open when current navigation changes
  useEffect(() => {
    const active = findActiveAreaId();
    if (active) {
      setExpandedAreas((prev) => ({
        ...prev,
        [active]: true,
      }));
    }
  }, [currentView, selectedModuleId]);

  // Toggle an area on click
  const handleToggleArea = (areaId: string) => {
    setExpandedAreas((prev) => ({
      ...prev,
      [areaId]: !prev[areaId],
    }));
  };

  // Check if all visible areas are expanded
  const allExpanded = visibleAreas.length > 0 && visibleAreas.every((a) => expandedAreas[a.id]);

  const handleToggleAllAreas = () => {
    if (allExpanded) {
      const active = findActiveAreaId();
      setExpandedAreas({ [active]: true });
    } else {
      const all: Record<string, boolean> = {};
      visibleAreas.forEach((a) => {
        all[a.id] = true;
      });
      setExpandedAreas(all);
    }
  };

  // Handle clicking a sub-area
  const handleSelectSubArea = (sub: SubAreaItem) => {
    if (sub.targetType === 'view' && sub.viewMode) {
      onSelectView(sub.viewMode);
      if (sub.viewMode === 'dashboard') {
        onSelectModule('dashboard');
      }
    } else if (sub.targetType === 'module' && sub.moduleId) {
      onSelectModule(sub.moduleId, sub.subTab);
      if (currentView !== 'workbench') {
        onSelectView('workbench');
      }
    }
    if (onClose) {
      onClose();
    }
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  // Helper to test if a sub-area is currently active
  const isSubAreaActive = (sub: SubAreaItem): boolean => {
    if (sub.targetType === 'view') {
      return currentView === sub.viewMode;
    }
    if (sub.targetType === 'module') {
      if (currentView !== 'workbench') return false;
      if (selectedModuleId !== sub.moduleId) return false;
      if (sub.subTab) {
        if (targetSubTab) {
          return sub.subTab === targetSubTab;
        }
        // Quando nenhum subTab específico foi passado, destaca apenas a aba padrão do módulo
        if (sub.moduleId === 'armazem') return sub.subTab === 'fundacao';
        if (sub.moduleId === 'motoristas') return sub.subTab === 'MOTORISTAS_COMPLIANCE';
      }
      return true;
    }
    return false;
  };

  return (
    <aside
      className={`${
        isDrawerMode ? 'w-full h-full' : 'w-80'
      } flex-shrink-0 bg-[#0E1116] border-r border-[#1E232B] flex flex-col h-screen sticky top-0 overflow-y-auto select-none`}
    >
      {/* Brand Header */}
      <div className="p-4 border-b border-[#1E232B] bg-[#0A0D11]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-lg font-black tracking-tight text-white">
              NEXXUS<span className="text-amber-500">·</span>LOGÍSTICA
            </span>
            <span className="rounded bg-[#181C24] px-1.5 py-0.5 text-[9.5px] font-bold text-amber-400 border border-[#2A313E] font-mono">
              ANGOLA
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono text-slate-400 bg-[#14171E] px-2 py-0.5 rounded border border-[#222731]">
              v3.2
            </span>
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                title="Fechar Menu de Áreas"
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#14171E] hover:bg-[#1C2029] text-slate-300 hover:text-white border border-[#222731] text-xs font-semibold transition cursor-pointer"
              >
                <X className="h-4 w-4 text-slate-400" />
                <span>Fechar</span>
              </button>
            ) : onToggleCollapse ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Recolher Menu de Áreas"
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#14171E] border border-transparent hover:border-[#222731] transition cursor-pointer"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
        <p className="mt-1 text-[11px] text-slate-400 leading-snug">
          Gestão de Frotas, Telemetria &amp; Facturação Fiscal AGT
        </p>
      </div>

      {/* Instruction Note with Toggle All */}
      <div className="px-4 pt-3 pb-1 border-b border-[#1E232B] bg-[#0E1116]/80">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <div className="flex items-center gap-1.5">
            <span className="text-amber-400 font-bold uppercase tracking-wider">
              {visibleAreas.length} ÁREAS
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-[10px] text-slate-400">Matriz Operacional</span>
          </div>
          <button
            type="button"
            onClick={handleToggleAllAreas}
            className="text-[10.5px] font-semibold text-slate-300 hover:text-amber-400 transition cursor-pointer"
          >
            {allExpanded ? 'Recolher Todas' : 'Expandir Todas'}
          </button>
        </div>
        <p className="text-[10px] text-slate-500 mt-0.5 pb-2">
          Selecione a área para expandir ou aceder aos módulos integrados.
        </p>
      </div>

      {/* Main Areas Navigation: Only Areas at Top Level, Sub-Areas visible ONLY on click */}
      <nav className="flex-1 px-3 py-2 space-y-1.5 overflow-y-auto">
        {visibleAreas.map((area) => {
          const isExpanded = !!expandedAreas[area.id];
          const hasActiveChild = area.subAreas.some((s) => isSubAreaActive(s));
          const Icon = area.icon;

          return (
            <div
              key={area.id}
              className={`rounded-lg transition-all border ${
                hasActiveChild
                  ? 'border-amber-500/40 bg-[#161A22]'
                  : isExpanded
                  ? 'border-[#2A313E] bg-[#14171F]'
                  : 'border-[#1E232B] bg-[#12151B] hover:bg-[#151921] hover:border-[#262D3B]'
              }`}
            >
              {/* AREA HEADER BUTTON: Toggles expansion on click */}
              <button
                type="button"
                onClick={() => handleToggleArea(area.id)}
                className="w-full flex items-center justify-between p-2.5 rounded-lg transition text-left cursor-pointer group"
                aria-expanded={isExpanded}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="flex h-7 w-7 items-center justify-center rounded shrink-0 transition"
                    style={{
                      backgroundColor: area.badgeBg,
                      color: area.color,
                      border: `1px solid ${area.borderColor}`,
                    }}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <span
                      className={`text-xs font-bold block truncate transition ${
                        hasActiveChild ? 'text-white' : 'text-slate-300 group-hover:text-white'
                      }`}
                    >
                      {area.title}
                    </span>
                    <span className="text-[10px] text-slate-500 block font-mono">
                      {area.subAreas.length} {area.subAreas.length === 1 ? 'sub-área' : 'sub-áreas'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 pl-1">
                  {hasActiveChild && (
                    <span
                      className="h-1.5 w-1.5 rounded-full animate-pulse bg-amber-400"
                    />
                  )}
                  <div
                    className={`p-1 rounded text-slate-400 group-hover:text-white transition-transform duration-200 ${
                      isExpanded ? 'rotate-0 text-white' : '-rotate-90 text-slate-500'
                    }`}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </div>
                </div>
              </button>

              {/* SUB-AREAS: Displayed ONLY when clicking on the area (when expanded) */}
              {isExpanded && (
                <div className="px-2 pb-2.5 pt-0.5 space-y-1 border-t border-[#1E232B] mt-1">
                  {area.subAreas.map((sub) => {
                    const active = isSubAreaActive(sub);
                    const SubIcon = sub.icon;

                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => handleSelectSubArea(sub)}
                        className={`w-full flex items-center justify-between gap-2 pl-3 pr-2.5 py-2 rounded text-xs transition text-left cursor-pointer group/sub ${
                          active
                            ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                            : 'text-slate-300 hover:text-white hover:bg-[#1B202A]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 transition ${
                              active ? 'bg-slate-950' : 'bg-slate-600'
                            }`}
                          />
                          <SubIcon
                            className={`h-3.5 w-3.5 shrink-0 transition ${
                              active ? 'text-slate-950' : 'text-slate-400 group-hover/sub:text-slate-200'
                            }`}
                          />
                          <span className="truncate text-[11.5px] leading-tight font-medium">{sub.name}</span>
                        </div>

                        {sub.badge && (
                          <span
                            className={`shrink-0 text-[9px] font-mono font-bold px-1.5 py-0.2 rounded border ${
                              active
                                ? 'bg-slate-950 text-amber-400 border-slate-950'
                                : 'bg-[#181C24] text-slate-300 border-[#262D3B]'
                            }`}
                          >
                            {sub.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* User Profile & Lateral Bar Footer */}
      <div className="p-3 border-t border-[#1E232B] bg-[#0A0D11] space-y-2">
        {currentUser && (
          <div className="p-2.5 rounded-lg bg-[#12151B] border border-[#1E232B] space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-amber-500/15 text-amber-300 font-mono font-bold text-xs border border-amber-500/30"
                >
                  {currentUser.avatarInitials}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{currentUser.name}</p>
                  <p className="text-[10px] text-slate-400 truncate font-mono">
                    {currentUser.employeeNumber ? `ID: ${currentUser.employeeNumber}` : currentUser.roleTitle}
                  </p>
                </div>
              </div>

              {onLogout && (
                <button
                  onClick={onLogout}
                  title="Terminar Sessão"
                  className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 rounded transition cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between text-[10px] pt-1 border-t border-[#1E232B]">
              <span className="text-slate-400 font-medium">Acesso RBAC:</span>
              <span className="font-mono text-amber-400 font-semibold truncate max-w-[170px]" title={currentUser.scopeDescription}>
                {currentUser.scopeLabel}
              </span>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between text-[10.5px] text-slate-400 px-1 font-mono">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            AGT ONLINE
          </span>
          <span className="text-slate-500">NEXXUS ANGOLA</span>
        </div>
      </div>
    </aside>
  );
};


