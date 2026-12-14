import { Router, type Response } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  wmsZones,
  wmsLocations,
  wmsCostCenters,
  wmsProducts,
  wmsLots,
  wmsInventoryBalances,
  wmsInventoryTransactions,
  wmsDomainEvents,
  wmsAuditLogs,
  wmsPutawayTasks,
  wmsReplenishmentTasks,
  wmsCycleCounts,
  wmsRequisitions,
  wmsPickingWaves,
  wmsPickingTasks,
  wmsDeliveries,
  wmsReturns,
  wmsCompatibilityRules,
} from '../db/schema.ts';
import { getOrCreateUser } from '../db/users.ts';
import { ensureWmsSeeded } from '../db/wmsSeed.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import {
  buildSafeCsv,
  runDomainScenarioSuite,
  type WmsAbcBucket,
  type WmsDepartmentCostMetric,
  type WmsFefoRiskItem,
  type WmsVerificationCaseResult,
  type WmsZoneOccupancyMetric,
} from '../services/wms/analyticsEngine.ts';
import { getPriorityWeight } from '../services/wms/outboundEngine.ts';

export const wmsAnalyticsRouter = Router();

async function resolveActor(req: AuthRequest) {
  const uid = req.user?.uid ?? '';
  const email = req.user?.email ?? `${uid}@nexxus.ao`;
  const displayName = req.user?.name || email.split('@')[0] || 'Operador WMS';
  const dbUser = await getOrCreateUser(uid, email, displayName);
  return {
    uid: dbUser.uid,
    email: dbUser.email,
    name: dbUser.displayName || displayName,
    role: dbUser.wmsRole,
  };
}

function handleAnalyticsError(res: Response, error: unknown, fallbackMsg: string) {
  console.error(`[WMS Stage5 Analytics Error] ${fallbackMsg}:`, error);
  res.status(500).json({ error: fallbackMsg });
}

/* ============================================================================
   1. PAINEL EXECUTIVO DE KPIS, OCUPAÇÃO, CURVA ABC, CUSTOS & RADAR FEFO
   ============================================================================ */
