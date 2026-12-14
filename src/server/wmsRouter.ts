import { Router, type Response } from 'express';
import { desc, eq, and } from 'drizzle-orm';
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
  wmsLots,
  wmsLpns,
  wmsLpnContents,
  wmsInventoryBalances,
  wmsInventoryTransactions,
  wmsDomainEvents,
  wmsAuditLogs,
} from '../db/schema.ts';
import { getOrCreateUser } from '../db/users.ts';
import { ensureWmsSeeded } from '../db/wmsSeed.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  convertUom,
  toBaseUnit,
  type UomDefinition,
} from '../services/wms/uomConverter.ts';
import {
  canonicalClassPair,
  computeLocationCheckDigit,
  validateLpnMix,
  validateProductInLocation,
  type CompatibilityRuleType,
} from '../services/wms/compatibilityEngine.ts';
import { wmsInboundRouter } from './wmsInboundRouter.ts';
import { wmsOutboundRouter } from './wmsOutboundRouter.ts';
import { wmsAnalyticsRouter } from './wmsAnalyticsRouter.ts';
import { wmsProcurementRouter } from './wmsProcurementRouter.ts';

export const wmsRouter = Router();

// Todas as rotas /api/wms/* exigem autenticação Firebase ID Token verificada
wmsRouter.use(requireAuth);
wmsRouter.use((req, res, next) => {
  if (!isDatabaseConfigured && req.method !== 'GET') {
    res.status(503).json({
      error: 'Persistência WMS ativa em modo Cloud Firestore no cliente.',
    });
    return;
  }
  next();
});
wmsRouter.use('/operations', wmsInboundRouter);
wmsRouter.use('/outbound', wmsOutboundRouter);
wmsRouter.use('/analytics', wmsAnalyticsRouter);
wmsRouter.use('/procurement', wmsProcurementRouter);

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

