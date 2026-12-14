import React, { useEffect, useState } from 'react';
import {
  Layers,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Truck,
  DollarSign,
  ShieldCheck,
  Fuel,
  Wrench,
  Navigation,
  Sparkles,
  Lock,
  ArrowRight,
  ShieldAlert,
  FileText,
  Printer,
  ChevronDown,
  Download,
  Database,
  Search,
  Briefcase,
  Users,
  BarChart3,
  Bot,
  Radio,
  Receipt,
  Smartphone,
  AlertTriangle,
  Disc,
  Compass,
  Boxes,
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardList,
  Building2,
} from 'lucide-react';
import { MODULES, CLUSTERS, GOVERNANCE_NODE } from '../data/modulesData';
import { isModuleAllowedForUser } from '../data/usersData';
import { db } from '../services/storage';
import { pdfExportService } from '../services/pdfExportService';
import { managementReportService } from '../services/managementReportService';
import { PdfExportCenterModal } from './modals/PdfExportCenterModal';
import { DatabasePersistenceModal } from './modals/DatabasePersistenceModal';
import {
  Driver,
  FuelRecord,
  Incident,
  Invoice,
  MaintenanceRecord,
  ModuleId,
  NexxusUser,
  PreTripChecklist,
  TireRecord,
  TransportOrder,
  Vehicle,
} from '../types';

// Stations
import { PortalClienteStation } from './workbench/PortalClienteStation';
import { ComercialStation } from './workbench/ComercialStation';
import { AgtFinanceStation } from './workbench/AgtFinanceStation';
import { PlaneamentoStation } from './workbench/PlaneamentoStation';
import { AppMotoristaStation } from './workbench/AppMotoristaStation';
import { GpsStation } from './workbench/GpsStation';
import { FrotaStation } from './workbench/FrotaStation';
import { ManutencaoStation } from './workbench/ManutencaoStation';
import { ArmazemStation, ArmazemTab } from './workbench/ArmazemStation';
import { ChecklistStation } from './workbench/ChecklistStation';
import { PneusStation } from './workbench/PneusStation';
import { CombustivelStation } from './workbench/CombustivelStation';
import { MotoristasStation } from './workbench/MotoristasStation';
import { RHStation, RHStationTab } from './workbench/RHStation';
import { VideotelemetriaStation } from './workbench/VideotelemetriaStation';
import { OcorrenciasStation } from './workbench/OcorrenciasStation';
import { DashboardStation } from './workbench/DashboardStation';
import { CoreGovernancaStation } from './workbench/CoreGovernancaStation';
import { DirectorAiStation } from './workbench/DirectorAiStation';
import { RelatoriosStation } from './workbench/RelatoriosStation';
import { ShiftActionCenter } from './workbench/ShiftActionCenter';

interface OperationalWorkbenchProps {
  activeModuleId: ModuleId | 'core' | string;
  onNavigateModule: (id: ModuleId | 'core' | string) => void;
  currentUser?: NexxusUser | null;
  initialSubTab?: string | null;
}

