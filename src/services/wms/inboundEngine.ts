/**
 * Motores de Domínio da Etapa 3 — WMS Inteligente NEXXUS
 *
 * Contém regras puras, determinísticas e testáveis para:
 * 1. Validação de Shelf-Life e Quarentena Automática na Recepção (FEFO)
 * 2. Motor Inteligente de Sugestão de Putaway Dirigido (Segregação + Hazmat + Curva ABC + Capacidade + Rota)
 * 3. Ordenação FIFO / FEFO e Validação dos 11 Estados Oficiais de Stock
 * 4. Scanner de Reposição Preventiva (Pulmão -> Picking)
 */

import {
  validateProductInLocation,
  type CompatibilityClassSpec,
  type CompatibilityRuleSpec,
  type LocationSegregationSpec,
  type ProductSegregationSpec,
  type ZoneSegregationSpec,
} from './compatibilityEngine.ts';

export const WMS_STOCK_STATUSES = [
  'DISPONIVEL',
  'RESERVADO',
  'BLOQUEADO',
  'QUARENTENA',
  'INSPECCAO',
  'EM_TRANSITO',
  'EM_PICKING',
  'STAGING',
  'DANIFICADO',
  'EXPIRADO',
  'REJEITADO',
] as const;

export type WmsStockStatus = (typeof WMS_STOCK_STATUSES)[number];

export interface ShelfLifeEvaluation {
  daysRemaining: number | null;
  qualityAction: 'APROVADO' | 'QUARENTENA' | 'REJEITADO';
  stockStatus: WmsStockStatus;
  reason: string;
}

/**
 * Avalia o shelf-life mínimo de um artigo sujeito a validade na recepção.
 */
export function evaluateShelfLife(params: {
  tracksExpiry: boolean;
  minShelfLifeDays: number;
  expiryDate?: string | null;
  referenceDate?: Date;
}): ShelfLifeEvaluation {
  const { tracksExpiry, minShelfLifeDays, expiryDate, referenceDate = new Date() } = params;

  if (!tracksExpiry) {
    return {
      daysRemaining: null,
      qualityAction: 'APROVADO',
      stockStatus: 'DISPONIVEL',
      reason: 'Artigo não sujeito a controlo de validade.',
    };
  }

  if (!expiryDate || !expiryDate.trim()) {
    return {
      daysRemaining: null,
      qualityAction: 'QUARENTENA',
      stockStatus: 'QUARENTENA',
      reason: 'Artigo com controlo de validade (FEFO) recebido sem data de expiração — encaminhado para quarentena.',
    };
  }

  const expTime = new Date(expiryDate).getTime();
  if (Number.isNaN(expTime)) {
    return {
      daysRemaining: null,
      qualityAction: 'QUARENTENA',
      stockStatus: 'QUARENTENA',
      reason: 'Data de validade inválida — encaminhado para quarentena.',
    };
  }

  const diffMs = expTime - referenceDate.getTime();
  const daysRemaining = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (daysRemaining <= 0) {
    return {
      daysRemaining,
      qualityAction: 'REJEITADO',
      stockStatus: 'EXPIRADO',
      reason: `Lote expirado (${daysRemaining} dias). Bloqueado automaticamente contra armazenagem disponível.`,
    };
  }

  if (minShelfLifeDays > 0 && daysRemaining < minShelfLifeDays) {
    return {
      daysRemaining,
      qualityAction: 'QUARENTENA',
      stockStatus: 'QUARENTENA',
      reason: `Shelf-life residual (${daysRemaining} dias) inferior ao mínimo exigido (${minShelfLifeDays} dias) — quarentena obrigatória.`,
    };
  }

  return {
    daysRemaining,
    qualityAction: 'APROVADO',
    stockStatus: 'DISPONIVEL',
    reason: `Validade conforme (${daysRemaining} dias restantes; mínimo ${minShelfLifeDays}d).`,
  };
}

export interface PutawayCandidateScore {
  locationId: number;
  locationCode: string;
  locationName: string;
  zoneCode: string;
  zoneName: string;
  checkDigit: string;
  score: number;
  reasons: string[];
  projectedWeightPct: number;
  projectedVolumePct: number;
}

/**
 * Motor algorítmico de Putaway Dirigido.
 * Avalia todas as localizações válidas através do motor real de segregação física e ordena por pontuação.
 */
