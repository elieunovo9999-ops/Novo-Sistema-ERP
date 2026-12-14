import { authFetch } from '../../lib/firebase';
import { wmsFirestoreEngine } from './wmsFirestoreEngine';
import type {
  CompatibilityRuleType,
  SegregationValidationResult,
} from './compatibilityEngine';
import type { UomConversionResult } from './uomConverter';

export interface WmsWarehouseDto {
  id: number;
  code: string;
  name: string;
  address: string;
  province: string;
  isActive: boolean;
}

export interface WmsZoneDto {
  id: number;
  warehouseId: number;
  code: string;
  name: string;
  zoneType: string;
  temperatureControlled: boolean;
  humidityControlled: boolean;
  ventilationRequired: boolean;
  hazmatApproved: boolean;
  securityLevel: string;
  isActive: boolean;
}

export interface WmsCompatibilityClassDto {
  id: number;
  code: string;
  name: string;
  description: string;
  colorHex: string;
  requiresHazmatZone: boolean;
  requiresVentilation: boolean;
  requiresTempControl: boolean;
  requiresHumidityControl: boolean;
}

export interface WmsCompatibilityRuleDto {
  id: number;
  classACode: string;
  classBCode: string;
  rule: CompatibilityRuleType;
  reason: string;
}

export interface WmsLocationDto {
  id: number;
  warehouseId: number;
  zoneId: number;
  code: string;
  name: string;
  structureType: string;
  locationType: string;
  aisle: string;
  rack: string;
  module: string;
  level: string;
  position: string;
  maxWeightKg: number;
  maxVolumeM3: number;
  maxUnits: number;
  currentWeightKg: number;
  currentVolumeM3: number;
  currentUnits: number;
  compatibilityClassCode: string | null;
  allowsMixedSku: boolean;
  allowsMixedLot: boolean;
  routeSequence: number;
  priority: number;
  status: string;
  barcode: string;
  checkDigit: string;
}

export interface WmsCategoryDto {
  id: number;
  code: string;
  name: string;
  departmentScope: string;
  description: string;
  defaultRotationPolicy: string;
  defaultCompatibilityClassCode: string;
  requiresLotByDefault: boolean;
  requiresSerialByDefault: boolean;
  tracksExpiryByDefault: boolean;
  defaultMinShelfLifeDays: number;
  isActive: boolean;
}

export interface WmsCostCenterDto {
  id: number;
  code: string;
  name: string;
  department: string;
  vehiclePlate: string | null;
  ownerName: string;
  isActive: boolean;
}

export interface WmsSupplierDto {
  id: number;
  code: string;
  name: string;
  taxId: string;
  contactEmail: string;
  contactPhone: string;
  paymentTerms: string;
}

export interface WmsProductUomDto {
  id: number;
  productId: number;
  uomCode: string;
  uomName: string;
  factorToBase: number;
  allowsFractional: boolean;
  isDefaultInbound: boolean;
  isDefaultOutbound: boolean;
}

export interface WmsProductDto {
  id: number;
  internalCode: string;
  sku: string;
  barcode: string | null;
  name: string;
  description: string;
  categoryId: number;
  subcategory: string;
  brand: string;
  model: string;
  manufacturer: string;
  manufacturerRef: string;
  baseUom: string;
  unitWeightKg: number;
  volumeM3: number;
  stackable: boolean;
  fragile: boolean;
  tempSensitive: boolean;
  humiditySensitive: boolean;
  hazardous: boolean;
  requiresVentilation: boolean;
  requiresLot: boolean;
  requiresSerial: boolean;
  tracksExpiry: boolean;
  minShelfLifeDays: number;
  rotationPolicy: string;
  abcClass: string;
  compatibilityClassCode: string;
  allowedStructureTypes: string[];
  compatibleModels: string[];
  defaultCostCenterId: number | null;
  preferredSupplierId: number | null;
  minPickingQty: number;
  maxPickingQty: number;
  minStock: number;
  maxStock: number;
  averageUnitCostAoa: number;
  isActive: boolean;
  uoms: WmsProductUomDto[];
}

