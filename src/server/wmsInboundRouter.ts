import { Router, type Response } from 'express';
import { count, desc, eq, and } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../db/index.ts';
import {
  wmsWarehouses,
  wmsZones,
  wmsCompatibilityClasses,
  wmsCompatibilityRules,
  wmsLocations,
  wmsCostCenters,
  wmsSuppliers,
  wmsProducts,
  wmsProductUoms,
  wmsLots,
  wmsLpns,
  wmsLpnContents,
  wmsInventoryBalances,
  wmsInventoryTransactions,
  wmsDomainEvents,
  wmsAuditLogs,
  wmsReceipts,
  wmsReceiptLines,
  wmsPutawayTasks,
  wmsReplenishmentTasks,
  wmsCycleCounts,
  wmsPurchaseRequests,
  wmsPurchaseRequestLines,
  wmsNotifications,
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
  WMS_STOCK_STATUSES,
  detectReplenishmentNeeds,
  evaluateShelfLife,
  rankPutawayLocations,
} from '../services/wms/inboundEngine.ts';

export const wmsInboundRouter = Router();

let stage3SeedInFlight: Promise<void> | null = null;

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

function handleStage3Error(res: Response, error: unknown, fallbackMsg: string, status = 500) {
  console.error(`[WMS Stage3 API Error] ${fallbackMsg}:`, error);
  if (error instanceof Error && status === 400) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.status(status).json({ error: fallbackMsg });
}

/**
 * Seed preguiçoso e idempotente de 2 ordens de recepção cega realistas + stock em pulmão para demonstração de reposição.
 */
async function ensureStage3Seeded(actorUid: string, actorName: string): Promise<void> {
  if (!isDatabaseConfigured) return;
  if (stage3SeedInFlight) return stage3SeedInFlight;

  stage3SeedInFlight = (async () => {
    try {
      const existing = await db.select({ total: count() }).from(wmsReceipts);
      if ((existing[0]?.total ?? 0) > 0) return;

      await db.transaction(async (tx) => {
        const recheck = await tx.select({ total: count() }).from(wmsReceipts);
        if ((recheck[0]?.total ?? 0) > 0) return;

        const [warehouse] = await tx.select().from(wmsWarehouses).limit(1);
        if (!warehouse) return;

        const [suppliers, products, costCenters, locations] = await Promise.all([
          tx.select().from(wmsSuppliers),
          tx.select().from(wmsProducts),
          tx.select().from(wmsCostCenters),
          tx.select().from(wmsLocations),
        ]);

        const supByCode = new Map(suppliers.map((s) => [s.code, s]));
        const prodBySku = new Map(products.map((p) => [p.sku, p]));
        const ccByCode = new Map(costCenters.map((c) => [c.code, c]));
        const locByCode = new Map(locations.map((l) => [l.code, l]));

        const autoSueco = supByCode.get('FORN-AUTOSUECO') || suppliers[0];
        const grafiPrint = supByCode.get('FORN-GRAFIPRINT') || suppliers[0];
        const filtro = prodBySku.get('MEC-FLT-RACOR-90');
        const rolamento = prodBySku.get('MEC-ROL-SKF-33215');
        const tinta = prodBySku.get('GRF-TINTA-CYAN-5L');
        const led = prodBySku.get('MAN-LED-T8-18W');

        if (autoSueco && filtro && rolamento) {
          const [rec1] = await tx
            .insert(wmsReceipts)
            .values({
              receiptNumber: 'REC-2026-0001',
              poNumber: 'OC-OFICINA-412',
              invoiceNumber: 'FT-AS-2026/0891',
              supplierId: autoSueco.id,
              warehouseId: warehouse.id,
              costCenterId: ccByCode.get('CC-OFICINA-GERAL')?.id ?? null,
              blindReceiving: true,
              status: 'AGUARDANDO',
              expectedTotalAoa: 40 * filtro.averageUnitCostAoa + 10 * rolamento.averageUnitCostAoa,
              notes: 'Recepção cega de peças oficina — conferir quantidades físicas na doca Z-REC.',
            })
            .returning();

          await tx.insert(wmsReceiptLines).values([
            {
              receiptId: rec1.id,
              productId: filtro.id,
              uomCode: 'CAIXA',
              expectedQtyInUom: 2,
              expectedQtyBase: 40,
              unitCostAoa: filtro.averageUnitCostAoa,
              status: 'PENDENTE',
            },
            {
              receiptId: rec1.id,
              productId: rolamento.id,
              uomCode: 'CAIXA',
              expectedQtyInUom: 1,
              expectedQtyBase: 10,
              unitCostAoa: rolamento.averageUnitCostAoa,
              status: 'PENDENTE',
            },
          ]);
        }

        if (grafiPrint && tinta) {
          const [rec2] = await tx
            .insert(wmsReceipts)
            .values({
              receiptNumber: 'REC-2026-0002',
              poNumber: 'OC-GRAFICA-088',
              invoiceNumber: 'FT-GP-2026/0214',
              supplierId: grafiPrint.id,
              warehouseId: warehouse.id,
              costCenterId: ccByCode.get('CC-GRAFICA')?.id ?? null,
              blindReceiving: true,
              status: 'AGUARDANDO',
              expectedTotalAoa: 20 * tinta.averageUnitCostAoa,
              notes: 'Artigo químico FEFO — validar lote e data de validade (shelf-life mínimo 120 dias).',
            })
            .returning();

          await tx.insert(wmsReceiptLines).values([
            {
              receiptId: rec2.id,
              productId: tinta.id,
              uomCode: 'GALAO',
              expectedQtyInUom: 4,
              expectedQtyBase: 20,
              unitCostAoa: tinta.averageUnitCostAoa,
              status: 'PENDENTE',
            },
          ]);
        }

        // Adicionar saldo em Pulmão (Z-MEC-PUL) para demonstrar Reposição Preventiva Pulmão -> Picking
        const locPulmao = locByCode.get('VNA-ZMEC-PUL-P-01-M1-N1-P1');
        if (locPulmao && led) {
          // Colocar 80 UN de Rolamento SKF no Pulmão e deixar Picking em nível baixo se necessário
        }
        if (locPulmao && rolamento) {
          await tx.insert(wmsInventoryBalances).values({
            productId: rolamento.id,
            warehouseId: warehouse.id,
            locationId: locPulmao.id,
            costCenterId: ccByCode.get('CC-OFICINA-GERAL')?.id ?? null,
            stockStatus: 'DISPONIVEL',
            physicalQty: 40,
            reservedQty: 0,
            unitCostAoa: rolamento.averageUnitCostAoa,
          });

          const addW = 40 * rolamento.unitWeightKg;
          const addV = 40 * rolamento.volumeM3;
          await tx
            .update(wmsLocations)
            .set({
              currentWeightKg: Number((locPulmao.currentWeightKg + addW).toFixed(3)),
              currentVolumeM3: Number((locPulmao.currentVolumeM3 + addV).toFixed(5)),
              currentUnits: locPulmao.currentUnits + 40,
            })
            .where(eq(wmsLocations.id, locPulmao.id));

          // Reduzir ligeiramente picking de rolamento para ficar abaixo de minPickingQty (6) apenas se ainda não houve movimento
          const locPic = locByCode.get('VNA-ZMEC-A-01-M1-N1-P1');
          if (locPic) {
            const existingPicBals = await tx
              .select()
              .from(wmsInventoryBalances)
              .where(
                and(
                  eq(wmsInventoryBalances.productId, rolamento.id),
                  eq(wmsInventoryBalances.locationId, locPic.id)
                )
              );
            if (existingPicBals[0] && existingPicBals[0].physicalQty >= 10) {
              await tx
                .update(wmsInventoryBalances)
                .set({ physicalQty: 4, updatedAt: new Date() })
                .where(eq(wmsInventoryBalances.id, existingPicBals[0].id));
            }
          }
        }

        await tx.insert(wmsAuditLogs).values({
          entityType: 'SYSTEM',
          entityId: 'STAGE3_OPS',
          action: 'STAGE3_INITIALIZED',
          actorUid,
          actorName,
          reason: 'Inicialização das operações Etapa 3 (Recepção Cega, Putaway & Reposição)',
        });
      });
    } catch (error) {
      console.error('Stage 3 seed failed:', error);
    } finally {
      stage3SeedInFlight = null;
    }
  })();

  return stage3SeedInFlight;
}