export function rankPutawayLocations(params: {
  product: ProductSegregationSpec & { abcClass: string };
  qtyBase: number;
  stockStatus: string;
  locations: Array<LocationSegregationSpec & { zoneId: number; checkDigit: string; routeSequence: number; priority: number }>;
  zones: ZoneSegregationSpec[];
  balancesByLocation: Map<
    number,
    Array<{
      productId: number;
      sku: string;
      name: string;
      compatibilityClassCode: string;
      stockStatus: string;
      physicalQty: number;
    }>
  >;
  compatibilityClasses: CompatibilityClassSpec[];
  rules: CompatibilityRuleSpec[];
}): PutawayCandidateScore[] {
  const {
    product,
    qtyBase,
    stockStatus,
    locations,
    zones,
    balancesByLocation,
    compatibilityClasses,
    rules,
  } = params;

  const zoneById = new Map(zones.map((z) => [z.id, z]));
  const isRestrictedStatus = ['QUARENTENA', 'BLOQUEADO', 'DANIFICADO', 'EXPIRADO', 'REJEITADO'].includes(
    stockStatus.toUpperCase()
  );

  const candidates: PutawayCandidateScore[] = [];

  for (const loc of locations) {
    const zone = zoneById.get(loc.zoneId);
    if (!zone) continue;

    // Filtrar tipos de localização inadequados para armazenagem final
    if (['RECEPCAO', 'EXPEDICAO', 'DEVOLUCAO', 'BLOQUEADA'].includes(loc.locationType)) {
      continue;
    }

    if (isRestrictedStatus) {
      if (loc.locationType !== 'QUARENTENA' && loc.locationType !== 'INSPECCAO') {
        continue;
      }
    } else {
      if (loc.locationType === 'QUARENTENA' || loc.locationType === 'INSPECCAO') {
        continue;
      }
    }

    const existing = (balancesByLocation.get(loc.id) || []).filter((b) => b.physicalQty > 0);

    const validation = validateProductInLocation({
      product,
      qtyBase,
      stockStatus,
      location: loc,
      zone,
      existingProductsInLocation: existing.map((e) => ({
        productId: e.productId,
        sku: e.sku,
        name: e.name,
        compatibilityClassCode: e.compatibilityClassCode,
      })),
      existingStatusesInLocation: existing.map((e) => e.stockStatus),
      compatibilityClasses,
      rules,
    });

    if (!validation.allowed) {
      continue;
    }

    let score = 100;
    const reasons: string[] = [];

    if (isRestrictedStatus && loc.locationType === 'QUARENTENA') {
      score += 500;
      reasons.push('Zona de Quarentena obrigatória para stock retido');
    }

    if (
      loc.compatibilityClassCode &&
      loc.compatibilityClassCode.toUpperCase() === product.compatibilityClassCode.toUpperCase()
    ) {
      score += 220;
      reasons.push(`Classe dedicada (${loc.compatibilityClassCode})`);
    }

    if (product.hazardous && zone.hazmatApproved) {
      score += 150;
      reasons.push('Zona Hazmat certificada');
    }
    if (product.requiresVentilation && zone.ventilationRequired) {
      score += 80;
      reasons.push('Ventilação forçada activa');
    }
    if (product.humiditySensitive && zone.humidityControlled) {
      score += 60;
      reasons.push('Controlo de humidade');
    }

    // Alinhamento Curva ABC (A -> Picking rápido; C -> Pulmão)
    if (product.abcClass === 'A' && loc.locationType === 'PICKING') {
      score += 130;
      reasons.push('Curva A → Posição de Picking Rápido');
    } else if (product.abcClass === 'C' && loc.locationType === 'PULMAO') {
      score += 90;
      reasons.push('Curva C → Armazenagem em Pulmão');
    } else if (loc.locationType === 'PICKING') {
      score += 60;
      reasons.push('Acesso directo de picking');
    }

    // Consolidação inteligente de SKU já presente na posição
    const sameSkuPresent = existing.some((e) => e.productId === product.id);
    if (sameSkuPresent) {
      score += 85;
      reasons.push('Consolidação com stock existente do mesmo SKU');
    }

    // Ergonomia / Proximidade da rota
    const routeBonus = Math.max(0, 60 - Math.floor(loc.routeSequence / 15));
    score += routeBonus;
    if (loc.priority <= 20) {
      score += 30;
      reasons.push('Alta prioridade de alocação');
    }

    // Penalização ligeira se ficar perto de saturar peso/volume
    if (validation.projectedOccupancy.weightPct > 85) {
      score -= 25;
    }

    candidates.push({
      locationId: loc.id,
      locationCode: loc.code,
      locationName: loc.name,
      zoneCode: zone.code,
      zoneName: zone.name,
      checkDigit: loc.checkDigit,
      score,
      reasons,
      projectedWeightPct: validation.projectedOccupancy.weightPct,
      projectedVolumePct: validation.projectedOccupancy.volumePct,
    });
  }

  return candidates.sort((a, b) => b.score - a.score);
}

export interface AllocationBalanceCandidate {
  balanceId: number;
  productId: number;
  locationId: number;
  lpnId: number | null;
  lotId: number | null;
  stockStatus: string;
  availableQty: number;
  expiryDate: string | null;
  receivedAtIso: string;
}

/**
 * Ordena saldos disponíveis de um artigo respeitando estritamente FEFO ou FIFO.
 * Exclui automaticamente lotes expirados quando FEFO está activo.
 */
