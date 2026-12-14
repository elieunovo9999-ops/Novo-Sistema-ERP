import React, { useState, useEffect, useMemo } from 'react';
import {
  Boxes,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Filter,
  AlertTriangle,
  CheckCircle2,
  Package,
  Wrench,
  DollarSign,
  TrendingUp,
  FileSpreadsheet,
  Building2,
  Layers,
  History,
  QrCode,
  Tag,
  Truck,
  RotateCcw,
  ShieldCheck,
  Calendar,
  User,
  ExternalLink,
  ChevronRight,
  ClipboardList,
  SlidersHorizontal,
  X,
  FileText,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  WarehouseCategory,
  WarehouseItem,
  WarehouseMovement,
  WarehouseSupplier,
  Vehicle,
  MaintenanceRecord,
  NexxusUser,
} from '../../types';
import { warehouseService } from '../../services/warehouseService';
import { formatDateDMY, formatDateTimeDMY } from '../../utils/dateUtils';
import { WmsFoundationPanel } from './wms/WmsFoundationPanel';
import { WmsInboundOpsPanel } from './wms/WmsInboundOpsPanel';
import { WmsOutboundOpsPanel } from './wms/WmsOutboundOpsPanel';
import { WmsAnalyticsMobilePanel } from './wms/WmsAnalyticsMobilePanel';
import { DepartmentPurchaseBar } from './wms/PurchaseRequestTracker';

export type ArmazemTab =
  | 'fundacao'
  | 'operacoes_etapa3'
  | 'outbound_etapa4'
  | 'analytics_etapa5'
  | 'catalogo'
  | 'entradas'
  | 'saidas'
  | 'cmms_financeiro'
  | 'inventario'
  | 'fornecedores';

interface ArmazemStationProps {
  vehicles?: Vehicle[];
  maintenances?: MaintenanceRecord[];
  onRefresh?: () => void;
  onNavigateModule?: (id: string, subTab?: string) => void;
  showToast?: (msg: string) => void;
  currentUser?: NexxusUser | null;
  initialTab?: ArmazemTab;
  onTabChange?: (tab: ArmazemTab) => void;
}