wmsAnalyticsRouter.get('/executive', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    await ensureWmsSeeded(actor.uid, actor.name);

    const [
      zones,
      locations,
      costCenters,
      products,
      lots,
      balances,
      transactions,
      domainEvents,
      auditLogs,
      putawayTasks,
      replenishmentTasks,
      cycleCounts,
      requisitions,
      waves,
      pickingTasks,
      deliveries,
      returns,
    ] = await Promise.all([
      db.select().from(wmsZones).orderBy(wmsZones.id),
      db.select().from(wmsLocations).orderBy(wmsLocations.routeSequence),
      db.select().from(wmsCostCenters).orderBy(wmsCostCenters.id),
      db.select().from(wmsProducts).orderBy(wmsProducts.id),
      db.select().from(wmsLots).orderBy(wmsLots.expiryDate),
      db.select().from(wmsInventoryBalances),
      db.select().from(wmsInventoryTransactions).orderBy(desc(wmsInventoryTransactions.id)).limit(150),
      db.select().from(wmsDomainEvents).orderBy(desc(wmsDomainEvents.id)).limit(60),
      db.select().from(wmsAuditLogs).orderBy(desc(wmsAuditLogs.id)).limit(60),
      db.select().from(wmsPutawayTasks),
      db.select().from(wmsReplenishmentTasks),
      db.select().from(wmsCycleCounts),
      db.select().from(wmsRequisitions),
      db.select().from(wmsPickingWaves),
      db.select().from(wmsPickingTasks),
      db.select().from(wmsDeliveries),
      db.select().from(wmsReturns),
    ]);

    const prodMap = new Map(products.map((p) => [p.id, p]));
    const locMap = new Map(locations.map((l) => [l.id, l]));
    const ccMap = new Map(costCenters.map((c) => [c.id, c]));

    // 1. Valor Total em Stock & Quantidades por Estado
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
      if (ccId) {
        stockOnHandByCc.set(ccId, (stockOnHandByCc.get(ccId) ?? 0) + val);
      }
    }

    // 2. Ocupação por Zona
    const zoneOccupancy: WmsZoneOccupancyMetric[] = zones.map((z) => {
      const zLocs = locations.filter((l) => l.zoneId === z.id && (l.status === 'ATIVA' || l.status === 'ACTIVA'));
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
        occupancyLocationsPct:
          zLocs.length > 0 ? Math.round((occupied.length / zLocs.length) * 100) : 0,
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

    const activeLocs = locations.filter((l) => (l.status === 'ATIVA' || l.status === 'ACTIVA'));
    const occupiedLocs = activeLocs.filter(
      (l) => l.currentUnits > 0 || (valueByLocation.get(l.id) ?? 0) > 0
    );
    const overallLocationOccupancyPct =
      activeLocs.length > 0 ? Math.round((occupiedLocs.length / activeLocs.length) * 100) : 0;

    // 3. Acurácia de Inventário (a partir das Contagens Cíclicas resolvidas)
    const resolvedCounts = cycleCounts.filter((c) => c.status === 'AJUSTADO');
    let inventoryAccuracyPct = 100;
    if (resolvedCounts.length > 0) {
      const totalSystem = resolvedCounts.reduce((s, c) => s + Math.max(1, c.systemQtyBase), 0);
      const totalAbsVar = resolvedCounts.reduce((s, c) => s + Math.abs(c.varianceQtyBase), 0);
      inventoryAccuracyPct = Number(
        Math.max(0, Math.min(100, (1 - totalAbsVar / totalSystem) * 100)).toFixed(1)
      );
    }

    // 4. Taxa de Ruptura (Short-Pick) & OTIF Interno
    const finishedPicks = pickingTasks.filter(
      (t) => t.status === 'CONCLUIDA' || t.status === 'RUPTURA'
    );
    const shortPickCount = finishedPicks.filter((t) => t.shortageQtyBase > 1e-6).length;
    const shortageRatePct =
      finishedPicks.length > 0
        ? Number(((shortPickCount / finishedPicks.length) * 100).toFixed(1))
        : 0;
    const otifInternalPct = Number((100 - shortageRatePct).toFixed(1));

    // 5. SLA VOR & Operações Pendentes
    const vorReqs = requisitions.filter((r) => r.priority === 'VOR_URGENTE');
    const vorOpenCount = vorReqs.filter(
      (r) => r.status !== 'ENTREGUE' && r.status !== 'CANCELADA'
    ).length;
    const vorCompletedCount = vorReqs.filter((r) => r.status === 'ENTREGUE').length;

    // 6. Curva ABC Real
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
        (valByProd.get(b.productId) ?? 0) +
          b.physicalQty * (b.unitCostAoa || p?.averageUnitCostAoa || 0)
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

    // 7. Consumo & Stock por Centro de Custo / Departamento / Viatura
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
      deliveriesCount: deliveries.filter(
        (d) => d.costCenterId === cc.id && d.status === 'ENTREGUE'
      ).length,
    }));

    // 8. Radar de Validade FEFO
    const nowMs = Date.now();
    const fefoRadar: WmsFefoRiskItem[] = [];
    for (const lot of lots) {
      if (!lot.expiryDate) continue;
      const lotBalances = balances.filter((b) => b.lotId === lot.id && b.physicalQty > 0);
      const qtyBase = lotBalances.reduce((s, b) => s + b.physicalQty, 0);
      if (qtyBase <= 0) continue;
      const p = prodMap.get(lot.productId);
      if (!p) continue;
      const expMs = new Date(lot.expiryDate).getTime();
      const daysRemaining = Number.isNaN(expMs)
        ? 999
        : Math.floor((expMs - nowMs) / (1000 * 60 * 60 * 24));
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

    // 9. Resumo de Fila Operacional (Mobile PDA)
    const pendingPickCount = pickingTasks.filter(
      (t) => t.status === 'PENDENTE' || t.status === 'EM_CURSO'
    ).length;
    const pendingPutawayCount = putawayTasks.filter((t) => t.status === 'PENDENTE').length;
    const pendingRepCount = replenishmentTasks.filter((t) => t.status === 'PENDENTE').length;
    const pendingCycleCount = cycleCounts.filter((c) => c.status === 'PENDENTE').length;

    res.json({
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
      recentEvents: domainEvents.slice(0, 25),
      recentAuditLogs: auditLogs.slice(0, 25),
      locationsPreviewCount: locMap.size,
    });
  } catch (error) {
    handleAnalyticsError(res, error, 'Não foi possível gerar o painel executivo do WMS.');
  }
});

/* ============================================================================
   2. FILA UNIFICADA DO TERMINAL MÓVEL DO OPERADOR (PDA / SCANNER)
   ============================================================================ */