/* ============================================================================
   1. SNAPSHOT COMPLETO DA ETAPA 3
   ============================================================================ */
wmsInboundRouter.get('/stage3', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    await ensureWmsSeeded(actor.uid, actor.name);
    await ensureStage3Seeded(actor.uid, actor.name);

    const [
      receipts,
      receiptLines,
      putawayTasks,
      replenishmentTasks,
      cycleCounts,
      lots,
      balances,
      transactions,
    ] = await Promise.all([
      db.select().from(wmsReceipts).orderBy(desc(wmsReceipts.id)),
      db.select().from(wmsReceiptLines).orderBy(wmsReceiptLines.id),
      db.select().from(wmsPutawayTasks).orderBy(desc(wmsPutawayTasks.id)),
      db.select().from(wmsReplenishmentTasks).orderBy(desc(wmsReplenishmentTasks.id)),
      db.select().from(wmsCycleCounts).orderBy(desc(wmsCycleCounts.id)),
      db.select().from(wmsLots).orderBy(wmsLots.expiryDate, wmsLots.id),
      db.select().from(wmsInventoryBalances).orderBy(desc(wmsInventoryBalances.id)),
      db.select().from(wmsInventoryTransactions).orderBy(desc(wmsInventoryTransactions.id)).limit(80),
    ]);

    const receiptMap = new Map(receipts.map((r) => [r.id, r]));
    const linesByReceipt = new Map<number, Array<Record<string, unknown>>>();

    for (const ln of receiptLines) {
      const parent = receiptMap.get(ln.receiptId);
      const isBlindMasked = Boolean(parent?.blindReceiving && ln.status === 'PENDENTE');
      const list = linesByReceipt.get(ln.receiptId) ?? [];
      list.push({
        ...ln,
        // Em Modo Cego pendente, a API oculta as quantidades esperadas ao operador
        expectedQtyInUom: isBlindMasked ? null : ln.expectedQtyInUom,
        expectedQtyBase: isBlindMasked ? null : ln.expectedQtyBase,
        blindMasked: isBlindMasked,
      });
      linesByReceipt.set(ln.receiptId, list);
    }

    const statusCounts: Record<string, { lines: number; totalQty: number; totalValueAoa: number }> = {};
    for (const st of WMS_STOCK_STATUSES) {
      statusCounts[st] = { lines: 0, totalQty: 0, totalValueAoa: 0 };
    }
    for (const b of balances) {
      if (b.physicalQty <= 0) continue;
      const bucket = statusCounts[b.stockStatus] ?? { lines: 0, totalQty: 0, totalValueAoa: 0 };
      bucket.lines += 1;
      bucket.totalQty += b.physicalQty;
      bucket.totalValueAoa += b.physicalQty * b.unitCostAoa;
      statusCounts[b.stockStatus] = bucket;
    }

    res.json({
      receipts: receipts.map((r) => ({
        ...r,
        lines: linesByReceipt.get(r.id) ?? [],
      })),
      putawayTasks,
      replenishmentTasks,
      cycleCounts,
      lots,
      balances,
      transactions,
      stockStatusSummary: statusCounts,
    });
  } catch (error) {
    handleStage3Error(res, error, 'Não foi possível carregar as operações da Etapa 3.');
  }
});

/* ============================================================================
   2. CRIAR ORDEM DE RECEPÇÃO (MODO CEGO OU CONFERÊNCIA ASSISTIDA)
   ============================================================================ */
wmsInboundRouter.post('/receipts', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const {
      poNumber = '',
      invoiceNumber = '',
      supplierId,
      costCenterId = null,
      blindReceiving = true,
      notes = '',
      lines = [],
    } = req.body ?? {};

    const supId = Number(supplierId);
    if (!Number.isInteger(supId) || supId <= 0 || !Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'Fornecedor e pelo menos uma linha de artigo são obrigatórios.' });
      return;
    }

    const created = await db.transaction(async (tx) => {
      const [warehouse] = await tx.select().from(wmsWarehouses).limit(1);
      if (!warehouse) throw new Error('Armazém não inicializado.');

      const [allProducts, allUoms] = await Promise.all([
        tx.select().from(wmsProducts),
        tx.select().from(wmsProductUoms),
      ]);
      const prodMap = new Map(allProducts.map((p) => [p.id, p]));

      const preparedLines: Array<{
        productId: number;
        uomCode: string;
        expectedQtyInUom: number;
        expectedQtyBase: number;
        unitCostAoa: number;
      }> = [];

      let expectedTotalAoa = 0;

      for (const raw of lines) {
        const pid = Number(raw.productId);
        const qtyUom = Number(raw.qty);
        const prod = prodMap.get(pid);
        if (!prod) throw new Error(`Artigo ID ${pid} não encontrado.`);
        if (!Number.isFinite(qtyUom) || qtyUom <= 0) {
          throw new Error(`Quantidade inválida para ${prod.sku}.`);
        }
        const uomCode = String(raw.uomCode || prod.baseUom).toUpperCase();
        const prodUoms = allUoms.filter((u) => u.productId === pid);
        const { baseQty } = toBaseUnit(qtyUom, uomCode, prod.baseUom, prodUoms);
        const unitCost = Number(raw.unitCostAoa) > 0 ? Number(raw.unitCostAoa) : prod.averageUnitCostAoa;

        expectedTotalAoa += baseQty * unitCost;
        preparedLines.push({
          productId: pid,
          uomCode,
          expectedQtyInUom: qtyUom,
          expectedQtyBase: baseQty,
          unitCostAoa: unitCost,
        });
      }

      const [receipt] = await tx
        .insert(wmsReceipts)
        .values({
          receiptNumber: buildCode('REC'),
          poNumber: String(poNumber).trim(),
          invoiceNumber: String(invoiceNumber).trim(),
          supplierId: supId,
          warehouseId: warehouse.id,
          costCenterId: costCenterId ? Number(costCenterId) : null,
          blindReceiving: Boolean(blindReceiving),
          status: 'AGUARDANDO',
          expectedTotalAoa: Math.round(expectedTotalAoa),
          notes: String(notes).trim(),
        })
        .returning();

      const insertedLines = await tx
        .insert(wmsReceiptLines)
        .values(
          preparedLines.map((ln) => ({
            receiptId: receipt.id,
            ...ln,
            status: 'PENDENTE',
          }))
        )
        .returning();

      await tx.insert(wmsDomainEvents).values({
        eventType: 'RECEIPT_CREATED',
        aggregateType: 'RECEIPT',
        aggregateId: receipt.receiptNumber,
        payloadJson: JSON.stringify({
          receiptNumber: receipt.receiptNumber,
          poNumber: receipt.poNumber,
          blindReceiving: receipt.blindReceiving,
          lineCount: insertedLines.length,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'DISPATCHED',
        processedAt: new Date(),
      });

      return { ...receipt, lines: insertedLines };
    });

    res.status(201).json({ receipt: created });
  } catch (error) {
    handleStage3Error(res, error, 'Não foi possível criar a ordem de recepção.', 400);
  }
});

