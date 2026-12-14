import { Router, type Response } from 'express';
import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../db/index.ts';
import {
  wmsWarehouses,
  wmsZones,
  wmsCompatibilityClasses,
  wmsCompatibilityRules,
  wmsLocations,
  wmsCostCenters,
  wmsProducts,
  wmsProductUoms,
  wmsLots,
  wmsInventoryBalances,
  wmsInventoryTransactions,
  wmsDomainEvents,
  wmsAuditLogs,
  wmsCycleCounts,
  wmsRequisitions,
  wmsRequisitionLines,
  wmsPickingWaves,
  wmsPickingTasks,
  wmsDeliveries,
  wmsReturns,
} from '../db/schema.ts';
import { getOrCreateUser } from '../db/users.ts';
import { ensureWmsSeeded } from '../db/wmsSeed.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { toBaseUnit } from '../services/wms/uomConverter.ts';
import {
  validateProductInLocation,
  type CompatibilityRuleType,
} from '../services/wms/compatibilityEngine.ts';
import {
  buildOptimizedPickRoute,
  getPriorityWeight,
  planStockAllocation,
  type StockAllocationBalanceInput,
  type WmsWaveStrategy,
} from '../services/wms/outboundEngine.ts';

export const wmsOutboundRouter = Router();

let stage4SeedInFlight: Promise<void> | null = null;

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