export const OperationalWorkbench: React.FC<OperationalWorkbenchProps> = ({
  activeModuleId,
  onNavigateModule,
  currentUser,
  initialSubTab,
}) => {
  const [orders, setOrders] = useState<TransportOrder[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [maintenances, setMaintenances] = useState<MaintenanceRecord[]>([]);
  const [tires, setTires] = useState<TireRecord[]>([]);
  const [fuelRecords, setFuelRecords] = useState<FuelRecord[]>([]);
  const [checklists, setChecklists] = useState<PreTripChecklist[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [rhTab, setRhTab] = useState<RHStationTab>('MOTORISTAS_COMPLIANCE');
  const [armazemTab, setArmazemTab] = useState<ArmazemTab>('fundacao');
  const [comercialTab, setComercialTab] = useState<'simulador' | 'rotas' | 'clientes' | 'compras'>('simulador');
  const [financeTab, setFinanceTab] = useState<'overview' | 'issuer' | 'iva_caixa' | 'tesouraria_7d' | 'dre_fretes' | 'liquidacao_real' | 'contas_pagar' | 'subcontratados_b2b' | 'contingency' | 'saft' | 'preview'>('overview');
  const [combustivelSubView, setCombustivelSubView] = useState<'REGISTOS' | 'ANTI_THEFT' | 'THREE_WAY_MATCH' | 'DESPESAS_CIRCULACAO'>('REGISTOS');
  const [notification, setNotification] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [isDatabaseModalOpen, setIsDatabaseModalOpen] = useState(false);

  useEffect(() => {
    if (initialSubTab) {
      if (initialSubTab === 'REGISTO_COLABORADORES' || initialSubTab === 'colaboradores') {
        setRhTab('REGISTO_COLABORADORES');
      } else if (initialSubTab === 'GESTAO_FERIAS' || initialSubTab === 'ferias') {
        setRhTab('GESTAO_FERIAS');
      } else if (initialSubTab === 'DOSSIE_E_MEDICINA' || initialSubTab === 'medicina') {
        setRhTab('DOSSIE_E_MEDICINA');
      } else if (initialSubTab === 'MOTORISTAS_COMPLIANCE' || initialSubTab === 'compliance') {
        setRhTab('MOTORISTAS_COMPLIANCE');
      } else if (initialSubTab === 'ASSIDUIDADE' || initialSubTab === 'assiduidade') {
        setRhTab('ASSIDUIDADE');
      } else if (initialSubTab === 'HORAS_EXTRAS' || initialSubTab === 'horas_extras') {
        setRhTab('HORAS_EXTRAS');
      } else if (initialSubTab === 'folha' || initialSubTab === 'FOLHA_SALARIAL') {
        setRhTab('FOLHA_SALARIAL');
      } else if (initialSubTab === 'lgt' || initialSubTab === 'SIMULADOR_LGT') {
        setRhTab('SIMULADOR_LGT');
      } else if (initialSubTab === 'iva_caixa') {
        setFinanceTab('iva_caixa');
      } else if (initialSubTab === 'tesouraria') {
        setFinanceTab('tesouraria_7d');
      } else if (initialSubTab === 'dre') {
        setFinanceTab('dre_fretes');
      } else if (initialSubTab === 'anti_furto') {
        setCombustivelSubView('ANTI_THEFT');
      } else if (initialSubTab === 'conciliacao') {
        setCombustivelSubView('THREE_WAY_MATCH');
      } else if (initialSubTab === 'despesas' || initialSubTab === 'DESPESAS_CIRCULACAO') {
        setCombustivelSubView('DESPESAS_CIRCULACAO');
      } else if (
        initialSubTab === 'fundacao' ||
        initialSubTab === 'operacoes_etapa3' ||
        initialSubTab === 'outbound_etapa4' ||
        initialSubTab === 'analytics_etapa5' ||
        initialSubTab === 'catalogo' ||
        initialSubTab === 'entradas' ||
        initialSubTab === 'saidas' ||
        initialSubTab === 'cmms_financeiro' ||
        initialSubTab === 'inventario' ||
        initialSubTab === 'fornecedores'
      ) {
        setArmazemTab(initialSubTab);
      } else if (
        initialSubTab === 'simulador' ||
        initialSubTab === 'rotas' ||
        initialSubTab === 'clientes' ||
        initialSubTab === 'compras'
      ) {
        setComercialTab(initialSubTab);
      }
    }
  }, [initialSubTab]);

  const handleInternalNavigate = (target: string) => {
    if (target === 'motoristas:folha') {
      setRhTab('FOLHA_SALARIAL');
      onNavigateModule('motoristas');
    } else if (target === 'motoristas:lgt') {
      setRhTab('SIMULADOR_LGT');
      onNavigateModule('motoristas');
    } else if (target === 'motoristas:ferias') {
      setRhTab('GESTAO_FERIAS');
      onNavigateModule('motoristas');
    } else if (target === 'motoristas:medicina') {
      setRhTab('DOSSIE_E_MEDICINA');
      onNavigateModule('motoristas');
    } else if (target === 'motoristas:colaboradores') {
      setRhTab('REGISTO_COLABORADORES');
      onNavigateModule('motoristas');
    } else if (target === 'motoristas:assiduidade') {
      setRhTab('ASSIDUIDADE');
      onNavigateModule('motoristas');
    } else if (target === 'proforma:iva_caixa') {
      setFinanceTab('iva_caixa');
      onNavigateModule('proforma');
    } else if (target === 'proforma:contingency') {
      setFinanceTab('contingency');
      onNavigateModule('proforma');
    } else if (target === 'proforma:tesouraria') {
      setFinanceTab('tesouraria_7d');
      onNavigateModule('proforma');
    } else if (target === 'proforma:dre') {
      setFinanceTab('dre_fretes');
      onNavigateModule('proforma');
    } else if (target === 'proforma:liquidacao_real') {
      setFinanceTab('liquidacao_real');
      onNavigateModule('proforma');
    } else if (target === 'proforma:contas_pagar') {
      setFinanceTab('contas_pagar');
      onNavigateModule('proforma');
    } else if (target === 'proforma:subcontratados_b2b') {
      setFinanceTab('subcontratados_b2b');
      onNavigateModule('proforma');
    } else if (target === 'combustivel:anti_furto') {
      setCombustivelSubView('ANTI_THEFT');
      onNavigateModule('combustivel');
    } else if (target === 'combustivel:conciliacao') {
      setCombustivelSubView('THREE_WAY_MATCH');
      onNavigateModule('combustivel');
    } else if (target === 'combustivel:despesas') {
      setCombustivelSubView('DESPESAS_CIRCULACAO');
      onNavigateModule('combustivel');
    } else if (target.startsWith('armazem:')) {
      const sub = target.split(':')[1] as ArmazemTab;
      if (['fundacao', 'operacoes_etapa3', 'outbound_etapa4', 'analytics_etapa5', 'catalogo', 'entradas', 'saidas', 'cmms_financeiro', 'inventario', 'fornecedores'].includes(sub)) {
        setArmazemTab(sub);
      }
      onNavigateModule('armazem');
    } else if (target.startsWith('comercial:')) {
      const sub = target.split(':')[1];
      if (sub === 'simulador' || sub === 'rotas' || sub === 'clientes' || sub === 'compras') {
        setComercialTab(sub);
      }
      onNavigateModule('comercial');
    } else {
      onNavigateModule(target as any);
    }
  };

  const handleQuickExportCurrentView = async () => {
    try {
      const dateStr = new Date().toISOString().split('T')[0];
      const options = {
        orientation: 'landscape' as const,
        includeSignatures: true,
        generatedBy: {
          name: currentUser?.name || 'Operador Central',
          role: currentUser?.roleTitle || 'Gestão de Frotas',
        },
      };

      let doc;
      let filename = `NEXXUS-Export-${activeModuleId}-${dateStr}.pdf`;

      if (['planeamento', 'comercial', 'portal-cliente', 'app-motorista'].includes(activeModuleId)) {
        doc = pdfExportService.exportManifesto(orders, options);
        filename = `NEXXUS-Manifesto-Carga-${dateStr}.pdf`;
      } else if (activeModuleId === 'motoristas') {
        if (rhTab === 'FOLHA_SALARIAL') {
          const payroll = await managementReportService.generatePayrollReport({
            id: currentUser?.id || 'emp-dir-01',
            name: currentUser?.name || 'Diretor Operacional',
            role: currentUser?.roleTitle || 'Direção Geral',
          });
          doc = pdfExportService.exportManagementReport(payroll, options);
          filename = `NEXXUS-Folha-Salarial-TIR-${dateStr}.pdf`;
        } else {
          doc = pdfExportService.exportEscalaMotoristas(drivers, options);
          filename = `NEXXUS-Escala-Motoristas-${dateStr}.pdf`;
        }
      } else if (activeModuleId === 'frota' || activeModuleId === 'gps') {
        doc = pdfExportService.exportInventarioFrota(vehicles, options);
        filename = `NEXXUS-Inventario-Frota-${dateStr}.pdf`;
      } else if (activeModuleId === 'proforma') {
        doc = pdfExportService.exportFaturacao(invoices, options);
        filename = `NEXXUS-Extrato-Faturacao-${dateStr}.pdf`;
      } else if (activeModuleId === 'manutencao' || activeModuleId === 'pneus') {
        doc = pdfExportService.exportManutencao(maintenances, options);
        filename = `NEXXUS-Mapa-Manutencao-CMMS-${dateStr}.pdf`;
      } else if (activeModuleId === 'combustivel') {
        doc = pdfExportService.exportCombustivel(fuelRecords, options);
        filename = `NEXXUS-Boletim-Combustivel-${dateStr}.pdf`;
      } else if (activeModuleId === 'checklist') {
        doc = pdfExportService.exportChecklists(checklists, options);
        filename = `NEXXUS-Auditoria-Checklists-${dateStr}.pdf`;
      } else if (activeModuleId === 'ocorrencias' || activeModuleId === 'videotelemetria') {
        doc = pdfExportService.exportOcorrencias(incidents, options);
        filename = `NEXXUS-Livro-Ocorrencias-${dateStr}.pdf`;
      } else if (activeModuleId === 'relatorios' || activeModuleId === 'custo-km') {
        const cpk = await managementReportService.generateCpkReport({
          id: currentUser?.id || 'emp-dir-01',
          name: currentUser?.name || 'Diretor Operacional',
          role: currentUser?.roleTitle || 'Direção Geral',
        });
        doc = pdfExportService.exportManagementReport(cpk, options);
        filename = `NEXXUS-Relatorio-CPK-${dateStr}.pdf`;
      } else {
        // Fallback: abrir central de exportação completa
        setIsPdfModalOpen(true);
        return;
      }

      if (doc) {
        pdfExportService.downloadPdf(doc, filename);
        showToast(`✓ Documento PDF descarregado: ${filename}`);
      }
    } catch (e: any) {
      console.error('Erro no quick export:', e);
      showToast(`Erro ao exportar PDF: ${e.message}`);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [ord, inv, veh, drv, mnt, trs, fue, chk, inc] = await Promise.all([
        db.getOrders(),
        db.getInvoices(),
        db.getVehicles(),
        db.getDrivers(),
        db.getMaintenance(),
        db.getTires(),
        db.getFuelRecords(),
        db.getChecklists(),
        db.getIncidents(),
      ]);

      setOrders(ord);
      setInvoices(inv);
      setVehicles(veh);
      setDrivers(drv);
      setMaintenances(mnt);
      setTires(trs);
      setFuelRecords(fue);
      setChecklists(chk);
      setIncidents(inc);
    } catch (e) {
      console.error('Failed to load DB state:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsub = db.subscribe((evt: any) => {
      // Ignorar notificações de alta frequência de telemetria GPS para evitar re-renderizações desnecessárias
      if (evt && evt.entity === 'telemetry') return;
      loadData();
    });
    return () => unsub();
  }, []);

  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => {
      setNotification(null);
    }, 4500);
  };

  // Find metadata for current module
  const currentModuleDef =
    activeModuleId === 'core'
      ? {
          id: 'core',
          cat: 'governanca',
          name: GOVERNANCE_NODE.name,
          shortName: GOVERNANCE_NODE.shortName,
          desc: GOVERNANCE_NODE.desc,
        }
      : MODULES.find((m) => m.id === activeModuleId);
  const activeModule = currentModuleDef;

  // Permission verification for active module
  const isAllowed = isModuleAllowedForUser(currentUser, activeModuleId);

  // Available modules authorized for this user
  const userAllowedModules = MODULES.filter((m) =>
    isModuleAllowedForUser(currentUser, m.id)
  );

  const isCoreAllowed = isModuleAllowedForUser(currentUser, 'core');

  // ---------------------------------------------------------------------------
  // 6 PÓLOS OPERACIONAIS DO SISTEMA NEXXUS
  // Simplificação: Ficam apenas os Pólos; os módulos/áreas aparecem ao escolher o Pólo.
  // ---------------------------------------------------------------------------
  const ARMAZEM_SUB_SECTIONS: { id: ArmazemTab; shortName: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'fundacao', shortName: 'Fundação WMS', icon: Boxes },
    { id: 'operacoes_etapa3', shortName: 'Recepção & Putaway', icon: ClipboardList },
    { id: 'outbound_etapa4', shortName: 'Picking & Entregas', icon: Truck },
    { id: 'analytics_etapa5', shortName: 'KPIs & PDA', icon: BarChart3 },
    { id: 'catalogo', shortName: 'Catálogo & Stock', icon: Package },
    { id: 'entradas', shortName: 'Entradas & Compras', icon: ArrowDownLeft },
    { id: 'saidas', shortName: 'Saídas CMMS', icon: ArrowUpRight },
    { id: 'cmms_financeiro', shortName: 'Custos & DRE', icon: DollarSign },
    { id: 'inventario', shortName: 'Inventário', icon: ClipboardList },
    { id: 'fornecedores', shortName: 'Fornecedores', icon: Building2 },
  ];

  const POLOS_DEFINITIONS = [
    {
      id: 'comercial',
      title: 'Comercial & Facturação Fiscal',
      shortTitle: 'Comercial & Fiscal',
      icon: DollarSign,
      color: '#3B82F6',
      accentBorder: 'border-blue-500/50',
      accentBg: 'bg-blue-500/15 text-blue-300',
      accentText: 'text-blue-400',
      pillActive: 'bg-blue-500 text-slate-950 font-bold shadow-md shadow-blue-500/20',
      modules: [
        { id: 'portal-cliente', name: 'Portal do Cliente', shortName: 'Portal Cliente', icon: Compass },
        { id: 'comercial', name: 'Comercial & Cotações', shortName: 'Cotações & Pedidos', icon: Briefcase },
        { id: 'proforma', name: 'Proformas & Facturação Fiscal AGT', shortName: 'Proformas & Facturação AGT', icon: Receipt },
      ],
    },
    {
      id: 'operacao',
      title: 'Operações & Despacho',
      shortTitle: 'Operações & Tráfego',
      icon: Truck,
      color: '#E2711D',
      accentBorder: 'border-amber-500/50',
      accentBg: 'bg-amber-500/15 text-amber-300',
      accentText: 'text-amber-400',
      pillActive: 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20',
      modules: [
        { id: 'planeamento', name: 'Rotas & Planeamento', shortName: 'Rotas & Despacho', icon: Navigation },
        { id: 'app-motorista', name: 'App do Motorista', shortName: 'App Motorista', icon: Smartphone },
        { id: 'gps', name: 'GPS & Telemetria Ao Vivo', shortName: 'GPS & Telemetria', icon: Radio },
        { id: 'ocorrencias', name: 'Ocorrências & Incidentes', shortName: 'Ocorrências & Avarias', icon: AlertTriangle },
      ],
    },
    {
      id: 'frota',
      title: 'Frota, Oficina & CMMS',
      shortTitle: 'Frota & CMMS',
      icon: Wrench,
      color: '#10B981',
      accentBorder: 'border-emerald-500/50',
      accentBg: 'bg-emerald-500/15 text-emerald-300',
      accentText: 'text-emerald-400',
      pillActive: 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20',
      modules: [
        { id: 'frota', name: 'Gestão de Frota & Activos', shortName: 'Gestão de Frota', icon: Truck },
        { id: 'manutencao', name: 'CMMS — Manutenção de Pesados', shortName: 'CMMS Oficina', icon: Wrench },
        { id: 'checklist', name: 'Checklist Pré-Viagem', shortName: 'Checklist 360°', icon: CheckCircle2 },
        { id: 'combustivel', name: 'Combustível & Posto', shortName: 'Combustível & Posto', icon: Fuel },
        { id: 'pneus', name: 'Gestão de Pneus RFID', shortName: 'Pneus RFID', icon: Disc },
      ],
    },
    {
      id: 'armazem',
      title: 'Armazém Central & WMS',
      shortTitle: 'Armazém & WMS',
      icon: Boxes,
      color: '#06B6D4',
      accentBorder: 'border-cyan-500/50',
      accentBg: 'bg-cyan-500/15 text-cyan-300',
      accentText: 'text-cyan-400',
      pillActive: 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20',
      modules: [
        { id: 'armazem', name: 'Armazém Central & WMS', shortName: 'Armazém & WMS', icon: Boxes },
      ],
    },
    {
      id: 'motoristas',
      title: 'Recursos Humanos & Pessoal',
      shortTitle: 'RH & Motoristas',
      icon: Users,
      color: '#9381FF',
      accentBorder: 'border-purple-500/50',
      accentBg: 'bg-purple-500/15 text-purple-300',
      accentText: 'text-purple-400',
      pillActive: 'bg-purple-500 text-slate-950 font-bold shadow-md shadow-purple-500/20',
      modules: [
        { id: 'motoristas', name: 'RH, Motoristas & Salários', shortName: 'RH & Salários', icon: Users },
        { id: 'videotelemetria', name: 'Videotelemetria & Risco', shortName: 'Videotelemetria', icon: ShieldAlert },
      ],
    },
    {
      id: 'governanca',
      title: 'Governação & Inteligência',
      shortTitle: 'Governação & Decisão',
      icon: ShieldCheck,
      color: '#F59E0B',
      accentBorder: 'border-amber-400/50',
      accentBg: 'bg-amber-400/15 text-amber-300',
      accentText: 'text-amber-400',
      pillActive: 'bg-amber-400 text-slate-950 font-bold shadow-md shadow-amber-400/20',
      modules: [
        { id: 'dashboard', name: 'Dashboard Executivo (KPIs)', shortName: 'Dashboard Executivo', icon: BarChart3 },
        { id: 'relatorios', name: 'Relatórios Executivos & BI', shortName: 'Relatórios & BI', icon: FileText },
        { id: 'director-ai', name: 'Gabinete Soberano de IA', shortName: 'Orquestrador IA', icon: Bot },
        { id: 'core', name: 'Core Governação & Decisão', shortName: 'Core / Direção', icon: ShieldCheck },
      ],
    },
  ];

  // Identifica a qual Polo pertence um módulo
  const getPoloIdForModule = (modId: string): string => {
    for (const polo of POLOS_DEFINITIONS) {
      if (polo.modules.some((m) => m.id === modId)) {
        return polo.id;
      }
    }
    return 'comercial';
  };

  const [selectedPoloId, setSelectedPoloId] = useState<string>(() =>
    getPoloIdForModule(String(activeModuleId))
  );

  // Sincroniza o Polo selecionado automaticamente quando o módulo ativo mudar
  useEffect(() => {
    const pId = getPoloIdForModule(String(activeModuleId));
    setSelectedPoloId(pId);
  }, [activeModuleId]);

  // Polos autorizados para este utilizador (com pelo menos 1 módulo autorizado)
  const authorizedPolos = POLOS_DEFINITIONS.map((polo) => {
    const allowed = polo.modules.filter((m) => isModuleAllowedForUser(currentUser, m.id as any));
    return { ...polo, allowedModules: allowed };
  }).filter((polo) => polo.allowedModules.length > 0);

  // Polo selecionado atualmente
  const currentPolo =
    authorizedPolos.find((p) => p.id === selectedPoloId) ||
    authorizedPolos[0] ||
    { ...POLOS_DEFINITIONS[0], allowedModules: POLOS_DEFINITIONS[0].modules };

  // Módulos do polo atual
  const currentPoloModules = currentPolo.allowedModules || [];

  // Handler para troca de Polo
  const handleSelectPolo = (poloId: string) => {
    setSelectedPoloId(poloId);
    const target = authorizedPolos.find((p) => p.id === poloId);
    if (!target || target.allowedModules.length === 0) return;
    const isCurrentInPolo = target.allowedModules.some((m) => m.id === activeModuleId);
    if (!isCurrentInPolo) {
      onNavigateModule(target.allowedModules[0].id as any);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification Bar */}
      {notification && (
        <div className="sticky top-4 z-50 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/90 p-4 text-emerald-200 shadow-2xl backdrop-blur-md transition">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 flex-shrink-0" />
            <span className="text-xs font-mono font-bold leading-relaxed">{notification}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="rounded px-2 py-1 text-emerald-400 hover:bg-emerald-900/50 text-xs font-mono"
          >
            ✕
          </button>
        </div>
      )}

      {/* Executive Command & Station Header — Organizado por Pólos Operacionais */}
      <div className="rounded-xl border border-[#222731] bg-[#12151B] p-4 shadow-sm space-y-3.5">
        {/* Top Context & Global Actions Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1E232B] pb-3">
          {/* Left: Polo e Módulo Ativo com Breadcrumb Executivo */}
          <div className="flex items-center gap-2 flex-wrap text-xs font-mono">
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#181D26] border border-[#252C3A] text-slate-300 font-bold">
              {currentPolo.icon && <currentPolo.icon className={`h-3.5 w-3.5 ${currentPolo.accentText}`} />}
              <span className="uppercase tracking-wider text-[11px]">{currentPolo.shortTitle}</span>
            </span>
            <span className="text-slate-600 font-bold">›</span>
            <span className="flex items-center gap-2 px-3 py-1 rounded-lg bg-[#161B23] border border-amber-500/30 text-white font-bold">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.8)] animate-pulse" />
              <span>{activeModule?.name || activeModule?.shortName || activeModuleId}</span>
            </span>
          </div>

          {/* Right: Ações Essenciais (PDF, Banco Cloud, Sincronizar) */}
          <div className="flex items-center gap-2">
            {/* PDF Export Dropdown */}
            <div className="relative">
              <div className="inline-flex items-center rounded-lg border border-[#2A313E] bg-[#161920] shadow-sm">
                <button
                  onClick={() => setIsPdfModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-slate-100 hover:text-white text-[11px] font-mono font-bold hover:bg-[#202530] transition rounded-l-lg cursor-pointer"
                  title="Abrir Central de Exportação de Documentos PDF"
                >
                  <FileText className="h-3.5 w-3.5 text-amber-400" />
                  <span>Exportar PDF</span>
                </button>
                <button
                  onClick={() => setExportMenuOpen(!exportMenuOpen)}
                  className="px-2 py-1.5 text-slate-300 hover:text-white border-l border-[#2A313E] hover:bg-[#202530] transition rounded-r-lg cursor-pointer"
                  title="Opções de Exportação"
                >
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>
              </div>

              {exportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setExportMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-72 rounded-xl border border-[#262D3B] bg-[#12151B] p-2 shadow-2xl z-50 text-xs font-mono space-y-1">
                    <div className="px-2.5 py-1 text-[10px] uppercase text-slate-400 font-bold border-b border-[#1E232B]">
                      Opções de Exportação PDF
                    </div>
                    <button
                      onClick={() => {
                        setExportMenuOpen(false);
                        handleQuickExportCurrentView();
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-[#1A1F29] text-left text-slate-200 hover:text-white transition cursor-pointer"
                    >
                      <Download className="h-4 w-4 text-emerald-400 shrink-0" />
                      <div>
                        <div className="font-bold text-[11.5px] text-white">Download Imediato</div>
                        <div className="text-[10px] text-slate-400">PDF formatado do módulo ativo</div>
                      </div>
                    </button>
                    <button
                      onClick={() => {
                        setExportMenuOpen(false);
                        setIsPdfModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-[#1A1F29] text-left text-slate-200 hover:text-white transition cursor-pointer"
                    >
                      <Printer className="h-4 w-4 text-amber-400 shrink-0" />
                      <div>
                        <div className="font-bold text-[11.5px] text-white">Central de Documentos...</div>
                        <div className="text-[10px] text-slate-400">Personalizar manifestos, rosters e relatórios</div>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Cloud Firestore Persistence Button */}
            <button
              onClick={() => setIsDatabaseModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-[#121E18] hover:bg-[#182B22] text-emerald-300 text-[11px] font-mono font-bold transition cursor-pointer shadow-sm"
              title="Auditar Persistência & Integridade no Banco de Dados em Nuvem (Firestore)"
            >
              <Database className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Banco Cloud</span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            </button>

            {/* Sync Button */}
            <button
              onClick={loadData}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg bg-[#181C24] hover:bg-[#222834] border border-[#262D3B] px-2.5 py-1.5 text-slate-300 text-[11px] font-mono transition cursor-pointer"
              title="Sincronizar base de dados"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              <span>Sincronizar</span>
            </button>
          </div>
        </div>

        {/* Nível 1: Os 6 Pólos do Sistema (Simplificado — Ficam apenas os Pólos) */}
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs font-mono scrollbar-none pb-0.5">
          {authorizedPolos.map((polo) => {
            const isPoloActive = currentPolo.id === polo.id;
            const PoloIcon = polo.icon;
            const badgeCount = polo.id === 'armazem' ? ARMAZEM_SUB_SECTIONS.length : polo.allowedModules.length;
            return (
              <button
                key={polo.id}
                onClick={() => handleSelectPolo(polo.id)}
                className={`rounded-xl px-3 py-2 text-[11.5px] transition font-bold cursor-pointer whitespace-nowrap flex items-center gap-2 border ${
                  isPoloActive
                    ? `${polo.accentBorder} ${polo.accentBg} shadow-sm scale-[1.01]`
                    : 'border-[#222731] bg-[#151921] text-slate-400 hover:text-white hover:bg-[#1C212B]'
                }`}
              >
                <PoloIcon className={`h-4 w-4 ${isPoloActive ? polo.accentText : 'text-slate-400'}`} />
                <span>{polo.shortTitle}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  isPoloActive ? 'bg-white/10 text-white' : 'bg-[#1C222E] text-slate-400'
                }`}>
                  {badgeCount}
                </span>
              </button>
            );
          })}
        </div>

        {/* Nível 2: Módulos/Áreas do Pólo Selecionado (Aparecem quando o Pólo é escolhido) */}
        <div className="flex items-center gap-2 overflow-x-auto pt-2 border-t border-[#1E232B] scrollbar-thin">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 shrink-0 hidden md:inline">
            {currentPolo.id === 'armazem' ? 'Áreas de Armazém & WMS:' : `Módulos de ${currentPolo.shortTitle}:`}
          </span>
          {currentPolo.id === 'armazem'
            ? ARMAZEM_SUB_SECTIONS.map((sec) => {
                const isActive = activeModuleId === 'armazem' && armazemTab === sec.id;
                const SecIcon = sec.icon;
                return (
                  <button
                    key={sec.id}
                    onClick={() => {
                      setArmazemTab(sec.id);
                      if (activeModuleId !== 'armazem') {
                        onNavigateModule('armazem');
                      }
                    }}
                    className={`flex-shrink-0 rounded-lg px-3 py-1.5 transition text-[11px] font-mono cursor-pointer flex items-center gap-2 ${
                      isActive
                        ? currentPolo.pillActive
                        : 'bg-[#161920] border border-[#232934] text-slate-300 hover:text-white hover:bg-[#1D2330]'
                    }`}
                  >
                    <SecIcon className={`h-3.5 w-3.5 ${isActive ? 'text-slate-950' : 'text-cyan-400'}`} />
                    <span className={isActive ? 'font-bold' : 'font-medium'}>{sec.shortName}</span>
                    {isActive && (
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-950 animate-pulse" />
                    )}
                  </button>
                );
              })
            : currentPoloModules.map((mod) => {
                const isActive = activeModuleId === mod.id;
                const ModIcon = mod.icon;
                return (
                  <button
                    key={mod.id}
                    onClick={() => onNavigateModule(mod.id as any)}
                    className={`flex-shrink-0 rounded-lg px-3 py-1.5 transition text-[11px] font-mono cursor-pointer flex items-center gap-2 ${
                      isActive
                        ? currentPolo.pillActive
                        : 'bg-[#161920] border border-[#232934] text-slate-300 hover:text-white hover:bg-[#1D2330]'
                    }`}
                  >
                    <ModIcon className={`h-3.5 w-3.5 ${isActive ? 'text-slate-950' : 'text-slate-400'}`} />
                    <span className={isActive ? 'font-bold' : 'font-medium'}>{mod.shortName}</span>
                    {isActive && (
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-950 animate-pulse" />
                    )}
                  </button>
                );
              })}
        </div>
      </div>

      {/* Sugestão 1: Bandeja de Tarefas do Meu Turno (Cockpit de Ações Operacionais) */}
      <ShiftActionCenter
        orders={orders}
        vehicles={vehicles}
        drivers={drivers}
        invoices={invoices}
        checklists={checklists}
        incidents={incidents}
        maintenances={maintenances}
        currentUser={currentUser}
        onNavigateModule={(modId, subTab) => {
          handleInternalNavigate(subTab ? `${modId}:${subTab}` : modId);
        }}
        onRefresh={loadData}
      />

      {/* RBAC Access Protection Gate: If user has no access to this module */}
      {!isAllowed ? (
        <div className="rounded-2xl border border-amber-500/40 bg-[#131C24] p-8 text-center max-w-2xl mx-auto my-8 shadow-2xl space-y-6">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
            <Lock className="h-8 w-8" />
          </div>
          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-mono font-bold uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/30">
              Acesso Restrito ao Perfil Operacional (RBAC)
            </span>
            <h3 className="text-xl font-bold text-white">
              Módulo Fora da Sua Competência Funcional
            </h3>
            <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
              O utilizador <strong className="text-white">{currentUser?.name}</strong> ({currentUser?.roleTitle}) não tem autorização para aceder ao módulo{' '}
              <strong className="text-amber-300">{currentModuleDef?.name || activeModuleId}</strong>.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#0E151E] border border-[#21303E] text-left space-y-3">
            <div className="flex items-center justify-between text-xs border-b border-[#21303E] pb-2">
              <span className="font-semibold text-slate-300">Os seus Módulos Autorizados:</span>
              <span className="font-mono text-[11px] text-emerald-400 font-bold">{currentUser?.scopeLabel}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {userAllowedModules.map((m) => {
                const idx = MODULES.findIndex((mod) => mod.id === m.id);
                return (
                  <button
                    key={m.id}
                    onClick={() => onNavigateModule(m.id)}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-[#15202B] hover:bg-[#1C2C3C] border border-[#263748] text-xs text-left transition cursor-pointer text-slate-200 hover:text-white"
                  >
                    <span className="truncate">
                      <span className="font-mono text-emerald-400 mr-1.5">{idx + 1}.</span>
                      {m.shortName}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <button
              onClick={() =>
                onNavigateModule(
                  (currentUser?.defaultModule as any) || userAllowedModules[0]?.id || 'frota'
                )
              }
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-bold py-2.5 px-6 text-xs transition cursor-pointer shadow-lg shadow-emerald-950"
            >
              <span>Ir para o Módulo Principal</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        /* Render the Active Functional Station when authorized */
        <div className="transition-all duration-300">
        {activeModuleId === 'portal-cliente' && (
          <PortalClienteStation
            orders={orders}
            invoices={invoices}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'comercial' && (
          <ComercialStation
            orders={orders}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
            initialTab={comercialTab}
          />
        )}

        {activeModuleId === 'proforma' && (
          <AgtFinanceStation
            onRefresh={loadData}
            onNavigateModule={handleInternalNavigate}
            showToast={showToast}
            currentUser={currentUser}
            initialTab={financeTab}
            maintenances={maintenances}
            vehicles={vehicles}
            orders={orders}
          />
        )}

        {activeModuleId === 'planeamento' && (
          <PlaneamentoStation
            orders={orders}
            vehicles={vehicles}
            drivers={drivers}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'app-motorista' && (
          <AppMotoristaStation
            orders={orders}
            vehicles={vehicles}
            drivers={drivers}
            currentUser={currentUser}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'gps' && (
          <GpsStation
            vehicles={vehicles}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'frota' && (
          <FrotaStation
            vehicles={vehicles}
            maintenances={maintenances}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'manutencao' && (
          <ManutencaoStation
            vehicles={vehicles}
            maintenances={maintenances}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'armazem' && (
          <ArmazemStation
            vehicles={vehicles}
            maintenances={maintenances}
            onRefresh={loadData}
            onNavigateModule={handleInternalNavigate}
            showToast={showToast}
            currentUser={currentUser}
            initialTab={armazemTab}
            onTabChange={setArmazemTab}
          />
        )}

        {activeModuleId === 'checklist' && (
          <ChecklistStation
            vehicles={vehicles}
            drivers={drivers}
            checklists={checklists}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'pneus' && (
          <PneusStation
            vehicles={vehicles}
            tires={tires}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'combustivel' && (
          <CombustivelStation
            vehicles={vehicles}
            fuelRecords={fuelRecords}
            drivers={drivers}
            orders={orders}
            onRefresh={loadData}
            onNavigateModule={handleInternalNavigate}
            showToast={showToast}
            initialSubView={combustivelSubView}
          />
        )}

        {activeModuleId === 'motoristas' && (
          <RHStation
            drivers={drivers}
            currentUser={currentUser}
            onRefresh={loadData}
            onNavigateModule={handleInternalNavigate}
            showToast={showToast}
            initialTab={rhTab}
          />
        )}

        {activeModuleId === 'videotelemetria' && (
          <VideotelemetriaStation
            vehicles={vehicles}
            drivers={drivers}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'ocorrencias' && (
          <OcorrenciasStation
            incidents={incidents}
            vehicles={vehicles}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'dashboard' && (
          <DashboardStation
            orders={orders}
            invoices={invoices}
            vehicles={vehicles}
            drivers={drivers}
            maintenances={maintenances}
            fuelRecords={fuelRecords}
            incidents={incidents}
            onRefresh={loadData}
            onNavigateModule={handleInternalNavigate}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'core' && (
          <CoreGovernancaStation
            vehicles={vehicles}
            drivers={drivers}
            maintenances={maintenances}
            incidents={incidents}
            onRefresh={loadData}
            onNavigateModule={onNavigateModule}
            showToast={showToast}
          />
        )}

        {activeModuleId === 'director-ai' && (
          <DirectorAiStation currentUser={currentUser} />
        )}

        {(activeModuleId === 'relatorios' || activeModuleId === 'custo-km') && (
          <RelatoriosStation
            currentUser={currentUser}
            showToast={showToast}
            initialTab={activeModuleId === 'custo-km' ? 'cpk' : 'historico'}
          />
        )}
        </div>
      )}

      {/* Central de Exportação de Documentos PDF */}
      <PdfExportCenterModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        activeModuleId={activeModuleId}
        currentUser={currentUser}
        orders={orders}
        vehicles={vehicles}
        drivers={drivers}
        invoices={invoices}
        maintenances={maintenances}
        fuelRecords={fuelRecords}
        incidents={incidents}
        checklists={checklists}
        onSuccessToast={showToast}
      />

      {/* Auditoria de Persistência & Integridade no Banco de Dados em Nuvem */}
      <DatabasePersistenceModal
        isOpen={isDatabaseModalOpen}
        onClose={() => setIsDatabaseModalOpen(false)}
        showToast={showToast}
      />
    </div>
  );
};