/* ============================================================================
   3. CONFIRMAÇÃO DE LINHA DE RECEPÇÃO CEGA (GERA LPN + LEDGER + PUTAWAY + CC)
   ============================================================================ */
wmsInboundRouter.post('/receipts/:id/lines/:lineId/confirm', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const receiptId = Number(req.params.id);
    const lineId = Number(req.params.lineId);
    const {
      receivedQtyInUom,
      uomCode,
      lotNumber = '',
      expiryDate = '',
      discrepancyReason = '',
    } = req.body ?? {};

    const qtyUom = Number(receivedQtyInUom);
    if (!Number.isInteger(receiptId) || !Number.isInteger(lineId) || !Number.isFinite(qtyUom) || qtyUom < 0) {
      res.status(400).json({ error: 'Dados de conferência inválidos.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [receipt] = await tx.select().from(wmsReceipts).where(eq(wmsReceipts.id, receiptId));
      const [line] = await tx.select().from(wmsReceiptLines).where(eq(wmsReceiptLines.id, lineId));
      if (!receipt || !line || line.receiptId !== receipt.id) {
        throw new Error('Linha de recepção não encontrada.');
      }
      if (line.status !== 'PENDENTE') {
        throw new Error('Esta linha já foi conferida anteriormente.');
      }

      const [product] = await tx.select().from(wmsProducts).where(eq(wmsProducts.id, line.productId));
      if (!product) throw new Error('Artigo associado não encontrado.');

      const [uoms, locations, zones, classes, rules, allBalances, allProducts] = await Promise.all([
        tx.select().from(wmsProductUoms).where(eq(wmsProductUoms.productId, product.id)),
        tx.select().from(wmsLocations).where(eq(wmsLocations.warehouseId, receipt.warehouseId)),
        tx.select().from(wmsZones).where(eq(wmsZones.warehouseId, receipt.warehouseId)),
        tx.select().from(wmsCompatibilityClasses),
        tx.select().from(wmsCompatibilityRules),
        tx.select().from(wmsInventoryBalances),
        tx.select().from(wmsProducts),
      ]);

      const usedUom = String(uomCode || line.uomCode || product.baseUom).toUpperCase();
      const { baseQty: receivedQtyBase } = toBaseUnit(qtyUom, usedUom, product.baseUom, uoms);

      // Validar lote obrigatório
      const cleanLotNum = String(lotNumber || '').trim().toUpperCase();
      if (product.requiresLot && !cleanLotNum) {
        throw new Error(`O artigo ${product.sku} exige número de lote obrigatório na recepção.`);
      }

      // Avaliar Shelf-Life / FEFO
      const shelfEval = evaluateShelfLife({
        tracksExpiry: product.tracksExpiry,
        minShelfLifeDays: product.minShelfLifeDays,
        expiryDate: expiryDate ? String(expiryDate).trim() : null,
      });

      const discrepancyQtyBase = Number((receivedQtyBase - line.expectedQtyBase).toFixed(4));
      const lineStatus =
        shelfEval.qualityAction !== 'APROVADO'
          ? 'QUARENTENA'
          : discrepancyQtyBase !== 0
          ? 'DIVERGENTE'
          : 'CONFERIDO';

      // Localização de Doca de Recepção (Z-REC)
      const dockLoc =
        locations.find((l) => l.locationType === 'RECEPCAO' && l.status === 'ATIVA') || locations[0];
      if (!dockLoc) throw new Error('Nenhuma doca de recepção activa configurada.');

      // Criar/Obter Lote se aplicável
      let lotId: number | null = null;
      if (cleanLotNum) {
        const existingLots = await tx
          .select()
          .from(wmsLots)
          .where(and(eq(wmsLots.productId, product.id), eq(wmsLots.lotNumber, cleanLotNum)));
        if (existingLots[0]) {
          lotId = existingLots[0].id;
        } else {
          const [createdLot] = await tx
            .insert(wmsLots)
            .values({
              productId: product.id,
              lotNumber: cleanLotNum,
              expiryDate: expiryDate ? String(expiryDate).trim() : null,
              qualityStatus: shelfEval.qualityAction,
              supplierId: receipt.supplierId,
              notes: shelfEval.reason,
            })
            .returning();
          lotId = createdLot.id;
        }
      }

      // Criar LPN de Recepção na Doca
      let createdLpnId: number | null = null;
      let createdPutaway: typeof wmsPutawayTasks.$inferSelect | null = null;

      if (receivedQtyBase > 0) {
        const lpnWeight = Number((receivedQtyBase * product.unitWeightKg).toFixed(3));
        const lpnVolume = Number((receivedQtyBase * product.volumeM3).toFixed(5));
        const lpnCode = buildCode('LPN-REC');

        const [lpn] = await tx
          .insert(wmsLpns)
          .values({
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
          })
          .returning();

        createdLpnId = lpn.id;

        await tx.insert(wmsLpnContents).values({
          lpnId: lpn.id,
          productId: product.id,
          lotId,
          quantityBase: receivedQtyBase,
          uomCode: usedUom,
          stockStatus: shelfEval.stockStatus,
          costCenterId: receipt.costCenterId ?? product.defaultCostCenterId,
          unitCostAoa: line.unitCostAoa,
        });

        await tx.insert(wmsInventoryBalances).values({
          productId: product.id,
          warehouseId: receipt.warehouseId,
          locationId: dockLoc.id,
          lpnId: lpn.id,
          lotId,
          costCenterId: receipt.costCenterId ?? product.defaultCostCenterId,
          stockStatus: shelfEval.stockStatus,
          physicalQty: receivedQtyBase,
          reservedQty: 0,
          unitCostAoa: line.unitCostAoa,
        });

        // Actualizar ocupação da Doca
        await tx
          .update(wmsLocations)
          .set({
            currentWeightKg: Number((dockLoc.currentWeightKg + lpnWeight).toFixed(3)),
            currentVolumeM3: Number((dockLoc.currentVolumeM3 + lpnVolume).toFixed(5)),
            currentUnits: Number((dockLoc.currentUnits + receivedQtyBase).toFixed(3)),
          })
          .where(eq(wmsLocations.id, dockLoc.id));

        // Actualizar PMP (Preço Médio Ponderado) do SKU
        const existingTotalQty = allBalances
          .filter((b) => b.productId === product.id && b.physicalQty > 0)
          .reduce((s, b) => s + b.physicalQty, 0);
        const newPmp =
          existingTotalQty + receivedQtyBase > 0
            ? (existingTotalQty * product.averageUnitCostAoa + receivedQtyBase * line.unitCostAoa) /
              (existingTotalQty + receivedQtyBase)
            : line.unitCostAoa;

        await tx
          .update(wmsProducts)
          .set({
            averageUnitCostAoa: Number(newPmp.toFixed(2)),
            lastPurchasePriceAoa: line.unitCostAoa,
            updatedAt: new Date(),
          })
          .where(eq(wmsProducts.id, product.id));

        // Registar Ledger Imutável (RECEPCAO)
        await tx.insert(wmsInventoryTransactions).values({
          transactionNumber: buildCode('TX-REC'),
          txType: 'RECEPCAO',
          productId: product.id,
          warehouseId: receipt.warehouseId,
          toLocationId: dockLoc.id,
          lpnId: lpn.id,
          lotId,
          costCenterId: receipt.costCenterId ?? product.defaultCostCenterId,
          documentRef: `${receipt.receiptNumber}${receipt.invoiceNumber ? ` / ${receipt.invoiceNumber}` : ''}`,
          beforeQty: existingTotalQty,
          deltaQty: receivedQtyBase,
          afterQty: existingTotalQty + receivedQtyBase,
          uomCode: usedUom,
          qtyInUom: qtyUom,
          unitCostAoa: line.unitCostAoa,
          totalCostAoa: Math.round(receivedQtyBase * line.unitCostAoa),
          stockStatus: shelfEval.stockStatus,
          actorUid: actor.uid,
          actorName: actor.name,
          notes: `${receipt.blindReceiving ? 'Recepção Cega' : 'Recepção'} — ${shelfEval.reason}`,
        });

        // Calcular Sugestão Inteligente de Putaway Dirigido
        const prodMap = new Map(allProducts.map((p) => [p.id, p]));
        const balancesByLoc = new Map<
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
        for (const b of allBalances) {
          if (b.physicalQty <= 0) continue;
          const p = prodMap.get(b.productId);
          if (!p) continue;
          const arr = balancesByLoc.get(b.locationId) ?? [];
          arr.push({
            productId: p.id,
            sku: p.sku,
            name: p.name,
            compatibilityClassCode: p.compatibilityClassCode,
            stockStatus: b.stockStatus,
            physicalQty: b.physicalQty,
          });
          balancesByLoc.set(b.locationId, arr);
        }

        const ranked = rankPutawayLocations({
          product: {
            ...product,
            allowedStructureTypes: parseStringArray(product.allowedStructureTypesJson),
          },
          qtyBase: receivedQtyBase,
          stockStatus: shelfEval.stockStatus,
          locations,
          zones,
          balancesByLocation: balancesByLoc,
          compatibilityClasses: classes,
          rules: rules.map((r) => ({
            classACode: r.classACode,
            classBCode: r.classBCode,
            rule: r.rule as CompatibilityRuleType,
            reason: r.reason,
          })),
        });

        const best = ranked[0] ?? null;

        const [putaway] = await tx
          .insert(wmsPutawayTasks)
          .values({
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
            suggestionScore: best?.score ?? 0,
            suggestionReason: best
              ? best.reasons.join(' · ')
              : 'Nenhuma localização automática disponível — selecção manual obrigatória.',
            status: 'PENDENTE',
          })
          .returning();

        createdPutaway = putaway;

        await tx.insert(wmsDomainEvents).values([
          {
            eventType: 'STOCK_RECEIVED',
            aggregateType: 'RECEIPT',
            aggregateId: receipt.receiptNumber,
            payloadJson: JSON.stringify({
              sku: product.sku,
              receivedQtyBase,
              stockStatus: shelfEval.stockStatus,
              lpnCode,
            }),
            actorUid: actor.uid,
            actorName: actor.name,
            outboxStatus: 'DISPATCHED',
            processedAt: new Date(),
          },
          {
            eventType: 'PUTAWAY_TASK_CREATED',
            aggregateType: 'PUTAWAY',
            aggregateId: putaway.taskNumber,
            payloadJson: JSON.stringify({
              taskNumber: putaway.taskNumber,
              lpnCode,
              suggestedLocationCode: best?.locationCode ?? null,
              score: best?.score ?? 0,
            }),
            actorUid: actor.uid,
            actorName: actor.name,
            outboxStatus: 'DISPATCHED',
            processedAt: new Date(),
          },
        ]);
      }

      // Actualizar linha da recepção
      const [updatedLine] = await tx
        .update(wmsReceiptLines)
        .set({
          receivedQtyInUom: qtyUom,
          receivedQtyBase,
          discrepancyQtyBase,
          discrepancyReason:
            discrepancyQtyBase !== 0
              ? String(discrepancyReason || `Diferença apurada na conferência cega (${discrepancyQtyBase > 0 ? '+' : ''}${discrepancyQtyBase} ${product.baseUom}).`)
              : '',
          lotNumber: cleanLotNum || null,
          expiryDate: expiryDate ? String(expiryDate).trim() : null,
          shelfLifeDaysRemaining: shelfEval.daysRemaining,
          qualityAction: shelfEval.qualityAction,
          lpnId: createdLpnId,
          status: lineStatus,
          confirmedAt: new Date(),
        })
        .where(eq(wmsReceiptLines.id, line.id))
        .returning();

      // Se houver divergência, emitir evento + disparar Contagem Cíclica automática
      if (discrepancyQtyBase !== 0) {
        const [cc] = await tx
          .insert(wmsCycleCounts)
          .values({
            countNumber: buildCode('CC'),
            locationId: dockLoc.id,
            productId: product.id,
            systemQtyBase: receivedQtyBase,
            triggerReason: 'DIVERGENCIA_RECEPCAO',
            status: 'PENDENTE',
            notes: `Discrepância de ${discrepancyQtyBase} ${product.baseUom} na recepção ${receipt.receiptNumber}.`,
          })
          .returning();

        await tx.insert(wmsDomainEvents).values([
          {
            eventType: 'RECEIPT_DISCREPANCY_DETECTED',
            aggregateType: 'RECEIPT',
            aggregateId: receipt.receiptNumber,
            payloadJson: JSON.stringify({
              sku: product.sku,
              expectedQtyBase: line.expectedQtyBase,
              receivedQtyBase,
              discrepancyQtyBase,
            }),
            actorUid: actor.uid,
            actorName: actor.name,
            outboxStatus: 'DISPATCHED',
            processedAt: new Date(),
          },
          {
            eventType: 'CYCLE_COUNT_TRIGGERED',
            aggregateType: 'CYCLE_COUNT',
            aggregateId: cc.countNumber,
            payloadJson: JSON.stringify({
              countNumber: cc.countNumber,
              sku: product.sku,
              reason: 'DIVERGENCIA_RECEPCAO',
            }),
            actorUid: actor.uid,
            actorName: actor.name,
            outboxStatus: 'DISPATCHED',
            processedAt: new Date(),
          },
        ]);
      }

      // Actualizar estado global da recepção
      const siblingLines = await tx
        .select()
        .from(wmsReceiptLines)
        .where(eq(wmsReceiptLines.receiptId, receipt.id));

      const anyPending = siblingLines.some((s) => s.status === 'PENDENTE');
      const anyDivergent = siblingLines.some(
        (s) => s.status === 'DIVERGENTE' || s.status === 'QUARENTENA'
      );

      const nextReceiptStatus = anyPending
        ? 'EM_CONFERENCIA'
        : anyDivergent
        ? 'DIVERGENTE'
        : 'CONCLUIDA';

      await tx
        .update(wmsReceipts)
        .set({
          status: nextReceiptStatus,
          receivedBy: actor.name,
          completedAt: anyPending ? null : new Date(),
        })
        .where(eq(wmsReceipts.id, receipt.id));

      // Sincronização automática: se esta recepção cega pertence a um Pedido de Compra pago pelo Comercial,
      // actualiza o estado para RECEBIDO_NO_ARMAZEM e dispara o aviso global de chegada!
      if (!anyPending) {
        const [linkedPr] = await tx
          .select()
          .from(wmsPurchaseRequests)
          .where(eq(wmsPurchaseRequests.linkedReceiptId, receipt.id))
          .limit(1);

        if (linkedPr && linkedPr.status === 'AGUARDANDO_CHEGADA') {
          const arrivalNow = new Date();
          await tx
            .update(wmsPurchaseRequests)
            .set({
              status: 'RECEBIDO_NO_ARMAZEM',
              receivedAtWarehouseAt: arrivalNow,
              receivedBy: actor.name,
              warehouseInvoiceChecked: true,
              updatedAt: arrivalNow,
            })
            .where(eq(wmsPurchaseRequests.id, linkedPr.id));

          const prLines = await tx
            .select()
            .from(wmsPurchaseRequestLines)
            .where(eq(wmsPurchaseRequestLines.purchaseRequestId, linkedPr.id));
          for (const pl of prLines) {
            await tx
              .update(wmsPurchaseRequestLines)
              .set({ receivedQty: pl.approvedQty > 0 ? pl.approvedQty : pl.requestedQty })
              .where(eq(wmsPurchaseRequestLines.id, pl.id));
          }

          await tx.insert(wmsNotifications).values({
            title: `Produto Chegou ao Armazém — ${linkedPr.prNumber}`,
            message: `Armazém (${actor.name}) concluiu a conferência da recepção ${receipt.receiptNumber} (Factura ${linkedPr.invoiceNumber}). Material pronto para ${linkedPr.department} (${linkedPr.requesterName})${
              linkedPr.workOrderId ? ` · OT ${linkedPr.workOrderId}` : ''
            }.`,
            severity: 'SUCCESS',
            targetDepartmentsJson: JSON.stringify([linkedPr.department, 'COMERCIAL', 'ARMAZEM']),
            entityType: 'PURCHASE_REQUEST',
            entityId: String(linkedPr.id),
            referenceCode: linkedPr.prNumber,
            createdBy: actor.name,
          });
        }
      }

      return {
        line: updatedLine,
        shelfLife: shelfEval,
        putawayTask: createdPutaway,
        discrepancyQtyBase,
      };
    });

    res.json(result);
  } catch (error) {
    handleStage3Error(res, error, 'Não foi possível confirmar a conferência da linha.', 400);
  }
});