function buildTxNumber(prefix: string): string {
  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${stamp}-${rand}`;
}

function handleApiError(res: Response, error: unknown, fallbackMsg: string, status = 500) {
  console.error(`[WMS API Error] ${fallbackMsg}:`, error);
  if (error instanceof Error && status === 400) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.status(status).json({ error: fallbackMsg });
}

/* ============================================================================
   1. SNAPSHOT COMPLETO DA FUNDAÇÃO WMS (ETAPA 2)
   ============================================================================ */
wmsRouter.get('/foundation', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    await ensureWmsSeeded(actor.uid, actor.name);

    const [
      warehouses,
      zones,
      compatibilityClasses,
      compatibilityRules,
      locations,
      categories,
      costCenters,
      suppliers,
      products,
      productUoms,
      lots,
      lpns,
      lpnContents,
      balances,
      recentTransactions,
      domainEvents,
    ] = await Promise.all([
      db.select().from(wmsWarehouses).orderBy(wmsWarehouses.id),
      db.select().from(wmsZones).orderBy(wmsZones.id),
      db.select().from(wmsCompatibilityClasses).orderBy(wmsCompatibilityClasses.id),
      db.select().from(wmsCompatibilityRules).orderBy(wmsCompatibilityRules.id),
      db.select().from(wmsLocations).orderBy(wmsLocations.routeSequence, wmsLocations.id),
      db.select().from(wmsCategories).orderBy(wmsCategories.id),
      db.select().from(wmsCostCenters).orderBy(wmsCostCenters.id),
      db.select().from(wmsSuppliers).orderBy(wmsSuppliers.id),
      db.select().from(wmsProducts).orderBy(wmsProducts.id),
      db.select().from(wmsProductUoms).orderBy(wmsProductUoms.factorToBase),
      db.select().from(wmsLots).orderBy(wmsLots.expiryDate, wmsLots.id),
      db.select().from(wmsLpns).orderBy(desc(wmsLpns.id)),
      db.select().from(wmsLpnContents).orderBy(wmsLpnContents.id),
      db.select().from(wmsInventoryBalances).orderBy(wmsInventoryBalances.id),
      db.select().from(wmsInventoryTransactions).orderBy(desc(wmsInventoryTransactions.id)).limit(40),
      db.select().from(wmsDomainEvents).orderBy(desc(wmsDomainEvents.id)).limit(40),
    ]);

    const uomsByProduct = new Map<number, typeof productUoms>();
    for (const u of productUoms) {
      const list = uomsByProduct.get(u.productId) ?? [];
      list.push(u);
      uomsByProduct.set(u.productId, list);
    }

    const contentsByLpn = new Map<number, typeof lpnContents>();
    for (const c of lpnContents) {
      const list = contentsByLpn.get(c.lpnId) ?? [];
      list.push(c);
      contentsByLpn.set(c.lpnId, list);
    }

    const enrichedProducts = products.map((p) => ({
      ...p,
      allowedStructureTypes: parseStringArray(p.allowedStructureTypesJson),
      compatibleModels: parseStringArray(p.compatibleModelsJson),
      uoms: uomsByProduct.get(p.id) ?? [],
    }));

    const enrichedLpns = lpns.map((l) => ({
      ...l,
      contents: contentsByLpn.get(l.id) ?? [],
    }));

    res.json({
      actor,
      warehouses,
      zones,
      compatibilityClasses,
      compatibilityRules,
      locations,
      categories,
      costCenters,
      suppliers,
      products: enrichedProducts,
      lots,
      lpns: enrichedLpns,
      balances,
      recentTransactions,
      domainEvents,
    });
  } catch (error) {
    handleApiError(res, error, 'Não foi possível carregar os dados da Fundação WMS.');
  }
});

/* ============================================================================
   2. CATEGORIAS DINÂMICAS & CENTROS DE CUSTO
   ============================================================================ */
wmsRouter.post('/categories', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const {
      code,
      name,
      departmentScope = 'GERAL',
      description = '',
      defaultRotationPolicy = 'FIFO',
      defaultCompatibilityClassCode = 'GERAL_COMPATIVEL',
      requiresLotByDefault = false,
      requiresSerialByDefault = false,
      tracksExpiryByDefault = false,
      defaultMinShelfLifeDays = 0,
    } = req.body ?? {};

    const cleanCode = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
    const cleanName = String(name || '').trim();
    if (!cleanCode || !cleanName) {
      res.status(400).json({ error: 'Código e nome da categoria são obrigatórios.' });
      return;
    }

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(wmsCategories)
        .values({
          code: cleanCode,
          name: cleanName,
          departmentScope: String(departmentScope).trim().toUpperCase(),
          description: String(description).trim(),
          defaultRotationPolicy: defaultRotationPolicy === 'FEFO' ? 'FEFO' : 'FIFO',
          defaultCompatibilityClassCode: String(defaultCompatibilityClassCode).trim().toUpperCase(),
          requiresLotByDefault: Boolean(requiresLotByDefault),
          requiresSerialByDefault: Boolean(requiresSerialByDefault),
          tracksExpiryByDefault: Boolean(tracksExpiryByDefault),
          defaultMinShelfLifeDays: Math.max(0, Number(defaultMinShelfLifeDays) || 0),
        })
        .returning();

      await tx.insert(wmsDomainEvents).values({
        eventType: 'CATEGORY_CREATED',
        aggregateType: 'CATEGORY',
        aggregateId: row.code,
        payloadJson: JSON.stringify({ code: row.code, name: row.name, departmentScope: row.departmentScope }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'DISPATCHED',
        processedAt: new Date(),
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'CATEGORY',
        entityId: row.code,
        action: 'CREATE',
        newStateJson: JSON.stringify(row),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: 'Criação de categoria dinâmica multicategoria',
      });

      return row;
    });

    res.status(201).json({ category: created });
  } catch (error: any) {
    if (error?.code === '23505') {
      res.status(409).json({ error: 'Já existe uma categoria com esse código.' });
      return;
    }
    handleApiError(res, error, 'Não foi possível criar a categoria.');
  }
});

wmsRouter.post('/cost-centers', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const { code, name, department = 'GERAL', vehiclePlate = null, ownerName = 'Direcção Operacional' } =
      req.body ?? {};

    const cleanCode = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-');
    const cleanName = String(name || '').trim();
    if (!cleanCode || !cleanName) {
      res.status(400).json({ error: 'Código e nome do centro de custo são obrigatórios.' });
      return;
    }

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(wmsCostCenters)
        .values({
          code: cleanCode,
          name: cleanName,
          department: String(department).trim().toUpperCase(),
          vehiclePlate: vehiclePlate ? String(vehiclePlate).trim().toUpperCase() : null,
          ownerName: String(ownerName).trim(),
        })
        .returning();

      await tx.insert(wmsAuditLogs).values({
        entityType: 'COST_CENTER',
        entityId: row.code,
        action: 'CREATE',
        newStateJson: JSON.stringify(row),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: 'Cadastro de centro de custo departamental',
      });

      return row;
    });

    res.status(201).json({ costCenter: created });
  } catch (error: any) {
    if (error?.code === '23505') {
      res.status(409).json({ error: 'Já existe um centro de custo com esse código.' });
      return;
    }
    handleApiError(res, error, 'Não foi possível criar o centro de custo.');
  }
});

/* ============================================================================
   3. CADASTRO UNIVERSAL DE ARTIGOS (SKU) & CONVERSOR UOM
   ============================================================================ */
wmsRouter.post('/products', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const body = req.body ?? {};

    const sku = String(body.sku || '').trim().toUpperCase();
    const name = String(body.name || '').trim();
    const categoryId = Number(body.categoryId);
    const baseUom = String(body.baseUom || 'UN').trim().toUpperCase();
    const compatibilityClassCode = String(body.compatibilityClassCode || 'GERAL_COMPATIVEL')
      .trim()
      .toUpperCase();

    if (!sku || !name || !Number.isInteger(categoryId) || categoryId <= 0) {
      res.status(400).json({ error: 'SKU, nome do artigo e categoria são obrigatórios.' });
      return;
    }

    const internalCode =
      String(body.internalCode || '').trim().toUpperCase() ||
      `ART-${Date.now().toString().slice(-6)}`;

    const uomsInput: Array<{
      uomCode: string;
      uomName: string;
      factorToBase: number;
      allowsFractional?: boolean;
      isDefaultInbound?: boolean;
      isDefaultOutbound?: boolean;
    }> = Array.isArray(body.uoms) ? body.uoms : [];

    const created = await db.transaction(async (tx) => {
      const [product] = await tx
        .insert(wmsProducts)
        .values({
          internalCode,
          sku,
          barcode: body.barcode ? String(body.barcode).trim() : null,
          altCode: body.altCode ? String(body.altCode).trim() : null,
          name,
          description: String(body.description || '').trim(),
          categoryId,
          subcategory: String(body.subcategory || 'Geral').trim(),
          brand: String(body.brand || '').trim(),
          model: String(body.model || '').trim(),
          manufacturer: String(body.manufacturer || '').trim(),
          manufacturerRef: String(body.manufacturerRef || '').trim(),
          baseUom,
          unitWeightKg: Math.max(0.001, Number(body.unitWeightKg) || 0.5),
          heightCm: Math.max(0.01, Number(body.heightCm) || 10),
          widthCm: Math.max(0.01, Number(body.widthCm) || 10),
          lengthCm: Math.max(0.01, Number(body.lengthCm) || 10),
          volumeM3: Math.max(0.000001, Number(body.volumeM3) || 0.001),
          packagingType: String(body.packagingType || 'CAIXA').trim().toUpperCase(),
          qtyPerPack: Math.max(1, Number(body.qtyPerPack) || 1),
          qtyPerCase: Math.max(1, Number(body.qtyPerCase) || 1),
          qtyPerPallet: Math.max(1, Number(body.qtyPerPallet) || 1),
          stackable: body.stackable !== false,
          fragile: Boolean(body.fragile),
          tempSensitive: Boolean(body.tempSensitive),
          humiditySensitive: Boolean(body.humiditySensitive),
          hazardous: Boolean(body.hazardous),
          requiresVentilation: Boolean(body.requiresVentilation),
          securityRequirements: String(body.securityRequirements || 'STANDARD').toUpperCase(),
          requiresLot: Boolean(body.requiresLot),
          requiresSerial: Boolean(body.requiresSerial),
          tracksExpiry: Boolean(body.tracksExpiry),
          minShelfLifeDays: Math.max(0, Number(body.minShelfLifeDays) || 0),
          rotationPolicy: body.rotationPolicy === 'FEFO' ? 'FEFO' : 'FIFO',
          abcClass: ['A', 'B', 'C'].includes(String(body.abcClass).toUpperCase())
            ? String(body.abcClass).toUpperCase()
            : 'B',
          compatibilityClassCode,
          allowedStructureTypesJson: JSON.stringify(
            Array.isArray(body.allowedStructureTypes) ? body.allowedStructureTypes : []
          ),
          defaultCostCenterId: body.defaultCostCenterId ? Number(body.defaultCostCenterId) : null,
          preferredSupplierId: body.preferredSupplierId ? Number(body.preferredSupplierId) : null,
          compatibleModelsJson: JSON.stringify(
            Array.isArray(body.compatibleModels) ? body.compatibleModels : []
          ),
          minPickingQty: Math.max(0, Number(body.minPickingQty) || 5),
          maxPickingQty: Math.max(1, Number(body.maxPickingQty) || 50),
          minStock: Math.max(0, Number(body.minStock) || 10),
          maxStock: Math.max(1, Number(body.maxStock) || 100),
          safetyStock: Math.max(0, Number(body.safetyStock) || 5),
          averageUnitCostAoa: Math.max(0, Number(body.averageUnitCostAoa) || 0),
          lastPurchasePriceAoa: Math.max(0, Number(body.averageUnitCostAoa) || 0),
        })
        .returning();

      const uomRows = [
        {
          productId: product.id,
          uomCode: baseUom,
          uomName: `${baseUom} (Unidade Base)`,
          factorToBase: 1,
          allowsFractional: Boolean(body.baseAllowsFractional),
          isDefaultInbound: uomsInput.length === 0,
          isDefaultOutbound: true,
        },
        ...uomsInput
          .filter((u) => String(u.uomCode || '').trim().toUpperCase() !== baseUom)
          .map((u) => ({
            productId: product.id,
            uomCode: String(u.uomCode).trim().toUpperCase(),
            uomName: String(u.uomName || u.uomCode).trim(),
            factorToBase: Number(u.factorToBase),
            allowsFractional: Boolean(u.allowsFractional),
            isDefaultInbound: Boolean(u.isDefaultInbound),
            isDefaultOutbound: Boolean(u.isDefaultOutbound),
          }))
          .filter((u) => u.uomCode && Number.isFinite(u.factorToBase) && u.factorToBase > 0),
      ];

      const insertedUoms = await tx.insert(wmsProductUoms).values(uomRows).returning();

      await tx.insert(wmsDomainEvents).values({
        eventType: 'PRODUCT_CREATED',
        aggregateType: 'PRODUCT',
        aggregateId: product.sku,
        payloadJson: JSON.stringify({
          sku: product.sku,
          name: product.name,
          compatibilityClassCode: product.compatibilityClassCode,
          rotationPolicy: product.rotationPolicy,
          uomCount: insertedUoms.length,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'DISPATCHED',
        processedAt: new Date(),
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'PRODUCT',
        entityId: product.sku,
        action: 'CREATE',
        newStateJson: JSON.stringify({ product, uoms: insertedUoms }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: 'Cadastro de artigo universal multicategoria',
      });

      return { ...product, uoms: insertedUoms };
    });

    res.status(201).json({ product: created });
  } catch (error: any) {
    if (error?.code === '23505') {
      res.status(409).json({ error: 'Já existe um artigo com este SKU ou código interno.' });
      return;
    }
    handleApiError(res, error, 'Não foi possível cadastrar o artigo no WMS.');
  }
});

wmsRouter.post('/products/:id/uoms', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const productId = Number(req.params.id);
    const { uomCode, uomName, factorToBase, allowsFractional = false, isDefaultInbound = false } =
      req.body ?? {};

    const cleanCode = String(uomCode || '').trim().toUpperCase();
    const factor = Number(factorToBase);
    if (!Number.isInteger(productId) || productId <= 0 || !cleanCode || !Number.isFinite(factor) || factor <= 0) {
      res.status(400).json({ error: 'Artigo, código UOM e factor de conversão positivo são obrigatórios.' });
      return;
    }

    const [created] = await db
      .insert(wmsProductUoms)
      .values({
        productId,
        uomCode: cleanCode,
        uomName: String(uomName || cleanCode).trim(),
        factorToBase: factor,
        allowsFractional: Boolean(allowsFractional),
        isDefaultInbound: Boolean(isDefaultInbound),
        isDefaultOutbound: false,
      })
      .returning();

    await db.insert(wmsAuditLogs).values({
      entityType: 'PRODUCT_UOM',
      entityId: `${productId}:${cleanCode}`,
      action: 'CREATE',
      newStateJson: JSON.stringify(created),
      actorUid: actor.uid,
      actorName: actor.name,
      reason: 'Adição de conversão UOM ao artigo',
    });

    res.status(201).json({ uom: created });
  } catch (error: any) {
    if (error?.code === '23505') {
      res.status(409).json({ error: 'Esta unidade de medida já existe para este artigo.' });
      return;
    }
    handleApiError(res, error, 'Não foi possível adicionar a unidade de medida.');
  }
});

wmsRouter.post('/uoms/convert', async (req: AuthRequest, res: Response) => {
  try {
    await resolveActor(req);
    const { productId, qty, fromUom, toUom, strictTargetFractional = false } = req.body ?? {};
    const prodId = Number(productId);
    const quantity = Number(qty);

    if (!Number.isInteger(prodId) || prodId <= 0 || !Number.isFinite(quantity)) {
      res.status(400).json({ error: 'Artigo e quantidade válida são obrigatórios.' });
      return;
    }

    const [product] = await db.select().from(wmsProducts).where(eq(wmsProducts.id, prodId));
    if (!product) {
      res.status(404).json({ error: 'Artigo não encontrado.' });
      return;
    }

    const uoms = await db
      .select()
      .from(wmsProductUoms)
      .where(eq(wmsProductUoms.productId, prodId));

    const result = convertUom(
      quantity,
      String(fromUom || product.baseUom),
      String(toUom || product.baseUom),
      product.baseUom,
      uoms,
      Boolean(strictTargetFractional)
    );

    res.json({ conversion: result });
  } catch (error) {
    handleApiError(res, error, 'Erro ao converter unidade de medida.', 400);
  }
});

/* ============================================================================
   4. ARQUITECTURA FÍSICA, LOCALIZAÇÕES & MATRIZ DE SEGREGACÃO
   ============================================================================ */
wmsRouter.post('/locations', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const body = req.body ?? {};

    const warehouseId = Number(body.warehouseId);
    const zoneId = Number(body.zoneId);
    const code = String(body.code || '').trim().toUpperCase().replace(/\s+/g, '-');
    const name = String(body.name || '').trim();

    if (!Number.isInteger(warehouseId) || !Number.isInteger(zoneId) || !code || !name) {
      res.status(400).json({ error: 'Armazém, zona, código e nome da localização são obrigatórios.' });
      return;
    }

    const checkDigit = computeLocationCheckDigit(code);
    const created = await db.transaction(async (tx) => {
      const [loc] = await tx
        .insert(wmsLocations)
        .values({
          warehouseId,
          zoneId,
          code,
          name,
          structureType: String(body.structureType || 'ESTANTE_PICKING').toUpperCase(),
          locationType: String(body.locationType || 'PICKING').toUpperCase(),
          aisle: String(body.aisle || '01').toUpperCase(),
          rack: String(body.rack || '01').toUpperCase(),
          module: String(body.module || 'M1').toUpperCase(),
          level: String(body.level || 'N1').toUpperCase(),
          position: String(body.position || 'P1').toUpperCase(),
          maxWeightKg: Math.max(1, Number(body.maxWeightKg) || 1000),
          maxVolumeM3: Math.max(0.1, Number(body.maxVolumeM3) || 2.5),
          maxUnits: Math.max(1, Number(body.maxUnits) || 500),
          compatibilityClassCode: body.compatibilityClassCode
            ? String(body.compatibilityClassCode).toUpperCase()
            : null,
          allowsMixedSku: body.allowsMixedSku !== false,
          allowsMixedLot: Boolean(body.allowsMixedLot),
          routeSequence: Math.max(1, Number(body.routeSequence) || 100),
          priority: Math.max(1, Number(body.priority) || 50),
          status: String(body.status || 'ATIVA').toUpperCase(),
          barcode: `LOC-${code}`,
          checkDigit,
        })
        .returning();

      await tx.insert(wmsAuditLogs).values({
        entityType: 'LOCATION',
        entityId: loc.code,
        action: 'CREATE',
        newStateJson: JSON.stringify(loc),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: 'Criação de localização física hierárquica',
      });

      return loc;
    });

    res.status(201).json({ location: created });
  } catch (error: any) {
    if (error?.code === '23505') {
      res.status(409).json({ error: 'Já existe uma localização com este código.' });
      return;
    }
    handleApiError(res, error, 'Não foi possível criar a localização.');
  }
});

wmsRouter.post('/compatibility/rules', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const { classACode, classBCode, rule, reason } = req.body ?? {};
    const validRules: CompatibilityRuleType[] = ['ALLOWED', 'PROHIBITED', 'SEPARATED_ZONE'];

    if (!classACode || !classBCode || !validRules.includes(rule)) {
      res.status(400).json({ error: 'Classes A e B e tipo de regra válido são obrigatórios.' });
      return;
    }

    const [a, b] = canonicalClassPair(String(classACode), String(classBCode));
    if (a === b) {
      res.status(400).json({ error: 'A mesma classe é sempre compatível consigo própria.' });
      return;
    }

    const saved = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(wmsCompatibilityRules)
        .values({
          classACode: a,
          classBCode: b,
          rule,
          reason: String(reason || 'Regra configurada pelo gestor de armazém.').trim(),
        })
        .onConflictDoUpdate({
          target: [wmsCompatibilityRules.classACode, wmsCompatibilityRules.classBCode],
          set: {
            rule,
            reason: String(reason || 'Regra actualizada pelo gestor de armazém.').trim(),
          },
        })
        .returning();

      await tx.insert(wmsAuditLogs).values({
        entityType: 'COMPATIBILITY_RULE',
        entityId: `${a}::${b}`,
        action: 'UPSERT',
        newStateJson: JSON.stringify(row),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: row.reason,
      });

      return row;
    });

    res.json({ rule: saved });
  } catch (error) {
    handleApiError(res, error, 'Não foi possível guardar a regra de compatibilidade.');
  }
});

wmsRouter.post('/compatibility/validate', async (req: AuthRequest, res: Response) => {
  try {
    await resolveActor(req);
    const {
      productId,
      locationId,
      qty = 1,
      uomCode,
      stockStatus = 'DISPONIVEL',
    } = req.body ?? {};

    const prodId = Number(productId);
    const locId = Number(locationId);
    const quantity = Number(qty);

    if (!Number.isInteger(prodId) || !Number.isInteger(locId) || !Number.isFinite(quantity) || quantity <= 0) {
      res.status(400).json({ error: 'Artigo, localização e quantidade positiva são obrigatórios.' });
      return;
    }

    const [product] = await db.select().from(wmsProducts).where(eq(wmsProducts.id, prodId));
    const [location] = await db.select().from(wmsLocations).where(eq(wmsLocations.id, locId));
    if (!product || !location) {
      res.status(404).json({ error: 'Artigo ou localização não encontrados.' });
      return;
    }

    const [zone] = await db.select().from(wmsZones).where(eq(wmsZones.id, location.zoneId));
    const [uoms, classes, rules, existingBalances, allProducts] = await Promise.all([
      db.select().from(wmsProductUoms).where(eq(wmsProductUoms.productId, prodId)),
      db.select().from(wmsCompatibilityClasses),
      db.select().from(wmsCompatibilityRules),
      db.select().from(wmsInventoryBalances).where(eq(wmsInventoryBalances.locationId, locId)),
      db.select().from(wmsProducts),
    ]);

    const { baseQty } = toBaseUnit(
      quantity,
      String(uomCode || product.baseUom),
      product.baseUom,
      uoms as UomDefinition[]
    );

    const productMap = new Map(allProducts.map((p) => [p.id, p]));
    const activeBalances = existingBalances.filter((b) => b.physicalQty > 0);
    const existingProductsInLocation = activeBalances
      .map((b) => productMap.get(b.productId))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map((p) => ({
        productId: p.id,
        sku: p.sku,
        name: p.name,
        compatibilityClassCode: p.compatibilityClassCode,
      }));

    const validation = validateProductInLocation({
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
      },
      qtyBase: baseQty,
      stockStatus: String(stockStatus).toUpperCase(),
      location,
      zone,
      existingProductsInLocation,
      existingStatusesInLocation: activeBalances.map((b) => b.stockStatus),
      compatibilityClasses: classes,
      rules: rules.map((r) => ({
        classACode: r.classACode,
        classBCode: r.classBCode,
        rule: r.rule as CompatibilityRuleType,
        reason: r.reason,
      })),
    });

    res.json({
      validation,
      convertedBaseQty: baseQty,
      baseUom: product.baseUom,
    });
  } catch (error) {
    handleApiError(res, error, 'Erro ao validar compatibilidade física da localização.', 400);
  }
});

/* ============================================================================
   5. GESTÃO DE LPNs (HOMOGÉNEOS & MISTOS) E MOVIMENTAÇÃO POKA-YOKE
   ============================================================================ */
wmsRouter.post('/lpns', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const {
      code,
      lpnType = 'PALETE',
      locationId,
      costCenterId,
      lines = [],
    } = req.body ?? {};

    const locId = Number(locationId);
    if (!Number.isInteger(locId) || locId <= 0 || !Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'Localização válida e pelo menos uma linha de artigo são obrigatórias.' });
      return;
    }

    const lpnCode =
      String(code || '').trim().toUpperCase() ||
      `LPN-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    const result = await db.transaction(async (tx) => {
      const [location] = await tx.select().from(wmsLocations).where(eq(wmsLocations.id, locId));
      if (!location) throw new Error('Localização de destino não encontrada.');

      const [zone] = await tx.select().from(wmsZones).where(eq(wmsZones.id, location.zoneId));
      const [classes, rules, allProducts, allUoms, existingBalances] = await Promise.all([
        tx.select().from(wmsCompatibilityClasses),
        tx.select().from(wmsCompatibilityRules),
        tx.select().from(wmsProducts),
        tx.select().from(wmsProductUoms),
        tx.select().from(wmsInventoryBalances).where(eq(wmsInventoryBalances.locationId, locId)),
      ]);

      const productMap = new Map(allProducts.map((p) => [p.id, p]));
      const ruleSpecs = rules.map((r) => ({
        classACode: r.classACode,
        classBCode: r.classBCode,
        rule: r.rule as CompatibilityRuleType,
        reason: r.reason,
      }));

      const activeBalances = existingBalances.filter((b) => b.physicalQty > 0);
      const existingProductsInLoc = activeBalances
        .map((b) => productMap.get(b.productId))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .map((p) => ({
          productId: p.id,
          sku: p.sku,
          name: p.name,
          compatibilityClassCode: p.compatibilityClassCode,
        }));
      const existingStatusesInLoc = activeBalances.map((b) => b.stockStatus);

      // Validar cada linha cumulativamente (LPN Mix + Segregação Física + Capacidade)
      let runningWeight = location.currentWeightKg;
      let runningVolume = location.currentVolumeM3;
      let runningUnits = location.currentUnits;
      let lpnWeight = 0;
      let lpnVolume = 0;

      const resolvedLines: Array<{
        product: typeof wmsProducts.$inferSelect;
        qtyBase: number;
        uomCode: string;
        qtyInUom: number;
        stockStatus: string;
        costCenterId: number | null;
      }> = [];

      const lpnProductsSoFar: Array<{
        productId: number;
        sku: string;
        name: string;
        compatibilityClassCode: string;
        hazardous: boolean;
      }> = [];

      for (const rawLine of lines) {
        const prodId = Number(rawLine.productId);
        const qtyInUom = Number(rawLine.qty);
        const stockStatus = String(rawLine.stockStatus || 'DISPONIVEL').toUpperCase();

        const product = productMap.get(prodId);
        if (!product) throw new Error(`Artigo ID ${prodId} não encontrado.`);
        if (!Number.isFinite(qtyInUom) || qtyInUom <= 0) {
          throw new Error(`Quantidade inválida para o artigo ${product.sku}.`);
        }

        const prodUoms = allUoms.filter((u) => u.productId === prodId);
        const uomCode = String(rawLine.uomCode || product.baseUom).toUpperCase();
        const { baseQty } = toBaseUnit(qtyInUom, uomCode, product.baseUom, prodUoms);

        // Validar mistura no LPN
        const mixCheck = validateLpnMix({
          candidateProduct: product,
          existingProductsInLpn: lpnProductsSoFar,
          rules: ruleSpecs,
        });
        if (!mixCheck.allowed) {
          throw new Error(mixCheck.violations.join(' | '));
        }

        // Validar localização com ocupação acumulada
        const locCheck = validateProductInLocation({
          product: {
            ...product,
            allowedStructureTypes: parseStringArray(product.allowedStructureTypesJson),
          },
          qtyBase: baseQty,
          stockStatus,
          location: {
            ...location,
            currentWeightKg: runningWeight,
            currentVolumeM3: runningVolume,
            currentUnits: runningUnits,
          },
          zone,
          existingProductsInLocation: [
            ...existingProductsInLoc,
            ...lpnProductsSoFar.map((p) => ({
              productId: p.productId,
              sku: p.sku,
              name: p.name,
              compatibilityClassCode: p.compatibilityClassCode,
            })),
          ],
          existingStatusesInLocation: [
            ...existingStatusesInLoc,
            ...resolvedLines.map((l) => l.stockStatus),
          ],
          compatibilityClasses: classes,
          rules: ruleSpecs,
        });

        if (!locCheck.allowed) {
          throw new Error(locCheck.violations.join(' | '));
        }

        const addedW = baseQty * product.unitWeightKg;
        const addedV = baseQty * product.volumeM3;
        runningWeight += addedW;
        runningVolume += addedV;
        runningUnits += baseQty;
        lpnWeight += addedW;
        lpnVolume += addedV;

        lpnProductsSoFar.push({
          productId: product.id,
          sku: product.sku,
          name: product.name,
          compatibilityClassCode: product.compatibilityClassCode,
          hazardous: product.hazardous,
        });

        resolvedLines.push({
          product,
          qtyBase: baseQty,
          uomCode,
          qtyInUom,
          stockStatus,
          costCenterId: rawLine.costCenterId
            ? Number(rawLine.costCenterId)
            : costCenterId
            ? Number(costCenterId)
            : product.defaultCostCenterId,
        });
      }

      const uniqueSkuCount = new Set(resolvedLines.map((l) => l.product.id)).size;
      const [createdLpn] = await tx
        .insert(wmsLpns)
        .values({
          code: lpnCode,
          lpnType: String(lpnType).toUpperCase(),
          isMixed: uniqueSkuCount > 1,
          warehouseId: location.warehouseId,
          locationId: location.id,
          status: 'ARMAZENADO',
          totalWeightKg: Number(lpnWeight.toFixed(3)),
          totalVolumeM3: Number(lpnVolume.toFixed(5)),
          costCenterId: costCenterId ? Number(costCenterId) : resolvedLines[0].costCenterId,
          createdBy: actor.name,
        })
        .returning();

      for (const ln of resolvedLines) {
        await tx.insert(wmsLpnContents).values({
          lpnId: createdLpn.id,
          productId: ln.product.id,
          quantityBase: ln.qtyBase,
          uomCode: ln.uomCode,
          stockStatus: ln.stockStatus,
          costCenterId: ln.costCenterId,
          unitCostAoa: ln.product.averageUnitCostAoa,
        });

        await tx.insert(wmsInventoryBalances).values({
          productId: ln.product.id,
          warehouseId: location.warehouseId,
          locationId: location.id,
          lpnId: createdLpn.id,
          costCenterId: ln.costCenterId,
          stockStatus: ln.stockStatus,
          physicalQty: ln.qtyBase,
          reservedQty: 0,
          unitCostAoa: ln.product.averageUnitCostAoa,
        });

        const txNum = buildTxNumber('WMS-LPN');
        await tx.insert(wmsInventoryTransactions).values({
          transactionNumber: txNum,
          txType: 'RECEPCAO',
          productId: ln.product.id,
          warehouseId: location.warehouseId,
          toLocationId: location.id,
          lpnId: createdLpn.id,
          costCenterId: ln.costCenterId,
          documentRef: createdLpn.code,
          beforeQty: 0,
          deltaQty: ln.qtyBase,
          afterQty: ln.qtyBase,
          uomCode: ln.uomCode,
          qtyInUom: ln.qtyInUom,
          unitCostAoa: ln.product.averageUnitCostAoa,
          totalCostAoa: Math.round(ln.qtyBase * ln.product.averageUnitCostAoa),
          stockStatus: ln.stockStatus,
          actorUid: actor.uid,
          actorName: actor.name,
          notes: `Criação de LPN ${createdLpn.isMixed ? 'Misto' : 'Homogéneo'} em ${location.code}`,
        });
      }

      await tx
        .update(wmsLocations)
        .set({
          currentWeightKg: Number(runningWeight.toFixed(3)),
          currentVolumeM3: Number(runningVolume.toFixed(5)),
          currentUnits: Number(runningUnits.toFixed(3)),
        })
        .where(eq(wmsLocations.id, location.id));

      await tx.insert(wmsDomainEvents).values({
        eventType: 'LPN_CREATED',
        aggregateType: 'LPN',
        aggregateId: createdLpn.code,
        payloadJson: JSON.stringify({
          lpnCode: createdLpn.code,
          isMixed: createdLpn.isMixed,
          locationCode: location.code,
          lineCount: resolvedLines.length,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'DISPATCHED',
        processedAt: new Date(),
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'LPN',
        entityId: createdLpn.code,
        action: 'CREATE',
        newStateJson: JSON.stringify({ lpn: createdLpn, lines: resolvedLines.length }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: 'Criação de unidade logística LPN com validação de segregação',
      });

      return createdLpn;
    });

    res.status(201).json({ lpn: result });
  } catch (error: any) {
    if (error?.code === '23505') {
      res.status(409).json({ error: 'Já existe um LPN com este código.' });
      return;
    }
    handleApiError(res, error, 'Não foi possível criar o LPN.', 400);
  }
});

wmsRouter.post('/lpns/:id/move', async (req: AuthRequest, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const lpnId = Number(req.params.id);
    const { targetLocationId, checkDigit } = req.body ?? {};
    const destId = Number(targetLocationId);

    if (!Number.isInteger(lpnId) || lpnId <= 0 || !Number.isInteger(destId) || destId <= 0) {
      res.status(400).json({ error: 'LPN e localização de destino são obrigatórios.' });
      return;
    }

    const moved = await db.transaction(async (tx) => {
      const [lpn] = await tx.select().from(wmsLpns).where(eq(wmsLpns.id, lpnId));
      if (!lpn) throw new Error('LPN não encontrado.');
      if (lpn.locationId === destId) throw new Error('O LPN já se encontra nesta localização.');

      const [targetLoc] = await tx.select().from(wmsLocations).where(eq(wmsLocations.id, destId));
      if (!targetLoc) throw new Error('Localização de destino não encontrada.');

      // Verificação Poka-Yoke do Dígito de Controlo
      if (checkDigit !== undefined && String(checkDigit).trim() !== '') {
        if (String(checkDigit).trim() !== targetLoc.checkDigit) {
          throw new Error(
            `Dígito de verificação Poka-Yoke incorrecto para ${targetLoc.code}. Confirme a etiqueta física da localização.`
          );
        }
      }

      const [targetZone] = await tx
        .select()
        .from(wmsZones)
        .where(eq(wmsZones.id, targetLoc.zoneId));

      const [contents, classes, rules, allProducts, targetBalances] = await Promise.all([
        tx.select().from(wmsLpnContents).where(eq(wmsLpnContents.lpnId, lpn.id)),
        tx.select().from(wmsCompatibilityClasses),
        tx.select().from(wmsCompatibilityRules),
        tx.select().from(wmsProducts),
        tx.select().from(wmsInventoryBalances).where(eq(wmsInventoryBalances.locationId, destId)),
      ]);

      if (contents.length === 0) {
        throw new Error('LPN vazio não possui conteúdo para movimentação.');
      }

      const productMap = new Map(allProducts.map((p) => [p.id, p]));
      const ruleSpecs = rules.map((r) => ({
        classACode: r.classACode,
        classBCode: r.classBCode,
        rule: r.rule as CompatibilityRuleType,
        reason: r.reason,
      }));

      const activeTargetBalances = targetBalances.filter((b) => b.physicalQty > 0);
      const existingProductsInTarget = activeTargetBalances
        .map((b) => productMap.get(b.productId))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .map((p) => ({
          productId: p.id,
          sku: p.sku,
          name: p.name,
          compatibilityClassCode: p.compatibilityClassCode,
        }));
      const existingStatusesInTarget = activeTargetBalances.map((b) => b.stockStatus);

      let runningW = targetLoc.currentWeightKg;
      let runningV = targetLoc.currentVolumeM3;
      let runningU = targetLoc.currentUnits;
      let movedUnits = 0;

      for (const line of contents) {
        const product = productMap.get(line.productId);
        if (!product) throw new Error(`Artigo ID ${line.productId} não encontrado.`);

        const check = validateProductInLocation({
          product: {
            ...product,
            allowedStructureTypes: parseStringArray(product.allowedStructureTypesJson),
          },
          qtyBase: line.quantityBase,
          stockStatus: line.stockStatus,
          location: {
            ...targetLoc,
            currentWeightKg: runningW,
            currentVolumeM3: runningV,
            currentUnits: runningU,
          },
          zone: targetZone,
          existingProductsInLocation: existingProductsInTarget,
          existingStatusesInLocation: existingStatusesInTarget,
          compatibilityClasses: classes,
          rules: ruleSpecs,
        });

        if (!check.allowed) {
          throw new Error(check.violations.join(' | '));
        }

        runningW += line.quantityBase * product.unitWeightKg;
        runningV += line.quantityBase * product.volumeM3;
        runningU += line.quantityBase;
        movedUnits += line.quantityBase;
      }

      // Actualizar ocupação da localização de origem
      const fromLocationId = lpn.locationId;
      if (fromLocationId) {
        const [fromLoc] = await tx
          .select()
          .from(wmsLocations)
          .where(eq(wmsLocations.id, fromLocationId));
        if (fromLoc) {
          await tx
            .update(wmsLocations)
            .set({
              currentWeightKg: Math.max(0, Number((fromLoc.currentWeightKg - lpn.totalWeightKg).toFixed(3))),
              currentVolumeM3: Math.max(0, Number((fromLoc.currentVolumeM3 - lpn.totalVolumeM3).toFixed(5))),
              currentUnits: Math.max(0, Number((fromLoc.currentUnits - movedUnits).toFixed(3))),
            })
            .where(eq(wmsLocations.id, fromLocationId));
        }
      }

      // Actualizar ocupação da localização de destino
      await tx
        .update(wmsLocations)
        .set({
          currentWeightKg: Number(runningW.toFixed(3)),
          currentVolumeM3: Number(runningV.toFixed(5)),
          currentUnits: Number(runningU.toFixed(3)),
        })
        .where(eq(wmsLocations.id, targetLoc.id));

      // Mover LPN e seus saldos
      const [updatedLpn] = await tx
        .update(wmsLpns)
        .set({
          locationId: targetLoc.id,
          updatedAt: new Date(),
        })
        .where(eq(wmsLpns.id, lpn.id))
        .returning();

      await tx
        .update(wmsInventoryBalances)
        .set({
          locationId: targetLoc.id,
          updatedAt: new Date(),
        })
        .where(and(eq(wmsInventoryBalances.lpnId, lpn.id)));

      // Registar ledger imutável por linha movida
      for (const line of contents) {
        const txNum = buildTxNumber('WMS-MOV');
        await tx.insert(wmsInventoryTransactions).values({
          transactionNumber: txNum,
          txType: 'MOVIMENTO',
          productId: line.productId,
          warehouseId: targetLoc.warehouseId,
          fromLocationId: fromLocationId ?? null,
          toLocationId: targetLoc.id,
          lpnId: lpn.id,
          lotId: line.lotId,
          costCenterId: line.costCenterId,
          documentRef: lpn.code,
          beforeQty: line.quantityBase,
          deltaQty: 0,
          afterQty: line.quantityBase,
          uomCode: line.uomCode,
          qtyInUom: line.quantityBase,
          unitCostAoa: line.unitCostAoa,
          totalCostAoa: Math.round(line.quantityBase * line.unitCostAoa),
          stockStatus: line.stockStatus,
          actorUid: actor.uid,
          actorName: actor.name,
          notes: `Transferência validada do LPN ${lpn.code} para ${targetLoc.code} (Check-Digit ${targetLoc.checkDigit})`,
        });
      }

      await tx.insert(wmsDomainEvents).values({
        eventType: 'STOCK_MOVED',
        aggregateType: 'LPN',
        aggregateId: lpn.code,
        payloadJson: JSON.stringify({
          lpnCode: lpn.code,
          fromLocationId,
          toLocationId: targetLoc.id,
          toLocationCode: targetLoc.code,
          lineCount: contents.length,
        }),
        actorUid: actor.uid,
        actorName: actor.name,
        outboxStatus: 'DISPATCHED',
        processedAt: new Date(),
      });

      await tx.insert(wmsAuditLogs).values({
        entityType: 'LPN',
        entityId: lpn.code,
        action: 'MOVE',
        previousStateJson: JSON.stringify({ locationId: fromLocationId }),
        newStateJson: JSON.stringify({ locationId: targetLoc.id, locationCode: targetLoc.code }),
        actorUid: actor.uid,
        actorName: actor.name,
        reason: 'Movimentação física de LPN com validação de segregação e Poka-Yoke',
      });

      return updatedLpn;
    });

    res.json({ lpn: moved });
  } catch (error) {
    handleApiError(res, error, 'Movimentação de LPN bloqueada pelas regras WMS.', 400);
  }
});