function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function buildCode(prefix: string): string {
  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(2, 14);
  const rand = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${stamp}-${rand}`;
}

function handleStage4Error(res: Response, error: unknown, fallbackMsg: string, status = 500) {
  console.error(`[WMS Stage4 API Error] ${fallbackMsg}:`, error);
  if (error instanceof Error && (status === 400 || status === 409)) {
    res.status(status).json({ error: error.message });
    return;
  }
  res.status(status).json({ error: fallbackMsg });
}

/**
 * Seed preguiçoso e idempotente de 3 requisições multi-departamento realistas (Oficina VOR, RH e Gráfica FEFO).
 */
async function ensureStage4Seeded(actorUid: string, actorName: string): Promise<void> {
  if (!isDatabaseConfigured) return;
  if (stage4SeedInFlight) return stage4SeedInFlight;

  stage4SeedInFlight = (async () => {
    try {
      const existing = await db.select({ total: count() }).from(wmsRequisitions);
      if ((existing[0]?.total ?? 0) > 0) return;

      await db.transaction(async (tx) => {
        const recheck = await tx.select({ total: count() }).from(wmsRequisitions);
        if ((recheck[0]?.total ?? 0) > 0) return;

        const [warehouse] = await tx.select().from(wmsWarehouses).limit(1);
        if (!warehouse) return;

        const [products, costCenters] = await Promise.all([
          tx.select().from(wmsProducts),
          tx.select().from(wmsCostCenters),
        ]);

        const prodBySku = new Map(products.map((p) => [p.sku, p]));
        const ccByCode = new Map(costCenters.map((c) => [c.code, c]));

        const filtro = prodBySku.get('MEC-FLT-RACOR-90');
        const rolamento = prodBySku.get('MEC-ROL-SKF-33215');
        const oleo = prodBySku.get('LUB-OLEO-15W40-RIM');
        const papel = prodBySku.get('ESC-PAPEL-A4-80G');
        const toner = prodBySku.get('ESC-TONER-HP58X');
        const tinta = prodBySku.get('GRF-TINTA-CYAN-5L');

        // 1. Requisição Oficina VOR URGENTE (Viatura Imobilizada)
        if (filtro && rolamento && oleo) {
          const ccFrota = ccByCode.get('CC-FROTA-42-TX-89') || ccByCode.get('CC-OFICINA-GERAL');
          const totalCost =
            10 * filtro.averageUnitCostAoa +
            2 * rolamento.averageUnitCostAoa +
            40 * oleo.averageUnitCostAoa;

          const [req1] = await tx
            .insert(wmsRequisitions)
            .values({
              reqNumber: 'REQ-2026-0001',
              reqType: 'OFICINA_OT',
              priority: 'VOR_URGENTE',
              department: 'OFICINA',
              costCenterId: ccFrota?.id ?? null,
              workOrderId: 'OT-CMMS-2026-104',
              vehiclePlate: '42-TX-89',
              requesterName: 'Carlos Pires (Chefe de Oficina)',
              recipientName: 'Equipa Mecânica Baía 2',
              warehouseId: warehouse.id,
              status: 'ABERTA',
              totalCostAoa: totalCost,
              notes: 'Viatura Volvo FH540 imobilizada (VOR) — revisão crítica de injecção e lubrificação.',
            })
            .returning();

          await tx.insert(wmsRequisitionLines).values([
            {
              requisitionId: req1.id,
              productId: filtro.id,
              uomCode: 'UN',
              requestedQtyInUom: 10,
              requestedQtyBase: 10,
              unitCostAoa: filtro.averageUnitCostAoa,
              status: 'ABERTA',
            },
            {
              requisitionId: req1.id,
              productId: rolamento.id,
              uomCode: 'UN',
              requestedQtyInUom: 2,
              requestedQtyBase: 2,
              unitCostAoa: rolamento.averageUnitCostAoa,
              status: 'ABERTA',
            },
            {
              requisitionId: req1.id,
              productId: oleo.id,
              uomCode: 'LITRO',
              requestedQtyInUom: 40,
              requestedQtyBase: 40,
              unitCostAoa: oleo.averageUnitCostAoa,
              status: 'ABERTA',
            },
          ]);
        }

        // 2. Requisição Interna Recursos Humanos (Conversão UOM: 10 RESMAS = 5.000 FOLHAS)
        if (papel && toner) {
          const ccRh = ccByCode.get('CC-RH') || ccByCode.get('CC-ADMINISTRACAO');
          const totalCost = 5000 * papel.averageUnitCostAoa + 2 * toner.averageUnitCostAoa;

          const [req2] = await tx
            .insert(wmsRequisitions)
            .values({
              reqNumber: 'REQ-2026-0002',
              reqType: 'ENTREGA_INTERNA',
              priority: 'NORMAL',
              department: 'RH',
              costCenterId: ccRh?.id ?? null,
              requesterName: 'Helena Tavares (RH)',
              recipientName: 'Secretariado RH & Formação',
              warehouseId: warehouse.id,
              status: 'ABERTA',
              totalCostAoa: totalCost,
              notes: 'Reposição mensal de papelaria e toners para processos de admissão.',
            })
            .returning();

          await tx.insert(wmsRequisitionLines).values([
            {
              requisitionId: req2.id,
              productId: papel.id,
              uomCode: 'RESMA',
              requestedQtyInUom: 10,
              requestedQtyBase: 5000,
              unitCostAoa: papel.averageUnitCostAoa,
              status: 'ABERTA',
            },
            {
              requisitionId: req2.id,
              productId: toner.id,
              uomCode: 'UN',
              requestedQtyInUom: 2,
              requestedQtyBase: 2,
              unitCostAoa: toner.averageUnitCostAoa,
              status: 'ABERTA',
            },
          ]);
        }

        // 3. Requisição Gráfica Interna (FEFO Hazmat: 2 GALÕES = 10 LITROS)
        if (tinta) {
          const ccGrafica = ccByCode.get('CC-GRAFICA');
          const totalCost = 10 * tinta.averageUnitCostAoa;

          const [req3] = await tx
            .insert(wmsRequisitions)
            .values({
              reqNumber: 'REQ-2026-0003',
              reqType: 'ENTREGA_INTERNA',
              priority: 'ALTA',
              department: 'GRAFICA',
              costCenterId: ccGrafica?.id ?? null,
              requesterName: 'Paulo Mateus (Gráfica)',
              recipientName: 'Secção Impressão Offset',
              warehouseId: warehouse.id,
              status: 'ABERTA',
              totalCostAoa: totalCost,
              notes: 'Tiragem de guias de remessa e manuais de frota — aplicar FEFO rigoroso.',
            })
            .returning();

          await tx.insert(wmsRequisitionLines).values([
            {
              requisitionId: req3.id,
              productId: tinta.id,
              uomCode: 'GALAO',
              requestedQtyInUom: 2,
              requestedQtyBase: 10,
              unitCostAoa: tinta.averageUnitCostAoa,
              status: 'ABERTA',
            },
          ]);
        }

        await tx.insert(wmsDomainEvents).values({
          eventType: 'WMS_STAGE4_INITIALIZED',
          aggregateType: 'WAREHOUSE',
          aggregateId: String(warehouse.id),
          payloadJson: JSON.stringify({ seededRequisitions: 3 }),
          actorUid,
          actorName,
          outboxStatus: 'DISPATCHED',
          processedAt: new Date(),
        });
      });
    } finally {
      stage4SeedInFlight = null;
    }
  })();

  return stage4SeedInFlight;
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Helper transaccional partilhado para reservar stock (FEFO/FIFO) de uma requisição
 * e gerar as respectivas tarefas de picking ordenadas por rota.
 */
async function reserveRequisitionLinesTx(
  tx: DbTx,
  requisitionId: number,
  actor: { uid: string; name: string }
) {
  const [req] = await tx
    .select()
    .from(wmsRequisitions)
    .where(eq(wmsRequisitions.id, requisitionId))
    .limit(1);

  if (!req) {
    throw new Error('Requisição não encontrada.');
  }
  if (req.status === 'ENTREGUE' || req.status === 'CANCELADA') {
    throw new Error(`A requisição ${req.reqNumber} já se encontra ${req.status}.`);
  }

  const lines = await tx
    .select()
    .from(wmsRequisitionLines)
    .where(eq(wmsRequisitionLines.requisitionId, req.id));

  const eligibleLines = lines.filter((l) => {
    const remaining = Number((l.requestedQtyBase - l.reservedQtyBase - l.pickedQtyBase).toFixed(4));
    return remaining > 1e-6 && (l.status === 'ABERTA' || l.status === 'RUPTURA_PARCIAL');
  });

  if (eligibleLines.length === 0) {
    return { requisition: req, createdTasks: [], totalAllocatedBase: 0, totalShortageBase: 0 };
  }

  const [products, locations, zones, lots, rawBalances] = await Promise.all([
    tx.select().from(wmsProducts),
    tx.select().from(wmsLocations),
    tx.select().from(wmsZones),
    tx.select().from(wmsLots),
    tx.select().from(wmsInventoryBalances).where(eq(wmsInventoryBalances.stockStatus, 'DISPONIVEL')),
  ]);

  const prodMap = new Map(products.map((p) => [p.id, p]));
  const locMap = new Map(locations.map((l) => [l.id, l]));
  const zoneMap = new Map(zones.map((z) => [z.id, z]));
  const lotMap = new Map(lots.map((lt) => [lt.id, lt]));

  // Tracking mutável de saldos dentro da mesma transacção para evitar dupla reserva
  const liveBalances = rawBalances.map((b) => ({ ...b }));

  const createdTasks: Array<typeof wmsPickingTasks.$inferSelect> = [];
  let totalAllocatedBase = 0;
  let totalShortageBase = 0;

  for (const line of eligibleLines) {
    const product = prodMap.get(line.productId);
    if (!product) continue;

    const remainingToReserve = Number(
      Math.max(0, line.requestedQtyBase - line.reservedQtyBase - line.pickedQtyBase).toFixed(4)
    );
    if (remainingToReserve <= 1e-6) continue;

    const candidates: StockAllocationBalanceInput[] = liveBalances
      .filter((b) => b.productId === product.id && b.physicalQty - b.reservedQty > 1e-6)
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
          receivedAtIso: b.updatedAt.toISOString(),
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
      const liveBal = liveBalances.find((b) => b.id === alloc.balanceId);
      if (!liveBal) continue;
      liveBal.reservedQty = Number((liveBal.reservedQty + alloc.allocatedQtyBase).toFixed(4));

      await tx
        .update(wmsInventoryBalances)
        .set({
          reservedQty: liveBal.reservedQty,
          updatedAt: new Date(),
        })
        .where(eq(wmsInventoryBalances.id, liveBal.id));

      const [task] = await tx
        .insert(wmsPickingTasks)
        .values({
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
          notes:
            req.priority === 'VOR_URGENTE'
              ? `PRIORIDADE VOR — OT ${req.workOrderId || 'Oficina'} (${req.vehiclePlate || 'Viatura'})`
              : `Alocação ${product.rotationPolicy} automática`,
        })
        .returning();

      createdTasks.push(task);
    }

    const newReserved = Number((line.reservedQtyBase + plan.totalAllocatedBase).toFixed(4));
    const newShortage = plan.shortageQtyBase;
    const newLineStatus =
      newShortage > 1e-6 ? 'RUPTURA_PARCIAL' : newReserved > 0 ? 'RESERVADA' : 'ABERTA';

    await tx
      .update(wmsRequisitionLines)
      .set({
        reservedQtyBase: newReserved,
        shortageQtyBase: newShortage,
        status: newLineStatus,
      })
      .where(eq(wmsRequisitionLines.id, line.id));

    totalAllocatedBase = Number((totalAllocatedBase + plan.totalAllocatedBase).toFixed(4));
    totalShortageBase = Number((totalShortageBase + newShortage).toFixed(4));

    if (plan.totalAllocatedBase > 0) {
      await tx.insert(wmsDomainEvents).values({
        eventType: 'STOCK_RESERVED',
        aggregateType: 'REQUISITION',
        aggregateId: String(req.id),
        payloadJson: JSON.stringify({
          reqNumber: req.reqNumber,
          productId: product.id,
          sku: product.sku,
          rotationPolicy: product.rotationPolicy,
          allocatedQtyBase: plan.totalAllocatedBase,
          priority: req.priority,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'PENDING',
      });
    }

    if (newShortage > 1e-6) {
      await tx.insert(wmsDomainEvents).values({
        eventType: 'STOCK_SHORTAGE_DETECTED',
        aggregateType: 'REQUISITION',
        aggregateId: String(req.id),
        payloadJson: JSON.stringify({
          reqNumber: req.reqNumber,
          productId: product.id,
          sku: product.sku,
          shortageQtyBase: newShortage,
          stage: 'RESERVATION',
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'PENDING',
      });
    }
  }

  let updatedReq = req;
  if (createdTasks.length > 0 && req.status === 'ABERTA') {
    const [savedReq] = await tx
      .update(wmsRequisitions)
      .set({ status: 'RESERVADA' })
      .where(eq(wmsRequisitions.id, req.id))
      .returning();
    updatedReq = savedReq;
  }

  await tx.insert(wmsAuditLogs).values({
    entityType: 'REQUISITION',
    entityId: String(req.id),
    action: 'RESERVE_STOCK',
    previousStateJson: JSON.stringify({ status: req.status }),
    newStateJson: JSON.stringify({
      status: updatedReq.status,
      tasksCreated: createdTasks.length,
      totalAllocatedBase,
      totalShortageBase,
    }),
    actorUid: actor.uid,
    actorName: actor.name,
    reason: `Reserva ${req.priority} (${createdTasks.length} tarefas de picking)`,
  });

  return {
    requisition: updatedReq,
    createdTasks,
    totalAllocatedBase,
    totalShortageBase,
  };
}

/* ============================================================================
   1. SNAPSHOT COMPLETO DA ETAPA 4
   ============================================================================ */
wmsOutboundRouter.get('/stage4', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    await ensureWmsSeeded(actor.uid, actor.name);
    await ensureStage4Seeded(actor.uid, actor.name);

    const [requisitions, reqLines, waves, pickingTasks, deliveries, returns] = await Promise.all([
      db.select().from(wmsRequisitions).orderBy(desc(wmsRequisitions.id)),
      db.select().from(wmsRequisitionLines).orderBy(wmsRequisitionLines.id),
      db.select().from(wmsPickingWaves).orderBy(desc(wmsPickingWaves.id)),
      db
        .select()
        .from(wmsPickingTasks)
        .orderBy(wmsPickingTasks.routeSequence, desc(wmsPickingTasks.id)),
      db.select().from(wmsDeliveries).orderBy(desc(wmsDeliveries.id)),
      db.select().from(wmsReturns).orderBy(desc(wmsReturns.id)),
    ]);

    const linesByReq = new Map<number, typeof reqLines>();
    for (const line of reqLines) {
      const list = linesByReq.get(line.requisitionId) ?? [];
      list.push(line);
      linesByReq.set(line.requisitionId, list);
    }

    // Ordenar requisições dando prioridade visual imediata a VOR_URGENTE activas
    const hydratedReqs = requisitions
      .map((r) => ({
        ...r,
        lines: linesByReq.get(r.id) ?? [],
      }))
      .sort((a, b) => {
        const aDone = a.status === 'ENTREGUE' || a.status === 'CANCELADA' ? 1 : 0;
        const bDone = b.status === 'ENTREGUE' || b.status === 'CANCELADA' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        const pDiff = getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
        if (pDiff !== 0) return pDiff;
        return b.id - a.id;
      });

    res.json({
      requisitions: hydratedReqs,
      waves,
      pickingTasks,
      deliveries,
      returns,
    });
  } catch (error) {
    handleStage4Error(res, error, 'Não foi possível carregar as operações de saída da Etapa 4.');
  }
});

/* ============================================================================
   2. CRIAR NOVA REQUISIÇÃO MULTI-DEPARTAMENTO / OFICINA VOR
   ============================================================================ */
wmsOutboundRouter.post('/requisitions', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const {
      reqType,
      priority,
      department,
      costCenterId,
      workOrderId,
      vehiclePlate,
      requesterName,
      recipientName,
      notes,
      lines,
    } = req.body ?? {};

    if (!Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'Adicione pelo menos um artigo à requisição.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [warehouse] = await tx.select().from(wmsWarehouses).limit(1);
      if (!warehouse) throw new Error('Armazém principal não configurado.');

      const [products, productUoms] = await Promise.all([
        tx.select().from(wmsProducts),
        tx.select().from(wmsProductUoms),
      ]);

      const prodMap = new Map(products.map((p) => [p.id, p]));
      const uomsByProd = new Map<number, typeof productUoms>();
      for (const u of productUoms) {
        const list = uomsByProd.get(u.productId) ?? [];
        list.push(u);
        uomsByProd.set(u.productId, list);
      }

      const preparedLines: Array<{
        productId: number;
        uomCode: string;
        requestedQtyInUom: number;
        requestedQtyBase: number;
        unitCostAoa: number;
      }> = [];
      let totalCostAoa = 0;

      for (const rawLine of lines) {
        const productId = Number(rawLine.productId);
        const qty = Number(rawLine.qty);
        const uomCode = String(rawLine.uomCode || '').trim().toUpperCase();

        if (!Number.isInteger(productId) || qty <= 0) {
          throw new Error('Cada linha deve indicar um artigo válido e quantidade positiva.');
        }

        const product = prodMap.get(productId);
        if (!product) throw new Error('Artigo seleccionado não encontrado.');

        const uomDefs = (uomsByProd.get(product.id) ?? []).map((u) => ({
          uomCode: u.uomCode,
          uomName: u.uomName,
          factorToBase: u.factorToBase,
          allowsFractional: u.allowsFractional,
        }));

        const targetUom = uomCode || product.baseUom;
        const baseQty =
          targetUom === product.baseUom
            ? qty
            : toBaseUnit(qty, targetUom, product.baseUom, uomDefs).baseQty;

        const lineCost = baseQty * product.averageUnitCostAoa;
        totalCostAoa += lineCost;

        preparedLines.push({
          productId: product.id,
          uomCode: targetUom,
          requestedQtyInUom: qty,
          requestedQtyBase: Number(baseQty.toFixed(4)),
          unitCostAoa: product.averageUnitCostAoa,
        });
      }

      const validReqTypes = ['OFICINA_OT', 'ENTREGA_INTERNA', 'EXPEDICAO_EXTERNA', 'TRANSFERENCIA'];
      const validPriorities = ['VOR_URGENTE', 'ALTA', 'NORMAL', 'BAIXA'];
      const finalReqType = validReqTypes.includes(String(reqType))
        ? String(reqType)
        : 'ENTREGA_INTERNA';
      const finalPriority = validPriorities.includes(String(priority))
        ? String(priority)
        : 'NORMAL';

      const [created] = await tx
        .insert(wmsRequisitions)
        .values({
          reqNumber: buildCode('REQ'),
          reqType: finalReqType,
          priority: finalPriority,
          department: String(department || 'OFICINA').trim().toUpperCase(),
          costCenterId: costCenterId ? Number(costCenterId) : null,
          workOrderId: workOrderId ? String(workOrderId).trim() : null,
          vehiclePlate: vehiclePlate ? String(vehiclePlate).trim().toUpperCase() : null,
          requesterName: String(requesterName || actor.name).trim(),
          recipientName: String(recipientName || '').trim(),
          warehouseId: warehouse.id,
          status: 'ABERTA',
          totalCostAoa: Number(totalCostAoa.toFixed(2)),
          notes: String(notes || '').trim(),
        })
        .returning();

      const insertedLines = await tx
        .insert(wmsRequisitionLines)
        .values(
          preparedLines.map((pl) => ({
            requisitionId: created.id,
            productId: pl.productId,
            uomCode: pl.uomCode,
            requestedQtyInUom: pl.requestedQtyInUom,
            requestedQtyBase: pl.requestedQtyBase,
            unitCostAoa: pl.unitCostAoa,
            status: 'ABERTA',
          }))
        )
        .returning();

      await tx.insert(wmsDomainEvents).values({
        eventType: 'REQUISITION_CREATED',
        aggregateType: 'REQUISITION',
        aggregateId: String(created.id),
        payloadJson: JSON.stringify({
          reqNumber: created.reqNumber,
          reqType: created.reqType,
          priority: created.priority,
          department: created.department,
          workOrderId: created.workOrderId,
          vehiclePlate: created.vehiclePlate,
          linesCount: insertedLines.length,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'PENDING',
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'REQUISITION',
        entityId: String(created.id),
        action: 'CREATE_REQUISITION',
        newStateJson: JSON.stringify({
          reqNumber: created.reqNumber,
          priority: created.priority,
          totalCostAoa: created.totalCostAoa,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: created.notes || `Requisição ${created.department}`,
      });

      return { ...created, lines: insertedLines };
    });

    res.status(201).json({ requisition: result });
  } catch (error) {
    handleStage4Error(res, error, 'Não foi possível criar a requisição.', 400);
  }
});

/* ============================================================================
   3. RESERVAR STOCK (FEFO/FIFO) PARA UMA REQUISIÇÃO
   ============================================================================ */
wmsOutboundRouter.post('/requisitions/:id/reserve', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const reqId = Number(req.params.id);
    if (!Number.isInteger(reqId)) {
      res.status(400).json({ error: 'Identificador de requisição inválido.' });
      return;
    }

    const result = await db.transaction((tx) => reserveRequisitionLinesTx(tx, reqId, actor));
    res.json(result);
  } catch (error) {
    handleStage4Error(res, error, 'Não foi possível reservar stock para a requisição.', 400);
  }
});

/* ============================================================================
   4. CRIAR ONDA DE PICKING (DISCRETO / CLUSTER / BATCH / ZONA)
   ============================================================================ */
wmsOutboundRouter.post('/waves', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const { strategy, requisitionIds, assignedTo, notes } = req.body ?? {};

    const validStrategies: WmsWaveStrategy[] = ['DISCRETO', 'CLUSTER', 'BATCH', 'ZONA'];
    const finalStrategy: WmsWaveStrategy = validStrategies.includes(strategy)
      ? strategy
      : 'CLUSTER';

    const cleanReqIds = Array.isArray(requisitionIds)
      ? Array.from(new Set(requisitionIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)))
      : [];

    if (cleanReqIds.length === 0) {
      res.status(400).json({ error: 'Seleccione pelo menos uma requisição para formar a onda.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      // Auto-reservar quaisquer requisições ainda ABERTAS antes de construir a onda
      for (const reqId of cleanReqIds) {
        await reserveRequisitionLinesTx(tx, reqId, actor);
      }

      const pendingTasks = await tx
        .select()
        .from(wmsPickingTasks)
        .where(
          and(
            inArray(wmsPickingTasks.requisitionId, cleanReqIds),
            eq(wmsPickingTasks.status, 'PENDENTE'),
            isNull(wmsPickingTasks.waveId)
          )
        );

      if (pendingTasks.length === 0) {
        throw new Error(
          'Não existem tarefas de picking pendentes e disponíveis para agrupar nesta onda (verifique se já foram incluídas noutra onda ou se há ruptura total de stock).'
        );
      }

      const orderedStops = buildOptimizedPickRoute(pendingTasks, finalStrategy);

      // Prioridade da onda = maior prioridade entre as tarefas seleccionadas
      const topPriority = orderedStops.reduce(
        (best, item) =>
          getPriorityWeight(item.priority) > getPriorityWeight(best) ? item.priority : best,
        'NORMAL'
      );

      const [wave] = await tx
        .insert(wmsPickingWaves)
        .values({
          waveNumber: buildCode('OND'),
          strategy: finalStrategy,
          priority: topPriority,
          status: 'ABERTA',
          assignedTo: String(assignedTo || actor.name).trim(),
          totalTasks: orderedStops.length,
          completedTasks: 0,
          notes: String(notes || '').trim(),
        })
        .returning();

      const updatedTasks: Array<typeof wmsPickingTasks.$inferSelect> = [];
      for (const stop of orderedStops) {
        const [savedTask] = await tx
          .update(wmsPickingTasks)
          .set({
            waveId: wave.id,
            clusterSlot: stop.clusterSlot,
            routeSequence: stop.stopNumber,
          })
          .where(eq(wmsPickingTasks.id, stop.id))
          .returning();
        updatedTasks.push(savedTask);
      }

      await tx
        .update(wmsRequisitions)
        .set({ status: 'EM_PICKING' })
        .where(inArray(wmsRequisitions.id, cleanReqIds));

      await tx.insert(wmsDomainEvents).values({
        eventType: 'PICKING_WAVE_CREATED',
        aggregateType: 'PICKING_WAVE',
        aggregateId: String(wave.id),
        payloadJson: JSON.stringify({
          waveNumber: wave.waveNumber,
          strategy: wave.strategy,
          priority: wave.priority,
          requisitionIds: cleanReqIds,
          totalTasks: orderedStops.length,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'PENDING',
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'PICKING_WAVE',
        entityId: String(wave.id),
        action: 'CREATE_WAVE',
        newStateJson: JSON.stringify({
          waveNumber: wave.waveNumber,
          strategy: wave.strategy,
          totalTasks: orderedStops.length,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: `Onda ${finalStrategy} (${cleanReqIds.length} requisições)`,
      });

      return { wave, tasks: updatedTasks };
    });

    res.status(201).json(result);
  } catch (error) {
    handleStage4Error(res, error, 'Não foi possível criar a onda de picking.', 400);
  }
});

/* ============================================================================
   5. CONCLUIR TAREFA DE PICKING (POKA-YOKE CHECK-DIGIT + SHORT-PICK AUTOMÁTICO)
   ============================================================================ */
wmsOutboundRouter.post('/picking/:taskId/complete', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const taskId = Number(req.params.taskId);
    const { checkDigit, pickedQtyBase, notes } = req.body ?? {};

    if (!Number.isInteger(taskId)) {
      res.status(400).json({ error: 'Identificador de tarefa de picking inválido.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [task] = await tx
        .select()
        .from(wmsPickingTasks)
        .where(eq(wmsPickingTasks.id, taskId))
        .limit(1);

      if (!task) throw new Error('Tarefa de picking não encontrada.');
      if (task.status === 'CONCLUIDA' || task.status === 'RUPTURA' || task.status === 'CANCELADA') {
        throw new Error(`A tarefa ${task.taskNumber} já foi encerrada (${task.status}).`);
      }

      const [location] = await tx
        .select()
        .from(wmsLocations)
        .where(eq(wmsLocations.id, task.locationId))
        .limit(1);

      if (!location) throw new Error('Localização de picking não encontrada.');

      const providedDigit = String(checkDigit || '').trim().toUpperCase();
      if (!providedDigit || providedDigit !== location.checkDigit.trim().toUpperCase()) {
        throw new Error(
          `Validação Poka-Yoke falhou: o dígito verificador da posição ${location.code} não confere.`
        );
      }

      const parsedPicked =
        pickedQtyBase === undefined || pickedQtyBase === null
          ? task.qtyToPickBase
          : Number(pickedQtyBase);

      if (Number.isNaN(parsedPicked) || parsedPicked < 0 || parsedPicked > task.qtyToPickBase + 1e-6) {
        throw new Error(
          `Quantidade separada inválida. Deve estar entre 0 e ${task.qtyToPickBase} ${task.uomCode}.`
        );
      }

      const actualPicked = Number(Math.min(parsedPicked, task.qtyToPickBase).toFixed(4));
      const shortage = Number(Math.max(0, task.qtyToPickBase - actualPicked).toFixed(4));

      const [balance] = await tx
        .select()
        .from(wmsInventoryBalances)
        .where(eq(wmsInventoryBalances.id, task.balanceId))
        .limit(1);

      const [product] = await tx
        .select()
        .from(wmsProducts)
        .where(eq(wmsProducts.id, task.productId))
        .limit(1);

      const [requisition] = await tx
        .select()
        .from(wmsRequisitions)
        .where(eq(wmsRequisitions.id, task.requisitionId))
        .limit(1);

      if (!balance || !product || !requisition) {
        throw new Error('Registos de saldo, artigo ou requisição inconsistentes.');
      }

      const beforeQty = balance.physicalQty;
      const newPhysicalQty = Number(Math.max(0, balance.physicalQty - actualPicked).toFixed(4));
      const newReservedQty = Number(
        Math.max(0, balance.reservedQty - task.qtyToPickBase).toFixed(4)
      );

      await tx
        .update(wmsInventoryBalances)
        .set({
          physicalQty: newPhysicalQty,
          reservedQty: newReservedQty,
          updatedAt: new Date(),
        })
        .where(eq(wmsInventoryBalances.id, balance.id));

      // Actualizar ocupação da localização de origem
      if (actualPicked > 0) {
        const deltaWeight = actualPicked * product.unitWeightKg;
        const deltaVolume = actualPicked * product.volumeM3;
        await tx
          .update(wmsLocations)
          .set({
            currentWeightKg: Number(Math.max(0, location.currentWeightKg - deltaWeight).toFixed(4)),
            currentVolumeM3: Number(Math.max(0, location.currentVolumeM3 - deltaVolume).toFixed(5)),
            currentUnits: Number(Math.max(0, location.currentUnits - actualPicked).toFixed(4)),
          })
          .where(eq(wmsLocations.id, location.id));

        await tx.insert(wmsInventoryTransactions).values({
          transactionNumber: buildCode('TX-PCK'),
          txType: 'PICKING',
          productId: product.id,
          warehouseId: location.warehouseId,
          fromLocationId: location.id,
          lpnId: task.lpnId,
          lotId: task.lotId,
          costCenterId: requisition.costCenterId,
          department: requisition.department,
          workOrderId: requisition.workOrderId,
          vehiclePlate: requisition.vehiclePlate,
          documentRef: requisition.reqNumber,
          beforeQty,
          deltaQty: -actualPicked,
          afterQty: newPhysicalQty,
          uomCode: product.baseUom,
          qtyInUom: actualPicked,
          unitCostAoa: balance.unitCostAoa || product.averageUnitCostAoa,
          totalCostAoa: Number(
            (actualPicked * (balance.unitCostAoa || product.averageUnitCostAoa)).toFixed(2)
          ),
          stockStatus: balance.stockStatus,
          actorUid: actor.uid,
          actorName: actor.name,
          notes:
            shortage > 0
              ? `Picking parcial (ruptura de ${shortage} ${product.baseUom}) — ${String(notes || '').trim()}`
              : `Picking confirmado Poka-Yoke na posição ${location.code}`,
        });
      }

      const [updatedTask] = await tx
        .update(wmsPickingTasks)
        .set({
          qtyPickedBase: actualPicked,
          shortageQtyBase: shortage,
          status: shortage > 1e-6 ? 'RUPTURA' : 'CONCLUIDA',
          pickedBy: actor.name,
          notes: notes ? String(notes).trim() : task.notes,
          completedAt: new Date(),
        })
        .where(eq(wmsPickingTasks.id, task.id))
        .returning();

      // Actualizar linha da requisição
      const [reqLine] = await tx
        .select()
        .from(wmsRequisitionLines)
        .where(eq(wmsRequisitionLines.id, task.requisitionLineId))
        .limit(1);

      if (reqLine) {
        const lineTasks = await tx
          .select()
          .from(wmsPickingTasks)
          .where(eq(wmsPickingTasks.requisitionLineId, reqLine.id));

        const openLineTasks = lineTasks.filter(
          (t) => t.status === 'PENDENTE' || t.status === 'EM_CURSO'
        );
        const newLinePicked = Number((reqLine.pickedQtyBase + actualPicked).toFixed(4));
        const newLineShortage = Number((reqLine.shortageQtyBase + shortage).toFixed(4));
        const newLineStatus = openLineTasks.length === 0 ? 'SEPARADA' : 'EM_PICKING';

        await tx
          .update(wmsRequisitionLines)
          .set({
            pickedQtyBase: newLinePicked,
            shortageQtyBase: newLineShortage,
            status: newLineStatus,
          })
          .where(eq(wmsRequisitionLines.id, reqLine.id));
      }

      await tx.insert(wmsDomainEvents).values({
        eventType: 'PICKING_COMPLETED',
        aggregateType: 'PICKING_TASK',
        aggregateId: String(task.id),
        payloadJson: JSON.stringify({
          taskNumber: task.taskNumber,
          reqNumber: requisition.reqNumber,
          locationCode: location.code,
          qtyPickedBase: actualPicked,
          shortageQtyBase: shortage,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'PENDING',
      });

      // Em caso de Short-Pick (ruptura física), dispara evento + Contagem Cíclica automática
      let triggeredCycleCount: typeof wmsCycleCounts.$inferSelect | null = null;
      if (shortage > 1e-6) {
        await tx.insert(wmsDomainEvents).values({
          eventType: 'STOCK_SHORTAGE_DETECTED',
          aggregateType: 'PICKING_TASK',
          aggregateId: String(task.id),
          payloadJson: JSON.stringify({
            taskNumber: task.taskNumber,
            locationCode: location.code,
            productId: product.id,
            sku: product.sku,
            shortageQtyBase: shortage,
            stage: 'PICKING_EXECUTION',
          }),
          actorUid: actor.uid,
          actorName: actor.name,
          outboxStatus: 'PENDING',
        });

        const [cc] = await tx
          .insert(wmsCycleCounts)
          .values({
            countNumber: buildCode('CC-RUP'),
            locationId: location.id,
            productId: product.id,
            systemQtyBase: newPhysicalQty,
            triggerReason: 'RUPTURA_PICKING',
            status: 'PENDENTE',
            notes: `Disparada automaticamente por ruptura de ${shortage} ${product.baseUom} no picking ${task.taskNumber}.`,
          })
          .returning();
        triggeredCycleCount = cc;

        await tx.insert(wmsDomainEvents).values({
          eventType: 'CYCLE_COUNT_TRIGGERED',
          aggregateType: 'CYCLE_COUNT',
          aggregateId: String(cc.id),
          payloadJson: JSON.stringify({
            countNumber: cc.countNumber,
            locationCode: location.code,
            productId: product.id,
            triggerReason: 'RUPTURA_PICKING',
          }),
          actorUid: actor.uid,
          actorName: actor.name,
          outboxStatus: 'PENDING',
        });
      }

      // Actualizar progresso da Onda de Picking
      if (task.waveId) {
        const waveTasks = await tx
          .select()
          .from(wmsPickingTasks)
          .where(eq(wmsPickingTasks.waveId, task.waveId));

        const doneCount = waveTasks.filter(
          (t) => t.status === 'CONCLUIDA' || t.status === 'RUPTURA'
        ).length;
        const allWaveDone = doneCount === waveTasks.length;

        await tx
          .update(wmsPickingWaves)
          .set({
            completedTasks: doneCount,
            status: allWaveDone ? 'CONCLUIDA' : 'EM_EXECUCAO',
            completedAt: allWaveDone ? new Date() : null,
          })
          .where(eq(wmsPickingWaves.id, task.waveId));
      }

      // Verificar se todas as tarefas da Requisição terminaram -> gerar Delivery (Packing Queue)
      const allReqTasks = await tx
        .select()
        .from(wmsPickingTasks)
        .where(eq(wmsPickingTasks.requisitionId, requisition.id));

      const remainingReqTasks = allReqTasks.filter(
        (t) => t.status === 'PENDENTE' || t.status === 'EM_CURSO'
      );

      let createdDelivery: typeof wmsDeliveries.$inferSelect | null = null;
      if (remainingReqTasks.length === 0) {
        await tx
          .update(wmsRequisitions)
          .set({ status: 'SEPARADA' })
          .where(eq(wmsRequisitions.id, requisition.id));

        const existingDeliveries = await tx
          .select()
          .from(wmsDeliveries)
          .where(eq(wmsDeliveries.requisitionId, requisition.id));

        if (existingDeliveries.length === 0) {
          const allProducts = await tx.select().from(wmsProducts);
          const pMap = new Map(allProducts.map((p) => [p.id, p]));
          const totalWeightKg = allReqTasks.reduce((sum, t) => {
            const p = pMap.get(t.productId);
            return sum + t.qtyPickedBase * (p?.unitWeightKg ?? 0);
          }, 0);

          const [del] = await tx
            .insert(wmsDeliveries)
            .values({
              deliveryNumber: buildCode('ENT'),
              requisitionId: requisition.id,
              deliveryType:
                requisition.reqType === 'EXPEDICAO_EXTERNA'
                  ? 'EXPEDICAO_EXTERNA'
                  : 'ENTREGA_INTERNA',
              packagingType:
                requisition.reqType === 'OFICINA_OT' ? 'CAIXA_TECNICA_OFICINA' : 'CAIXA_PADRAO',
              volumesCount: 1,
              totalWeightKg: Number(totalWeightKg.toFixed(3)),
              costCenterId: requisition.costCenterId,
              department: requisition.department,
              workOrderId: requisition.workOrderId,
              vehiclePlate: requisition.vehiclePlate,
              recipientName: requisition.recipientName || requisition.requesterName,
              status: 'EM_PACKING',
              notes: `Gerado automaticamente após conclusão do picking da ${requisition.reqNumber}.`,
            })
            .returning();
          createdDelivery = del;
        }
      } else if (requisition.status === 'RESERVADA') {
        await tx
          .update(wmsRequisitions)
          .set({ status: 'EM_PICKING' })
          .where(eq(wmsRequisitions.id, requisition.id));
      }

      return {
        task: updatedTask,
        createdDelivery,
        triggeredCycleCount,
      };
    });

    res.json(result);
  } catch (error) {
    handleStage4Error(res, error, 'Não foi possível concluir a tarefa de picking.', 400);
  }
});

/* ============================================================================
   6. CONCLUIR PACKING (EMBALAGEM & VOLUMES)
   ============================================================================ */
wmsOutboundRouter.post('/deliveries/:id/pack', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const deliveryId = Number(req.params.id);
    const { packagingType, volumesCount, notes } = req.body ?? {};

    if (!Number.isInteger(deliveryId)) {
      res.status(400).json({ error: 'Identificador de entrega inválido.' });
      return;
    }

    const volumes = Math.max(1, Number(volumesCount) || 1);

    const updated = await db.transaction(async (tx) => {
      const [delivery] = await tx
        .select()
        .from(wmsDeliveries)
        .where(eq(wmsDeliveries.id, deliveryId))
        .limit(1);

      if (!delivery) throw new Error('Guia de entrega/expedição não encontrada.');
      if (delivery.status === 'ENTREGUE') {
        throw new Error('Esta entrega já foi confirmada e encerrada.');
      }

      const [saved] = await tx
        .update(wmsDeliveries)
        .set({
          packagingType: String(packagingType || delivery.packagingType).trim(),
          volumesCount: volumes,
          notes: notes !== undefined ? String(notes).trim() : delivery.notes,
          status: 'PRONTO_EXPEDICAO',
          packedBy: actor.name,
          packedAt: new Date(),
        })
        .where(eq(wmsDeliveries.id, delivery.id))
        .returning();

      await tx
        .update(wmsRequisitions)
        .set({ status: 'EMBALADA' })
        .where(eq(wmsRequisitions.id, delivery.requisitionId));

      await tx.insert(wmsDomainEvents).values({
        eventType: 'PACKING_COMPLETED',
        aggregateType: 'DELIVERY',
        aggregateId: String(saved.id),
        payloadJson: JSON.stringify({
          deliveryNumber: saved.deliveryNumber,
          packagingType: saved.packagingType,
          volumesCount: saved.volumesCount,
          totalWeightKg: saved.totalWeightKg,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'PENDING',
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'DELIVERY',
        entityId: String(saved.id),
        action: 'PACKING_COMPLETED',
        newStateJson: JSON.stringify({
          packagingType: saved.packagingType,
          volumesCount: saved.volumesCount,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: `Packing concluído (${saved.volumesCount} vol.)`,
      });

      return saved;
    });

    res.json({ delivery: updated });
  } catch (error) {
    handleStage4Error(res, error, 'Não foi possível concluir o packing.', 400);
  }
});

/* ============================================================================
   7. CONFIRMAR ENTREGA INTERNA / EXPEDIÇÃO & IMPUTAR CUSTO AO CENTRO DE CUSTO
   ============================================================================ */
wmsOutboundRouter.post('/deliveries/:id/confirm', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const deliveryId = Number(req.params.id);
    const { recipientName, receiverSignatureCode, notes } = req.body ?? {};

    if (!Number.isInteger(deliveryId)) {
      res.status(400).json({ error: 'Identificador de entrega inválido.' });
      return;
    }

    const cleanRecipient = String(recipientName || '').trim();
    const cleanSignature = String(receiverSignatureCode || '').trim().toUpperCase();
    if (!cleanRecipient || !cleanSignature) {
      res.status(400).json({
        error: 'Informe o nome do recebedor e o código/PIN de assinatura digital da entrega.',
      });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [delivery] = await tx
        .select()
        .from(wmsDeliveries)
        .where(eq(wmsDeliveries.id, deliveryId))
        .limit(1);

      if (!delivery) throw new Error('Guia de entrega não encontrada.');
      if (delivery.status === 'ENTREGUE') {
        throw new Error('Esta entrega já foi confirmada anteriormente.');
      }

      const [requisition] = await tx
        .select()
        .from(wmsRequisitions)
        .where(eq(wmsRequisitions.id, delivery.requisitionId))
        .limit(1);

      if (!requisition) throw new Error('Requisição associada não encontrada.');

      const [saved] = await tx
        .update(wmsDeliveries)
        .set({
          recipientName: cleanRecipient,
          receiverSignatureCode: cleanSignature,
          status: 'ENTREGUE',
          dispatchedBy: actor.name,
          deliveredAt: new Date(),
          notes: notes !== undefined ? String(notes).trim() : delivery.notes,
        })
        .where(eq(wmsDeliveries.id, delivery.id))
        .returning();

      await tx
        .update(wmsRequisitions)
        .set({
          status: 'ENTREGUE',
          recipientName: cleanRecipient,
          completedAt: new Date(),
        })
        .where(eq(wmsRequisitions.id, requisition.id));

      const reqLines = await tx
        .select()
        .from(wmsRequisitionLines)
        .where(eq(wmsRequisitionLines.requisitionId, requisition.id));

      await tx
        .update(wmsRequisitionLines)
        .set({ status: 'ENTREGUE' })
        .where(eq(wmsRequisitionLines.requisitionId, requisition.id));

      const txType =
        saved.deliveryType === 'EXPEDICAO_EXTERNA' ? 'EXPEDICAO' : 'ENTREGA_INTERNA';

      // Registo contabilístico de imputação de consumo ao Centro de Custo / OT / Viatura
      for (const line of reqLines) {
        if (line.pickedQtyBase <= 0) continue;
        await tx.insert(wmsInventoryTransactions).values({
          transactionNumber: buildCode(txType === 'EXPEDICAO' ? 'TX-EXP' : 'TX-ENT'),
          txType,
          productId: line.productId,
          warehouseId: requisition.warehouseId,
          costCenterId: saved.costCenterId,
          department: saved.department,
          workOrderId: saved.workOrderId,
          vehiclePlate: saved.vehiclePlate,
          documentRef: saved.deliveryNumber,
          beforeQty: 0,
          deltaQty: 0, // Baixa física já executada no PICKING; esta linha sela a imputação de custo na entrega
          afterQty: 0,
          uomCode: line.uomCode,
          qtyInUom: line.pickedQtyBase,
          unitCostAoa: line.unitCostAoa,
          totalCostAoa: Number((line.pickedQtyBase * line.unitCostAoa).toFixed(2)),
          stockStatus: 'EXPEDIDO',
          actorUid: actor.uid,
          actorName: actor.name,
          notes: `Entrega confirmada a ${cleanRecipient} (Assinatura: ${cleanSignature}) — Dept: ${saved.department}${saved.workOrderId ? ` / OT ${saved.workOrderId}` : ''}`,
        });
      }

      const eventType =
        saved.deliveryType === 'EXPEDICAO_EXTERNA'
          ? 'SHIPMENT_DISPATCHED'
          : 'INTERNAL_DELIVERY_CONFIRMED';

      await tx.insert(wmsDomainEvents).values({
        eventType,
        aggregateType: 'DELIVERY',
        aggregateId: String(saved.id),
        payloadJson: JSON.stringify({
          deliveryNumber: saved.deliveryNumber,
          reqNumber: requisition.reqNumber,
          department: saved.department,
          costCenterId: saved.costCenterId,
          workOrderId: saved.workOrderId,
          vehiclePlate: saved.vehiclePlate,
          recipientName: cleanRecipient,
          receiverSignatureCode: cleanSignature,
          totalCostAoa: requisition.totalCostAoa,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'PENDING',
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'DELIVERY',
        entityId: String(saved.id),
        action: eventType,
        newStateJson: JSON.stringify({
          recipientName: cleanRecipient,
          receiverSignatureCode: cleanSignature,
          department: saved.department,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: `Entrega confirmada (${saved.deliveryNumber})`,
      });

      return saved;
    });

    res.json({ delivery: updated });
  } catch (error) {
    handleStage4Error(res, error, 'Não foi possível confirmar a entrega.', 400);
  }
});

/* ============================================================================
   8. LOGÍSTICA REVERSA & DEVOLUÇÕES (RMA: REINTEGRAR / QUARENTENA / DESCARTE)
   ============================================================================ */
wmsOutboundRouter.post('/returns', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const {
      requisitionId,
      deliveryId,
      productId,
      lotId,
      qty,
      uomCode,
      reason,
      condition,
      disposition,
      targetLocationId,
      notes,
    } = req.body ?? {};

    const prodId = Number(productId);
    const numQty = Number(qty);
    if (!Number.isInteger(prodId) || numQty <= 0) {
      res.status(400).json({ error: 'Indique um artigo válido e quantidade positiva para devolução.' });
      return;
    }

    const validDispositions = ['REINTEGRAR_STOCK', 'QUARENTENA', 'DESCARTE'];
    const finalDisposition = validDispositions.includes(String(disposition))
      ? String(disposition)
      : 'QUARENTENA';

    const createdReturn = await db.transaction(async (tx) => {
      const [product] = await tx
        .select()
        .from(wmsProducts)
        .where(eq(wmsProducts.id, prodId))
        .limit(1);
      if (!product) throw new Error('Artigo não encontrado.');

      const [warehouse] = await tx.select().from(wmsWarehouses).limit(1);
      if (!warehouse) throw new Error('Armazém principal não encontrado.');

      const [uoms, zones, locations, compatClasses, compatRules, allProducts, allBalances] =
        await Promise.all([
          tx.select().from(wmsProductUoms).where(eq(wmsProductUoms.productId, product.id)),
          tx.select().from(wmsZones),
          tx.select().from(wmsLocations),
          tx.select().from(wmsCompatibilityClasses),
          tx.select().from(wmsCompatibilityRules),
          tx.select().from(wmsProducts),
          tx.select().from(wmsInventoryBalances),
        ]);

      const chosenUom = String(uomCode || product.baseUom).trim().toUpperCase();
      const qtyBase =
        chosenUom === product.baseUom
          ? numQty
          : toBaseUnit(
              numQty,
              chosenUom,
              product.baseUom,
              uoms.map((u) => ({
                uomCode: u.uomCode,
                uomName: u.uomName,
                factorToBase: u.factorToBase,
                allowsFractional: u.allowsFractional,
              }))
            ).baseQty;

      const zoneMap = new Map(zones.map((z) => [z.id, z]));
      const prodMap = new Map(allProducts.map((p) => [p.id, p]));
      const classMap = new Map(compatClasses.map((c) => [c.code, c]));
      const rulesDto = compatRules.map((r) => ({
        classACode: r.classACode,
        classBCode: r.classBCode,
        rule: r.rule as CompatibilityRuleType,
        reason: r.reason,
      }));

      let resolvedLocation: (typeof locations)[number] | undefined;
      let targetStockStatus = 'QUARENTENA';

      if (finalDisposition === 'REINTEGRAR_STOCK') {
        targetStockStatus = 'DISPONIVEL';
        resolvedLocation = targetLocationId
          ? locations.find((l) => l.id === Number(targetLocationId))
          : locations.find(
              (l) =>
                (l.locationType === 'PICKING' || l.locationType === 'PULMAO') &&
                l.compatibilityClassCode === product.compatibilityClassCode &&
                (l.status === 'ATIVA' || l.status === 'ACTIVA')
            );

        if (!resolvedLocation) {
          throw new Error(
            'Seleccione uma localização compatível activa para reintegrar o artigo em stock disponível.'
          );
        }

        const targetZone = zoneMap.get(resolvedLocation.zoneId);
        if (!targetZone) {
          throw new Error('Zona de destino inválida.');
        }

        const locBalances = allBalances.filter(
          (b) => b.locationId === resolvedLocation!.id && b.physicalQty > 0
        );
        const existingProductsInLocation = locBalances.map((b) => {
          const p = prodMap.get(b.productId);
          return {
            productId: b.productId,
            sku: p?.sku ?? 'SKU',
            name: p?.name ?? 'Artigo',
            compatibilityClassCode: p?.compatibilityClassCode ?? 'GERAL',
          };
        });
        const existingStatusesInLocation = Array.from(
          new Set(locBalances.map((b) => b.stockStatus))
        );

        const validation = validateProductInLocation({
          product: {
            id: product.id,
            sku: product.sku,
            name: product.name,
            compatibilityClassCode: product.compatibilityClassCode,
            allowedStructureTypes: parseStringArray(product.allowedStructureTypesJson),
            hazardous: product.hazardous,
            fragile: product.fragile,
            tempSensitive: product.tempSensitive,
            humiditySensitive: product.humiditySensitive,
            requiresVentilation: product.requiresVentilation,
            unitWeightKg: product.unitWeightKg,
            volumeM3: product.volumeM3,
          },
          qtyBase,
          stockStatus: 'DISPONIVEL',
          location: resolvedLocation,
          zone: targetZone,
          existingProductsInLocation,
          existingStatusesInLocation,
          compatibilityClasses: compatClasses,
          rules: rulesDto,
        });

        if (!validation.allowed) {
          throw new Error(
            `Segregação Poka-Yoke bloqueou a reintegração em ${resolvedLocation.code}: ${validation.violations.join(
              ' | '
            )}`
          );
        }
      } else if (finalDisposition === 'QUARENTENA') {
        targetStockStatus = 'QUARENTENA';
        resolvedLocation =
          (targetLocationId ? locations.find((l) => l.id === Number(targetLocationId)) : undefined) ||
          locations.find((l) => zoneMap.get(l.zoneId)?.code === 'Z-QUA') ||
          locations.find((l) => zoneMap.get(l.zoneId)?.code === 'Z-DEV');
      } else {
        targetStockStatus = 'DANIFICADO';
        resolvedLocation = locations.find((l) => zoneMap.get(l.zoneId)?.code === 'Z-DEV');
      }

      if (resolvedLocation && finalDisposition !== 'DESCARTE') {
        const existingBal = allBalances.find(
          (b) =>
            b.productId === product.id &&
            b.locationId === resolvedLocation!.id &&
            b.stockStatus === targetStockStatus &&
            b.lpnId === null &&
            (b.lotId ?? null) === (lotId ? Number(lotId) : null)
        );

        const beforeQty = existingBal?.physicalQty ?? 0;
        const afterQty = Number((beforeQty + qtyBase).toFixed(4));

        if (existingBal) {
          await tx
            .update(wmsInventoryBalances)
            .set({ physicalQty: afterQty, updatedAt: new Date() })
            .where(eq(wmsInventoryBalances.id, existingBal.id));
        } else {
          await tx.insert(wmsInventoryBalances).values({
            warehouseId: warehouse.id,
            productId: product.id,
            locationId: resolvedLocation.id,
            lpnId: null,
            lotId: lotId ? Number(lotId) : null,
            costCenterId: product.defaultCostCenterId,
            stockStatus: targetStockStatus,
            physicalQty: qtyBase,
            reservedQty: 0,
            unitCostAoa: product.averageUnitCostAoa,
          });
        }

        await tx
          .update(wmsLocations)
          .set({
            currentWeightKg: Number(
              (resolvedLocation.currentWeightKg + qtyBase * product.unitWeightKg).toFixed(4)
            ),
            currentVolumeM3: Number(
              (resolvedLocation.currentVolumeM3 + qtyBase * product.volumeM3).toFixed(5)
            ),
            currentUnits: Number((resolvedLocation.currentUnits + qtyBase).toFixed(4)),
          })
          .where(eq(wmsLocations.id, resolvedLocation.id));

        await tx.insert(wmsInventoryTransactions).values({
          transactionNumber: buildCode('TX-DEV'),
          txType: 'DEVOLUCAO',
          productId: product.id,
          warehouseId: warehouse.id,
          toLocationId: resolvedLocation.id,
          lotId: lotId ? Number(lotId) : null,
          costCenterId: product.defaultCostCenterId,
          documentRef: String(reason || 'DEVOLUCAO'),
          beforeQty,
          deltaQty: qtyBase,
          afterQty,
          uomCode: chosenUom,
          qtyInUom: numQty,
          unitCostAoa: product.averageUnitCostAoa,
          totalCostAoa: Number((qtyBase * product.averageUnitCostAoa).toFixed(2)),
          stockStatus: targetStockStatus,
          actorUid: actor.uid,
          actorName: actor.name,
          notes: `Devolução (${finalDisposition}) para ${resolvedLocation.code} — ${String(notes || '').trim()}`,
        });
      } else {
        await tx.insert(wmsInventoryTransactions).values({
          transactionNumber: buildCode('TX-DES'),
          txType: 'DEVOLUCAO',
          productId: product.id,
          warehouseId: warehouse.id,
          toLocationId: resolvedLocation?.id ?? null,
          lotId: lotId ? Number(lotId) : null,
          costCenterId: product.defaultCostCenterId,
          documentRef: 'DESCARTE_RMA',
          beforeQty: 0,
          deltaQty: 0,
          afterQty: 0,
          uomCode: chosenUom,
          qtyInUom: numQty,
          unitCostAoa: product.averageUnitCostAoa,
          totalCostAoa: Number((qtyBase * product.averageUnitCostAoa).toFixed(2)),
          stockStatus: 'DANIFICADO',
          actorUid: actor.uid,
          actorName: actor.name,
          notes: `Artigo devolvido encaminhado para DESCARTE — ${String(notes || '').trim()}`,
        });
      }

      const [ret] = await tx
        .insert(wmsReturns)
        .values({
          returnNumber: buildCode('RMA'),
          requisitionId: requisitionId ? Number(requisitionId) : null,
          deliveryId: deliveryId ? Number(deliveryId) : null,
          productId: product.id,
          lotId: lotId ? Number(lotId) : null,
          quantityBase: Number(qtyBase.toFixed(4)),
          uomCode: chosenUom,
          reason: String(reason || 'SOBRA_OFICINA').trim().toUpperCase(),
          condition: String(condition || 'INTACTO').trim().toUpperCase(),
          disposition: finalDisposition,
          targetLocationId: resolvedLocation?.id ?? null,
          status: 'PROCESSADA',
          processedBy: actor.name,
          notes: String(notes || '').trim(),
          processedAt: new Date(),
        })
        .returning();

      await tx.insert(wmsDomainEvents).values({
        eventType: 'RETURN_RECEIVED',
        aggregateType: 'RETURN',
        aggregateId: String(ret.id),
        payloadJson: JSON.stringify({
          returnNumber: ret.returnNumber,
          productId: product.id,
          sku: product.sku,
          quantityBase: ret.quantityBase,
          reason: ret.reason,
          disposition: ret.disposition,
          targetLocationCode: resolvedLocation?.code ?? null,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'PENDING',
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'RETURN',
        entityId: String(ret.id),
        action: 'PROCESS_RETURN',
        newStateJson: JSON.stringify({
          returnNumber: ret.returnNumber,
          disposition: ret.disposition,
          quantityBase: ret.quantityBase,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: ret.notes || ret.reason,
      });

      return ret;
    });

    res.status(201).json({ returnRecord: createdReturn });
  } catch (error) {
    handleStage4Error(res, error, 'Não foi possível processar a devolução.', 400);
  }
});