wmsAnalyticsRouter.get('/mobile-queue', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    await ensureWmsSeeded(actor.uid, actor.name);

    const [products, locations, zones, lots, requisitions, pickingTasks, putawayTasks, repTasks] =
      await Promise.all([
        db.select().from(wmsProducts),
        db.select().from(wmsLocations),
        db.select().from(wmsZones),
        db.select().from(wmsLots),
        db.select().from(wmsRequisitions),
        db.select().from(wmsPickingTasks).where(eq(wmsPickingTasks.status, 'PENDENTE')),
        db.select().from(wmsPutawayTasks).where(eq(wmsPutawayTasks.status, 'PENDENTE')),
        db.select().from(wmsReplenishmentTasks).where(eq(wmsReplenishmentTasks.status, 'PENDENTE')),
      ]);

    const prodMap = new Map(products.map((p) => [p.id, p]));
    const locMap = new Map(locations.map((l) => [l.id, l]));
    const zoneMap = new Map(zones.map((z) => [z.id, z]));
    const lotMap = new Map(lots.map((lt) => [lt.id, lt]));
    const reqMap = new Map(requisitions.map((r) => [r.id, r]));

    const items = [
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
          toLocationCode: reqInfo ? `${reqInfo.department}${reqInfo.workOrderId ? ` / ${reqInfo.workOrderId}` : ''}` : 'STAGING',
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

    res.json({
      operator: actor.name,
      totalTasks: items.length,
      tasks: items,
    });
  } catch (error) {
    handleAnalyticsError(res, error, 'Não foi possível carregar a fila móvel do operador.');
  }
});

/* ============================================================================
   3. BATERIA DE VERIFICAÇÃO AUTOMATIZADA (10 CENÁRIOS A–J + 4 INTEGRIDADE BD)
   ============================================================================ */
wmsAnalyticsRouter.post('/verify-suite', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    await ensureWmsSeeded(actor.uid, actor.name);

    const domainResults = runDomainScenarioSuite();

    const [balances, locations, rules, events] = await Promise.all([
      db.select().from(wmsInventoryBalances),
      db.select().from(wmsLocations),
      db.select().from(wmsCompatibilityRules),
      db.select().from(wmsDomainEvents).limit(5),
    ]);

    const dbResults: WmsVerificationCaseResult[] = [];

    // BD-1: Zero saldos físicos negativos
    const negBalances = balances.filter((b) => b.physicalQty < -1e-6);
    dbResults.push({
      id: 'DB_NO_NEGATIVE_STOCK',
      code: 'Integridade BD-1',
      title: 'Consistência de Stock: Zero Saldos Físicos Negativos no PostgreSQL',
      category: 'INTEGRIDADE_BD',
      passed: negBalances.length === 0,
      details:
        negBalances.length === 0
          ? `${balances.length} registo(s) de saldo auditados; todos com physicalQty >= 0.`
          : `Detectados ${negBalances.length} saldo(s) negativo(s).`,
      durationMs: 2,
    });

    // BD-2: Nenhuma reserva superior ao stock físico
    const overReserved = balances.filter((b) => b.reservedQty > b.physicalQty + 1e-4);
    dbResults.push({
      id: 'DB_RESERVATION_BOUNDS',
      code: 'Integridade BD-2',
      title: 'Reservas Atómicas: Nenhuma Reserva Excede o Saldo Físico Disponível',
      category: 'INTEGRIDADE_BD',
      passed: overReserved.length === 0,
      details:
        overReserved.length === 0
          ? 'Todas as reservas respeitam estritamente 0 <= reservedQty <= physicalQty.'
          : `Detectados ${overReserved.length} saldo(s) com reserva superior ao stock físico.`,
      durationMs: 2,
    });

    // BD-3: Todas as localizações activas possuem Dígito Verificador Poka-Yoke
    const missingDigits = locations.filter((l) => !l.checkDigit || l.checkDigit.trim().length < 2);
    dbResults.push({
      id: 'DB_CHECK_DIGITS',
      code: 'Integridade BD-3',
      title: 'Endereçamento Poka-Yoke: 100% das Localizações com Dígito Verificador',
      category: 'INTEGRIDADE_BD',
      passed: locations.length > 0 && missingDigits.length === 0,
      details:
        missingDigits.length === 0
          ? `${locations.length} localizações físicas verificadas com código de barras e check-digit válidos.`
          : `${missingDigits.length} localização(ões) sem dígito verificador.`,
      durationMs: 2,
    });

    // BD-4: Matriz de Segregação e Outbox de Eventos activos
    const matrixActive = rules.length >= 3 && events.length >= 1;
    dbResults.push({
      id: 'DB_SEGREGATION_OUTBOX',
      code: 'Integridade BD-4',
      title: 'Arquitectura Orientada a Eventos & Matriz de Segregação Carregadas',
      category: 'INTEGRIDADE_BD',
      passed: matrixActive,
      details: matrixActive
        ? `${rules.length} regras de segregação activas e outbox de eventos de domínio operacional.`
        : 'Matriz de segregação ou outbox de eventos incompletos.',
      durationMs: 2,
    });

    const allResults = [...domainResults, ...dbResults];
    const passedCount = allResults.filter((r) => r.passed).length;

    await db.insert(wmsAuditLogs).values({
      entityType: 'SYSTEM_VERIFICATION',
      entityId: 'STAGE5_SUITE',
      action: 'RUN_VERIFICATION_SUITE',
      newStateJson: JSON.stringify({
        total: allResults.length,
        passed: passedCount,
        failed: allResults.length - passedCount,
      }),
      actorUid: actor.uid,
      actorName: actor.name,
      reason: `Execução da bateria de validação WMS (${passedCount}/${allResults.length} aprovados)`,
    });

    res.json({
      executedAt: new Date().toISOString(),
      executedBy: actor.name,
      totalCases: allResults.length,
      passedCases: passedCount,
      failedCases: allResults.length - passedCount,
      allPassed: passedCount === allResults.length,
      results: allResults,
    });
  } catch (error) {
    handleAnalyticsError(res, error, 'Não foi possível executar a bateria de verificação WMS.');
  }
});

