/**
 * NEXXUS — Enterprise Logística & Gestão de Frotas (Angola)
 * Tela Inicial com Autenticação de Utilizador & Dashboard Executivo Principal
 */

import React, { useState, useEffect } from 'react';
import {
  Boxes,
  Compass,
  FileCode2,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PlayCircle,
  Radio,
  RotateCcw,
  Sparkles,
  User,
  X,
  Bot,
  Search,
  Cloud,
} from 'lucide-react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, signInWithGoogle } from './lib/firebase';
import { EngineeringRoadmap } from './components/EngineeringRoadmap';
import { FleetGpsDashboard } from './components/FleetGpsDashboard';
import { LoginScreen } from './components/LoginScreen';
import { ModuleBlueprintDetail } from './components/ModuleBlueprintDetail';
import { OperationalWorkbench } from './components/OperationalWorkbench';
import { MainViewMode, Sidebar } from './components/Sidebar';
import { SystemDiagram } from './components/SystemDiagram';
import { PwaInstallButton } from './components/PwaInstallButton';
import { InternalMessenger } from './components/InternalMessenger';
import { GlobalSearchModal } from './components/modals/GlobalSearchModal';
import { GlobalProcurementBell } from './components/wms/GlobalProcurementBell';
import { messageService } from './services/messageService';
import { db } from './services/storage';
import { ModuleId, NexxusUser, TransportOrder, Vehicle, Driver, Invoice } from './types';
import { AUTH_STORAGE_KEY, DEFAULT_USERS, isViewAllowedForUser, isModuleAllowedForUser, isDirector } from './data/usersData';