export interface WmsLotDto {
  id: number;
  productId: number;
  lotNumber: string;
  manufactureDate: string | null;
  expiryDate: string | null;
  qualityStatus: string;
}

export interface WmsLpnContentDto {
  id: number;
  lpnId: number;
  productId: number;
  lotId: number | null;
  serialNumber: string | null;
  quantityBase: number;
  uomCode: string;
  stockStatus: string;
  costCenterId: number | null;
  unitCostAoa: number;
}

export interface WmsLpnDto {
  id: number;
  code: string;
  lpnType: string;
  isMixed: boolean;
  warehouseId: number;
  locationId: number | null;
  status: string;
  totalWeightKg: number;
  totalVolumeM3: number;
  costCenterId: number | null;
  createdBy: string;
  createdAt: string;
  contents: WmsLpnContentDto[];
}

export interface WmsBalanceDto {
  id: number;
  productId: number;
  locationId: number;
  lpnId: number | null;
  lotId: number | null;
  costCenterId: number | null;
  stockStatus: string;
  physicalQty: number;
  reservedQty: number;
  unitCostAoa: number;
}

export interface WmsDomainEventDto {
  id: number;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  payloadJson: string;
  actorName: string;
  outboxStatus: string;
  createdAt: string;
}

export interface WmsTransactionDto {
  id: number;
  transactionNumber: string;
  txType: string;
  productId: number;
  fromLocationId: number | null;
  toLocationId: number | null;
  lpnId: number | null;
  costCenterId: number | null;
  documentRef: string;
  deltaQty: number;
  uomCode: string;
  qtyInUom: number;
  totalCostAoa: number;
  stockStatus: string;
  actorName: string;
  notes: string;
  createdAt: string;
}

export interface WmsFoundationSnapshot {
  actor: { uid: string; email: string; name: string; role: string };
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
  balances: WmsBalanceDto[];
  recentTransactions: WmsTransactionDto[];
  domainEvents: WmsDomainEventDto[];
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Operação WMS não concluída.');
  }
  return data as T;
}

let cachedSqlAvailable: boolean | null = null;
let sqlCheckPromise: Promise<boolean> | null = null;

async function isSqlBackendAvailable(): Promise<boolean> {
  if (cachedSqlAvailable !== null) return cachedSqlAvailable;
  if (sqlCheckPromise) return sqlCheckPromise;
  sqlCheckPromise = (async () => {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) {
        cachedSqlAvailable = false;
        return false;
      }
      const data = await res.json().catch(() => ({}));
      cachedSqlAvailable = Boolean(data?.sqlConfigured);
      return cachedSqlAvailable;
    } catch {
      cachedSqlAvailable = false;
      return false;
    } finally {
      sqlCheckPromise = null;
    }
  })();
  return sqlCheckPromise;
}

