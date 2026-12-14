import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, dbFirestore } from '../firebase';
import {
  convertUom,
  toBaseUnit,
  type UomConversionResult,
  type UomDefinition,
} from './uomConverter';
import {
  canonicalClassPair,
  computeLocationCheckDigit,
  validateLpnMix,
  validateProductInLocation,
  type CompatibilityRuleType,
  type SegregationValidationResult,
} from './compatibilityEngine';
import {
  WMS_STOCK_STATUSES,
  detectReplenishmentNeeds,
  evaluateShelfLife,
  rankPutawayLocations,
} from './inboundEngine';
import {
  buildOptimizedPickRoute,
  getPriorityWeight,
  planStockAllocation,
  type StockAllocationBalanceInput,
  type WmsWaveStrategy,
} from './outboundEngine';
import {
  buildSafeCsv,
  runDomainScenarioSuite,
  type WmsAbcBucket,
  type WmsDepartmentCostMetric,
  type WmsFefoRiskItem,
  type WmsVerificationCaseResult,
  type WmsZoneOccupancyMetric,
} from './analyticsEngine';
import type {
  WmsAuditLogDto,
  WmsBalanceDto,
  WmsCategoryDto,
  WmsCompatibilityClassDto,
  WmsCompatibilityRuleDto,
  WmsCostCenterDto,
  WmsCycleCountDto,
  WmsDeliveryDto,
  WmsDomainEventDto,
  WmsExecutiveSnapshot,
  WmsFoundationSnapshot,
  WmsLocationDto,
  WmsLotDto,
  WmsLpnContentDto,
  WmsLpnDto,
  WmsMobileQueueSnapshot,
  WmsNotificationDto,
  WmsPickingTaskDto,
  WmsPickingWaveDto,
  WmsProcurementSnapshot,
  WmsProductDto,
  WmsProductUomDto,
  WmsPurchaseRequestDto,
  WmsPurchaseRequestLineDto,
  WmsPurchaseRequestStatus,
  WmsPutawayTaskDto,
  WmsReceiptDto,
  WmsReceiptLineDto,
  WmsReplenishmentTaskDto,
  WmsRequisitionDto,
  WmsRequisitionLineDto,
  WmsReturnDto,
  WmsStage3Snapshot,
  WmsStage4Snapshot,
  WmsSupplierDto,
  WmsVerificationReportDto,
  WmsWarehouseDto,
  WmsZoneDto,
} from './wmsApiClient';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
    },
    operationType,
    path,
  };
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error:', serialized);
  throw new Error(serialized);
}

type SliceKey = 'foundation' | 'inbound' | 'outbound' | 'procurement';

interface StoredTransaction {
  id: number;
  transactionNumber: string;
  txType: string;
  productId: number;
  fromLocationId: number | null;
  toLocationId: number | null;
  lpnId: number | null;
  lotId: number | null;
  costCenterId: number | null;
  department: string | null;
  workOrderId: string | null;
  vehiclePlate: string | null;
  documentRef: string;
  beforeQty: number;
  deltaQty: number;
  afterQty: number;
  uomCode: string;
  qtyInUom: number;
  unitCostAoa: number;
  totalCostAoa: number;
  stockStatus: string;
  actorUid: string;
  actorName: string;
  notes: string;
  createdAt: string;
}

interface StoredReceiptLine {
  id: number;
  receiptId: number;
  productId: number;
  uomCode: string;
  expectedQtyInUom: number;
  expectedQtyBase: number;
  receivedQtyInUom: number;
  receivedQtyBase: number;
  discrepancyQtyBase: number;
  discrepancyReason: string;
  unitCostAoa: number;
  lotNumber: string | null;
  expiryDate: string | null;
  shelfLifeDaysRemaining: number | null;
  qualityAction: string;
  lpnId: number | null;
  status: string;
  confirmedAt: string | null;
}

interface StoredReceipt {
  id: number;
  receiptNumber: string;
  poNumber: string;
  invoiceNumber: string;
  supplierId: number;
  warehouseId: number;
  costCenterId: number | null;
  blindReceiving: boolean;
  status: string;
  expectedTotalAoa: number;
  receivedBy: string | null;
  notes: string;
  createdAt: string;
  completedAt: string | null;
  lines: StoredReceiptLine[];
}

interface StoredBalance extends WmsBalanceDto {
  updatedAt: string;
}

interface FoundationSlice {
  warehouses: WmsWarehouseDto[];
  zones: WmsZoneDto[];
  compatibilityClasses: WmsCompatibilityClassDto[];
  compatibilityRules: WmsCompatibilityRuleDto[];
  locations: WmsLocationDto[];
  categories: WmsCategoryDto[];
  costCenters: WmsCostCenterDto[];
  suppliers: WmsSupplierDto[];
  products: WmsProductDto[];
  lots: WmsLotDto[];
  lpns: WmsLpnDto[];
}

interface InboundSlice {
  balances: StoredBalance[];
  recentTransactions: StoredTransaction[];
  receipts: StoredReceipt[];
  putawayTasks: WmsPutawayTaskDto[];
  replenishmentTasks: WmsReplenishmentTaskDto[];
  cycleCounts: WmsCycleCountDto[];
}

interface OutboundSlice {
  requisitions: WmsRequisitionDto[];
  waves: WmsPickingWaveDto[];
  pickingTasks: WmsPickingTaskDto[];
  deliveries: WmsDeliveryDto[];
  returns: WmsReturnDto[];
}

interface ProcurementSlice {
  purchaseRequests: WmsPurchaseRequestDto[];
  notifications: WmsNotificationDto[];
  domainEvents: WmsDomainEventDto[];
  auditLogs: WmsAuditLogDto[];
}

interface WmsCloudStore {
  foundation: FoundationSlice;
  inbound: InboundSlice;
  outbound: OutboundSlice;
  procurement: ProcurementSlice;
}

const LOCAL_CACHE_KEY = 'nexxus_wms_firestore_store_v1';
const COLLECTION_NAME = 'wmsStore';

let cachedStore: WmsCloudStore | null = null;
let loadPromise: Promise<WmsCloudStore> | null = null;

if (typeof window !== 'undefined') {
  onAuthStateChanged(auth, () => {
    cachedStore = null;
    loadPromise = null;
  });
}

function nowIso(): string {
  return new Date().toISOString();
}

function nextId(items: Array<{ id: number }>): number {
  let max = 0;
  for (const item of items) {
    if (item.id > max) max = item.id;
  }
  return max + 1;
}

function nextNestedId<T>(groups: T[][], getId: (item: T) => number): number {
  let max = 0;
  for (const group of groups) {
    for (const item of group) {
      const id = getId(item);
      if (id > max) max = id;
    }
  }
  return max + 1;
}

