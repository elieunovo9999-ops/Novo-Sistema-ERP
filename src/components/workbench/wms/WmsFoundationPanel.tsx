import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Boxes,
  Layers,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Package,
  Plus,
  RefreshCw,
  ArrowRightLeft,
  Calculator,
  Building2,
  Activity,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Flame,
  Wind,
  Droplets,
  Thermometer,
  Lock,
  LogOut,
  MoveRight,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle, logOutFirebase } from '../../../lib/firebase';
import {
  wmsApiClient,
  type WmsFoundationSnapshot,
  type WmsLpnDto,
} from '../../../services/wms/wmsApiClient';
import type {
  CompatibilityRuleType,
  SegregationValidationResult,
} from '../../../services/wms/compatibilityEngine';
import type { UomConversionResult } from '../../../services/wms/uomConverter';
import { formatDateTimeDMY } from '../../../utils/dateUtils';

type FoundationView = 'catalogo' | 'mapa_segregacao' | 'lpns' | 'custos_eventos';

interface WmsFoundationPanelProps {
  showToast?: (msg: string) => void;
}

const STRUCTURE_TYPES = [
  'ESTANTE_PICKING',
  'ESTANTE_SELECTIVA',
  'MEZANINO',
  'CANTILEVER',
  'CHAO',
  'BLOCOS',
  'ARMARIO_SEGURO',
  'ARMARIO_QUIMICOS',
  'ESTANTE_PEQUENOS',
  'ZONA_PALETES',
];

const DEPARTMENT_SCOPES = [
  { id: 'TODOS', label: 'Todas as Áreas' },
  { id: 'OFICINA', label: 'Oficina & Frota' },
  { id: 'ESCRITORIO_RH', label: 'Escritório & RH' },
  { id: 'GRAFICA', label: 'Gráfica & Impressão' },
  { id: 'MANUTENCAO_GERAL', label: 'Manutenção Geral' },
  { id: 'GERAL', label: 'Artigos Gerais' },
];