export function sortBalancesByRotation(
  balances: AllocationBalanceCandidate[],
  rotationPolicy: 'FIFO' | 'FEFO' | string,
  referenceDate = new Date()
): AllocationBalanceCandidate[] {
  const nowMs = referenceDate.getTime();
  const eligible = balances.filter((b) => {
    if (b.stockStatus !== 'DISPONIVEL' || b.availableQty <= 0) return false;
    if (rotationPolicy === 'FEFO' && b.expiryDate) {
      const expMs = new Date(b.expiryDate).getTime();
      if (!Number.isNaN(expMs) && expMs <= nowMs) return false;
    }
    return true;
  });

  return eligible.sort((a, b) => {
    if (rotationPolicy === 'FEFO') {
      const expA = a.expiryDate ? new Date(a.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
      const expB = b.expiryDate ? new Date(b.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
      if (expA !== expB) return expA - expB;
    }
    const recA = new Date(a.receivedAtIso).getTime() || 0;
    const recB = new Date(b.receivedAtIso).getTime() || 0;
    if (recA !== recB) return recA - recB;
    return a.balanceId - b.balanceId;
  });
}

export interface ReplenishmentRecommendation {
  productId: number;
  sku: string;
  productName: string;
  lotId: number | null;
  fromLocationId: number;
  toLocationId: number;
  quantityBase: number;
  currentPickingQty: number;
  minPickingQty: number;
  maxPickingQty: number;
  priority: 'ALTA' | 'NORMAL' | 'URGENTE';
}

/**
 * Detecta necessidades de reposição preventiva Pulmão -> Picking para todos os SKUs abaixo do ponto mínimo de picking.
 */
export function detectReplenishmentNeeds(params: {
  products: Array<{
    id: number;
    sku: string;
    name: string;
    rotationPolicy: string;
    minPickingQty: number;
    maxPickingQty: number;
    compatibilityClassCode: string;
  }>;
  locations: Array<{
    id: number;
    locationType: string;
    compatibilityClassCode: string | null;
    status: string;
    routeSequence: number;
  }>;
  balances: Array<{
    id: number;
    productId: number;
    locationId: number;
    lotId: number | null;
    stockStatus: string;
    physicalQty: number;
    reservedQty: number;
    expiryDate: string | null;
    receivedAtIso: string;
  }>;
  existingPendingProductIds: Set<number>;
}): ReplenishmentRecommendation[] {
  const { products, locations, balances, existingPendingProductIds } = params;
  const locMap = new Map(locations.map((l) => [l.id, l]));
  const recommendations: ReplenishmentRecommendation[] = [];

  for (const prod of products) {
    if (existingPendingProductIds.has(prod.id)) continue;
    if (prod.minPickingQty <= 0) continue;

    const prodBalances = balances.filter(
      (b) => b.productId === prod.id && b.stockStatus === 'DISPONIVEL' && b.physicalQty - b.reservedQty > 0
    );

    let pickingQty = 0;
    let preferredPickingLocId: number | null = null;
    const bulkCandidates: AllocationBalanceCandidate[] = [];

    for (const b of prodBalances) {
      const loc = locMap.get(b.locationId);
      if (!loc || loc.status !== 'ATIVA') continue;
      const avail = b.physicalQty - b.reservedQty;
      if (loc.locationType === 'PICKING') {
        pickingQty += avail;
        if (!preferredPickingLocId) preferredPickingLocId = loc.id;
      } else if (loc.locationType === 'PULMAO') {
        bulkCandidates.push({
          balanceId: b.id,
          productId: b.productId,
          locationId: b.locationId,
          lpnId: null,
          lotId: b.lotId,
          stockStatus: b.stockStatus,
          availableQty: avail,
          expiryDate: b.expiryDate,
          receivedAtIso: b.receivedAtIso,
        });
      }
    }

    if (pickingQty >= prod.minPickingQty || bulkCandidates.length === 0) {
      continue;
    }

    // Encontrar posição de picking destino (existente ou compatível vazia)
    if (!preferredPickingLocId) {
      const compatiblePicking = locations
        .filter(
          (l) =>
            l.status === 'ATIVA' &&
            l.locationType === 'PICKING' &&
            (!l.compatibilityClassCode ||
              l.compatibilityClassCode.toUpperCase() === prod.compatibilityClassCode.toUpperCase())
        )
        .sort((a, b) => a.routeSequence - b.routeSequence)[0];
      preferredPickingLocId = compatiblePicking?.id ?? null;
    }

    if (!preferredPickingLocId) continue;

    const sortedBulk = sortBalancesByRotation(bulkCandidates, prod.rotationPolicy);
    const source = sortedBulk[0];
    if (!source) continue;

    const needed = Math.max(1, prod.maxPickingQty - pickingQty);
    const transferQty = Math.min(needed, source.availableQty);

    recommendations.push({
      productId: prod.id,
      sku: prod.sku,
      productName: prod.name,
      lotId: source.lotId,
      fromLocationId: source.locationId,
      toLocationId: preferredPickingLocId,
      quantityBase: transferQty,
      currentPickingQty: pickingQty,
      minPickingQty: prod.minPickingQty,
      maxPickingQty: prod.maxPickingQty,
      priority: pickingQty <= 0 ? 'URGENTE' : pickingQty < prod.minPickingQty * 0.5 ? 'ALTA' : 'NORMAL',
    });
  }

  return recommendations;
}
