import { Router, type Response } from 'express';
import { count, desc, eq } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../db/index.ts';
import {
  wmsWarehouses,
  wmsZones,
  wmsCompatibilityClasses,
  wmsCompatibilityRules,
  wmsLocations,
  wmsCategories,
  wmsCostCenters,
  wmsSuppliers,
  wmsProducts,
  wmsProductUoms,
  wmsLpns,
  wmsLpnContents,
  wmsInventoryBalances,
  wmsInventoryTransactions,
  wmsDomainEvents,
  wmsAuditLogs,
  wmsReceipts,
  wmsReceiptLines,
  wmsPutawayTasks,
  wmsRequisitions,
  wmsRequisitionLines,
  wmsPurchaseRequests,
  wmsPurchaseRequestLines,
  wmsNotifications,
} from '../db/schema.ts';
import { getOrCreateUser } from '../db/users.ts';
import { ensureWmsSeeded } from '../db/wmsSeed.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { toBaseUnit } from '../services/wms/uomConverter.ts';
import { rankPutawayLocations } from '../services/wms/inboundEngine.ts';
import type { CompatibilityRuleType } from '../services/wms/compatibilityEngine.ts';

export const wmsProcurementRouter = Router();

let procurementSeedInFlight: Promise<void> | null = null;

async function resolveActor(req: AuthRequest) {
  const uid = req.user?.uid ?? '';
  const email = req.user?.email ?? `${uid}@nexxus.ao`;
  const displayName = req.user?.name || email.split('@')[0] || 'Operador NEXXUS';
  const dbUser = await getOrCreateUser(uid, email, displayName);
  return {
    uid: dbUser.uid,
    email: dbUser.email,
    name: dbUser.displayName || displayName,
    role: dbUser.wmsRole,
  };
}