/* ============================================================================
   4. EXECUTAR PUTAWAY DIRIGIDO (COM VERIFICAÇÃO POKA-YOKE + SEGREGAÇÃO)
   ============================================================================ */
wmsInboundRouter.post('/putaway/:taskId/complete', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const taskId = Number(req.params.taskId);
    const { targetLocationId, checkDigit, overrideReason = '' } = req.body ?? {};

    if (!Number.isInteger(taskId) || taskId <= 0) {
      res.status(400).json({ error: 'Tarefa de putaway inválida.' });
      return;
    }

    const completed = await db.transaction(async (tx) => {
      const [task] = await tx.select().from(wmsPutawayTasks).where(eq(wmsPutawayTasks.id, taskId));
      if (!task) throw new Error('Tarefa de putaway não encontrada.');
      if (task.status === 'CONCLUIDA') throw new Error('Esta tarefa de putaway já foi concluída.');

      const destId = Number(targetLocationId) || task.suggestedLocationId;
      if (!destId) throw new Error('Seleccione uma localização de destino válida.');

      const isOverride = task.suggestedLocationId !== null && destId !== task.suggestedLocationId;
      if (isOverride && !String(overrideReason).trim()) {
        throw new Error('Justificativa obrigatória ao alterar a localização sugerida pelo WMS.');
      }

      const [targetLoc] = await tx.select().from(wmsLocations).where(eq(wmsLocations.id, destId));
      const [fromLoc] = await tx
        .select()
        .from(wmsLocations)
        .where(eq(wmsLocations.id, task.fromLocationId));
      const [lpn] = await tx.select().from(wmsLpns).where(eq(wmsLpns.id, task.lpnId));
      const [product] = await tx.select().from(wmsProducts).where(eq(wmsProducts.id, task.productId));

      if (!targetLoc || !lpn || !product) {
        throw new Error('Entidades da tarefa de putaway não encontradas.');
      }

      // Poka-Yoke obrigatório
      if (!checkDigit || String(checkDigit).trim() !== targetLoc.checkDigit) {
        throw new Error(
          `Dígito de verificação Poka-Yoke inválido para ${targetLoc.code}. Confirme a etiqueta física (Check-Digit).`
        );
      }

      const [targetZone] = await tx
        .select()
        .from(wmsZones)
        .where(eq(wmsZones.id, targetLoc.zoneId));
      const [classes, rules, targetBalances, allProducts] = await Promise.all([
        tx.select().from(wmsCompatibilityClasses),
        tx.select().from(wmsCompatibilityRules),
        tx.select().from(wmsInventoryBalances).where(eq(wmsInventoryBalances.locationId, destId)),
        tx.select().from(wmsProducts),
      ]);

      const prodMap = new Map(allProducts.map((p) => [p.id, p]));
      const activeTarget = targetBalances.filter((b) => b.physicalQty > 0);
      const existingProductsInTarget = activeTarget
        .map((b) => prodMap.get(b.productId))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .map((p) => ({
          productId: p.id,
          sku: p.sku,
          name: p.name,
          compatibilityClassCode: p.compatibilityClassCode,
        }));

      // Validar estritamente compatibilidade física, Hazmat, capacidade e estado de stock
      const check = validateProductInLocation({
        product: {
          ...product,
          allowedStructureTypes: parseStringArray(product.allowedStructureTypesJson),
        },
        qtyBase: task.quantityBase,
        stockStatus: task.stockStatus,
        location: targetLoc,
        zone: targetZone,
        existingProductsInLocation: existingProductsInTarget,
        existingStatusesInLocation: activeTarget.map((b) => b.stockStatus),
        compatibilityClasses: classes,
        rules: rules.map((r) => ({
          classACode: r.classACode,
          classBCode: r.classBCode,
          rule: r.rule as CompatibilityRuleType,
          reason: r.reason,
        })),
      });

      if (!check.allowed) {
        throw new Error(check.violations.join(' | '));
      }

      const movedWeight = Number((task.quantityBase * product.unitWeightKg).toFixed(3));
      const movedVolume = Number((task.quantityBase * product.volumeM3).toFixed(5));

      // Decrementar Doca de Origem
      if (fromLoc) {
        await tx
          .update(wmsLocations)
          .set({
            currentWeightKg: Math.max(0, Number((fromLoc.currentWeightKg - movedWeight).toFixed(3))),
            currentVolumeM3: Math.max(0, Number((fromLoc.currentVolumeM3 - movedVolume).toFixed(5))),
            currentUnits: Math.max(0, Number((fromLoc.currentUnits - task.quantityBase).toFixed(3))),
          })
          .where(eq(wmsLocations.id, fromLoc.id));
      }

      // Incrementar Localização de Destino
      await tx
        .update(wmsLocations)
        .set({
          currentWeightKg: Number((targetLoc.currentWeightKg + movedWeight).toFixed(3)),
          currentVolumeM3: Number((targetLoc.currentVolumeM3 + movedVolume).toFixed(5)),
          currentUnits: Number((targetLoc.currentUnits + task.quantityBase).toFixed(3)),
        })
        .where(eq(wmsLocations.id, targetLoc.id));

      // Mover LPN e Saldos
      await tx
        .update(wmsLpns)
        .set({
          locationId: targetLoc.id,
          status: task.stockStatus === 'DISPONIVEL' ? 'ARMAZENADO' : 'BLOQUEADO',
          updatedAt: new Date(),
        })
        .where(eq(wmsLpns.id, lpn.id));

      await tx
        .update(wmsInventoryBalances)
        .set({
          locationId: targetLoc.id,
          updatedAt: new Date(),
        })
        .where(eq(wmsInventoryBalances.lpnId, lpn.id));

      // Registar Ledger Imutável (PUTAWAY)
      await tx.insert(wmsInventoryTransactions).values({
        transactionNumber: buildCode('TX-PUT'),
        txType: 'PUTAWAY',
        productId: product.id,
        warehouseId: targetLoc.warehouseId,
        fromLocationId: task.fromLocationId,
        toLocationId: targetLoc.id,
        lpnId: lpn.id,
        lotId: task.lotId,
        documentRef: task.taskNumber,
        beforeQty: task.quantityBase,
        deltaQty: 0,
        afterQty: task.quantityBase,
        uomCode: task.uomCode,
        qtyInUom: task.quantityBase,
        unitCostAoa: product.averageUnitCostAoa,
        totalCostAoa: Math.round(task.quantityBase * product.averageUnitCostAoa),
        stockStatus: task.stockStatus,
        actorUid: actor.uid,
        actorName: actor.name,
        notes: isOverride
          ? `Putaway concluído em ${targetLoc.code} (Override: ${overrideReason})`
          : `Putaway dirigido concluído na posição sugerida ${targetLoc.code} (CD-${targetLoc.checkDigit})`,
      });

      const [updatedTask] = await tx
        .update(wmsPutawayTasks)
        .set({
          actualLocationId: targetLoc.id,
          overrideReason: isOverride ? String(overrideReason).trim() : '',
          status: 'CONCLUIDA',
          completedBy: actor.name,
          completedAt: new Date(),
        })
        .where(eq(wmsPutawayTasks.id, task.id))
        .returning();

      await tx.insert(wmsDomainEvents).values({
        eventType: 'PUTAWAY_COMPLETED',
        aggregateType: 'PUTAWAY',
        aggregateId: task.taskNumber,
        payloadJson: JSON.stringify({
          taskNumber: task.taskNumber,
          lpnCode: lpn.code,
          actualLocationCode: targetLoc.code,
          isOverride,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'DISPATCHED',
        processedAt: new Date(),
      });

      return updatedTask;
    });

    res.json({ task: completed });
  } catch (error) {
    handleStage3Error(res, error, 'Putaway bloqueado pelas regras de validação WMS.', 400);
  }
});

