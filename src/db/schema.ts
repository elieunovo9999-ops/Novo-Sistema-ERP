import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  doublePrecision,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

/* ============================================================================
   1. UTILIZADORES & CONTROLO DE ACESSO WMS (VINCULADO A FIREBASE AUTH)
   ============================================================================ */

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  wmsRole: text('wms_role').notNull().default('GESTOR_ARMAZEM'),
  department: text('department').notNull().default('ARMAZEM_CENTRAL'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/* ============================================================================
   2. ARQUITECTURA FÍSICA DO ARMAZÉM (ARMAZÉNS, ZONAS, LOCALIZAÇÕES)
   ============================================================================ */

export const wmsWarehouses = pgTable('wms_warehouses', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  address: text('address').notNull(),
  province: text('province').notNull().default('Luanda'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wmsZones = pgTable(
  'wms_zones',
  {
    id: serial('id').primaryKey(),
    warehouseId: integer('warehouse_id')
      .notNull()
      .references(() => wmsWarehouses.id),
    code: text('code').notNull(),
    name: text('name').notNull(),
    zoneType: text('zone_type').notNull(), // RECEPCAO | INSPECCAO | QUARENTENA | PULMAO | PICKING | CONSOLIDACAO | PACKING | STAGING | EXPEDICAO | DEVOLUCAO
    temperatureControlled: boolean('temperature_controlled').notNull().default(false),
    humidityControlled: boolean('humidity_controlled').notNull().default(false),
    ventilationRequired: boolean('ventilation_required').notNull().default(false),
    hazmatApproved: boolean('hazmat_approved').notNull().default(false),
    securityLevel: text('security_level').notNull().default('STANDARD'), // STANDARD | RESTRICTED | HIGH_SECURITY
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wms_zones_wh_code_uidx').on(table.warehouseId, table.code)]
);

export const wmsCompatibilityClasses = pgTable('wms_compatibility_classes', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  colorHex: text('color_hex').notNull().default('#06B6D4'),
  requiresHazmatZone: boolean('requires_hazmat_zone').notNull().default(false),
  requiresVentilation: boolean('requires_ventilation').notNull().default(false),
  requiresTempControl: boolean('requires_temp_control').notNull().default(false),
  requiresHumidityControl: boolean('requires_humidity_control').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wmsCompatibilityRules = pgTable(
  'wms_compatibility_rules',
  {
    id: serial('id').primaryKey(),
    classACode: text('class_a_code')
      .notNull()
      .references(() => wmsCompatibilityClasses.code),
    classBCode: text('class_b_code')
      .notNull()
      .references(() => wmsCompatibilityClasses.code),
    rule: text('rule').notNull(), // ALLOWED | PROHIBITED | SEPARATED_ZONE
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wms_compat_pair_uidx').on(table.classACode, table.classBCode)]
);

export const wmsLocations = pgTable(
  'wms_locations',
  {
    id: serial('id').primaryKey(),
    warehouseId: integer('warehouse_id')
      .notNull()
      .references(() => wmsWarehouses.id),
    zoneId: integer('zone_id')
      .notNull()
      .references(() => wmsZones.id),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    structureType: text('structure_type').notNull(), // ESTANTE_SELECTIVA | ESTANTE_PICKING | MEZANINO | CANTILEVER | CHAO | BLOCOS | ARMARIO_SEGURO | ARMARIO_QUIMICOS | ESTANTE_PEQUENOS | ZONA_PALETES
    locationType: text('location_type').notNull(), // RECEPCAO | INSPECCAO | QUARENTENA | PULMAO | PICKING | CONSOLIDACAO | PACKING | STAGING | EXPEDICAO | DEVOLUCAO | BLOQUEADA
    aisle: text('aisle').notNull().default('00'),
    rack: text('rack').notNull().default('00'),
    module: text('module').notNull().default('00'),
    level: text('level').notNull().default('00'),
    position: text('position').notNull().default('00'),
    maxWeightKg: doublePrecision('max_weight_kg').notNull().default(1000),
    maxVolumeM3: doublePrecision('max_volume_m3').notNull().default(2.5),
    maxUnits: doublePrecision('max_units').notNull().default(500),
    currentWeightKg: doublePrecision('current_weight_kg').notNull().default(0),
    currentVolumeM3: doublePrecision('current_volume_m3').notNull().default(0),
    currentUnits: doublePrecision('current_units').notNull().default(0),
    compatibilityClassCode: text('compatibility_class_code').references(
      () => wmsCompatibilityClasses.code
    ),
    allowsMixedSku: boolean('allows_mixed_sku').notNull().default(true),
    allowsMixedLot: boolean('allows_mixed_lot').notNull().default(false),
    routeSequence: integer('route_sequence').notNull().default(100),
    priority: integer('priority').notNull().default(50),
    status: text('status').notNull().default('ATIVA'), // ATIVA | CHEIA | RESERVADA | BLOQUEADA | MANUTENCAO
    barcode: text('barcode').notNull().unique(),
    checkDigit: text('check_digit').notNull(),
    restrictionsJson: text('restrictions_json').notNull().default('{}'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('wms_loc_zone_idx').on(table.zoneId),
    index('wms_loc_type_idx').on(table.locationType),
  ]
);

/* ============================================================================
   3. CATEGORIAS DINÂMICAS, CENTROS DE CUSTO & FORNECEDORES
   ============================================================================ */

export const wmsCategories = pgTable('wms_categories', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  departmentScope: text('department_scope').notNull(), // OFICINA | ESCRITORIO_RH | GRAFICA | MANUTENCAO_GERAL | GERAL
  description: text('description').notNull().default(''),
  defaultRotationPolicy: text('default_rotation_policy').notNull().default('FIFO'), // FIFO | FEFO
  defaultCompatibilityClassCode: text('default_compatibility_class_code')
    .notNull()
    .references(() => wmsCompatibilityClasses.code),
  requiresLotByDefault: boolean('requires_lot_by_default').notNull().default(false),
  requiresSerialByDefault: boolean('requires_serial_by_default').notNull().default(false),
  tracksExpiryByDefault: boolean('tracks_expiry_by_default').notNull().default(false),
  defaultMinShelfLifeDays: integer('default_min_shelf_life_days').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wmsCostCenters = pgTable('wms_cost_centers', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  department: text('department').notNull(), // OFICINA | RH | ADMINISTRACAO | ESCRITORIO | GRAFICA | MANUTENCAO_GERAL | FROTA | APROVISIONAMENTO
  vehiclePlate: text('vehicle_plate'),
  ownerName: text('owner_name').notNull().default('Direção Operacional'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wmsSuppliers = pgTable('wms_suppliers', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  taxId: text('tax_id').notNull(),
  contactEmail: text('contact_email').notNull().default(''),
  contactPhone: text('contact_phone').notNull().default(''),
  address: text('address').notNull().default(''),
  paymentTerms: text('payment_terms').notNull().default('30 Dias'),
  paymentTermsDays: integer('payment_terms_days').notNull().default(30),
  suppliedCategoriesJson: text('supplied_categories_json').notNull().default('[]'),
  rating: integer('rating').notNull().default(5),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/* ============================================================================
   4. CADASTRO UNIVERSAL DE ARTIGOS (SKU) & HIERARQUIA UOM
   ============================================================================ */

export const wmsProducts = pgTable(
  'wms_products',
  {
    id: serial('id').primaryKey(),
    internalCode: text('internal_code').notNull().unique(),
    sku: text('sku').notNull().unique(),
    barcode: text('barcode'),
    altCode: text('alt_code'),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    categoryId: integer('category_id')
      .notNull()
      .references(() => wmsCategories.id),
    subcategory: text('subcategory').notNull().default('Geral'),
    brand: text('brand').notNull().default(''),
    model: text('model').notNull().default(''),
    manufacturer: text('manufacturer').notNull().default(''),
    manufacturerRef: text('manufacturer_ref').notNull().default(''),
    photoUrl: text('photo_url'),

    // Unidades & Dimensões Físicas
    baseUom: text('base_uom').notNull().default('UN'),
    unitWeightKg: doublePrecision('unit_weight_kg').notNull().default(0.5),
    heightCm: doublePrecision('height_cm').notNull().default(10),
    widthCm: doublePrecision('width_cm').notNull().default(10),
    lengthCm: doublePrecision('length_cm').notNull().default(10),
    volumeM3: doublePrecision('volume_m3').notNull().default(0.001),
    packagingType: text('packaging_type').notNull().default('CAIXA'),
    qtyPerPack: doublePrecision('qty_per_pack').notNull().default(1),
    qtyPerCase: doublePrecision('qty_per_case').notNull().default(1),
    qtyPerPallet: doublePrecision('qty_per_pallet').notNull().default(1),

    // Regras Físicas, Ambientais & Qualidade
    stackable: boolean('stackable').notNull().default(true),
    fragile: boolean('fragile').notNull().default(false),
    tempSensitive: boolean('temp_sensitive').notNull().default(false),
    humiditySensitive: boolean('humidity_sensitive').notNull().default(false),
    hazardous: boolean('hazardous').notNull().default(false),
    requiresVentilation: boolean('requires_ventilation').notNull().default(false),
    securityRequirements: text('security_requirements').notNull().default('STANDARD'),

    // Rastreabilidade & Rotação
    requiresLot: boolean('requires_lot').notNull().default(false),
    requiresSerial: boolean('requires_serial').notNull().default(false),
    tracksExpiry: boolean('tracks_expiry').notNull().default(false),
    minShelfLifeDays: integer('min_shelf_life_days').notNull().default(0),
    rotationPolicy: text('rotation_policy').notNull().default('FIFO'), // FIFO | FEFO
    abcClass: text('abc_class').notNull().default('B'), // A | B | C

    // Segregação & Armazenagem
    compatibilityClassCode: text('compatibility_class_code')
      .notNull()
      .references(() => wmsCompatibilityClasses.code),
    allowedStructureTypesJson: text('allowed_structure_types_json').notNull().default('[]'),
    defaultCostCenterId: integer('default_cost_center_id').references(() => wmsCostCenters.id),
    preferredSupplierId: integer('preferred_supplier_id').references(() => wmsSuppliers.id),
    compatibleModelsJson: text('compatible_models_json').notNull().default('[]'),

    // Parâmetros de Stock & Custo
    minPickingQty: doublePrecision('min_picking_qty').notNull().default(5),
    maxPickingQty: doublePrecision('max_picking_qty').notNull().default(25),
    minStock: doublePrecision('min_stock').notNull().default(10),
    maxStock: doublePrecision('max_stock').notNull().default(100),
    safetyStock: doublePrecision('safety_stock').notNull().default(5),
    averageUnitCostAoa: doublePrecision('average_unit_cost_aoa').notNull().default(0),
    lastPurchasePriceAoa: doublePrecision('last_purchase_price_aoa').notNull().default(0),

    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('wms_prod_cat_idx').on(table.categoryId),
    index('wms_prod_compat_idx').on(table.compatibilityClassCode),
  ]
);

export const wmsProductUoms = pgTable(
  'wms_product_uoms',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id, { onDelete: 'cascade' }),
    uomCode: text('uom_code').notNull(), // FOLHA | RESMA | CAIXA | PALETE | LITRO | BIDAO | TAMBOR | UN | JG | PAR | METRO | ROLO
    uomName: text('uom_name').notNull(),
    factorToBase: doublePrecision('factor_to_base').notNull(), // Quantas unidades base equivalem a 1 desta UOM
    allowsFractional: boolean('allows_fractional').notNull().default(false),
    barcode: text('barcode'),
    isDefaultInbound: boolean('is_default_inbound').notNull().default(false),
    isDefaultOutbound: boolean('is_default_outbound').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wms_prod_uom_uidx').on(table.productId, table.uomCode)]
);

/* ============================================================================
   5. LOTES, LPN (LICENSE PLATE NUMBER), SALDOS & LEDGER IMUTÁVEL
   ============================================================================ */

export const wmsLots = pgTable(
  'wms_lots',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id),
    lotNumber: text('lot_number').notNull(),
    manufactureDate: text('manufacture_date'),
    expiryDate: text('expiry_date'),
    receivedAt: timestamp('received_at').defaultNow().notNull(),
    qualityStatus: text('quality_status').notNull().default('APROVADO'), // APROVADO | QUARENTENA | INSPECCAO | BLOQUEADO | EXPIRADO | REJEITADO
    supplierId: integer('supplier_id').references(() => wmsSuppliers.id),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wms_lot_prod_num_uidx').on(table.productId, table.lotNumber)]
);

export const wmsLpns = pgTable(
  'wms_lpns',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    lpnType: text('lpn_type').notNull().default('PALETE'), // PALETE | CAIXA | CONTENTOR | TOTE | TAMBOR
    isMixed: boolean('is_mixed').notNull().default(false),
    warehouseId: integer('warehouse_id')
      .notNull()
      .references(() => wmsWarehouses.id),
    locationId: integer('location_id').references(() => wmsLocations.id),
    status: text('status').notNull().default('ARMAZENADO'), // ABERTO | SELADO | EM_PUTAWAY | ARMAZENADO | EM_PICKING | STAGING | EXPEDIDO | BLOQUEADO | VAZIO
    totalWeightKg: doublePrecision('total_weight_kg').notNull().default(0),
    totalVolumeM3: doublePrecision('total_volume_m3').notNull().default(0),
    costCenterId: integer('cost_center_id').references(() => wmsCostCenters.id),
    createdBy: text('created_by').notNull().default('Sistema WMS'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('wms_lpn_loc_idx').on(table.locationId)]
);

export const wmsLpnContents = pgTable(
  'wms_lpn_contents',
  {
    id: serial('id').primaryKey(),
    lpnId: integer('lpn_id')
      .notNull()
      .references(() => wmsLpns.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id),
    lotId: integer('lot_id').references(() => wmsLots.id),
    serialNumber: text('serial_number'),
    quantityBase: doublePrecision('quantity_base').notNull(),
    uomCode: text('uom_code').notNull().default('UN'),
    stockStatus: text('stock_status').notNull().default('DISPONIVEL'),
    costCenterId: integer('cost_center_id').references(() => wmsCostCenters.id),
    unitCostAoa: doublePrecision('unit_cost_aoa').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('wms_lpnc_lpn_idx').on(table.lpnId),
    index('wms_lpnc_prod_idx').on(table.productId),
  ]
);

export const wmsInventoryBalances = pgTable(
  'wms_inventory_balances',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id),
    warehouseId: integer('warehouse_id')
      .notNull()
      .references(() => wmsWarehouses.id),
    locationId: integer('location_id')
      .notNull()
      .references(() => wmsLocations.id),
    lpnId: integer('lpn_id').references(() => wmsLpns.id),
    lotId: integer('lot_id').references(() => wmsLots.id),
    serialNumber: text('serial_number'),
    costCenterId: integer('cost_center_id').references(() => wmsCostCenters.id),
    stockStatus: text('stock_status').notNull().default('DISPONIVEL'), // DISPONIVEL | RESERVADO | BLOQUEADO | QUARENTENA | INSPECCAO | EM_TRANSITO | EM_PICKING | STAGING | DANIFICADO | EXPIRADO
    physicalQty: doublePrecision('physical_qty').notNull().default(0),
    reservedQty: doublePrecision('reserved_qty').notNull().default(0),
    unitCostAoa: doublePrecision('unit_cost_aoa').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('wms_bal_prod_idx').on(table.productId),
    index('wms_bal_loc_idx').on(table.locationId),
    index('wms_bal_status_idx').on(table.stockStatus),
  ]
);

export const wmsInventoryTransactions = pgTable(
  'wms_inventory_transactions',
  {
    id: serial('id').primaryKey(),
    transactionNumber: text('transaction_number').notNull().unique(),
    idempotencyKey: text('idempotency_key').unique(),
    txType: text('tx_type').notNull(), // RECEPCAO | PUTAWAY | MOVIMENTO | RESERVA | PICKING | EXPEDICAO | ENTREGA_INTERNA | TRANSFERENCIA | DEVOLUCAO | AJUSTE | BLOQUEIO | LIBERTACAO
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id),
    warehouseId: integer('warehouse_id')
      .notNull()
      .references(() => wmsWarehouses.id),
    fromLocationId: integer('from_location_id').references(() => wmsLocations.id),
    toLocationId: integer('to_location_id').references(() => wmsLocations.id),
    lpnId: integer('lpn_id').references(() => wmsLpns.id),
    lotId: integer('lot_id').references(() => wmsLots.id),
    serialNumber: text('serial_number'),
    costCenterId: integer('cost_center_id').references(() => wmsCostCenters.id),
    department: text('department'),
    workOrderId: text('work_order_id'),
    vehiclePlate: text('vehicle_plate'),
    documentRef: text('document_ref').notNull().default(''),
    beforeQty: doublePrecision('before_qty').notNull().default(0),
    deltaQty: doublePrecision('delta_qty').notNull(),
    afterQty: doublePrecision('after_qty').notNull().default(0),
    uomCode: text('uom_code').notNull().default('UN'),
    qtyInUom: doublePrecision('qty_in_uom').notNull().default(0),
    unitCostAoa: doublePrecision('unit_cost_aoa').notNull().default(0),
    totalCostAoa: doublePrecision('total_cost_aoa').notNull().default(0),
    stockStatus: text('stock_status').notNull().default('DISPONIVEL'),
    actorUid: text('actor_uid').notNull(),
    actorName: text('actor_name').notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('wms_tx_prod_idx').on(table.productId),
    index('wms_tx_type_idx').on(table.txType),
    index('wms_tx_created_idx').on(table.createdAt),
  ]
);

/* ============================================================================
   6. EVENTOS DE DOMÍNIO, OUTBOX TRANSACCIONAL, IDEMPOTÊNCIA & AUDITORIA
   ============================================================================ */

export const wmsDomainEvents = pgTable(
  'wms_domain_events',
  {
    id: serial('id').primaryKey(),
    eventType: text('event_type').notNull(),
    aggregateType: text('aggregate_type').notNull(),
    aggregateId: text('aggregate_id').notNull(),
    payloadJson: text('payload_json').notNull(),
    actorUid: text('actor_uid').notNull(),
    actorName: text('actor_name').notNull(),
    outboxStatus: text('outbox_status').notNull().default('PENDING'), // PENDING | DISPATCHED | FAILED
    retryCount: integer('retry_count').notNull().default(0),
    lastError: text('last_error'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    processedAt: timestamp('processed_at'),
  },
  (table) => [
    index('wms_evt_type_idx').on(table.eventType),
    index('wms_evt_outbox_idx').on(table.outboxStatus),
  ]
);

export const wmsIdempotencyRecords = pgTable('wms_idempotency_records', {
  id: serial('id').primaryKey(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  operation: text('operation').notNull(),
  requestHash: text('request_hash').notNull(),
  responseJson: text('response_json').notNull(),
  statusCode: integer('status_code').notNull().default(200),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wmsAuditLogs = pgTable(
  'wms_audit_logs',
  {
    id: serial('id').primaryKey(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    previousStateJson: text('previous_state_json'),
    newStateJson: text('new_state_json'),
    actorUid: text('actor_uid').notNull(),
    actorName: text('actor_name').notNull(),
    reason: text('reason').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('wms_audit_entity_idx').on(table.entityType, table.entityId)]
);

/* ============================================================================
   7. ETAPA 3 — RECEPÇÃO CEGA, PUTAWAY DIRIGIDO, REPOSIÇÃO & CONTAGEM CÍCLICA
   ============================================================================ */

export const wmsReceipts = pgTable(
  'wms_receipts',
  {
    id: serial('id').primaryKey(),
    receiptNumber: text('receipt_number').notNull().unique(),
    poNumber: text('po_number').notNull().default(''),
    invoiceNumber: text('invoice_number').notNull().default(''),
    supplierId: integer('supplier_id')
      .notNull()
      .references(() => wmsSuppliers.id),
    warehouseId: integer('warehouse_id')
      .notNull()
      .references(() => wmsWarehouses.id),
    costCenterId: integer('cost_center_id').references(() => wmsCostCenters.id),
    blindReceiving: boolean('blind_receiving').notNull().default(true),
    status: text('status').notNull().default('AGUARDANDO'), // AGUARDANDO | EM_CONFERENCIA | DIVERGENTE | CONCLUIDA | CANCELADA
    expectedTotalAoa: doublePrecision('expected_total_aoa').notNull().default(0),
    receivedBy: text('received_by'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('wms_rcpt_status_idx').on(table.status)]
);

export const wmsReceiptLines = pgTable(
  'wms_receipt_lines',
  {
    id: serial('id').primaryKey(),
    receiptId: integer('receipt_id')
      .notNull()
      .references(() => wmsReceipts.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id),
    uomCode: text('uom_code').notNull().default('UN'),
    expectedQtyInUom: doublePrecision('expected_qty_in_uom').notNull(),
    expectedQtyBase: doublePrecision('expected_qty_base').notNull(),
    receivedQtyInUom: doublePrecision('received_qty_in_uom').notNull().default(0),
    receivedQtyBase: doublePrecision('received_qty_base').notNull().default(0),
    discrepancyQtyBase: doublePrecision('discrepancy_qty_base').notNull().default(0),
    discrepancyReason: text('discrepancy_reason').notNull().default(''),
    unitCostAoa: doublePrecision('unit_cost_aoa').notNull().default(0),
    lotNumber: text('lot_number'),
    expiryDate: text('expiry_date'),
    shelfLifeDaysRemaining: integer('shelf_life_days_remaining'),
    qualityAction: text('quality_action').notNull().default('PENDENTE'), // PENDENTE | APROVADO | QUARENTENA | REJEITADO
    lpnId: integer('lpn_id').references(() => wmsLpns.id),
    status: text('status').notNull().default('PENDENTE'), // PENDENTE | CONFERIDO | DIVERGENTE | QUARENTENA
    confirmedAt: timestamp('confirmed_at'),
  },
  (table) => [index('wms_rcpt_line_rcpt_idx').on(table.receiptId)]
);

export const wmsPutawayTasks = pgTable(
  'wms_putaway_tasks',
  {
    id: serial('id').primaryKey(),
    taskNumber: text('task_number').notNull().unique(),
    receiptId: integer('receipt_id').references(() => wmsReceipts.id),
    lpnId: integer('lpn_id')
      .notNull()
      .references(() => wmsLpns.id),
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id),
    lotId: integer('lot_id').references(() => wmsLots.id),
    quantityBase: doublePrecision('quantity_base').notNull(),
    uomCode: text('uom_code').notNull().default('UN'),
    stockStatus: text('stock_status').notNull().default('DISPONIVEL'),
    fromLocationId: integer('from_location_id')
      .notNull()
      .references(() => wmsLocations.id),
    suggestedLocationId: integer('suggested_location_id').references(() => wmsLocations.id),
    actualLocationId: integer('actual_location_id').references(() => wmsLocations.id),
    suggestionScore: integer('suggestion_score').notNull().default(0),
    suggestionReason: text('suggestion_reason').notNull().default(''),
    overrideReason: text('override_reason').notNull().default(''),
    status: text('status').notNull().default('PENDENTE'), // PENDENTE | EM_CURSO | CONCLUIDA | CANCELADA
    assignedTo: text('assigned_to'),
    completedBy: text('completed_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('wms_put_status_idx').on(table.status)]
);

export const wmsReplenishmentTasks = pgTable(
  'wms_replenishment_tasks',
  {
    id: serial('id').primaryKey(),
    taskNumber: text('task_number').notNull().unique(),
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id),
    lotId: integer('lot_id').references(() => wmsLots.id),
    fromLocationId: integer('from_location_id')
      .notNull()
      .references(() => wmsLocations.id),
    toLocationId: integer('to_location_id')
      .notNull()
      .references(() => wmsLocations.id),
    quantityBase: doublePrecision('quantity_base').notNull(),
    triggerReason: text('trigger_reason').notNull().default('MIN_PICKING'), // MIN_PICKING | WAVE_DEMAND | MANUAL
    priority: text('priority').notNull().default('NORMAL'), // BAIXA | NORMAL | ALTA | URGENTE
    status: text('status').notNull().default('PENDENTE'), // PENDENTE | EM_CURSO | CONCLUIDA | CANCELADA
    assignedTo: text('assigned_to'),
    completedBy: text('completed_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('wms_rep_status_idx').on(table.status)]
);

export const wmsCycleCounts = pgTable(
  'wms_cycle_counts',
  {
    id: serial('id').primaryKey(),
    countNumber: text('count_number').notNull().unique(),
    locationId: integer('location_id')
      .notNull()
      .references(() => wmsLocations.id),
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id),
    systemQtyBase: doublePrecision('system_qty_base').notNull().default(0),
    countedQtyBase: doublePrecision('counted_qty_base'),
    varianceQtyBase: doublePrecision('variance_qty_base').notNull().default(0),
    triggerReason: text('trigger_reason').notNull().default('ROTINA_ABC'), // DIVERGENCIA_RECEPCAO | ROTINA_ABC | RUPTURA_PICKING | MANUAL
    status: text('status').notNull().default('PENDENTE'), // PENDENTE | AJUSTADO | CANCELADO
    countedBy: text('counted_by'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('wms_cc_status_idx').on(table.status)]
);

/* ============================================================================
   8. ETAPA 4 — REQUISIÇÕES, ONDAS & PICKING, PACKING, ENTREGAS & DEVOLUÇÕES
   ============================================================================ */

export const wmsRequisitions = pgTable(
  'wms_requisitions',
  {
    id: serial('id').primaryKey(),
    reqNumber: text('req_number').notNull().unique(),
    reqType: text('req_type').notNull().default('ENTREGA_INTERNA'), // OFICINA_OT | ENTREGA_INTERNA | EXPEDICAO_EXTERNA | TRANSFERENCIA
    priority: text('priority').notNull().default('NORMAL'), // VOR_URGENTE | ALTA | NORMAL | BAIXA
    department: text('department').notNull().default('OFICINA'),
    costCenterId: integer('cost_center_id').references(() => wmsCostCenters.id),
    workOrderId: text('work_order_id'),
    vehiclePlate: text('vehicle_plate'),
    requesterName: text('requester_name').notNull().default('Solicitante Interno'),
    recipientName: text('recipient_name').notNull().default(''),
    warehouseId: integer('warehouse_id')
      .notNull()
      .references(() => wmsWarehouses.id),
    status: text('status').notNull().default('ABERTA'), // ABERTA | RESERVADA | EM_PICKING | SEPARADA | EMBALADA | ENTREGUE | CANCELADA
    totalCostAoa: doublePrecision('total_cost_aoa').notNull().default(0),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    index('wms_req_status_idx').on(table.status),
    index('wms_req_priority_idx').on(table.priority),
  ]
);

export const wmsRequisitionLines = pgTable(
  'wms_requisition_lines',
  {
    id: serial('id').primaryKey(),
    requisitionId: integer('requisition_id')
      .notNull()
      .references(() => wmsRequisitions.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id),
    uomCode: text('uom_code').notNull().default('UN'),
    requestedQtyInUom: doublePrecision('requested_qty_in_uom').notNull(),
    requestedQtyBase: doublePrecision('requested_qty_base').notNull(),
    reservedQtyBase: doublePrecision('reserved_qty_base').notNull().default(0),
    pickedQtyBase: doublePrecision('picked_qty_base').notNull().default(0),
    shortageQtyBase: doublePrecision('shortage_qty_base').notNull().default(0),
    unitCostAoa: doublePrecision('unit_cost_aoa').notNull().default(0),
    status: text('status').notNull().default('ABERTA'), // ABERTA | RESERVADA | RUPTURA_PARCIAL | EM_PICKING | SEPARADA | ENTREGUE
  },
  (table) => [index('wms_req_line_req_idx').on(table.requisitionId)]
);

export const wmsPickingWaves = pgTable(
  'wms_picking_waves',
  {
    id: serial('id').primaryKey(),
    waveNumber: text('wave_number').notNull().unique(),
    strategy: text('strategy').notNull().default('CLUSTER'), // DISCRETO | CLUSTER | BATCH | ZONA
    priority: text('priority').notNull().default('NORMAL'),
    status: text('status').notNull().default('ABERTA'), // ABERTA | EM_EXECUCAO | CONCLUIDA | CANCELADA
    assignedTo: text('assigned_to'),
    totalTasks: integer('total_tasks').notNull().default(0),
    completedTasks: integer('completed_tasks').notNull().default(0),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('wms_wave_status_idx').on(table.status)]
);

export const wmsPickingTasks = pgTable(
  'wms_picking_tasks',
  {
    id: serial('id').primaryKey(),
    taskNumber: text('task_number').notNull().unique(),
    waveId: integer('wave_id').references(() => wmsPickingWaves.id),
    requisitionId: integer('requisition_id')
      .notNull()
      .references(() => wmsRequisitions.id, { onDelete: 'cascade' }),
    requisitionLineId: integer('requisition_line_id')
      .notNull()
      .references(() => wmsRequisitionLines.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id),
    balanceId: integer('balance_id')
      .notNull()
      .references(() => wmsInventoryBalances.id),
    locationId: integer('location_id')
      .notNull()
      .references(() => wmsLocations.id),
    lpnId: integer('lpn_id').references(() => wmsLpns.id),
    lotId: integer('lot_id').references(() => wmsLots.id),
    clusterSlot: text('cluster_slot').notNull().default(''),
    routeSequence: integer('route_sequence').notNull().default(100),
    zoneCode: text('zone_code').notNull().default(''),
    qtyToPickBase: doublePrecision('qty_to_pick_base').notNull(),
    qtyPickedBase: doublePrecision('qty_picked_base').notNull().default(0),
    shortageQtyBase: doublePrecision('shortage_qty_base').notNull().default(0),
    uomCode: text('uom_code').notNull().default('UN'),
    priority: text('priority').notNull().default('NORMAL'),
    status: text('status').notNull().default('PENDENTE'), // PENDENTE | EM_CURSO | CONCLUIDA | RUPTURA | CANCELADA
    pickedBy: text('picked_by'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    index('wms_pick_status_idx').on(table.status),
    index('wms_pick_wave_idx').on(table.waveId),
    index('wms_pick_req_idx').on(table.requisitionId),
  ]
);

export const wmsDeliveries = pgTable(
  'wms_deliveries',
  {
    id: serial('id').primaryKey(),
    deliveryNumber: text('delivery_number').notNull().unique(),
    requisitionId: integer('requisition_id')
      .notNull()
      .references(() => wmsRequisitions.id),
    deliveryType: text('delivery_type').notNull().default('ENTREGA_INTERNA'), // ENTREGA_INTERNA | EXPEDICAO_EXTERNA
    packagingType: text('packaging_type').notNull().default('CAIXA_PADRAO'),
    volumesCount: integer('volumes_count').notNull().default(1),
    totalWeightKg: doublePrecision('total_weight_kg').notNull().default(0),
    costCenterId: integer('cost_center_id').references(() => wmsCostCenters.id),
    department: text('department').notNull().default('OFICINA'),
    workOrderId: text('work_order_id'),
    vehiclePlate: text('vehicle_plate'),
    recipientName: text('recipient_name').notNull().default(''),
    receiverSignatureCode: text('receiver_signature_code').notNull().default(''),
    status: text('status').notNull().default('EM_PACKING'), // EM_PACKING | PRONTO_EXPEDICAO | ENTREGUE
    packedBy: text('packed_by'),
    dispatchedBy: text('dispatched_by'),
    packedAt: timestamp('packed_at'),
    deliveredAt: timestamp('delivered_at'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('wms_del_status_idx').on(table.status)]
);

export const wmsReturns = pgTable(
  'wms_returns',
  {
    id: serial('id').primaryKey(),
    returnNumber: text('return_number').notNull().unique(),
    requisitionId: integer('requisition_id').references(() => wmsRequisitions.id),
    deliveryId: integer('delivery_id').references(() => wmsDeliveries.id),
    productId: integer('product_id')
      .notNull()
      .references(() => wmsProducts.id),
    lotId: integer('lot_id').references(() => wmsLots.id),
    quantityBase: doublePrecision('quantity_base').notNull(),
    uomCode: text('uom_code').notNull().default('UN'),
    reason: text('reason').notNull().default('SOBRA_OFICINA'), // SOBRA_OFICINA | DEFEITO_FABRICO | AVARIA | ERRO_SEPARACAO | TROCA
    condition: text('condition').notNull().default('INTACTO'), // INTACTO | DANIFICADO | INSPECIONAR
    disposition: text('disposition').notNull().default('REINTEGRAR_STOCK'), // REINTEGRAR_STOCK | QUARENTENA | DESCARTE
    targetLocationId: integer('target_location_id').references(() => wmsLocations.id),
    status: text('status').notNull().default('PROCESSADA'), // RECEBIDA | PROCESSADA
    processedBy: text('processed_by'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    processedAt: timestamp('processed_at'),
  },
  (table) => [index('wms_ret_status_idx').on(table.status)]
);

/* ============================================================================
   9. PROCUREMENT INTEGRADO (PEDIDOS DE COMPRA, PAGAMENTO COMERCIAL & NOTIFICAÇÕES)
   ============================================================================ */

export const wmsPurchaseRequests = pgTable(
  'wms_purchase_requests',
  {
    id: serial('id').primaryKey(),
    prNumber: text('pr_number').notNull().unique(),
    department: text('department').notNull().default('OFICINA'), // OFICINA | FROTA | RH | OPERACOES | ARMAZEM | ADMINISTRACAO | GRAFICA
    costCenterId: integer('cost_center_id').references(() => wmsCostCenters.id),
    priority: text('priority').notNull().default('NORMAL'), // VOR_URGENTE | ALTA | NORMAL | BAIXA
    workOrderId: text('work_order_id'),
    vehiclePlate: text('vehicle_plate'),
    requesterName: text('requester_name').notNull().default('Solicitante Interno'),
    requesterUid: text('requester_uid').notNull().default(''),
    justification: text('justification').notNull().default(''),
    status: text('status').notNull().default('SOLICITADO'), // SOLICITADO | EM_ANALISE_COMERCIAL | PAGO_E_ENVIADO_ARMAZEM | AGUARDANDO_CHEGADA | RECEBIDO_NO_ARMAZEM | ENTREGUE_AO_SOLICITANTE | REJEITADO
    supplierId: integer('supplier_id').references(() => wmsSuppliers.id),
    supplierName: text('supplier_name').notNull().default(''),
    invoiceNumber: text('invoice_number').notNull().default(''),
    invoiceDate: text('invoice_date').notNull().default(''),
    paymentMethod: text('payment_method').notNull().default(''),
    paymentReference: text('payment_reference').notNull().default(''),
    estimatedTotalAoa: doublePrecision('estimated_total_aoa').notNull().default(0),
    paidAmountAoa: doublePrecision('paid_amount_aoa').notNull().default(0),
    paidAt: timestamp('paid_at'),
    paidBy: text('paid_by'),
    commercialNotes: text('commercial_notes').notNull().default(''),
    linkedReceiptId: integer('linked_receipt_id').references(() => wmsReceipts.id),
    linkedRequisitionId: integer('linked_requisition_id').references(() => wmsRequisitions.id),
    sentToWarehouseAt: timestamp('sent_to_warehouse_at'),
    receivedAtWarehouseAt: timestamp('received_at_warehouse_at'),
    receivedBy: text('received_by'),
    warehouseInvoiceChecked: boolean('warehouse_invoice_checked').notNull().default(false),
    deliveredToRequesterAt: timestamp('delivered_to_requester_at'),
    deliveredToName: text('delivered_to_name').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('wms_pr_status_idx').on(table.status),
    index('wms_pr_dept_idx').on(table.department),
    index('wms_pr_receipt_idx').on(table.linkedReceiptId),
  ]
);

export const wmsPurchaseRequestLines = pgTable(
  'wms_purchase_request_lines',
  {
    id: serial('id').primaryKey(),
    purchaseRequestId: integer('purchase_request_id')
      .notNull()
      .references(() => wmsPurchaseRequests.id, { onDelete: 'cascade' }),
    productId: integer('product_id').references(() => wmsProducts.id),
    skuSnapshot: text('sku_snapshot').notNull().default(''),
    itemDescription: text('item_description').notNull(),
    uomCode: text('uom_code').notNull().default('UN'),
    requestedQty: doublePrecision('requested_qty').notNull(),
    approvedQty: doublePrecision('approved_qty').notNull().default(0),
    receivedQty: doublePrecision('received_qty').notNull().default(0),
    unitPriceAoa: doublePrecision('unit_price_aoa').notNull().default(0),
    lineTotalAoa: doublePrecision('line_total_aoa').notNull().default(0),
    notes: text('notes').notNull().default(''),
  },
  (table) => [index('wms_pr_line_req_idx').on(table.purchaseRequestId)]
);

export const wmsNotifications = pgTable(
  'wms_notifications',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    severity: text('severity').notNull().default('INFO'), // INFO | SUCCESS | WARNING | URGENT
    targetDepartmentsJson: text('target_departments_json').notNull().default('["TODOS"]'),
    entityType: text('entity_type').notNull().default('PURCHASE_REQUEST'),
    entityId: text('entity_id').notNull().default(''),
    referenceCode: text('reference_code').notNull().default(''),
    isRead: boolean('is_read').notNull().default(false),
    createdBy: text('created_by').notNull().default('Sistema NEXXUS'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    readAt: timestamp('read_at'),
  },
  (table) => [
    index('wms_notif_read_idx').on(table.isRead),
    index('wms_notif_created_idx').on(table.createdAt),
  ]
);