export const ArmazemStation: React.FC<ArmazemStationProps> = ({
  vehicles = [],
  maintenances = [],
  onRefresh,
  onNavigateModule,
  showToast = (_msg: string) => {},
  currentUser,
  initialTab = 'fundacao',
  onTabChange,
}) => {
  const [activeTab, setActiveTab] = useState<ArmazemTab>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const handleSelectTab = (tab: ArmazemTab) => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  // Estados principais do Armazém
  const [items, setItems] = useState<WarehouseItem[]>(() => warehouseService.getItems());
  const [movements, setMovements] = useState<WarehouseMovement[]>(() => warehouseService.getMovements());
  const [suppliers, setSuppliers] = useState<WarehouseSupplier[]>(() => warehouseService.getSuppliers());
  const [financialSummary, setFinancialSummary] = useState(() => warehouseService.getFinancialSummary());

  // Sincronização em tempo real via Event Bus
  useEffect(() => {
    const unsub = warehouseService.subscribe(() => {
      setItems(warehouseService.getItems());
      setMovements(warehouseService.getMovements());
      setSuppliers(warehouseService.getSuppliers());
      setFinancialSummary(warehouseService.getFinancialSummary());
    });
    return unsub;
  }, []);

  // Filtros do Catálogo
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<WarehouseCategory | 'TODAS'>('TODAS');
  const [selectedStatus, setSelectedStatus] = useState<string>('TODOS');

  // Modais
  const [showModalNewItem, setShowModalNewItem] = useState(false);
  const [showModalInbound, setShowModalInbound] = useState(false);
  const [showModalOutbound, setShowModalOutbound] = useState(false);
  const [showModalAdjustment, setShowModalAdjustment] = useState(false);
  const [showModalSupplier, setShowModalSupplier] = useState(false);
  const [selectedItemForAction, setSelectedItemForAction] = useState<WarehouseItem | null>(null);

  // Itens filtrados
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesCategory = selectedCategory === 'TODAS' || item.category === selectedCategory;
      const matchesStatus = selectedStatus === 'TODOS' || item.status === selectedStatus;
      const q = searchQuery.toLowerCase().trim();
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.oemReference.toLowerCase().includes(q) ||
        item.location.aisle.toLowerCase().includes(q) ||
        item.location.bin.toLowerCase().includes(q) ||
        item.compatibleModels.some((m) => m.toLowerCase().includes(q));

      return matchesCategory && matchesStatus && matchesQuery;
    });
  }, [items, selectedCategory, selectedStatus, searchQuery]);

  // Alertas de Stock
  const lowStockCount = useMemo(() => items.filter((i) => i.status === 'STOCK_BAIXO').length, [items]);
  const outOfStockCount = useMemo(() => items.filter((i) => i.status === 'RUPTURA').length, [items]);

  // Formatação de Moeda em Kwanzas
  const formatCurrency = (val: number) => {
    return `${Math.round(val).toLocaleString('pt-AO')} Kz`;
  };

  // Helper de badge de categoria
  const getCategoryLabel = (cat: WarehouseCategory) => {
    switch (cat) {
      case 'PEÇAS_MOTOR':
        return 'Peças de Motor';
      case 'TRAVAGEM_PNEUMATICA':
        return 'Pneumática & Travões';
      case 'SUSPENSAO_EIXOS':
        return 'Suspensão & Eixos';
      case 'FILTROS_LUBRIFICANTES':
        return 'Filtros & Óleos';
      case 'ELETRICA_SENSORES':
        return 'Elétrica & Sensores';
      case 'PNEUS_ACESSORIOS':
        return 'Pneus & Válvulas';
      case 'FERRAMENTAS_EPIS':
        return 'Ferramentas & EPIs';
      case 'CONSUMIVEIS_DIVERSOS':
        return 'Consumíveis Diversos';
      default:
        return cat;
    }
  };

  // Helper de cor de status de stock
  const getStatusBadge = (status: WarehouseItem['status']) => {
    switch (status) {
      case 'DISPONIVEL':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
            Em Stock
          </span>
        );
      case 'STOCK_BAIXO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
            <AlertTriangle className="h-3 w-3" />
            Stock Baixo
          </span>
        );
      case 'RUPTURA':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400"></span>
            Esgotado (0 un)
          </span>
        );
      case 'EXCESSO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-sky-500/10 text-sky-400 border border-sky-500/30">
            Sobrestock
          </span>
        );
    }
  };

  // Abertura de Modal de Ação para Artigo Específico
  const handleOpenInboundForItem = (item: WarehouseItem) => {
    setSelectedItemForAction(item);
    setShowModalInbound(true);
  };

  const handleOpenOutboundForItem = (item: WarehouseItem) => {
    setSelectedItemForAction(item);
    setShowModalOutbound(true);
  };

  const handleOpenAdjustmentForItem = (item: WarehouseItem) => {
    setSelectedItemForAction(item);
    setShowModalAdjustment(true);
  };

  return (
    <div className="space-y-6">
      <DepartmentPurchaseBar
        department="ARMAZEM"
        onOpenCommercial={
          onNavigateModule ? () => onNavigateModule('comercial:compras') : undefined
        }
        showToast={showToast}
      />
      {/* 1. Header Executivo do Armazém Central & WMS */}
      <div className="rounded-2xl border border-[#232F3E] bg-[#101720] p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-cyan-500/10 via-sky-500/5 to-transparent rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#1E2938] pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold uppercase tracking-wider bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Pólo Independente • Armazém Central &amp; WMS
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono text-slate-400 bg-slate-800/80 border border-slate-700/60">
                Base Logística Viana (Luanda)
              </span>
            </div>
            <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-3">
              <Boxes className="h-7 w-7 text-cyan-400" />
              <span>Armazém Central &amp; WMS Industrial</span>
            </h1>
            <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
              Rastreio integral de inventário de peças para pesados (Volvo, Scania, Mercedes), controlo de entradas por faturas de fornecedor, 
              baixa em stock vinculada diretamente às <strong className="text-emerald-300">Ordens de Trabalho (OTs) do CMMS</strong> e apropriação automática 
              no centro de custos e na <strong className="text-sky-300">Demonstração de Resultados (DRE de Fretes)</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSelectedItemForAction(null);
                setShowModalInbound(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-950 transition cursor-pointer"
            >
              <ArrowDownLeft className="h-4 w-4 stroke-[2.5]" />
              <span>Nova Entrada (Compra)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedItemForAction(null);
                setShowModalOutbound(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#1A2533] hover:bg-[#223144] border border-[#2B3B4E] text-white font-bold text-xs transition cursor-pointer"
            >
              <ArrowUpRight className="h-4 w-4 text-amber-400 stroke-[2.5]" />
              <span>Requisitar Saída (CMMS)</span>
            </button>

            <button
              type="button"
              onClick={() => setShowModalNewItem(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#141C26] hover:bg-[#1C2735] border border-[#232F3E] text-slate-300 hover:text-white font-semibold text-xs transition cursor-pointer"
            >
              <Plus className="h-4 w-4 text-emerald-400" />
              <span>+ Novo Artigo SKU</span>
            </button>
          </div>
        </div>

        {/* 2. Barra de KPIs Financeiros & Operacionais em Tempo Real */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-5 font-mono text-xs">
          <div className="p-3.5 rounded-xl bg-[#141C27] border border-[#202C3B]">
            <div className="text-[11px] text-slate-400 flex items-center justify-between">
              <span>Valor Global em Stock</span>
              <DollarSign className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-lg font-bold text-white mt-1">
              {formatCurrency(financialSummary.totalStockValueAoa)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              {items.length} SKUs ativos cadastrados
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#141C27] border border-[#202C3B]">
            <div className="text-[11px] text-slate-400 flex items-center justify-between">
              <span>Entradas do Mês (Compras)</span>
              <ArrowDownLeft className="h-4 w-4 text-sky-400" />
            </div>
            <div className="text-lg font-bold text-sky-400 mt-1">
              {formatCurrency(financialSummary.totalInflowMonthAoa)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Aprovisionamento com NIF
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#141C27] border border-emerald-500/25">
            <div className="text-[11px] text-emerald-300 flex items-center justify-between">
              <span>Consumo OTs CMMS</span>
              <Wrench className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-lg font-bold text-emerald-400 mt-1">
              {formatCurrency(financialSummary.cmmsConsumedAoa)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Débito real nas viaturas
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#141C27] border border-[#202C3B]">
            <div className="text-[11px] text-slate-400 flex items-center justify-between">
              <span>Saídas Totais do Mês</span>
              <ArrowUpRight className="h-4 w-4 text-amber-400" />
            </div>
            <div className="text-lg font-bold text-amber-400 mt-1">
              {formatCurrency(financialSummary.totalOutflowMonthAoa)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Peças aplicadas em oficina
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#141C27] border border-rose-500/25">
            <div className="text-[11px] text-rose-300 flex items-center justify-between">
              <span>Alertas de Reposição</span>
              <AlertTriangle className="h-4 w-4 text-rose-400" />
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-lg font-bold text-rose-400">
                {lowStockCount + outOfStockCount}
              </span>
              <span className="text-[10.5px] px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20 font-sans">
                {outOfStockCount > 0 ? `${outOfStockCount} em Ruptura` : 'Stock Baixo'}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Abaixo do ponto de encomenda
            </div>
          </div>
        </div>

        {/* 3. Navegação por Abas do Armazém */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-5 mt-4 border-t border-[#1C2634] text-xs font-mono scrollbar-thin">
          {[
            { id: 'fundacao' as const, label: '0. Fundação WMS (Multicategoria & LPN)', icon: Sparkles, badge: 'PRO' },
            { id: 'operacoes_etapa3' as const, label: '0B. Recepção Cega, Putaway & FEFO', icon: ShieldCheck, badge: 'E3' },
            { id: 'outbound_etapa4' as const, label: '0C. Picking, Ondas VOR & Entregas', icon: Truck, badge: 'E4' },
            { id: 'analytics_etapa5' as const, label: '0D. KPIs, Terminal Móvel & Auditoria', icon: TrendingUp, badge: 'E5' },
            { id: 'catalogo' as const, label: '1. Catálogo & Níveis de Stock', icon: Layers, badge: `${items.length}` },
            { id: 'entradas' as const, label: '2. Registo de Entradas & Compras', icon: ArrowDownLeft, badge: `${movements.filter(m => m.type === 'ENTRADA').length}` },
            { id: 'saidas' as const, label: '3. Saídas & Requisições CMMS', icon: Wrench, badge: `${movements.filter(m => m.type === 'SAIDA').length}` },
            { id: 'cmms_financeiro' as const, label: '4. Apropriação CMMS & Controle Financeiro', icon: TrendingUp },
            { id: 'inventario' as const, label: '5. Inventário Físico & Auditoria', icon: ClipboardList },
            { id: 'fornecedores' as const, label: '6. Fornecedores Credenciados', icon: Building2, badge: `${suppliers.length}` },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                    : 'bg-[#141C26] border border-[#222E3E] text-slate-300 hover:text-white hover:bg-[#1A2534]'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-slate-950' : 'text-cyan-400'}`} />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                      isActive ? 'bg-slate-950 text-emerald-300' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* =========================================================================
          ABA 0: FUNDAÇÃO WMS MULTICATEGORIA (UOM, MAPA FÍSICO, SEGREGAÇÃO & LPNs)
          ========================================================================= */}
      {activeTab === 'fundacao' && <WmsFoundationPanel showToast={showToast} />}

      {/* =========================================================================
          ABA 0B: ETAPA 3 — RECEPÇÃO CEGA, PUTAWAY DIRIGIDO, LOTES FEFO & REPOSIÇÃO
          ========================================================================= */}
      {activeTab === 'operacoes_etapa3' && <WmsInboundOpsPanel showToast={showToast} />}

      {/* =========================================================================
          ABA 0C: ETAPA 4 — PICKING INTELIGENTE, ONDAS VOR, PACKING & LOGÍSTICA REVERSA
          ========================================================================= */}
      {activeTab === 'outbound_etapa4' && <WmsOutboundOpsPanel showToast={showToast} />}

      {/* =========================================================================
          ABA 0D: ETAPA 5 — KPIs EXECUTIVOS, TERMINAL MÓVEL (PDA) & VALIDAÇÃO A–J
          ========================================================================= */}
      {activeTab === 'analytics_etapa5' && <WmsAnalyticsMobilePanel showToast={showToast} />}

      {/* =========================================================================
          ABA 1: CATÁLOGO DE ARTIGOS & NÍVEIS DE STOCK
          ========================================================================= */}
      {activeTab === 'catalogo' && (
        <div className="space-y-4">
          {/* Barra de Filtros e Pesquisa */}
          <div className="rounded-xl border border-[#212D3C] bg-[#121922] p-4 flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex-1 w-full relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Pesquisar por designação da peça, SKU, referência OEM (ex: Knorr, Wabco), modelo ou corredor..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-lg bg-[#0E141C] border border-[#233040] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <div className="flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5 text-slate-400" />
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value as any)}
                  className="px-3 py-2 rounded-lg bg-[#0E141C] border border-[#233040] text-slate-200 text-xs focus:outline-none focus:border-emerald-500"
                >
                  <option value="TODAS">Todas as Categorias</option>
                  <option value="PEÇAS_MOTOR">Peças de Motor</option>
                  <option value="TRAVAGEM_PNEUMATICA">Pneumática &amp; Travões</option>
                  <option value="SUSPENSAO_EIXOS">Suspensão &amp; Eixos</option>
                  <option value="FILTROS_LUBRIFICANTES">Filtros &amp; Lubrificantes</option>
                  <option value="ELETRICA_SENSORES">Elétrica &amp; Sensores</option>
                  <option value="PNEUS_ACESSORIOS">Pneus &amp; Acessórios</option>
                  <option value="FERRAMENTAS_EPIS">Ferramentas &amp; EPIs</option>
                  <option value="CONSUMIVEIS_DIVERSOS">Consumíveis Gerais</option>
                </select>
              </div>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-2 rounded-lg bg-[#0E141C] border border-[#233040] text-slate-200 text-xs focus:outline-none focus:border-emerald-500"
              >
                <option value="TODOS">Todos os Estados</option>
                <option value="DISPONIVEL">Em Stock Normal</option>
                <option value="STOCK_BAIXO">Apenas Stock Baixo</option>
                <option value="RUPTURA">Apenas em Ruptura (0 un)</option>
              </select>

              {(searchQuery || selectedCategory !== 'TODAS' || selectedStatus !== 'TODOS') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('TODAS');
                    setSelectedStatus('TODOS');
                  }}
                  className="px-2.5 py-2 rounded-lg bg-[#182330] hover:bg-[#202E3E] text-slate-300 hover:text-white transition cursor-pointer text-xs"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>

          {/* Tabela de Artigos SKU */}
          <div className="rounded-xl border border-[#212D3C] bg-[#101720] overflow-hidden shadow-lg">
            <div className="p-4 border-b border-[#1E2938] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Package className="h-4 w-4 text-emerald-400" />
                  <span>Catálogo de Peças OEM &amp; Consumíveis de Frota</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Mostrando {filteredItems.length} de {items.length} artigos no armazém central
                </p>
              </div>

              <span className="text-xs font-mono font-bold text-emerald-400">
                Valor Total Filtrado: {formatCurrency(filteredItems.reduce((acc, i) => acc + i.totalValueAoa, 0))}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#141C26] text-slate-400 border-b border-[#212D3C]">
                  <tr>
                    <th className="py-3 px-4">SKU / Peça</th>
                    <th className="py-3 px-3">Categoria</th>
                    <th className="py-3 px-3">Localização (Bin)</th>
                    <th className="py-3 px-3 text-center">Nível de Stock</th>
                    <th className="py-3 px-3 text-right">PMP (Custo Médio)</th>
                    <th className="py-3 px-3 text-right">Valor Total</th>
                    <th className="py-3 px-3">Fornecedor Habitual</th>
                    <th className="py-3 px-3 text-center">Estado</th>
                    <th className="py-3 px-4 text-right">Ações Rápidas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2735] text-slate-300">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500 font-sans">
                        Nenhum artigo encontrado com os filtros aplicados.
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((item) => {
                      const stockPercent = Math.min(100, Math.round((item.currentStock / item.maxStock) * 100));
                      const isLow = item.currentStock <= item.minStock;

                      return (
                        <tr key={item.id} className="hover:bg-[#151E2A] transition">
                          <td className="py-3 px-4">
                            <div className="font-bold text-white font-sans text-xs flex items-center gap-1.5">
                              <span>{item.name}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                              <span className="text-emerald-400 font-bold">{item.sku}</span>
                              <span>•</span>
                              <span className="text-slate-400">OEM: {item.oemReference}</span>
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {item.compatibleModels.slice(0, 2).join(', ')}
                            </div>
                          </td>

                          <td className="py-3 px-3 font-sans text-[11px]">
                            <span className="text-slate-300">{getCategoryLabel(item.category)}</span>
                          </td>

                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded bg-[#1A2432] text-amber-300 border border-[#27364B] font-bold text-[10.5px]">
                              {item.location.aisle}-{item.location.shelf}-{item.location.bin}
                            </span>
                          </td>

                          <td className="py-3 px-3">
                            <div className="text-center font-bold text-xs">
                              <span className={isLow ? 'text-rose-400' : 'text-white'}>
                                {item.currentStock} {item.unit}
                              </span>
                              <span className="text-[10px] text-slate-500 ml-1">
                                (mín: {item.minStock})
                              </span>
                            </div>
                            {/* Barra de Progresso do Stock */}
                            <div className="w-24 h-1.5 bg-slate-800 rounded-full mx-auto mt-1.5 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  item.currentStock === 0
                                    ? 'bg-rose-500'
                                    : isLow
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-500'
                                }`}
                                style={{ width: `${Math.max(5, stockPercent)}%` }}
                              ></div>
                            </div>
                          </td>

                          <td className="py-3 px-3 text-right">
                            <div className="font-bold text-slate-200">{formatCurrency(item.averageUnitCostAoa)}</div>
                            <div className="text-[9.5px] text-slate-500">Última: {formatCurrency(item.lastPurchasePriceAoa)}</div>
                          </td>

                          <td className="py-3 px-3 text-right">
                            <strong className="text-emerald-400 font-bold text-xs">
                              {formatCurrency(item.totalValueAoa)}
                            </strong>
                          </td>

                          <td className="py-3 px-3 font-sans text-[11px] text-slate-300 truncate max-w-[140px]">
                            {item.preferredSupplierName || '—'}
                          </td>

                          <td className="py-3 px-3 text-center">
                            {getStatusBadge(item.status)}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                title="Registar Entrada de Compra"
                                onClick={() => handleOpenInboundForItem(item)}
                                className="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 transition cursor-pointer"
                              >
                                <ArrowDownLeft className="h-3.5 w-3.5" />
                              </button>

                              <button
                                type="button"
                                title="Requisitar Saída para OT do CMMS"
                                onClick={() => handleOpenOutboundForItem(item)}
                                disabled={item.availableStock <= 0}
                                className="p-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>

                              <button
                                type="button"
                                title="Auditoria / Ajuste de Contagem Física"
                                onClick={() => handleOpenAdjustmentForItem(item)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ABA 2: REGISTO DE ENTRADAS & COMPRAS
          ========================================================================= */}
      {activeTab === 'entradas' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-sky-500/30 bg-[#0E1622] p-4.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs font-mono">
            <div className="space-y-1 font-sans">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ArrowDownLeft className="h-4 w-4 text-sky-400" />
                <span>Entradas de Mercadorias, Compras &amp; Aprovisionamento de Stock</span>
              </h3>
              <p className="text-slate-400 text-xs">
                Cada entrada atualiza automaticamente o <strong className="text-sky-300">Preço Médio Ponderado (PMP)</strong> do artigo e cria um registo financeiro de aprovisionamento para contas a pagar.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedItemForAction(null);
                setShowModalInbound(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs shadow-lg shadow-sky-950 transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Registar Nova Entrada com Fatura</span>
            </button>
          </div>

          <div className="rounded-xl border border-[#212D3C] bg-[#101720] overflow-hidden">
            <div className="p-4 border-b border-[#1E2938]">
              <span className="text-xs font-bold text-white font-mono uppercase tracking-wider">
                Histórico Auditável de Entradas de Fornecedores ({movements.filter(m => m.type === 'ENTRADA').length} Registos)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#141C26] text-slate-400 border-b border-[#212D3C]">
                  <tr>
                    <th className="py-3 px-4">Nº Movimento</th>
                    <th className="py-3 px-3">Data / Hora</th>
                    <th className="py-3 px-3">Artigo / SKU</th>
                    <th className="py-3 px-3">Documento de Suporte (Fatura)</th>
                    <th className="py-3 px-3 text-center">Quantidade</th>
                    <th className="py-3 px-3 text-right">Preço Unitário</th>
                    <th className="py-3 px-3 text-right">Valor Total (Kz)</th>
                    <th className="py-3 px-3">Responsável</th>
                    <th className="py-3 px-4 text-center">Impacto Financeiro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2735] text-slate-300">
                  {movements
                    .filter((m) => m.type === 'ENTRADA')
                    .map((mov) => (
                      <tr key={mov.id} className="hover:bg-[#151E2A] transition">
                        <td className="py-3 px-4 text-emerald-400 font-bold">{mov.movementNumber}</td>
                        <td className="py-3 px-3 text-slate-400">{formatDateTimeDMY(mov.timestamp)}</td>
                        <td className="py-3 px-3">
                          <strong className="text-white block font-sans">{mov.itemName}</strong>
                          <span className="text-slate-400 text-[10.5px]">{mov.itemSku}</span>
                        </td>
                        <td className="py-3 px-3 font-sans text-sky-300">{mov.documentRef}</td>
                        <td className="py-3 px-3 text-center font-bold text-white">+{mov.quantity}</td>
                        <td className="py-3 px-3 text-right">{formatCurrency(mov.unitCostAoa)}</td>
                        <td className="py-3 px-3 text-right font-bold text-sky-400">
                          {formatCurrency(mov.totalCostAoa)}
                        </td>
                        <td className="py-3 px-3 text-slate-400 font-sans text-[11px]">{mov.registeredBy}</td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-sky-500/10 text-sky-300 border border-sky-500/30 font-bold">
                            Contas a Pagar
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ABA 3: SAÍDAS & REQUISIÇÕES CMMS (OFICINA DE PESADOS)
          ========================================================================= */}
      {activeTab === 'saidas' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-500/30 bg-[#17130E] p-4.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs font-mono">
            <div className="space-y-1 font-sans">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Wrench className="h-4 w-4 text-amber-400" />
                <span>Requisições de Peças com Associação Obrigatória às Ordens de Trabalho (CMMS)</span>
              </h3>
              <p className="text-slate-400 text-xs">
                Ao requisitar uma peça para uma <strong className="text-amber-300">Ordem de Trabalho (OT)</strong>, o sistema dá baixa imediata no stock do armazém e adiciona a peça na ficha da OT, imputando o custo à matrícula do camião.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedItemForAction(null);
                setShowModalOutbound(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-lg shadow-amber-950 transition cursor-pointer whitespace-nowrap"
            >
              <ArrowUpRight className="h-4 w-4 stroke-[2.5]" />
              <span>Emitir Requisição para OT / Oficina</span>
            </button>
          </div>

          <div className="rounded-xl border border-[#212D3C] bg-[#101720] overflow-hidden">
            <div className="p-4 border-b border-[#1E2938]">
              <span className="text-xs font-bold text-white font-mono uppercase tracking-wider">
                Histórico de Saídas &amp; Peças Imputadas à Oficina CMMS ({movements.filter(m => m.type === 'SAIDA').length} Registos)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#141C26] text-slate-400 border-b border-[#212D3C]">
                  <tr>
                    <th className="py-3 px-4">Nº Requisição</th>
                    <th className="py-3 px-3">Data / Hora</th>
                    <th className="py-3 px-3">Peça Requisitada</th>
                    <th className="py-3 px-3">Ordem de Trabalho (OT CMMS)</th>
                    <th className="py-3 px-3">Viatura / Matrícula</th>
                    <th className="py-3 px-3 text-center">Qtd Baixada</th>
                    <th className="py-3 px-3 text-right">Custo Unitário</th>
                    <th className="py-3 px-3 text-right">Custo Total (Kz)</th>
                    <th className="py-3 px-4 text-center">Status Contábil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2735] text-slate-300">
                  {movements
                    .filter((m) => m.type === 'SAIDA')
                    .map((mov) => (
                      <tr key={mov.id} className="hover:bg-[#151E2A] transition">
                        <td className="py-3 px-4 text-amber-400 font-bold">{mov.movementNumber}</td>
                        <td className="py-3 px-3 text-slate-400">{formatDateTimeDMY(mov.timestamp)}</td>
                        <td className="py-3 px-3">
                          <strong className="text-white block font-sans">{mov.itemName}</strong>
                          <span className="text-slate-400 text-[10.5px]">{mov.itemSku}</span>
                        </td>
                        <td className="py-3 px-3">
                          {mov.cmmsWorkOrderId ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold text-[10.5px]">
                              {mov.documentRef}
                            </span>
                          ) : (
                            <span className="text-slate-500 italic font-sans">{mov.documentRef}</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {mov.cmmsVehiclePlate ? (
                            <span className="px-2 py-0.5 rounded bg-[#182330] text-amber-300 border border-[#2B3B4E] font-bold text-xs">
                              {mov.cmmsVehiclePlate}
                            </span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-rose-400">-{mov.quantity}</td>
                        <td className="py-3 px-3 text-right">{formatCurrency(mov.unitCostAoa)}</td>
                        <td className="py-3 px-3 text-right font-bold text-amber-400">
                          {formatCurrency(mov.totalCostAoa)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 font-bold">
                            ✓ Imputado DRE
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ABA 4: APROPRIAÇÃO CMMS & CONTROLE FINANCEIRO
          ========================================================================= */}
      {activeTab === 'cmms_financeiro' && (
        <div className="space-y-5 font-mono text-xs">
          {/* Painel Superior Integrativo */}
          <div className="rounded-xl border border-[#26333F] bg-[#121A23] p-5 shadow-lg space-y-4 font-sans">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold text-[10px] border border-emerald-500/30">
                    Integração Tripartida WMS + CMMS + DRE
                  </span>
                  <span className="px-2.5 py-0.5 rounded bg-sky-500/20 text-sky-400 font-bold text-[10px] border border-sky-500/30">
                    Fonte Única de Custo de Frota
                  </span>
                </div>
                <h3 className="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2 mt-1">
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                  <span>Apropriação Contábil &amp; Reconciliação Financeira de Peças</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Demonstração em tempo real de como o valor do stock se divide entre materiais imobilizados no armazém 
                  e peças consumidas nas viaturas pesadas, alimentando diretamente o cálculo de Custo por Km (CPK) e a margem operacional.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {onNavigateModule && (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigateModule('manutencao')}
                      className="px-3 py-1.5 rounded-lg bg-[#182430] hover:bg-[#202E3D] border border-[#26333F] text-slate-200 font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Wrench className="h-3.5 w-3.5 text-amber-400" />
                      <span>Ir para CMMS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateModule('proforma:dre')}
                      className="px-3 py-1.5 rounded-lg bg-[#182430] hover:bg-[#202E3D] border border-[#26333F] text-slate-200 font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                    >
                      <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Ir para DRE Fiscal</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Balancete Sintético do Inventário */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 font-mono">
              <div className="p-3.5 rounded-lg bg-[#151E28] border border-[#222E3C]">
                <span className="text-slate-400 text-xs block">Valor em Armazém (Ativo Circulante)</span>
                <strong className="text-lg text-white block mt-1">{formatCurrency(financialSummary.totalStockValueAoa)}</strong>
                <span className="text-[10px] text-slate-500">Valorizado pelo PMP</span>
              </div>

              <div className="p-3.5 rounded-lg bg-[#151E28] border border-sky-500/30">
                <span className="text-sky-300 text-xs block">Compras Mês (Contas a Pagar)</span>
                <strong className="text-lg text-sky-400 block mt-1">{formatCurrency(financialSummary.totalInflowMonthAoa)}</strong>
                <span className="text-[10px] text-slate-500">Faturas de Fornecedores</span>
              </div>

              <div className="p-3.5 rounded-lg bg-[#151E28] border border-emerald-500/30">
                <span className="text-emerald-300 text-xs block">Consumo Direto em OTs CMMS</span>
                <strong className="text-lg text-emerald-400 block mt-1">{formatCurrency(financialSummary.cmmsConsumedAoa)}</strong>
                <span className="text-[10px] text-slate-500">Imputado aos Camiões</span>
              </div>

              <div className="p-3.5 rounded-lg bg-[#151E28] border border-[#222E3C]">
                <span className="text-slate-400 text-xs block">Ajustes &amp; Quebras de Inventário</span>
                <strong className="text-lg text-slate-300 block mt-1">{formatCurrency(financialSummary.varianceAoa)}</strong>
                <span className="text-[10px] text-slate-500">Auditoria Física 100%</span>
              </div>
            </div>
          </div>

          {/* Duas Tabelas Analíticas Lado a Lado */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Tabela 1: Distribuição de Custos por Camião */}
            <div className="rounded-xl border border-[#212D3C] bg-[#101720] overflow-hidden p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#1E2938] pb-2">
                <h4 className="text-xs font-bold text-white flex items-center gap-2">
                  <Truck className="h-4 w-4 text-amber-400" />
                  <span>Distribuição de Peças Consumidas por Viatura</span>
                </h4>
                <span className="text-[10px] text-slate-400">Total Viaturas Ativas</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-[#141C26] text-slate-400">
                    <tr>
                      <th className="py-2 px-3">Matrícula</th>
                      <th className="py-2 px-3 text-center">OTs Atendidas</th>
                      <th className="py-2 px-3 text-right">Custo Peças (Kz)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D2735] text-slate-300">
                    {financialSummary.vehicleCostDistribution.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-4 text-center text-slate-500">
                          Nenhuma saída imputada a viaturas ainda.
                        </td>
                      </tr>
                    ) : (
                      financialSummary.vehicleCostDistribution.map((entry) => (
                        <tr key={entry.vehiclePlate} className="hover:bg-[#151E2A] transition">
                          <td className="py-2 px-3 font-bold text-amber-300">{entry.vehiclePlate}</td>
                          <td className="py-2 px-3 text-center">{entry.otsCount} OTs</td>
                          <td className="py-2 px-3 text-right font-bold text-emerald-400">
                            {formatCurrency(entry.totalCostAoa)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tabela 2: Top Peças de Maior Consumo */}
            <div className="rounded-xl border border-[#212D3C] bg-[#101720] overflow-hidden p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#1E2938] pb-2">
                <h4 className="text-xs font-bold text-white flex items-center gap-2">
                  <Package className="h-4 w-4 text-sky-400" />
                  <span>Top 5 Materiais Mais Consumidos em Oficina</span>
                </h4>
                <span className="text-[10px] text-slate-400">Volume Financeiro Acumulado</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-[#141C26] text-slate-400">
                    <tr>
                      <th className="py-2 px-3">Peça / SKU</th>
                      <th className="py-2 px-3 text-center">Qtd Total</th>
                      <th className="py-2 px-3 text-right">Valor Gasto (Kz)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D2735] text-slate-300">
                    {financialSummary.topConsumedParts.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-4 text-center text-slate-500">
                          Nenhuma peça consumida este mês.
                        </td>
                      </tr>
                    ) : (
                      financialSummary.topConsumedParts.map((part) => (
                        <tr key={part.itemSku} className="hover:bg-[#151E2A] transition">
                          <td className="py-2 px-3">
                            <span className="text-white block font-sans text-xs truncate max-w-[200px]">{part.itemName}</span>
                            <span className="text-[10px] text-emerald-400">{part.itemSku}</span>
                          </td>
                          <td className="py-2 px-3 text-center font-bold">{part.quantity} un</td>
                          <td className="py-2 px-3 text-right font-bold text-sky-400">
                            {formatCurrency(part.totalCostAoa)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ABA 5: INVENTÁRIO FÍSICO & AUDITORIA DE DESVIOS
          ========================================================================= */}
      {activeTab === 'inventario' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-purple-500/30 bg-[#140F20] p-4.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs font-mono">
            <div className="space-y-1 font-sans">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-purple-400" />
                <span>Auditoria Física de Armazém &amp; Apuramento de Quebras / Desvios</span>
              </h3>
              <p className="text-slate-400 text-xs">
                Realize contagens físicas periódicas corredor a corredor, confronte o stock real com o stock do sistema e gere reconciliações justificadas.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#201832] hover:bg-[#2A2042] border border-[#3A2C5A] text-purple-200 font-bold text-xs transition cursor-pointer"
              >
                <Printer className="h-4 w-4 text-purple-300" />
                <span>Imprimir Folha de Contagem A4</span>
              </button>
            </div>
          </div>

          {/* Tabela de Contagem Física */}
          <div className="rounded-xl border border-[#212D3C] bg-[#101720] overflow-hidden">
            <div className="p-4 border-b border-[#1E2938] flex items-center justify-between">
              <span className="text-xs font-bold text-white font-mono uppercase tracking-wider">
                Lista de Verificação de Inventário Físico ({items.length} Artigos)
              </span>
              <span className="text-xs text-slate-400">
                Pressione "Registar Ajuste" em qualquer artigo para reconciliar divergências
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#141C26] text-slate-400 border-b border-[#212D3C]">
                  <tr>
                    <th className="py-3 px-4">Localização</th>
                    <th className="py-3 px-3">SKU / Artigo</th>
                    <th className="py-3 px-3 text-center">Stock no Sistema</th>
                    <th className="py-3 px-3 text-right">PMP Unitário</th>
                    <th className="py-3 px-3 text-right">Valor Teórico</th>
                    <th className="py-3 px-4 text-right">Ação de Auditoria</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2735] text-slate-300">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-[#151E2A] transition">
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-[#182332] text-amber-300 font-bold border border-[#26364B]">
                          {item.location.aisle}-{item.location.shelf}-{item.location.bin}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <strong className="text-white block font-sans">{item.name}</strong>
                        <span className="text-slate-400 text-[10.5px]">{item.sku} • {item.oemReference}</span>
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-white text-xs">
                        {item.currentStock} {item.unit}
                      </td>
                      <td className="py-3 px-3 text-right">{formatCurrency(item.averageUnitCostAoa)}</td>
                      <td className="py-3 px-3 text-right font-bold text-emerald-400">
                        {formatCurrency(item.totalValueAoa)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenAdjustmentForItem(item)}
                          className="px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 text-xs font-bold transition cursor-pointer"
                        >
                          Registar Ajuste Real
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ABA 6: FORNECEDORES DE PEÇAS & COMPONENTES
          ========================================================================= */}
      {activeTab === 'fornecedores' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#212D3C] bg-[#121922] p-4.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Building2 className="h-4 w-4 text-emerald-400" />
                <span>Fornecedores Oficiais Credenciados de Peças e Peças de Reposição</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Rede de parceiros oficiais para pesados em Angola (concessionários Volvo, Scania, Mercedes e distribuidores Knorr/Wabco).
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowModalSupplier(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs transition cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>+ Adicionar Fornecedor</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {suppliers.map((sup) => (
              <div
                key={sup.id}
                className="rounded-xl border border-[#212D3C] bg-[#101720] p-4 flex flex-col justify-between space-y-3 hover:border-emerald-500/40 transition"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                      NIF: {sup.taxId}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-amber-400">
                      ★ {sup.rating}.0 / 5.0
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-white font-sans">{sup.name}</h4>
                  <p className="text-xs text-slate-400 font-sans leading-relaxed">{sup.address}</p>
                </div>

                <div className="pt-2 border-t border-[#1C2634] space-y-1.5 text-xs font-mono">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Contacto:</span>
                    <span className="text-slate-200">{sup.contactPhone}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Prazo Pagamento:</span>
                    <span className="text-emerald-400 font-bold">{sup.paymentTerms}</span>
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {sup.suppliedCategories.map((c) => (
                      <span key={c} className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#182330] text-slate-300">
                        {getCategoryLabel(c)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 1: REGISTO DE NOVA ENTRADA DE MATERIAL (COMPRAS)
          ========================================================================= */}
      {showModalInbound && (
        <ModalNovaEntrada
          items={items}
          suppliers={suppliers}
          selectedItem={selectedItemForAction}
          onClose={() => {
            setShowModalInbound(false);
            setSelectedItemForAction(null);
          }}
          onSuccess={(msg) => {
            showToast(msg);
            setShowModalInbound(false);
            setSelectedItemForAction(null);
          }}
        />
      )}

      {/* =========================================================================
          MODAL 2: REGISTO DE NOVA SAÍDA COM LIGAÇÃO AO CMMS & CONTROLE FINANCEIRO
          ========================================================================= */}
      {showModalOutbound && (
        <ModalNovaSaida
          items={items}
          vehicles={vehicles}
          maintenances={maintenances}
          selectedItem={selectedItemForAction}
          currentUser={currentUser}
          onClose={() => {
            setShowModalOutbound(false);
            setSelectedItemForAction(null);
          }}
          onSuccess={(msg) => {
            showToast(msg);
            setShowModalOutbound(false);
            setSelectedItemForAction(null);
          }}
        />
      )}

      {/* =========================================================================
          MODAL 3: AUDITORIA & AJUSTE DE INVENTÁRIO FÍSICO
          ========================================================================= */}
      {showModalAdjustment && (
        <ModalAjusteInventario
          item={selectedItemForAction}
          currentUser={currentUser}
          onClose={() => {
            setShowModalAdjustment(false);
            setSelectedItemForAction(null);
          }}
          onSuccess={(msg) => {
            showToast(msg);
            setShowModalAdjustment(false);
            setSelectedItemForAction(null);
          }}
        />
      )}

      {/* =========================================================================
          MODAL 4: CADASTRO DE NOVO ARTIGO SKU
          ========================================================================= */}
      {showModalNewItem && (
        <ModalNovoArtigo
          suppliers={suppliers}
          onClose={() => setShowModalNewItem(false)}
          onSuccess={(msg) => {
            showToast(msg);
            setShowModalNewItem(false);
          }}
        />
      )}

      {/* =========================================================================
          MODAL 5: CADASTRO DE FORNECEDOR
          ========================================================================= */}
      {showModalSupplier && (
        <ModalNovoFornecedor
          onClose={() => setShowModalSupplier(false)}
          onSuccess={(msg) => {
            showToast(msg);
            setShowModalSupplier(false);
          }}
        />
      )}
    </div>
  );
};

/* =========================================================================
   SUB-COMPONENTES / MODAIS
   ========================================================================= */

// Modal: Nova Entrada (Compra)
interface ModalNovaEntradaProps {
  items: WarehouseItem[];
  suppliers: WarehouseSupplier[];
  selectedItem: WarehouseItem | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const ModalNovaEntrada: React.FC<ModalNovaEntradaProps> = ({
  items,
  suppliers,
  selectedItem,
  onClose,
  onSuccess,
}) => {
  const [itemId, setItemId] = useState(selectedItem?.id || items[0]?.id || '');
  const [quantity, setQuantity] = useState(10);
  const [unitPriceAoa, setUnitPriceAoa] = useState(selectedItem?.averageUnitCostAoa || 50000);
  const [supplierId, setSupplierId] = useState(selectedItem?.preferredSupplierId || suppliers[0]?.id || '');
  const [invoiceNumber, setInvoiceNumber] = useState(`FT-${Math.floor(1000 + Math.random() * 9000)}/2026`);
  const [registeredBy, setRegisteredBy] = useState('Mateus Kiala (Fiel de Armazém Central)');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (itemId) {
      const it = items.find((i) => i.id === itemId);
      if (it) {
        setUnitPriceAoa(it.averageUnitCostAoa || 50000);
        if (it.preferredSupplierId) {
          setSupplierId(it.preferredSupplierId);
        }
      }
    }
  }, [itemId, items]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      warehouseService.registerInbound({
        itemId,
        quantity: Number(quantity),
        unitPriceAoa: Number(unitPriceAoa),
        supplierId,
        supplierInvoiceNumber: invoiceNumber,
        registeredBy,
        notes,
      });

      onSuccess(`Entrada de ${quantity} un registada com sucesso! Preço Médio Ponderado recalculado.`);
    } catch (err: any) {
      setError(err?.message || 'Falha ao registar entrada de material.');
    }
  };

  const currentItem = items.find((i) => i.id === itemId);
  const totalValue = Number(quantity) * Number(unitPriceAoa);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-sky-500/40 bg-[#101722] p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-[#212E40] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-500/15 text-sky-400">
              <ArrowDownLeft className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Registo de Entrada de Peças &amp; Compras</h3>
              <p className="text-xs text-slate-400">Atualização de stock e recálculo de Preço Médio (PMP)</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-300 text-xs font-mono">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-mono">
          <div>
            <label className="block text-slate-400 mb-1">Selecionar Artigo / SKU *</label>
            <select
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none focus:border-sky-500"
              required
            >
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.sku} — {it.name} (Stock Atual: {it.currentStock} {it.unit})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Quantidade Recebida *</label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none focus:border-sky-500 font-bold"
                required
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Preço Unitário Compra (Kz) *</label>
              <input
                type="number"
                min="0"
                step="500"
                value={unitPriceAoa}
                onChange={(e) => setUnitPriceAoa(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-emerald-400 text-xs focus:outline-none focus:border-sky-500 font-bold"
                required
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#141C27] border border-[#233040] flex items-center justify-between text-xs">
            <span className="text-slate-400">Total da Fatura (Contas a Pagar):</span>
            <strong className="text-sm text-sky-400 font-bold">
              {Math.round(totalValue).toLocaleString('pt-AO')} Kz
            </strong>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Fornecedor Credenciado *</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none focus:border-sky-500"
                required
              >
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Nº da Fatura / Guia Remessa *</label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none focus:border-sky-500"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Fiel de Armazém Responsável *</label>
            <input
              type="text"
              value={registeredBy}
              onChange={(e) => setRegisteredBy(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-slate-300 text-xs focus:outline-none focus:border-sky-500"
              required
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Observações / Lote do Fabricante</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Peças recebidas e inspecionadas. Embalagem original lacrada..."
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-slate-300 text-xs focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#212E40]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-sky-950"
            >
              Confirmar Entrada de Stock
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Modal: Nova Saída (CMMS & Financeiro)
interface ModalNovaSaidaProps {
  items: WarehouseItem[];
  vehicles: Vehicle[];
  maintenances: MaintenanceRecord[];
  selectedItem: WarehouseItem | null;
  currentUser?: NexxusUser | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const ModalNovaSaida: React.FC<ModalNovaSaidaProps> = ({
  items,
  vehicles,
  maintenances,
  selectedItem,
  currentUser,
  onClose,
  onSuccess,
}) => {
  const [itemId, setItemId] = useState(selectedItem?.id || items[0]?.id || '');
  const [quantity, setQuantity] = useState(1);
  const [destinationType, setDestinationType] = useState<'cmms_ot' | 'frota_direta' | 'oficina_geral'>('cmms_ot');
  const [cmmsWorkOrderId, setCmmsWorkOrderId] = useState(maintenances[0]?.id || 'os-1');
  const [vehiclePlate, setVehiclePlate] = useState(vehicles[0]?.plate || '42-TX-89');
  const [registeredBy, setRegisteredBy] = useState(currentUser?.name ? `${currentUser.name} (${currentUser.roleTitle})` : 'Mecânico Sénior (Oficina Viana)');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Sincroniza matrícula ao escolher OT
  useEffect(() => {
    if (destinationType === 'cmms_ot' && cmmsWorkOrderId) {
      const ot = maintenances.find((m) => m.id === cmmsWorkOrderId);
      if (ot) {
        const v = vehicles.find((veh) => veh.id === ot.vehicleId);
        if (v) {
          setVehiclePlate(v.plate);
        }
      }
    }
  }, [cmmsWorkOrderId, destinationType, maintenances, vehicles]);

  const currentItem = items.find((i) => i.id === itemId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      warehouseService.registerOutbound({
        itemId,
        quantity: Number(quantity),
        registeredBy,
        destinationType,
        cmmsWorkOrderId: destinationType === 'cmms_ot' ? cmmsWorkOrderId : undefined,
        vehiclePlate: destinationType === 'oficina_geral' ? undefined : vehiclePlate,
        notes,
      });

      onSuccess(
        `Saída de ${quantity} un registada com sucesso! Peça adicionada à OT do CMMS e custo imputado à viatura ${vehiclePlate}.`
      );
    } catch (err: any) {
      setError(err?.message || 'Falha ao processar saída do armazém.');
    }
  };

  const totalCost = Number(quantity) * (currentItem?.averageUnitCostAoa || 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-amber-500/40 bg-[#12161E] p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-[#212E40] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400">
              <ArrowUpRight className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Requisição de Peças para CMMS &amp; Oficina</h3>
              <p className="text-xs text-slate-400">Baixa imediata em stock com apropriação no custo da viatura</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-300 text-xs font-mono">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-mono">
          <div>
            <label className="block text-slate-400 mb-1">Artigo a Requisitar *</label>
            <select
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none focus:border-amber-500"
              required
            >
              {items.map((it) => (
                <option key={it.id} value={it.id} disabled={it.availableStock <= 0}>
                  {it.sku} — {it.name} (Disponível: {it.availableStock} {it.unit} | PMP: {Math.round(it.averageUnitCostAoa).toLocaleString('pt-AO')} Kz)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">
                Quantidade a Despachar * (Máx: {currentItem?.availableStock || 0})
              </label>
              <input
                type="number"
                min="1"
                max={currentItem?.availableStock || 1}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-amber-400 text-xs focus:outline-none focus:border-amber-500 font-bold"
                required
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Tipo de Aplicação / Destino *</label>
              <select
                value={destinationType}
                onChange={(e) => setDestinationType(e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none focus:border-amber-500"
              >
                <option value="cmms_ot">Ordem de Trabalho CMMS (Oficina)</option>
                <option value="frota_direta">Viatura da Frota Direta</option>
                <option value="oficina_geral">Consumo Geral de Oficina</option>
              </select>
            </div>
          </div>

          {destinationType === 'cmms_ot' && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
              <label className="block text-amber-300 font-bold text-xs">
                Vincular à Ordem de Trabalho (OT) Ativa no CMMS *
              </label>
              <select
                value={cmmsWorkOrderId}
                onChange={(e) => setCmmsWorkOrderId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-amber-500/40 text-white text-xs focus:outline-none"
                required
              >
                {maintenances.map((ot) => {
                  const veh = vehicles.find((v) => v.id === ot.vehicleId);
                  return (
                    <option key={ot.id} value={ot.id}>
                      {ot.orderNumber || ot.id} — Camião: {veh?.plate || ot.vehicleId} ({ot.type}: {ot.description.slice(0, 45)}...)
                    </option>
                  );
                })}
              </select>
              <p className="text-[10.5px] text-amber-200/80 font-sans">
                ✓ A peça será adicionada automaticamente à folha de peças da OT e o custo de manutenção será recalculado.
              </p>
            </div>
          )}

          {destinationType === 'frota_direta' && (
            <div>
              <label className="block text-slate-400 mb-1">Selecionar Matrícula da Frota *</label>
              <select
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none focus:border-amber-500"
                required
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.plate}>
                    {v.plate} — {v.model} ({v.type})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="p-3 rounded-lg bg-[#141C27] border border-[#233040] flex items-center justify-between text-xs">
            <span className="text-slate-400">Débito Financeiro no Centro de Custo:</span>
            <strong className="text-sm text-amber-400 font-bold">
              {Math.round(totalCost).toLocaleString('pt-AO')} Kz
            </strong>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Mecânico / Técnico Requisitante *</label>
            <input
              type="text"
              value={registeredBy}
              onChange={(e) => setRegisteredBy(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-slate-300 text-xs focus:outline-none focus:border-amber-500"
              required
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Justificação / Motivo da Intervenção</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Substituição por desgaste detetado no checklist de pré-viagem..."
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-slate-300 text-xs focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#212E40]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-amber-950"
            >
              Confirmar Saída &amp; Debitar no CMMS
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Modal: Ajuste de Inventário Físico
interface ModalAjusteInventarioProps {
  item: WarehouseItem | null;
  currentUser?: NexxusUser | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const ModalAjusteInventario: React.FC<ModalAjusteInventarioProps> = ({
  item,
  currentUser,
  onClose,
  onSuccess,
}) => {
  const [physicalCount, setPhysicalCount] = useState(item?.currentStock ?? 0);
  const [reason, setReason] = useState('Contagem física periódica mensal no corredor.');
  const [registeredBy, setRegisteredBy] = useState(currentUser?.name || 'Mateus Kiala (Auditor de Armazém)');
  const [error, setError] = useState<string | null>(null);

  if (!item) return null;

  const variance = physicalCount - item.currentStock;
  const varianceValueAoa = Math.abs(variance) * item.averageUnitCostAoa;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      warehouseService.registerInventoryAdjustment({
        itemId: item.id,
        physicalCount: Number(physicalCount),
        reason,
        registeredBy,
      });

      onSuccess(
        `Ajuste de inventário registado com sucesso para ${item.sku}! Novo stock: ${physicalCount} ${item.unit}.`
      );
    } catch (err: any) {
      setError(err?.message || 'Falha ao registar ajuste.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-purple-500/40 bg-[#12101E] p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-[#2B2342] pb-3">
          <div className="flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-purple-400" />
            <h3 className="text-base font-bold text-white">Auditoria &amp; Ajuste de Stock</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-300 text-xs font-mono">
            {error}
          </div>
        )}

        <div className="p-3 rounded-xl bg-[#1A162B] border border-[#2E244A] space-y-1">
          <span className="text-[11px] text-purple-300 font-mono font-bold block">{item.sku}</span>
          <strong className="text-white text-xs block font-sans">{item.name}</strong>
          <div className="text-[11px] text-slate-400 font-mono">
            Localização: Corredor {item.location.aisle}, Estante {item.location.shelf}, Bin {item.location.bin}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-mono">
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-[#151224] border border-[#2A2144]">
              <span className="text-slate-400 text-[11px] block">Stock Teórico Sistema:</span>
              <span className="text-lg font-bold text-white block mt-1">
                {item.currentStock} {item.unit}
              </span>
            </div>

            <div>
              <label className="block text-purple-300 font-bold mb-1">Contagem Física Real *</label>
              <input
                type="number"
                min="0"
                value={physicalCount}
                onChange={(e) => setPhysicalCount(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0E0C18] border border-purple-500/50 text-white text-base focus:outline-none focus:border-purple-400 font-bold"
                required
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#181428] border border-[#2A2144] flex items-center justify-between text-xs">
            <span className="text-slate-400">Divergência Apurada:</span>
            <span
              className={`font-bold font-mono ${
                variance === 0 ? 'text-slate-400' : variance > 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {variance > 0 ? `+${variance}` : variance} {item.unit} (
              {Math.round(varianceValueAoa).toLocaleString('pt-AO')} Kz)
            </span>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Justificação do Desvio / Quebra *</label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0E0C18] border border-[#2A2144] text-slate-200 text-xs focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Auditor / Responsável *</label>
            <input
              type="text"
              value={registeredBy}
              onChange={(e) => setRegisteredBy(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0E0C18] border border-[#2A2144] text-slate-300 text-xs focus:outline-none"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#2B2342]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-purple-950"
            >
              Gravar Ajuste no Armazém
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Modal: Novo Artigo SKU
interface ModalNovoArtigoProps {
  suppliers: WarehouseSupplier[];
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const ModalNovoArtigo: React.FC<ModalNovoArtigoProps> = ({ suppliers, onClose, onSuccess }) => {
  const [sku, setSku] = useState(`SKU-${Math.floor(100 + Math.random() * 900)}`);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<WarehouseCategory>('PEÇAS_MOTOR');
  const [oemReference, setOemReference] = useState('');
  const [modelsText, setModelsText] = useState('Volvo FH 500, Scania R 500');
  const [unit, setUnit] = useState<WarehouseItem['unit']>('UN');
  const [aisle, setAisle] = useState('A');
  const [shelf, setShelf] = useState('01');
  const [bin, setBin] = useState('A-01');
  const [currentStock, setCurrentStock] = useState(10);
  const [minStock, setMinStock] = useState(5);
  const [maxStock, setMaxStock] = useState(40);
  const [averageUnitCostAoa, setAverageUnitCostAoa] = useState(45000);
  const [preferredSupplierId, setPreferredSupplierId] = useState(suppliers[0]?.id || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !sku) return;

    const supplier = suppliers.find((s) => s.id === preferredSupplierId);

    warehouseService.addItem({
      sku,
      name,
      category,
      oemReference,
      compatibleModels: modelsText.split(',').map((s) => s.trim()),
      unit,
      location: {
        warehouse: 'Armazém Central Viana',
        aisle,
        shelf,
        bin,
      },
      currentStock: Number(currentStock),
      reservedStock: 0,
      minStock: Number(minStock),
      maxStock: Number(maxStock),
      safetyStock: Math.round(Number(minStock) / 2),
      averageUnitCostAoa: Number(averageUnitCostAoa),
      lastPurchasePriceAoa: Number(averageUnitCostAoa),
      preferredSupplierId,
      preferredSupplierName: supplier?.name,
      barcode: `560${Math.floor(100000000 + Math.random() * 900000000)}`,
    });

    onSuccess(`Artigo "${name}" (${sku}) cadastrado com sucesso no armazém central!`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-emerald-500/40 bg-[#101720] p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#212E40] pb-3">
          <div className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">Cadastrar Novo Artigo / Peça OEM</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-mono">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Código SKU Interno *</label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-emerald-400 text-xs font-bold focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Categoria de Material *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none"
              >
                <option value="PEÇAS_MOTOR">Peças de Motor</option>
                <option value="TRAVAGEM_PNEUMATICA">Pneumática &amp; Travões</option>
                <option value="SUSPENSAO_EIXOS">Suspensão &amp; Eixos</option>
                <option value="FILTROS_LUBRIFICANTES">Filtros &amp; Lubrificantes</option>
                <option value="ELETRICA_SENSORES">Elétrica &amp; Sensores</option>
                <option value="PNEUS_ACESSORIOS">Pneus &amp; Acessórios</option>
                <option value="FERRAMENTAS_EPIS">Ferramentas &amp; EPIs</option>
                <option value="CONSUMIVEIS_DIVERSOS">Consumíveis Gerais</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Designação Completa da Peça *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Válvula Moduladora EBS Eixo Traseiro Knorr-Bremse"
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Referência OEM de Fábrica *</label>
              <input
                type="text"
                value={oemReference}
                onChange={(e) => setOemReference(e.target.value)}
                placeholder="Ex: Knorr K020024 / Wabco 4801040000"
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Unidade de Medida *</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none"
              >
                <option value="UN">Unidade (UN)</option>
                <option value="JG">Jogo (JG)</option>
                <option value="LITRO">Litro (L)</option>
                <option value="CX">Caixa (CX)</option>
                <option value="KG">Quilograma (KG)</option>
                <option value="PAR">Par (PAR)</option>
              </select>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#141C26] border border-[#233042] space-y-2">
            <span className="text-slate-300 font-bold block">Localização Física no Armazém</span>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-slate-400 text-[10px] mb-1">Corredor</label>
                <input
                  type="text"
                  value={aisle}
                  onChange={(e) => setAisle(e.target.value)}
                  className="w-full px-2 py-1.5 rounded bg-[#0E151E] border border-[#233042] text-white text-xs text-center"
                />
              </div>
              <div>
                <label className="block text-slate-400 text-[10px] mb-1">Estante</label>
                <input
                  type="text"
                  value={shelf}
                  onChange={(e) => setShelf(e.target.value)}
                  className="w-full px-2 py-1.5 rounded bg-[#0E151E] border border-[#233042] text-white text-xs text-center"
                />
              </div>
              <div>
                <label className="block text-slate-400 text-[10px] mb-1">Prateleira / Bin</label>
                <input
                  type="text"
                  value={bin}
                  onChange={(e) => setBin(e.target.value)}
                  className="w-full px-2 py-1.5 rounded bg-[#0E151E] border border-[#233042] text-white text-xs text-center"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-slate-400 text-[10.5px] mb-1">Stock Inicial</label>
              <input
                type="number"
                min="0"
                value={currentStock}
                onChange={(e) => setCurrentStock(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded bg-[#0E151E] border border-[#233042] text-white text-xs"
              />
            </div>
            <div>
              <label className="block text-slate-400 text-[10.5px] mb-1">Stock Mínimo</label>
              <input
                type="number"
                min="1"
                value={minStock}
                onChange={(e) => setMinStock(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded bg-[#0E151E] border border-[#233042] text-rose-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-slate-400 text-[10.5px] mb-1">Capacidade Máx.</label>
              <input
                type="number"
                min="2"
                value={maxStock}
                onChange={(e) => setMaxStock(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded bg-[#0E151E] border border-[#233042] text-white text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Custo Médio Unitário (Kz) *</label>
              <input
                type="number"
                min="0"
                step="500"
                value={averageUnitCostAoa}
                onChange={(e) => setAverageUnitCostAoa(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-emerald-400 font-bold text-xs"
                required
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Fornecedor Habitual *</label>
              <select
                value={preferredSupplierId}
                onChange={(e) => setPreferredSupplierId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Camiões / Modelos Compatíveis (separados por vírgula)</label>
            <input
              type="text"
              value={modelsText}
              onChange={(e) => setModelsText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-slate-300 text-xs"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#212E40]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-emerald-950"
            >
              Gravar Artigo no Armazém
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Modal: Novo Fornecedor
interface ModalNovoFornecedorProps {
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const ModalNovoFornecedor: React.FC<ModalNovoFornecedorProps> = ({ onClose, onSuccess }) => {
  const [name, setName] = useState('');
  const [taxId, setTaxId] = useState('540');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('+244 9');
  const [address, setAddress] = useState('Viana, Luanda');
  const [paymentTerms, setPaymentTerms] = useState('30 Dias');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !taxId) return;

    warehouseService.addSupplier({
      name,
      taxId,
      contactEmail,
      contactPhone,
      address,
      paymentTerms,
      suppliedCategories: ['PEÇAS_MOTOR', 'TRAVAGEM_PNEUMATICA', 'FILTROS_LUBRIFICANTES'],
      rating: 5,
    });

    onSuccess(`Fornecedor "${name}" registado com sucesso!`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-emerald-500/40 bg-[#101720] p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-[#212E40] pb-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">Novo Fornecedor de Peças</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-mono">
          <div>
            <label className="block text-slate-400 mb-1">Razão Social / Nome da Empresa *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Cimertex Angola Lda"
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">NIF Angolano *</label>
              <input
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-emerald-400 font-bold text-xs focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Condição de Pagamento</label>
              <select
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none"
              >
                <option value="Pronto Pagamento">Pronto Pagamento</option>
                <option value="15 Dias">15 Dias</option>
                <option value="30 Dias">30 Dias</option>
                <option value="45 Dias">45 Dias</option>
                <option value="60 Dias">60 Dias</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Telefone de Contacto *</label>
            <input
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">E-mail Comercial</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="pecas@fornecedor.co.ao"
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-white text-xs focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Endereço / Armazém</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0E151E] border border-[#233042] text-slate-300 text-xs focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#212E40]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-emerald-950"
            >
              Salvar Fornecedor
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