export default function App() {
  // Session User Authentication State
  const [currentUser, setCurrentUser] = useState<NexxusUser | null>(() => {
    try {
      const saved = sessionStorage.getItem(AUTH_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Refresh with latest role definitions from DEFAULT_USERS
        const fresh = DEFAULT_USERS.find((u) => u.id === parsed.id || u.role === parsed.role);
        return fresh ? { ...fresh, ...parsed, allowedModules: fresh.allowedModules, allowedViews: fresh.allowedViews, defaultModule: fresh.defaultModule, defaultView: fresh.defaultView } : parsed;
      }
    } catch {
      // Ignore parse failure
    }
    return null;
  });

  // Default initial view according to user role permissions
  const [currentView, setCurrentView] = useState<MainViewMode>(() => {
    try {
      const saved = sessionStorage.getItem(AUTH_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const fresh = DEFAULT_USERS.find((u) => u.id === parsed.id || u.role === parsed.role);
        return fresh?.defaultView || parsed.defaultView || 'dashboard';
      }
    } catch {
      // Ignore
    }
    return 'dashboard';
  });

  const [selectedModuleId, setSelectedModuleId] = useState<ModuleId | 'core'>(() => {
    try {
      const saved = sessionStorage.getItem(AUTH_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const fresh = DEFAULT_USERS.find((u) => u.id === parsed.id || u.role === parsed.role);
        return fresh?.defaultModule || parsed.defaultModule || 'dashboard';
      }
    } catch {
      // Ignore
    }
    return 'dashboard';
  });

  const [areasMenuOpen, setAreasMenuOpen] = useState(false);
  const [desktopSidebarPinned, setDesktopSidebarPinned] = useState(true);
  const [targetSubTab, setTargetSubTab] = useState<string | null>(null);

  // Internal Messaging System State (Cross-Module Communication)
  const [messengerOpen, setMessengerOpen] = useState(false);
  const [messengerRecipientId, setMessengerRecipientId] = useState<string | null>(null);
  const [messengerChannel, setMessengerChannel] = useState<string | null>(null);
  const [messengerContextRef, setMessengerContextRef] = useState<any>(null);
  const [unreadCount, setUnreadCount] = useState<number>(() => messageService.getUnreadCount(currentUser?.id));

  // Global Quick Search State & Data Cache (Sugestão 4)
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [searchOrders, setSearchOrders] = useState<TransportOrder[]>([]);
  const [searchVehicles, setSearchVehicles] = useState<Vehicle[]>([]);
  const [searchDrivers, setSearchDrivers] = useState<Driver[]>([]);
  const [searchInvoices, setSearchInvoices] = useState<Invoice[]>([]);

  const loadSearchData = async () => {
    try {
      const [ord, veh, drv, inv] = await Promise.all([
        db.getOrders(),
        db.getVehicles(),
        db.getDrivers(),
        db.getInvoices(),
      ]);
      setSearchOrders(ord);
      setSearchVehicles(veh);
      setSearchDrivers(drv);
      setSearchInvoices(inv);
    } catch (e) {
      console.warn('Erro ao carregar dados de pesquisa global:', e);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadSearchData();
      const unsub = db.subscribe((evt: any) => {
        if (evt && evt.entity === 'telemetry') return;
        loadSearchData();
      });
      return () => unsub();
    }
  }, [currentUser]);

  // Global Ctrl + K / Cmd + K shortcut listener
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        loadSearchData();
        setIsGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  useEffect(() => {
    const unsub = messageService.subscribe(() => {
      setUnreadCount(messageService.getUnreadCount(currentUser?.id));
    });
    return unsub;
  }, [currentUser?.id]);

  // Listener global para permitir que qualquer módulo ou tela abra conversa direta
  useEffect(() => {
    const handleOpenEvent = (e: any) => {
      const detail = e.detail || {};
      if (detail.recipientId) setMessengerRecipientId(detail.recipientId);
      if (detail.channel) setMessengerChannel(detail.channel);
      if (detail.contextRef) setMessengerContextRef(detail.contextRef);
      setMessengerOpen(true);
    };

    window.addEventListener('nexxus-open-messenger', handleOpenEvent);
    return () => window.removeEventListener('nexxus-open-messenger', handleOpenEvent);
  }, []);

  const handleOpenMessenger = (recipientId?: string, channel?: string, contextRef?: any) => {
    setMessengerRecipientId(recipientId || null);
    setMessengerChannel(channel || null);
    setMessengerContextRef(contextRef || null);
    setMessengerOpen(true);
  };

  const handleNavigate = (id: string) => {
    if (id.includes(':')) {
      const [mod, sub] = id.split(':');
      setSelectedModuleId(mod as any);
      setTargetSubTab(sub);
    } else {
      setSelectedModuleId(id as any);
      setTargetSubTab(null);
    }
    setCurrentView('workbench');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogin = (user: NexxusUser) => {
    setCurrentUser(user);
    try {
      sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    } catch {
      // Ignore
    }
    const targetView = user.defaultView || 'dashboard';
    const targetModule = user.defaultModule || 'dashboard';
    setCurrentView(targetView);
    setSelectedModuleId(targetModule);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    setCurrentUser(null);
    try {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleSelectModuleFromDiagram = (id: ModuleId | 'core') => {
    setSelectedModuleId(id);
  };

  const handleOpenWorkbenchForModule = (id: ModuleId | 'core') => {
    setSelectedModuleId(id);
    setCurrentView('workbench');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetSeeds = () => {
    if (confirm('Deseja repor os dados de demonstração iniciais do NEXXUS?')) {
      db.resetToFactorySeeds();
      window.location.reload();
    }
  };

  // If user has not identified/logged in yet, display the Login Screen with Logo & User Request
  if (!currentUser) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  // Active breadcrumb indicating current Area & Sub-Area
  const getBreadcrumb = () => {
    if (currentView === 'dashboard') {
      return { area: 'Torre de Controlo & Gestão', sub: 'Dashboard Executivo', color: '#10B981' };
    }
    if (currentView === 'gps') {
      return { area: 'Torre de Controlo & Gestão', sub: 'GPS & Telemetria Ao Vivo', color: '#0EA5E9' };
    }
    if (currentView === 'overview') {
      return { area: 'Torre de Controlo & Gestão', sub: 'Topologia do Sistema', color: '#94A3B8' };
    }
    if (currentView === 'roadmap') {
      return { area: 'Torre de Controlo & Gestão', sub: 'Roadmap Técnico', color: '#A855F7' };
    }

    // Workbench view
    switch (selectedModuleId) {
      case 'portal-cliente':
        return { area: 'Comercial & Facturação Fiscal', sub: 'Portal do Cliente', color: '#3B82F6' };
      case 'comercial':
        return {
          area: 'Comercial & Facturação Fiscal',
          sub: targetSubTab === 'compras' ? 'Central de Compras & Requisições' : 'Comercial & Cotações',
          color: '#3B82F6',
        };
      case 'proforma':
        return { area: 'Comercial & Facturação Fiscal', sub: 'Facturação Fiscal AGT', color: '#3B82F6' };
      case 'planeamento':
        return { area: 'Operações & Despacho', sub: 'Rotas & Planeamento', color: '#E2711D' };
      case 'app-motorista':
        return { area: 'Operações & Despacho', sub: 'App do Motorista', color: '#E2711D' };
      case 'ocorrencias':
        return { area: 'Operações & Despacho', sub: 'Ocorrências & Incidentes', color: '#E2711D' };
      case 'gps':
        return { area: 'Operações & Despacho', sub: 'Telemetria & Rastreio', color: '#E2711D' };
      case 'frota':
        return { area: 'Frota, Oficina & CMMS', sub: 'Gestão de Frota & Activos', color: '#10B981' };
      case 'manutencao':
        return { area: 'Frota, Oficina & CMMS', sub: 'CMMS — Manutenção de Pesados', color: '#10B981' };
      case 'armazem': {
        let subTitle = 'Fundação WMS Multicategoria';
        if (targetSubTab === 'operacoes_etapa3') subTitle = 'Recepção Cega, Putaway & FEFO';
        else if (targetSubTab === 'outbound_etapa4') subTitle = 'Picking, Ondas VOR & Entregas';
        else if (targetSubTab === 'analytics_etapa5') subTitle = 'KPIs, Terminal Móvel & Auditoria';
        else if (targetSubTab === 'catalogo') subTitle = 'Catálogo & Stock OEM';
        else if (targetSubTab === 'entradas') subTitle = 'Entradas & Compras';
        else if (targetSubTab === 'saidas') subTitle = 'Saídas & Requisições CMMS';
        else if (targetSubTab === 'cmms_financeiro') subTitle = 'Financeiro, Custos & DRE';
        else if (targetSubTab === 'inventario') subTitle = 'Inventário & Auditoria';
        else if (targetSubTab === 'fornecedores') subTitle = 'Fornecedores Credenciados';
        return { area: 'Armazém Central & WMS', sub: subTitle, color: '#06B6D4' };
      }
      case 'checklist':
        return { area: 'Frota, Oficina & CMMS', sub: 'Checklist Pré-Viagem', color: '#10B981' };
      case 'combustivel':
        return { area: 'Frota, Oficina & CMMS', sub: 'Combustível & Anti-Furto', color: '#10B981' };
      case 'pneus':
        return { area: 'Frota, Oficina & CMMS', sub: 'Gestão de Pneus RFID', color: '#10B981' };
      case 'motoristas': {
        let subTitle = 'Recursos Humanos & Pessoal';
        if (targetSubTab === 'REGISTO_COLABORADORES') subTitle = 'Registo de Colaboradores & Acessos';
        else if (targetSubTab === 'MOTORISTAS_COMPLIANCE') subTitle = 'Motoristas & Compliance';
        else if (targetSubTab === 'ASSIDUIDADE') subTitle = 'Assiduidade & Turnos';
        else if (targetSubTab === 'FOLHA_SALARIAL') subTitle = 'Folha Salarial & IRT (Lei 12/23)';
        else if (targetSubTab === 'SIMULADOR_LGT') subTitle = 'Simulador LGT Angola';
        return { area: 'Recursos Humanos & Pessoal', sub: subTitle, color: '#9381FF' };
      }
      case 'custo-km':
        return { area: 'Inteligência & Rentabilidade', sub: 'Custo por Km (CPK Real)', color: '#818CF8' };
      case 'relatorios':
        return { area: 'Inteligência & Rentabilidade', sub: 'Relatórios Executivos & BI', color: '#818CF8' };
      case 'core':
        return { area: 'Governação & Direção Geral', sub: 'Painel Soberano de Decisão', color: '#F59E0B' };
      default:
        return { area: 'Bancada Operacional (ERP)', sub: String(selectedModuleId), color: '#E2711D' };
    }
  };

  const breadcrumb = getBreadcrumb();

  return (
    <div className="flex min-h-screen bg-[#0B0D10] text-[#E2E8F0] font-sans antialiased">
      {/* Desktop Persistent Sidebar (for wide screens) */}
      {desktopSidebarPinned && (
        <div className="hidden xl:block">
          <Sidebar
            currentView={currentView}
            onSelectView={(v) => {
              setCurrentView(v);
              if (v === 'dashboard') {
                setSelectedModuleId('dashboard');
              }
              setTargetSubTab(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            selectedModuleId={selectedModuleId}
            onSelectModule={(id, subTab) => {
              setSelectedModuleId(id as any);
              setTargetSubTab(subTab || null);
              setCurrentView('workbench');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            targetSubTab={targetSubTab}
            currentUser={currentUser}
            onLogout={handleLogout}
            onToggleCollapse={() => setDesktopSidebarPinned(false)}
          />
        </div>
      )}

      {/* Universal Areas Menu Drawer (Opens on click for Desktop, PWA, Tablet & Mobile) */}
      {areasMenuOpen && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop with Blur */}
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
            onClick={() => setAreasMenuOpen(false)}
          />
          {/* Drawer Container with All Areas */}
          <div className="relative z-10 w-full max-w-sm sm:w-96 bg-[#101318] h-full shadow-2xl flex flex-col border-r border-[#1E232B]">
            <Sidebar
              currentView={currentView}
              onSelectView={(v) => {
                setCurrentView(v);
                if (v === 'dashboard') {
                  setSelectedModuleId('dashboard');
                }
                setTargetSubTab(null);
                setAreasMenuOpen(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              selectedModuleId={selectedModuleId}
              onSelectModule={(id, subTab) => {
                setSelectedModuleId(id as any);
                setTargetSubTab(subTab || null);
                setCurrentView('workbench');
                setAreasMenuOpen(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              targetSubTab={targetSubTab}
              currentUser={currentUser}
              onLogout={handleLogout}
              onClose={() => setAreasMenuOpen(false)}
              onCloseMobile={() => setAreasMenuOpen(false)}
              isDrawerMode={true}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar — Streamlined into Executive Breadcrumbs & Status */}
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-[#1E232B] bg-[#0E1116]/95 px-4 sm:px-8 backdrop-blur-md">
          {/* Left: Areas Menu Button + Current Navigation Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              id="btn-toggle-areas-menu"
              onClick={() => {
                setAreasMenuOpen(true);
                // Also ensure docked sidebar is visible on wide screens
                if (!desktopSidebarPinned) {
                  setDesktopSidebarPinned(true);
                }
              }}
              className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg text-slate-200 hover:text-white bg-[#14171E] hover:bg-[#1B202A] border border-[#232934] hover:border-amber-500/50 shrink-0 transition cursor-pointer shadow-sm active:scale-95 group font-mono"
              title="Clique para abrir todas as Áreas e Sub-Áreas do Sistema"
              aria-label="Menu de Áreas"
            >
              <Menu className="h-4 w-4 text-amber-400 group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-slate-200 group-hover:text-white whitespace-nowrap">
                ÁREAS
              </span>
              <span className="hidden sm:inline-flex text-[10px] font-mono text-slate-400">
                · 8 Áreas
              </span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400 shrink-0">
                  NEXXUS
                </span>
                <span className="text-xs text-slate-600 shrink-0">/</span>
                <div className="flex items-center gap-1.5 min-w-0 text-xs truncate">
                  <span className="text-slate-400 font-medium truncate hidden md:inline">
                    {breadcrumb.area}
                  </span>
                  <span className="text-slate-600 hidden md:inline">&rsaquo;</span>
                  <span className="flex items-center gap-1.5 font-bold text-white truncate">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: breadcrumb.color }}
                    />
                    {breadcrumb.sub}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Search Bar Trigger (Sugestão 4: Ctrl + K) */}
          <div className="flex-1 max-w-md mx-2 hidden sm:block">
            <button
              type="button"
              onClick={() => {
                loadSearchData();
                setIsGlobalSearchOpen(true);
              }}
              className="w-full flex items-center justify-between rounded-lg border border-[#222731] bg-[#14171E] hover:bg-[#1A1F29] hover:border-amber-500/50 px-3 py-1.5 text-xs text-slate-400 hover:text-white transition cursor-pointer font-sans group shadow-xs"
              title="Pesquisa Rápida Global (Atalho: Ctrl + K ou Cmd + K)"
            >
              <div className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 text-amber-400 group-hover:scale-110 transition-transform shrink-0" />
                <span className="truncate">Pesquisar viatura (42-TX), motorista, carga NX...</span>
              </div>
              <kbd className="hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#1C222E] border border-[#2A3446] text-[9.5px] text-slate-400 font-mono shrink-0">
                Ctrl K
              </kbd>
            </button>
          </div>

          {/* Right: Operational Status, Seeds, PWA & User Profile Badge */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded bg-[#14171E] border border-[#222731] text-[11px] text-slate-300 font-mono">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.7)]" />
              <span>SISTEMA ATIVO · AGT OK</span>
            </div>

            {firebaseUser ? (
              <div
                title={`Cloud Firestore ligado como ${firebaseUser.email || firebaseUser.displayName || 'Utilizador Google'}`}
                className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 font-mono"
              >
                <Cloud className="h-3.5 w-3.5 text-emerald-400" />
                <span>Cloud OK</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  signInWithGoogle().catch(() => {});
                }}
                title="Ligar Conta Google para sincronização Cloud Firestore, WMS e Compras"
                className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-mono font-bold text-cyan-300 transition cursor-pointer"
              >
                <Cloud className="h-3.5 w-3.5 text-cyan-400" />
                <span className="hidden sm:inline">Ligar Google</span>
              </button>
            )}

            {/* Botão Central de Mensagens & Rádio Operacional */}
            <button
              id="btn-internal-messenger"
              type="button"
              onClick={() => handleOpenMessenger()}
              className="relative flex items-center gap-1.5 rounded-lg border border-[#222731] bg-[#14171E] hover:bg-[#1B202A] px-3 py-1.5 text-xs text-slate-200 hover:text-white hover:border-amber-500/50 transition cursor-pointer shadow-sm group"
              title="Abrir Comunicador Interno e Mensagens entre Módulos"
            >
              <MessageSquare className="h-4 w-4 text-emerald-400 group-hover:scale-110 transition-transform" />
              <span className="hidden sm:inline font-bold">Mensagens</span>
              {unreadCount > 0 ? (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 text-slate-950 font-mono font-bold text-[10px] px-1 animate-bounce">
                  {unreadCount}
                </span>
              ) : (
                <span className="hidden md:inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              )}
            </button>

            {/* Sino Global de Avisos: Compras, Pagamentos e Chegadas ao Armazém */}
            <GlobalProcurementBell
              onNavigateModule={(mod, sub) => handleNavigate(sub ? `${mod}:${sub}` : mod)}
            />

            {/* Gabinete Soberano de IA (Exclusivo Diretor Geral e Administrador) */}
            {isDirector(currentUser) && (
              <button
                id="btn-director-ai-shortcut"
                type="button"
                onClick={() => {
                  setSelectedModuleId('director-ai');
                  setCurrentView('workbench');
                  setTargetSubTab(null);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`relative flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono font-bold transition cursor-pointer shadow-md group ${
                  selectedModuleId === 'director-ai' && currentView === 'workbench'
                    ? 'bg-amber-500 text-black border-amber-400 shadow-amber-500/25'
                    : 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/40 text-amber-300 hover:text-white'
                }`}
                title="Abrir Gabinete Executivo de IA & Orquestrador Soberano"
              >
                <Bot className="h-4 w-4 text-amber-400 group-hover:scale-110 transition-transform" />
                <span className="hidden sm:inline">IA do Diretor</span>
                <span className="flex h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
              </button>
            )}

            <PwaInstallButton />

            <button
              onClick={handleResetSeeds}
              title="Repor dados de teste de fábrica"
              className="flex items-center gap-1.5 rounded-lg border border-[#222731] bg-[#14171E] px-2.5 py-1.5 text-xs text-slate-400 hover:text-white hover:border-slate-500 transition cursor-pointer font-mono"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Seeds</span>
            </button>

            {/* Authenticated User Status Badge */}
            {currentUser && (
              <div className="flex items-center gap-2 pl-2 border-l border-[#222731]">
                <div className="hidden xl:flex flex-col text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="text-xs font-bold text-white leading-tight">{currentUser.name}</span>
                    <span className="text-[10px] bg-[#1A1F28] text-amber-400 border border-[#262E3B] px-1.5 py-0.5 rounded font-mono font-bold">
                      {currentUser.employeeNumber || currentUser.scopeLabel}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono leading-none">{currentUser.roleTitle}</span>
                </div>
                <div
                  title={`Sessão iniciada como: ${currentUser.name} (${currentUser.roleTitle}) — ID: ${currentUser.employeeNumber || currentUser.id}`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300 font-mono font-bold text-xs border border-amber-500/30"
                >
                  {currentUser.avatarInitials}
                </div>
                <button
                  onClick={handleLogout}
                  title="Terminar Sessão / Trocar de Utilizador"
                  className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </header>

        {/* View Router */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-8">
          {/* VIEW 1: EXECUTIVE DASHBOARD (DEFAULT LANDING PAGE FOR DIRETOR GERAL) */}
          {currentView === 'dashboard' && (
            <div className="animate-in fade-in duration-200">
              <OperationalWorkbench
                activeModuleId="dashboard"
                onNavigateModule={handleNavigate}
                currentUser={currentUser}
                initialSubTab={targetSubTab}
              />
            </div>
          )}

          {/* VIEW 2: OPERATIONAL WORKBENCH (Interactive 15 Modules ERP) */}
          {currentView === 'workbench' && (
            <div className="animate-in fade-in duration-200">
              <OperationalWorkbench
                activeModuleId={selectedModuleId}
                onNavigateModule={handleNavigate}
                currentUser={currentUser}
                initialSubTab={targetSubTab}
              />
            </div>
          )}

          {/* VIEW 3: LIVE GPS & FLEET TELEMETRICS */}
          {currentView === 'gps' && (
            <div className="animate-in fade-in duration-200">
              <FleetGpsDashboard
                onNavigateModule={(id) => {
                  setSelectedModuleId(id as any);
                  setCurrentView('workbench');
                }}
                onBackToWorkbench={() => {
                  setCurrentView('workbench');
                }}
              />
            </div>
          )}

          {/* VIEW 4: SYSTEM TOPOLOGY (ARCHITECTURAL BLUEPRINT) */}
          {currentView === 'overview' && (
            <div className="space-y-8 animate-in fade-in duration-200">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-amber-500/10 px-3 py-0.5 text-xs font-semibold text-[#E2711D] border border-amber-500/30 font-mono">
                    Visão Geral de Arquitetura
                  </span>
                </div>
                <h1 className="text-3xl font-extrabold text-white tracking-tight">Mapa do Sistema · NEXXUS</h1>
                <p className="text-sm text-slate-400 max-w-3xl leading-relaxed">
                  Topologia de dados e fluxos de informação entre os 15 módulos operacionais de transportes e a camada de governação Core.
                  Clica em qualquer bloco no diagrama para inspecionar os fluxos de entrada/saída ou aceder diretamente à Bancada Operacional.
                </p>
              </div>

              {/* KPI Bar */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#1D2933] bg-[#131C24] p-4">
                  <div className="font-mono text-2xl font-bold text-[#E2711D]">15</div>
                  <div className="text-xs text-slate-400 mt-1">Módulos Interativos Mapeados</div>
                </div>
                <div className="rounded-xl border border-[#1D2933] bg-[#131C24] p-4">
                  <div className="font-mono text-2xl font-bold text-[#5B8FBF]">05</div>
                  <div className="text-xs text-slate-400 mt-1">Clusters Funcionais Integrados</div>
                </div>
                <div className="rounded-xl border border-[#1D2933] bg-[#131C24] p-4">
                  <div className="font-mono text-2xl font-bold text-[#6FA37A]">02</div>
                  <div className="text-xs text-slate-400 mt-1">Pontos de Decisão Humana Soberana</div>
                </div>
                <div className="rounded-xl border border-[#1D2933] bg-[#131C24] p-4">
                  <div className="font-mono text-2xl font-bold text-emerald-400">100%</div>
                  <div className="text-xs text-slate-400 mt-1">Desacoplamento Service Layer</div>
                </div>
              </div>

              {/* Interactive SVG Diagram */}
              <SystemDiagram
                selectedModuleId={selectedModuleId}
                onSelectModule={handleSelectModuleFromDiagram}
              />

              {/* Blueprint Detail for Currently Selected Module */}
              <ModuleBlueprintDetail
                moduleId={selectedModuleId}
                onNavigateModule={handleSelectModuleFromDiagram}
                onOpenWorkbench={handleOpenWorkbenchForModule}
              />
            </div>
          )}

          {/* VIEW 5: ENGINEERING ROADMAP & DEPLOYMENT GUIDE */}
          {currentView === 'roadmap' && (
            <div className="animate-in fade-in duration-200">
              <EngineeringRoadmap />
            </div>
          )}
        </main>
      </div>

      {/* Botão Flutuante Rápido de Mensagens (Acessível em Qualquer Módulo / Ecrã) */}
      <div className="fixed bottom-5 right-5 z-40">
        <button
          id="btn-floating-messenger"
          type="button"
          onClick={() => handleOpenMessenger()}
          className="relative flex items-center gap-2.5 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono font-bold shadow-xl shadow-amber-500/20 border border-amber-400 hover:scale-102 active:scale-98 transition-all cursor-pointer group text-xs"
          title="Abrir Chat e Rádio Operacional Inter-Módulos"
        >
          <div className="relative">
            <MessageSquare className="h-4 w-4" />
            <span className="absolute -top-1 -right-1 h-1.5 w-1.5 rounded-full bg-emerald-950 animate-ping" />
          </div>
          <span className="hidden sm:inline">RÁDIO &amp; MENSAGENS</span>
          {unreadCount > 0 && (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-950 text-amber-400 font-mono font-bold text-[10px] px-1 shadow">
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* Modal / Drawer Universal do Comunicador Interno */}
      {currentUser && (
        <InternalMessenger
          currentUser={currentUser}
          isOpen={messengerOpen}
          onClose={() => setMessengerOpen(false)}
          initialRecipientId={messengerRecipientId}
          initialChannel={messengerChannel}
          initialContextRef={messengerContextRef}
        />
      )}

      {/* Modal de Pesquisa Rápida Global (Sugestão 4: Ctrl + K) */}
      <GlobalSearchModal
        isOpen={isGlobalSearchOpen}
        onClose={() => setIsGlobalSearchOpen(false)}
        onNavigate={(modId, subTab) => {
          handleNavigate(subTab ? `${modId}:${subTab}` : modId);
        }}
        orders={searchOrders}
        vehicles={searchVehicles}
        drivers={searchDrivers}
        invoices={searchInvoices}
      />
    </div>
  );
}