export const wmsApiClient = {
  async getFoundation(): Promise<WmsFoundationSnapshot> {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.getFoundation();
    }
    const res = await authFetch('/api/wms/foundation');
    return parseJsonOrThrow<WmsFoundationSnapshot>(res);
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
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.createCategory(payload);
    }
    const res = await authFetch('/api/wms/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ category: WmsCategoryDto }>(res);
  },

  async createCostCenter(payload: {
    code: string;
    name: string;
    department: string;
    vehiclePlate?: string;
    ownerName?: string;
  }) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.createCostCenter(payload);
    }
    const res = await authFetch('/api/wms/cost-centers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ costCenter: WmsCostCenterDto }>(res);
  },

  async createProduct(payload: Record<string, unknown>) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.createProduct(payload);
    }
    const res = await authFetch('/api/wms/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ product: WmsProductDto }>(res);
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
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.addProductUom(productId, payload);
    }
    const res = await authFetch(`/api/wms/products/${productId}/uoms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ uom: WmsProductUomDto }>(res);
  },

  async convertUom(payload: {
    productId: number;
    qty: number;
    fromUom: string;
    toUom: string;
  }) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.convertUom(payload);
    }
    const res = await authFetch('/api/wms/uoms/convert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ conversion: UomConversionResult }>(res);
  },

  async createLocation(payload: Record<string, unknown>) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.createLocation(payload);
    }
    const res = await authFetch('/api/wms/locations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ location: WmsLocationDto }>(res);
  },

  async upsertCompatibilityRule(payload: {
    classACode: string;
    classBCode: string;
    rule: CompatibilityRuleType;
    reason: string;
  }) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.upsertCompatibilityRule(payload);
    }
    const res = await authFetch('/api/wms/compatibility/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ rule: WmsCompatibilityRuleDto }>(res);
  },

  async validateCompatibility(payload: {
    productId: number;
    locationId: number;
    qty: number;
    uomCode: string;
    stockStatus?: string;
  }) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.validateCompatibility(payload);
    }
    const res = await authFetch('/api/wms/compatibility/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{
      validation: SegregationValidationResult;
      convertedBaseQty: number;
      baseUom: string;
    }>(res);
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
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.createLpn(payload);
    }
    const res = await authFetch('/api/wms/lpns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ lpn: WmsLpnDto }>(res);
  },

  async moveLpn(lpnId: number, payload: { targetLocationId: number; checkDigit?: string }) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.moveLpn(lpnId, payload);
    }
    const res = await authFetch(`/api/wms/lpns/${lpnId}/move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ lpn: WmsLpnDto }>(res);
  },

  /* ==================== ETAPA 3: RECEPÇÃO CEGA, PUTAWAY, FEFO & REPOSIÇÃO ==================== */

  async getStage3(): Promise<WmsStage3Snapshot> {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.getStage3();
    }
    const res = await authFetch('/api/wms/operations/stage3');
    return parseJsonOrThrow<WmsStage3Snapshot>(res);
  },

  async createReceipt(payload: {
    poNumber?: string;
    invoiceNumber?: string;
    supplierId: number;
    costCenterId?: number | null;
    blindReceiving: boolean;
    notes?: string;
    lines: Array<{
      productId: number;
      qty: number;
      uomCode: string;
      unitCostAoa?: number;
    }>;
  }) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.createReceipt(payload);
    }
    const res = await authFetch('/api/wms/operations/receipts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ receipt: WmsReceiptDto }>(res);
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
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.confirmReceiptLine(receiptId, lineId, payload);
    }
    const res = await authFetch(
      `/api/wms/operations/receipts/${receiptId}/lines/${lineId}/confirm`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    return parseJsonOrThrow<{
      line: WmsReceiptLineDto;
      shelfLife: { qualityAction: string; stockStatus: string; reason: string };
      putawayTask: WmsPutawayTaskDto | null;
      discrepancyQtyBase: number;
    }>(res);
  },

  async completePutawayTask(
    taskId: number,
    payload: {
      targetLocationId?: number;
      checkDigit: string;
      overrideReason?: string;
    }
  ) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.completePutawayTask(taskId, payload);
    }
    const res = await authFetch(`/api/wms/operations/putaway/${taskId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ task: WmsPutawayTaskDto }>(res);
  },

  async changeStockStatus(payload: {
    balanceId: number;
    newStatus: string;
    reason?: string;
  }) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.changeStockStatus(payload);
    }
    const res = await authFetch('/api/wms/operations/stock/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ balance: WmsBalanceDto }>(res);
  },

  async scanReplenishment() {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.scanReplenishment();
    }
    const res = await authFetch('/api/wms/operations/replenishment/scan', {
      method: 'POST',
    });
    return parseJsonOrThrow<{ createdCount: number; tasks: WmsReplenishmentTaskDto[] }>(res);
  },

  async completeReplenishmentTask(taskId: number, payload: { checkDigit: string }) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.completeReplenishmentTask(taskId, payload);
    }
    const res = await authFetch(`/api/wms/operations/replenishment/${taskId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ task: WmsReplenishmentTaskDto }>(res);
  },

  async resolveCycleCount(id: number, payload: { countedQtyBase: number; notes?: string }) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.resolveCycleCount(id, payload);
    }
    const res = await authFetch(`/api/wms/operations/cycle-counts/${id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ cycleCount: WmsCycleCountDto }>(res);
  },

  /* ==================== ETAPA 4: REQUISIÇÕES VOR, ONDAS, PICKING, PACKING & DEVOLUÇÕES ==================== */

  async getStage4(): Promise<WmsStage4Snapshot> {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.getStage4();
    }
    const res = await authFetch('/api/wms/outbound/stage4');
    return parseJsonOrThrow<WmsStage4Snapshot>(res);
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
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.createRequisition(payload);
    }
    const res = await authFetch('/api/wms/outbound/requisitions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ requisition: WmsRequisitionDto }>(res);
  },

  async reserveRequisition(requisitionId: number) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.reserveRequisition(requisitionId);
    }
    const res = await authFetch(`/api/wms/outbound/requisitions/${requisitionId}/reserve`, {
      method: 'POST',
    });
    return parseJsonOrThrow<{
      requisition: WmsRequisitionDto;
      createdTasks: WmsPickingTaskDto[];
      totalAllocatedBase: number;
      totalShortageBase: number;
    }>(res);
  },

  async createWave(payload: {
    strategy: 'DISCRETO' | 'CLUSTER' | 'BATCH' | 'ZONA';
    requisitionIds: number[];
    assignedTo?: string;
    notes?: string;
  }) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.createWave(payload);
    }
    const res = await authFetch('/api/wms/outbound/waves', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ wave: WmsPickingWaveDto; tasks: WmsPickingTaskDto[] }>(res);
  },

  async completePickingTask(
    taskId: number,
    payload: { checkDigit: string; pickedQtyBase?: number; notes?: string }
  ) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.completePickingTask(taskId, payload);
    }
    const res = await authFetch(`/api/wms/outbound/picking/${taskId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{
      task: WmsPickingTaskDto;
      createdDelivery: WmsDeliveryDto | null;
      triggeredCycleCount: WmsCycleCountDto | null;
    }>(res);
  },

  async packDelivery(
    deliveryId: number,
    payload: { packagingType: string; volumesCount: number; notes?: string }
  ) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.packDelivery(deliveryId, payload);
    }
    const res = await authFetch(`/api/wms/outbound/deliveries/${deliveryId}/pack`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ delivery: WmsDeliveryDto }>(res);
  },

  async confirmDelivery(
    deliveryId: number,
    payload: { recipientName: string; receiverSignatureCode: string; notes?: string }
  ) {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.confirmDelivery(deliveryId, payload);
    }
    const res = await authFetch(`/api/wms/outbound/deliveries/${deliveryId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ delivery: WmsDeliveryDto }>(res);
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
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.createReturn(payload);
    }
    const res = await authFetch('/api/wms/outbound/returns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ returnRecord: WmsReturnDto }>(res);
  },

  /* ==================== ETAPA 5: ANALYTICS EXECUTIVO, TERMINAL MÓVEL, CSV & VERIFICAÇÃO ==================== */

  async getExecutiveAnalytics(): Promise<WmsExecutiveSnapshot> {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.getExecutiveAnalytics();
    }
    const res = await authFetch('/api/wms/analytics/executive');
    return parseJsonOrThrow<WmsExecutiveSnapshot>(res);
  },

  async getMobileQueue(): Promise<WmsMobileQueueSnapshot> {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.getMobileQueue();
    }
    const res = await authFetch('/api/wms/analytics/mobile-queue');
    return parseJsonOrThrow<WmsMobileQueueSnapshot>(res);
  },

  async runVerificationSuite(): Promise<WmsVerificationReportDto> {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.runVerificationSuite();
    }
    const res = await authFetch('/api/wms/analytics/verify-suite', {
      method: 'POST',
    });
    return parseJsonOrThrow<WmsVerificationReportDto>(res);
  },

  async downloadCsvReport(report: 'stock' | 'ledger' | 'cost_centers' | 'expiry'): Promise<void> {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.downloadCsvReport(report);
    }
    const res = await authFetch(`/api/wms/analytics/export-csv?report=${encodeURIComponent(report)}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data?.error || 'Não foi possível exportar o ficheiro CSV.');
    }
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = /filename="([^"]+)"/.exec(disposition);
    const filename = match?.[1] || `wms_${report}_${new Date().toISOString().slice(0, 10)}.csv`;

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
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.getPurchaseRequests(department);
    }
    const query = department ? `?department=${encodeURIComponent(department)}` : '';
    const res = await authFetch(`/api/wms/procurement/requests${query}`);
    return parseJsonOrThrow<WmsProcurementSnapshot>(res);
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
    if (!(await isSqlBackendAvailable())) {
      const data = await wmsFirestoreEngine.createPurchaseRequest(payload);
      notifyProcurementChanged();
      return data;
    }
    const res = await authFetch('/api/wms/procurement/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ request: WmsPurchaseRequestDto }>(res);
    notifyProcurementChanged();
    return data;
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
    if (!(await isSqlBackendAvailable())) {
      const data = await wmsFirestoreEngine.reviewPurchaseRequest(id, payload);
      notifyProcurementChanged();
      return data;
    }
    const res = await authFetch(`/api/wms/procurement/requests/${id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ request: WmsPurchaseRequestDto }>(res);
    notifyProcurementChanged();
    return data;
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
    if (!(await isSqlBackendAvailable())) {
      const data = await wmsFirestoreEngine.payAndSendPurchaseRequest(id, payload);
      notifyProcurementChanged();
      return data;
    }
    const res = await authFetch(`/api/wms/procurement/requests/${id}/pay-and-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ request: WmsPurchaseRequestDto; receipt: WmsReceiptDto }>(
      res
    );
    notifyProcurementChanged();
    return data;
  },

  async receivePurchaseRequestAtWarehouse(
    id: number,
    payload: {
      invoiceNumberConfirmed: string;
      notes?: string;
      autoCreatePickupRequisition?: boolean;
    }
  ): Promise<{ request: WmsPurchaseRequestDto }> {
    if (!(await isSqlBackendAvailable())) {
      const data = await wmsFirestoreEngine.receivePurchaseRequestAtWarehouse(id, payload);
      notifyProcurementChanged();
      return data;
    }
    const res = await authFetch(`/api/wms/procurement/requests/${id}/receive-at-warehouse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ request: WmsPurchaseRequestDto }>(res);
    notifyProcurementChanged();
    return data;
  },

  async deliverPurchaseRequest(
    id: number,
    payload: { deliveredToName?: string }
  ): Promise<{ request: WmsPurchaseRequestDto }> {
    if (!(await isSqlBackendAvailable())) {
      const data = await wmsFirestoreEngine.deliverPurchaseRequest(id, payload);
      notifyProcurementChanged();
      return data;
    }
    const res = await authFetch(`/api/wms/procurement/requests/${id}/deliver`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ request: WmsPurchaseRequestDto }>(res);
    notifyProcurementChanged();
    return data;
  },

  async rejectPurchaseRequest(
    id: number,
    reason: string
  ): Promise<{ request: WmsPurchaseRequestDto }> {
    if (!(await isSqlBackendAvailable())) {
      const data = await wmsFirestoreEngine.rejectPurchaseRequest(id, reason);
      notifyProcurementChanged();
      return data;
    }
    const res = await authFetch(`/api/wms/procurement/requests/${id}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    const data = await parseJsonOrThrow<{ request: WmsPurchaseRequestDto }>(res);
    notifyProcurementChanged();
    return data;
  },

  async getNotifications(): Promise<{
    notifications: WmsNotificationDto[];
    unreadCount: number;
  }> {
    if (!(await isSqlBackendAvailable())) {
      return wmsFirestoreEngine.getNotifications();
    }
    const res = await authFetch('/api/wms/procurement/notifications');
    return parseJsonOrThrow<{ notifications: WmsNotificationDto[]; unreadCount: number }>(res);
  },

  async markNotificationRead(id: number): Promise<{ ok: boolean }> {
    if (!(await isSqlBackendAvailable())) {
      const data = await wmsFirestoreEngine.markNotificationRead(id);
      notifyProcurementChanged();
      return data;
    }
    const res = await authFetch(`/api/wms/procurement/notifications/${id}/read`, {
      method: 'POST',
    });
    const data = await parseJsonOrThrow<{ ok: boolean }>(res);
    notifyProcurementChanged();
    return data;
  },

  async markAllNotificationsRead(): Promise<{ ok: boolean }> {
    if (!(await isSqlBackendAvailable())) {
      const data = await wmsFirestoreEngine.markAllNotificationsRead();
      notifyProcurementChanged();
      return data;
    }
    const res = await authFetch('/api/wms/procurement/notifications/read-all', {
      method: 'POST',
    });
    const data = await parseJsonOrThrow<{ ok: boolean }>(res);
    notifyProcurementChanged();
    return data;
  },
};

function notifyProcurementChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexxus:procurement-updated'));
  }
}

export interface WmsReceiptLineDto {
  id: number;
  receiptId: number;
  productId: number;
  uomCode: string;
  expectedQtyInUom: number | null;
  expectedQtyBase: number | null;
  blindMasked?: boolean;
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

export interface WmsReceiptDto {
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
  lines: WmsReceiptLineDto[];
}

export interface WmsPutawayTaskDto {
  id: number;
  taskNumber: string;
  receiptId: number | null;
  lpnId: number;
  productId: number;
  lotId: number | null;
  quantityBase: number;
  uomCode: string;
  stockStatus: string;
  fromLocationId: number;
  suggestedLocationId: number | null;
  actualLocationId: number | null;
  suggestionScore: number;
  suggestionReason: string;
  overrideReason: string;
  status: string;
  completedBy: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface WmsReplenishmentTaskDto {
  id: number;
  taskNumber: string;
  productId: number;
  lotId: number | null;
  fromLocationId: number;
  toLocationId: number;
  quantityBase: number;
  triggerReason: string;
  priority: string;
  status: string;
  completedBy: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface WmsCycleCountDto {
  id: number;
  countNumber: string;
  locationId: number;
  productId: number;
  systemQtyBase: number;
  countedQtyBase: number | null;
  varianceQtyBase: number;
  triggerReason: string;
  status: string;
  countedBy: string | null;
  notes: string;
  createdAt: string;
  completedAt: string | null;
}

export interface WmsStage3Snapshot {
  receipts: WmsReceiptDto[];
  putawayTasks: WmsPutawayTaskDto[];
  replenishmentTasks: WmsReplenishmentTaskDto[];
  cycleCounts: WmsCycleCountDto[];
  lots: WmsLotDto[];
  balances: WmsBalanceDto[];
  transactions: WmsTransactionDto[];
  stockStatusSummary: Record<
    string,
    { lines: number; totalQty: number; totalValueAoa: number }
  >;
}

export interface WmsRequisitionLineDto {
  id: number;
  requisitionId: number;
  productId: number;
  uomCode: string;
  requestedQtyInUom: number;
  requestedQtyBase: number;
  reservedQtyBase: number;
  pickedQtyBase: number;
  shortageQtyBase: number;
  unitCostAoa: number;
  status: string;
}

export interface WmsRequisitionDto {
  id: number;
  reqNumber: string;
  reqType: string;
  priority: string;
  department: string;
  costCenterId: number | null;
  workOrderId: string | null;
  vehiclePlate: string | null;
  requesterName: string;
  recipientName: string;
  warehouseId: number;
  status: string;
  totalCostAoa: number;
  notes: string;
  createdAt: string;
  completedAt: string | null;
  lines: WmsRequisitionLineDto[];
}

export interface WmsPickingWaveDto {
  id: number;
  waveNumber: string;
  strategy: string;
  priority: string;
  status: string;
  assignedTo: string | null;
  totalTasks: number;
  completedTasks: number;
  notes: string;
  createdAt: string;
  completedAt: string | null;
}

export interface WmsPickingTaskDto {
  id: number;
  taskNumber: string;
  waveId: number | null;
  requisitionId: number;
  requisitionLineId: number;
  productId: number;
  balanceId: number;
  locationId: number;
  lpnId: number | null;
  lotId: number | null;
  clusterSlot: string;
  routeSequence: number;
  zoneCode: string;
  qtyToPickBase: number;
  qtyPickedBase: number;
  shortageQtyBase: number;
  uomCode: string;
  priority: string;
  status: string;
  pickedBy: string | null;
  notes: string;
  createdAt: string;
  completedAt: string | null;
}

export interface WmsDeliveryDto {
  id: number;
  deliveryNumber: string;
  requisitionId: number;
  deliveryType: string;
  packagingType: string;
  volumesCount: number;
  totalWeightKg: number;
  costCenterId: number | null;
  department: string;
  workOrderId: string | null;
  vehiclePlate: string | null;
  recipientName: string;
  receiverSignatureCode: string;
  status: string;
  packedBy: string | null;
  dispatchedBy: string | null;
  packedAt: string | null;
  deliveredAt: string | null;
  notes: string;
  createdAt: string;
}

export interface WmsReturnDto {
  id: number;
  returnNumber: string;
  requisitionId: number | null;
  deliveryId: number | null;
  productId: number;
  lotId: number | null;
  quantityBase: number;
  uomCode: string;
  reason: string;
  condition: string;
  disposition: string;
  targetLocationId: number | null;
  status: string;
  processedBy: string | null;
  notes: string;
  createdAt: string;
  processedAt: string | null;
}

export interface WmsStage4Snapshot {
  requisitions: WmsRequisitionDto[];
  waves: WmsPickingWaveDto[];
  pickingTasks: WmsPickingTaskDto[];
  deliveries: WmsDeliveryDto[];
  returns: WmsReturnDto[];
}

export interface WmsAuditLogDto {
  id: number;
  entityType: string;
  entityId: string;
  action: string;
  actorName: string;
  reason: string;
  createdAt: string;
}

export interface WmsExecutiveSnapshot {
  kpis: {
    totalStockValueAoa: number;
    availableStockValueAoa: number;
    blockedOrQuarantineValueAoa: number;
    totalSkus: number;
    activeLocations: number;
    occupiedLocations: number;
    overallLocationOccupancyPct: number;
    inventoryAccuracyPct: number;
    shortageRatePct: number;
    otifInternalPct: number;
    vorOpenCount: number;
    vorCompletedCount: number;
    fefoAtRiskCount: number;
    totalDeliveriesCompleted: number;
    totalReturnsProcessed: number;
    totalWaves: number;
    pendingMobileTasks: number;
    pendingPickCount: number;
    pendingPutawayCount: number;
    pendingRepCount: number;
    pendingCycleCount: number;
  };
  zoneOccupancy: Array<{
    zoneId: number;
    zoneCode: string;
    zoneName: string;
    zoneType: string;
    locationsTotal: number;
    locationsOccupied: number;
    occupancyLocationsPct: number;
    totalMaxWeightKg: number;
    totalCurrentWeightKg: number;
    weightOccupancyPct: number;
    totalMaxVolumeM3: number;
    totalCurrentVolumeM3: number;
    volumeOccupancyPct: number;
    stockValueAoa: number;
  }>;
  abcCurve: Array<{
    abcClass: 'A' | 'B' | 'C';
    skuCount: number;
    totalQtyBase: number;
    totalValueAoa: number;
    valueSharePct: number;
  }>;
  departmentCosts: Array<{
    department: string;
    costCenterCode: string;
    costCenterName: string;
    vehiclePlate: string | null;
    stockOnHandAoa: number;
    consumedValueAoa: number;
    requisitionsCount: number;
    deliveriesCount: number;
  }>;
  fefoRadar: Array<{
    lotId: number;
    lotNumber: string;
    productId: number;
    sku: string;
    productName: string;
    expiryDate: string;
    daysRemaining: number;
    riskBand: 'EXPIRADO' | 'CRITICO_30D' | 'ATENCAO_60D' | 'PREVENTIVO_90D' | 'SAUDAVEL';
    qtyBase: number;
    valueAoa: number;
  }>;
  recentEvents: WmsDomainEventDto[];
  recentAuditLogs: WmsAuditLogDto[];
}

export interface WmsMobileTaskItem {
  taskKind: 'PICKING' | 'PUTAWAY' | 'REPOSICAO';
  taskId: number;
  taskNumber: string;
  priority: string;
  priorityScore: number;
  sku: string;
  productName: string;
  qtyBase: number;
  uomCode: string;
  fromLocationCode: string;
  toLocationCode: string;
  targetLocationId: number;
  expectedCheckDigit: string;
  zoneCode: string;
  clusterSlot: string;
  lotNumber: string | null;
  expiryDate: string | null;
  referenceDoc: string;
  notes: string;
}

export interface WmsMobileQueueSnapshot {
  operator: string;
  totalTasks: number;
  tasks: WmsMobileTaskItem[];
}

export interface WmsVerificationReportDto {
  executedAt: string;
  executedBy: string;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  allPassed: boolean;
  results: Array<{
    id: string;
    code: string;
    title: string;
    category: 'DOMINIO' | 'INTEGRIDADE_BD';
    passed: boolean;
    details: string;
    durationMs: number;
  }>;
}

export type WmsPurchaseRequestStatus =
  | 'SOLICITADO'
  | 'EM_ANALISE_COMERCIAL'
  | 'PAGO_E_FACTURADO'
  | 'AGUARDANDO_CHEGADA'
  | 'RECEBIDO_NO_ARMAZEM'
  | 'ENTREGUE_AO_SOLICITANTE'
  | 'REJEITADO';

export interface WmsPurchaseRequestLineDto {
  id: number;
  purchaseRequestId: number;
  productId: number | null;
  skuSnapshot: string;
  itemDescription: string;
  uomCode: string;
  requestedQty: number;
  approvedQty: number;
  receivedQty: number;
  unitPriceAoa: number;
  lineTotalAoa: number;
  notes: string;
}

export interface WmsPurchaseRequestDto {
  id: number;
  prNumber: string;
  department: string;
  costCenterId: number | null;
  priority: string;
  workOrderId: string | null;
  vehiclePlate: string | null;
  requesterName: string;
  requesterUid: string;
  justification: string;
  status: WmsPurchaseRequestStatus;
  supplierId: number | null;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string | null;
  paymentMethod: string;
  paymentReference: string;
  estimatedTotalAoa: number;
  paidAmountAoa: number;
  paidAt: string | null;
  paidBy: string | null;
  commercialNotes: string;
  linkedReceiptId: number | null;
  linkedReceiptNumber?: string | null;
  linkedReceiptStatus?: string | null;
  linkedRequisitionId: number | null;
  sentToWarehouseAt: string | null;
  receivedAtWarehouseAt: string | null;
  receivedBy: string | null;
  warehouseInvoiceChecked: boolean;
  deliveredToRequesterAt: string | null;
  deliveredToName: string | null;
  createdAt: string;
  updatedAt: string;
  lines: WmsPurchaseRequestLineDto[];
}

export interface WmsNotificationDto {
  id: number;
  title: string;
  message: string;
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'URGENT';
  targetDepartmentsJson: string;
  targetDepartments: string[];
  entityType: string;
  entityId: string;
  referenceCode: string;
  isRead: boolean;
  createdBy: string;
  createdAt: string;
  readAt: string | null;
}

export interface WmsProcurementSnapshot {
  requests: WmsPurchaseRequestDto[];
  notifications: WmsNotificationDto[];
  unreadCount: number;
}