function buildCode(prefix: string): string {
  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(2, 14);
  const rand = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${stamp}-${rand}`;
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

function handleProcurementError(res: Response, error: unknown, fallbackMsg: string, status = 500) {
  console.error(`[WMS Procurement API Error] ${fallbackMsg}:`, error);
  if (error instanceof Error && (status === 400 || status === 409)) {
    res.status(status).json({ error: error.message });
    return;
  }
  res.status(status).json({ error: fallbackMsg });
}

/**
 * Seed preguiçoso e idempotente de 3 Pedidos de Compra realistas em diferentes fases do ciclo
 * para demonstração imediata do acompanhamento visual (Oficina VOR, RH em Análise, Frota Paga a chegar ao Armazém).
 */
async function ensureProcurementSeeded(actorUid: string, actorName: string): Promise<void> {
  if (!isDatabaseConfigured) return;
  if (procurementSeedInFlight) return procurementSeedInFlight;

  procurementSeedInFlight = (async () => {
    try {
      const existing = await db.select({ total: count() }).from(wmsPurchaseRequests);
      if ((existing[0]?.total ?? 0) > 0) return;

      await db.transaction(async (tx) => {
        const recheck = await tx.select({ total: count() }).from(wmsPurchaseRequests);
        if ((recheck[0]?.total ?? 0) > 0) return;

        const [warehouse] = await tx.select().from(wmsWarehouses).limit(1);
        if (!warehouse) return;

        const [products, costCenters, suppliers] = await Promise.all([
          tx.select().from(wmsProducts),
          tx.select().from(wmsCostCenters),
          tx.select().from(wmsSuppliers),
        ]);

        const prodBySku = new Map(products.map((p) => [p.sku, p]));
        const ccByCode = new Map(costCenters.map((c) => [c.code, c]));
        const supByCode = new Map(suppliers.map((s) => [s.code, s]));

        const filtro = prodBySku.get('MEC-FLT-RACOR-90');
        const rolamento = prodBySku.get('MEC-ROL-SKF-33215');
        const papel = prodBySku.get('ESC-PAPEL-A4-80G');
        const toner = prodBySku.get('ESC-TONER-HP58X');
        const pneu = prodBySku.get('MEC-PNEU-315-80R225');
        const autoSueco = supByCode.get('FORN-AUTOSUECO') || suppliers[0];
        const papelaria = supByCode.get('FORN-MULTIPAPEL') || suppliers[0];

        // 1. Oficina / CMMS — SOLICITADO (VOR Urgente, pronto para o Comercial aprovar e pagar)
        if (filtro && rolamento) {
          const total1 = 20 * filtro.averageUnitCostAoa + 4 * rolamento.averageUnitCostAoa;
          const [pr1] = await tx
            .insert(wmsPurchaseRequests)
            .values({
              prNumber: 'REQ-COMP-2026-0001',
              department: 'OFICINA',
              costCenterId: ccByCode.get('CC-FROTA-42-TX-89')?.id ?? null,
              priority: 'VOR_URGENTE',
              workOrderId: 'OT-CMMS-2026-108',
              vehiclePlate: '42-TX-89',
              requesterName: 'Carlos Pires (Chefe de Oficina)',
              requesterUid: actorUid,
              justification: 'Reposição urgente para revisão de emergência do tractor Volvo FH540 parado na Baía 2.',
              status: 'SOLICITADO',
              estimatedTotalAoa: total1,
            })
            .returning();

          await tx.insert(wmsPurchaseRequestLines).values([
            {
              purchaseRequestId: pr1.id,
              productId: filtro.id,
              skuSnapshot: filtro.sku,
              itemDescription: filtro.name,
              uomCode: 'UN',
              requestedQty: 20,
              approvedQty: 20,
              unitPriceAoa: filtro.averageUnitCostAoa,
              lineTotalAoa: 20 * filtro.averageUnitCostAoa,
            },
            {
              purchaseRequestId: pr1.id,
              productId: rolamento.id,
              skuSnapshot: rolamento.sku,
              itemDescription: rolamento.name,
              uomCode: 'UN',
              requestedQty: 4,
              approvedQty: 4,
              unitPriceAoa: rolamento.averageUnitCostAoa,
              lineTotalAoa: 4 * rolamento.averageUnitCostAoa,
            },
          ]);

          await tx.insert(wmsNotifications).values({
            title: 'Novo Pedido de Compra VOR — Oficina',
            message: `Oficina submeteu ${pr1.prNumber} (OT-CMMS-2026-108 · Viatura 42-TX-89) aguardando aprovação e pagamento pelo Comercial.`,
            severity: 'URGENT',
            targetDepartmentsJson: JSON.stringify(['COMERCIAL', 'OFICINA']),
            entityType: 'PURCHASE_REQUEST',
            entityId: String(pr1.id),
            referenceCode: pr1.prNumber,
            createdBy: 'Carlos Pires (Chefe de Oficina)',
          });
        }

        // 2. Recursos Humanos — EM_ANALISE_COMERCIAL
        if (papel && toner && papelaria) {
          const total2 = 25000 * papel.averageUnitCostAoa + 4 * toner.averageUnitCostAoa;
          const [pr2] = await tx
            .insert(wmsPurchaseRequests)
            .values({
              prNumber: 'REQ-COMP-2026-0002',
              department: 'RH',
              costCenterId: ccByCode.get('CC-RH')?.id ?? null,
              priority: 'NORMAL',
              requesterName: 'Helena Tavares (Recursos Humanos)',
              requesterUid: actorUid,
              justification: 'Consumíveis administrativos e toners para processos de admissão e dossiers de motoristas.',
              status: 'EM_ANALISE_COMERCIAL',
              supplierId: papelaria.id,
              supplierName: papelaria.name,
              estimatedTotalAoa: total2,
              commercialNotes: 'Cotação validada com fornecedor credenciado; pronto para emissão de pagamento.',
            })
            .returning();

          await tx.insert(wmsPurchaseRequestLines).values([
            {
              purchaseRequestId: pr2.id,
              productId: papel.id,
              skuSnapshot: papel.sku,
              itemDescription: papel.name,
              uomCode: 'CAIXA',
              requestedQty: 5,
              approvedQty: 5,
              unitPriceAoa: 5000 * papel.averageUnitCostAoa,
              lineTotalAoa: 25000 * papel.averageUnitCostAoa,
            },
            {
              purchaseRequestId: pr2.id,
              productId: toner.id,
              skuSnapshot: toner.sku,
              itemDescription: toner.name,
              uomCode: 'UN',
              requestedQty: 4,
              approvedQty: 4,
              unitPriceAoa: toner.averageUnitCostAoa,
              lineTotalAoa: 4 * toner.averageUnitCostAoa,
            },
          ]);
        }

        // 3. Frota — AGUARDANDO_CHEGADA (Já pago pelo Comercial com Factura + Ordem criada no Armazém!)
        if (pneu && autoSueco) {
          const total3 = 4 * pneu.averageUnitCostAoa;
          const [linkedReceipt] = await tx
            .insert(wmsReceipts)
            .values({
              receiptNumber: 'REC-COMP-2026-0003',
              poNumber: 'REQ-COMP-2026-0003',
              invoiceNumber: 'FT-AS-2026/1142',
              supplierId: autoSueco.id,
              warehouseId: warehouse.id,
              costCenterId: ccByCode.get('CC-FROTA-78-ZM-12')?.id ?? null,
              blindReceiving: true,
              status: 'AGUARDANDO',
              expectedTotalAoa: total3,
              notes: 'Encomenda paga pelo Comercial para Frota (Viatura 78-ZM-12) — conferir Factura FT-AS-2026/1142 na chegada.',
            })
            .returning();

          await tx.insert(wmsReceiptLines).values({
            receiptId: linkedReceipt.id,
            productId: pneu.id,
            uomCode: 'UN',
            expectedQtyInUom: 4,
            expectedQtyBase: 4,
            unitCostAoa: pneu.averageUnitCostAoa,
            status: 'PENDENTE',
          });

          const [pr3] = await tx
            .insert(wmsPurchaseRequests)
            .values({
              prNumber: 'REQ-COMP-2026-0003',
              department: 'FROTA',
              costCenterId: ccByCode.get('CC-FROTA-78-ZM-12')?.id ?? null,
              priority: 'ALTA',
              vehiclePlate: '78-ZM-12',
              requesterName: 'Direcção de Frota',
              requesterUid: actorUid,
              justification: 'Substituição preventiva de 4 pneus direcionais/tração 315/80R22.5 para corredor Luanda–Lobito.',
              status: 'AGUARDANDO_CHEGADA',
              supplierId: autoSueco.id,
              supplierName: autoSueco.name,
              invoiceNumber: 'FT-AS-2026/1142',
              invoiceDate: new Date().toISOString().slice(0, 10),
              paymentMethod: 'TRANSFERENCIA_BANCARIA',
              paymentReference: 'TRF-BAI-2026-8891',
              estimatedTotalAoa: total3,
              paidAmountAoa: total3,
              paidAt: new Date(),
              paidBy: actorName,
              commercialNotes: 'Pago via BAI e despachado para recepção no Armazém com Factura FT-AS-2026/1142.',
              linkedReceiptId: linkedReceipt.id,
              sentToWarehouseAt: new Date(),
            })
            .returning();

          await tx.insert(wmsPurchaseRequestLines).values({
            purchaseRequestId: pr3.id,
            productId: pneu.id,
            skuSnapshot: pneu.sku,
            itemDescription: pneu.name,
            uomCode: 'UN',
            requestedQty: 4,
            approvedQty: 4,
            unitPriceAoa: pneu.averageUnitCostAoa,
            lineTotalAoa: total3,
          });

          await tx.insert(wmsNotifications).values({
            title: 'Encomenda Paga a Caminho do Armazém',
            message: `Comercial pagou ${pr3.prNumber} (Factura FT-AS-2026/1142 · 4 Pneus para Frota 78-ZM-12) e enviou a requisição para entrada no Armazém.`,
            severity: 'INFO',
            targetDepartmentsJson: JSON.stringify(['ARMAZEM', 'FROTA', 'COMERCIAL']),
            entityType: 'PURCHASE_REQUEST',
            entityId: String(pr3.id),
            referenceCode: pr3.prNumber,
            createdBy: actorName,
          });
        }
      });
    } finally {
      procurementSeedInFlight = null;
    }
  })();

  return procurementSeedInFlight;
}

/* ============================================================================
   1. LISTAR TODOS OS PEDIDOS DE COMPRA + NOTIFICAÇÕES
   ============================================================================ */
wmsProcurementRouter.get('/requests', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    await ensureWmsSeeded(actor.uid, actor.name);
    await ensureProcurementSeeded(actor.uid, actor.name);

    const deptFilter = String(req.query.department || '').trim().toUpperCase();

    const [allReqs, allLines, allNotifications, receipts] = await Promise.all([
      db.select().from(wmsPurchaseRequests).orderBy(desc(wmsPurchaseRequests.id)),
      db.select().from(wmsPurchaseRequestLines).orderBy(wmsPurchaseRequestLines.id),
      db.select().from(wmsNotifications).orderBy(desc(wmsNotifications.id)).limit(60),
      db.select().from(wmsReceipts),
    ]);

    const linesByReq = new Map<number, typeof allLines>();
    for (const line of allLines) {
      const list = linesByReq.get(line.purchaseRequestId) ?? [];
      list.push(line);
      linesByReq.set(line.purchaseRequestId, list);
    }

    const receiptMap = new Map(receipts.map((r) => [r.id, r]));

    const filteredReqs = deptFilter && deptFilter !== 'TODOS'
      ? allReqs.filter((r) => r.department.toUpperCase() === deptFilter)
      : allReqs;

    const hydrated = filteredReqs.map((r) => {
      const linkedRec = r.linkedReceiptId ? receiptMap.get(r.linkedReceiptId) : null;
      return {
        ...r,
        linkedReceiptNumber: linkedRec?.receiptNumber ?? null,
        linkedReceiptStatus: linkedRec?.status ?? null,
        lines: linesByReq.get(r.id) ?? [],
      };
    });

    const notifications = allNotifications.map((n) => ({
      ...n,
      targetDepartments: parseStringArray(n.targetDepartmentsJson),
    }));

    res.json({
      requests: hydrated,
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
    });
  } catch (error) {
    handleProcurementError(res, error, 'Não foi possível carregar os pedidos de compra.');
  }
});

/* ============================================================================
   2. EMITIR NOVO PEDIDO DE COMPRA / REQUISIÇÃO (RH, FROTA, OFICINA, OPERAÇÕES, ARMAZÉM)
   ============================================================================ */
wmsProcurementRouter.post('/requests', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    await ensureWmsSeeded(actor.uid, actor.name);

    const {
      department,
      costCenterId,
      priority,
      workOrderId,
      vehiclePlate,
      requesterName,
      justification,
      lines,
    } = req.body ?? {};

    if (!Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'Adicione pelo menos um artigo ao pedido de compra.' });
      return;
    }

    const validDepts = ['OFICINA', 'FROTA', 'RH', 'OPERACOES', 'ARMAZEM', 'ADMINISTRACAO', 'GRAFICA'];
    const finalDept = validDepts.includes(String(department || '').toUpperCase())
      ? String(department).toUpperCase()
      : 'OFICINA';

    const validPriorities = ['VOR_URGENTE', 'ALTA', 'NORMAL', 'BAIXA'];
    const finalPriority = validPriorities.includes(String(priority || '').toUpperCase())
      ? String(priority).toUpperCase()
      : 'NORMAL';

    const created = await db.transaction(async (tx) => {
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
        productId: number | null;
        skuSnapshot: string;
        itemDescription: string;
        uomCode: string;
        requestedQty: number;
        approvedQty: number;
        unitPriceAoa: number;
        lineTotalAoa: number;
        notes: string;
      }> = [];

      let estimatedTotalAoa = 0;

      for (const rawLine of lines) {
        const qty = Number(rawLine.requestedQty ?? rawLine.qty);
        if (!Number.isFinite(qty) || qty <= 0) {
          throw new Error('Todas as linhas do pedido devem ter quantidade positiva.');
        }

        const prodId = rawLine.productId ? Number(rawLine.productId) : null;
        const prod = prodId ? prodMap.get(prodId) : undefined;
        const uomCode = String(rawLine.uomCode || prod?.baseUom || 'UN').trim().toUpperCase();
        const desc = String(rawLine.itemDescription || prod?.name || '').trim();
        if (!desc) {
          throw new Error('Informe a descrição do artigo ou seleccione um SKU do catálogo.');
        }

        let unitPrice = Number(rawLine.unitPriceAoa);
        if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
          if (prod) {
            const uomDefs = (uomsByProd.get(prod.id) ?? []).map((u) => ({
              uomCode: u.uomCode,
              uomName: u.uomName,
              factorToBase: u.factorToBase,
              allowsFractional: u.allowsFractional,
            }));
            const factor =
              uomCode === prod.baseUom
                ? 1
                : uomDefs.find((u) => u.uomCode.toUpperCase() === uomCode)?.factorToBase ?? 1;
            unitPrice = Number((prod.averageUnitCostAoa * factor).toFixed(2));
          } else {
            unitPrice = 0;
          }
        }

        const lineTotal = Number((qty * unitPrice).toFixed(2));
        estimatedTotalAoa += lineTotal;

        preparedLines.push({
          productId: prod?.id ?? null,
          skuSnapshot: prod?.sku ?? 'ITEM-LIVRE',
          itemDescription: desc,
          uomCode,
          requestedQty: qty,
          approvedQty: qty,
          unitPriceAoa: unitPrice,
          lineTotalAoa: lineTotal,
          notes: String(rawLine.notes || '').trim(),
        });
      }

      const [pr] = await tx
        .insert(wmsPurchaseRequests)
        .values({
          prNumber: buildCode('REQ-COMP'),
          department: finalDept,
          costCenterId: costCenterId ? Number(costCenterId) : null,
          priority: finalPriority,
          workOrderId: workOrderId ? String(workOrderId).trim() : null,
          vehiclePlate: vehiclePlate ? String(vehiclePlate).trim().toUpperCase() : null,
          requesterName: String(requesterName || actor.name).trim(),
          requesterUid: actor.uid,
          justification: String(justification || '').trim(),
          status: 'SOLICITADO',
          estimatedTotalAoa: Number(estimatedTotalAoa.toFixed(2)),
        })
        .returning();

      const insertedLines = await tx
        .insert(wmsPurchaseRequestLines)
        .values(
          preparedLines.map((l) => ({
            purchaseRequestId: pr.id,
            ...l,
          }))
        )
        .returning();

      await tx.insert(wmsNotifications).values({
        title:
          finalPriority === 'VOR_URGENTE'
            ? `Novo Pedido VOR URGENTE — ${finalDept}`
            : `Novo Pedido de Compra — ${finalDept}`,
        message: `${pr.requesterName} (${finalDept}) emitiu ${pr.prNumber} com ${insertedLines.length} item(ns)${
          pr.vehiclePlate ? ` para viatura ${pr.vehiclePlate}` : ''
        }${pr.workOrderId ? ` (${pr.workOrderId})` : ''}. Aguarda análise do Comercial.`,
        severity: finalPriority === 'VOR_URGENTE' ? 'URGENT' : 'INFO',
        targetDepartmentsJson: JSON.stringify(['COMERCIAL', finalDept]),
        entityType: 'PURCHASE_REQUEST',
        entityId: String(pr.id),
        referenceCode: pr.prNumber,
        createdBy: actor.name,
      });

      await tx.insert(wmsDomainEvents).values({
        eventType: 'PURCHASE_REQUEST_CREATED',
        aggregateType: 'PURCHASE_REQUEST',
        aggregateId: String(pr.id),
        payloadJson: JSON.stringify({
          prNumber: pr.prNumber,
          department: pr.department,
          priority: pr.priority,
          estimatedTotalAoa: pr.estimatedTotalAoa,
          linesCount: insertedLines.length,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'PENDING',
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'PURCHASE_REQUEST',
        entityId: String(pr.id),
        action: 'CREATE_PURCHASE_REQUEST',
        newStateJson: JSON.stringify({ prNumber: pr.prNumber, department: pr.department }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: pr.justification || `Pedido de compra ${pr.department}`,
      });

      return { ...pr, lines: insertedLines };
    });

    res.status(201).json({ request: created });
  } catch (error) {
    handleProcurementError(res, error, 'Não foi possível registar o pedido de compra.', 400);
  }
});

/* ============================================================================
   3. COMERCIAL: ANALISAR, COTAR & APROVAR PEDIDO DE COMPRA
   ============================================================================ */
wmsProcurementRouter.post('/requests/:id/review', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const id = Number(req.params.id);
    const { supplierId, supplierName, commercialNotes, lineUpdates } = req.body ?? {};

    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Identificador de pedido inválido.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [pr] = await tx
        .select()
        .from(wmsPurchaseRequests)
        .where(eq(wmsPurchaseRequests.id, id))
        .limit(1);

      if (!pr) throw new Error('Pedido de compra não encontrado.');
      if (['RECEBIDO_NO_ARMAZEM', 'ENTREGUE_AO_SOLICITANTE', 'REJEITADO'].includes(pr.status)) {
        throw new Error(`O pedido ${pr.prNumber} já se encontra em estado ${pr.status}.`);
      }

      let resolvedSupplierId = supplierId ? Number(supplierId) : pr.supplierId;
      let resolvedSupplierName = String(supplierName || pr.supplierName || '').trim();
      if (resolvedSupplierId) {
        const [sup] = await tx
          .select()
          .from(wmsSuppliers)
          .where(eq(wmsSuppliers.id, resolvedSupplierId))
          .limit(1);
        if (sup) resolvedSupplierName = sup.name;
      }

      const existingLines = await tx
        .select()
        .from(wmsPurchaseRequestLines)
        .where(eq(wmsPurchaseRequestLines.purchaseRequestId, pr.id));

      let newTotal = 0;
      const updatesMap = new Map<number, { approvedQty?: number; unitPriceAoa?: number }>();
      if (Array.isArray(lineUpdates)) {
        for (const u of lineUpdates) {
          if (u && Number.isInteger(Number(u.id))) {
            updatesMap.set(Number(u.id), {
              approvedQty: u.approvedQty !== undefined ? Number(u.approvedQty) : undefined,
              unitPriceAoa: u.unitPriceAoa !== undefined ? Number(u.unitPriceAoa) : undefined,
            });
          }
        }
      }

      for (const line of existingLines) {
        const upd = updatesMap.get(line.id);
        const appQty =
          upd?.approvedQty !== undefined && upd.approvedQty > 0
            ? upd.approvedQty
            : line.approvedQty || line.requestedQty;
        const price =
          upd?.unitPriceAoa !== undefined && upd.unitPriceAoa >= 0
            ? upd.unitPriceAoa
            : line.unitPriceAoa;
        const lineTotal = Number((appQty * price).toFixed(2));
        newTotal += lineTotal;

        await tx
          .update(wmsPurchaseRequestLines)
          .set({
            approvedQty: appQty,
            unitPriceAoa: price,
            lineTotalAoa: lineTotal,
          })
          .where(eq(wmsPurchaseRequestLines.id, line.id));
      }

      const [saved] = await tx
        .update(wmsPurchaseRequests)
        .set({
          status: 'EM_ANALISE_COMERCIAL',
          supplierId: resolvedSupplierId ?? null,
          supplierName: resolvedSupplierName,
          estimatedTotalAoa: Number(newTotal.toFixed(2)),
          commercialNotes:
            commercialNotes !== undefined ? String(commercialNotes).trim() : pr.commercialNotes,
          updatedAt: new Date(),
        })
        .where(eq(wmsPurchaseRequests.id, pr.id))
        .returning();

      await tx.insert(wmsNotifications).values({
        title: `Pedido em Processamento Comercial — ${saved.prNumber}`,
        message: `Comercial (${actor.name}) validou fornecedor ${resolvedSupplierName || 'seleccionado'} para ${saved.prNumber} (${saved.department}). A aguardar factura e pagamento.`,
        severity: 'INFO',
        targetDepartmentsJson: JSON.stringify([saved.department, 'COMERCIAL']),
        entityType: 'PURCHASE_REQUEST',
        entityId: String(saved.id),
        referenceCode: saved.prNumber,
        createdBy: actor.name,
      });

      return saved;
    });

    res.json({ request: updated });
  } catch (error) {
    handleProcurementError(res, error, 'Não foi possível actualizar a análise comercial.', 400);
  }
});

/* ============================================================================
   4. COMERCIAL: PAGAR, ANEXAR FACTURA & ENVIAR REQUISIÇÃO AO ARMAZÉM (CRIA wms_receipts)
   ============================================================================ */
wmsProcurementRouter.post('/requests/:id/pay-and-send', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const id = Number(req.params.id);
    const {
      supplierId,
      supplierName,
      invoiceNumber,
      invoiceDate,
      paymentMethod,
      paymentReference,
      paidAmountAoa,
      commercialNotes,
    } = req.body ?? {};

    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Identificador de pedido inválido.' });
      return;
    }

    const cleanInvoice = String(invoiceNumber || '').trim();
    if (!cleanInvoice) {
      res.status(400).json({
        error: 'Informe o número da Factura do Fornecedor para enviar a requisição ao Armazém.',
      });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [pr] = await tx
        .select()
        .from(wmsPurchaseRequests)
        .where(eq(wmsPurchaseRequests.id, id))
        .limit(1);

      if (!pr) throw new Error('Pedido de compra não encontrado.');
      if (['AGUARDANDO_CHEGADA', 'RECEBIDO_NO_ARMAZEM', 'ENTREGUE_AO_SOLICITANTE'].includes(pr.status)) {
        throw new Error(`O pedido ${pr.prNumber} já foi pago e enviado ao Armazém.`);
      }

      const [warehouse] = await tx.select().from(wmsWarehouses).limit(1);
      if (!warehouse) throw new Error('Armazém principal não encontrado.');

      const [allSuppliers, allProducts, allProductUoms, allCategories, reqLines] = await Promise.all([
        tx.select().from(wmsSuppliers),
        tx.select().from(wmsProducts),
        tx.select().from(wmsProductUoms),
        tx.select().from(wmsCategories),
        tx
          .select()
          .from(wmsPurchaseRequestLines)
          .where(eq(wmsPurchaseRequestLines.purchaseRequestId, pr.id)),
      ]);

      const chosenSupplier =
        (supplierId ? allSuppliers.find((s) => s.id === Number(supplierId)) : undefined) ||
        (pr.supplierId ? allSuppliers.find((s) => s.id === pr.supplierId) : undefined) ||
        allSuppliers[0];

      if (!chosenSupplier) {
        throw new Error('Cadastre pelo menos um fornecedor no Armazém/WMS.');
      }

      const resolvedSupplierName = String(supplierName || chosenSupplier.name).trim();
      const prodMap = new Map(allProducts.map((p) => [p.id, p]));
      const uomsByProd = new Map<number, typeof allProductUoms>();
      for (const u of allProductUoms) {
        const list = uomsByProd.get(u.productId) ?? [];
        list.push(u);
        uomsByProd.set(u.productId, list);
      }

      const defaultCategory = allCategories.find((c) => c.code === 'GERAL') || allCategories[0];

      const amount =
        Number(paidAmountAoa) > 0
          ? Number(paidAmountAoa)
          : pr.estimatedTotalAoa > 0
          ? pr.estimatedTotalAoa
          : reqLines.reduce((s, l) => s + l.lineTotalAoa, 0);

      // Criar Ordem de Recepção Cega real no Armazém vinculada à Requisição + Factura
      const [receipt] = await tx
        .insert(wmsReceipts)
        .values({
          receiptNumber: buildCode('REC-COMP'),
          poNumber: pr.prNumber,
          invoiceNumber: cleanInvoice,
          supplierId: chosenSupplier.id,
          warehouseId: warehouse.id,
          costCenterId: pr.costCenterId,
          blindReceiving: true,
          status: 'AGUARDANDO',
          expectedTotalAoa: Number(amount.toFixed(2)),
          notes: `Encomenda paga pelo Comercial (${pr.prNumber} · Factura ${cleanInvoice}) para ${pr.department}${
            pr.vehiclePlate ? ` · Viatura ${pr.vehiclePlate}` : ''
          }${pr.workOrderId ? ` · OT ${pr.workOrderId}` : ''}.`,
        })
        .returning();

      for (const line of reqLines) {
        const qtyInUom = line.approvedQty > 0 ? line.approvedQty : line.requestedQty;
        let prod = line.productId ? prodMap.get(line.productId) : undefined;

        // Se o departamento pediu um item livre (fora do catálogo), regista-o limpo no catálogo geral para o WMS dar entrada física
        if (!prod && defaultCategory) {
          const autoSku = `COMP-${pr.id}-${line.id}`;
          const [newProd] = await tx
            .insert(wmsProducts)
            .values({
              internalCode: autoSku,
              sku: autoSku,
              name: line.itemDescription,
              description: `Artigo criado automaticamente via Pedido de Compra ${pr.prNumber} (${pr.department}).`,
              categoryId: defaultCategory.id,
              baseUom: line.uomCode || 'UN',
              compatibilityClassCode: defaultCategory.defaultCompatibilityClassCode || 'GERAL',
              allowedStructureTypesJson: JSON.stringify(['ESTANTE_PICKING', 'ESTANTE_SELECTIVA', 'CHAO']),
              compatibleModelsJson: JSON.stringify([]),
              defaultCostCenterId: pr.costCenterId,
              preferredSupplierId: chosenSupplier.id,
              averageUnitCostAoa: line.unitPriceAoa || 0,
            })
            .returning();
          prod = newProd;
          prodMap.set(prod.id, prod);

          await tx
            .update(wmsPurchaseRequestLines)
            .set({ productId: prod.id, skuSnapshot: prod.sku })
            .where(eq(wmsPurchaseRequestLines.id, line.id));
        }

        if (!prod) continue;

        const uomDefs = (uomsByProd.get(prod.id) ?? []).map((u) => ({
          uomCode: u.uomCode,
          uomName: u.uomName,
          factorToBase: u.factorToBase,
          allowsFractional: u.allowsFractional,
        }));
        const targetUom = line.uomCode || prod.baseUom;
        let expectedQtyBase = qtyInUom;
        try {
          expectedQtyBase =
            targetUom === prod.baseUom
              ? qtyInUom
              : toBaseUnit(qtyInUom, targetUom, prod.baseUom, uomDefs).baseQty;
        } catch {
          expectedQtyBase = qtyInUom;
        }

        const unitCostBase =
          expectedQtyBase > 0 && line.lineTotalAoa > 0
            ? Number((line.lineTotalAoa / expectedQtyBase).toFixed(2))
            : prod.averageUnitCostAoa;

        await tx.insert(wmsReceiptLines).values({
          receiptId: receipt.id,
          productId: prod.id,
          uomCode: targetUom,
          expectedQtyInUom: qtyInUom,
          expectedQtyBase: Number(expectedQtyBase.toFixed(4)),
          unitCostAoa: unitCostBase,
          status: 'PENDENTE',
        });
      }

      const now = new Date();
      const [savedPr] = await tx
        .update(wmsPurchaseRequests)
        .set({
          status: 'AGUARDANDO_CHEGADA',
          supplierId: chosenSupplier.id,
          supplierName: resolvedSupplierName,
          invoiceNumber: cleanInvoice,
          invoiceDate: String(invoiceDate || now.toISOString().slice(0, 10)).trim(),
          paymentMethod: String(paymentMethod || 'TRANSFERENCIA_BANCARIA').trim(),
          paymentReference: String(paymentReference || '').trim(),
          paidAmountAoa: Number(amount.toFixed(2)),
          paidAt: now,
          paidBy: actor.name,
          commercialNotes:
            commercialNotes !== undefined ? String(commercialNotes).trim() : pr.commercialNotes,
          linkedReceiptId: receipt.id,
          sentToWarehouseAt: now,
          updatedAt: now,
        })
        .where(eq(wmsPurchaseRequests.id, pr.id))
        .returning();

      await tx.insert(wmsNotifications).values({
        title: `Pago & Enviado ao Armazém — ${savedPr.prNumber}`,
        message: `Comercial liquidou ${Math.round(savedPr.paidAmountAoa).toLocaleString('pt-AO')} Kz (Factura ${cleanInvoice}) e enviou a requisição para o Armazém (${receipt.receiptNumber}). Aguardando chegada da mercadoria para ${savedPr.department}.`,
        severity: savedPr.priority === 'VOR_URGENTE' ? 'URGENT' : 'INFO',
        targetDepartmentsJson: JSON.stringify(['ARMAZEM', savedPr.department, 'COMERCIAL']),
        entityType: 'PURCHASE_REQUEST',
        entityId: String(savedPr.id),
        referenceCode: savedPr.prNumber,
        createdBy: actor.name,
      });

      await tx.insert(wmsDomainEvents).values({
        eventType: 'PURCHASE_PAID_AND_SENT_TO_WAREHOUSE',
        aggregateType: 'PURCHASE_REQUEST',
        aggregateId: String(savedPr.id),
        payloadJson: JSON.stringify({
          prNumber: savedPr.prNumber,
          invoiceNumber: cleanInvoice,
          paidAmountAoa: savedPr.paidAmountAoa,
          receiptId: receipt.id,
          receiptNumber: receipt.receiptNumber,
          department: savedPr.department,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'PENDING',
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'PURCHASE_REQUEST',
        entityId: String(savedPr.id),
        action: 'PAY_AND_SEND_TO_WAREHOUSE',
        newStateJson: JSON.stringify({
          invoiceNumber: cleanInvoice,
          paidAmountAoa: savedPr.paidAmountAoa,
          linkedReceiptId: receipt.id,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: `Pagamento confirmado (${savedPr.paymentReference || savedPr.paymentMethod}) e enviado ao Armazém`,
      });

      return { request: savedPr, receipt };
    });

    res.json(result);
  } catch (error) {
    handleProcurementError(
      res,
      error,
      'Não foi possível processar o pagamento e enviar a requisição ao Armazém.',
      400
    );
  }
});

/* ============================================================================
   5. ARMAZÉM: DAR ENTRADA COM FACTURA + REQUISIÇÃO & AVISAR TODAS AS PARTES QUE CHEGOU!
   ============================================================================ */
wmsProcurementRouter.post(
  '/requests/:id/receive-at-warehouse',
  async (req: AuthRequest, res: Response) => {
    try {
      const actor = await resolveActor(req);
      const id = Number(req.params.id);
      const { invoiceNumberConfirmed, notes, autoCreatePickupRequisition } = req.body ?? {};

      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Identificador de pedido inválido.' });
        return;
      }

      const result = await db.transaction(async (tx) => {
        const [pr] = await tx
          .select()
          .from(wmsPurchaseRequests)
          .where(eq(wmsPurchaseRequests.id, id))
          .limit(1);

        if (!pr) throw new Error('Pedido de compra não encontrado.');
        if (pr.status === 'RECEBIDO_NO_ARMAZEM' || pr.status === 'ENTREGUE_AO_SOLICITANTE') {
          throw new Error(`A chegada do pedido ${pr.prNumber} já foi registada no Armazém.`);
        }
        if (!pr.linkedReceiptId) {
          throw new Error('Este pedido ainda não foi pago e enviado pelo Comercial ao Armazém.');
        }

        // Validação Poka-Yoke da Factura do Fornecedor na doca de recepção
        const confirmedInv = String(invoiceNumberConfirmed || '').trim().toUpperCase();
        if (!confirmedInv || confirmedInv !== pr.invoiceNumber.trim().toUpperCase()) {
          throw new Error(
            `Conferência de Factura falhou: introduza exactamente o nº da Factura vinculada (${pr.invoiceNumber}) para confirmar a entrada.`
          );
        }

        const [receipt] = await tx
          .select()
          .from(wmsReceipts)
          .where(eq(wmsReceipts.id, pr.linkedReceiptId))
          .limit(1);

        const receiptLines = receipt
          ? await tx
              .select()
              .from(wmsReceiptLines)
              .where(eq(wmsReceiptLines.receiptId, receipt.id))
          : [];

        const [
          locations,
          zones,
          compatClasses,
          compatRules,
          products,
          allBalances,
        ] = await Promise.all([
          tx.select().from(wmsLocations),
          tx.select().from(wmsZones),
          tx.select().from(wmsCompatibilityClasses),
          tx.select().from(wmsCompatibilityRules),
          tx.select().from(wmsProducts),
          tx.select().from(wmsInventoryBalances),
        ]);

        const prodMap = new Map(products.map((p) => [p.id, p]));
        const dockLocation =
          locations.find(
            (l) => l.locationType === 'RECEPCAO' && (l.status === 'ATIVA' || l.status === 'ACTIVA')
          ) || locations[0];

        const rulesDto = compatRules.map((r) => ({
          classACode: r.classACode,
          classBCode: r.classBCode,
          rule: r.rule as CompatibilityRuleType,
          reason: r.reason,
        }));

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
          const list = balancesByLoc.get(b.locationId) ?? [];
          list.push({
            productId: b.productId,
            sku: p?.sku ?? 'SKU',
            name: p?.name ?? 'Artigo',
            compatibilityClassCode: p?.compatibilityClassCode ?? 'GERAL',
            stockStatus: b.stockStatus,
            physicalQty: b.physicalQty,
          });
          balancesByLoc.set(b.locationId, list);
        }

        // Dar entrada física nas linhas da recepção ainda pendentes (LPN + Saldo + Ledger + Tarefa Putaway)
        for (const rLine of receiptLines) {
          if (rLine.status !== 'PENDENTE') continue;
          const product = prodMap.get(rLine.productId);
          if (!product || !dockLocation) continue;

          const receivedBase = rLine.expectedQtyBase;
          const receivedInUom = rLine.expectedQtyInUom;

          const [lpn] = await tx
            .insert(wmsLpns)
            .values({
              code: buildCode('LPN'),
              lpnType: 'CAIXA',
              isMixed: false,
              warehouseId: dockLocation.warehouseId,
              locationId: dockLocation.id,
              status: 'ABERTO',
              totalWeightKg: Number((receivedBase * product.unitWeightKg).toFixed(3)),
              totalVolumeM3: Number((receivedBase * product.volumeM3).toFixed(5)),
              costCenterId: pr.costCenterId ?? product.defaultCostCenterId,
              createdBy: actor.name,
            })
            .returning();

          await tx.insert(wmsLpnContents).values({
            lpnId: lpn.id,
            productId: product.id,
            quantityBase: receivedBase,
            uomCode: rLine.uomCode,
            stockStatus: 'DISPONIVEL',
            costCenterId: pr.costCenterId ?? product.defaultCostCenterId,
            unitCostAoa: rLine.unitCostAoa || product.averageUnitCostAoa,
          });

          await tx.insert(wmsInventoryBalances).values({
            warehouseId: dockLocation.warehouseId,
            productId: product.id,
            locationId: dockLocation.id,
            lpnId: lpn.id,
            costCenterId: pr.costCenterId ?? product.defaultCostCenterId,
            stockStatus: 'DISPONIVEL',
            physicalQty: receivedBase,
            reservedQty: 0,
            unitCostAoa: rLine.unitCostAoa || product.averageUnitCostAoa,
          });

          await tx.insert(wmsInventoryTransactions).values({
            transactionNumber: buildCode('TX-REC'),
            txType: 'RECEPCAO',
            productId: product.id,
            warehouseId: dockLocation.warehouseId,
            toLocationId: dockLocation.id,
            lpnId: lpn.id,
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
            notes: `Entrada conferida com Requisição ${pr.prNumber} e Factura ${pr.invoiceNumber}. ${String(notes || '').trim()}`,
          });

          const ranked = rankPutawayLocations({
            product: {
              id: product.id,
              sku: product.sku,
              name: product.name,
              unitWeightKg: product.unitWeightKg,
              volumeM3: product.volumeM3,
              hazardous: product.hazardous,
              requiresVentilation: product.requiresVentilation,
              tempSensitive: product.tempSensitive,
              humiditySensitive: product.humiditySensitive,
              fragile: product.fragile,
              compatibilityClassCode: product.compatibilityClassCode,
              allowedStructureTypes: parseStringArray(product.allowedStructureTypesJson),
              abcClass: product.abcClass,
            },
            qtyBase: receivedBase,
            stockStatus: 'DISPONIVEL',
            locations,
            zones,
            balancesByLocation: balancesByLoc,
            compatibilityClasses: compatClasses,
            rules: rulesDto,
          });

          const bestLoc = ranked[0] ?? null;

          await tx.insert(wmsPutawayTasks).values({
            taskNumber: buildCode('PUT'),
            receiptId: receipt?.id ?? null,
            lpnId: lpn.id,
            productId: product.id,
            quantityBase: receivedBase,
            uomCode: product.baseUom,
            stockStatus: 'DISPONIVEL',
            fromLocationId: dockLocation.id,
            suggestedLocationId: bestLoc?.locationId ?? null,
            suggestionScore: bestLoc?.score ?? 0,
            suggestionReason:
              bestLoc?.reasons.join(' · ') || 'Armazenagem sugerida automaticamente após entrada.',
            status: 'PENDENTE',
          });

          await tx
            .update(wmsReceiptLines)
            .set({
              receivedQtyInUom: receivedInUom,
              receivedQtyBase: receivedBase,
              discrepancyQtyBase: 0,
              qualityAction: 'APROVADO',
              lpnId: lpn.id,
              status: 'CONFERIDO',
              confirmedAt: new Date(),
            })
            .where(eq(wmsReceiptLines.id, rLine.id));
        }

        if (receipt && receipt.status !== 'CONCLUIDA') {
          await tx
            .update(wmsReceipts)
            .set({
              status: 'CONCLUIDA',
              receivedBy: actor.name,
              completedAt: new Date(),
            })
            .where(eq(wmsReceipts.id, receipt.id));
        }

        // Actualizar quantidades recebidas nas linhas do Pedido de Compra
        const prLines = await tx
          .select()
          .from(wmsPurchaseRequestLines)
          .where(eq(wmsPurchaseRequestLines.purchaseRequestId, pr.id));

        for (const pl of prLines) {
          await tx
            .update(wmsPurchaseRequestLines)
            .set({ receivedQty: pl.approvedQty > 0 ? pl.approvedQty : pl.requestedQty })
            .where(eq(wmsPurchaseRequestLines.id, pl.id));
        }

        // Opcional: gerar logo a Requisição de Levantamento/Saída na Etapa 4 para o departamento solicitante!
        let createdPickupReqId: number | null = pr.linkedRequisitionId;
        if (autoCreatePickupRequisition !== false && !createdPickupReqId && dockLocation) {
          const [pickupReq] = await tx
            .insert(wmsRequisitions)
            .values({
              reqNumber: buildCode('REQ-LEV'),
              reqType: pr.department === 'OFICINA' ? 'OFICINA_OT' : 'ENTREGA_INTERNA',
              priority: pr.priority,
              department: pr.department,
              costCenterId: pr.costCenterId,
              workOrderId: pr.workOrderId,
              vehiclePlate: pr.vehiclePlate,
              requesterName: pr.requesterName,
              recipientName: pr.requesterName,
              warehouseId: dockLocation.warehouseId,
              status: 'ABERTA',
              totalCostAoa: pr.paidAmountAoa || pr.estimatedTotalAoa,
              notes: `Gerada automaticamente após chegada do Pedido de Compra ${pr.prNumber} (Factura ${pr.invoiceNumber}).`,
            })
            .returning();

          createdPickupReqId = pickupReq.id;

          for (const rLine of receiptLines) {
            await tx.insert(wmsRequisitionLines).values({
              requisitionId: pickupReq.id,
              productId: rLine.productId,
              uomCode: rLine.uomCode,
              requestedQtyInUom: rLine.expectedQtyInUom,
              requestedQtyBase: rLine.expectedQtyBase,
              unitCostAoa: rLine.unitCostAoa,
              status: 'ABERTA',
            });
          }
        }

        const now = new Date();
        const [savedPr] = await tx
          .update(wmsPurchaseRequests)
          .set({
            status: 'RECEBIDO_NO_ARMAZEM',
            receivedAtWarehouseAt: now,
            receivedBy: actor.name,
            warehouseInvoiceChecked: true,
            linkedRequisitionId: createdPickupReqId,
            updatedAt: now,
          })
          .where(eq(wmsPurchaseRequests.id, pr.id))
          .returning();

        // AVISO GLOBAL NO SISTEMA PARA TODAS AS PARTES ENVOLVIDAS!
        await tx.insert(wmsNotifications).values({
          title: `Produto Chegou ao Armazém — ${savedPr.prNumber}`,
          message: `Armazém (${actor.name}) confirmou entrada física da encomenda ${savedPr.prNumber} com Factura ${savedPr.invoiceNumber}. Material pronto para levantamento por ${savedPr.department} (${savedPr.requesterName})${
            savedPr.workOrderId ? ` · OT ${savedPr.workOrderId}` : ''
          }.`,
          severity: 'SUCCESS',
          targetDepartmentsJson: JSON.stringify([savedPr.department, 'COMERCIAL', 'ARMAZEM']),
          entityType: 'PURCHASE_REQUEST',
          entityId: String(savedPr.id),
          referenceCode: savedPr.prNumber,
          createdBy: actor.name,
        });

        await tx.insert(wmsDomainEvents).values({
          eventType: 'PURCHASE_ARRIVED_AT_WAREHOUSE',
          aggregateType: 'PURCHASE_REQUEST',
          aggregateId: String(savedPr.id),
          payloadJson: JSON.stringify({
            prNumber: savedPr.prNumber,
            invoiceNumber: savedPr.invoiceNumber,
            department: savedPr.department,
            receivedBy: actor.name,
            linkedRequisitionId: createdPickupReqId,
          }),
          actorUid: actor.uid,
          actorName: actor.name,
          outboxStatus: 'PENDING',
        });

        await tx.insert(wmsAuditLogs).values({
          entityType: 'PURCHASE_REQUEST',
          entityId: String(savedPr.id),
          action: 'WAREHOUSE_ARRIVAL_CONFIRMED',
          newStateJson: JSON.stringify({
            invoiceNumber: savedPr.invoiceNumber,
            warehouseInvoiceChecked: true,
            linkedRequisitionId: createdPickupReqId,
          }),
          actorUid: actor.uid,
          actorName: actor.name,
          reason: `Chegada confirmada com Factura ${savedPr.invoiceNumber}`,
        });

        return { request: savedPr };
      });

      res.json(result);
    } catch (error) {
      handleProcurementError(
        res,
        error,
        'Não foi possível confirmar a chegada da encomenda no Armazém.',
        400
      );
    }
  }
);

/* ============================================================================
   6. CONFIRMAR ENTREGA FINAL AO DEPARTAMENTO SOLICITANTE (FECHO DO CICLO)
   ============================================================================ */
wmsProcurementRouter.post('/requests/:id/deliver', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const id = Number(req.params.id);
    const { deliveredToName } = req.body ?? {};

    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [pr] = await tx
        .select()
        .from(wmsPurchaseRequests)
        .where(eq(wmsPurchaseRequests.id, id))
        .limit(1);
      if (!pr) throw new Error('Pedido não encontrado.');

      const receiver = String(deliveredToName || pr.requesterName || actor.name).trim();
      const now = new Date();
      const [saved] = await tx
        .update(wmsPurchaseRequests)
        .set({
          status: 'ENTREGUE_AO_SOLICITANTE',
          deliveredToRequesterAt: now,
          deliveredToName: receiver,
          updatedAt: now,
        })
        .where(eq(wmsPurchaseRequests.id, pr.id))
        .returning();

      await tx.insert(wmsNotifications).values({
        title: `Ciclo Concluído — ${saved.prNumber} Entregue`,
        message: `Material do pedido ${saved.prNumber} (Factura ${saved.invoiceNumber}) entregue a ${receiver} (${saved.department}).`,
        severity: 'SUCCESS',
        targetDepartmentsJson: JSON.stringify([saved.department, 'COMERCIAL', 'ARMAZEM']),
        entityType: 'PURCHASE_REQUEST',
        entityId: String(saved.id),
        referenceCode: saved.prNumber,
        createdBy: actor.name,
      });

      return saved;
    });

    res.json({ request: updated });
  } catch (error) {
    handleProcurementError(res, error, 'Não foi possível concluir a entrega ao solicitante.', 400);
  }
});

/* ============================================================================
   7. REJEITAR PEDIDO DE COMPRA (COMERCIAL)
   ============================================================================ */
wmsProcurementRouter.post('/requests/:id/reject', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const id = Number(req.params.id);
    const { reason } = req.body ?? {};
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [pr] = await tx
        .select()
        .from(wmsPurchaseRequests)
        .where(eq(wmsPurchaseRequests.id, id))
        .limit(1);
      if (!pr) throw new Error('Pedido não encontrado.');

      const cleanReason = String(reason || 'Rejeitado na análise comercial.').trim();
      const [saved] = await tx
        .update(wmsPurchaseRequests)
        .set({
          status: 'REJEITADO',
          commercialNotes: cleanReason,
          updatedAt: new Date(),
        })
        .where(eq(wmsPurchaseRequests.id, pr.id))
        .returning();

      await tx.insert(wmsNotifications).values({
        title: `Pedido Não Aprovado — ${saved.prNumber}`,
        message: `Comercial (${actor.name}) recusou o pedido ${saved.prNumber} (${saved.department}): ${cleanReason}`,
        severity: 'WARNING',
        targetDepartmentsJson: JSON.stringify([saved.department, 'COMERCIAL']),
        entityType: 'PURCHASE_REQUEST',
        entityId: String(saved.id),
        referenceCode: saved.prNumber,
        createdBy: actor.name,
      });

      return saved;
    });

    res.json({ request: updated });
  } catch (error) {
    handleProcurementError(res, error, 'Não foi possível rejeitar o pedido.', 400);
  }
});

/* ============================================================================
   8. CENTRAL GLOBAL DE NOTIFICAÇÕES (SINO DO SISTEMA)
   ============================================================================ */
wmsProcurementRouter.get('/notifications', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    await ensureWmsSeeded(actor.uid, actor.name);
    await ensureProcurementSeeded(actor.uid, actor.name);

    const rows = await db
      .select()
      .from(wmsNotifications)
      .orderBy(desc(wmsNotifications.id))
      .limit(50);

    const notifications = rows.map((n) => ({
      ...n,
      targetDepartments: parseStringArray(n.targetDepartmentsJson),
    }));

    res.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
    });
  } catch (error) {
    handleProcurementError(res, error, 'Não foi possível carregar as notificações.');
  }
});

wmsProcurementRouter.post('/notifications/:id/read', async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }
    await db
      .update(wmsNotifications)
      .set({ isRead: true, readAt: new Date() })
      .where(eq(wmsNotifications.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleProcurementError(res, error, 'Não foi possível marcar a notificação como lida.');
  }
});

wmsProcurementRouter.post('/notifications/read-all', async (_req: AuthRequest, res: Response) => {
  try {
    await db
      .update(wmsNotifications)
      .set({ isRead: true, readAt: new Date() })
      .where(eq(wmsNotifications.isRead, false));
    res.json({ ok: true });
  } catch (error) {
    handleProcurementError(res, error, 'Não foi possível marcar todas as notificações como lidas.');
  }
});