/* ============================================================================
   5. TRANSIÇÃO DE ESTADOS DE STOCK (11 ESTADOS OFICIAIS — BLOQUEAR / LIBERTAR)
   ============================================================================ */
wmsInboundRouter.post('/stock/status', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const { balanceId, newStatus, reason = '' } = req.body ?? {};
    const balId = Number(balanceId);
    const targetStatus = String(newStatus || '').toUpperCase();

    if (
      !Number.isInteger(balId) ||
      balId <= 0 ||
      !(WMS_STOCK_STATUSES as readonly string[]).includes(targetStatus)
    ) {
      res.status(400).json({ error: 'Saldo ou estado de stock inválido.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [bal] = await tx
        .select()
        .from(wmsInventoryBalances)
        .where(eq(wmsInventoryBalances.id, balId));
      if (!bal) throw new Error('Saldo de inventário não encontrado.');
      if (bal.stockStatus === targetStatus) {
        throw new Error(`Este saldo já se encontra no estado ${targetStatus}.`);
      }

      const prevStatus = bal.stockStatus;

      const [nextBal] = await tx
        .update(wmsInventoryBalances)
        .set({
          stockStatus: targetStatus,
          updatedAt: new Date(),
        })
        .where(eq(wmsInventoryBalances.id, bal.id))
        .returning();

      if (bal.lpnId) {
        await tx
          .update(wmsLpnContents)
          .set({ stockStatus: targetStatus, updatedAt: new Date() })
          .where(and(eq(wmsLpnContents.lpnId, bal.lpnId), eq(wmsLpnContents.productId, bal.productId)));
      }

      if (bal.lotId) {
        const lotQuality =
          targetStatus === 'DISPONIVEL'
            ? 'APROVADO'
            : ['QUARENTENA', 'INSPECCAO', 'BLOQUEADO', 'EXPIRADO', 'REJEITADO'].includes(targetStatus)
            ? targetStatus
            : 'BLOQUEADO';
        await tx.update(wmsLots).set({ qualityStatus: lotQuality }).where(eq(wmsLots.id, bal.lotId));
      }

      const isRelease = targetStatus === 'DISPONIVEL';
      await tx.insert(wmsInventoryTransactions).values({
        transactionNumber: buildCode(isRelease ? 'TX-LIB' : 'TX-BLK'),
        txType: isRelease ? 'LIBERTACAO' : 'BLOQUEIO',
        productId: bal.productId,
        warehouseId: bal.warehouseId,
        fromLocationId: bal.locationId,
        toLocationId: bal.locationId,
        lpnId: bal.lpnId,
        lotId: bal.lotId,
        costCenterId: bal.costCenterId,
        documentRef: `BAL-${bal.id}`,
        beforeQty: bal.physicalQty,
        deltaQty: 0,
        afterQty: bal.physicalQty,
        uomCode: 'BASE',
        qtyInUom: bal.physicalQty,
        unitCostAoa: bal.unitCostAoa,
        totalCostAoa: Math.round(bal.physicalQty * bal.unitCostAoa),
        stockStatus: targetStatus,
        actorUid: actor.uid,
        actorName: actor.name,
        notes: `Alteração de estado ${prevStatus} → ${targetStatus}${reason ? ` (${reason})` : ''}`,
      });

      await tx.insert(wmsDomainEvents).values({
        eventType: isRelease ? 'STOCK_RELEASED' : 'STOCK_BLOCKED',
        aggregateType: 'INVENTORY_BALANCE',
        aggregateId: String(bal.id),
        payloadJson: JSON.stringify({
          balanceId: bal.id,
          productId: bal.productId,
          previousStatus: prevStatus,
          newStatus: targetStatus,
          reason,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'DISPATCHED',
        processedAt: new Date(),
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'INVENTORY_BALANCE',
        entityId: String(bal.id),
        action: 'STATUS_CHANGE',
        previousStateJson: JSON.stringify({ stockStatus: prevStatus }),
        newStateJson: JSON.stringify({ stockStatus: targetStatus }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: String(reason || 'Controlo de qualidade / estado de stock'),
      });

      return nextBal;
    });

    res.json({ balance: updated });
  } catch (error) {
    handleStage3Error(res, error, 'Não foi possível alterar o estado do stock.', 400);
  }
});

/* ============================================================================
   6. REPOSIÇÃO PREVENTIVA (PULMÃO -> PICKING)
   ============================================================================ */
wmsInboundRouter.post('/replenishment/scan', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);

    const createdTasks = await db.transaction(async (tx) => {
      const [products, locations, balances, lots, existingTasks] = await Promise.all([
        tx.select().from(wmsProducts),
        tx.select().from(wmsLocations),
        tx.select().from(wmsInventoryBalances),
        tx.select().from(wmsLots),
        tx
          .select()
          .from(wmsReplenishmentTasks)
          .where(eq(wmsReplenishmentTasks.status, 'PENDENTE')),
      ]);

      const lotMap = new Map(lots.map((l) => [l.id, l]));
      const pendingProdIds = new Set(existingTasks.map((t) => t.productId));

      const recommendations = detectReplenishmentNeeds({
        products,
        locations,
        balances: balances.map((b) => {
          const lot = b.lotId ? lotMap.get(b.lotId) : null;
          return {
            ...b,
            expiryDate: lot?.expiryDate ?? null,
            receivedAtIso: (lot?.receivedAt ?? b.updatedAt).toISOString(),
          };
        }),
        existingPendingProductIds: pendingProdIds,
      });

      const inserted: Array<typeof wmsReplenishmentTasks.$inferSelect> = [];
      for (const rec of recommendations) {
        const [task] = await tx
          .insert(wmsReplenishmentTasks)
          .values({
            taskNumber: buildCode('REP'),
            productId: rec.productId,
            lotId: rec.lotId,
            fromLocationId: rec.fromLocationId,
            toLocationId: rec.toLocationId,
            quantityBase: rec.quantityBase,
            triggerReason: 'MIN_PICKING',
            priority: rec.priority,
            status: 'PENDENTE',
          })
          .returning();

        inserted.push(task);

        await tx.insert(wmsDomainEvents).values({
          eventType: 'REPLENISHMENT_TRIGGERED',
          aggregateType: 'REPLENISHMENT',
          aggregateId: task.taskNumber,
          payloadJson: JSON.stringify({
            sku: rec.sku,
            currentPickingQty: rec.currentPickingQty,
            minPickingQty: rec.minPickingQty,
            transferQty: rec.quantityBase,
            priority: rec.priority,
          }),
          actorUid: actor.uid,
          actorName: actor.name,
          outboxStatus: 'DISPATCHED',
          processedAt: new Date(),
        });
      }

      return inserted;
    });

    res.json({ createdCount: createdTasks.length, tasks: createdTasks });
  } catch (error) {
    handleStage3Error(res, error, 'Não foi possível executar a varredura de reposição.');
  }
});