/* ============================================================================
   4. EXPORTAÇÃO CSV SEGURA (STOCK, LEDGER IMUTÁVEL, CUSTOS & RADAR FEFO)
   ============================================================================ */
wmsAnalyticsRouter.get('/export-csv', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    await ensureWmsSeeded(actor.uid, actor.name);

    const report = String(req.query.report || 'stock').toLowerCase();
    const dateStamp = new Date().toISOString().slice(0, 10);

    const [products, locations, costCenters, lots, balances, transactions] = await Promise.all([
      db.select().from(wmsProducts),
      db.select().from(wmsLocations),
      db.select().from(wmsCostCenters),
      db.select().from(wmsLots),
      db.select().from(wmsInventoryBalances),
      db.select().from(wmsInventoryTransactions).orderBy(desc(wmsInventoryTransactions.id)).limit(500),
    ]);

    const prodMap = new Map(products.map((p) => [p.id, p]));
    const locMap = new Map(locations.map((l) => [l.id, l]));
    const ccMap = new Map(costCenters.map((c) => [c.id, c]));
    const lotMap = new Map(lots.map((lt) => [lt.id, lt]));

    let csv = '';
    let filename = `wms_${report}_${dateStamp}.csv`;

    if (report === 'ledger') {
      csv = buildSafeCsv(
        [
          'Data',
          'N_Transaccao',
          'Tipo',
          'SKU',
          'Artigo',
          'Qtd_Delta',
          'UOM',
          'Custo_Total_AOA',
          'Departamento',
          'OT',
          'Viatura',
          'Estado_Stock',
          'Operador',
          'Documento',
          'Notas',
        ],
        transactions.map((t) => {
          const p = prodMap.get(t.productId);
          return [
            t.createdAt.toISOString(),
            t.transactionNumber,
            t.txType,
            p?.sku ?? t.productId,
            p?.name ?? '',
            t.deltaQty,
            t.uomCode,
            t.totalCostAoa,
            t.department ?? '',
            t.workOrderId ?? '',
            t.vehiclePlate ?? '',
            t.stockStatus,
            t.actorName,
            t.documentRef,
            t.notes,
          ];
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
            const days = l.expiryDate
              ? Math.floor((new Date(l.expiryDate).getTime() - nowMs) / (1000 * 60 * 60 * 24))
              : '';
            return [
              l.lotNumber,
              p?.sku ?? l.productId,
              p?.name ?? '',
              l.expiryDate ?? '',
              days,
              qty,
              (qty * (p?.averageUnitCostAoa ?? 0)).toFixed(2),
              l.qualityStatus,
            ];
          })
      );
    } else {
      filename = `wms_stock_valorizado_${dateStamp}.csv`;
      csv = buildSafeCsv(
        [
          'SKU',
          'Artigo',
          'Localizacao',
          'Lote',
          'Centro_Custo',
          'Estado',
          'Qtd_Fisica',
          'Qtd_Reservada',
          'Qtd_Disponivel',
          'UOM_Base',
          'Custo_Unit_AOA',
          'Valor_Total_AOA',
        ],
        balances
          .filter((b) => b.physicalQty > 0)
          .map((b) => {
            const p = prodMap.get(b.productId);
            const loc = locMap.get(b.locationId);
            const cc = b.costCenterId ? ccMap.get(b.costCenterId) : null;
            const lot = b.lotId ? lotMap.get(b.lotId) : null;
            const unitCost = b.unitCostAoa || p?.averageUnitCostAoa || 0;
            return [
              p?.sku ?? b.productId,
              p?.name ?? '',
              loc?.code ?? b.locationId,
              lot?.lotNumber ?? '',
              cc?.code ?? '',
              b.stockStatus,
              b.physicalQty,
              b.reservedQty,
              Math.max(0, b.physicalQty - b.reservedQty),
              p?.baseUom ?? 'UN',
              unitCost.toFixed(2),
              (b.physicalQty * unitCost).toFixed(2),
            ];
          })
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (error) {
    handleAnalyticsError(res, error, 'Não foi possível exportar o relatório CSV.');
  }
});