export const WmsFoundationPanel: React.FC<WmsFoundationPanelProps> = ({
  showToast = (_msg: string) => {},
}) => {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [snapshot, setSnapshot] = useState<WmsFoundationSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<FoundationView>('catalogo');

  // Filtros do catálogo
  const [deptFilter, setDeptFilter] = useState('TODOS');
  const [searchQuery, setSearchQuery] = useState('');

  // Conversor UOM
  const [uomProdId, setUomProdId] = useState<number>(0);
  const [uomQty, setUomQty] = useState<string>('2');
  const [uomFrom, setUomFrom] = useState<string>('');
  const [uomTo, setUomTo] = useState<string>('');
  const [uomResult, setUomResult] = useState<UomConversionResult | null>(null);
  const [uomError, setUomError] = useState<string | null>(null);

  // Validador de Segregação Física
  const [valProdId, setValProdId] = useState<number>(0);
  const [valLocId, setValLocId] = useState<number>(0);
  const [valQty, setValQty] = useState<string>('1');
  const [valUom, setValUom] = useState<string>('');
  const [valStatus, setValStatus] = useState<string>('DISPONIVEL');
  const [valResult, setValResult] = useState<{
    validation: SegregationValidationResult;
    convertedBaseQty: number;
    baseUom: string;
  } | null>(null);
  const [valError, setValError] = useState<string | null>(null);
  const [valLoading, setValLoading] = useState(false);

  // Nova regra de compatibilidade
  const [ruleClassA, setRuleClassA] = useState('QUIMICO_TINTA_SOLVENTE');
  const [ruleClassB, setRuleClassB] = useState('PAPELARIA_ESCRITORIO');
  const [ruleType, setRuleType] = useState<CompatibilityRuleType>('PROHIBITED');
  const [ruleReason, setRuleReason] = useState('');

  // Modais
  const [showNewProductModal, setShowNewProductModal] = useState(false);
  const [showNewCategoryModal, setShowNewCategoryModal] = useState(false);
  const [showNewLocationModal, setShowNewLocationModal] = useState(false);
  const [showNewLpnModal, setShowNewLpnModal] = useState(false);
  const [movingLpn, setMovingLpn] = useState<WmsLpnDto | null>(null);
  const [moveTargetLocId, setMoveTargetLocId] = useState<number>(0);
  const [moveCheckDigit, setMoveCheckDigit] = useState<string>('');
  const [moveError, setMoveError] = useState<string | null>(null);

  // Formulário Novo Artigo Universal
  const [newProd, setNewProd] = useState({
    sku: '',
    name: '',
    categoryId: 0,
    subcategory: 'Geral',
    brand: '',
    baseUom: 'UN',
    altUomCode: 'CAIXA',
    altUomName: 'Caixa',
    altUomFactor: '10',
    unitWeightKg: '1',
    volumeM3: '0.005',
    compatibilityClassCode: 'GERAL_COMPATIVEL',
    rotationPolicy: 'FIFO',
    hazardous: false,
    requiresVentilation: false,
    fragile: false,
    humiditySensitive: false,
    requiresLot: false,
    tracksExpiry: false,
    minShelfLifeDays: '0',
    defaultCostCenterId: 0,
    averageUnitCostAoa: '15000',
  });

  // Formulário Nova Categoria Dinâmica
  const [newCat, setNewCat] = useState({
    code: '',
    name: '',
    departmentScope: 'GERAL',
    description: '',
    defaultRotationPolicy: 'FIFO' as 'FIFO' | 'FEFO',
    defaultCompatibilityClassCode: 'GERAL_COMPATIVEL',
  });

  // Formulário Nova Localização
  const [newLoc, setNewLoc] = useState({
    zoneId: 0,
    code: '',
    name: '',
    structureType: 'ESTANTE_PICKING',
    locationType: 'PICKING',
    aisle: 'A',
    rack: '03',
    module: 'M1',
    level: 'N1',
    position: 'P1',
    maxWeightKg: '800',
    maxVolumeM3: '3.0',
    maxUnits: '500',
    compatibilityClassCode: 'MECANICA_SECA',
    allowsMixedSku: true,
    routeSequence: '120',
  });

  // Formulário Novo LPN (Homogéneo ou Misto)
  const [newLpnType, setNewLpnType] = useState('PALETE');
  const [newLpnLocId, setNewLpnLocId] = useState<number>(0);
  const [newLpnCcId, setNewLpnCcId] = useState<number>(0);
  const [newLpnLines, setNewLpnLines] = useState<
    Array<{ productId: number; qty: string; uomCode: string }>
  >([{ productId: 0, qty: '1', uomCode: 'UN' }]);
  const [lpnSubmitError, setLpnSubmitError] = useState<string | null>(null);

  // Formulário Novo Centro de Custo
  const [newCc, setNewCc] = useState({
    code: '',
    name: '',
    department: 'OFICINA',
    vehiclePlate: '',
    ownerName: '',
  });

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFbUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadFoundation = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await wmsApiClient.getFoundation();
      setSnapshot(data);

      // Inicializar seletores de conveniência na primeira carga
      if (data.products.length > 0) {
        const paper = data.products.find((p) => p.sku.includes('PAPEL')) || data.products[0];
        const ink = data.products.find((p) => p.sku.includes('TINTA')) || data.products[0];
        setUomProdId((prev) => prev || paper.id);
        setUomFrom((prev) => prev || (paper.uoms.find((u) => u.uomCode === 'CAIXA')?.uomCode || paper.baseUom));
        setUomTo((prev) => prev || (paper.uoms.find((u) => u.uomCode === 'RESMA')?.uomCode || paper.baseUom));

        setValProdId((prev) => prev || ink.id);
        setValUom((prev) => prev || ink.baseUom);

        setNewLpnLines((prev) =>
          prev[0]?.productId === 0
            ? [{ productId: data.products[0].id, qty: '1', uomCode: data.products[0].baseUom }]
            : prev
        );
      }

      if (data.locations.length > 0) {
        const escLoc = data.locations.find((l) => l.code.includes('ZESC')) || data.locations[0];
        const mecLoc = data.locations.find((l) => l.code.includes('ZMEC-A-01')) || data.locations[0];
        setValLocId((prev) => prev || escLoc.id);
        setNewLpnLocId((prev) => prev || mecLoc.id);
      }

      if (data.categories.length > 0) {
        setNewProd((prev) => (prev.categoryId ? prev : { ...prev, categoryId: data.categories[0].id }));
      }
      if (data.zones.length > 0) {
        setNewLoc((prev) => (prev.zoneId ? prev : { ...prev, zoneId: data.zones[0].id }));
      }
      if (data.costCenters.length > 0) {
        setNewProd((prev) =>
          prev.defaultCostCenterId ? prev : { ...prev, defaultCostCenterId: data.costCenters[0].id }
        );
        setNewLpnCcId((prev) => prev || data.costCenters[0].id);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Não foi possível sincronizar o motor WMS.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (fbUser) {
      loadFoundation();
    } else {
      setSnapshot(null);
    }
  }, [fbUser, loadFoundation]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
      showToast('Sessão segura WMS activada com sucesso.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Não foi possível concluir a autenticação Google.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOutFirebase();
    setSnapshot(null);
    showToast('Sessão WMS encerrada.');
  };

  // Mapas de lookup
  const categoryMap = useMemo(
    () => new Map((snapshot?.categories || []).map((c) => [c.id, c])),
    [snapshot]
  );
  const zoneMap = useMemo(
    () => new Map((snapshot?.zones || []).map((z) => [z.id, z])),
    [snapshot]
  );
  const locationMap = useMemo(
    () => new Map((snapshot?.locations || []).map((l) => [l.id, l])),
    [snapshot]
  );
  const productMap = useMemo(
    () => new Map((snapshot?.products || []).map((p) => [p.id, p])),
    [snapshot]
  );
  const compatClassMap = useMemo(
    () => new Map((snapshot?.compatibilityClasses || []).map((c) => [c.code, c])),
    [snapshot]
  );
  const costCenterMap = useMemo(
    () => new Map((snapshot?.costCenters || []).map((c) => [c.id, c])),
    [snapshot]
  );

  // Stock total por artigo
  const stockByProduct = useMemo(() => {
    const totals = new Map<number, number>();
    for (const b of snapshot?.balances || []) {
      totals.set(b.productId, (totals.get(b.productId) || 0) + b.physicalQty);
    }
    return totals;
  }, [snapshot]);

  const filteredProducts = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.products.filter((p) => {
      const cat = categoryMap.get(p.categoryId);
      const matchesDept = deptFilter === 'TODOS' || cat?.departmentScope === deptFilter;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.compatibilityClassCode.toLowerCase().includes(q);
      return matchesDept && matchesQuery;
    });
  }, [snapshot, categoryMap, deptFilter, searchQuery]);

  const selectedUomProduct = productMap.get(uomProdId);
  const selectedValProduct = productMap.get(valProdId);

  // Handlers de acções reais
  const handleRunUomConvert = async () => {
    if (!uomProdId) return;
    setUomError(null);
    try {
      const res = await wmsApiClient.convertUom({
        productId: uomProdId,
        qty: Number(uomQty),
        fromUom: uomFrom,
        toUom: uomTo,
      });
      setUomResult(res.conversion);
    } catch (err: any) {
      setUomResult(null);
      setUomError(err?.message || 'Erro na conversão UOM.');
    }
  };

  const handleValidateSegregation = async () => {
    if (!valProdId || !valLocId) return;
    setValLoading(true);
    setValError(null);
    try {
      const res = await wmsApiClient.validateCompatibility({
        productId: valProdId,
        locationId: valLocId,
        qty: Number(valQty) || 1,
        uomCode: valUom || selectedValProduct?.baseUom || 'UN',
        stockStatus: valStatus,
      });
      setValResult(res);
    } catch (err: any) {
      setValResult(null);
      setValError(err?.message || 'Falha ao validar compatibilidade.');
    } finally {
      setValLoading(false);
    }
  };

  const handleSaveCompatibilityRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await wmsApiClient.upsertCompatibilityRule({
        classACode: ruleClassA,
        classBCode: ruleClassB,
        rule: ruleType,
        reason: ruleReason.trim() || `Regra ${ruleType} aplicada à matriz de segregação física.`,
      });
      setRuleReason('');
      showToast('Regra de segregação física actualizada.');
      await loadFoundation();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao guardar regra.');
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const uoms: Array<{ uomCode: string; uomName: string; factorToBase: number }> = [];
      const factor = Number(newProd.altUomFactor);
      if (newProd.altUomCode.trim() && factor > 1 && newProd.altUomCode.toUpperCase() !== newProd.baseUom.toUpperCase()) {
        uoms.push({
          uomCode: newProd.altUomCode.trim().toUpperCase(),
          uomName: newProd.altUomName.trim() || newProd.altUomCode.trim().toUpperCase(),
          factorToBase: factor,
        });
      }
      await wmsApiClient.createProduct({
        sku: newProd.sku,
        name: newProd.name,
        categoryId: newProd.categoryId,
        subcategory: newProd.subcategory,
        brand: newProd.brand,
        baseUom: newProd.baseUom,
        unitWeightKg: Number(newProd.unitWeightKg),
        volumeM3: Number(newProd.volumeM3),
        compatibilityClassCode: newProd.compatibilityClassCode,
        rotationPolicy: newProd.rotationPolicy,
        hazardous: newProd.hazardous,
        requiresVentilation: newProd.requiresVentilation,
        fragile: newProd.fragile,
        humiditySensitive: newProd.humiditySensitive,
        requiresLot: newProd.requiresLot,
        tracksExpiry: newProd.tracksExpiry,
        minShelfLifeDays: Number(newProd.minShelfLifeDays) || 0,
        defaultCostCenterId: newProd.defaultCostCenterId || null,
        averageUnitCostAoa: Number(newProd.averageUnitCostAoa) || 0,
        uoms,
      });
      setShowNewProductModal(false);
      setNewProd((prev) => ({ ...prev, sku: '', name: '', brand: '' }));
      showToast('Artigo universal cadastrado no catálogo WMS.');
      await loadFoundation();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao cadastrar artigo.');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await wmsApiClient.createCategory(newCat);
      setShowNewCategoryModal(false);
      setNewCat({
        code: '',
        name: '',
        departmentScope: 'GERAL',
        description: '',
        defaultRotationPolicy: 'FIFO',
        defaultCompatibilityClassCode: 'GERAL_COMPATIVEL',
      });
      showToast('Nova categoria dinâmica criada.');
      await loadFoundation();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao criar categoria.');
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapshot?.warehouses[0]) return;
    try {
      await wmsApiClient.createLocation({
        warehouseId: snapshot.warehouses[0].id,
        zoneId: newLoc.zoneId,
        code: newLoc.code,
        name: newLoc.name,
        structureType: newLoc.structureType,
        locationType: newLoc.locationType,
        aisle: newLoc.aisle,
        rack: newLoc.rack,
        module: newLoc.module,
        level: newLoc.level,
        position: newLoc.position,
        maxWeightKg: Number(newLoc.maxWeightKg),
        maxVolumeM3: Number(newLoc.maxVolumeM3),
        maxUnits: Number(newLoc.maxUnits),
        compatibilityClassCode: newLoc.compatibilityClassCode || null,
        allowsMixedSku: newLoc.allowsMixedSku,
        routeSequence: Number(newLoc.routeSequence) || 100,
      });
      setShowNewLocationModal(false);
      setNewLoc((prev) => ({ ...prev, code: '', name: '' }));
      showToast('Localização física criada com código de barras e Check-Digit.');
      await loadFoundation();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao criar localização.');
    }
  };

  const handleCreateLpn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLpnSubmitError(null);
    try {
      await wmsApiClient.createLpn({
        lpnType: newLpnType,
        locationId: newLpnLocId,
        costCenterId: newLpnCcId || undefined,
        lines: newLpnLines.map((ln) => ({
          productId: ln.productId,
          qty: Number(ln.qty),
          uomCode: ln.uomCode,
        })),
      });
      setShowNewLpnModal(false);
      showToast('LPN criado com validação de segregação e registado no ledger.');
      await loadFoundation();
    } catch (err: any) {
      setLpnSubmitError(err?.message || 'Criação do LPN bloqueada pelas regras de compatibilidade.');
    }
  };

  const handleMoveLpn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movingLpn || !moveTargetLocId) return;
    setMoveError(null);
    try {
      await wmsApiClient.moveLpn(movingLpn.id, {
        targetLocationId: moveTargetLocId,
        checkDigit: moveCheckDigit.trim(),
      });
      setMovingLpn(null);
      setMoveCheckDigit('');
      showToast(`LPN ${movingLpn.code} movimentado com verificação Poka-Yoke.`);
      await loadFoundation();
    } catch (err: any) {
      setMoveError(err?.message || 'Movimentação bloqueada pelas regras WMS.');
    }
  };

  const handleCreateCostCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await wmsApiClient.createCostCenter({
        code: newCc.code,
        name: newCc.name,
        department: newCc.department,
        vehiclePlate: newCc.vehiclePlate || undefined,
        ownerName: newCc.ownerName || 'Gestão Departamental',
      });
      setNewCc({ code: '', name: '', department: 'OFICINA', vehiclePlate: '', ownerName: '' });
      showToast('Centro de custo departamental registado.');
      await loadFoundation();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao criar centro de custo.');
    }
  };

  // Gate de Autenticação Google para a Fundação WMS
  if (!authReady) {
    return (
      <div className="rounded-2xl border border-[#222E3E] bg-[#101720] p-10 text-center text-slate-400 text-xs font-mono">
        A verificar sessão segura do Armazém WMS...
      </div>
    );
  }

  if (!fbUser) {
    return (
      <div className="rounded-2xl border border-cyan-500/30 bg-[#101720] p-8 shadow-xl max-w-2xl mx-auto text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
          <Lock className="h-7 w-7 text-cyan-400" />
        </div>
        <div className="space-y-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
            Fundação WMS Multicategoria • Acesso Auditado
          </span>
          <h2 className="text-xl font-black text-white">
            Activar Sessão Segura do Motor WMS
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed max-w-lg mx-auto">
            As operações de cadastro universal multicategoria, matriz de segregação física, conversões UOM,
            gestão de LPNs e auditoria de movimentos exigem uma identidade autenticada para rastreabilidade
            integral de cada transacção.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={signingIn}
          className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-950 transition cursor-pointer disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4 stroke-[2.5]" />
          <span>{signingIn ? 'A autenticar...' : 'Iniciar Sessão com Conta Google'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho da Fundação WMS */}
      <div className="rounded-2xl border border-cyan-500/25 bg-[#101720] p-5 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#1E2A38] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Motor WMS Multicategoria
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25">
                {snapshot?.warehouses[0]?.name || 'Armazém Central Viana'}
              </span>
            </div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <Boxes className="h-5 w-5 text-cyan-400" />
              <span>Cadastro Universal, Segregação Física, UOM &amp; LPNs</span>
            </h2>
            <p className="text-xs text-slate-400">
              Plataforma única para Oficina, Escritório/RH, Gráfica, Manutenção Geral e Artigos Gerais com validação em tempo real de incompatibilidades e capacidades físicas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-lg bg-[#141E2B] border border-[#243244] text-slate-300 font-mono text-[11px]">
              {fbUser.email}
            </span>
            <button
              type="button"
              onClick={loadFoundation}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162130] hover:bg-[#1E2C40] border border-[#26364A] text-slate-200 font-semibold transition cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162130] hover:bg-rose-500/15 border border-[#26364A] hover:border-rose-500/30 text-slate-300 hover:text-rose-300 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        {/* KPIs Compactos */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
          <div className="p-3 rounded-xl bg-[#141D29] border border-[#212E3F]">
            <div className="text-[10.5px] text-slate-400">Catálogo Multicategoria</div>
            <div className="text-lg font-bold text-white mt-0.5">
              {snapshot?.products.length ?? 0} SKUs
            </div>
            <div className="text-[10px] text-cyan-400">
              {snapshot?.categories.length ?? 0} categorias activas
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#141D29] border border-[#212E3F]">
            <div className="text-[10.5px] text-slate-400">Arquitectura Física</div>
            <div className="text-lg font-bold text-white mt-0.5">
              {snapshot?.locations.length ?? 0} Posições
            </div>
            <div className="text-[10px] text-emerald-400">
              {snapshot?.zones.length ?? 0} zonas operacionais
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#141D29] border border-[#212E3F]">
            <div className="text-[10.5px] text-slate-400">Regras de Segregação</div>
            <div className="text-lg font-bold text-amber-400 mt-0.5">
              {snapshot?.compatibilityRules.length ?? 0} Pares
            </div>
            <div className="text-[10px] text-slate-400">
              {snapshot?.compatibilityClasses.length ?? 0} classes físicas
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#141D29] border border-[#212E3F]">
            <div className="text-[10.5px] text-slate-400">Unidades Logísticas (LPN)</div>
            <div className="text-lg font-bold text-cyan-300 mt-0.5">
              {snapshot?.lpns.length ?? 0} LPNs
            </div>
            <div className="text-[10px] text-slate-400">
              {snapshot?.lpns.filter((l) => l.isMixed).length ?? 0} mistos ·{' '}
              {snapshot?.costCenters.length ?? 0} centros de custo
            </div>
          </div>
        </div>

        {/* Sub-navegação da Fundação */}
        <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-xs">
          {[
            { id: 'catalogo' as const, label: 'Catálogo Universal & Conversor UOM', icon: Layers },
            { id: 'mapa_segregacao' as const, label: 'Mapa Físico & Segregação', icon: MapPin },
            { id: 'lpns' as const, label: 'LPNs (Homogéneos & Mistos)', icon: Package },
            { id: 'custos_eventos' as const, label: 'Centros de Custo & Eventos', icon: Activity },
          ].map((v) => {
            const Icon = v.icon;
            const active = activeView === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setActiveView(v.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl transition cursor-pointer ${
                  active
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'bg-[#151F2C] border border-[#223042] text-slate-300 hover:text-white hover:bg-[#1A2737]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{v.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading && !snapshot ? (
        <div className="rounded-xl border border-[#212D3C] bg-[#101720] p-10 text-center text-slate-400 text-xs font-mono">
          A carregar catálogo multicategoria, zonas físicas e LPNs...
        </div>
      ) : null}

      {/* =====================================================================
          SUB-VIEW 1: CATÁLOGO UNIVERSAL MULTICATEGORIA & CONVERSOR UOM
          ===================================================================== */}
      {snapshot && activeView === 'catalogo' && (
        <div className="space-y-4">
          {/* Barra de Acções & Filtros */}
          <div className="rounded-xl border border-[#212D3C] bg-[#101720] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Pesquisar SKU, nome, marca, classe de compatibilidade..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0C1219] border border-[#223042] text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {DEPARTMENT_SCOPES.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDeptFilter(d.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono transition cursor-pointer ${
                      deptFilter === d.id
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold'
                        : 'bg-[#141D29] text-slate-400 border border-[#223042] hover:text-white'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowNewCategoryModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#162130] hover:bg-[#1E2C40] border border-[#26364A] text-slate-200 text-xs font-semibold cursor-pointer"
              >
                <Tag className="h-3.5 w-3.5 text-amber-400" />
                <span>+ Categoria</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNewProductModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>+ Novo Artigo Universal</span>
              </button>
            </div>
          </div>

          {/* Conversor de Precisão UOM */}
          <div className="rounded-xl border border-cyan-500/25 bg-[#0F1722] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2 font-mono">
                <Calculator className="h-4 w-4 text-cyan-400" />
                <span>Motor de Conversão de Unidades (Hierarquia UOM)</span>
              </h3>
              <span className="text-[11px] text-slate-400">
                Ex.: 1 Caixa = 10 Resmas = 5.000 Folhas · 1 Tambor = 200 Litros
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5 items-end text-xs">
              <div className="md:col-span-2">
                <label className="block text-[10.5px] text-slate-400 mb-1">Artigo (SKU)</label>
                <select
                  value={uomProdId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setUomProdId(id);
                    const p = productMap.get(id);
                    if (p) {
                      setUomFrom(p.uoms[p.uoms.length - 1]?.uomCode || p.baseUom);
                      setUomTo(p.baseUom);
                    }
                    setUomResult(null);
                    setUomError(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A1017] border border-[#243244] text-slate-100"
                >
                  {snapshot.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10.5px] text-slate-400 mb-1">Quantidade</label>
                <input
                  type="number"
                  step="any"
                  value={uomQty}
                  onChange={(e) => setUomQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A1017] border border-[#243244] text-slate-100 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">De</label>
                  <select
                    value={uomFrom}
                    onChange={(e) => setUomFrom(e.target.value)}
                    className="w-full px-2 py-2 rounded-lg bg-[#0A1017] border border-[#243244] text-slate-100 font-mono"
                  >
                    {(selectedUomProduct?.uoms || []).map((u) => (
                      <option key={u.id} value={u.uomCode}>
                        {u.uomCode}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Para</label>
                  <select
                    value={uomTo}
                    onChange={(e) => setUomTo(e.target.value)}
                    className="w-full px-2 py-2 rounded-lg bg-[#0A1017] border border-[#243244] text-slate-100 font-mono"
                  >
                    {(selectedUomProduct?.uoms || []).map((u) => (
                      <option key={u.id} value={u.uomCode}>
                        {u.uomCode}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRunUomConvert}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>Converter</span>
              </button>
            </div>

            {uomResult && (
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs font-mono text-emerald-300 flex flex-wrap items-center justify-between gap-2">
                <span>
                  {uomResult.inputQty} <strong>{uomResult.fromUom}</strong> ={' '}
                  <strong className="text-white text-sm">
                    {uomResult.outputQty.toLocaleString('pt-AO')} {uomResult.toUom}
                  </strong>
                </span>
                <span className="text-slate-300">
                  Equivalente na Unidade Base: <strong>{uomResult.baseQty.toLocaleString('pt-AO')} {uomResult.baseUom}</strong>
                </span>
              </div>
            )}
            {uomError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {uomError}
              </div>
            )}
          </div>

          {/* Tabela Universal de Artigos */}
          <div className="rounded-xl border border-[#212D3C] bg-[#101720] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#141D29] text-slate-400 font-mono border-b border-[#212D3C]">
                  <tr>
                    <th className="py-3 px-4">SKU / Artigo</th>
                    <th className="py-3 px-3">Área &amp; Categoria</th>
                    <th className="py-3 px-3">Classe Física &amp; Regras</th>
                    <th className="py-3 px-3">Hierarquia UOM</th>
                    <th className="py-3 px-3 text-center">Rotação</th>
                    <th className="py-3 px-3 text-right">Stock Base</th>
                    <th className="py-3 px-4 text-right">Custo Médio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C2634] text-slate-300">
                  {filteredProducts.map((p) => {
                    const cat = categoryMap.get(p.categoryId);
                    const cls = compatClassMap.get(p.compatibilityClassCode);
                    const stockQty = stockByProduct.get(p.id) || 0;
                    return (
                      <tr key={p.id} className="hover:bg-[#151F2C] transition">
                        <td className="py-3 px-4">
                          <div className="font-bold text-white">{p.name}</div>
                          <div className="text-[11px] font-mono text-cyan-400 mt-0.5">
                            {p.sku} <span className="text-slate-500">· {p.brand || p.subcategory}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-200">{cat?.name || '—'}</div>
                          <span className="text-[10px] font-mono text-slate-400">
                            {cat?.departmentScope}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] px-2 py-0.5 rounded bg-[#182332] border border-[#27364B]">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: cls?.colorHex || '#06B6D4' }}
                            />
                            <span>{p.compatibilityClassCode}</span>
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {p.hazardous && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[9.5px] font-mono">
                                <Flame className="h-2.5 w-2.5" /> Hazmat
                              </span>
                            )}
                            {p.requiresVentilation && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[9.5px] font-mono">
                                <Wind className="h-2.5 w-2.5" /> Ventilação
                              </span>
                            )}
                            {p.humiditySensitive && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[9.5px] font-mono">
                                <Droplets className="h-2.5 w-2.5" /> Seco
                              </span>
                            )}
                            {p.fragile && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 text-[9.5px] font-mono">
                                Frágil
                              </span>
                            )}
                            {p.tracksExpiry && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9.5px] font-mono">
                                Validade ≥{p.minShelfLifeDays}d
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-[10.5px]">
                          <div className="flex flex-wrap gap-1">
                            {p.uoms.map((u) => (
                              <span
                                key={u.id}
                                className="px-1.5 py-0.5 rounded bg-[#15202E] border border-[#243448] text-slate-300"
                              >
                                {u.uomCode}
                                {u.factorToBase !== 1 ? ` (×${u.factorToBase})` : ' (Base)'}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-mono">
                          <span
                            className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${
                              p.rotationPolicy === 'FEFO'
                                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                : 'bg-slate-800 text-slate-300 border border-slate-700'
                            }`}
                          >
                            {p.rotationPolicy}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-white">
                          {stockQty.toLocaleString('pt-AO')} {p.baseUom}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-400">
                          {Math.round(p.averageUnitCostAoa).toLocaleString('pt-AO')} Kz
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 2: ARQUITECTURA FÍSICA & MATRIZ DE SEGREGAÇÃO
          ===================================================================== */}
      {snapshot && activeView === 'mapa_segregacao' && (
        <div className="space-y-5">
          {/* Simulador / Validador Real de Segregação Física */}
          <div className="rounded-xl border border-amber-500/30 bg-[#14171D] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2 font-mono">
                  <ShieldAlert className="h-4 w-4 text-amber-400" />
                  <span>Validador em Tempo Real de Segregação Física &amp; Capacidade</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Teste qualquer combinação Artigo × Localização (ex.: tentar armazenar Tinta Gráfica na zona de Escritório/RH).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewLocationModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>+ Nova Localização</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end text-xs">
              <div className="md:col-span-2">
                <label className="block text-[10.5px] text-slate-400 mb-1">Artigo (SKU)</label>
                <select
                  value={valProdId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setValProdId(id);
                    const p = productMap.get(id);
                    if (p) setValUom(p.baseUom);
                    setValResult(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#263547] text-slate-100"
                >
                  {snapshot.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} ({p.compatibilityClassCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-[10.5px] text-slate-400 mb-1">Localização Alvo</label>
                <select
                  value={valLocId}
                  onChange={(e) => {
                    setValLocId(Number(e.target.value));
                    setValResult(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#263547] text-slate-100 font-mono"
                >
                  {snapshot.locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.name} [{l.status}]
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Qtd</label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={valQty}
                    onChange={(e) => setValQty(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#263547] text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Estado</label>
                  <select
                    value={valStatus}
                    onChange={(e) => setValStatus(e.target.value)}
                    className="w-full px-2 py-2 rounded-lg bg-[#0B1017] border border-[#263547] text-slate-100 font-mono"
                  >
                    <option value="DISPONIVEL">DISPONÍVEL</option>
                    <option value="QUARENTENA">QUARENTENA</option>
                    <option value="BLOQUEADO">BLOQUEADO</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={handleValidateSegregation}
                disabled={valLoading}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{valLoading ? 'A validar...' : 'Validar'}</span>
              </button>
            </div>

            {valError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                {valError}
              </div>
            )}

            {valResult && (
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                  valResult.validation.allowed
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                    : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="flex items-center gap-2">
                    {valResult.validation.allowed ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ARMAZENAGEM AUTORIZADA PELO MOTOR DE SEGREGAÇÃO
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4 text-rose-400" />
                        ARMAZENAGEM BLOQUEADA — INCOMPATIBILIDADE DETECTADA
                      </>
                    )}
                  </span>
                  <span className="font-mono text-[11px]">
                    Ocupação Projectada: {valResult.validation.projectedOccupancy.weightPct}% peso ·{' '}
                    {valResult.validation.projectedOccupancy.volumePct}% vol.
                  </span>
                </div>

                {valResult.validation.violations.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-rose-300">
                    {valResult.validation.violations.map((v, idx) => (
                      <li key={idx}>{v}</li>
                    ))}
                  </ul>
                )}
                {valResult.validation.warnings.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-amber-300">
                    {valResult.validation.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Zonas do Armazém */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {snapshot.zones.map((z) => {
              const locCount = snapshot.locations.filter((l) => l.zoneId === z.id).length;
              return (
                <div
                  key={z.id}
                  className="p-3.5 rounded-xl border border-[#212D3C] bg-[#101720] space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-cyan-400 text-xs">{z.code}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#172230] text-slate-300 border border-[#263547]">
                      {z.zoneType} · {locCount} pos.
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-white">{z.name}</div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                    {z.hazmatApproved && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300">
                        <Flame className="h-3 w-3" /> Hazmat
                      </span>
                    )}
                    {z.ventilationRequired && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                        <Wind className="h-3 w-3" /> Ventilada
                      </span>
                    )}
                    {z.humidityControlled && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">
                        <Droplets className="h-3 w-3" /> Humidade Ctrl
                      </span>
                    )}
                    {z.temperatureControlled && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                        <Thermometer className="h-3 w-3" /> Temp. Ctrl
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                      Seg.: {z.securityLevel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tabela de Localizações Hierárquicas */}
          <div className="rounded-xl border border-[#212D3C] bg-[#101720] overflow-hidden">
            <div className="p-4 border-b border-[#1E2938] flex items-center justify-between">
              <h3 className="text-xs font-bold text-white uppercase font-mono">
                Mapa Hierárquico de Localizações &amp; Ocupação Física ({snapshot.locations.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#141D29] text-slate-400 border-b border-[#212D3C]">
                  <tr>
                    <th className="py-2.5 px-4">Código / Etiqueta</th>
                    <th className="py-2.5 px-3">Zona &amp; Estrutura</th>
                    <th className="py-2.5 px-3">Classe Dedicada</th>
                    <th className="py-2.5 px-3 text-center">Check-Digit</th>
                    <th className="py-2.5 px-3">Ocupação Peso / Vol.</th>
                    <th className="py-2.5 px-3 text-center">Rota</th>
                    <th className="py-2.5 px-4 text-center">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C2634] text-slate-300">
                  {snapshot.locations.map((loc) => {
                    const zone = zoneMap.get(loc.zoneId);
                    const weightPct =
                      loc.maxWeightKg > 0
                        ? Math.min(100, Math.round((loc.currentWeightKg / loc.maxWeightKg) * 100))
                        : 0;
                    return (
                      <tr key={loc.id} className="hover:bg-[#151F2C]">
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-cyan-300">{loc.code}</div>
                          <div className="text-[10.5px] font-sans text-slate-400">{loc.name}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-white">{zone?.code || '—'}</div>
                          <div className="text-[10px] text-slate-400">{loc.structureType}</div>
                        </td>
                        <td className="py-2.5 px-3 text-[10.5px]">
                          {loc.compatibilityClassCode || (
                            <span className="text-slate-500">Multiuso (Doca/Staging)</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                            CD-{loc.checkDigit}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>
                              {loc.currentWeightKg.toFixed(1)} / {loc.maxWeightKg} kg
                            </span>
                            <span>{weightPct}%</span>
                          </div>
                          <div className="w-32 h-1.5 bg-slate-800 rounded-full mt-1 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                weightPct > 85 ? 'bg-rose-500' : weightPct > 50 ? 'bg-amber-400' : 'bg-cyan-400'
                              }`}
                              style={{ width: `${Math.max(weightPct > 0 ? 4 : 0, weightPct)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-400">#{loc.routeSequence}</td>
                        <td className="py-2.5 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              loc.status === 'ATIVA'
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                            }`}
                          >
                            {loc.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Matriz Configurável de Compatibilidade */}
          <div className="rounded-xl border border-[#212D3C] bg-[#101720] p-4 space-y-4">
            <h3 className="text-xs font-bold text-white uppercase font-mono">
              Matriz Configurável de Segregação Física ({snapshot.compatibilityRules.length} Regras)
            </h3>

            <form
              onSubmit={handleSaveCompatibilityRule}
              className="grid grid-cols-1 md:grid-cols-5 gap-2.5 items-end text-xs p-3 rounded-xl bg-[#141D29] border border-[#223042]"
            >
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Classe A</label>
                <select
                  value={ruleClassA}
                  onChange={(e) => setRuleClassA(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#263547] text-slate-100 font-mono"
                >
                  {snapshot.compatibilityClasses.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Classe B</label>
                <select
                  value={ruleClassB}
                  onChange={(e) => setRuleClassB(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#263547] text-slate-100 font-mono"
                >
                  {snapshot.compatibilityClasses.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Regra</label>
                <select
                  value={ruleType}
                  onChange={(e) => setRuleType(e.target.value as CompatibilityRuleType)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#263547] text-slate-100 font-mono"
                >
                  <option value="PROHIBITED">PROIBIDO (Bloqueio Total)</option>
                  <option value="SEPARATED_ZONE">ZONA SEPARADA</option>
                  <option value="ALLOWED">PERMITIDO</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Justificativa Técnica</label>
                <input
                  type="text"
                  value={ruleReason}
                  onChange={(e) => setRuleReason(e.target.value)}
                  placeholder="Motivo operacional/segurança..."
                  className="w-full px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#263547] text-slate-100"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer"
              >
                Guardar Regra
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {snapshot.compatibilityRules.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-lg bg-[#141C27] border border-[#212E3F] flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="text-white font-bold">
                      {r.classACode} × {r.classBCode}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        r.rule === 'PROHIBITED'
                          ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          : r.rule === 'SEPARATED_ZONE'
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {r.rule === 'PROHIBITED'
                        ? 'PROIBIDO'
                        : r.rule === 'SEPARATED_ZONE'
                        ? 'ZONA SEPARADA'
                        : 'PERMITIDO'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">{r.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 3: GESTÃO DE LPNs (HOMOGÉNEOS & MISTOS) E MOVIMENTAÇÃO
          ===================================================================== */}
      {snapshot && activeView === 'lpns' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#212D3C] bg-[#101720] p-4">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Package className="h-4 w-4 text-cyan-400" />
                <span>Unidades Logísticas LPN (Paletes, Caixas &amp; Contentores)</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Rastreie LPNs homogéneos ou mistos (vários SKUs compatíveis) e movimente-os com validação Poka-Yoke e controlo automático de segregação.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setLpnSubmitError(null);
                setShowNewLpnModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>+ Criar LPN (Homogéneo / Misto)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {snapshot.lpns.map((lpn) => {
              const loc = lpn.locationId ? locationMap.get(lpn.locationId) : null;
              const cc = lpn.costCenterId ? costCenterMap.get(lpn.costCenterId) : null;
              return (
                <div
                  key={lpn.id}
                  className="rounded-xl border border-[#223042] bg-[#101720] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-[#1E2A38] pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-cyan-300 text-sm">
                          {lpn.code}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#172230] text-slate-300 border border-[#26364A]">
                          {lpn.lpnType}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                            lpn.isMixed
                              ? 'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          {lpn.isMixed ? 'LPN MISTO' : 'HOMOGÉNEO'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 font-mono">
                        Posição:{' '}
                        <strong className="text-amber-300">{loc?.code || 'Sem Posição'}</strong>
                        {loc ? ` (CD-${loc.checkDigit})` : ''}
                      </div>
                      {cc && (
                        <div className="text-[11px] text-slate-400">
                          Centro de Custo: <span className="text-slate-200">{cc.code} — {cc.name}</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setMovingLpn(lpn);
                        setMoveError(null);
                        setMoveCheckDigit('');
                        const otherLoc = snapshot.locations.find((l) => l.id !== lpn.locationId);
                        setMoveTargetLocId(otherLoc?.id || 0);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162333] hover:bg-cyan-500/20 border border-[#293B52] hover:border-cyan-500/40 text-cyan-300 font-bold text-xs cursor-pointer"
                    >
                      <MoveRight className="h-3.5 w-3.5" />
                      <span>Mover LPN</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {lpn.contents.map((line) => {
                      const prod = productMap.get(line.productId);
                      return (
                        <div
                          key={line.id}
                          className="p-2.5 rounded-lg bg-[#141D29] border border-[#202C3D] flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-white">
                              {prod?.name || `SKU #${line.productId}`}
                            </div>
                            <div className="text-[10.5px] font-mono text-slate-400">
                              {prod?.sku} · Classe: {prod?.compatibilityClassCode} · Estado: {line.stockStatus}
                            </div>
                          </div>
                          <div className="text-right font-mono font-bold text-cyan-300 whitespace-nowrap">
                            {line.quantityBase.toLocaleString('pt-AO')} {prod?.baseUom || 'UN'}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between text-[10.5px] font-mono text-slate-400 pt-1">
                    <span>
                      Peso: <strong className="text-slate-200">{lpn.totalWeightKg.toFixed(1)} kg</strong> · Vol.:{' '}
                      <strong className="text-slate-200">{lpn.totalVolumeM3.toFixed(3)} m³</strong>
                    </span>
                    <span>Criado por {lpn.createdBy}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 4: CENTROS DE CUSTO & EVENTOS DE DOMÍNIO (OUTBOX)
          ===================================================================== */}
      {snapshot && activeView === 'custos_eventos' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Centros de Custo */}
          <div className="rounded-xl border border-[#212D3C] bg-[#101720] p-4 space-y-4">
            <h3 className="text-xs font-bold text-white uppercase font-mono flex items-center gap-2">
              <Building2 className="h-4 w-4 text-cyan-400" />
              <span>Centros de Custo Multi-Departamento ({snapshot.costCenters.length})</span>
            </h3>

            <form onSubmit={handleCreateCostCenter} className="grid grid-cols-2 gap-2 text-xs p-3 rounded-xl bg-[#141D29] border border-[#223042]">
              <input
                type="text"
                required
                placeholder="Código (ex: CC-LOG-LOBITO)"
                value={newCc.code}
                onChange={(e) => setNewCc({ ...newCc, code: e.target.value })}
                className="px-2.5 py-1.5 rounded-lg bg-[#0B1017] border border-[#263547] text-slate-100 font-mono"
              />
              <input
                type="text"
                required
                placeholder="Designação do Centro de Custo"
                value={newCc.name}
                onChange={(e) => setNewCc({ ...newCc, name: e.target.value })}
                className="px-2.5 py-1.5 rounded-lg bg-[#0B1017] border border-[#263547] text-slate-100"
              />
              <select
                value={newCc.department}
                onChange={(e) => setNewCc({ ...newCc, department: e.target.value })}
                className="px-2.5 py-1.5 rounded-lg bg-[#0B1017] border border-[#263547] text-slate-100 font-mono"
              >
                <option value="OFICINA">OFICINA</option>
                <option value="FROTA">FROTA</option>
                <option value="RH">RH</option>
                <option value="ADMINISTRACAO">ADMINISTRAÇÃO</option>
                <option value="GRAFICA">GRÁFICA</option>
                <option value="MANUTENCAO_GERAL">MANUTENÇÃO GERAL</option>
                <option value="APROVISIONAMENTO">APROVISIONAMENTO</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer"
              >
                + Registar Centro de Custo
              </button>
            </form>

            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {snapshot.costCenters.map((cc) => (
                <div
                  key={cc.id}
                  className="p-3 rounded-lg bg-[#141D29] border border-[#202C3D] flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-white">{cc.name}</div>
                    <div className="text-[10.5px] font-mono text-cyan-400">
                      {cc.code} · {cc.department}
                      {cc.vehiclePlate ? ` · Viatura ${cc.vehiclePlate}` : ''}
                    </div>
                  </div>
                  <span className="text-[10.5px] text-slate-400">{cc.ownerName}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Eventos de Domínio & Outbox */}
          <div className="rounded-xl border border-[#212D3C] bg-[#101720] p-4 space-y-3">
            <h3 className="text-xs font-bold text-white uppercase font-mono flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              <span>Eventos de Domínio WMS (Outbox Transaccional)</span>
            </h3>

            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {snapshot.domainEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-lg bg-[#141D29] border border-[#202C3D] space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-bold text-emerald-400">{ev.eventType}</span>
                    <span className="text-slate-500">{formatDateTimeDMY(ev.createdAt)}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-300">
                    {ev.aggregateType}: <strong>{ev.aggregateId}</strong> · Por: {ev.actorName}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 truncate">
                    {ev.payloadJson}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: NOVO ARTIGO UNIVERSAL MULTICATEGORIA
          ===================================================================== */}
      {showNewProductModal && snapshot && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateProduct}
            className="w-full max-w-2xl rounded-2xl border border-[#26364A] bg-[#101720] p-5 space-y-4 max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#1E2A38] pb-3">
              <h3 className="text-sm font-bold text-white">Novo Artigo Universal Multicategoria (SKU)</h3>
              <button type="button" onClick={() => setShowNewProductModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">SKU *</label>
                <input
                  required
                  value={newProd.sku}
                  onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })}
                  placeholder="EX: GRF-TINTA-MAG-5L"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Nome do Artigo *</label>
                <input
                  required
                  value={newProd.name}
                  onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                  placeholder="Designação completa"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Categoria *</label>
                <select
                  value={newProd.categoryId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    const c = categoryMap.get(id);
                    setNewProd({
                      ...newProd,
                      categoryId: id,
                      compatibilityClassCode: c?.defaultCompatibilityClassCode || newProd.compatibilityClassCode,
                      rotationPolicy: c?.defaultRotationPolicy || newProd.rotationPolicy,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white"
                >
                  {snapshot.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Classe de Compatibilidade *</label>
                <select
                  value={newProd.compatibilityClassCode}
                  onChange={(e) => setNewProd({ ...newProd, compatibilityClassCode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                >
                  {snapshot.compatibilityClasses.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Unidade Base (UOM)</label>
                <input
                  value={newProd.baseUom}
                  onChange={(e) => setNewProd({ ...newProd, baseUom: e.target.value })}
                  placeholder="UN, LITRO, FOLHA, METRO"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">UOM Embalagem</label>
                  <input
                    value={newProd.altUomCode}
                    onChange={(e) => setNewProd({ ...newProd, altUomCode: e.target.value })}
                    placeholder="CAIXA"
                    className="w-full px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Factor p/ Base</label>
                  <input
                    type="number"
                    min="1"
                    value={newProd.altUomFactor}
                    onChange={(e) => setNewProd({ ...newProd, altUomFactor: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Peso Unitário (kg)</label>
                <input
                  type="number"
                  step="any"
                  value={newProd.unitWeightKg}
                  onChange={(e) => setNewProd({ ...newProd, unitWeightKg: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Custo Médio Unitário (Kz)</label>
                <input
                  type="number"
                  value={newProd.averageUnitCostAoa}
                  onChange={(e) => setNewProd({ ...newProd, averageUnitCostAoa: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 p-3 rounded-xl bg-[#141D29] border border-[#223042]">
              {[
                { key: 'hazardous', label: 'Perigoso / Hazmat' },
                { key: 'requiresVentilation', label: 'Exige Ventilação' },
                { key: 'fragile', label: 'Frágil' },
                { key: 'humiditySensitive', label: 'Sensível à Humidade' },
                { key: 'requiresLot', label: 'Exige Lote' },
                { key: 'tracksExpiry', label: 'Controla Validade (FEFO)' },
              ].map((flag) => (
                <label key={flag.key} className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={(newProd as any)[flag.key]}
                    onChange={(e) =>
                      setNewProd((prev) => ({
                        ...prev,
                        [flag.key]: e.target.checked,
                        rotationPolicy:
                          flag.key === 'tracksExpiry' && e.target.checked ? 'FEFO' : prev.rotationPolicy,
                      }))
                    }
                  />
                  <span>{flag.label}</span>
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewProductModal(false)}
                className="px-4 py-2 rounded-lg bg-[#162130] text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer"
              >
                Guardar Artigo Universal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: NOVA CATEGORIA DINÂMICA
          ===================================================================== */}
      {showNewCategoryModal && snapshot && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCategory}
            className="w-full max-w-md rounded-2xl border border-[#26364A] bg-[#101720] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#1E2A38] pb-2.5">
              <h3 className="text-sm font-bold text-white">Nova Categoria Dinâmica</h3>
              <button type="button" onClick={() => setShowNewCategoryModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              placeholder="Código (ex: INFORMATICA_TI)"
              value={newCat.code}
              onChange={(e) => setNewCat({ ...newCat, code: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
            />
            <input
              required
              placeholder="Nome da Categoria"
              value={newCat.name}
              onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white"
            />
            <select
              value={newCat.departmentScope}
              onChange={(e) => setNewCat({ ...newCat, departmentScope: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
            >
              {DEPARTMENT_SCOPES.filter((d) => d.id !== 'TODOS').map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
            <select
              value={newCat.defaultCompatibilityClassCode}
              onChange={(e) => setNewCat({ ...newCat, defaultCompatibilityClassCode: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
            >
              {snapshot.compatibilityClasses.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewCategoryModal(false)} className="px-3 py-2 rounded-lg bg-[#162130] text-slate-300 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 font-bold cursor-pointer">
                Criar Categoria
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: NOVA LOCALIZAÇÃO FÍSICA HIERÁRQUICA
          ===================================================================== */}
      {showNewLocationModal && snapshot && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateLocation}
            className="w-full max-w-lg rounded-2xl border border-[#26364A] bg-[#101720] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#1E2A38] pb-2.5">
              <h3 className="text-sm font-bold text-white">Nova Localização Física Hierárquica</h3>
              <button type="button" onClick={() => setShowNewLocationModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={newLoc.zoneId}
                onChange={(e) => setNewLoc({ ...newLoc, zoneId: Number(e.target.value) })}
                className="col-span-2 px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white"
              >
                {snapshot.zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.code} — {z.name}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Código (ex: VNA-ZMEC-A-03-M1-N1-P1)"
                value={newLoc.code}
                onChange={(e) => setNewLoc({ ...newLoc, code: e.target.value })}
                className="px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
              />
              <input
                required
                placeholder="Descrição da posição"
                value={newLoc.name}
                onChange={(e) => setNewLoc({ ...newLoc, name: e.target.value })}
                className="px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white"
              />
              <select
                value={newLoc.structureType}
                onChange={(e) => setNewLoc({ ...newLoc, structureType: e.target.value })}
                className="px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
              >
                {STRUCTURE_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <select
                value={newLoc.compatibilityClassCode}
                onChange={(e) => setNewLoc({ ...newLoc, compatibilityClassCode: e.target.value })}
                className="px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
              >
                <option value="">Sem restrição de classe</option>
                {snapshot.compatibilityClasses.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
              <input
                type="number"
                placeholder="Peso Máx (kg)"
                value={newLoc.maxWeightKg}
                onChange={(e) => setNewLoc({ ...newLoc, maxWeightKg: e.target.value })}
                className="px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
              />
              <input
                type="number"
                step="0.1"
                placeholder="Volume Máx (m³)"
                value={newLoc.maxVolumeM3}
                onChange={(e) => setNewLoc({ ...newLoc, maxVolumeM3: e.target.value })}
                className="px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewLocationModal(false)} className="px-3 py-2 rounded-lg bg-[#162130] text-slate-300 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 font-bold cursor-pointer">
                Criar Localização
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: CRIAR LPN (HOMOGÉNEO OU MISTO)
          ===================================================================== */}
      {showNewLpnModal && snapshot && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateLpn}
            className="w-full max-w-2xl rounded-2xl border border-[#26364A] bg-[#101720] p-5 space-y-4 max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#1E2A38] pb-3">
              <h3 className="text-sm font-bold text-white">Criar Unidade Logística (LPN Homogéneo ou Misto)</h3>
              <button type="button" onClick={() => setShowNewLpnModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-slate-400 mb-1">Tipo de LPN</label>
                <select
                  value={newLpnType}
                  onChange={(e) => setNewLpnType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                >
                  <option value="PALETE">PALETE</option>
                  <option value="CAIXA">CAIXA</option>
                  <option value="CONTENTOR">CONTENTOR</option>
                  <option value="TOTE">TOTE</option>
                  <option value="TAMBOR">TAMBOR</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Localização de Destino</label>
                <select
                  value={newLpnLocId}
                  onChange={(e) => setNewLpnLocId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                >
                  {snapshot.locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} ({l.compatibilityClassCode || 'Livre'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Centro de Custo</label>
                <select
                  value={newLpnCcId}
                  onChange={(e) => setNewLpnCcId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white"
                >
                  {snapshot.costCenters.map((cc) => (
                    <option key={cc.id} value={cc.id}>
                      {cc.code} — {cc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-300">Conteúdo do LPN (adicione 2+ SKUs para LPN Misto)</span>
                <button
                  type="button"
                  onClick={() => {
                    const first = snapshot.products[0];
                    if (first) {
                      setNewLpnLines((prev) => [
                        ...prev,
                        { productId: first.id, qty: '1', uomCode: first.baseUom },
                      ]);
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-[#162333] hover:bg-[#1E3046] text-cyan-300 font-bold cursor-pointer"
                >
                  + Adicionar SKU
                </button>
              </div>

              {newLpnLines.map((ln, idx) => {
                const p = productMap.get(ln.productId);
                return (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={ln.productId}
                      onChange={(e) => {
                        const pid = Number(e.target.value);
                        const prod = productMap.get(pid);
                        setNewLpnLines((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, productId: pid, uomCode: prod?.baseUom || 'UN' } : item
                          )
                        );
                      }}
                      className="col-span-6 px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white"
                    >
                      {snapshot.products.map((prod) => (
                        <option key={prod.id} value={prod.id}>
                          {prod.sku} — {prod.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={ln.qty}
                      onChange={(e) =>
                        setNewLpnLines((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, qty: e.target.value } : item))
                        )
                      }
                      className="col-span-2 px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                    />
                    <select
                      value={ln.uomCode}
                      onChange={(e) =>
                        setNewLpnLines((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, uomCode: e.target.value } : item))
                        )
                      }
                      className="col-span-3 px-2 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                    >
                      {(p?.uoms || []).map((u) => (
                        <option key={u.id} value={u.uomCode}>
                          {u.uomCode}
                        </option>
                      ))}
                    </select>
                    {newLpnLines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setNewLpnLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {lpnSubmitError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-300">
                {lpnSubmitError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewLpnModal(false)} className="px-4 py-2 rounded-lg bg-[#162130] text-slate-300 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer">
                Validar &amp; Criar LPN
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: MOVER LPN (VALIDAÇÃO POKA-YOKE + SEGREGAÇÃO)
          ===================================================================== */}
      {movingLpn && snapshot && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleMoveLpn}
            className="w-full max-w-md rounded-2xl border border-[#26364A] bg-[#101720] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#1E2A38] pb-3">
              <h3 className="text-sm font-bold text-white">Mover LPN {movingLpn.code}</h3>
              <button type="button" onClick={() => setMovingLpn(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-slate-400 mb-1">Localização de Destino</label>
                <select
                  value={moveTargetLocId}
                  onChange={(e) => {
                    setMoveTargetLocId(Number(e.target.value));
                    setMoveError(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                >
                  {snapshot.locations
                    .filter((l) => l.id !== movingLpn.locationId)
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} (CD-{l.checkDigit}) [{l.status}]
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  Dígito de Verificação Poka-Yoke da Posição Alvo (ex:{' '}
                  {locationMap.get(moveTargetLocId)?.checkDigit || '--'})
                </label>
                <input
                  required
                  placeholder="Digite os 2 dígitos do Check-Digit"
                  value={moveCheckDigit}
                  onChange={(e) => setMoveCheckDigit(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                />
              </div>
            </div>

            {moveError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-300">
                {moveError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMovingLpn(null)} className="px-4 py-2 rounded-lg bg-[#162130] text-slate-300 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer">
                Confirmar Transferência
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