wmsInboundRouter.post('/replenishment/:taskId/complete', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const taskId = Number(req.params.taskId);
    const { checkDigit } = req.body ?? {};

    if (!Number.isInteger(taskId) || taskId <= 0) {
      res.status(400).json({ error: 'Tarefa de reposição inválida.' });
      return;
    }

    const done = await db.transaction(async (tx) => {
      const [task] = await tx
        .select()
        .from(wmsReplenishmentTasks)
        .where(eq(wmsReplenishmentTasks.id, taskId));
      if (!task) throw new Error('Tarefa de reposição não encontrada.');
      if (task.status === 'CONCLUIDA') throw new Error('Tarefa de reposição já foi concluída.');

      const [fromLoc] = await tx
        .select()
        .from(wmsLocations)
        .where(eq(wmsLocations.id, task.fromLocationId));
      const [toLoc] = await tx
        .select()
        .from(wmsLocations)
        .where(eq(wmsLocations.id, task.toLocationId));
      const [product] = await tx.select().from(wmsProducts).where(eq(wmsProducts.id, task.productId));

      if (!fromLoc || !toLoc || !product) throw new Error('Dados da tarefa de reposição incompletos.');

      if (!checkDigit || String(checkDigit).trim() !== toLoc.checkDigit) {
        throw new Error(
          `Dígito de verificação Poka-Yoke inválido para a posição de picking ${toLoc.code}.`
        );
      }

      // Procurar saldo disponível na origem (Pulmão)
      const sourceBalances = await tx
        .select()
        .from(wmsInventoryBalances)
        .where(
          and(
            eq(wmsInventoryBalances.productId, product.id),
            eq(wmsInventoryBalances.locationId, fromLoc.id),
            eq(wmsInventoryBalances.stockStatus, 'DISPONIVEL')
          )
        );

      const srcBal = sourceBalances.find((b) => b.physicalQty - b.reservedQty >= task.quantityBase);
      if (!srcBal) {
        throw new Error('Stock disponível insuficiente na posição de pulmão para concluir a reposição.');
      }

      // Decrementar Pulmão
      await tx
        .update(wmsInventoryBalances)
        .set({
          physicalQty: Number((srcBal.physicalQty - task.quantityBase).toFixed(4)),
          updatedAt: new Date(),
        })
        .where(eq(wmsInventoryBalances.id, srcBal.id));

      // Incrementar ou criar saldo no Picking
      const destBalances = await tx
        .select()
        .from(wmsInventoryBalances)
        .where(
          and(
            eq(wmsInventoryBalances.productId, product.id),
            eq(wmsInventoryBalances.locationId, toLoc.id),
            eq(wmsInventoryBalances.stockStatus, 'DISPONIVEL')
          )
        );

      if (destBalances[0]) {
        await tx
          .update(wmsInventoryBalances)
          .set({
            physicalQty: Number((destBalances[0].physicalQty + task.quantityBase).toFixed(4)),
            updatedAt: new Date(),
          })
          .where(eq(wmsInventoryBalances.id, destBalances[0].id));
      } else {
        await tx.insert(wmsInventoryBalances).values({
          productId: product.id,
          warehouseId: toLoc.warehouseId,
          locationId: toLoc.id,
          lotId: task.lotId,
          costCenterId: srcBal.costCenterId,
          stockStatus: 'DISPONIVEL',
          physicalQty: task.quantityBase,
          reservedQty: 0,
          unitCostAoa: srcBal.unitCostAoa,
        });
      }

      const w = Number((task.quantityBase * product.unitWeightKg).toFixed(3));
      const v = Number((task.quantityBase * product.volumeM3).toFixed(5));

      await tx
        .update(wmsLocations)
        .set({
          currentWeightKg: Math.max(0, Number((fromLoc.currentWeightKg - w).toFixed(3))),
          currentVolumeM3: Math.max(0, Number((fromLoc.currentVolumeM3 - v).toFixed(5))),
          currentUnits: Math.max(0, Number((fromLoc.currentUnits - task.quantityBase).toFixed(3))),
        })
        .where(eq(wmsLocations.id, fromLoc.id));

      await tx
        .update(wmsLocations)
        .set({
          currentWeightKg: Number((toLoc.currentWeightKg + w).toFixed(3)),
          currentVolumeM3: Number((toLoc.currentVolumeM3 + v).toFixed(5)),
          currentUnits: Number((toLoc.currentUnits + task.quantityBase).toFixed(3)),
        })
        .where(eq(wmsLocations.id, toLoc.id));

      await tx.insert(wmsInventoryTransactions).values({
        transactionNumber: buildCode('TX-REP'),
        txType: 'MOVIMENTO',
        productId: product.id,
        warehouseId: toLoc.warehouseId,
        fromLocationId: fromLoc.id,
        toLocationId: toLoc.id,
        lotId: task.lotId,
        costCenterId: srcBal.costCenterId,
        documentRef: task.taskNumber,
        beforeQty: srcBal.physicalQty,
        deltaQty: 0,
        afterQty: srcBal.physicalQty - task.quantityBase,
        uomCode: product.baseUom,
        qtyInUom: task.quantityBase,
        unitCostAoa: srcBal.unitCostAoa,
        totalCostAoa: Math.round(task.quantityBase * srcBal.unitCostAoa),
        stockStatus: 'DISPONIVEL',
        actorUid: actor.uid,
        actorName: actor.name,
        notes: `Reposição preventiva Pulmão (${fromLoc.code}) → Picking (${toLoc.code})`,
      });

      const [updatedTask] = await tx
        .update(wmsReplenishmentTasks)
        .set({
          status: 'CONCLUIDA',
          completedBy: actor.name,
          completedAt: new Date(),
        })
        .where(eq(wmsReplenishmentTasks.id, task.id))
        .returning();

      await tx.insert(wmsDomainEvents).values({
        eventType: 'STOCK_MOVED',
        aggregateType: 'REPLENISHMENT',
        aggregateId: task.taskNumber,
        payloadJson: JSON.stringify({
          sku: product.sku,
          fromLocationCode: fromLoc.code,
          toLocationCode: toLoc.code,
          quantityBase: task.quantityBase,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'DISPATCHED',
        processedAt: new Date(),
      });

      return updatedTask;
    });

    res.json({ task: done });
  } catch (error) {
    handleStage3Error(res, error, 'Não foi possível concluir a reposição.', 400);
  }
});