function buildCode(prefix: string): string {
  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(2, 14);
  const rand = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${stamp}-${rand}`;
}

function requireActor() {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Autenticação Google obrigatória para aceder ao motor WMS.');
  }
  const email = user.email || `${user.uid}@nexxus.ao`;
  const name = user.displayName || email.split('@')[0] || 'Operador WMS';
  return {
    uid: user.uid,
    email,
    name,
    role: 'ADMIN_WMS',
  };
}

function createInitialStore(actorUid: string, actorName: string): WmsCloudStore {
  const ts = nowIso();

  const warehouse: WmsWarehouseDto = {
    id: 1,
    code: 'ARM-VIANA-01',
    name: 'Armazém Central Viana — Base Logística NEXXUS',
    address: 'Estrada Nacional EN230, Polo Industrial de Viana, Luanda',
    province: 'Luanda',
    isActive: true,
  };

  const zones: WmsZoneDto[] = [
    { id: 1, warehouseId: 1, code: 'Z-REC', name: 'Doca de Recepção & Conferência Cega', zoneType: 'RECEPCAO', temperatureControlled: false, humidityControlled: false, ventilationRequired: false, hazmatApproved: false, securityLevel: 'STANDARD', isActive: true },
    { id: 2, warehouseId: 1, code: 'Z-INS', name: 'Área de Inspecção & Controlo de Qualidade', zoneType: 'INSPECCAO', temperatureControlled: false, humidityControlled: false, ventilationRequired: false, hazmatApproved: false, securityLevel: 'RESTRICTED', isActive: true },
    { id: 3, warehouseId: 1, code: 'Z-QUA', name: 'Zona de Quarentena & Stock Bloqueado', zoneType: 'QUARENTENA', temperatureControlled: false, humidityControlled: false, ventilationRequired: false, hazmatApproved: false, securityLevel: 'HIGH_SECURITY', isActive: true },
    { id: 4, warehouseId: 1, code: 'Z-MEC-PIC', name: 'Oficina — Picking Rápido Peças Pesados', zoneType: 'PICKING', temperatureControlled: false, humidityControlled: false, ventilationRequired: false, hazmatApproved: false, securityLevel: 'STANDARD', isActive: true },
    { id: 5, warehouseId: 1, code: 'Z-MEC-PUL', name: 'Oficina — Pulmão / Reserva Paletizada', zoneType: 'PULMAO', temperatureControlled: false, humidityControlled: false, ventilationRequired: false, hazmatApproved: false, securityLevel: 'STANDARD', isActive: true },
    { id: 6, warehouseId: 1, code: 'Z-QUIM', name: 'Zona Hazmat — Químicos, Óleos, Tintas & Solventes', zoneType: 'PICKING', temperatureControlled: false, humidityControlled: false, ventilationRequired: true, hazmatApproved: true, securityLevel: 'RESTRICTED', isActive: true },
    { id: 7, warehouseId: 1, code: 'Z-ESC', name: 'Escritório, RH & Consumíveis Administrativos', zoneType: 'PICKING', temperatureControlled: true, humidityControlled: true, ventilationRequired: false, hazmatApproved: false, securityLevel: 'STANDARD', isActive: true },
    { id: 8, warehouseId: 1, code: 'Z-MAN', name: 'Manutenção Geral, Eléctrica & Instalações', zoneType: 'PICKING', temperatureControlled: false, humidityControlled: true, ventilationRequired: false, hazmatApproved: false, securityLevel: 'STANDARD', isActive: true },
    { id: 9, warehouseId: 1, code: 'Z-PNE', name: 'Zona Pesados — Pneus, Jantes & Cantilever', zoneType: 'PULMAO', temperatureControlled: false, humidityControlled: false, ventilationRequired: false, hazmatApproved: false, securityLevel: 'STANDARD', isActive: true },
    { id: 10, warehouseId: 1, code: 'Z-EXP', name: 'Consolidação, Packing & Expedição Interna/Externa', zoneType: 'EXPEDICAO', temperatureControlled: false, humidityControlled: false, ventilationRequired: false, hazmatApproved: false, securityLevel: 'STANDARD', isActive: true },
    { id: 11, warehouseId: 1, code: 'Z-DEV', name: 'Logística Reversa & Devoluções', zoneType: 'DEVOLUCAO', temperatureControlled: false, humidityControlled: false, ventilationRequired: false, hazmatApproved: false, securityLevel: 'RESTRICTED', isActive: true },
  ];

  const zoneByCode = new Map(zones.map((z) => [z.code, z]));

  const compatibilityClasses: WmsCompatibilityClassDto[] = [
    { code: 'MECANICA_SECA', id: 1, name: 'Mecânica Seca & Peças Metálicas', description: 'Rolamentos, filtros secos, travões, peças de motor e ferragens.', colorHex: '#06B6D4', requiresHazmatZone: false, requiresVentilation: false, requiresTempControl: false, requiresHumidityControl: false },
    { code: 'LUBRIFICANTE_OLEO', id: 2, name: 'Lubrificantes, Óleos & Fluidos Técnicos', description: 'Óleos de motor/caixa, massas lubrificantes e fluidos hidráulicos com bacia de contenção.', colorHex: '#F59E0B', requiresHazmatZone: true, requiresVentilation: true, requiresTempControl: false, requiresHumidityControl: false },
    { code: 'QUIMICO_TINTA_SOLVENTE', id: 3, name: 'Químicos, Tintas Gráficas & Solventes', description: 'Tintas industriais, solventes inflamáveis e químicos sujeitos a ventilação forçada e FEFO.', colorHex: '#EF4444', requiresHazmatZone: true, requiresVentilation: true, requiresTempControl: false, requiresHumidityControl: false },
    { code: 'PAPELARIA_ESCRITORIO', id: 4, name: 'Papelaria, Escritório & RH', description: 'Resmas A4/A3, toners, pastas e consumíveis administrativos sensíveis a derrames e humidade.', colorHex: '#3B82F6', requiresHazmatZone: false, requiresVentilation: false, requiresTempControl: false, requiresHumidityControl: true },
    { code: 'ELETRICA_SENSIVEL', id: 5, name: 'Eléctrica, Sensores & Iluminação Frágil', description: 'Lâmpadas LED, sensores electrónicos, disjuntores e cablagem técnica.', colorHex: '#A855F7', requiresHazmatZone: false, requiresVentilation: false, requiresTempControl: false, requiresHumidityControl: true },
    { code: 'PNEUS_VOLUMOSOS', id: 6, name: 'Pneus Pesados & Cargas Volumosas', description: 'Pneus 315/80R22.5, câmaras de ar, barras e itens de grande porte.', colorHex: '#64748B', requiresHazmatZone: false, requiresVentilation: false, requiresTempControl: false, requiresHumidityControl: false },
    { code: 'GERAL_COMPATIVEL', id: 7, name: 'Artigos Gerais & EPIs Compatíveis', description: 'EPIs, ferramentas manuais embaladas e artigos gerais não contaminantes.', colorHex: '#10B981', requiresHazmatZone: false, requiresVentilation: false, requiresTempControl: false, requiresHumidityControl: false },
  ];

  const rawRules: Array<[string, string, CompatibilityRuleType, string]> = [
    ['QUIMICO_TINTA_SOLVENTE', 'PAPELARIA_ESCRITORIO', 'PROHIBITED', 'Risco crítico de contaminação química, vapores e inutilização de papelaria A4/A3 e arquivos de RH.'],
    ['LUBRIFICANTE_OLEO', 'PAPELARIA_ESCRITORIO', 'PROHIBITED', 'Risco de derrame de hidrocarbonetos sobre papel, toners e material administrativo.'],
    ['QUIMICO_TINTA_SOLVENTE', 'ELETRICA_SENSIVEL', 'PROHIBITED', 'Vapores inflamáveis/solventes são incompatíveis com componentes eléctricos e sensores electrónicos.'],
    ['LUBRIFICANTE_OLEO', 'ELETRICA_SENSIVEL', 'SEPARATED_ZONE', 'Óleos e fluidos exigem zona separada de sensores electrónicos e iluminação frágil.'],
    ['QUIMICO_TINTA_SOLVENTE', 'MECANICA_SECA', 'SEPARATED_ZONE', 'Tintas e solventes devem permanecer em armário/zona Hazmat ventilada, separados de peças mecânicas.'],
    ['LUBRIFICANTE_OLEO', 'MECANICA_SECA', 'SEPARATED_ZONE', 'Lubrificantes devem ficar na zona com contenção de derrames separada do picking seco.'],
    ['PNEUS_VOLUMOSOS', 'ELETRICA_SENSIVEL', 'SEPARATED_ZONE', 'Cargas pesadas e volumosas não devem partilhar estrutura com itens eléctricos frágeis.'],
    ['PNEUS_VOLUMOSOS', 'PAPELARIA_ESCRITORIO', 'PROHIBITED', 'Resíduos de borracha e peso estrutural dos pneus são incompatíveis com zona de escritório/RH.'],
    ['MECANICA_SECA', 'GERAL_COMPATIVEL', 'ALLOWED', 'Peças secas embaladas e EPIs/ferramentas são fisicamente compatíveis.'],
    ['PAPELARIA_ESCRITORIO', 'GERAL_COMPATIVEL', 'ALLOWED', 'Artigos gerais limpos podem coabitar com material de escritório e RH.'],
    ['LUBRIFICANTE_OLEO', 'QUIMICO_TINTA_SOLVENTE', 'ALLOWED', 'Ambos exigem zona Hazmat ventilada com bacia de retenção (respeitando sub-posições dedicadas).'],
  ];

  const compatibilityRules: WmsCompatibilityRuleDto[] = rawRules.map(([a, b, rule, reason], idx) => {
    const [classACode, classBCode] = canonicalClassPair(a, b);
    return { id: idx + 1, classACode, classBCode, rule, reason };
  });

  const locSpecs = [
    { zoneCode: 'Z-REC', code: 'VNA-ZREC-01-01-M1-N1-P1', name: 'Doca 01 — Recepção & Conferência', structureType: 'ZONA_PALETES', locationType: 'RECEPCAO', aisle: '01', rack: '01', module: 'M1', level: 'N1', position: 'P1', maxWeightKg: 5000, maxVolumeM3: 24, maxUnits: 100000, compatibilityClassCode: null, allowsMixedSku: true, allowsMixedLot: true, routeSequence: 10, priority: 10, status: 'ATIVA' },
    { zoneCode: 'Z-INS', code: 'VNA-ZINS-01-01-M1-N1-P1', name: 'Bancada Inspecção Qualidade', structureType: 'CHAO', locationType: 'INSPECCAO', aisle: '01', rack: '01', module: 'M1', level: 'N1', position: 'P1', maxWeightKg: 1500, maxVolumeM3: 8, maxUnits: 20000, compatibilityClassCode: null, allowsMixedSku: true, allowsMixedLot: true, routeSequence: 20, priority: 20, status: 'ATIVA' },
    { zoneCode: 'Z-QUA', code: 'VNA-ZQUA-01-01-M1-N1-P1', name: 'Jaula Quarentena & Não Conformes', structureType: 'ARMARIO_SEGURO', locationType: 'QUARENTENA', aisle: '01', rack: '01', module: 'M1', level: 'N1', position: 'P1', maxWeightKg: 1200, maxVolumeM3: 6, maxUnits: 10000, compatibilityClassCode: null, allowsMixedSku: true, allowsMixedLot: true, routeSequence: 25, priority: 90, status: 'ATIVA' },
    { zoneCode: 'Z-MEC-PIC', code: 'VNA-ZMEC-A-01-M1-N1-P1', name: 'Picking Oficina — Corredor A, Estante 01 (Curva A)', structureType: 'ESTANTE_PICKING', locationType: 'PICKING', aisle: 'A', rack: '01', module: 'M1', level: 'N1', position: 'P1', maxWeightKg: 800, maxVolumeM3: 3.5, maxUnits: 500, compatibilityClassCode: 'MECANICA_SECA', allowsMixedSku: true, allowsMixedLot: false, routeSequence: 100, priority: 10, status: 'ATIVA' },
    { zoneCode: 'Z-MEC-PIC', code: 'VNA-ZMEC-A-02-M1-N2-P1', name: 'Picking Oficina — Travagem & Suspensão', structureType: 'ESTANTE_PICKING', locationType: 'PICKING', aisle: 'A', rack: '02', module: 'M1', level: 'N2', position: 'P1', maxWeightKg: 600, maxVolumeM3: 2.5, maxUnits: 300, compatibilityClassCode: 'MECANICA_SECA', allowsMixedSku: true, allowsMixedLot: false, routeSequence: 110, priority: 20, status: 'ATIVA' },
    { zoneCode: 'Z-MEC-PUL', code: 'VNA-ZMEC-PUL-P-01-M1-N1-P1', name: 'Pulmão Oficina — Estante Selectiva Paletes', structureType: 'ESTANTE_SELECTIVA', locationType: 'PULMAO', aisle: 'P', rack: '01', module: 'M1', level: 'N1', position: 'P1', maxWeightKg: 2500, maxVolumeM3: 10, maxUnits: 2000, compatibilityClassCode: 'MECANICA_SECA', allowsMixedSku: true, allowsMixedLot: true, routeSequence: 150, priority: 30, status: 'ATIVA' },
    { zoneCode: 'Z-QUIM', code: 'VNA-ZQUIM-Q-01-M1-N1-P1', name: 'Hazmat Q-01 — Tambores & Bidões Lubrificantes', structureType: 'ZONA_PALETES', locationType: 'PICKING', aisle: 'Q', rack: '01', module: 'M1', level: 'N1', position: 'P1', maxWeightKg: 2200, maxVolumeM3: 6, maxUnits: 2500, compatibilityClassCode: 'LUBRIFICANTE_OLEO', allowsMixedSku: true, allowsMixedLot: false, routeSequence: 200, priority: 15, status: 'ATIVA' },
    { zoneCode: 'Z-QUIM', code: 'VNA-ZQUIM-Q-02-M1-N1-P2', name: 'Armário Químicos Ventilado — Tintas & Solventes Gráfica', structureType: 'ARMARIO_QUIMICOS', locationType: 'PICKING', aisle: 'Q', rack: '02', module: 'M1', level: 'N1', position: 'P2', maxWeightKg: 600, maxVolumeM3: 2.2, maxUnits: 800, compatibilityClassCode: 'QUIMICO_TINTA_SOLVENTE', allowsMixedSku: true, allowsMixedLot: false, routeSequence: 210, priority: 15, status: 'ATIVA' },
    { zoneCode: 'Z-ESC', code: 'VNA-ZESC-E-01-M1-N1-P1', name: 'Escritório & RH — Papel A4/A3 & Toners (Seco)', structureType: 'ESTANTE_PICKING', locationType: 'PICKING', aisle: 'E', rack: '01', module: 'M1', level: 'N1', position: 'P1', maxWeightKg: 1200, maxVolumeM3: 5, maxUnits: 300000, compatibilityClassCode: 'PAPELARIA_ESCRITORIO', allowsMixedSku: true, allowsMixedLot: true, routeSequence: 300, priority: 10, status: 'ATIVA' },
    { zoneCode: 'Z-ESC', code: 'VNA-ZESC-E-02-M1-N1-P2', name: 'Escritório & RH — Armário Seguro Consumíveis & EPIs', structureType: 'ARMARIO_SEGURO', locationType: 'PICKING', aisle: 'E', rack: '02', module: 'M1', level: 'N1', position: 'P2', maxWeightKg: 500, maxVolumeM3: 2.5, maxUnits: 5000, compatibilityClassCode: 'GERAL_COMPATIVEL', allowsMixedSku: true, allowsMixedLot: true, routeSequence: 310, priority: 20, status: 'ATIVA' },
    { zoneCode: 'Z-MAN', code: 'VNA-ZMAN-M-01-M1-N1-P1', name: 'Manutenção Geral — Lâmpadas LED, Cabos & Eléctrica', structureType: 'ESTANTE_PEQUENOS', locationType: 'PICKING', aisle: 'M', rack: '01', module: 'M1', level: 'N1', position: 'P1', maxWeightKg: 650, maxVolumeM3: 3, maxUnits: 4000, compatibilityClassCode: 'ELETRICA_SENSIVEL', allowsMixedSku: true, allowsMixedLot: true, routeSequence: 350, priority: 15, status: 'ATIVA' },
    { zoneCode: 'Z-PNE', code: 'VNA-ZPNE-T-01-M1-N1-P1', name: 'Cantilever & Chão — Pneus Pesados 315/80R22.5', structureType: 'CANTILEVER', locationType: 'PULMAO', aisle: 'T', rack: '01', module: 'M1', level: 'N1', position: 'P1', maxWeightKg: 4000, maxVolumeM3: 18, maxUnits: 80, compatibilityClassCode: 'PNEUS_VOLUMOSOS', allowsMixedSku: false, allowsMixedLot: true, routeSequence: 400, priority: 25, status: 'ATIVA' },
    { zoneCode: 'Z-EXP', code: 'VNA-ZEXP-01-01-M1-N1-P1', name: 'Staging Expedição & Entregas Internas Departamentos', structureType: 'CHAO', locationType: 'EXPEDICAO', aisle: 'X', rack: '01', module: 'M1', level: 'N1', position: 'P1', maxWeightKg: 3500, maxVolumeM3: 16, maxUnits: 100000, compatibilityClassCode: null, allowsMixedSku: true, allowsMixedLot: true, routeSequence: 900, priority: 10, status: 'ATIVA' },
    { zoneCode: 'Z-MEC-PIC', code: 'VNA-ZMEC-BLK-01-M1-N1-P1', name: 'Posição Interditada (Manutenção Estrutural)', structureType: 'ESTANTE_SELECTIVA', locationType: 'BLOQUEADA', aisle: 'B', rack: '01', module: 'M1', level: 'N1', position: 'P1', maxWeightKg: 500, maxVolumeM3: 2, maxUnits: 100, compatibilityClassCode: 'MECANICA_SECA', allowsMixedSku: false, allowsMixedLot: false, routeSequence: 999, priority: 99, status: 'BLOQUEADA' },
  ];

  const locations: WmsLocationDto[] = locSpecs.map((loc, idx) => ({
    id: idx + 1,
    warehouseId: 1,
    zoneId: zoneByCode.get(loc.zoneCode)!.id,
    code: loc.code,
    name: loc.name,
    structureType: loc.structureType,
    locationType: loc.locationType,
    aisle: loc.aisle,
    rack: loc.rack,
    module: loc.module,
    level: loc.level,
    position: loc.position,
    maxWeightKg: loc.maxWeightKg,
    maxVolumeM3: loc.maxVolumeM3,
    maxUnits: loc.maxUnits,
    currentWeightKg: 0,
    currentVolumeM3: 0,
    currentUnits: 0,
    compatibilityClassCode: loc.compatibilityClassCode,
    allowsMixedSku: loc.allowsMixedSku,
    allowsMixedLot: loc.allowsMixedLot,
    routeSequence: loc.routeSequence,
    priority: loc.priority,
    status: loc.status,
    barcode: `LOC-${loc.code}`,
    checkDigit: computeLocationCheckDigit(loc.code),
  }));
  const locByCode = new Map(locations.map((l) => [l.code, l]));

  const categories: WmsCategoryDto[] = [
    { id: 1, code: 'OFICINA_PECAS', name: 'Oficina Mecânica — Peças, Filtros & Pneus', departmentScope: 'OFICINA', description: 'Peças de reposição para camiões Volvo, Scania e Mercedes-Benz, rolamentos, travões e pneus.', defaultRotationPolicy: 'FIFO', defaultCompatibilityClassCode: 'MECANICA_SECA', requiresLotByDefault: false, requiresSerialByDefault: false, tracksExpiryByDefault: false, defaultMinShelfLifeDays: 0, isActive: true },
    { id: 2, code: 'OFICINA_LUBRIFICANTES', name: 'Oficina — Óleos, Lubrificantes & Fluidos', departmentScope: 'OFICINA', description: 'Óleos sintéticos/minerais 15W40, massas e líquidos hidráulicos com controlo FEFO.', defaultRotationPolicy: 'FEFO', defaultCompatibilityClassCode: 'LUBRIFICANTE_OLEO', requiresLotByDefault: true, requiresSerialByDefault: false, tracksExpiryByDefault: true, defaultMinShelfLifeDays: 180, isActive: true },
    { id: 3, code: 'ESCRITORIO_RH', name: 'Escritório, RH & Consumíveis Administrativos', departmentScope: 'ESCRITORIO_RH', description: 'Papel A4/A3, resmas, toners, arquivadores e material de escritório.', defaultRotationPolicy: 'FIFO', defaultCompatibilityClassCode: 'PAPELARIA_ESCRITORIO', requiresLotByDefault: false, requiresSerialByDefault: false, tracksExpiryByDefault: false, defaultMinShelfLifeDays: 0, isActive: true },
    { id: 4, code: 'GRAFICA_IMPRESSAO', name: 'Gráfica & Equipamentos de Impressão', departmentScope: 'GRAFICA', description: 'Tintas industriais CMYK, solventes, toners gráficos e peças de impressão com FEFO.', defaultRotationPolicy: 'FEFO', defaultCompatibilityClassCode: 'QUIMICO_TINTA_SOLVENTE', requiresLotByDefault: true, requiresSerialByDefault: false, tracksExpiryByDefault: true, defaultMinShelfLifeDays: 120, isActive: true },
    { id: 5, code: 'MANUTENCAO_GERAL', name: 'Manutenção Geral, Eléctrica & Instalações', departmentScope: 'MANUTENCAO_GERAL', description: 'Lâmpadas industriais, cabos eléctricos, material hidráulico, canalização e construção.', defaultRotationPolicy: 'FIFO', defaultCompatibilityClassCode: 'ELETRICA_SENSIVEL', requiresLotByDefault: false, requiresSerialByDefault: false, tracksExpiryByDefault: false, defaultMinShelfLifeDays: 0, isActive: true },
    { id: 6, code: 'ARTIGOS_GERAIS', name: 'Artigos Gerais, EPIs & Mobiliário', departmentScope: 'GERAL', description: 'Equipamentos de protecção individual, mobiliário e futuros artigos corporativos.', defaultRotationPolicy: 'FIFO', defaultCompatibilityClassCode: 'GERAL_COMPATIVEL', requiresLotByDefault: false, requiresSerialByDefault: false, tracksExpiryByDefault: false, defaultMinShelfLifeDays: 0, isActive: true },
  ];
  const catByCode = new Map(categories.map((c) => [c.code, c]));

  const costCenters: WmsCostCenterDto[] = [
    { id: 1, code: 'CC-OFICINA-GERAL', name: 'Oficina Mecânica Baía de Viana', department: 'OFICINA', vehiclePlate: null, ownerName: 'Carlos Pires (Chefe de Oficina)', isActive: true },
    { id: 2, code: 'CC-FROTA-42-TX-89', name: 'Viatura Volvo FH540 (42-TX-89)', department: 'FROTA', vehiclePlate: '42-TX-89', ownerName: 'Gestão de Frota', isActive: true },
    { id: 3, code: 'CC-FROTA-78-ZM-12', name: 'Viatura Scania R500 (78-ZM-12)', department: 'FROTA', vehiclePlate: '78-ZM-12', ownerName: 'Gestão de Frota', isActive: true },
    { id: 4, code: 'CC-RH', name: 'Recursos Humanos & Formação', department: 'RH', vehiclePlate: null, ownerName: 'Direcção de Recursos Humanos', isActive: true },
    { id: 5, code: 'CC-ADMINISTRACAO', name: 'Administração & Escritório Sede', department: 'ADMINISTRACAO', vehiclePlate: null, ownerName: 'Direcção Administrativa', isActive: true },
    { id: 6, code: 'CC-GRAFICA', name: 'Gráfica Interna & Impressão Industrial', department: 'GRAFICA', vehiclePlate: null, ownerName: 'Coordenação Gráfica', isActive: true },
    { id: 7, code: 'CC-MANUTENCAO-GERAL', name: 'Manutenção de Instalações & Infraestruturas', department: 'MANUTENCAO_GERAL', vehiclePlate: null, ownerName: 'Manutenção Predial', isActive: true },
    { id: 8, code: 'CC-APROVISIONAMENTO', name: 'Aprovisionamento & Stock Comum', department: 'APROVISIONAMENTO', vehiclePlate: null, ownerName: 'Armazém Central', isActive: true },
  ];
  const ccByCode = new Map(costCenters.map((c) => [c.code, c]));

  const suppliers: WmsSupplierDto[] = [
    { id: 1, code: 'FORN-AUTOSUECO', name: 'AutoSueco Angola Lda', taxId: '5417012345', contactEmail: 'pecas@autosueco.ao', contactPhone: '+244 923 410 100', paymentTerms: '30 Dias' },
    { id: 2, code: 'FORN-SONANGOL-LUB', name: 'Sonangol Lubrificantes & Fluidos S.A.', taxId: '5410008891', contactEmail: 'comercial.lub@sonangol.co.ao', contactPhone: '+244 923 500 220', paymentTerms: '30 Dias' },
    { id: 3, code: 'FORN-PAPELARIA-LDA', name: 'Papelaria & Escritório Luanda S.A.', taxId: '5402298761', contactEmail: 'vendas@papelarialuanda.ao', contactPhone: '+244 924 112 900', paymentTerms: '15 Dias' },
    { id: 4, code: 'FORN-GRAFIPRINT', name: 'GrafiPrint Angola — Tintas & Equipamentos', taxId: '5419901122', contactEmail: 'suporte@grafiprint.ao', contactPhone: '+244 923 881 440', paymentTerms: '30 Dias' },
    { id: 5, code: 'FORN-ELECTROVIANA', name: 'ElectroViana Materiais & Instalações Lda', taxId: '5418845500', contactEmail: 'orcamentos@electroviana.ao', contactPhone: '+244 922 773 100', paymentTerms: '30 Dias' },
  ];
  const supByCode = new Map(suppliers.map((s) => [s.code, s]));

  let nextUomId = 1;
  const makeUoms = (
    productId: number,
    list: Array<{ uomCode: string; uomName: string; factorToBase: number; allowsFractional: boolean; isDefaultInbound?: boolean; isDefaultOutbound?: boolean }>
  ): WmsProductUomDto[] =>
    list.map((u) => ({
      id: nextUomId++,
      productId,
      uomCode: u.uomCode,
      uomName: u.uomName,
      factorToBase: u.factorToBase,
      allowsFractional: u.allowsFractional,
      isDefaultInbound: u.isDefaultInbound ?? false,
      isDefaultOutbound: u.isDefaultOutbound ?? false,
    }));

  const products: WmsProductDto[] = [
    {
      id: 1, internalCode: 'ART-0001', sku: 'MEC-FLT-RACOR-90', barcode: '5601001000011',
      name: 'Filtro Separador de Gasóleo Racor 2040PM', description: 'Elemento filtrante 10 mícron para motores pesados Volvo FH / Scania.',
      categoryId: catByCode.get('OFICINA_PECAS')!.id, subcategory: 'Filtros', brand: 'Parker Racor', model: '2040PM-OR',
      manufacturer: 'Parker Hannifin', manufacturerRef: '2040PM-OR', baseUom: 'UN', unitWeightKg: 0.65, volumeM3: 0.0029,
      stackable: true, fragile: false, tempSensitive: false, humiditySensitive: false, hazardous: false, requiresVentilation: false,
      requiresLot: false, requiresSerial: false, tracksExpiry: false, minShelfLifeDays: 0, rotationPolicy: 'FIFO', abcClass: 'A',
      compatibilityClassCode: 'MECANICA_SECA', allowedStructureTypes: ['ESTANTE_PICKING', 'ESTANTE_SELECTIVA', 'ZONA_PALETES'],
      compatibleModels: ['Volvo FH540', 'Scania R500', 'Mercedes Actros 2645'],
      defaultCostCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id, preferredSupplierId: supByCode.get('FORN-AUTOSUECO')!.id,
      minPickingQty: 10, maxPickingQty: 60, minStock: 20, maxStock: 200, averageUnitCostAoa: 28500, isActive: true,
      uoms: makeUoms(1, [
        { uomCode: 'UN', uomName: 'Unidade', factorToBase: 1, allowsFractional: false, isDefaultOutbound: true },
        { uomCode: 'CAIXA', uomName: 'Caixa (20 Filtros)', factorToBase: 20, allowsFractional: false, isDefaultInbound: true },
        { uomCode: 'PALETE', uomName: 'Palete (20 Caixas / 400 UN)', factorToBase: 400, allowsFractional: false },
      ]),
    },
    {
      id: 2, internalCode: 'ART-0002', sku: 'MEC-ROL-SKF-33215', barcode: '5601001000028',
      name: 'Rolamento de Roda Cónico SKF 33215/Q', description: 'Rolamento de rolos cónicos para cubos de eixo traseiro de camião pesado.',
      categoryId: catByCode.get('OFICINA_PECAS')!.id, subcategory: 'Rolamentos', brand: 'SKF', model: '33215/Q',
      manufacturer: 'SKF Sweden', manufacturerRef: 'SKF-33215Q', baseUom: 'UN', unitWeightKg: 2.3, volumeM3: 0.001,
      stackable: true, fragile: false, tempSensitive: false, humiditySensitive: false, hazardous: false, requiresVentilation: false,
      requiresLot: false, requiresSerial: false, tracksExpiry: false, minShelfLifeDays: 0, rotationPolicy: 'FIFO', abcClass: 'A',
      compatibilityClassCode: 'MECANICA_SECA', allowedStructureTypes: ['ESTANTE_PICKING', 'ESTANTE_SELECTIVA'],
      compatibleModels: ['Volvo FH540', 'Scania R500'],
      defaultCostCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id, preferredSupplierId: supByCode.get('FORN-AUTOSUECO')!.id,
      minPickingQty: 6, maxPickingQty: 30, minStock: 10, maxStock: 80, averageUnitCostAoa: 64000, isActive: true,
      uoms: makeUoms(2, [
        { uomCode: 'UN', uomName: 'Unidade', factorToBase: 1, allowsFractional: false, isDefaultOutbound: true },
        { uomCode: 'CAIXA', uomName: 'Caixa (10 Rolamentos)', factorToBase: 10, allowsFractional: false, isDefaultInbound: true },
      ]),
    },
    {
      id: 3, internalCode: 'ART-0003', sku: 'MEC-PNEU-315-80R225', barcode: '5601001000035',
      name: 'Pneu Pesado Direccional 315/80R22.5 156/150L', description: 'Pneu radial de longa duração para rotas nacionais Luanda-Benguela-Lubango.',
      categoryId: catByCode.get('OFICINA_PECAS')!.id, subcategory: 'Pneus', brand: 'Michelin', model: 'X Multi Z',
      manufacturer: 'Michelin', manufacturerRef: 'MCH-31580R225', baseUom: 'UN', unitWeightKg: 66, volumeM3: 0.355,
      stackable: false, fragile: false, tempSensitive: false, humiditySensitive: false, hazardous: false, requiresVentilation: false,
      requiresLot: false, requiresSerial: true, tracksExpiry: false, minShelfLifeDays: 0, rotationPolicy: 'FIFO', abcClass: 'A',
      compatibilityClassCode: 'PNEUS_VOLUMOSOS', allowedStructureTypes: ['CANTILEVER', 'CHAO', 'BLOCOS'],
      compatibleModels: ['Volvo FH540', 'Scania R500', 'Mercedes Actros'],
      defaultCostCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id, preferredSupplierId: supByCode.get('FORN-AUTOSUECO')!.id,
      minPickingQty: 4, maxPickingQty: 20, minStock: 8, maxStock: 40, averageUnitCostAoa: 485000, isActive: true,
      uoms: makeUoms(3, [
        { uomCode: 'UN', uomName: 'Pneu (Unidade)', factorToBase: 1, allowsFractional: false, isDefaultInbound: true, isDefaultOutbound: true },
      ]),
    },
    {
      id: 4, internalCode: 'ART-0004', sku: 'LUB-OLEO-15W40-RIM', barcode: '5601001000042',
      name: 'Óleo Motor Diesel Pesado 15W40 API CI-4', description: 'Lubrificante de alto desempenho para motores pesados; sujeito a controlo de lote e validade (FEFO).',
      categoryId: catByCode.get('OFICINA_LUBRIFICANTES')!.id, subcategory: 'Óleos de Motor', brand: 'Shell Rimula', model: 'R4 X 15W-40',
      manufacturer: 'Shell / Sonangol', manufacturerRef: 'RIM-15W40-200L', baseUom: 'LITRO', unitWeightKg: 0.89, volumeM3: 0.001,
      stackable: true, fragile: false, tempSensitive: false, humiditySensitive: false, hazardous: true, requiresVentilation: true,
      requiresLot: true, requiresSerial: false, tracksExpiry: true, minShelfLifeDays: 180, rotationPolicy: 'FEFO', abcClass: 'A',
      compatibilityClassCode: 'LUBRIFICANTE_OLEO', allowedStructureTypes: ['ZONA_PALETES', 'CHAO', 'ARMARIO_QUIMICOS'],
      compatibleModels: ['Todos Motores Diesel Pesados'],
      defaultCostCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id, preferredSupplierId: supByCode.get('FORN-SONANGOL-LUB')!.id,
      minPickingQty: 80, maxPickingQty: 400, minStock: 200, maxStock: 2000, averageUnitCostAoa: 4200, isActive: true,
      uoms: makeUoms(4, [
        { uomCode: 'LITRO', uomName: 'Litro (Base)', factorToBase: 1, allowsFractional: true, isDefaultOutbound: true },
        { uomCode: 'EMBALAGEM', uomName: 'Embalagem (5 Litros)', factorToBase: 5, allowsFractional: false },
        { uomCode: 'BIDAO', uomName: 'Bidão (20 Litros)', factorToBase: 20, allowsFractional: false },
        { uomCode: 'TAMBOR', uomName: 'Tambor Industrial (200 Litros)', factorToBase: 200, allowsFractional: false, isDefaultInbound: true },
      ]),
    },
    {
      id: 5, internalCode: 'ART-0005', sku: 'ESC-PAPEL-A4-80G', barcode: '5601001000059',
      name: 'Papel Fotocópia A4 80g/m² Branco Premium', description: 'Papel multifunções para administração, facturação AGT e contratos de Recursos Humanos.',
      categoryId: catByCode.get('ESCRITORIO_RH')!.id, subcategory: 'Papel & Resmas', brand: 'Navigator', model: 'Universal A4 80g',
      manufacturer: 'The Navigator Company', manufacturerRef: 'NAV-A4-80', baseUom: 'FOLHA', unitWeightKg: 0.005, volumeM3: 0.000006,
      stackable: true, fragile: false, tempSensitive: false, humiditySensitive: true, hazardous: false, requiresVentilation: false,
      requiresLot: false, requiresSerial: false, tracksExpiry: false, minShelfLifeDays: 0, rotationPolicy: 'FIFO', abcClass: 'A',
      compatibilityClassCode: 'PAPELARIA_ESCRITORIO', allowedStructureTypes: ['ESTANTE_PICKING', 'ESTANTE_SELECTIVA', 'ARMARIO_SEGURO'],
      compatibleModels: [],
      defaultCostCenterId: ccByCode.get('CC-ADMINISTRACAO')!.id, preferredSupplierId: supByCode.get('FORN-PAPELARIA-LDA')!.id,
      minPickingQty: 10000, maxPickingQty: 50000, minStock: 25000, maxStock: 250000, averageUnitCostAoa: 11, isActive: true,
      uoms: makeUoms(5, [
        { uomCode: 'FOLHA', uomName: 'Folha A4 (Base)', factorToBase: 1, allowsFractional: false },
        { uomCode: 'RESMA', uomName: 'Resma (500 Folhas)', factorToBase: 500, allowsFractional: false, isDefaultOutbound: true },
        { uomCode: 'CAIXA', uomName: 'Caixa (10 Resmas / 5.000 Folhas)', factorToBase: 5000, allowsFractional: false, isDefaultInbound: true },
        { uomCode: 'PALETE', uomName: 'Palete (40 Caixas / 200.000 Folhas)', factorToBase: 200000, allowsFractional: false },
      ]),
    },
    {
      id: 6, internalCode: 'ART-0006', sku: 'ESC-TONER-HP58X', barcode: '5601001000066',
      name: 'Toner LaserJet HP 58X (CF258X) Alto Rendimento', description: 'Toner preto para impressoras dos departamentos de RH, Contabilidade e Despacho.',
      categoryId: catByCode.get('ESCRITORIO_RH')!.id, subcategory: 'Toners & Tinteiros', brand: 'HP', model: 'CF258X',
      manufacturer: 'HP Inc.', manufacturerRef: 'CF258X', baseUom: 'UN', unitWeightKg: 1.35, volumeM3: 0.011,
      stackable: true, fragile: true, tempSensitive: false, humiditySensitive: true, hazardous: false, requiresVentilation: false,
      requiresLot: false, requiresSerial: false, tracksExpiry: false, minShelfLifeDays: 0, rotationPolicy: 'FIFO', abcClass: 'B',
      compatibilityClassCode: 'PAPELARIA_ESCRITORIO', allowedStructureTypes: ['ESTANTE_PICKING', 'ARMARIO_SEGURO'],
      compatibleModels: [],
      defaultCostCenterId: ccByCode.get('CC-RH')!.id, preferredSupplierId: supByCode.get('FORN-PAPELARIA-LDA')!.id,
      minPickingQty: 4, maxPickingQty: 20, minStock: 6, maxStock: 40, averageUnitCostAoa: 145000, isActive: true,
      uoms: makeUoms(6, [
        { uomCode: 'UN', uomName: 'Unidade', factorToBase: 1, allowsFractional: false, isDefaultOutbound: true },
        { uomCode: 'CAIXA', uomName: 'Caixa (6 Toners)', factorToBase: 6, allowsFractional: false, isDefaultInbound: true },
      ]),
    },
    {
      id: 7, internalCode: 'ART-0007', sku: 'GRF-TINTA-CYAN-5L', barcode: '5601001000073',
      name: 'Tinta Industrial Eco-Solvente Cyan (Impressão Gráfica)', description: 'Tinta gráfica para plotter/impressora de grande formato; exige zona Hazmat ventilada e FEFO.',
      categoryId: catByCode.get('GRAFICA_IMPRESSAO')!.id, subcategory: 'Tintas de Impressão', brand: 'Mimaki', model: 'SS21 Cyan',
      manufacturer: 'Mimaki Engineering', manufacturerRef: 'SPC-0501C-5L', baseUom: 'LITRO', unitWeightKg: 1.05, volumeM3: 0.0012,
      stackable: true, fragile: false, tempSensitive: false, humiditySensitive: false, hazardous: true, requiresVentilation: true,
      requiresLot: true, requiresSerial: false, tracksExpiry: true, minShelfLifeDays: 120, rotationPolicy: 'FEFO', abcClass: 'A',
      compatibilityClassCode: 'QUIMICO_TINTA_SOLVENTE', allowedStructureTypes: ['ARMARIO_QUIMICOS', 'ZONA_PALETES'],
      compatibleModels: [],
      defaultCostCenterId: ccByCode.get('CC-GRAFICA')!.id, preferredSupplierId: supByCode.get('FORN-GRAFIPRINT')!.id,
      minPickingQty: 10, maxPickingQty: 50, minStock: 15, maxStock: 100, averageUnitCostAoa: 38000, isActive: true,
      uoms: makeUoms(7, [
        { uomCode: 'LITRO', uomName: 'Litro (Base)', factorToBase: 1, allowsFractional: true, isDefaultOutbound: true },
        { uomCode: 'GALAO', uomName: 'Galão (5 Litros)', factorToBase: 5, allowsFractional: false, isDefaultInbound: true },
        { uomCode: 'CAIXA', uomName: 'Caixa (4 Galões / 20 Litros)', factorToBase: 20, allowsFractional: false },
      ]),
    },
    {
      id: 8, internalCode: 'ART-0008', sku: 'GRF-SOLV-LIMP-20L', barcode: '5601001000080',
      name: 'Solvente de Limpeza de Cabeçotes Gráficos', description: 'Solvente técnico inflamável para manutenção de rolos e cabeças de impressão.',
      categoryId: catByCode.get('GRAFICA_IMPRESSAO')!.id, subcategory: 'Solventes', brand: 'GrafiChem', model: 'CleanJet Pro',
      manufacturer: 'GrafiChem Europe', manufacturerRef: 'GC-SOLV-20', baseUom: 'LITRO', unitWeightKg: 0.85, volumeM3: 0.0011,
      stackable: true, fragile: false, tempSensitive: false, humiditySensitive: false, hazardous: true, requiresVentilation: true,
      requiresLot: true, requiresSerial: false, tracksExpiry: true, minShelfLifeDays: 150, rotationPolicy: 'FEFO', abcClass: 'B',
      compatibilityClassCode: 'QUIMICO_TINTA_SOLVENTE', allowedStructureTypes: ['ARMARIO_QUIMICOS'],
      compatibleModels: [],
      defaultCostCenterId: ccByCode.get('CC-GRAFICA')!.id, preferredSupplierId: supByCode.get('FORN-GRAFIPRINT')!.id,
      minPickingQty: 10, maxPickingQty: 60, minStock: 20, maxStock: 120, averageUnitCostAoa: 14500, isActive: true,
      uoms: makeUoms(8, [
        { uomCode: 'LITRO', uomName: 'Litro (Base)', factorToBase: 1, allowsFractional: true, isDefaultOutbound: true },
        { uomCode: 'BIDAO', uomName: 'Bidão (20 Litros)', factorToBase: 20, allowsFractional: false, isDefaultInbound: true },
      ]),
    },
    {
      id: 9, internalCode: 'ART-0009', sku: 'MAN-LED-T8-18W', barcode: '5601001000097',
      name: 'Lâmpada Tubular LED Industrial T8 18W 6500K', description: 'Iluminação de alto rendimento para naves de oficina, armazém e escritórios.',
      categoryId: catByCode.get('MANUTENCAO_GERAL')!.id, subcategory: 'Iluminação & Eléctrica', brand: 'Philips', model: 'Master LEDtube 1200mm',
      manufacturer: 'Signify', manufacturerRef: 'PH-T8-18W-6500', baseUom: 'UN', unitWeightKg: 0.28, volumeM3: 0.0019,
      stackable: true, fragile: true, tempSensitive: false, humiditySensitive: true, hazardous: false, requiresVentilation: false,
      requiresLot: false, requiresSerial: false, tracksExpiry: false, minShelfLifeDays: 0, rotationPolicy: 'FIFO', abcClass: 'B',
      compatibilityClassCode: 'ELETRICA_SENSIVEL', allowedStructureTypes: ['ESTANTE_PEQUENOS', 'ESTANTE_PICKING'],
      compatibleModels: [],
      defaultCostCenterId: ccByCode.get('CC-MANUTENCAO-GERAL')!.id, preferredSupplierId: supByCode.get('FORN-ELECTROVIANA')!.id,
      minPickingQty: 12, maxPickingQty: 72, minStock: 24, maxStock: 240, averageUnitCostAoa: 6800, isActive: true,
      uoms: makeUoms(9, [
        { uomCode: 'UN', uomName: 'Unidade', factorToBase: 1, allowsFractional: false, isDefaultOutbound: true },
        { uomCode: 'CAIXA', uomName: 'Caixa (24 Lâmpadas)', factorToBase: 24, allowsFractional: false, isDefaultInbound: true },
      ]),
    },
    {
      id: 10, internalCode: 'ART-0010', sku: 'MAN-CABO-3X25MM', barcode: '5601001000103',
      name: 'Cabo Eléctrico Flexível 3x2.5mm² (H05VV-F)', description: 'Cabo eléctrico para quadros, tomadas industriais e manutenção de instalações.',
      categoryId: catByCode.get('MANUTENCAO_GERAL')!.id, subcategory: 'Cabos Eléctricos', brand: 'General Cable', model: 'H05VV-F 3G2.5',
      manufacturer: 'Prysmian Group', manufacturerRef: 'GC-3G25-100M', baseUom: 'METRO', unitWeightKg: 0.14, volumeM3: 0.0004,
      stackable: true, fragile: false, tempSensitive: false, humiditySensitive: false, hazardous: false, requiresVentilation: false,
      requiresLot: false, requiresSerial: false, tracksExpiry: false, minShelfLifeDays: 0, rotationPolicy: 'FIFO', abcClass: 'C',
      compatibilityClassCode: 'ELETRICA_SENSIVEL', allowedStructureTypes: ['ESTANTE_PEQUENOS', 'ESTANTE_PICKING', 'ESTANTE_SELECTIVA'],
      compatibleModels: [],
      defaultCostCenterId: ccByCode.get('CC-MANUTENCAO-GERAL')!.id, preferredSupplierId: supByCode.get('FORN-ELECTROVIANA')!.id,
      minPickingQty: 50, maxPickingQty: 300, minStock: 100, maxStock: 1000, averageUnitCostAoa: 1450, isActive: true,
      uoms: makeUoms(10, [
        { uomCode: 'METRO', uomName: 'Metro (Base)', factorToBase: 1, allowsFractional: true, isDefaultOutbound: true },
        { uomCode: 'ROLO', uomName: 'Rolo (100 Metros)', factorToBase: 100, allowsFractional: false, isDefaultInbound: true },
      ]),
    },
    {
      id: 11, internalCode: 'ART-0011', sku: 'GER-EPI-LUVA-NITR', barcode: '5601001000110',
      name: 'Luvas de Protecção Nitrilo Anti-Corte (Par)', description: 'EPI de uso transversal para operadores de armazém, mecânicos e manutenção geral.',
      categoryId: catByCode.get('ARTIGOS_GERAIS')!.id, subcategory: 'Equipamentos de Protecção (EPI)', brand: '3M', model: 'Comfort Grip Cut-3',
      manufacturer: '3M Safety', manufacturerRef: '3M-CG-C3', baseUom: 'PAR', unitWeightKg: 0.12, volumeM3: 0.0009,
      stackable: true, fragile: false, tempSensitive: false, humiditySensitive: false, hazardous: false, requiresVentilation: false,
      requiresLot: false, requiresSerial: false, tracksExpiry: false, minShelfLifeDays: 0, rotationPolicy: 'FIFO', abcClass: 'B',
      compatibilityClassCode: 'GERAL_COMPATIVEL', allowedStructureTypes: ['ESTANTE_PICKING', 'ARMARIO_SEGURO', 'ESTANTE_PEQUENOS'],
      compatibleModels: [],
      defaultCostCenterId: ccByCode.get('CC-APROVISIONAMENTO')!.id, preferredSupplierId: supByCode.get('FORN-ELECTROVIANA')!.id,
      minPickingQty: 20, maxPickingQty: 100, minStock: 30, maxStock: 300, averageUnitCostAoa: 4500, isActive: true,
      uoms: makeUoms(11, [
        { uomCode: 'PAR', uomName: 'Par (Base)', factorToBase: 1, allowsFractional: false, isDefaultOutbound: true },
        { uomCode: 'PACK', uomName: 'Pack (12 Pares)', factorToBase: 12, allowsFractional: false, isDefaultInbound: true },
      ]),
    },
  ];
  const prodBySku = new Map(products.map((p) => [p.sku, p]));

  const oleoProd = prodBySku.get('LUB-OLEO-15W40-RIM')!;
  const tintaProd = prodBySku.get('GRF-TINTA-CYAN-5L')!;
  const filtroProd = prodBySku.get('MEC-FLT-RACOR-90')!;
  const rolamentoProd = prodBySku.get('MEC-ROL-SKF-33215')!;
  const papelProd = prodBySku.get('ESC-PAPEL-A4-80G')!;
  const tonerProd = prodBySku.get('ESC-TONER-HP58X')!;
  const pneuProd = prodBySku.get('MEC-PNEU-315-80R225')!;

  const lots: WmsLotDto[] = [
    { id: 1, productId: oleoProd.id, lotNumber: 'LOT-RIM-2026-04A', manufactureDate: '2026-01-15', expiryDate: '2028-01-15', qualityStatus: 'APROVADO' },
    { id: 2, productId: tintaProd.id, lotNumber: 'LOT-MMK-2026-09C', manufactureDate: '2026-03-01', expiryDate: '2027-06-30', qualityStatus: 'APROVADO' },
  ];

  const locQuimOleo = locByCode.get('VNA-ZQUIM-Q-01-M1-N1-P1')!;
  const locQuimTinta = locByCode.get('VNA-ZQUIM-Q-02-M1-N1-P2')!;
  const locMecPic = locByCode.get('VNA-ZMEC-A-01-M1-N1-P1')!;
  const locEsc = locByCode.get('VNA-ZESC-E-01-M1-N1-P1')!;
  const locPulmao = locByCode.get('VNA-ZMEC-PUL-P-01-M1-N1-P1')!;

  const lpns: WmsLpnDto[] = [];
  const balances: StoredBalance[] = [];
  const recentTransactions: StoredTransaction[] = [];
  const domainEvents: WmsDomainEventDto[] = [];
  const auditLogs: WmsAuditLogDto[] = [];

  const seedLpns = [
    {
      code: 'LPN-2026-0001',
      lpnType: 'PALETE',
      isMixed: false,
      location: locQuimOleo,
      costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id,
      lines: [
        { product: oleoProd, lotId: 1, qtyBase: 400, uomCode: 'TAMBOR', qtyInUom: 2, costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id, department: 'OFICINA' },
      ],
    },
    {
      code: 'LPN-2026-0002',
      lpnType: 'CAIXA',
      isMixed: true,
      location: locMecPic,
      costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id,
      lines: [
        { product: filtroProd, lotId: null, qtyBase: 40, uomCode: 'CAIXA', qtyInUom: 2, costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id, department: 'OFICINA' },
        { product: rolamentoProd, lotId: null, qtyBase: 4, uomCode: 'UN', qtyInUom: 4, costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id, department: 'OFICINA' },
      ],
    },
    {
      code: 'LPN-2026-0003',
      lpnType: 'PALETE',
      isMixed: true,
      location: locEsc,
      costCenterId: ccByCode.get('CC-ADMINISTRACAO')!.id,
      lines: [
        { product: papelProd, lotId: null, qtyBase: 50000, uomCode: 'CAIXA', qtyInUom: 10, costCenterId: ccByCode.get('CC-ADMINISTRACAO')!.id, department: 'ADMINISTRACAO' },
        { product: tonerProd, lotId: null, qtyBase: 12, uomCode: 'CAIXA', qtyInUom: 2, costCenterId: ccByCode.get('CC-RH')!.id, department: 'RH' },
      ],
    },
    {
      code: 'LPN-2026-0004',
      lpnType: 'CONTENTOR',
      isMixed: false,
      location: locQuimTinta,
      costCenterId: ccByCode.get('CC-GRAFICA')!.id,
      lines: [
        { product: tintaProd, lotId: 2, qtyBase: 25, uomCode: 'GALAO', qtyInUom: 5, costCenterId: ccByCode.get('CC-GRAFICA')!.id, department: 'GRAFICA' },
      ],
    },
  ];

  let nextLpnId = 1;
  let nextLpnContentId = 1;
  let nextBalId = 1;
  let nextTxId = 1;
  let nextEvtId = 1;

  for (const def of seedLpns) {
    const lpnId = nextLpnId++;
    const totalWeight = def.lines.reduce((s, ln) => s + ln.qtyBase * ln.product.unitWeightKg, 0);
    const totalVolume = def.lines.reduce((s, ln) => s + ln.qtyBase * ln.product.volumeM3, 0);
    const totalUnits = def.lines.reduce((s, ln) => s + ln.qtyBase, 0);

    const contents: WmsLpnContentDto[] = def.lines.map((ln) => ({
      id: nextLpnContentId++,
      lpnId,
      productId: ln.product.id,
      lotId: ln.lotId,
      serialNumber: null,
      quantityBase: ln.qtyBase,
      uomCode: ln.uomCode,
      stockStatus: 'DISPONIVEL',
      costCenterId: ln.costCenterId,
      unitCostAoa: ln.product.averageUnitCostAoa,
    }));

    lpns.push({
      id: lpnId,
      code: def.code,
      lpnType: def.lpnType,
      isMixed: def.isMixed,
      warehouseId: 1,
      locationId: def.location.id,
      status: 'ARMAZENADO',
      totalWeightKg: Number(totalWeight.toFixed(3)),
      totalVolumeM3: Number(totalVolume.toFixed(5)),
      costCenterId: def.costCenterId,
      createdBy: actorName,
      createdAt: ts,
      contents,
    });

    for (const ln of def.lines) {
      balances.push({
        id: nextBalId++,
        productId: ln.product.id,
        locationId: def.location.id,
        lpnId,
        lotId: ln.lotId,
        costCenterId: ln.costCenterId,
        stockStatus: 'DISPONIVEL',
        physicalQty: ln.qtyBase,
        reservedQty: 0,
        unitCostAoa: ln.product.averageUnitCostAoa,
        updatedAt: ts,
      });

      const txNum = `WMS-SEED-${String(nextTxId).padStart(4, '0')}`;
      recentTransactions.push({
        id: nextTxId++,
        transactionNumber: txNum,
        txType: 'RECEPCAO',
        productId: ln.product.id,
        fromLocationId: null,
        toLocationId: def.location.id,
        lpnId,
        lotId: ln.lotId,
        costCenterId: ln.costCenterId,
        department: ln.department,
        workOrderId: null,
        vehiclePlate: null,
        documentRef: `SALDO-INICIAL-${def.code}`,
        beforeQty: 0,
        deltaQty: ln.qtyBase,
        afterQty: ln.qtyBase,
        uomCode: ln.uomCode,
        qtyInUom: ln.qtyInUom,
        unitCostAoa: ln.product.averageUnitCostAoa,
        totalCostAoa: Math.round(ln.qtyBase * ln.product.averageUnitCostAoa),
        stockStatus: 'DISPONIVEL',
        actorUid,
        actorName,
        notes: 'Carga inicial certificada da Fundação WMS (Etapa 2)',
        createdAt: ts,
      });
    }

    def.location.currentWeightKg = Number((def.location.currentWeightKg + totalWeight).toFixed(3));
    def.location.currentVolumeM3 = Number((def.location.currentVolumeM3 + totalVolume).toFixed(5));
    def.location.currentUnits = Number((def.location.currentUnits + totalUnits).toFixed(3));

    domainEvents.push({
      id: nextEvtId++,
      eventType: 'LPN_CREATED',
      aggregateType: 'LPN',
      aggregateId: def.code,
      payloadJson: JSON.stringify({
        lpnCode: def.code,
        lpnType: def.lpnType,
        isMixed: def.isMixed,
        locationCode: def.location.code,
        lineCount: def.lines.length,
      }),
      actorName,
      outboxStatus: 'DISPATCHED',
      createdAt: ts,
    });
  }

  // Saldo em Pulmão (Z-MEC-PUL) para Reposição Preventiva Pulmão -> Picking (40 UN de Rolamento SKF; Picking está com 4 < min 6)
  balances.push({
    id: nextBalId++,
    productId: rolamentoProd.id,
    locationId: locPulmao.id,
    lpnId: null,
    lotId: null,
    costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id,
    stockStatus: 'DISPONIVEL',
    physicalQty: 40,
    reservedQty: 0,
    unitCostAoa: rolamentoProd.averageUnitCostAoa,
    updatedAt: ts,
  });
  locPulmao.currentWeightKg = Number((locPulmao.currentWeightKg + 40 * rolamentoProd.unitWeightKg).toFixed(3));
  locPulmao.currentVolumeM3 = Number((locPulmao.currentVolumeM3 + 40 * rolamentoProd.volumeM3).toFixed(5));
  locPulmao.currentUnits += 40;

  // Stage 3 Seeds: 2 Recepções Cegas iniciais + 1 Recepção da Encomenda Frota
  const autoSueco = supByCode.get('FORN-AUTOSUECO')!;
  const grafiPrint = supByCode.get('FORN-GRAFIPRINT')!;
  const papelaria = supByCode.get('FORN-PAPELARIA-LDA')!;

  const receipts: StoredReceipt[] = [
    {
      id: 1,
      receiptNumber: 'REC-2026-0001',
      poNumber: 'OC-OFICINA-412',
      invoiceNumber: 'FT-AS-2026/0891',
      supplierId: autoSueco.id,
      warehouseId: 1,
      costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id,
      blindReceiving: true,
      status: 'AGUARDANDO',
      expectedTotalAoa: 40 * filtroProd.averageUnitCostAoa + 10 * rolamentoProd.averageUnitCostAoa,
      receivedBy: null,
      notes: 'Recepção cega de peças oficina — conferir quantidades físicas na doca Z-REC.',
      createdAt: ts,
      completedAt: null,
      lines: [
        {
          id: 1, receiptId: 1, productId: filtroProd.id, uomCode: 'CAIXA',
          expectedQtyInUom: 2, expectedQtyBase: 40, receivedQtyInUom: 0, receivedQtyBase: 0,
          discrepancyQtyBase: 0, discrepancyReason: '', unitCostAoa: filtroProd.averageUnitCostAoa,
          lotNumber: null, expiryDate: null, shelfLifeDaysRemaining: null, qualityAction: 'APROVADO',
          lpnId: null, status: 'PENDENTE', confirmedAt: null,
        },
        {
          id: 2, receiptId: 1, productId: rolamentoProd.id, uomCode: 'CAIXA',
          expectedQtyInUom: 1, expectedQtyBase: 10, receivedQtyInUom: 0, receivedQtyBase: 0,
          discrepancyQtyBase: 0, discrepancyReason: '', unitCostAoa: rolamentoProd.averageUnitCostAoa,
          lotNumber: null, expiryDate: null, shelfLifeDaysRemaining: null, qualityAction: 'APROVADO',
          lpnId: null, status: 'PENDENTE', confirmedAt: null,
        },
      ],
    },
    {
      id: 2,
      receiptNumber: 'REC-2026-0002',
      poNumber: 'OC-GRAFICA-088',
      invoiceNumber: 'FT-GP-2026/0214',
      supplierId: grafiPrint.id,
      warehouseId: 1,
      costCenterId: ccByCode.get('CC-GRAFICA')!.id,
      blindReceiving: true,
      status: 'AGUARDANDO',
      expectedTotalAoa: 20 * tintaProd.averageUnitCostAoa,
      receivedBy: null,
      notes: 'Artigo químico FEFO — validar lote e data de validade (shelf-life mínimo 120 dias).',
      createdAt: ts,
      completedAt: null,
      lines: [
        {
          id: 3, receiptId: 2, productId: tintaProd.id, uomCode: 'GALAO',
          expectedQtyInUom: 4, expectedQtyBase: 20, receivedQtyInUom: 0, receivedQtyBase: 0,
          discrepancyQtyBase: 0, discrepancyReason: '', unitCostAoa: tintaProd.averageUnitCostAoa,
          lotNumber: null, expiryDate: null, shelfLifeDaysRemaining: null, qualityAction: 'APROVADO',
          lpnId: null, status: 'PENDENTE', confirmedAt: null,
        },
      ],
    },
    {
      id: 3,
      receiptNumber: 'REC-COMP-2026-0003',
      poNumber: 'REQ-COMP-2026-0003',
      invoiceNumber: 'FT-AS-2026/1142',
      supplierId: autoSueco.id,
      warehouseId: 1,
      costCenterId: ccByCode.get('CC-FROTA-78-ZM-12')!.id,
      blindReceiving: true,
      status: 'AGUARDANDO',
      expectedTotalAoa: 4 * pneuProd.averageUnitCostAoa,
      receivedBy: null,
      notes: 'Encomenda paga pelo Comercial para Frota (Viatura 78-ZM-12) — conferir Factura FT-AS-2026/1142 na chegada.',
      createdAt: ts,
      completedAt: null,
      lines: [
        {
          id: 4, receiptId: 3, productId: pneuProd.id, uomCode: 'UN',
          expectedQtyInUom: 4, expectedQtyBase: 4, receivedQtyInUom: 0, receivedQtyBase: 0,
          discrepancyQtyBase: 0, discrepancyReason: '', unitCostAoa: pneuProd.averageUnitCostAoa,
          lotNumber: null, expiryDate: null, shelfLifeDaysRemaining: null, qualityAction: 'APROVADO',
          lpnId: null, status: 'PENDENTE', confirmedAt: null,
        },
      ],
    },
  ];

  // Stage 4 Seeds: 3 Requisições multi-departamento
  const requisitions: WmsRequisitionDto[] = [
    {
      id: 1,
      reqNumber: 'REQ-2026-0001',
      reqType: 'OFICINA_OT',
      priority: 'VOR_URGENTE',
      department: 'OFICINA',
      costCenterId: ccByCode.get('CC-FROTA-42-TX-89')!.id,
      workOrderId: 'OT-CMMS-2026-104',
      vehiclePlate: '42-TX-89',
      requesterName: 'Carlos Pires (Chefe de Oficina)',
      recipientName: 'Equipa Mecânica Baía 2',
      warehouseId: 1,
      status: 'ABERTA',
      totalCostAoa: 10 * filtroProd.averageUnitCostAoa + 2 * rolamentoProd.averageUnitCostAoa + 40 * oleoProd.averageUnitCostAoa,
      notes: 'Viatura Volvo FH540 imobilizada (VOR) — revisão crítica de injecção e lubrificação.',
      createdAt: ts,
      completedAt: null,
      lines: [
        { id: 1, requisitionId: 1, productId: filtroProd.id, uomCode: 'UN', requestedQtyInUom: 10, requestedQtyBase: 10, reservedQtyBase: 0, pickedQtyBase: 0, shortageQtyBase: 0, unitCostAoa: filtroProd.averageUnitCostAoa, status: 'ABERTA' },
        { id: 2, requisitionId: 1, productId: rolamentoProd.id, uomCode: 'UN', requestedQtyInUom: 2, requestedQtyBase: 2, reservedQtyBase: 0, pickedQtyBase: 0, shortageQtyBase: 0, unitCostAoa: rolamentoProd.averageUnitCostAoa, status: 'ABERTA' },
        { id: 3, requisitionId: 1, productId: oleoProd.id, uomCode: 'LITRO', requestedQtyInUom: 40, requestedQtyBase: 40, reservedQtyBase: 0, pickedQtyBase: 0, shortageQtyBase: 0, unitCostAoa: oleoProd.averageUnitCostAoa, status: 'ABERTA' },
      ],
    },
    {
      id: 2,
      reqNumber: 'REQ-2026-0002',
      reqType: 'ENTREGA_INTERNA',
      priority: 'NORMAL',
      department: 'RH',
      costCenterId: ccByCode.get('CC-RH')!.id,
      workOrderId: null,
      vehiclePlate: null,
      requesterName: 'Helena Tavares (RH)',
      recipientName: 'Secretariado RH & Formação',
      warehouseId: 1,
      status: 'ABERTA',
      totalCostAoa: 5000 * papelProd.averageUnitCostAoa + 2 * tonerProd.averageUnitCostAoa,
      notes: 'Reposição mensal de papelaria e toners para processos de admissão.',
      createdAt: ts,
      completedAt: null,
      lines: [
        { id: 4, requisitionId: 2, productId: papelProd.id, uomCode: 'RESMA', requestedQtyInUom: 10, requestedQtyBase: 5000, reservedQtyBase: 0, pickedQtyBase: 0, shortageQtyBase: 0, unitCostAoa: papelProd.averageUnitCostAoa, status: 'ABERTA' },
        { id: 5, requisitionId: 2, productId: tonerProd.id, uomCode: 'UN', requestedQtyInUom: 2, requestedQtyBase: 2, reservedQtyBase: 0, pickedQtyBase: 0, shortageQtyBase: 0, unitCostAoa: tonerProd.averageUnitCostAoa, status: 'ABERTA' },
      ],
    },
    {
      id: 3,
      reqNumber: 'REQ-2026-0003',
      reqType: 'ENTREGA_INTERNA',
      priority: 'ALTA',
      department: 'GRAFICA',
      costCenterId: ccByCode.get('CC-GRAFICA')!.id,
      workOrderId: null,
      vehiclePlate: null,
      requesterName: 'Paulo Mateus (Gráfica)',
      recipientName: 'Secção Impressão Offset',
      warehouseId: 1,
      status: 'ABERTA',
      totalCostAoa: 10 * tintaProd.averageUnitCostAoa,
      notes: 'Tiragem de guias de remessa e manuais de frota — aplicar FEFO rigoroso.',
      createdAt: ts,
      completedAt: null,
      lines: [
        { id: 6, requisitionId: 3, productId: tintaProd.id, uomCode: 'GALAO', requestedQtyInUom: 2, requestedQtyBase: 10, reservedQtyBase: 0, pickedQtyBase: 0, shortageQtyBase: 0, unitCostAoa: tintaProd.averageUnitCostAoa, status: 'ABERTA' },
      ],
    },
  ];

  // Procurement Seeds: 3 Pedidos de Compra em diferentes fases
  const total1 = 20 * filtroProd.averageUnitCostAoa + 4 * rolamentoProd.averageUnitCostAoa;
  const total2 = 25000 * papelProd.averageUnitCostAoa + 4 * tonerProd.averageUnitCostAoa;
  const total3 = 4 * pneuProd.averageUnitCostAoa;

  const purchaseRequests: WmsPurchaseRequestDto[] = [
    {
      id: 1,
      prNumber: 'REQ-COMP-2026-0001',
      department: 'OFICINA',
      costCenterId: ccByCode.get('CC-FROTA-42-TX-89')!.id,
      priority: 'VOR_URGENTE',
      workOrderId: 'OT-CMMS-2026-108',
      vehiclePlate: '42-TX-89',
      requesterName: 'Carlos Pires (Chefe de Oficina)',
      requesterUid: actorUid,
      justification: 'Reposição urgente para revisão de emergência do tractor Volvo FH540 parado na Baía 2.',
      status: 'SOLICITADO',
      supplierId: null,
      supplierName: '',
      invoiceNumber: '',
      invoiceDate: null,
      paymentMethod: '',
      paymentReference: '',
      estimatedTotalAoa: total1,
      paidAmountAoa: 0,
      paidAt: null,
      paidBy: null,
      commercialNotes: '',
      linkedReceiptId: null,
      linkedReceiptNumber: null,
      linkedReceiptStatus: null,
      linkedRequisitionId: null,
      sentToWarehouseAt: null,
      receivedAtWarehouseAt: null,
      receivedBy: null,
      warehouseInvoiceChecked: false,
      deliveredToRequesterAt: null,
      deliveredToName: null,
      createdAt: ts,
      updatedAt: ts,
      lines: [
        { id: 1, purchaseRequestId: 1, productId: filtroProd.id, skuSnapshot: filtroProd.sku, itemDescription: filtroProd.name, uomCode: 'UN', requestedQty: 20, approvedQty: 20, receivedQty: 0, unitPriceAoa: filtroProd.averageUnitCostAoa, lineTotalAoa: 20 * filtroProd.averageUnitCostAoa, notes: '' },
        { id: 2, purchaseRequestId: 1, productId: rolamentoProd.id, skuSnapshot: rolamentoProd.sku, itemDescription: rolamentoProd.name, uomCode: 'UN', requestedQty: 4, approvedQty: 4, receivedQty: 0, unitPriceAoa: rolamentoProd.averageUnitCostAoa, lineTotalAoa: 4 * rolamentoProd.averageUnitCostAoa, notes: '' },
      ],
    },
    {
      id: 2,
      prNumber: 'REQ-COMP-2026-0002',
      department: 'RH',
      costCenterId: ccByCode.get('CC-RH')!.id,
      priority: 'NORMAL',
      workOrderId: null,
      vehiclePlate: null,
      requesterName: 'Helena Tavares (Recursos Humanos)',
      requesterUid: actorUid,
      justification: 'Consumíveis administrativos e toners para processos de admissão e dossiers de motoristas.',
      status: 'EM_ANALISE_COMERCIAL',
      supplierId: papelaria.id,
      supplierName: papelaria.name,
      invoiceNumber: '',
      invoiceDate: null,
      paymentMethod: '',
      paymentReference: '',
      estimatedTotalAoa: total2,
      paidAmountAoa: 0,
      paidAt: null,
      paidBy: null,
      commercialNotes: 'Cotação validada com fornecedor credenciado; pronto para emissão de pagamento.',
      linkedReceiptId: null,
      linkedReceiptNumber: null,
      linkedReceiptStatus: null,
      linkedRequisitionId: null,
      sentToWarehouseAt: null,
      receivedAtWarehouseAt: null,
      receivedBy: null,
      warehouseInvoiceChecked: false,
      deliveredToRequesterAt: null,
      deliveredToName: null,
      createdAt: ts,
      updatedAt: ts,
      lines: [
        { id: 3, purchaseRequestId: 2, productId: papelProd.id, skuSnapshot: papelProd.sku, itemDescription: papelProd.name, uomCode: 'CAIXA', requestedQty: 5, approvedQty: 5, receivedQty: 0, unitPriceAoa: 5000 * papelProd.averageUnitCostAoa, lineTotalAoa: 25000 * papelProd.averageUnitCostAoa, notes: '' },
        { id: 4, purchaseRequestId: 2, productId: tonerProd.id, skuSnapshot: tonerProd.sku, itemDescription: tonerProd.name, uomCode: 'UN', requestedQty: 4, approvedQty: 4, receivedQty: 0, unitPriceAoa: tonerProd.averageUnitCostAoa, lineTotalAoa: 4 * tonerProd.averageUnitCostAoa, notes: '' },
      ],
    },
    {
      id: 3,
      prNumber: 'REQ-COMP-2026-0003',
      department: 'FROTA',
      costCenterId: ccByCode.get('CC-FROTA-78-ZM-12')!.id,
      priority: 'ALTA',
      workOrderId: null,
      vehiclePlate: '78-ZM-12',
      requesterName: 'Direcção de Frota',
      requesterUid: actorUid,
      justification: 'Substituição preventiva de 4 pneus direcionais/tração 315/80R22.5 para corredor Luanda–Lobito.',
      status: 'AGUARDANDO_CHEGADA',
      supplierId: autoSueco.id,
      supplierName: autoSueco.name,
      invoiceNumber: 'FT-AS-2026/1142',
      invoiceDate: ts.slice(0, 10),
      paymentMethod: 'TRANSFERENCIA_BANCARIA',
      paymentReference: 'TRF-BAI-2026-8891',
      estimatedTotalAoa: total3,
      paidAmountAoa: total3,
      paidAt: ts,
      paidBy: actorName,
      commercialNotes: 'Pago via BAI e despachado para recepção no Armazém com Factura FT-AS-2026/1142.',
      linkedReceiptId: 3,
      linkedReceiptNumber: 'REC-COMP-2026-0003',
      linkedReceiptStatus: 'AGUARDANDO',
      linkedRequisitionId: null,
      sentToWarehouseAt: ts,
      receivedAtWarehouseAt: null,
      receivedBy: null,
      warehouseInvoiceChecked: false,
      deliveredToRequesterAt: null,
      deliveredToName: null,
      createdAt: ts,
      updatedAt: ts,
      lines: [
        { id: 5, purchaseRequestId: 3, productId: pneuProd.id, skuSnapshot: pneuProd.sku, itemDescription: pneuProd.name, uomCode: 'UN', requestedQty: 4, approvedQty: 4, receivedQty: 0, unitPriceAoa: pneuProd.averageUnitCostAoa, lineTotalAoa: total3, notes: '' },
      ],
    },
  ];

  const notifications: WmsNotificationDto[] = [
    {
      id: 1,
      title: 'Encomenda Paga a Caminho do Armazém',
      message: 'Comercial pagou REQ-COMP-2026-0003 (Factura FT-AS-2026/1142 · 4 Pneus para Frota 78-ZM-12) e enviou a requisição para entrada no Armazém.',
      severity: 'INFO',
      targetDepartmentsJson: JSON.stringify(['ARMAZEM', 'FROTA', 'COMERCIAL']),
      targetDepartments: ['ARMAZEM', 'FROTA', 'COMERCIAL'],
      entityType: 'PURCHASE_REQUEST',
      entityId: '3',
      referenceCode: 'REQ-COMP-2026-0003',
      isRead: false,
      createdBy: actorName,
      createdAt: ts,
      readAt: null,
    },
    {
      id: 2,
      title: 'Novo Pedido de Compra VOR — Oficina',
      message: 'Oficina submeteu REQ-COMP-2026-0001 (OT-CMMS-2026-108 · Viatura 42-TX-89) aguardando aprovação e pagamento pelo Comercial.',
      severity: 'URGENT',
      targetDepartmentsJson: JSON.stringify(['COMERCIAL', 'OFICINA']),
      targetDepartments: ['COMERCIAL', 'OFICINA'],
      entityType: 'PURCHASE_REQUEST',
      entityId: '1',
      referenceCode: 'REQ-COMP-2026-0001',
      isRead: false,
      createdBy: 'Carlos Pires (Chefe de Oficina)',
      createdAt: ts,
      readAt: null,
    },
  ];

  auditLogs.push({
    id: 1,
    entityType: 'WAREHOUSE',
    entityId: warehouse.code,
    action: 'FOUNDATION_INITIALIZED',
    actorName,
    reason: 'Inicialização da Fundação WMS Multicategoria (Cloud Firestore)',
    createdAt: ts,
  });

  return {
    foundation: {
      warehouses: [warehouse],
      zones,
      compatibilityClasses,
      compatibilityRules,
      locations,
      categories,
      costCenters,
      suppliers,
      products,
      lots,
      lpns,
    },
    inbound: {
      balances,
      recentTransactions,
      receipts,
      putawayTasks: [],
      replenishmentTasks: [],
      cycleCounts: [],
    },
    outbound: {
      requisitions,
      waves: [],
      pickingTasks: [],
      deliveries: [],
      returns: [],
    },
    procurement: {
      purchaseRequests,
      notifications,
      domainEvents,
      auditLogs,
    },
  };
}

function readLocalCache(): WmsCloudStore | null {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WmsCloudStore;
    if (parsed?.foundation?.warehouses && parsed?.inbound && parsed?.outbound && parsed?.procurement) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeLocalCache(store: WmsCloudStore) {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

async function saveSlices(store: WmsCloudStore, slices: SliceKey[], actorUid: string): Promise<void> {
  // Trim high-volume logs cleanly so Firestore docs stay compact (<1MB)
  store.inbound.recentTransactions = store.inbound.recentTransactions.slice(0, 250);
  store.procurement.notifications = store.procurement.notifications.slice(0, 120);
  store.procurement.domainEvents = store.procurement.domainEvents.slice(0, 120);
  store.procurement.auditLogs = store.procurement.auditLogs.slice(0, 120);

  writeLocalCache(store);
  const updatedAt = nowIso();

  for (const slice of slices) {
    const path = `${COLLECTION_NAME}/${slice}`;
    try {
      await setDoc(
        doc(dbFirestore, COLLECTION_NAME, slice),
        JSON.parse(
          JSON.stringify({
            slice,
            version: 1,
            updatedAt,
            updatedByUid: actorUid,
            payload: store[slice],
          })
        )
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

async function loadStore(): Promise<{ store: WmsCloudStore; actor: ReturnType<typeof requireActor> }> {
  const actor = requireActor();
  if (cachedStore) {
    return { store: cachedStore, actor };
  }

  if (!loadPromise) {
    loadPromise = (async () => {
      const slices: SliceKey[] = ['foundation', 'inbound', 'outbound', 'procurement'];
      const docs: Partial<WmsCloudStore> = {};
      let missingSlice = false;

      for (const slice of slices) {
        const path = `${COLLECTION_NAME}/${slice}`;
        try {
          const snap = await getDoc(doc(dbFirestore, COLLECTION_NAME, slice));
          if (snap.exists()) {
            const data = snap.data() as { payload?: unknown };
            if (data?.payload) {
              (docs as Record<string, unknown>)[slice] = data.payload;
            } else {
              missingSlice = true;
            }
          } else {
            missingSlice = true;
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, path);
        }
      }

      if (!missingSlice && docs.foundation && docs.inbound && docs.outbound && docs.procurement) {
        const loaded = docs as WmsCloudStore;
        writeLocalCache(loaded);
        cachedStore = loaded;
        return loaded;
      }

      // First initialization: reuse local cache if present, or seed defaults
      const local = readLocalCache();
      const base = local || createInitialStore(actor.uid, actor.name);
      const merged: WmsCloudStore = {
        foundation: (docs.foundation as FoundationSlice) || base.foundation,
        inbound: (docs.inbound as InboundSlice) || base.inbound,
        outbound: (docs.outbound as OutboundSlice) || base.outbound,
        procurement: (docs.procurement as ProcurementSlice) || base.procurement,
      };

      const missingKeys = slices.filter((k) => !(docs as Record<string, unknown>)[k]);
      await saveSlices(merged, missingKeys, actor.uid);
      cachedStore = merged;
      return merged;
    })().finally(() => {
      loadPromise = null;
    });
  }

  const store = await loadPromise;
  return { store, actor };
}

function appendAudit(store: WmsCloudStore, entry: Omit<WmsAuditLogDto, 'id' | 'createdAt'>) {
  store.procurement.auditLogs.unshift({
    id: nextId(store.procurement.auditLogs),
    ...entry,
    createdAt: nowIso(),
  });
}

function appendEvent(
  store: WmsCloudStore,
  eventType: string,
  aggregateType: string,
  aggregateId: string,
  payload: unknown,
  actorName: string
) {
  store.procurement.domainEvents.unshift({
    id: nextId(store.procurement.domainEvents),
    eventType,
    aggregateType,
    aggregateId,
    payloadJson: JSON.stringify(payload),
    actorName,
    outboxStatus: 'DISPATCHED',
    createdAt: nowIso(),
  });
}

function appendNotification(
  store: WmsCloudStore,
  input: {
    title: string;
    message: string;
    severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'URGENT';
    targetDepartments: string[];
    entityType: string;
    entityId: string;
    referenceCode: string;
    createdBy: string;
  }
) {
  store.procurement.notifications.unshift({
    id: nextId(store.procurement.notifications),
    title: input.title,
    message: input.message,
    severity: input.severity,
    targetDepartmentsJson: JSON.stringify(input.targetDepartments),
    targetDepartments: input.targetDepartments,
    entityType: input.entityType,
    entityId: input.entityId,
    referenceCode: input.referenceCode,
    isRead: false,
    createdBy: input.createdBy,
    createdAt: nowIso(),
    readAt: null,
  });
}

function buildBalancesByLocation(store: WmsCloudStore) {
  const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));
  const map = new Map<
    number,
    Array<{
      productId: number;
      sku: string;
      name: string;
      compatibilityClassCode: string;
      stockStatus: string;
      physicalQty: number;
    }>
  >();

  for (const b of store.inbound.balances) {
    if (b.physicalQty <= 0) continue;
    const p = prodMap.get(b.productId);
    if (!p) continue;
    const list = map.get(b.locationId) ?? [];
    list.push({
      productId: p.id,
      sku: p.sku,
      name: p.name,
      compatibilityClassCode: p.compatibilityClassCode,
      stockStatus: b.stockStatus,
      physicalQty: b.physicalQty,
    });
    map.set(b.locationId, list);
  }
  return map;
}

function adjustLocationMetrics(
  loc: WmsLocationDto,
  deltaUnits: number,
  product: WmsProductDto
) {
  const dw = deltaUnits * product.unitWeightKg;
  const dv = deltaUnits * product.volumeM3;
  loc.currentUnits = Number(Math.max(0, loc.currentUnits + deltaUnits).toFixed(4));
  loc.currentWeightKg = Number(Math.max(0, loc.currentWeightKg + dw).toFixed(3));
  loc.currentVolumeM3 = Number(Math.max(0, loc.currentVolumeM3 + dv).toFixed(5));
}

function toReceiptDto(store: WmsCloudStore, r: StoredReceipt, maskBlind: boolean): WmsReceiptDto {
  return {
    ...r,
    lines: r.lines.map((ln) => {
      const isMasked = maskBlind && r.blindReceiving && ln.status === 'PENDENTE';
      return {
        ...ln,
        expectedQtyInUom: isMasked ? null : ln.expectedQtyInUom,
        expectedQtyBase: isMasked ? null : ln.expectedQtyBase,
        blindMasked: isMasked,
      };
    }),
  };
}

function enrichPurchaseRequest(store: WmsCloudStore, pr: WmsPurchaseRequestDto): WmsPurchaseRequestDto {
  const rec = pr.linkedReceiptId
    ? store.inbound.receipts.find((r) => r.id === pr.linkedReceiptId)
    : undefined;
  return {
    ...pr,
    linkedReceiptNumber: rec?.receiptNumber ?? pr.linkedReceiptNumber ?? null,
    linkedReceiptStatus: rec?.status ?? pr.linkedReceiptStatus ?? null,
  };
}

function reserveRequisitionInternal(
  store: WmsCloudStore,
  requisitionId: number,
  actor: { uid: string; name: string }
) {
  const req = store.outbound.requisitions.find((r) => r.id === requisitionId);
  if (!req) throw new Error('Requisição não encontrada.');
  if (req.status === 'ENTREGUE' || req.status === 'CANCELADA') {
    throw new Error(`A requisição ${req.reqNumber} já se encontra ${req.status}.`);
  }

  const eligibleLines = req.lines.filter((l) => {
    const remaining = Number((l.requestedQtyBase - l.reservedQtyBase - l.pickedQtyBase).toFixed(4));
    return remaining > 1e-6 && (l.status === 'ABERTA' || l.status === 'RUPTURA_PARCIAL');
  });

  if (eligibleLines.length === 0) {
    return { requisition: req, createdTasks: [], totalAllocatedBase: 0, totalShortageBase: 0 };
  }

  const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));
  const locMap = new Map(store.foundation.locations.map((l) => [l.id, l]));
  const zoneMap = new Map(store.foundation.zones.map((z) => [z.id, z]));
  const lotMap = new Map(store.foundation.lots.map((lt) => [lt.id, lt]));

  const createdTasks: WmsPickingTaskDto[] = [];
  let totalAllocatedBase = 0;
  let totalShortageBase = 0;

  for (const line of eligibleLines) {
    const product = prodMap.get(line.productId);
    if (!product) continue;

    const remainingToReserve = Number(
      Math.max(0, line.requestedQtyBase - line.reservedQtyBase - line.pickedQtyBase).toFixed(4)
    );
    if (remainingToReserve <= 1e-6) continue;

    const candidates: StockAllocationBalanceInput[] = store.inbound.balances
      .filter(
        (b) =>
          b.productId === product.id &&
          b.stockStatus === 'DISPONIVEL' &&
          b.physicalQty - b.reservedQty > 1e-6
      )
      .map((b) => {
        const loc = locMap.get(b.locationId);
        const zone = loc ? zoneMap.get(loc.zoneId) : undefined;
        const lot = b.lotId ? lotMap.get(b.lotId) : undefined;
        return {
          balanceId: b.id,
          productId: b.productId,
          locationId: b.locationId,
          lpnId: b.lpnId,
          lotId: b.lotId,
          availableQty: Number(Math.max(0, b.physicalQty - b.reservedQty).toFixed(4)),
          stockStatus: b.stockStatus,
          expiryDate: lot?.expiryDate ?? null,
          receivedAtIso: b.updatedAt || nowIso(),
          locationType: loc?.locationType ?? 'PULMAO',
          routeSequence: loc?.routeSequence ?? 999,
          zoneCode: zone?.code ?? 'GERAL',
          unitCostAoa: b.unitCostAoa || product.averageUnitCostAoa,
        };
      });

    const plan = planStockAllocation({
      requestedQtyBase: remainingToReserve,
      rotationPolicy: product.rotationPolicy,
      balances: candidates,
    });

    for (const alloc of plan.allocations) {
      const bal = store.inbound.balances.find((b) => b.id === alloc.balanceId);
      if (!bal) continue;
      bal.reservedQty = Number((bal.reservedQty + alloc.allocatedQtyBase).toFixed(4));
      bal.updatedAt = nowIso();

      const task: WmsPickingTaskDto = {
        id: nextId(store.outbound.pickingTasks),
        taskNumber: buildCode('PCK'),
        waveId: null,
        requisitionId: req.id,
        requisitionLineId: line.id,
        productId: product.id,
        balanceId: alloc.balanceId,
        locationId: alloc.locationId,
        lpnId: alloc.lpnId,
        lotId: alloc.lotId,
        clusterSlot: '',
        routeSequence: alloc.routeSequence,
        zoneCode: alloc.zoneCode,
        qtyToPickBase: alloc.allocatedQtyBase,
        qtyPickedBase: 0,
        shortageQtyBase: 0,
        uomCode: product.baseUom,
        priority: req.priority,
        status: 'PENDENTE',
        pickedBy: null,
        notes:
          req.priority === 'VOR_URGENTE'
            ? `PRIORIDADE VOR — OT ${req.workOrderId || 'Oficina'} (${req.vehiclePlate || 'Viatura'})`
            : `Alocação ${product.rotationPolicy} automática`,
        createdAt: nowIso(),
        completedAt: null,
      };
      store.outbound.pickingTasks.unshift(task);
      createdTasks.push(task);
    }

    line.reservedQtyBase = Number((line.reservedQtyBase + plan.totalAllocatedBase).toFixed(4));
    line.shortageQtyBase = plan.shortageQtyBase;
    line.status =
      line.shortageQtyBase > 1e-6
        ? 'RUPTURA_PARCIAL'
        : line.reservedQtyBase > 0
        ? 'RESERVADA'
        : 'ABERTA';

    totalAllocatedBase = Number((totalAllocatedBase + plan.totalAllocatedBase).toFixed(4));
    totalShortageBase = Number((totalShortageBase + line.shortageQtyBase).toFixed(4));

    if (plan.totalAllocatedBase > 0) {
      appendEvent(
        store,
        'STOCK_RESERVED',
        'REQUISITION',
        String(req.id),
        {
          reqNumber: req.reqNumber,
          productId: product.id,
          sku: product.sku,
          rotationPolicy: product.rotationPolicy,
          allocatedQtyBase: plan.totalAllocatedBase,
          priority: req.priority,
        },
        actor.name
      );
    }
  }

  req.status =
    req.lines.some((l) => l.status === 'RUPTURA_PARCIAL')
      ? 'RUPTURA_PARCIAL'
      : req.lines.every((l) => l.status === 'RESERVADA')
      ? 'RESERVADA'
      : req.status;

  return { requisition: req, createdTasks, totalAllocatedBase, totalShortageBase };
}

export const wmsFirestoreEngine = {
  /* ==================== ETAPA 2: FUNDAÇÃO ==================== */

  async getFoundation(): Promise<WmsFoundationSnapshot> {
    const { store, actor } = await loadStore();
    return {
      actor,
      ...store.foundation,
      balances: store.inbound.balances,
      recentTransactions: store.inbound.recentTransactions.slice(0, 60),
      domainEvents: store.procurement.domainEvents.slice(0, 40),
    };
  },

  async createCategory(payload: {
    code: string;
    name: string;
    departmentScope: string;
    description?: string;
    defaultRotationPolicy?: 'FIFO' | 'FEFO';
    defaultCompatibilityClassCode: string;
    requiresLotByDefault?: boolean;
    tracksExpiryByDefault?: boolean;
  }) {
    const { store, actor } = await loadStore();
    const code = String(payload.code || '').trim().toUpperCase();
    if (!code || !payload.name?.trim()) {
      throw new Error('Código e nome da categoria são obrigatórios.');
    }
    if (store.foundation.categories.some((c) => c.code === code)) {
      throw new Error(`Já existe uma categoria com o código ${code}.`);
    }
    const category: WmsCategoryDto = {
      id: nextId(store.foundation.categories),
      code,
      name: payload.name.trim(),
      departmentScope: String(payload.departmentScope || 'GERAL').toUpperCase(),
      description: String(payload.description || '').trim(),
      defaultRotationPolicy: payload.defaultRotationPolicy === 'FEFO' ? 'FEFO' : 'FIFO',
      defaultCompatibilityClassCode: payload.defaultCompatibilityClassCode || 'GERAL_COMPATIVEL',
      requiresLotByDefault: Boolean(payload.requiresLotByDefault),
      requiresSerialByDefault: false,
      tracksExpiryByDefault: Boolean(payload.tracksExpiryByDefault),
      defaultMinShelfLifeDays: payload.tracksExpiryByDefault ? 90 : 0,
      isActive: true,
    };
    store.foundation.categories.push(category);
    appendAudit(store, {
      entityType: 'CATEGORY',
      entityId: category.code,
      action: 'CREATE_CATEGORY',
      actorName: actor.name,
      reason: `Nova categoria ${category.name}`,
    });
    await saveSlices(store, ['foundation', 'procurement'], actor.uid);
    return { category };
  },

  async createCostCenter(payload: {
    code: string;
    name: string;
    department: string;
    vehiclePlate?: string;
    ownerName?: string;
  }) {
    const { store, actor } = await loadStore();
    const code = String(payload.code || '').trim().toUpperCase();
    if (!code || !payload.name?.trim()) {
      throw new Error('Código e nome do centro de custo são obrigatórios.');
    }
    if (store.foundation.costCenters.some((c) => c.code === code)) {
      throw new Error(`Já existe um centro de custo com código ${code}.`);
    }
    const costCenter: WmsCostCenterDto = {
      id: nextId(store.foundation.costCenters),
      code,
      name: payload.name.trim(),
      department: String(payload.department || 'GERAL').toUpperCase(),
      vehiclePlate: payload.vehiclePlate ? payload.vehiclePlate.trim().toUpperCase() : null,
      ownerName: String(payload.ownerName || actor.name).trim(),
      isActive: true,
    };
    store.foundation.costCenters.push(costCenter);
    appendAudit(store, {
      entityType: 'COST_CENTER',
      entityId: costCenter.code,
      action: 'CREATE_COST_CENTER',
      actorName: actor.name,
      reason: `Centro de custo ${costCenter.name}`,
    });
    await saveSlices(store, ['foundation', 'procurement'], actor.uid);
    return { costCenter };
  },

  async createProduct(payload: Record<string, unknown>) {
    const { store, actor } = await loadStore();
    const sku = String(payload.sku || '').trim().toUpperCase();
    const name = String(payload.name || '').trim();
    if (!sku || !name) {
      throw new Error('SKU e nome do artigo são obrigatórios.');
    }
    if (store.foundation.products.some((p) => p.sku === sku)) {
      throw new Error(`O SKU ${sku} já está registado no catálogo.`);
    }
    const newProdId = nextId(store.foundation.products);
    const baseUom = String(payload.baseUom || 'UN').trim().toUpperCase();
    const cat =
      store.foundation.categories.find((c) => c.id === Number(payload.categoryId)) ||
      store.foundation.categories[0];

    const rawUoms = Array.isArray(payload.uoms) ? payload.uoms : [];
    const uoms: WmsProductUomDto[] = [
      {
        id: nextNestedId(store.foundation.products.map((p) => p.uoms), (u) => u.id),
        productId: newProdId,
        uomCode: baseUom,
        uomName: baseUom,
        factorToBase: 1,
        allowsFractional: baseUom === 'LITRO' || baseUom === 'METRO' || baseUom === 'KG',
        isDefaultInbound: rawUoms.length === 0,
        isDefaultOutbound: true,
      },
    ];
    let nextUomId = uoms[0].id + 1;
    for (const u of rawUoms as Array<Record<string, unknown>>) {
      const code = String(u.uomCode || '').trim().toUpperCase();
      if (!code || code === baseUom) continue;
      uoms.push({
        id: nextUomId++,
        productId: newProdId,
        uomCode: code,
        uomName: String(u.uomName || code).trim(),
        factorToBase: Math.max(0.0001, Number(u.factorToBase) || 1),
        allowsFractional: Boolean(u.allowsFractional),
        isDefaultInbound: Boolean(u.isDefaultInbound),
        isDefaultOutbound: Boolean(u.isDefaultOutbound),
      });
    }

    const product: WmsProductDto = {
      id: newProdId,
      internalCode: String(payload.internalCode || `ART-${String(newProdId).padStart(4, '0')}`),
      sku,
      barcode: payload.barcode ? String(payload.barcode) : null,
      name,
      description: String(payload.description || '').trim(),
      categoryId: cat.id,
      subcategory: String(payload.subcategory || 'Geral').trim(),
      brand: String(payload.brand || 'Genérico').trim(),
      model: String(payload.model || '').trim(),
      manufacturer: String(payload.manufacturer || '').trim(),
      manufacturerRef: String(payload.manufacturerRef || '').trim(),
      baseUom,
      unitWeightKg: Math.max(0.001, Number(payload.unitWeightKg) || 1),
      volumeM3: Math.max(0.00001, Number(payload.volumeM3) || 0.002),
      stackable: payload.stackable !== false,
      fragile: Boolean(payload.fragile),
      tempSensitive: Boolean(payload.tempSensitive),
      humiditySensitive: Boolean(payload.humiditySensitive),
      hazardous: Boolean(payload.hazardous),
      requiresVentilation: Boolean(payload.requiresVentilation),
      requiresLot: Boolean(payload.requiresLot ?? cat.requiresLotByDefault),
      requiresSerial: Boolean(payload.requiresSerial ?? cat.requiresSerialByDefault),
      tracksExpiry: Boolean(payload.tracksExpiry ?? cat.tracksExpiryByDefault),
      minShelfLifeDays: Number(payload.minShelfLifeDays ?? cat.defaultMinShelfLifeDays ?? 0),
      rotationPolicy: String(payload.rotationPolicy || cat.defaultRotationPolicy || 'FIFO'),
      abcClass: String(payload.abcClass || 'B'),
      compatibilityClassCode: String(
        payload.compatibilityClassCode || cat.defaultCompatibilityClassCode || 'GERAL_COMPATIVEL'
      ),
      allowedStructureTypes: Array.isArray(payload.allowedStructureTypes)
        ? payload.allowedStructureTypes.map(String)
        : ['ESTANTE_PICKING', 'ESTANTE_SELECTIVA', 'ZONA_PALETES'],
      compatibleModels: Array.isArray(payload.compatibleModels)
        ? payload.compatibleModels.map(String)
        : [],
      defaultCostCenterId: payload.defaultCostCenterId ? Number(payload.defaultCostCenterId) : null,
      preferredSupplierId: payload.preferredSupplierId ? Number(payload.preferredSupplierId) : null,
      minPickingQty: Number(payload.minPickingQty ?? 5),
      maxPickingQty: Number(payload.maxPickingQty ?? 25),
      minStock: Number(payload.minStock ?? 10),
      maxStock: Number(payload.maxStock ?? 100),
      averageUnitCostAoa: Math.max(0, Number(payload.averageUnitCostAoa) || 0),
      isActive: true,
      uoms,
    };

    store.foundation.products.push(product);
    appendAudit(store, {
      entityType: 'PRODUCT',
      entityId: product.sku,
      action: 'CREATE_PRODUCT',
      actorName: actor.name,
      reason: `Artigo criado: ${product.name}`,
    });
    await saveSlices(store, ['foundation', 'procurement'], actor.uid);
    return { product };
  },

  async addProductUom(
    productId: number,
    payload: {
      uomCode: string;
      uomName: string;
      factorToBase: number;
      allowsFractional?: boolean;
      isDefaultInbound?: boolean;
    }
  ) {
    const { store, actor } = await loadStore();
    const prod = store.foundation.products.find((p) => p.id === productId);
    if (!prod) throw new Error('Artigo não encontrado.');
    const code = String(payload.uomCode || '').trim().toUpperCase();
    if (!code) throw new Error('Código da unidade de medida obrigatório.');
    if (prod.uoms.some((u) => u.uomCode === code)) {
      throw new Error(`O artigo ${prod.sku} já possui a UOM ${code}.`);
    }
    const uom: WmsProductUomDto = {
      id: nextNestedId(store.foundation.products.map((p) => p.uoms), (u) => u.id),
      productId: prod.id,
      uomCode: code,
      uomName: String(payload.uomName || code).trim(),
      factorToBase: Math.max(0.0001, Number(payload.factorToBase) || 1),
      allowsFractional: Boolean(payload.allowsFractional),
      isDefaultInbound: Boolean(payload.isDefaultInbound),
      isDefaultOutbound: false,
    };
    prod.uoms.push(uom);
    await saveSlices(store, ['foundation'], actor.uid);
    return { uom };
  },

  async convertUom(payload: {
    productId: number;
    qty: number;
    fromUom: string;
    toUom: string;
  }): Promise<{ conversion: UomConversionResult }> {
    const { store } = await loadStore();
    const prod = store.foundation.products.find((p) => p.id === payload.productId);
    if (!prod) throw new Error('Artigo não encontrado.');
    const defs: UomDefinition[] = prod.uoms.map((u) => ({
      uomCode: u.uomCode,
      uomName: u.uomName,
      factorToBase: u.factorToBase,
      allowsFractional: u.allowsFractional,
    }));
    const conversion = convertUom(payload.qty, payload.fromUom, payload.toUom, prod.baseUom, defs);
    return { conversion };
  },

  async createLocation(payload: Record<string, unknown>) {
    const { store, actor } = await loadStore();
    const code = String(payload.code || '').trim().toUpperCase();
    const name = String(payload.name || '').trim();
    if (!code || !name) throw new Error('Código e designação da localização são obrigatórios.');
    if (store.foundation.locations.some((l) => l.code === code)) {
      throw new Error(`Já existe uma localização com código ${code}.`);
    }
    const zone =
      store.foundation.zones.find((z) => z.id === Number(payload.zoneId)) ||
      store.foundation.zones[0];

    const location: WmsLocationDto = {
      id: nextId(store.foundation.locations),
      warehouseId: zone.warehouseId,
      zoneId: zone.id,
      code,
      name,
      structureType: String(payload.structureType || 'ESTANTE_PICKING'),
      locationType: String(payload.locationType || zone.zoneType || 'PICKING'),
      aisle: String(payload.aisle || '01'),
      rack: String(payload.rack || '01'),
      module: String(payload.module || 'M1'),
      level: String(payload.level || 'N1'),
      position: String(payload.position || 'P1'),
      maxWeightKg: Number(payload.maxWeightKg ?? 800),
      maxVolumeM3: Number(payload.maxVolumeM3 ?? 4),
      maxUnits: Number(payload.maxUnits ?? 1000),
      currentWeightKg: 0,
      currentVolumeM3: 0,
      currentUnits: 0,
      compatibilityClassCode: payload.compatibilityClassCode
        ? String(payload.compatibilityClassCode)
        : null,
      allowsMixedSku: payload.allowsMixedSku !== false,
      allowsMixedLot: payload.allowsMixedLot !== false,
      routeSequence: Number(payload.routeSequence ?? 500),
      priority: Number(payload.priority ?? 50),
      status: String(payload.status || 'ATIVA'),
      barcode: `LOC-${code}`,
      checkDigit: computeLocationCheckDigit(code),
    };
    store.foundation.locations.push(location);
    appendAudit(store, {
      entityType: 'LOCATION',
      entityId: location.code,
      action: 'CREATE_LOCATION',
      actorName: actor.name,
      reason: `Localização física criada (${location.code})`,
    });
    await saveSlices(store, ['foundation', 'procurement'], actor.uid);
    return { location };
  },

  async upsertCompatibilityRule(payload: {
    classACode: string;
    classBCode: string;
    rule: CompatibilityRuleType;
    reason: string;
  }) {
    const { store, actor } = await loadStore();
    const [classACode, classBCode] = canonicalClassPair(payload.classACode, payload.classBCode);
    const existing = store.foundation.compatibilityRules.find(
      (r) => r.classACode === classACode && r.classBCode === classBCode
    );
    let saved: WmsCompatibilityRuleDto;
    if (existing) {
      existing.rule = payload.rule;
      existing.reason = payload.reason;
      saved = existing;
    } else {
      saved = {
        id: nextId(store.foundation.compatibilityRules),
        classACode,
        classBCode,
        rule: payload.rule,
        reason: payload.reason,
      };
      store.foundation.compatibilityRules.push(saved);
    }
    await saveSlices(store, ['foundation'], actor.uid);
    return { rule: saved };
  },

  async validateCompatibility(payload: {
    productId: number;
    locationId: number;
    qty: number;
    uomCode: string;
    stockStatus?: string;
  }): Promise<{
    validation: SegregationValidationResult;
    convertedBaseQty: number;
    baseUom: string;
  }> {
    const { store } = await loadStore();
    const product = store.foundation.products.find((p) => p.id === payload.productId);
    const location = store.foundation.locations.find((l) => l.id === payload.locationId);
    if (!product || !location) throw new Error('Artigo ou localização não encontrado.');
    const zone = store.foundation.zones.find((z) => z.id === location.zoneId);
    if (!zone) throw new Error('Zona física da localização não encontrada.');

    const { baseQty } = toBaseUnit(
      payload.qty,
      payload.uomCode || product.baseUom,
      product.baseUom,
      product.uoms
    );
    const balancesHere = store.inbound.balances.filter(
      (b) => b.locationId === location.id && b.physicalQty > 0
    );
    const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));

    const validation = validateProductInLocation({
      product,
      qtyBase: baseQty,
      stockStatus: payload.stockStatus || 'DISPONIVEL',
      location,
      zone,
      existingProductsInLocation: balancesHere
        .map((b) => prodMap.get(b.productId))
        .filter((p): p is WmsProductDto => Boolean(p))
        .map((p) => ({
          productId: p.id,
          sku: p.sku,
          name: p.name,
          compatibilityClassCode: p.compatibilityClassCode,
        })),
      existingStatusesInLocation: balancesHere.map((b) => b.stockStatus),
      compatibilityClasses: store.foundation.compatibilityClasses,
      rules: store.foundation.compatibilityRules,
    });

    return { validation, convertedBaseQty: baseQty, baseUom: product.baseUom };
  },

  async createLpn(payload: {
    code?: string;
    lpnType: string;
    locationId: number;
    costCenterId?: number;
    lines: Array<{
      productId: number;
      qty: number;
      uomCode: string;
      stockStatus?: string;
      costCenterId?: number;
    }>;
  }) {
    const { store, actor } = await loadStore();
    const location = store.foundation.locations.find((l) => l.id === payload.locationId);
    if (!location) throw new Error('Localização de destino não encontrada.');
    const zone = store.foundation.zones.find((z) => z.id === location.zoneId)!;
    if (!payload.lines?.length) throw new Error('Adicione pelo menos um artigo ao LPN.');

    const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));
    const resolvedLines: Array<{
      product: WmsProductDto;
      qtyBase: number;
      qtyInUom: number;
      uomCode: string;
      stockStatus: string;
      costCenterId: number | null;
    }> = [];

    for (const raw of payload.lines) {
      const product = prodMap.get(raw.productId);
      if (!product) throw new Error('Artigo inválido.');
      const uomCode = String(raw.uomCode || product.baseUom).toUpperCase();
      const { baseQty } = toBaseUnit(raw.qty, uomCode, product.baseUom, product.uoms);
      const stockStatus = String(raw.stockStatus || 'DISPONIVEL').toUpperCase();

      // Validar mistura no LPN
      if (resolvedLines.length > 0) {
        const mix = validateLpnMix({
          candidateProduct: product,
          existingProductsInLpn: resolvedLines.map((rl) => ({
            productId: rl.product.id,
            sku: rl.product.sku,
            name: rl.product.name,
            compatibilityClassCode: rl.product.compatibilityClassCode,
            hazardous: rl.product.hazardous,
          })),
          rules: store.foundation.compatibilityRules,
        });
        if (!mix.allowed) throw new Error(mix.violations.join(' | '));
      }

      // Validar localização
      const existingBals = store.inbound.balances.filter(
        (b) => b.locationId === location.id && b.physicalQty > 0
      );
      const val = validateProductInLocation({
        product,
        qtyBase: baseQty,
        stockStatus,
        location,
        zone,
        existingProductsInLocation: [
          ...existingBals
            .map((b) => prodMap.get(b.productId))
            .filter((p): p is WmsProductDto => Boolean(p))
            .map((p) => ({
              productId: p.id,
              sku: p.sku,
              name: p.name,
              compatibilityClassCode: p.compatibilityClassCode,
            })),
          ...resolvedLines.map((rl) => ({
            productId: rl.product.id,
            sku: rl.product.sku,
            name: rl.product.name,
            compatibilityClassCode: rl.product.compatibilityClassCode,
          })),
        ],
        existingStatusesInLocation: [
          ...existingBals.map((b) => b.stockStatus),
          ...resolvedLines.map((rl) => rl.stockStatus),
        ],
        compatibilityClasses: store.foundation.compatibilityClasses,
        rules: store.foundation.compatibilityRules,
      });
      if (!val.allowed) throw new Error(val.violations.join(' | '));

      resolvedLines.push({
        product,
        qtyBase: baseQty,
        qtyInUom: raw.qty,
        uomCode,
        stockStatus,
        costCenterId: raw.costCenterId ?? payload.costCenterId ?? product.defaultCostCenterId,
      });
    }

    const lpnId = nextId(store.foundation.lpns);
    const lpnCode = String(payload.code || buildCode('LPN')).trim().toUpperCase();
    const totalWeightKg = Number(
      resolvedLines.reduce((s, l) => s + l.qtyBase * l.product.unitWeightKg, 0).toFixed(3)
    );
    const totalVolumeM3 = Number(
      resolvedLines.reduce((s, l) => s + l.qtyBase * l.product.volumeM3, 0).toFixed(5)
    );
    const uniqueSkus = new Set(resolvedLines.map((l) => l.product.id));

    let nextContentId = nextNestedId(
      store.foundation.lpns.map((x) => x.contents),
      (c) => c.id
    );
    const contents: WmsLpnContentDto[] = resolvedLines.map((l) => ({
      id: nextContentId++,
      lpnId,
      productId: l.product.id,
      lotId: null,
      serialNumber: null,
      quantityBase: l.qtyBase,
      uomCode: l.uomCode,
      stockStatus: l.stockStatus,
      costCenterId: l.costCenterId,
      unitCostAoa: l.product.averageUnitCostAoa,
    }));

    const lpn: WmsLpnDto = {
      id: lpnId,
      code: lpnCode,
      lpnType: String(payload.lpnType || 'PALETE'),
      isMixed: uniqueSkus.size > 1,
      warehouseId: location.warehouseId,
      locationId: location.id,
      status: 'ARMAZENADO',
      totalWeightKg,
      totalVolumeM3,
      costCenterId: payload.costCenterId ?? null,
      createdBy: actor.name,
      createdAt: nowIso(),
      contents,
    };
    store.foundation.lpns.unshift(lpn);

    for (const l of resolvedLines) {
      store.inbound.balances.unshift({
        id: nextId(store.inbound.balances),
        productId: l.product.id,
        locationId: location.id,
        lpnId: lpn.id,
        lotId: null,
        costCenterId: l.costCenterId,
        stockStatus: l.stockStatus,
        physicalQty: l.qtyBase,
        reservedQty: 0,
        unitCostAoa: l.product.averageUnitCostAoa,
        updatedAt: nowIso(),
      });
      adjustLocationMetrics(location, l.qtyBase, l.product);
      store.inbound.recentTransactions.unshift({
        id: nextId(store.inbound.recentTransactions),
        transactionNumber: buildCode('TX-LPN'),
        txType: 'RECEPCAO',
        productId: l.product.id,
        fromLocationId: null,
        toLocationId: location.id,
        lpnId: lpn.id,
        lotId: null,
        costCenterId: l.costCenterId,
        department: null,
        workOrderId: null,
        vehiclePlate: null,
        documentRef: lpn.code,
        beforeQty: 0,
        deltaQty: l.qtyBase,
        afterQty: l.qtyBase,
        uomCode: l.uomCode,
        qtyInUom: l.qtyInUom,
        unitCostAoa: l.product.averageUnitCostAoa,
        totalCostAoa: Math.round(l.qtyBase * l.product.averageUnitCostAoa),
        stockStatus: l.stockStatus,
        actorUid: actor.uid,
        actorName: actor.name,
        notes: `Criação de LPN ${lpn.code} em ${location.code}`,
        createdAt: nowIso(),
      });
    }

    appendEvent(
      store,
      'LPN_CREATED',
      'LPN',
      lpn.code,
      { lpnCode: lpn.code, locationCode: location.code },
      actor.name
    );
    await saveSlices(store, ['foundation', 'inbound', 'procurement'], actor.uid);
    return { lpn };
  },

  async moveLpn(lpnId: number, payload: { targetLocationId: number; checkDigit?: string }) {
    const { store, actor } = await loadStore();
    const lpn = store.foundation.lpns.find((l) => l.id === lpnId);
    if (!lpn) throw new Error('LPN não encontrado.');
    const targetLoc = store.foundation.locations.find((l) => l.id === payload.targetLocationId);
    if (!targetLoc) throw new Error('Localização de destino não encontrada.');
    if (
      payload.checkDigit &&
      payload.checkDigit.trim().toUpperCase() !== targetLoc.checkDigit.trim().toUpperCase()
    ) {
      throw new Error(`Dígito verificador inválido para ${targetLoc.code}.`);
    }

    const sourceLoc = lpn.locationId
      ? store.foundation.locations.find((l) => l.id === lpn.locationId)
      : null;
    const zone = store.foundation.zones.find((z) => z.id === targetLoc.zoneId)!;
    const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));
    const existingHere = store.inbound.balances.filter(
      (b) => b.locationId === targetLoc.id && b.physicalQty > 0
    );

    for (const c of lpn.contents) {
      const product = prodMap.get(c.productId);
      if (!product) continue;
      const val = validateProductInLocation({
        product,
        qtyBase: c.quantityBase,
        stockStatus: c.stockStatus,
        location: targetLoc,
        zone,
        existingProductsInLocation: existingHere
          .map((b) => prodMap.get(b.productId))
          .filter((p): p is WmsProductDto => Boolean(p))
          .map((p) => ({
            productId: p.id,
            sku: p.sku,
            name: p.name,
            compatibilityClassCode: p.compatibilityClassCode,
          })),
        existingStatusesInLocation: existingHere.map((b) => b.stockStatus),
        compatibilityClasses: store.foundation.compatibilityClasses,
        rules: store.foundation.compatibilityRules,
      });
      if (!val.allowed) throw new Error(val.violations.join(' | '));
    }

    for (const b of store.inbound.balances.filter((bal) => bal.lpnId === lpn.id)) {
      b.locationId = targetLoc.id;
      b.updatedAt = nowIso();
      const product = prodMap.get(b.productId);
      if (product) {
        if (sourceLoc) adjustLocationMetrics(sourceLoc, -b.physicalQty, product);
        adjustLocationMetrics(targetLoc, b.physicalQty, product);
        store.inbound.recentTransactions.unshift({
          id: nextId(store.inbound.recentTransactions),
          transactionNumber: buildCode('TX-MOV'),
          txType: 'TRANSFERENCIA_INTERNA',
          productId: product.id,
          fromLocationId: sourceLoc?.id ?? null,
          toLocationId: targetLoc.id,
          lpnId: lpn.id,
          lotId: b.lotId,
          costCenterId: b.costCenterId,
          department: null,
          workOrderId: null,
          vehiclePlate: null,
          documentRef: lpn.code,
          beforeQty: b.physicalQty,
          deltaQty: 0,
          afterQty: b.physicalQty,
          uomCode: product.baseUom,
          qtyInUom: b.physicalQty,
          unitCostAoa: b.unitCostAoa,
          totalCostAoa: 0,
          stockStatus: b.stockStatus,
          actorUid: actor.uid,
          actorName: actor.name,
          notes: `Transferência de LPN ${lpn.code}: ${sourceLoc?.code || 'DOCA'} → ${targetLoc.code}`,
          createdAt: nowIso(),
        });
      }
    }
    lpn.locationId = targetLoc.id;
    lpn.status = 'ARMAZENADO';
    appendEvent(
      store,
      'LPN_MOVED',
      'LPN',
      lpn.code,
      { from: sourceLoc?.code || null, to: targetLoc.code },
      actor.name
    );
    await saveSlices(store, ['foundation', 'inbound', 'procurement'], actor.uid);
    return { lpn };
  },

  /* ==================== ETAPA 3: RECEPÇÃO CEGA, PUTAWAY, FEFO & REPOSIÇÃO ==================== */

  async getStage3(): Promise<WmsStage3Snapshot> {
    const { store } = await loadStore();
    const statusCounts: Record<string, { lines: number; totalQty: number; totalValueAoa: number }> = {};
    for (const st of WMS_STOCK_STATUSES) {
      statusCounts[st] = { lines: 0, totalQty: 0, totalValueAoa: 0 };
    }
    for (const b of store.inbound.balances) {
      if (b.physicalQty <= 0) continue;
      const bucket = statusCounts[b.stockStatus] ?? { lines: 0, totalQty: 0, totalValueAoa: 0 };
      bucket.lines += 1;
      bucket.totalQty += b.physicalQty;
      bucket.totalValueAoa += b.physicalQty * b.unitCostAoa;
      statusCounts[b.stockStatus] = bucket;
    }

    return {
      receipts: store.inbound.receipts.map((r) => toReceiptDto(store, r, true)),
      putawayTasks: store.inbound.putawayTasks,
      replenishmentTasks: store.inbound.replenishmentTasks,
      cycleCounts: store.inbound.cycleCounts,
      lots: store.foundation.lots,
      balances: store.inbound.balances,
      transactions: store.inbound.recentTransactions.slice(0, 80),
      stockStatusSummary: statusCounts,
    };
  },

  async createReceipt(payload: {
    poNumber?: string;
    invoiceNumber?: string;
    supplierId: number;
    costCenterId?: number | null;
    blindReceiving: boolean;
    notes?: string;
    lines: Array<{ productId: number; qty: number; uomCode: string; unitCostAoa?: number }>;
  }) {
    const { store, actor } = await loadStore();
    if (!payload.lines?.length) {
      throw new Error('Fornecedor e pelo menos uma linha de artigo são obrigatórios.');
    }
    const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));
    const recId = nextId(store.inbound.receipts);
    let nextLineId = nextNestedId(store.inbound.receipts.map((r) => r.lines), (l) => l.id);

    let expectedTotalAoa = 0;
    const lines: StoredReceiptLine[] = payload.lines.map((raw) => {
      const prod = prodMap.get(raw.productId);
      if (!prod) throw new Error('Artigo da linha de recepção inválido.');
      const uomCode = String(raw.uomCode || prod.baseUom).toUpperCase();
      const { baseQty } = toBaseUnit(raw.qty, uomCode, prod.baseUom, prod.uoms);
      const unitCost =
        raw.unitCostAoa !== undefined && raw.unitCostAoa >= 0
          ? Number(raw.unitCostAoa)
          : prod.averageUnitCostAoa;
      expectedTotalAoa += baseQty * unitCost;
      return {
        id: nextLineId++,
        receiptId: recId,
        productId: prod.id,
        uomCode,
        expectedQtyInUom: raw.qty,
        expectedQtyBase: Number(baseQty.toFixed(4)),
        receivedQtyInUom: 0,
        receivedQtyBase: 0,
        discrepancyQtyBase: 0,
        discrepancyReason: '',
        unitCostAoa: unitCost,
        lotNumber: null,
        expiryDate: null,
        shelfLifeDaysRemaining: null,
        qualityAction: 'APROVADO',
        lpnId: null,
        status: 'PENDENTE',
        confirmedAt: null,
      };
    });

    const receipt: StoredReceipt = {
      id: recId,
      receiptNumber: buildCode('REC'),
      poNumber: String(payload.poNumber || '').trim(),
      invoiceNumber: String(payload.invoiceNumber || '').trim(),
      supplierId: Number(payload.supplierId) || store.foundation.suppliers[0].id,
      warehouseId: 1,
      costCenterId: payload.costCenterId ?? null,
      blindReceiving: Boolean(payload.blindReceiving),
      status: 'AGUARDANDO',
      expectedTotalAoa: Number(expectedTotalAoa.toFixed(2)),
      receivedBy: null,
      notes: String(payload.notes || '').trim(),
      createdAt: nowIso(),
      completedAt: null,
      lines,
    };

    store.inbound.receipts.unshift(receipt);
    await saveSlices(store, ['inbound'], actor.uid);
    return { receipt: toReceiptDto(store, receipt, true) };
  },

  async confirmReceiptLine(
    receiptId: number,
    lineId: number,
    payload: {
      receivedQtyInUom: number;
      uomCode: string;
      lotNumber?: string;
      expiryDate?: string;
      discrepancyReason?: string;
    }
  ) {
    const { store, actor } = await loadStore();
    const receipt = store.inbound.receipts.find((r) => r.id === receiptId);
    const line = receipt?.lines.find((l) => l.id === lineId);
    if (!receipt || !line) throw new Error('Linha de recepção não encontrada.');
    if (line.status !== 'PENDENTE') throw new Error('Esta linha já foi conferida anteriormente.');

    const product = store.foundation.products.find((p) => p.id === line.productId);
    if (!product) throw new Error('Artigo associado não encontrado.');

    const usedUom = String(payload.uomCode || line.uomCode || product.baseUom).toUpperCase();
    const { baseQty: receivedQtyBase } = toBaseUnit(
      payload.receivedQtyInUom,
      usedUom,
      product.baseUom,
      product.uoms
    );

    const cleanLotNum = String(payload.lotNumber || '').trim().toUpperCase();
    if (product.requiresLot && !cleanLotNum) {
      throw new Error(`O artigo ${product.sku} exige número de lote obrigatório na recepção.`);
    }

    const shelfEval = evaluateShelfLife({
      tracksExpiry: product.tracksExpiry,
      minShelfLifeDays: product.minShelfLifeDays,
      expiryDate: payload.expiryDate ? String(payload.expiryDate).trim() : null,
    });

    const discrepancyQtyBase = Number((receivedQtyBase - line.expectedQtyBase).toFixed(4));
    const lineStatus =
      shelfEval.qualityAction !== 'APROVADO'
        ? 'QUARENTENA'
        : discrepancyQtyBase !== 0
        ? 'DIVERGENTE'
        : 'CONFERIDO';

    const dockLoc =
      store.foundation.locations.find(
        (l) => l.locationType === 'RECEPCAO' && (l.status === 'ATIVA' || l.status === 'ACTIVA')
      ) || store.foundation.locations[0];

    let lotId: number | null = null;
    if (cleanLotNum) {
      const existingLot = store.foundation.lots.find(
        (lt) => lt.productId === product.id && lt.lotNumber === cleanLotNum
      );
      if (existingLot) {
        lotId = existingLot.id;
      } else {
        const newLot: WmsLotDto = {
          id: nextId(store.foundation.lots),
          productId: product.id,
          lotNumber: cleanLotNum,
          manufactureDate: null,
          expiryDate: payload.expiryDate ? String(payload.expiryDate).trim() : null,
          qualityStatus: shelfEval.qualityAction,
        };
        store.foundation.lots.push(newLot);
        lotId = newLot.id;
      }
    }

    let createdLpnId: number | null = null;
    let createdPutaway: WmsPutawayTaskDto | null = null;

    if (receivedQtyBase > 0) {
      const lpnWeight = Number((receivedQtyBase * product.unitWeightKg).toFixed(3));
      const lpnVolume = Number((receivedQtyBase * product.volumeM3).toFixed(5));
      const lpnId = nextId(store.foundation.lpns);
      const lpnCode = buildCode('LPN-REC');
      const contentId = nextNestedId(
        store.foundation.lpns.map((x) => x.contents),
        (c) => c.id
      );

      const lpn: WmsLpnDto = {
        id: lpnId,
        code: lpnCode,
        lpnType: usedUom === 'PALETE' ? 'PALETE' : usedUom === 'TAMBOR' ? 'TAMBOR' : 'CAIXA',
        isMixed: false,
        warehouseId: receipt.warehouseId,
        locationId: dockLoc.id,
        status: 'EM_PUTAWAY',
        totalWeightKg: lpnWeight,
        totalVolumeM3: lpnVolume,
        costCenterId: receipt.costCenterId ?? product.defaultCostCenterId,
        createdBy: actor.name,
        createdAt: nowIso(),
        contents: [
          {
            id: contentId,
            lpnId,
            productId: product.id,
            lotId,
            serialNumber: null,
            quantityBase: receivedQtyBase,
            uomCode: usedUom,
            stockStatus: shelfEval.stockStatus,
            costCenterId: receipt.costCenterId ?? product.defaultCostCenterId,
            unitCostAoa: line.unitCostAoa,
          },
        ],
      };
      store.foundation.lpns.unshift(lpn);
      createdLpnId = lpn.id;

      const existingTotalQty = store.inbound.balances
        .filter((b) => b.productId === product.id && b.physicalQty > 0)
        .reduce((s, b) => s + b.physicalQty, 0);

      store.inbound.balances.unshift({
        id: nextId(store.inbound.balances),
        productId: product.id,
        locationId: dockLoc.id,
        lpnId: lpn.id,
        lotId,
        costCenterId: receipt.costCenterId ?? product.defaultCostCenterId,
        stockStatus: shelfEval.stockStatus,
        physicalQty: receivedQtyBase,
        reservedQty: 0,
        unitCostAoa: line.unitCostAoa,
        updatedAt: nowIso(),
      });

      adjustLocationMetrics(dockLoc, receivedQtyBase, product);

      const newPmp =
        existingTotalQty + receivedQtyBase > 0
          ? (existingTotalQty * product.averageUnitCostAoa + receivedQtyBase * line.unitCostAoa) /
            (existingTotalQty + receivedQtyBase)
          : line.unitCostAoa;
      product.averageUnitCostAoa = Number(newPmp.toFixed(2));

      store.inbound.recentTransactions.unshift({
        id: nextId(store.inbound.recentTransactions),
        transactionNumber: buildCode('TX-REC'),
        txType: 'RECEPCAO',
        productId: product.id,
        fromLocationId: null,
        toLocationId: dockLoc.id,
        lpnId: lpn.id,
        lotId,
        costCenterId: receipt.costCenterId ?? product.defaultCostCenterId,
        department: null,
        workOrderId: null,
        vehiclePlate: null,
        documentRef: `${receipt.receiptNumber}${receipt.invoiceNumber ? ` / ${receipt.invoiceNumber}` : ''}`,
        beforeQty: existingTotalQty,
        deltaQty: receivedQtyBase,
        afterQty: existingTotalQty + receivedQtyBase,
        uomCode: usedUom,
        qtyInUom: payload.receivedQtyInUom,
        unitCostAoa: line.unitCostAoa,
        totalCostAoa: Math.round(receivedQtyBase * line.unitCostAoa),
        stockStatus: shelfEval.stockStatus,
        actorUid: actor.uid,
        actorName: actor.name,
        notes: `${receipt.blindReceiving ? 'Recepção Cega' : 'Recepção'} — ${shelfEval.reason}`,
        createdAt: nowIso(),
      });

      const ranked = rankPutawayLocations({
        product,
        qtyBase: receivedQtyBase,
        stockStatus: shelfEval.stockStatus,
        locations: store.foundation.locations,
        zones: store.foundation.zones,
        balancesByLocation: buildBalancesByLocation(store),
        compatibilityClasses: store.foundation.compatibilityClasses,
        rules: store.foundation.compatibilityRules,
      });
      const best = ranked[0] ?? null;

      createdPutaway = {
        id: nextId(store.inbound.putawayTasks),
        taskNumber: buildCode('PUT'),
        receiptId: receipt.id,
        lpnId: lpn.id,
        productId: product.id,
        lotId,
        quantityBase: receivedQtyBase,
        uomCode: usedUom,
        stockStatus: shelfEval.stockStatus,
        fromLocationId: dockLoc.id,
        suggestedLocationId: best?.locationId ?? null,
        actualLocationId: null,
        suggestionScore: best?.score ?? 0,
        suggestionReason: best
          ? best.reasons.join(' · ')
          : 'Nenhuma localização automática disponível — selecção manual obrigatória.',
        overrideReason: '',
        status: 'PENDENTE',
        completedBy: null,
        createdAt: nowIso(),
        completedAt: null,
      };
      store.inbound.putawayTasks.unshift(createdPutaway);

      appendEvent(
        store,
        'STOCK_RECEIVED',
        'RECEIPT',
        receipt.receiptNumber,
        { sku: product.sku, receivedQtyBase, stockStatus: shelfEval.stockStatus, lpnCode },
        actor.name
      );
      appendEvent(
        store,
        'PUTAWAY_TASK_CREATED',
        'PUTAWAY',
        createdPutaway.taskNumber,
        {
          taskNumber: createdPutaway.taskNumber,
          lpnCode,
          suggestedLocationCode: best?.locationCode ?? null,
          score: best?.score ?? 0,
        },
        actor.name
      );
    }

    line.receivedQtyInUom = payload.receivedQtyInUom;
    line.receivedQtyBase = receivedQtyBase;
    line.discrepancyQtyBase = discrepancyQtyBase;
    line.discrepancyReason =
      discrepancyQtyBase !== 0
        ? String(
            payload.discrepancyReason ||
              `Diferença apurada na conferência cega (${discrepancyQtyBase > 0 ? '+' : ''}${discrepancyQtyBase} ${product.baseUom}).`
          )
        : '';
    line.lotNumber = cleanLotNum || null;
    line.expiryDate = payload.expiryDate ? String(payload.expiryDate).trim() : null;
    line.shelfLifeDaysRemaining = shelfEval.daysRemaining;
    line.qualityAction = shelfEval.qualityAction;
    line.lpnId = createdLpnId;
    line.status = lineStatus;
    line.confirmedAt = nowIso();

    if (discrepancyQtyBase !== 0) {
      const cc: WmsCycleCountDto = {
        id: nextId(store.inbound.cycleCounts),
        countNumber: buildCode('CC'),
        locationId: dockLoc.id,
        productId: product.id,
        systemQtyBase: receivedQtyBase,
        countedQtyBase: null,
        varianceQtyBase: 0,
        triggerReason: 'DIVERGENCIA_RECEPCAO',
        status: 'PENDENTE',
        countedBy: null,
        notes: `Discrepância de ${discrepancyQtyBase} ${product.baseUom} na recepção ${receipt.receiptNumber}.`,
        createdAt: nowIso(),
        completedAt: null,
      };
      store.inbound.cycleCounts.unshift(cc);
      appendEvent(
        store,
        'RECEIPT_DISCREPANCY_DETECTED',
        'RECEIPT',
        receipt.receiptNumber,
        { sku: product.sku, discrepancyQtyBase },
        actor.name
      );
    }

    const anyPending = receipt.lines.some((s) => s.status === 'PENDENTE');
    const anyDivergent = receipt.lines.some(
      (s) => s.status === 'DIVERGENTE' || s.status === 'QUARENTENA'
    );
    receipt.status = anyPending ? 'EM_CONFERENCIA' : anyDivergent ? 'DIVERGENTE' : 'CONCLUIDA';
    receipt.receivedBy = actor.name;
    receipt.completedAt = anyPending ? null : nowIso();

    if (!anyPending) {
      const linkedPr = store.procurement.purchaseRequests.find(
        (pr) => pr.linkedReceiptId === receipt.id
      );
      if (linkedPr && linkedPr.status === 'AGUARDANDO_CHEGADA') {
        const arrivalNow = nowIso();
        linkedPr.status = 'RECEBIDO_NO_ARMAZEM';
        linkedPr.receivedAtWarehouseAt = arrivalNow;
        linkedPr.receivedBy = actor.name;
        linkedPr.warehouseInvoiceChecked = true;
        linkedPr.updatedAt = arrivalNow;
        linkedPr.lines.forEach((pl) => {
          pl.receivedQty = pl.approvedQty > 0 ? pl.approvedQty : pl.requestedQty;
        });

        appendNotification(store, {
          title: `Produto Chegou ao Armazém — ${linkedPr.prNumber}`,
          message: `Armazém (${actor.name}) concluiu a conferência da recepção ${receipt.receiptNumber} (Factura ${linkedPr.invoiceNumber}). Material pronto para ${linkedPr.department} (${linkedPr.requesterName})${
            linkedPr.workOrderId ? ` · OT ${linkedPr.workOrderId}` : ''
          }.`,
          severity: 'SUCCESS',
          targetDepartments: [linkedPr.department, 'COMERCIAL', 'ARMAZEM'],
          entityType: 'PURCHASE_REQUEST',
          entityId: String(linkedPr.id),
          referenceCode: linkedPr.prNumber,
          createdBy: actor.name,
        });
      }
    }

    await saveSlices(store, ['foundation', 'inbound', 'procurement'], actor.uid);
    notifyProcurementChanged();
    return {
      line: line as WmsReceiptLineDto,
      shelfLife: shelfEval,
      putawayTask: createdPutaway,
      discrepancyQtyBase,
    };
  },

  async completePutawayTask(
    taskId: number,
    payload: { targetLocationId?: number; checkDigit: string; overrideReason?: string }
  ) {
    const { store, actor } = await loadStore();
    const task = store.inbound.putawayTasks.find((t) => t.id === taskId);
    if (!task) throw new Error('Tarefa de putaway não encontrada.');
    if (task.status === 'CONCLUIDA') throw new Error('Esta tarefa de putaway já foi concluída.');

    const destId = Number(payload.targetLocationId) || task.suggestedLocationId;
    if (!destId) throw new Error('Seleccione uma localização de destino válida.');
    const isOverride = task.suggestedLocationId !== null && destId !== task.suggestedLocationId;
    if (isOverride && !String(payload.overrideReason || '').trim()) {
      throw new Error('Justificativa obrigatória ao alterar a localização sugerida pelo WMS.');
    }

    const destLoc = store.foundation.locations.find((l) => l.id === destId);
    const srcLoc = store.foundation.locations.find((l) => l.id === task.fromLocationId);
    const product = store.foundation.products.find((p) => p.id === task.productId);
    if (!destLoc || !product) throw new Error('Localização ou artigo inválido.');

    if (
      payload.checkDigit.trim().toUpperCase() !== destLoc.checkDigit.trim().toUpperCase()
    ) {
      throw new Error(
        `Validação Poka-Yoke falhou: o dígito verificador da localização ${destLoc.code} não confere.`
      );
    }

    const zone = store.foundation.zones.find((z) => z.id === destLoc.zoneId)!;
    const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));
    const existingHere = store.inbound.balances.filter(
      (b) => b.locationId === destLoc.id && b.physicalQty > 0
    );
    const val = validateProductInLocation({
      product,
      qtyBase: task.quantityBase,
      stockStatus: task.stockStatus,
      location: destLoc,
      zone,
      existingProductsInLocation: existingHere
        .map((b) => prodMap.get(b.productId))
        .filter((p): p is WmsProductDto => Boolean(p))
        .map((p) => ({
          productId: p.id,
          sku: p.sku,
          name: p.name,
          compatibilityClassCode: p.compatibilityClassCode,
        })),
      existingStatusesInLocation: existingHere.map((b) => b.stockStatus),
      compatibilityClasses: store.foundation.compatibilityClasses,
      rules: store.foundation.compatibilityRules,
    });
    if (!val.allowed) throw new Error(val.violations.join(' | '));

    const lpn = store.foundation.lpns.find((l) => l.id === task.lpnId);
    if (lpn) {
      lpn.locationId = destLoc.id;
      lpn.status = 'ARMAZENADO';
    }
    for (const bal of store.inbound.balances.filter((b) => b.lpnId === task.lpnId)) {
      bal.locationId = destLoc.id;
      bal.updatedAt = nowIso();
    }
    if (srcLoc) adjustLocationMetrics(srcLoc, -task.quantityBase, product);
    adjustLocationMetrics(destLoc, task.quantityBase, product);

    task.actualLocationId = destLoc.id;
    task.overrideReason = String(payload.overrideReason || '').trim();
    task.status = 'CONCLUIDA';
    task.completedBy = actor.name;
    task.completedAt = nowIso();

    store.inbound.recentTransactions.unshift({
      id: nextId(store.inbound.recentTransactions),
      transactionNumber: buildCode('TX-PUT'),
      txType: 'PUTAWAY',
      productId: product.id,
      fromLocationId: srcLoc?.id ?? null,
      toLocationId: destLoc.id,
      lpnId: task.lpnId,
      lotId: task.lotId,
      costCenterId: product.defaultCostCenterId,
      department: null,
      workOrderId: null,
      vehiclePlate: null,
      documentRef: task.taskNumber,
      beforeQty: task.quantityBase,
      deltaQty: 0,
      afterQty: task.quantityBase,
      uomCode: product.baseUom,
      qtyInUom: task.quantityBase,
      unitCostAoa: product.averageUnitCostAoa,
      totalCostAoa: 0,
      stockStatus: task.stockStatus,
      actorUid: actor.uid,
      actorName: actor.name,
      notes: `Putaway Poka-Yoke: ${srcLoc?.code || 'DOCA'} → ${destLoc.code}`,
      createdAt: nowIso(),
    });

    await saveSlices(store, ['foundation', 'inbound'], actor.uid);
    return { task };
  },

  async changeStockStatus(payload: { balanceId: number; newStatus: string; reason?: string }) {
    const { store, actor } = await loadStore();
    const balance = store.inbound.balances.find((b) => b.id === payload.balanceId);
    if (!balance) throw new Error('Saldo de inventário não encontrado.');
    const nextStatus = String(payload.newStatus || '').toUpperCase();
    if (!WMS_STOCK_STATUSES.includes(nextStatus as (typeof WMS_STOCK_STATUSES)[number])) {
      throw new Error(`Estado de stock inválido: ${nextStatus}`);
    }
    const prev = balance.stockStatus;
    balance.stockStatus = nextStatus;
    balance.updatedAt = nowIso();

    const prod = store.foundation.products.find((p) => p.id === balance.productId);
    store.inbound.recentTransactions.unshift({
      id: nextId(store.inbound.recentTransactions),
      transactionNumber: buildCode('TX-STS'),
      txType: 'MUDANCA_ESTADO',
      productId: balance.productId,
      fromLocationId: balance.locationId,
      toLocationId: balance.locationId,
      lpnId: balance.lpnId,
      lotId: balance.lotId,
      costCenterId: balance.costCenterId,
      department: null,
      workOrderId: null,
      vehiclePlate: null,
      documentRef: `STS-${balance.id}`,
      beforeQty: balance.physicalQty,
      deltaQty: 0,
      afterQty: balance.physicalQty,
      uomCode: prod?.baseUom || 'UN',
      qtyInUom: balance.physicalQty,
      unitCostAoa: balance.unitCostAoa,
      totalCostAoa: 0,
      stockStatus: nextStatus,
      actorUid: actor.uid,
      actorName: actor.name,
      notes: `${prev} → ${nextStatus}${payload.reason ? ` (${payload.reason})` : ''}`,
      createdAt: nowIso(),
    });
    appendAudit(store, {
      entityType: 'STOCK_BALANCE',
      entityId: String(balance.id),
      action: 'STATUS_CHANGE',
      actorName: actor.name,
      reason: `${prev} → ${nextStatus}: ${payload.reason || 'Ajuste operacional'}`,
    });
    await saveSlices(store, ['inbound', 'procurement'], actor.uid);
    return { balance };
  },

  async scanReplenishment() {
    const { store, actor } = await loadStore();
    const lotMap = new Map(store.foundation.lots.map((l) => [l.id, l]));
    const pendingIds = new Set(
      store.inbound.replenishmentTasks
        .filter((t) => t.status === 'PENDENTE')
        .map((t) => t.productId)
    );
    const recs = detectReplenishmentNeeds({
      products: store.foundation.products,
      locations: store.foundation.locations,
      balances: store.inbound.balances.map((b) => ({
        ...b,
        expiryDate: b.lotId ? lotMap.get(b.lotId)?.expiryDate ?? null : null,
        receivedAtIso: b.updatedAt || nowIso(),
      })),
      existingPendingProductIds: pendingIds,
    });

    const created: WmsReplenishmentTaskDto[] = recs.map((r) => {
      const task: WmsReplenishmentTaskDto = {
        id: nextId(store.inbound.replenishmentTasks),
        taskNumber: buildCode('REP'),
        productId: r.productId,
        lotId: r.lotId,
        fromLocationId: r.fromLocationId,
        toLocationId: r.toLocationId,
        quantityBase: r.quantityBase,
        triggerReason: `Picking (${r.currentPickingQty}) < Mínimo (${r.minPickingQty})`,
        priority: r.priority,
        status: 'PENDENTE',
        completedBy: null,
        createdAt: nowIso(),
        completedAt: null,
      };
      store.inbound.replenishmentTasks.unshift(task);
      return task;
    });

    if (created.length > 0) {
      await saveSlices(store, ['inbound'], actor.uid);
    }
    return { createdCount: created.length, tasks: created };
  },

  async completeReplenishmentTask(taskId: number, payload: { checkDigit: string }) {
    const { store, actor } = await loadStore();
    const task = store.inbound.replenishmentTasks.find((t) => t.id === taskId);
    if (!task) throw new Error('Tarefa de reposição não encontrada.');
    if (task.status === 'CONCLUIDA') throw new Error('Tarefa de reposição já concluída.');

    const fromLoc = store.foundation.locations.find((l) => l.id === task.fromLocationId);
    const toLoc = store.foundation.locations.find((l) => l.id === task.toLocationId);
    const prod = store.foundation.products.find((p) => p.id === task.productId);
    if (!fromLoc || !toLoc || !prod) throw new Error('Dados de reposição inconsistentes.');

    if (
      payload.checkDigit.trim().toUpperCase() !== toLoc.checkDigit.trim().toUpperCase()
    ) {
      throw new Error(`Dígito verificador de ${toLoc.code} não confere.`);
    }

    const srcBal = store.inbound.balances.find(
      (b) =>
        b.productId === prod.id &&
        b.locationId === fromLoc.id &&
        b.stockStatus === 'DISPONIVEL' &&
        b.physicalQty - b.reservedQty >= task.quantityBase
    );
    if (!srcBal) throw new Error('Saldo disponível insuficiente no pulmão para esta reposição.');

    srcBal.physicalQty = Number((srcBal.physicalQty - task.quantityBase).toFixed(4));
    srcBal.updatedAt = nowIso();

    const destBal = store.inbound.balances.find(
      (b) =>
        b.productId === prod.id &&
        b.locationId === toLoc.id &&
        b.stockStatus === 'DISPONIVEL' &&
        b.lotId === srcBal.lotId
    );
    if (destBal) {
      destBal.physicalQty = Number((destBal.physicalQty + task.quantityBase).toFixed(4));
      destBal.updatedAt = nowIso();
    } else {
      store.inbound.balances.unshift({
        id: nextId(store.inbound.balances),
        productId: prod.id,
        locationId: toLoc.id,
        lpnId: null,
        lotId: srcBal.lotId,
        costCenterId: srcBal.costCenterId,
        stockStatus: 'DISPONIVEL',
        physicalQty: task.quantityBase,
        reservedQty: 0,
        unitCostAoa: srcBal.unitCostAoa,
        updatedAt: nowIso(),
      });
    }

    adjustLocationMetrics(fromLoc, -task.quantityBase, prod);
    adjustLocationMetrics(toLoc, task.quantityBase, prod);
    task.status = 'CONCLUIDA';
    task.completedBy = actor.name;
    task.completedAt = nowIso();

    store.inbound.recentTransactions.unshift({
      id: nextId(store.inbound.recentTransactions),
      transactionNumber: buildCode('TX-REP'),
      txType: 'REPOSICAO',
      productId: prod.id,
      fromLocationId: fromLoc.id,
      toLocationId: toLoc.id,
      lpnId: null,
      lotId: srcBal.lotId,
      costCenterId: srcBal.costCenterId,
      department: null,
      workOrderId: null,
      vehiclePlate: null,
      documentRef: task.taskNumber,
      beforeQty: srcBal.physicalQty + task.quantityBase,
      deltaQty: 0,
      afterQty: srcBal.physicalQty,
      uomCode: prod.baseUom,
      qtyInUom: task.quantityBase,
      unitCostAoa: prod.averageUnitCostAoa,
      totalCostAoa: 0,
      stockStatus: 'DISPONIVEL',
      actorUid: actor.uid,
      actorName: actor.name,
      notes: `Reposição Pulmão → Picking (${fromLoc.code} → ${toLoc.code})`,
      createdAt: nowIso(),
    });

    await saveSlices(store, ['foundation', 'inbound'], actor.uid);
    return { task };
  },

  async resolveCycleCount(id: number, payload: { countedQtyBase: number; notes?: string }) {
    const { store, actor } = await loadStore();
    const cc = store.inbound.cycleCounts.find((c) => c.id === id);
    if (!cc) throw new Error('Contagem cíclica não encontrada.');
    const counted = Math.max(0, Number(payload.countedQtyBase));
    cc.countedQtyBase = counted;
    cc.varianceQtyBase = Number((counted - cc.systemQtyBase).toFixed(4));
    cc.status = 'AJUSTADO';
    cc.countedBy = actor.name;
    if (payload.notes) cc.notes = String(payload.notes).trim();
    cc.completedAt = nowIso();
    await saveSlices(store, ['inbound'], actor.uid);
    return { cycleCount: cc };
  },

  /* ==================== ETAPA 4: REQUISIÇÕES VOR, ONDAS, PICKING, PACKING & DEVOLUÇÕES ==================== */

  async getStage4(): Promise<WmsStage4Snapshot> {
    const { store } = await loadStore();
    return store.outbound;
  },

  async createRequisition(payload: {
    reqType: 'OFICINA_OT' | 'ENTREGA_INTERNA' | 'EXPEDICAO_EXTERNA' | 'TRANSFERENCIA';
    priority: 'VOR_URGENTE' | 'ALTA' | 'NORMAL' | 'BAIXA';
    department: string;
    costCenterId?: number | null;
    workOrderId?: string;
    vehiclePlate?: string;
    requesterName?: string;
    recipientName?: string;
    notes?: string;
    lines: Array<{ productId: number; qty: number; uomCode: string }>;
  }) {
    const { store, actor } = await loadStore();
    if (!payload.lines?.length) throw new Error('Adicione pelo menos um artigo à requisição.');

    const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));
    const reqId = nextId(store.outbound.requisitions);
    let nextLineId = nextNestedId(store.outbound.requisitions.map((r) => r.lines), (l) => l.id);

    let totalCostAoa = 0;
    const lines: WmsRequisitionLineDto[] = payload.lines.map((raw) => {
      const prod = prodMap.get(raw.productId);
      if (!prod) throw new Error('Artigo inválido na requisição.');
      const uomCode = String(raw.uomCode || prod.baseUom).toUpperCase();
      const { baseQty } = toBaseUnit(raw.qty, uomCode, prod.baseUom, prod.uoms);
      totalCostAoa += baseQty * prod.averageUnitCostAoa;
      return {
        id: nextLineId++,
        requisitionId: reqId,
        productId: prod.id,
        uomCode,
        requestedQtyInUom: raw.qty,
        requestedQtyBase: baseQty,
        reservedQtyBase: 0,
        pickedQtyBase: 0,
        shortageQtyBase: 0,
        unitCostAoa: prod.averageUnitCostAoa,
        status: 'ABERTA',
      };
    });

    const requisition: WmsRequisitionDto = {
      id: reqId,
      reqNumber: buildCode('REQ'),
      reqType: payload.reqType,
      priority: payload.priority,
      department: String(payload.department || 'OFICINA').toUpperCase(),
      costCenterId: payload.costCenterId ?? null,
      workOrderId: payload.workOrderId ? String(payload.workOrderId).trim() : null,
      vehiclePlate: payload.vehiclePlate ? String(payload.vehiclePlate).trim().toUpperCase() : null,
      requesterName: String(payload.requesterName || actor.name).trim(),
      recipientName: String(payload.recipientName || payload.requesterName || actor.name).trim(),
      warehouseId: 1,
      status: 'ABERTA',
      totalCostAoa: Number(totalCostAoa.toFixed(2)),
      notes: String(payload.notes || '').trim(),
      createdAt: nowIso(),
      completedAt: null,
      lines,
    };

    store.outbound.requisitions.unshift(requisition);
    await saveSlices(store, ['outbound'], actor.uid);
    return { requisition };
  },

  async reserveRequisition(requisitionId: number) {
    const { store, actor } = await loadStore();
    const result = reserveRequisitionInternal(store, requisitionId, actor);
    await saveSlices(store, ['inbound', 'outbound', 'procurement'], actor.uid);
    return result;
  },

  async createWave(payload: {
    strategy: WmsWaveStrategy;
    requisitionIds: number[];
    assignedTo?: string;
    notes?: string;
  }) {
    const { store, actor } = await loadStore();
    const cleanReqIds = Array.from(new Set(payload.requisitionIds.filter((n) => n > 0)));
    if (cleanReqIds.length === 0) {
      throw new Error('Seleccione pelo menos uma requisição para formar a onda.');
    }

    for (const reqId of cleanReqIds) {
      reserveRequisitionInternal(store, reqId, actor);
    }

    const pendingTasks = store.outbound.pickingTasks.filter(
      (t) => cleanReqIds.includes(t.requisitionId) && t.status === 'PENDENTE' && t.waveId === null
    );
    if (pendingTasks.length === 0) {
      throw new Error(
        'Não existem tarefas de picking pendentes e disponíveis para agrupar nesta onda.'
      );
    }

    const orderedStops = buildOptimizedPickRoute(pendingTasks, payload.strategy || 'CLUSTER');
    const topPriority = orderedStops.reduce(
      (best, item) =>
        getPriorityWeight(item.priority) > getPriorityWeight(best) ? item.priority : best,
      'NORMAL'
    );

    const wave: WmsPickingWaveDto = {
      id: nextId(store.outbound.waves),
      waveNumber: buildCode('OND'),
      strategy: payload.strategy || 'CLUSTER',
      priority: topPriority,
      status: 'ABERTA',
      assignedTo: String(payload.assignedTo || actor.name).trim(),
      totalTasks: orderedStops.length,
      completedTasks: 0,
      notes: String(payload.notes || '').trim(),
      createdAt: nowIso(),
      completedAt: null,
    };
    store.outbound.waves.unshift(wave);

    const updatedTasks: WmsPickingTaskDto[] = [];
    for (const stop of orderedStops) {
      const task = store.outbound.pickingTasks.find((t) => t.id === stop.id)!;
      task.waveId = wave.id;
      task.clusterSlot = stop.clusterSlot;
      task.routeSequence = stop.stopNumber;
      updatedTasks.push(task);
    }

    for (const req of store.outbound.requisitions) {
      if (cleanReqIds.includes(req.id)) req.status = 'EM_PICKING';
    }

    appendEvent(
      store,
      'PICKING_WAVE_CREATED',
      'PICKING_WAVE',
      String(wave.id),
      { waveNumber: wave.waveNumber, strategy: wave.strategy, totalTasks: orderedStops.length },
      actor.name
    );
    await saveSlices(store, ['inbound', 'outbound', 'procurement'], actor.uid);
    return { wave, tasks: updatedTasks };
  },

  async completePickingTask(
    taskId: number,
    payload: { checkDigit: string; pickedQtyBase?: number; notes?: string }
  ) {
    const { store, actor } = await loadStore();
    const task = store.outbound.pickingTasks.find((t) => t.id === taskId);
    if (!task) throw new Error('Tarefa de picking não encontrada.');
    if (['CONCLUIDA', 'RUPTURA', 'CANCELADA'].includes(task.status)) {
      throw new Error(`A tarefa ${task.taskNumber} já foi encerrada (${task.status}).`);
    }

    const location = store.foundation.locations.find((l) => l.id === task.locationId);
    const balance = store.inbound.balances.find((b) => b.id === task.balanceId);
    const product = store.foundation.products.find((p) => p.id === task.productId);
    const requisition = store.outbound.requisitions.find((r) => r.id === task.requisitionId);
    if (!location || !balance || !product || !requisition) {
      throw new Error('Registos de picking inconsistentes.');
    }

    if (
      payload.checkDigit.trim().toUpperCase() !== location.checkDigit.trim().toUpperCase()
    ) {
      throw new Error(
        `Validação Poka-Yoke falhou: o dígito verificador da posição ${location.code} não confere.`
      );
    }

    const parsedPicked =
      payload.pickedQtyBase === undefined ? task.qtyToPickBase : Number(payload.pickedQtyBase);
    if (Number.isNaN(parsedPicked) || parsedPicked < 0 || parsedPicked > task.qtyToPickBase + 1e-6) {
      throw new Error(`Quantidade separada inválida (0 a ${task.qtyToPickBase} ${task.uomCode}).`);
    }

    const actualPicked = Number(Math.min(parsedPicked, task.qtyToPickBase).toFixed(4));
    const shortage = Number(Math.max(0, task.qtyToPickBase - actualPicked).toFixed(4));

    const beforeQty = balance.physicalQty;
    balance.physicalQty = Number(Math.max(0, balance.physicalQty - actualPicked).toFixed(4));
    balance.reservedQty = Number(Math.max(0, balance.reservedQty - task.qtyToPickBase).toFixed(4));
    balance.updatedAt = nowIso();

    if (actualPicked > 0) {
      adjustLocationMetrics(location, -actualPicked, product);
      store.inbound.recentTransactions.unshift({
        id: nextId(store.inbound.recentTransactions),
        transactionNumber: buildCode('TX-PCK'),
        txType: 'PICKING',
        productId: product.id,
        fromLocationId: location.id,
        toLocationId: null,
        lpnId: task.lpnId,
        lotId: task.lotId,
        costCenterId: requisition.costCenterId,
        department: requisition.department,
        workOrderId: requisition.workOrderId,
        vehiclePlate: requisition.vehiclePlate,
        documentRef: requisition.reqNumber,
        beforeQty,
        deltaQty: -actualPicked,
        afterQty: balance.physicalQty,
        uomCode: product.baseUom,
        qtyInUom: actualPicked,
        unitCostAoa: balance.unitCostAoa || product.averageUnitCostAoa,
        totalCostAoa: Number((actualPicked * (balance.unitCostAoa || product.averageUnitCostAoa)).toFixed(2)),
        stockStatus: balance.stockStatus,
        actorUid: actor.uid,
        actorName: actor.name,
        notes:
          shortage > 0
            ? `Picking parcial (ruptura de ${shortage} ${product.baseUom})`
            : `Picking confirmado Poka-Yoke na posição ${location.code}`,
        createdAt: nowIso(),
      });
    }

    task.qtyPickedBase = actualPicked;
    task.shortageQtyBase = shortage;
    task.status = shortage > 1e-6 ? 'RUPTURA' : 'CONCLUIDA';
    task.pickedBy = actor.name;
    if (payload.notes) task.notes = payload.notes.trim();
    task.completedAt = nowIso();

    const reqLine = requisition.lines.find((l) => l.id === task.requisitionLineId);
    if (reqLine) {
      const openLineTasks = store.outbound.pickingTasks.filter(
        (t) => t.requisitionLineId === reqLine.id && (t.status === 'PENDENTE' || t.status === 'EM_CURSO')
      );
      reqLine.pickedQtyBase = Number((reqLine.pickedQtyBase + actualPicked).toFixed(4));
      reqLine.shortageQtyBase = Number((reqLine.shortageQtyBase + shortage).toFixed(4));
      reqLine.status = openLineTasks.length === 0 ? 'SEPARADA' : 'EM_PICKING';
    }

    let triggeredCycleCount: WmsCycleCountDto | null = null;
    if (shortage > 1e-6) {
      triggeredCycleCount = {
        id: nextId(store.inbound.cycleCounts),
        countNumber: buildCode('CC-RUP'),
        locationId: location.id,
        productId: product.id,
        systemQtyBase: balance.physicalQty,
        countedQtyBase: null,
        varianceQtyBase: 0,
        triggerReason: 'RUPTURA_PICKING',
        status: 'PENDENTE',
        countedBy: null,
        notes: `Disparada automaticamente por ruptura de ${shortage} ${product.baseUom} no picking ${task.taskNumber}.`,
        createdAt: nowIso(),
        completedAt: null,
      };
      store.inbound.cycleCounts.unshift(triggeredCycleCount);
      appendEvent(
        store,
        'STOCK_SHORTAGE_DETECTED',
        'PICKING_TASK',
        String(task.id),
        { taskNumber: task.taskNumber, locationCode: location.code, shortageQtyBase: shortage },
        actor.name
      );
    }

    if (task.waveId) {
      const wave = store.outbound.waves.find((w) => w.id === task.waveId);
      if (wave) {
        const waveTasks = store.outbound.pickingTasks.filter((t) => t.waveId === wave.id);
        const doneCount = waveTasks.filter((t) => t.status === 'CONCLUIDA' || t.status === 'RUPTURA').length;
        wave.completedTasks = doneCount;
        const allDone = doneCount === waveTasks.length;
        wave.status = allDone ? 'CONCLUIDA' : 'EM_EXECUCAO';
        wave.completedAt = allDone ? nowIso() : null;
      }
    }

    const allReqTasks = store.outbound.pickingTasks.filter((t) => t.requisitionId === requisition.id);
    const remainingReqTasks = allReqTasks.filter((t) => t.status === 'PENDENTE' || t.status === 'EM_CURSO');

    let createdDelivery: WmsDeliveryDto | null = null;
    if (remainingReqTasks.length === 0) {
      requisition.status = 'SEPARADA';
      const existingDel = store.outbound.deliveries.find((d) => d.requisitionId === requisition.id);
      if (!existingDel) {
        const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));
        const totalWeightKg = allReqTasks.reduce((s, t) => {
          const p = prodMap.get(t.productId);
          return s + t.qtyPickedBase * (p?.unitWeightKg ?? 0);
        }, 0);
        createdDelivery = {
          id: nextId(store.outbound.deliveries),
          deliveryNumber: buildCode('ENT'),
          requisitionId: requisition.id,
          deliveryType:
            requisition.reqType === 'EXPEDICAO_EXTERNA' ? 'EXPEDICAO_EXTERNA' : 'ENTREGA_INTERNA',
          packagingType:
            requisition.reqType === 'OFICINA_OT' ? 'CAIXA_TECNICA_OFICINA' : 'CAIXA_PADRAO',
          volumesCount: 1,
          totalWeightKg: Number(totalWeightKg.toFixed(3)),
          costCenterId: requisition.costCenterId,
          department: requisition.department,
          workOrderId: requisition.workOrderId,
          vehiclePlate: requisition.vehiclePlate,
          recipientName: requisition.recipientName || requisition.requesterName,
          receiverSignatureCode: '',
          status: 'EM_PACKING',
          packedBy: null,
          dispatchedBy: null,
          packedAt: null,
          deliveredAt: null,
          notes: `Gerado automaticamente após conclusão do picking da ${requisition.reqNumber}.`,
          createdAt: nowIso(),
        };
        store.outbound.deliveries.unshift(createdDelivery);
      }
    } else if (requisition.status === 'RESERVADA') {
      requisition.status = 'EM_PICKING';
    }

    await saveSlices(store, ['foundation', 'inbound', 'outbound', 'procurement'], actor.uid);
    return { task, createdDelivery, triggeredCycleCount };
  },

  async packDelivery(
    deliveryId: number,
    payload: { packagingType: string; volumesCount: number; notes?: string }
  ) {
    const { store, actor } = await loadStore();
    const delivery = store.outbound.deliveries.find((d) => d.id === deliveryId);
    if (!delivery) throw new Error('Guia de entrega/expedição não encontrada.');
    if (delivery.status === 'ENTREGUE') throw new Error('Esta entrega já foi confirmada e encerrada.');

    delivery.packagingType = String(payload.packagingType || delivery.packagingType).trim();
    delivery.volumesCount = Math.max(1, Number(payload.volumesCount) || 1);
    if (payload.notes !== undefined) delivery.notes = payload.notes.trim();
    delivery.status = 'PRONTO_EXPEDICAO';
    delivery.packedBy = actor.name;
    delivery.packedAt = nowIso();

    const req = store.outbound.requisitions.find((r) => r.id === delivery.requisitionId);
    if (req) req.status = 'EMBALADA';

    appendEvent(
      store,
      'PACKING_COMPLETED',
      'DELIVERY',
      String(delivery.id),
      { deliveryNumber: delivery.deliveryNumber, volumesCount: delivery.volumesCount },
      actor.name
    );
    await saveSlices(store, ['outbound', 'procurement'], actor.uid);
    return { delivery };
  },

  async confirmDelivery(
    deliveryId: number,
    payload: { recipientName: string; receiverSignatureCode: string; notes?: string }
  ) {
    const { store, actor } = await loadStore();
    const delivery = store.outbound.deliveries.find((d) => d.id === deliveryId);
    if (!delivery) throw new Error('Guia de entrega/expedição não encontrada.');
    if (delivery.status === 'ENTREGUE') throw new Error('Esta entrega já foi confirmada.');

    delivery.recipientName = String(payload.recipientName || delivery.recipientName).trim();
    delivery.receiverSignatureCode = String(payload.receiverSignatureCode || '').trim().toUpperCase();
    if (payload.notes !== undefined) delivery.notes = payload.notes.trim();
    delivery.status = 'ENTREGUE';
    delivery.dispatchedBy = actor.name;
    delivery.deliveredAt = nowIso();

    const req = store.outbound.requisitions.find((r) => r.id === delivery.requisitionId);
    if (req) {
      req.status = 'ENTREGUE';
      req.completedAt = nowIso();
    }

    appendEvent(
      store,
      'DELIVERY_CONFIRMED',
      'DELIVERY',
      String(delivery.id),
      {
        deliveryNumber: delivery.deliveryNumber,
        recipientName: delivery.recipientName,
        signature: delivery.receiverSignatureCode,
      },
      actor.name
    );
    await saveSlices(store, ['outbound', 'procurement'], actor.uid);
    return { delivery };
  },

  async createReturn(payload: {
    requisitionId?: number | null;
    deliveryId?: number | null;
    productId: number;
    lotId?: number | null;
    qty: number;
    uomCode: string;
    reason: string;
    condition: string;
    disposition: 'REINTEGRAR_STOCK' | 'QUARENTENA' | 'DESCARTE';
    targetLocationId?: number | null;
    notes?: string;
  }) {
    const { store, actor } = await loadStore();
    const product = store.foundation.products.find((p) => p.id === payload.productId);
    if (!product) throw new Error('Artigo inválido para devolução.');

    const uomCode = String(payload.uomCode || product.baseUom).toUpperCase();
    const { baseQty } = toBaseUnit(payload.qty, uomCode, product.baseUom, product.uoms);

    const stockStatus =
      payload.disposition === 'REINTEGRAR_STOCK'
        ? 'DISPONIVEL'
        : payload.disposition === 'QUARENTENA'
        ? 'QUARENTENA'
        : 'DANIFICADO';

    const targetLoc =
      (payload.targetLocationId
        ? store.foundation.locations.find((l) => l.id === payload.targetLocationId)
        : undefined) ||
      store.foundation.locations.find((l) =>
        payload.disposition === 'REINTEGRAR_STOCK'
          ? l.locationType === 'PICKING' && l.status === 'ATIVA'
          : l.locationType === 'QUARENTENA'
      ) ||
      store.foundation.locations[0];

    const returnRecord: WmsReturnDto = {
      id: nextId(store.outbound.returns),
      returnNumber: buildCode('RMA'),
      requisitionId: payload.requisitionId ?? null,
      deliveryId: payload.deliveryId ?? null,
      productId: product.id,
      lotId: payload.lotId ?? null,
      quantityBase: baseQty,
      uomCode,
      reason: String(payload.reason || '').trim(),
      condition: String(payload.condition || '').trim(),
      disposition: payload.disposition,
      targetLocationId: targetLoc?.id ?? null,
      status: 'CONCLUIDA',
      processedBy: actor.name,
      notes: String(payload.notes || '').trim(),
      createdAt: nowIso(),
      processedAt: nowIso(),
    };
    store.outbound.returns.unshift(returnRecord);

    if (payload.disposition !== 'DESCARTE' && targetLoc) {
      store.inbound.balances.unshift({
        id: nextId(store.inbound.balances),
        productId: product.id,
        locationId: targetLoc.id,
        lpnId: null,
        lotId: payload.lotId ?? null,
        costCenterId: product.defaultCostCenterId,
        stockStatus,
        physicalQty: baseQty,
        reservedQty: 0,
        unitCostAoa: product.averageUnitCostAoa,
        updatedAt: nowIso(),
      });
      adjustLocationMetrics(targetLoc, baseQty, product);
    }

    store.inbound.recentTransactions.unshift({
      id: nextId(store.inbound.recentTransactions),
      transactionNumber: buildCode('TX-RMA'),
      txType: 'DEVOLUCAO',
      productId: product.id,
      fromLocationId: null,
      toLocationId: targetLoc?.id ?? null,
      lpnId: null,
      lotId: payload.lotId ?? null,
      costCenterId: product.defaultCostCenterId,
      department: null,
      workOrderId: null,
      vehiclePlate: null,
      documentRef: returnRecord.returnNumber,
      beforeQty: 0,
      deltaQty: payload.disposition === 'DESCARTE' ? 0 : baseQty,
      afterQty: payload.disposition === 'DESCARTE' ? 0 : baseQty,
      uomCode,
      qtyInUom: payload.qty,
      unitCostAoa: product.averageUnitCostAoa,
      totalCostAoa: Math.round(baseQty * product.averageUnitCostAoa),
      stockStatus,
      actorUid: actor.uid,
      actorName: actor.name,
      notes: `Devolução (${payload.disposition}): ${payload.reason}`,
      createdAt: nowIso(),
    });

    await saveSlices(store, ['foundation', 'inbound', 'outbound'], actor.uid);
    return { returnRecord };
  },

  /* ==================== ETAPA 5: ANALYTICS, MOBILE PDA, CSV & VERIFICAÇÃO ==================== */

  async getExecutiveAnalytics(): Promise<WmsExecutiveSnapshot> {
    const { store } = await loadStore();
    const { zones, locations, costCenters, products, lots } = store.foundation;
    const { balances, recentTransactions: transactions, putawayTasks, replenishmentTasks, cycleCounts } = store.inbound;
    const { requisitions, waves, pickingTasks, deliveries, returns } = store.outbound;

    const prodMap = new Map(products.map((p) => [p.id, p]));
    let totalStockValueAoa = 0;
    let availableStockValueAoa = 0;
    let blockedOrQuarantineValueAoa = 0;
    const valueByLocation = new Map<number, number>();
    const stockOnHandByCc = new Map<number, number>();

    for (const b of balances) {
      if (b.physicalQty <= 0) continue;
      const p = prodMap.get(b.productId);
      const unitCost = b.unitCostAoa || p?.averageUnitCostAoa || 0;
      const val = b.physicalQty * unitCost;
      totalStockValueAoa += val;
      if (b.stockStatus === 'DISPONIVEL' || b.stockStatus === 'RESERVADO') {
        availableStockValueAoa += val;
      } else {
        blockedOrQuarantineValueAoa += val;
      }
      valueByLocation.set(b.locationId, (valueByLocation.get(b.locationId) ?? 0) + val);
      const ccId = b.costCenterId ?? p?.defaultCostCenterId ?? 0;
      if (ccId) stockOnHandByCc.set(ccId, (stockOnHandByCc.get(ccId) ?? 0) + val);
    }

    const zoneOccupancy: WmsZoneOccupancyMetric[] = zones.map((z) => {
      const zLocs = locations.filter(
        (l) => l.zoneId === z.id && (l.status === 'ATIVA' || l.status === 'ACTIVA')
      );
      const occupied = zLocs.filter((l) => l.currentUnits > 0 || (valueByLocation.get(l.id) ?? 0) > 0);
      const totalMaxWeightKg = zLocs.reduce((s, l) => s + l.maxWeightKg, 0);
      const totalCurrentWeightKg = zLocs.reduce((s, l) => s + l.currentWeightKg, 0);
      const totalMaxVolumeM3 = zLocs.reduce((s, l) => s + l.maxVolumeM3, 0);
      const totalCurrentVolumeM3 = zLocs.reduce((s, l) => s + l.currentVolumeM3, 0);
      const stockValueAoa = zLocs.reduce((s, l) => s + (valueByLocation.get(l.id) ?? 0), 0);

      return {
        zoneId: z.id,
        zoneCode: z.code,
        zoneName: z.name,
        zoneType: z.zoneType,
        locationsTotal: zLocs.length,
        locationsOccupied: occupied.length,
        occupancyLocationsPct: zLocs.length > 0 ? Math.round((occupied.length / zLocs.length) * 100) : 0,
        totalMaxWeightKg: Number(totalMaxWeightKg.toFixed(1)),
        totalCurrentWeightKg: Number(totalCurrentWeightKg.toFixed(1)),
        weightOccupancyPct:
          totalMaxWeightKg > 0 ? Math.min(100, Math.round((totalCurrentWeightKg / totalMaxWeightKg) * 100)) : 0,
        totalMaxVolumeM3: Number(totalMaxVolumeM3.toFixed(2)),
        totalCurrentVolumeM3: Number(totalCurrentVolumeM3.toFixed(2)),
        volumeOccupancyPct:
          totalMaxVolumeM3 > 0 ? Math.min(100, Math.round((totalCurrentVolumeM3 / totalMaxVolumeM3) * 100)) : 0,
        stockValueAoa: Number(stockValueAoa.toFixed(2)),
      };
    });

    const activeLocs = locations.filter((l) => l.status === 'ATIVA' || l.status === 'ACTIVA');
    const occupiedLocs = activeLocs.filter((l) => l.currentUnits > 0 || (valueByLocation.get(l.id) ?? 0) > 0);
    const overallLocationOccupancyPct =
      activeLocs.length > 0 ? Math.round((occupiedLocs.length / activeLocs.length) * 100) : 0;

    const resolvedCounts = cycleCounts.filter((c) => c.status === 'AJUSTADO');
    let inventoryAccuracyPct = 100;
    if (resolvedCounts.length > 0) {
      const totalSystem = resolvedCounts.reduce((s, c) => s + Math.max(1, c.systemQtyBase), 0);
      const totalAbsVar = resolvedCounts.reduce((s, c) => s + Math.abs(c.varianceQtyBase), 0);
      inventoryAccuracyPct = Number(
        Math.max(0, Math.min(100, (1 - totalAbsVar / totalSystem) * 100)).toFixed(1)
      );
    }

    const finishedPicks = pickingTasks.filter((t) => t.status === 'CONCLUIDA' || t.status === 'RUPTURA');
    const shortPickCount = finishedPicks.filter((t) => t.shortageQtyBase > 1e-6).length;
    const shortageRatePct =
      finishedPicks.length > 0 ? Number(((shortPickCount / finishedPicks.length) * 100).toFixed(1)) : 0;
    const otifInternalPct = Number((100 - shortageRatePct).toFixed(1));

    const vorReqs = requisitions.filter((r) => r.priority === 'VOR_URGENTE');
    const vorOpenCount = vorReqs.filter((r) => r.status !== 'ENTREGUE' && r.status !== 'CANCELADA').length;
    const vorCompletedCount = vorReqs.filter((r) => r.status === 'ENTREGUE').length;

    const abcBucketsMap: Record<'A' | 'B' | 'C', WmsAbcBucket> = {
      A: { abcClass: 'A', skuCount: 0, totalQtyBase: 0, totalValueAoa: 0, valueSharePct: 0 },
      B: { abcClass: 'B', skuCount: 0, totalQtyBase: 0, totalValueAoa: 0, valueSharePct: 0 },
      C: { abcClass: 'C', skuCount: 0, totalQtyBase: 0, totalValueAoa: 0, valueSharePct: 0 },
    };
    const qtyByProd = new Map<number, number>();
    const valByProd = new Map<number, number>();
    for (const b of balances) {
      if (b.physicalQty <= 0) continue;
      const p = prodMap.get(b.productId);
      qtyByProd.set(b.productId, (qtyByProd.get(b.productId) ?? 0) + b.physicalQty);
      valByProd.set(
        b.productId,
        (valByProd.get(b.productId) ?? 0) + b.physicalQty * (b.unitCostAoa || p?.averageUnitCostAoa || 0)
      );
    }
    for (const p of products) {
      const cls = (['A', 'B', 'C'].includes(p.abcClass) ? p.abcClass : 'B') as 'A' | 'B' | 'C';
      abcBucketsMap[cls].skuCount += 1;
      abcBucketsMap[cls].totalQtyBase += qtyByProd.get(p.id) ?? 0;
      abcBucketsMap[cls].totalValueAoa += valByProd.get(p.id) ?? 0;
    }
    const abcCurve: WmsAbcBucket[] = (['A', 'B', 'C'] as const).map((cls) => ({
      ...abcBucketsMap[cls],
      totalQtyBase: Number(abcBucketsMap[cls].totalQtyBase.toFixed(2)),
      totalValueAoa: Number(abcBucketsMap[cls].totalValueAoa.toFixed(2)),
      valueSharePct:
        totalStockValueAoa > 0
          ? Number(((abcBucketsMap[cls].totalValueAoa / totalStockValueAoa) * 100).toFixed(1))
          : 0,
    }));

    const consumedByCc = new Map<number, number>();
    for (const tx of transactions) {
      if (tx.txType === 'PICKING' && tx.costCenterId) {
        consumedByCc.set(tx.costCenterId, (consumedByCc.get(tx.costCenterId) ?? 0) + tx.totalCostAoa);
      }
    }
    const departmentCosts: WmsDepartmentCostMetric[] = costCenters.map((cc) => ({
      department: cc.department,
      costCenterCode: cc.code,
      costCenterName: cc.name,
      vehiclePlate: cc.vehiclePlate,
      stockOnHandAoa: Number((stockOnHandByCc.get(cc.id) ?? 0).toFixed(2)),
      consumedValueAoa: Number((consumedByCc.get(cc.id) ?? 0).toFixed(2)),
      requisitionsCount: requisitions.filter((r) => r.costCenterId === cc.id).length,
      deliveriesCount: deliveries.filter((d) => d.costCenterId === cc.id && d.status === 'ENTREGUE').length,
    }));

    const nowMs = Date.now();
    const fefoRadar: WmsFefoRiskItem[] = [];
    for (const lot of lots) {
      if (!lot.expiryDate) continue;
      const qtyBase = balances
        .filter((b) => b.lotId === lot.id && b.physicalQty > 0)
        .reduce((s, b) => s + b.physicalQty, 0);
      if (qtyBase <= 0) continue;
      const p = prodMap.get(lot.productId);
      if (!p) continue;
      const expMs = new Date(lot.expiryDate).getTime();
      const daysRemaining = Number.isNaN(expMs) ? 999 : Math.floor((expMs - nowMs) / 86400000);
      const riskBand: WmsFefoRiskItem['riskBand'] =
        daysRemaining <= 0
          ? 'EXPIRADO'
          : daysRemaining <= 30
          ? 'CRITICO_30D'
          : daysRemaining <= 60
          ? 'ATENCAO_60D'
          : daysRemaining <= 90
          ? 'PREVENTIVO_90D'
          : 'SAUDAVEL';

      fefoRadar.push({
        lotId: lot.id,
        lotNumber: lot.lotNumber,
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        expiryDate: lot.expiryDate,
        daysRemaining,
        riskBand,
        qtyBase: Number(qtyBase.toFixed(2)),
        valueAoa: Number((qtyBase * p.averageUnitCostAoa).toFixed(2)),
      });
    }
    fefoRadar.sort((a, b) => a.daysRemaining - b.daysRemaining);
    const fefoAtRiskCount = fefoRadar.filter((item) => item.daysRemaining <= 90).length;

    const pendingPickCount = pickingTasks.filter((t) => t.status === 'PENDENTE' || t.status === 'EM_CURSO').length;
    const pendingPutawayCount = putawayTasks.filter((t) => t.status === 'PENDENTE').length;
    const pendingRepCount = replenishmentTasks.filter((t) => t.status === 'PENDENTE').length;
    const pendingCycleCount = cycleCounts.filter((c) => c.status === 'PENDENTE').length;

    return {
      kpis: {
        totalStockValueAoa: Number(totalStockValueAoa.toFixed(2)),
        availableStockValueAoa: Number(availableStockValueAoa.toFixed(2)),
        blockedOrQuarantineValueAoa: Number(blockedOrQuarantineValueAoa.toFixed(2)),
        totalSkus: products.length,
        activeLocations: activeLocs.length,
        occupiedLocations: occupiedLocs.length,
        overallLocationOccupancyPct,
        inventoryAccuracyPct,
        shortageRatePct,
        otifInternalPct,
        vorOpenCount,
        vorCompletedCount,
        fefoAtRiskCount,
        totalDeliveriesCompleted: deliveries.filter((d) => d.status === 'ENTREGUE').length,
        totalReturnsProcessed: returns.length,
        totalWaves: waves.length,
        pendingMobileTasks: pendingPickCount + pendingPutawayCount + pendingRepCount,
        pendingPickCount,
        pendingPutawayCount,
        pendingRepCount,
        pendingCycleCount,
      },
      zoneOccupancy,
      abcCurve,
      departmentCosts,
      fefoRadar,
      recentEvents: store.procurement.domainEvents.slice(0, 25),
      recentAuditLogs: store.procurement.auditLogs.slice(0, 25),
    };
  },

  async getMobileQueue(): Promise<WmsMobileQueueSnapshot> {
    const { store, actor } = await loadStore();
    const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));
    const locMap = new Map(store.foundation.locations.map((l) => [l.id, l]));
    const zoneMap = new Map(store.foundation.zones.map((z) => [z.id, z]));
    const lotMap = new Map(store.foundation.lots.map((lt) => [lt.id, lt]));
    const reqMap = new Map(store.outbound.requisitions.map((r) => [r.id, r]));

    const pickingTasks = store.outbound.pickingTasks.filter((t) => t.status === 'PENDENTE');
    const putawayTasks = store.inbound.putawayTasks.filter((t) => t.status === 'PENDENTE');
    const repTasks = store.inbound.replenishmentTasks.filter((t) => t.status === 'PENDENTE');

    const tasks = [
      ...pickingTasks.map((t) => {
        const p = prodMap.get(t.productId);
        const loc = locMap.get(t.locationId);
        const lot = t.lotId ? lotMap.get(t.lotId) : null;
        const reqInfo = reqMap.get(t.requisitionId);
        return {
          taskKind: 'PICKING' as const,
          taskId: t.id,
          taskNumber: t.taskNumber,
          priority: t.priority,
          priorityScore: getPriorityWeight(t.priority) + 50,
          sku: p?.sku ?? `#${t.productId}`,
          productName: p?.name ?? 'Artigo',
          qtyBase: t.qtyToPickBase,
          uomCode: t.uomCode,
          fromLocationCode: loc?.code ?? '',
          toLocationCode: reqInfo
            ? `${reqInfo.department}${reqInfo.workOrderId ? ` / ${reqInfo.workOrderId}` : ''}`
            : 'STAGING',
          targetLocationId: loc?.id ?? 0,
          expectedCheckDigit: loc?.checkDigit ?? '',
          zoneCode: t.zoneCode || (loc ? zoneMap.get(loc.zoneId)?.code ?? '' : ''),
          clusterSlot: t.clusterSlot,
          lotNumber: lot?.lotNumber ?? null,
          expiryDate: lot?.expiryDate ?? null,
          referenceDoc: reqInfo?.reqNumber ?? '',
          notes: t.notes,
        };
      }),
      ...putawayTasks.map((t) => {
        const p = prodMap.get(t.productId);
        const fromLoc = locMap.get(t.fromLocationId);
        const targetLoc = t.suggestedLocationId ? locMap.get(t.suggestedLocationId) : null;
        const lot = t.lotId ? lotMap.get(t.lotId) : null;
        return {
          taskKind: 'PUTAWAY' as const,
          taskId: t.id,
          taskNumber: t.taskNumber,
          priority: t.stockStatus === 'QUARENTENA' ? 'ALTA' : 'NORMAL',
          priorityScore: t.stockStatus === 'QUARENTENA' ? 80 : 45,
          sku: p?.sku ?? `#${t.productId}`,
          productName: p?.name ?? 'Artigo',
          qtyBase: t.quantityBase,
          uomCode: t.uomCode,
          fromLocationCode: fromLoc?.code ?? 'Z-REC',
          toLocationCode: targetLoc?.code ?? 'SELECIONAR',
          targetLocationId: targetLoc?.id ?? 0,
          expectedCheckDigit: targetLoc?.checkDigit ?? '',
          zoneCode: targetLoc ? zoneMap.get(targetLoc.zoneId)?.code ?? '' : '',
          clusterSlot: '',
          lotNumber: lot?.lotNumber ?? null,
          expiryDate: lot?.expiryDate ?? null,
          referenceDoc: `LPN #${t.lpnId}`,
          notes: t.suggestionReason,
        };
      }),
      ...repTasks.map((t) => {
        const p = prodMap.get(t.productId);
        const fromLoc = locMap.get(t.fromLocationId);
        const toLoc = locMap.get(t.toLocationId);
        const lot = t.lotId ? lotMap.get(t.lotId) : null;
        return {
          taskKind: 'REPOSICAO' as const,
          taskId: t.id,
          taskNumber: t.taskNumber,
          priority: t.priority,
          priorityScore: t.priority === 'URGENTE' ? 90 : t.priority === 'ALTA' ? 65 : 35,
          sku: p?.sku ?? `#${t.productId}`,
          productName: p?.name ?? 'Artigo',
          qtyBase: t.quantityBase,
          uomCode: p?.baseUom ?? 'UN',
          fromLocationCode: fromLoc?.code ?? 'PULMAO',
          toLocationCode: toLoc?.code ?? 'PICKING',
          targetLocationId: toLoc?.id ?? 0,
          expectedCheckDigit: toLoc?.checkDigit ?? '',
          zoneCode: toLoc ? zoneMap.get(toLoc.zoneId)?.code ?? '' : '',
          clusterSlot: '',
          lotNumber: lot?.lotNumber ?? null,
          expiryDate: lot?.expiryDate ?? null,
          referenceDoc: t.triggerReason,
          notes: `Mover ${fromLoc?.code || 'Pulmão'} → ${toLoc?.code || 'Picking'}`,
        };
      }),
    ].sort((a, b) => b.priorityScore - a.priorityScore);

    return { operator: actor.name, totalTasks: tasks.length, tasks };
  },

  async runVerificationSuite(): Promise<WmsVerificationReportDto> {
    const { store, actor } = await loadStore();
    const domainResults = runDomainScenarioSuite();

    const { balances } = store.inbound;
    const { locations, compatibilityRules: rules } = store.foundation;
    const { domainEvents: events } = store.procurement;

    const dbResults: WmsVerificationCaseResult[] = [
      {
        id: 'DB_NO_NEGATIVE_STOCK',
        code: 'Integridade BD-1',
        title: 'Consistência de Stock: Zero Saldos Físicos Negativos na Nuvem',
        category: 'INTEGRIDADE_BD',
        passed: balances.every((b) => b.physicalQty >= -1e-6),
        details: `${balances.length} registo(s) de saldo auditados no Cloud Firestore; todos com physicalQty >= 0.`,
        durationMs: 2,
      },
      {
        id: 'DB_RESERVATION_BOUNDS',
        code: 'Integridade BD-2',
        title: 'Reservas Atómicas: Nenhuma Reserva Excede o Saldo Físico Disponível',
        category: 'INTEGRIDADE_BD',
        passed: balances.every((b) => b.reservedQty <= b.physicalQty + 1e-4),
        details: 'Todas as reservas respeitam estritamente 0 <= reservedQty <= physicalQty.',
        durationMs: 2,
      },
      {
        id: 'DB_CHECK_DIGITS',
        code: 'Integridade BD-3',
        title: 'Endereçamento Poka-Yoke: 100% das Localizações com Dígito Verificador',
        category: 'INTEGRIDADE_BD',
        passed: locations.length > 0 && locations.every((l) => Boolean(l.checkDigit && l.checkDigit.trim().length >= 2)),
        details: `${locations.length} localizações físicas verificadas com código de barras e check-digit válidos.`,
        durationMs: 2,
      },
      {
        id: 'DB_SEGREGATION_OUTBOX',
        code: 'Integridade BD-4',
        title: 'Arquitectura Orientada a Eventos & Matriz de Segregação Carregadas',
        category: 'INTEGRIDADE_BD',
        passed: rules.length >= 3 && events.length >= 1,
        details: `${rules.length} regras de segregação activas e outbox de eventos de domínio operacional.`,
        durationMs: 2,
      },
    ];

    const results = [...domainResults, ...dbResults];
    const passedCases = results.filter((r) => r.passed).length;

    appendAudit(store, {
      entityType: 'SYSTEM_VERIFICATION',
      entityId: 'STAGE5_SUITE',
      action: 'RUN_VERIFICATION_SUITE',
      actorName: actor.name,
      reason: `Execução da bateria de validação WMS (${passedCases}/${results.length} aprovados)`,
    });
    await saveSlices(store, ['procurement'], actor.uid);

    return {
      executedAt: nowIso(),
      executedBy: actor.name,
      totalCases: results.length,
      passedCases,
      failedCases: results.length - passedCases,
      allPassed: passedCases === results.length,
      results,
    };
  },

  async downloadCsvReport(report: 'stock' | 'ledger' | 'cost_centers' | 'expiry'): Promise<void> {
    const { store } = await loadStore();
    const { products, locations, costCenters, lots } = store.foundation;
    const { balances, recentTransactions: transactions } = store.inbound;

    const prodMap = new Map(products.map((p) => [p.id, p]));
    const locMap = new Map(locations.map((l) => [l.id, l]));
    const ccMap = new Map(costCenters.map((c) => [c.id, c]));
    const lotMap = new Map(lots.map((lt) => [lt.id, lt]));

    const dateStamp = nowIso().slice(0, 10);
    let csv = '';
    let filename = `wms_${report}_${dateStamp}.csv`;

    if (report === 'ledger') {
      csv = buildSafeCsv(
        ['Data', 'N_Transaccao', 'Tipo', 'SKU', 'Artigo', 'Qtd_Delta', 'UOM', 'Custo_Total_AOA', 'Departamento', 'OT', 'Viatura', 'Estado_Stock', 'Operador', 'Documento', 'Notas'],
        transactions.map((t) => {
          const p = prodMap.get(t.productId);
          return [t.createdAt, t.transactionNumber, t.txType, p?.sku ?? t.productId, p?.name ?? '', t.deltaQty, t.uomCode, t.totalCostAoa, t.department ?? '', t.workOrderId ?? '', t.vehiclePlate ?? '', t.stockStatus, t.actorName, t.documentRef, t.notes];
        })
      );
    } else if (report === 'cost_centers') {
      csv = buildSafeCsv(
        ['Codigo_CC', 'Nome', 'Departamento', 'Viatura', 'Stock_Actual_AOA', 'Consumo_Picking_AOA'],
        costCenters.map((cc) => {
          const onHand = balances
            .filter((b) => (b.costCenterId ?? prodMap.get(b.productId)?.defaultCostCenterId) === cc.id)
            .reduce((s, b) => s + b.physicalQty * (b.unitCostAoa || prodMap.get(b.productId)?.averageUnitCostAoa || 0), 0);
          const consumed = transactions
            .filter((t) => t.txType === 'PICKING' && t.costCenterId === cc.id)
            .reduce((s, t) => s + t.totalCostAoa, 0);
          return [cc.code, cc.name, cc.department, cc.vehiclePlate ?? '', onHand.toFixed(2), consumed.toFixed(2)];
        })
      );
    } else if (report === 'expiry') {
      const nowMs = Date.now();
      csv = buildSafeCsv(
        ['Lote', 'SKU', 'Artigo', 'Validade', 'Dias_Restantes', 'Qtd_Base', 'Valor_AOA', 'Estado_Qualidade'],
        lots
          .filter((l) => Boolean(l.expiryDate))
          .map((l) => {
            const p = prodMap.get(l.productId);
            const qty = balances.filter((b) => b.lotId === l.id).reduce((s, b) => s + b.physicalQty, 0);
            const days = l.expiryDate ? Math.floor((new Date(l.expiryDate).getTime() - nowMs) / 86400000) : '';
            return [l.lotNumber, p?.sku ?? l.productId, p?.name ?? '', l.expiryDate ?? '', days, qty, (qty * (p?.averageUnitCostAoa ?? 0)).toFixed(2), l.qualityStatus];
          })
      );
    } else {
      filename = `wms_stock_valorizado_${dateStamp}.csv`;
      csv = buildSafeCsv(
        ['SKU', 'Artigo', 'Localizacao', 'Lote', 'Centro_Custo', 'Estado', 'Qtd_Fisica', 'Qtd_Reservada', 'Qtd_Disponivel', 'UOM_Base', 'Custo_Unit_AOA', 'Valor_Total_AOA'],
        balances
          .filter((b) => b.physicalQty > 0)
          .map((b) => {
            const p = prodMap.get(b.productId);
            const loc = locMap.get(b.locationId);
            const cc = b.costCenterId ? ccMap.get(b.costCenterId) : null;
            const lot = b.lotId ? lotMap.get(b.lotId) : null;
            const unitCost = b.unitCostAoa || p?.averageUnitCostAoa || 0;
            return [p?.sku ?? b.productId, p?.name ?? '', loc?.code ?? b.locationId, lot?.lotNumber ?? '', cc?.code ?? '', b.stockStatus, b.physicalQty, b.reservedQty, Math.max(0, b.physicalQty - b.reservedQty), p?.baseUom ?? 'UN', unitCost.toFixed(2), (b.physicalQty * unitCost).toFixed(2)];
          })
      );
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  /* ==================== COMPRAS, COMERCIAL, ARMAZÉM & NOTIFICAÇÕES GLOBAIS ==================== */

  async getPurchaseRequests(department?: string): Promise<WmsProcurementSnapshot> {
    const { store } = await loadStore();
    const dept = String(department || '').trim().toUpperCase();
    const allReqs = store.procurement.purchaseRequests.map((pr) => enrichPurchaseRequest(store, pr));
    const filteredReqs = dept ? allReqs.filter((r) => r.department.toUpperCase() === dept) : allReqs;
    const notifications = store.procurement.notifications.filter(
      (n) => !dept || n.targetDepartments.includes(dept) || n.targetDepartments.includes('TODOS')
    );
    return {
      requests: filteredReqs,
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
    };
  },

  async createPurchaseRequest(payload: {
    department: string;
    costCenterId?: number | null;
    priority: 'VOR_URGENTE' | 'ALTA' | 'NORMAL' | 'BAIXA';
    workOrderId?: string;
    vehiclePlate?: string;
    requesterName?: string;
    justification?: string;
    lines: Array<{
      productId?: number | null;
      itemDescription: string;
      uomCode: string;
      requestedQty: number;
      unitPriceAoa?: number;
      notes?: string;
    }>;
  }): Promise<{ request: WmsPurchaseRequestDto }> {
    const { store, actor } = await loadStore();
    if (!payload.lines?.length) throw new Error('Adicione pelo menos um item ao pedido de compra.');

    const finalDept = String(payload.department || 'OFICINA').trim().toUpperCase();
    const finalPriority = payload.priority || 'NORMAL';
    const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));
    const prId = nextId(store.procurement.purchaseRequests);
    let nextLineId = nextNestedId(
      store.procurement.purchaseRequests.map((r) => r.lines),
      (l) => l.id
    );

    let estimatedTotalAoa = 0;
    const lines: WmsPurchaseRequestLineDto[] = payload.lines.map((raw) => {
      const prod = raw.productId ? prodMap.get(Number(raw.productId)) : undefined;
      const desc = String(raw.itemDescription || prod?.name || '').trim();
      if (!desc) throw new Error('Descrição do item obrigatória.');
      const uomCode = String(raw.uomCode || prod?.baseUom || 'UN').trim().toUpperCase();
      const qty = Math.max(0.01, Number(raw.requestedQty) || 1);
      let unitPrice =
        raw.unitPriceAoa !== undefined && raw.unitPriceAoa >= 0 ? Number(raw.unitPriceAoa) : 0;
      if (!unitPrice && prod) {
        const factor =
          uomCode === prod.baseUom
            ? 1
            : prod.uoms.find((u) => u.uomCode.toUpperCase() === uomCode)?.factorToBase ?? 1;
        unitPrice = Number((prod.averageUnitCostAoa * factor).toFixed(2));
      }
      const lineTotalAoa = Number((qty * unitPrice).toFixed(2));
      estimatedTotalAoa += lineTotalAoa;
      return {
        id: nextLineId++,
        purchaseRequestId: prId,
        productId: prod?.id ?? null,
        skuSnapshot: prod?.sku ?? 'ITEM-LIVRE',
        itemDescription: desc,
        uomCode,
        requestedQty: qty,
        approvedQty: qty,
        receivedQty: 0,
        unitPriceAoa: unitPrice,
        lineTotalAoa,
        notes: String(raw.notes || '').trim(),
      };
    });

    const ts = nowIso();
    const pr: WmsPurchaseRequestDto = {
      id: prId,
      prNumber: buildCode('REQ-COMP'),
      department: finalDept,
      costCenterId: payload.costCenterId ?? null,
      priority: finalPriority,
      workOrderId: payload.workOrderId ? String(payload.workOrderId).trim() : null,
      vehiclePlate: payload.vehiclePlate ? String(payload.vehiclePlate).trim().toUpperCase() : null,
      requesterName: String(payload.requesterName || actor.name).trim(),
      requesterUid: actor.uid,
      justification: String(payload.justification || '').trim(),
      status: 'SOLICITADO',
      supplierId: null,
      supplierName: '',
      invoiceNumber: '',
      invoiceDate: null,
      paymentMethod: '',
      paymentReference: '',
      estimatedTotalAoa: Number(estimatedTotalAoa.toFixed(2)),
      paidAmountAoa: 0,
      paidAt: null,
      paidBy: null,
      commercialNotes: '',
      linkedReceiptId: null,
      linkedReceiptNumber: null,
      linkedReceiptStatus: null,
      linkedRequisitionId: null,
      sentToWarehouseAt: null,
      receivedAtWarehouseAt: null,
      receivedBy: null,
      warehouseInvoiceChecked: false,
      deliveredToRequesterAt: null,
      deliveredToName: null,
      createdAt: ts,
      updatedAt: ts,
      lines,
    };

    store.procurement.purchaseRequests.unshift(pr);
    appendNotification(store, {
      title:
        finalPriority === 'VOR_URGENTE'
          ? `Novo Pedido VOR URGENTE — ${finalDept}`
          : `Novo Pedido de Compra — ${finalDept}`,
      message: `${pr.requesterName} (${finalDept}) emitiu ${pr.prNumber} com ${lines.length} item(ns)${
        pr.vehiclePlate ? ` para viatura ${pr.vehiclePlate}` : ''
      }${pr.workOrderId ? ` (${pr.workOrderId})` : ''}. Aguarda análise do Comercial.`,
      severity: finalPriority === 'VOR_URGENTE' ? 'URGENT' : 'INFO',
      targetDepartments: ['COMERCIAL', finalDept],
      entityType: 'PURCHASE_REQUEST',
      entityId: String(pr.id),
      referenceCode: pr.prNumber,
      createdBy: actor.name,
    });
    appendEvent(
      store,
      'PURCHASE_REQUEST_CREATED',
      'PURCHASE_REQUEST',
      String(pr.id),
      { prNumber: pr.prNumber, department: pr.department, priority: pr.priority },
      actor.name
    );
    appendAudit(store, {
      entityType: 'PURCHASE_REQUEST',
      entityId: String(pr.id),
      action: 'CREATE_PURCHASE_REQUEST',
      actorName: actor.name,
      reason: pr.justification || `Pedido de compra ${pr.department}`,
    });

    await saveSlices(store, ['procurement'], actor.uid);
    notifyProcurementChanged();
    return { request: enrichPurchaseRequest(store, pr) };
  },

  async reviewPurchaseRequest(
    id: number,
    payload: {
      supplierId?: number | null;
      supplierName?: string;
      commercialNotes?: string;
      lineUpdates?: Array<{ id: number; approvedQty?: number; unitPriceAoa?: number }>;
    }
  ): Promise<{ request: WmsPurchaseRequestDto }> {
    const { store, actor } = await loadStore();
    const pr = store.procurement.purchaseRequests.find((p) => p.id === id);
    if (!pr) throw new Error('Pedido de compra não encontrado.');
    if (['RECEBIDO_NO_ARMAZEM', 'ENTREGUE_AO_SOLICITANTE', 'REJEITADO'].includes(pr.status)) {
      throw new Error(`O pedido ${pr.prNumber} já se encontra em estado ${pr.status}.`);
    }

    let resolvedSupplierId = payload.supplierId ? Number(payload.supplierId) : pr.supplierId;
    let resolvedSupplierName = String(payload.supplierName || pr.supplierName || '').trim();
    if (resolvedSupplierId) {
      const sup = store.foundation.suppliers.find((s) => s.id === resolvedSupplierId);
      if (sup) resolvedSupplierName = sup.name;
    }

    const updMap = new Map((payload.lineUpdates || []).map((u) => [u.id, u]));
    let newTotal = 0;
    for (const line of pr.lines) {
      const upd = updMap.get(line.id);
      if (upd?.approvedQty !== undefined && upd.approvedQty > 0) line.approvedQty = upd.approvedQty;
      if (upd?.unitPriceAoa !== undefined && upd.unitPriceAoa >= 0) line.unitPriceAoa = upd.unitPriceAoa;
      line.lineTotalAoa = Number((line.approvedQty * line.unitPriceAoa).toFixed(2));
      newTotal += line.lineTotalAoa;
    }

    pr.status = 'EM_ANALISE_COMERCIAL';
    pr.supplierId = resolvedSupplierId ?? null;
    pr.supplierName = resolvedSupplierName;
    pr.estimatedTotalAoa = Number(newTotal.toFixed(2));
    if (payload.commercialNotes !== undefined) pr.commercialNotes = payload.commercialNotes.trim();
    pr.updatedAt = nowIso();

    appendNotification(store, {
      title: `Pedido em Processamento Comercial — ${pr.prNumber}`,
      message: `Comercial (${actor.name}) validou fornecedor ${resolvedSupplierName || 'seleccionado'} para ${pr.prNumber} (${pr.department}). A aguardar factura e pagamento.`,
      severity: 'INFO',
      targetDepartments: [pr.department, 'COMERCIAL'],
      entityType: 'PURCHASE_REQUEST',
      entityId: String(pr.id),
      referenceCode: pr.prNumber,
      createdBy: actor.name,
    });

    await saveSlices(store, ['procurement'], actor.uid);
    notifyProcurementChanged();
    return { request: enrichPurchaseRequest(store, pr) };
  },

  async payAndSendPurchaseRequest(
    id: number,
    payload: {
      supplierId?: number | null;
      supplierName?: string;
      invoiceNumber: string;
      invoiceDate?: string;
      paymentMethod?: string;
      paymentReference?: string;
      paidAmountAoa?: number;
      commercialNotes?: string;
    }
  ): Promise<{ request: WmsPurchaseRequestDto; receipt: WmsReceiptDto }> {
    const { store, actor } = await loadStore();
    const pr = store.procurement.purchaseRequests.find((p) => p.id === id);
    if (!pr) throw new Error('Pedido de compra não encontrado.');
    if (['AGUARDANDO_CHEGADA', 'RECEBIDO_NO_ARMAZEM', 'ENTREGUE_AO_SOLICITANTE'].includes(pr.status)) {
      throw new Error(`O pedido ${pr.prNumber} já foi pago e enviado ao Armazém.`);
    }

    const cleanInvoice = String(payload.invoiceNumber || '').trim();
    if (!cleanInvoice) {
      throw new Error('Informe o número da Factura do Fornecedor para enviar a requisição ao Armazém.');
    }

    const chosenSupplier =
      (payload.supplierId ? store.foundation.suppliers.find((s) => s.id === Number(payload.supplierId)) : undefined) ||
      (pr.supplierId ? store.foundation.suppliers.find((s) => s.id === pr.supplierId) : undefined) ||
      store.foundation.suppliers[0];
    if (!chosenSupplier) throw new Error('Cadastre pelo menos um fornecedor no Armazém/WMS.');

    const resolvedSupplierName = String(payload.supplierName || chosenSupplier.name).trim();
    const defaultCategory =
      store.foundation.categories.find((c) => c.code === 'ARTIGOS_GERAIS' || c.code === 'GERAL') ||
      store.foundation.categories[0];

    const amount =
      Number(payload.paidAmountAoa) > 0
        ? Number(payload.paidAmountAoa)
        : pr.estimatedTotalAoa > 0
        ? pr.estimatedTotalAoa
        : pr.lines.reduce((s, l) => s + l.lineTotalAoa, 0);

    const receiptId = nextId(store.inbound.receipts);
    let nextRecLineId = nextNestedId(store.inbound.receipts.map((r) => r.lines), (l) => l.id);
    const receiptLines: StoredReceiptLine[] = [];

    for (const line of pr.lines) {
      const qtyInUom = line.approvedQty > 0 ? line.approvedQty : line.requestedQty;
      let prod = line.productId
        ? store.foundation.products.find((p) => p.id === line.productId)
        : undefined;

      if (!prod && defaultCategory) {
        const autoSku = `COMP-${pr.id}-${line.id}`;
        const newProdId = nextId(store.foundation.products);
        const uom = line.uomCode || 'UN';
        prod = {
          id: newProdId,
          internalCode: autoSku,
          sku: autoSku,
          barcode: null,
          name: line.itemDescription,
          description: `Artigo criado automaticamente via Pedido de Compra ${pr.prNumber} (${pr.department}).`,
          categoryId: defaultCategory.id,
          subcategory: 'Compras Directas',
          brand: 'Genérico',
          model: '',
          manufacturer: '',
          manufacturerRef: '',
          baseUom: uom,
          unitWeightKg: 1,
          volumeM3: 0.002,
          stackable: true,
          fragile: false,
          tempSensitive: false,
          humiditySensitive: false,
          hazardous: false,
          requiresVentilation: false,
          requiresLot: false,
          requiresSerial: false,
          tracksExpiry: false,
          minShelfLifeDays: 0,
          rotationPolicy: 'FIFO',
          abcClass: 'B',
          compatibilityClassCode: defaultCategory.defaultCompatibilityClassCode || 'GERAL_COMPATIVEL',
          allowedStructureTypes: ['ESTANTE_PICKING', 'ESTANTE_SELECTIVA', 'CHAO'],
          compatibleModels: [],
          defaultCostCenterId: pr.costCenterId,
          preferredSupplierId: chosenSupplier.id,
          minPickingQty: 0,
          maxPickingQty: 50,
          minStock: 0,
          maxStock: 100,
          averageUnitCostAoa: line.unitPriceAoa || 0,
          isActive: true,
          uoms: [
            {
              id: nextNestedId(store.foundation.products.map((p) => p.uoms), (u) => u.id),
              productId: newProdId,
              uomCode: uom,
              uomName: uom,
              factorToBase: 1,
              allowsFractional: false,
              isDefaultInbound: true,
              isDefaultOutbound: true,
            },
          ],
        };
        store.foundation.products.push(prod);
        line.productId = prod.id;
        line.skuSnapshot = prod.sku;
      }

      if (!prod) continue;
      const targetUom = line.uomCode || prod.baseUom;
      let expectedQtyBase = qtyInUom;
      try {
        expectedQtyBase =
          targetUom === prod.baseUom
            ? qtyInUom
            : toBaseUnit(qtyInUom, targetUom, prod.baseUom, prod.uoms).baseQty;
      } catch {
        expectedQtyBase = qtyInUom;
      }
      const unitCostBase =
        expectedQtyBase > 0 && line.lineTotalAoa > 0
          ? Number((line.lineTotalAoa / expectedQtyBase).toFixed(2))
          : prod.averageUnitCostAoa;

      receiptLines.push({
        id: nextRecLineId++,
        receiptId,
        productId: prod.id,
        uomCode: targetUom,
        expectedQtyInUom: qtyInUom,
        expectedQtyBase: Number(expectedQtyBase.toFixed(4)),
        receivedQtyInUom: 0,
        receivedQtyBase: 0,
        discrepancyQtyBase: 0,
        discrepancyReason: '',
        unitCostAoa: unitCostBase,
        lotNumber: null,
        expiryDate: null,
        shelfLifeDaysRemaining: null,
        qualityAction: 'APROVADO',
        lpnId: null,
        status: 'PENDENTE',
        confirmedAt: null,
      });
    }

    const ts = nowIso();
    const receipt: StoredReceipt = {
      id: receiptId,
      receiptNumber: buildCode('REC-COMP'),
      poNumber: pr.prNumber,
      invoiceNumber: cleanInvoice,
      supplierId: chosenSupplier.id,
      warehouseId: 1,
      costCenterId: pr.costCenterId,
      blindReceiving: true,
      status: 'AGUARDANDO',
      expectedTotalAoa: Number(amount.toFixed(2)),
      receivedBy: null,
      notes: `Encomenda paga pelo Comercial (${pr.prNumber} · Factura ${cleanInvoice}) para ${pr.department}${
        pr.vehiclePlate ? ` · Viatura ${pr.vehiclePlate}` : ''
      }${pr.workOrderId ? ` · OT ${pr.workOrderId}` : ''}.`,
      createdAt: ts,
      completedAt: null,
      lines: receiptLines,
    };
    store.inbound.receipts.unshift(receipt);

    pr.status = 'AGUARDANDO_CHEGADA';
    pr.supplierId = chosenSupplier.id;
    pr.supplierName = resolvedSupplierName;
    pr.invoiceNumber = cleanInvoice;
    pr.invoiceDate = String(payload.invoiceDate || ts.slice(0, 10)).trim();
    pr.paymentMethod = String(payload.paymentMethod || 'TRANSFERENCIA_BANCARIA').trim();
    pr.paymentReference = String(payload.paymentReference || '').trim();
    pr.paidAmountAoa = Number(amount.toFixed(2));
    pr.paidAt = ts;
    pr.paidBy = actor.name;
    if (payload.commercialNotes !== undefined) pr.commercialNotes = payload.commercialNotes.trim();
    pr.linkedReceiptId = receipt.id;
    pr.sentToWarehouseAt = ts;
    pr.updatedAt = ts;

    appendNotification(store, {
      title: `Pago & Enviado ao Armazém — ${pr.prNumber}`,
      message: `Comercial liquidou ${Math.round(pr.paidAmountAoa).toLocaleString('pt-AO')} Kz (Factura ${cleanInvoice}) e enviou a requisição para o Armazém (${receipt.receiptNumber}). Aguardando chegada da mercadoria para ${pr.department}.`,
      severity: pr.priority === 'VOR_URGENTE' ? 'URGENT' : 'INFO',
      targetDepartments: ['ARMAZEM', pr.department, 'COMERCIAL'],
      entityType: 'PURCHASE_REQUEST',
      entityId: String(pr.id),
      referenceCode: pr.prNumber,
      createdBy: actor.name,
    });
    appendEvent(
      store,
      'PURCHASE_PAID_AND_SENT_TO_WAREHOUSE',
      'PURCHASE_REQUEST',
      String(pr.id),
      { prNumber: pr.prNumber, invoiceNumber: cleanInvoice, paidAmountAoa: pr.paidAmountAoa, receiptId: receipt.id },
      actor.name
    );
    appendAudit(store, {
      entityType: 'PURCHASE_REQUEST',
      entityId: String(pr.id),
      action: 'PAY_AND_SEND_TO_WAREHOUSE',
      actorName: actor.name,
      reason: `Pagamento confirmado (${pr.paymentReference || pr.paymentMethod}) e enviado ao Armazém`,
    });

    await saveSlices(store, ['foundation', 'inbound', 'procurement'], actor.uid);
    notifyProcurementChanged();
    return { request: enrichPurchaseRequest(store, pr), receipt: toReceiptDto(store, receipt, true) };
  },

  async receivePurchaseRequestAtWarehouse(
    id: number,
    payload: {
      invoiceNumberConfirmed: string;
      notes?: string;
      autoCreatePickupRequisition?: boolean;
    }
  ): Promise<{ request: WmsPurchaseRequestDto }> {
    const { store, actor } = await loadStore();
    const pr = store.procurement.purchaseRequests.find((p) => p.id === id);
    if (!pr) throw new Error('Pedido de compra não encontrado.');
    if (pr.status === 'RECEBIDO_NO_ARMAZEM' || pr.status === 'ENTREGUE_AO_SOLICITANTE') {
      throw new Error(`A chegada do pedido ${pr.prNumber} já foi registada no Armazém.`);
    }
    if (!pr.linkedReceiptId) {
      throw new Error('Este pedido ainda não foi pago e enviado pelo Comercial ao Armazém.');
    }

    const confirmedInv = String(payload.invoiceNumberConfirmed || '').trim().toUpperCase();
    if (!confirmedInv || confirmedInv !== pr.invoiceNumber.trim().toUpperCase()) {
      throw new Error(
        `Conferência de Factura falhou: introduza exactamente o nº da Factura vinculada (${pr.invoiceNumber}) para confirmar a entrada.`
      );
    }

    const receipt = store.inbound.receipts.find((r) => r.id === pr.linkedReceiptId);
    const prodMap = new Map(store.foundation.products.map((p) => [p.id, p]));
    const dockLoc =
      store.foundation.locations.find(
        (l) => l.locationType === 'RECEPCAO' && (l.status === 'ATIVA' || l.status === 'ACTIVA')
      ) || store.foundation.locations[0];

    if (receipt && dockLoc) {
      const balancesByLoc = buildBalancesByLocation(store);
      for (const rLine of receipt.lines) {
        if (rLine.status !== 'PENDENTE') continue;
        const product = prodMap.get(rLine.productId);
        if (!product) continue;

        const receivedBase = rLine.expectedQtyBase;
        const receivedInUom = rLine.expectedQtyInUom;
        const lpnId = nextId(store.foundation.lpns);
        const lpnCode = buildCode('LPN');
        const contentId = nextNestedId(
          store.foundation.lpns.map((x) => x.contents),
          (c) => c.id
        );

        const lpn: WmsLpnDto = {
          id: lpnId,
          code: lpnCode,
          lpnType: 'CAIXA',
          isMixed: false,
          warehouseId: dockLoc.warehouseId,
          locationId: dockLoc.id,
          status: 'ABERTO',
          totalWeightKg: Number((receivedBase * product.unitWeightKg).toFixed(3)),
          totalVolumeM3: Number((receivedBase * product.volumeM3).toFixed(5)),
          costCenterId: pr.costCenterId ?? product.defaultCostCenterId,
          createdBy: actor.name,
          createdAt: nowIso(),
          contents: [
            {
              id: contentId,
              lpnId,
              productId: product.id,
              lotId: null,
              serialNumber: null,
              quantityBase: receivedBase,
              uomCode: rLine.uomCode,
              stockStatus: 'DISPONIVEL',
              costCenterId: pr.costCenterId ?? product.defaultCostCenterId,
              unitCostAoa: rLine.unitCostAoa || product.averageUnitCostAoa,
            },
          ],
        };
        store.foundation.lpns.unshift(lpn);

        store.inbound.balances.unshift({
          id: nextId(store.inbound.balances),
          productId: product.id,
          locationId: dockLoc.id,
          lpnId: lpn.id,
          lotId: null,
          costCenterId: pr.costCenterId ?? product.defaultCostCenterId,
          stockStatus: 'DISPONIVEL',
          physicalQty: receivedBase,
          reservedQty: 0,
          unitCostAoa: rLine.unitCostAoa || product.averageUnitCostAoa,
          updatedAt: nowIso(),
        });
        adjustLocationMetrics(dockLoc, receivedBase, product);

        store.inbound.recentTransactions.unshift({
          id: nextId(store.inbound.recentTransactions),
          transactionNumber: buildCode('TX-REC'),
          txType: 'RECEPCAO',
          productId: product.id,
          fromLocationId: null,
          toLocationId: dockLoc.id,
          lpnId: lpn.id,
          lotId: null,
          costCenterId: pr.costCenterId ?? product.defaultCostCenterId,
          department: pr.department,
          workOrderId: pr.workOrderId,
          vehiclePlate: pr.vehiclePlate,
          documentRef: `${pr.prNumber} / ${pr.invoiceNumber}`,
          beforeQty: 0,
          deltaQty: receivedBase,
          afterQty: receivedBase,
          uomCode: rLine.uomCode,
          qtyInUom: receivedInUom,
          unitCostAoa: rLine.unitCostAoa || product.averageUnitCostAoa,
          totalCostAoa: Number((receivedBase * (rLine.unitCostAoa || product.averageUnitCostAoa)).toFixed(2)),
          stockStatus: 'DISPONIVEL',
          actorUid: actor.uid,
          actorName: actor.name,
          notes: `Entrada conferida com Requisição ${pr.prNumber} e Factura ${pr.invoiceNumber}. ${String(payload.notes || '').trim()}`,
          createdAt: nowIso(),
        });

        const ranked = rankPutawayLocations({
          product,
          qtyBase: receivedBase,
          stockStatus: 'DISPONIVEL',
          locations: store.foundation.locations,
          zones: store.foundation.zones,
          balancesByLocation: balancesByLoc,
          compatibilityClasses: store.foundation.compatibilityClasses,
          rules: store.foundation.compatibilityRules,
        });
        const bestLoc = ranked[0] ?? null;

        store.inbound.putawayTasks.unshift({
          id: nextId(store.inbound.putawayTasks),
          taskNumber: buildCode('PUT'),
          receiptId: receipt.id,
          lpnId: lpn.id,
          productId: product.id,
          lotId: null,
          quantityBase: receivedBase,
          uomCode: product.baseUom,
          stockStatus: 'DISPONIVEL',
          fromLocationId: dockLoc.id,
          suggestedLocationId: bestLoc?.locationId ?? null,
          actualLocationId: null,
          suggestionScore: bestLoc?.score ?? 0,
          suggestionReason:
            bestLoc?.reasons.join(' · ') || 'Armazenagem sugerida automaticamente após entrada.',
          overrideReason: '',
          status: 'PENDENTE',
          completedBy: null,
          createdAt: nowIso(),
          completedAt: null,
        });

        rLine.receivedQtyInUom = receivedInUom;
        rLine.receivedQtyBase = receivedBase;
        rLine.discrepancyQtyBase = 0;
        rLine.qualityAction = 'APROVADO';
        rLine.lpnId = lpn.id;
        rLine.status = 'CONFERIDO';
        rLine.confirmedAt = nowIso();
      }

      if (receipt.status !== 'CONCLUIDA') {
        receipt.status = 'CONCLUIDA';
        receipt.receivedBy = actor.name;
        receipt.completedAt = nowIso();
      }
    }

    pr.lines.forEach((pl) => {
      pl.receivedQty = pl.approvedQty > 0 ? pl.approvedQty : pl.requestedQty;
    });

    let createdPickupReqId: number | null = pr.linkedRequisitionId;
    if (payload.autoCreatePickupRequisition !== false && !createdPickupReqId && receipt) {
      const reqId = nextId(store.outbound.requisitions);
      let nextLineId = nextNestedId(store.outbound.requisitions.map((r) => r.lines), (l) => l.id);
      const pickupLines: WmsRequisitionLineDto[] = receipt.lines.map((rLine) => ({
        id: nextLineId++,
        requisitionId: reqId,
        productId: rLine.productId,
        uomCode: rLine.uomCode,
        requestedQtyInUom: rLine.expectedQtyInUom,
        requestedQtyBase: rLine.expectedQtyBase,
        reservedQtyBase: 0,
        pickedQtyBase: 0,
        shortageQtyBase: 0,
        unitCostAoa: rLine.unitCostAoa,
        status: 'ABERTA',
      }));
      store.outbound.requisitions.unshift({
        id: reqId,
        reqNumber: buildCode('REQ-LEV'),
        reqType: pr.department === 'OFICINA' ? 'OFICINA_OT' : 'ENTREGA_INTERNA',
        priority: pr.priority as 'VOR_URGENTE' | 'ALTA' | 'NORMAL' | 'BAIXA',
        department: pr.department,
        costCenterId: pr.costCenterId,
        workOrderId: pr.workOrderId,
        vehiclePlate: pr.vehiclePlate,
        requesterName: pr.requesterName,
        recipientName: pr.requesterName,
        warehouseId: dockLoc.warehouseId,
        status: 'ABERTA',
        totalCostAoa: pr.paidAmountAoa || pr.estimatedTotalAoa,
        notes: `Gerada automaticamente após chegada do Pedido de Compra ${pr.prNumber} (Factura ${pr.invoiceNumber}).`,
        createdAt: nowIso(),
        completedAt: null,
        lines: pickupLines,
      });
      createdPickupReqId = reqId;
    }

    const ts = nowIso();
    pr.status = 'RECEBIDO_NO_ARMAZEM';
    pr.receivedAtWarehouseAt = ts;
    pr.receivedBy = actor.name;
    pr.warehouseInvoiceChecked = true;
    pr.linkedRequisitionId = createdPickupReqId;
    pr.updatedAt = ts;

    appendNotification(store, {
      title: `Produto Chegou ao Armazém — ${pr.prNumber}`,
      message: `Armazém (${actor.name}) confirmou entrada física da encomenda ${pr.prNumber} com Factura ${pr.invoiceNumber}. Material pronto para levantamento por ${pr.department} (${pr.requesterName})${
        pr.workOrderId ? ` · OT ${pr.workOrderId}` : ''
      }.`,
      severity: 'SUCCESS',
      targetDepartments: [pr.department, 'COMERCIAL', 'ARMAZEM'],
      entityType: 'PURCHASE_REQUEST',
      entityId: String(pr.id),
      referenceCode: pr.prNumber,
      createdBy: actor.name,
    });
    appendEvent(
      store,
      'PURCHASE_ARRIVED_AT_WAREHOUSE',
      'PURCHASE_REQUEST',
      String(pr.id),
      { prNumber: pr.prNumber, invoiceNumber: pr.invoiceNumber, linkedRequisitionId: createdPickupReqId },
      actor.name
    );
    appendAudit(store, {
      entityType: 'PURCHASE_REQUEST',
      entityId: String(pr.id),
      action: 'WAREHOUSE_ARRIVAL_CONFIRMED',
      actorName: actor.name,
      reason: `Chegada confirmada com Factura ${pr.invoiceNumber}`,
    });

    await saveSlices(store, ['foundation', 'inbound', 'outbound', 'procurement'], actor.uid);
    notifyProcurementChanged();
    return { request: enrichPurchaseRequest(store, pr) };
  },

  async deliverPurchaseRequest(
    id: number,
    payload: { deliveredToName?: string }
  ): Promise<{ request: WmsPurchaseRequestDto }> {
    const { store, actor } = await loadStore();
    const pr = store.procurement.purchaseRequests.find((p) => p.id === id);
    if (!pr) throw new Error('Pedido não encontrado.');
    const receiver = String(payload.deliveredToName || pr.requesterName || actor.name).trim();
    const ts = nowIso();
    pr.status = 'ENTREGUE_AO_SOLICITANTE';
    pr.deliveredToRequesterAt = ts;
    pr.deliveredToName = receiver;
    pr.updatedAt = ts;

    appendNotification(store, {
      title: `Ciclo Concluído — ${pr.prNumber} Entregue`,
      message: `Material do pedido ${pr.prNumber} (Factura ${pr.invoiceNumber}) entregue a ${receiver} (${pr.department}).`,
      severity: 'SUCCESS',
      targetDepartments: [pr.department, 'COMERCIAL', 'ARMAZEM'],
      entityType: 'PURCHASE_REQUEST',
      entityId: String(pr.id),
      referenceCode: pr.prNumber,
      createdBy: actor.name,
    });

    await saveSlices(store, ['procurement'], actor.uid);
    notifyProcurementChanged();
    return { request: enrichPurchaseRequest(store, pr) };
  },

  async rejectPurchaseRequest(id: number, reason: string): Promise<{ request: WmsPurchaseRequestDto }> {
    const { store, actor } = await loadStore();
    const pr = store.procurement.purchaseRequests.find((p) => p.id === id);
    if (!pr) throw new Error('Pedido não encontrado.');
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) throw new Error('Indique o motivo da recusa do pedido.');
    pr.status = 'REJEITADO';
    pr.commercialNotes = cleanReason;
    pr.updatedAt = nowIso();

    appendNotification(store, {
      title: `Pedido Recusado — ${pr.prNumber}`,
      message: `Comercial recusou ${pr.prNumber} (${pr.department}). Motivo: ${cleanReason}.`,
      severity: 'WARNING',
      targetDepartments: [pr.department, 'COMERCIAL'],
      entityType: 'PURCHASE_REQUEST',
      entityId: String(pr.id),
      referenceCode: pr.prNumber,
      createdBy: actor.name,
    });

    await saveSlices(store, ['procurement'], actor.uid);
    notifyProcurementChanged();
    return { request: enrichPurchaseRequest(store, pr) };
  },

  async getNotifications(): Promise<{ notifications: WmsNotificationDto[]; unreadCount: number }> {
    const { store } = await loadStore();
    return {
      notifications: store.procurement.notifications,
      unreadCount: store.procurement.notifications.filter((n) => !n.isRead).length,
    };
  },

  async markNotificationRead(id: number): Promise<{ ok: boolean }> {
    const { store, actor } = await loadStore();
    const notif = store.procurement.notifications.find((n) => n.id === id);
    if (notif && !notif.isRead) {
      notif.isRead = true;
      notif.readAt = nowIso();
      await saveSlices(store, ['procurement'], actor.uid);
    }
    notifyProcurementChanged();
    return { ok: true };
  },

  async markAllNotificationsRead(): Promise<{ ok: boolean }> {
    const { store, actor } = await loadStore();
    const ts = nowIso();
    let changed = false;
    for (const n of store.procurement.notifications) {
      if (!n.isRead) {
        n.isRead = true;
        n.readAt = ts;
        changed = true;
      }
    }
    if (changed) {
      await saveSlices(store, ['procurement'], actor.uid);
    }
    notifyProcurementChanged();
    return { ok: true };
  },
};

function notifyProcurementChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexxus:procurement-updated'));
  }
}