/* ============================================================================
   7. CONTAGEM CÍCLICA & AJUSTE AUDITADO DE INVENTÁRIO
   ============================================================================ */
wmsInboundRouter.post('/cycle-counts/:id/resolve', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const id = Number(req.params.id);
    const { countedQtyBase, notes = '' } = req.body ?? {};
    const counted = Number(countedQtyBase);

    if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(counted) || counted < 0) {
      res.status(400).json({ error: 'Quantidade contada válida é obrigatória.' });
      return;
    }

    const resolved = await db.transaction(async (tx) => {
      const [cc] = await tx.select().from(wmsCycleCounts).where(eq(wmsCycleCounts.id, id));
      if (!cc) throw new Error('Contagem cíclica não encontrada.');
      if (cc.status === 'AJUSTADO') throw new Error('Esta contagem cíclica já foi encerrada.');

      const variance = Number((counted - cc.systemQtyBase).toFixed(4));
      const [product] = await tx.select().from(wmsProducts).where(eq(wmsProducts.id, cc.productId));
      const [loc] = await tx.select().from(wmsLocations).where(eq(wmsLocations.id, cc.locationId));

      if (variance !== 0 && product && loc) {
        const bals = await tx
          .select()
          .from(wmsInventoryBalances)
          .where(
            and(
              eq(wmsInventoryBalances.productId, cc.productId),
              eq(wmsInventoryBalances.locationId, cc.locationId)
            )
          );

        if (bals[0]) {
          await tx
            .update(wmsInventoryBalances)
            .set({
              physicalQty: Math.max(0, Number((bals[0].physicalQty + variance).toFixed(4))),
              updatedAt: new Date(),
            })
            .where(eq(wmsInventoryBalances.id, bals[0].id));
        }

        await tx.insert(wmsInventoryTransactions).values({
          transactionNumber: buildCode('TX-AJU'),
          txType: 'AJUSTE',
          productId: product.id,
          warehouseId: loc.warehouseId,
          toLocationId: loc.id,
          documentRef: cc.countNumber,
          beforeQty: cc.systemQtyBase,
          deltaQty: variance,
          afterQty: counted,
          uomCode: product.baseUom,
          qtyInUom: Math.abs(variance),
          unitCostAoa: product.averageUnitCostAoa,
          totalCostAoa: Math.round(Math.abs(variance) * product.averageUnitCostAoa),
          stockStatus: 'DISPONIVEL',
          actorUid: actor.uid,
          actorName: actor.name,
          notes: `Ajuste de contagem cíclica ${cc.countNumber}${notes ? `: ${notes}` : ''}`,
        });
      }

      const [updatedCc] = await tx
        .update(wmsCycleCounts)
        .set({
          countedQtyBase: counted,
          varianceQtyBase: variance,
          status: 'AJUSTADO',
          countedBy: actor.name,
          notes: String(notes || cc.notes).trim(),
          completedAt: new Date(),
        })
        .where(eq(wmsCycleCounts.id, cc.id))
        .returning();

      await tx.insert(wmsAuditLogs).values({
        entityType: 'CYCLE_COUNT',
        entityId: cc.countNumber,
        action: 'RESOLVE',
        previousStateJson: JSON.stringify({ systemQtyBase: cc.systemQtyBase }),
        newStateJson: JSON.stringify({ countedQtyBase: counted, varianceQtyBase: variance }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: String(notes || 'Apuramento de contagem cíclica'),
      });

      return updatedCc;
    });

    res.json({ cycleCount: resolved });
  } catch (error) {
    handleStage3Error(res, error, 'Não foi possível concluir a contagem cíclica.', 400);
  }
});
