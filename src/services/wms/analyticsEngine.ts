/**
 * Motor Executivo de KPIs, Curva ABC, Radar FEFO, Exportação Segura & Suite de Validação (Etapa 5)
 * WMS Inteligente NEXXUS
 */

import { convertUom } from './uomConverter.ts';
import {
  computeLocationCheckDigit,
  validateLpnMix,
  validateProductInLocation,
  type CompatibilityClassSpec,
  type CompatibilityRuleSpec,
} from './compatibilityEngine.ts';
import {
  detectReplenishmentNeeds,
  evaluateShelfLife,
  rankPutawayLocations,
} from './inboundEngine.ts';
import { buildOptimizedPickRoute, planStockAllocation } from './outboundEngine.ts';

export interface WmsVerificationCaseResult {
  id: string;
  code: string;
  title: string;
  category: 'DOMINIO' | 'INTEGRIDADE_BD';
  passed: boolean;
  details: string;
  durationMs: number;
}

export interface WmsZoneOccupancyMetric {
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
}

export interface WmsDepartmentCostMetric {
  department: string;
  costCenterCode: string;
  costCenterName: string;
  vehiclePlate: string | null;
  stockOnHandAoa: number;
  consumedValueAoa: number;
  requisitionsCount: number;
  deliveriesCount: number;
}

export interface WmsAbcBucket {
  abcClass: 'A' | 'B' | 'C';
  skuCount: number;
  totalQtyBase: number;
  totalValueAoa: number;
  valueSharePct: number;
}

export interface WmsFefoRiskItem {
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
}

/**
 * Escapa valores de célula CSV prevenindo CSV Formula Injection (=, +, -, @, \t, \r).
 */
export function escapeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildSafeCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const headLine = headers.map(escapeCsvCell).join(';');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(';'));
  return `\uFEFF${[headLine, ...dataLines].join('\r\n')}`;
}

/**
 * Executa os 10 Cenários Críticos (A–J) do Prompt Mestre sobre os motores reais do WMS.
 */
export function runDomainScenarioSuite(): WmsVerificationCaseResult[] {
  const results: WmsVerificationCaseResult[] = [];

  const runCase = (
    id: string,
    code: string,
    title: string,
    fn: () => { passed: boolean; details: string }
  ) => {
    const start = Date.now();
    try {
      const outcome = fn();
      results.push({
        id,
        code,
        title,
        category: 'DOMINIO',
        passed: outcome.passed,
        details: outcome.details,
        durationMs: Math.max(1, Date.now() - start),
      });
    } catch (err) {
      results.push({
        id,
        code,
        title,
        category: 'DOMINIO',
        passed: false,
        details: err instanceof Error ? err.message : 'Excepção inesperada durante teste.',
        durationMs: Math.max(1, Date.now() - start),
      });
    }
  };

  const compatClasses: CompatibilityClassSpec[] = [
    {
      code: 'QUIMICO',
      name: 'Químicos & Inflamáveis',
      requiresHazmatZone: true,
      requiresVentilation: true,
      requiresTempControl: false,
      requiresHumidityControl: false,
    },
    {
      code: 'PAPELARIA',
      name: 'Papelaria & Escritório',
      requiresHazmatZone: false,
      requiresVentilation: false,
      requiresTempControl: false,
      requiresHumidityControl: true,
    },
    {
      code: 'MECANICA',
      name: 'Peças Mecânicas',
      requiresHazmatZone: false,
      requiresVentilation: false,
      requiresTempControl: false,
      requiresHumidityControl: false,
    },
  ];

  const compatRules: CompatibilityRuleSpec[] = [
    {
      classACode: 'PAPELARIA',
      classBCode: 'QUIMICO',
      rule: 'PROHIBITED',
      reason: 'Risco de contaminação química e incêndio com papelaria.',
    },
    {
      classACode: 'MECANICA',
      classBCode: 'MECANICA',
      rule: 'ALLOWED',
      reason: 'Compatível.',
    },
  ];

  // Cenário A: Hierarquia UOM
  runCase('SCEN_A', 'Cenário A', 'Conversão Hierárquica UOM (Caixa → Resma → Folha & Tambor → Litro)', () => {
    const papelConv = convertUom(2, 'CAIXA', 'FOLHA', 'FOLHA', [
      { uomCode: 'FOLHA', uomName: 'Folha', factorToBase: 1, allowsFractional: false },
      { uomCode: 'RESMA', uomName: 'Resma', factorToBase: 500, allowsFractional: false },
      { uomCode: 'CAIXA', uomName: 'Caixa', factorToBase: 5000, allowsFractional: false },
    ]);
    const oleoConv = convertUom(1, 'TAMBOR', 'LITRO', 'LITRO', [
      { uomCode: 'LITRO', uomName: 'Litro', factorToBase: 1, allowsFractional: true },
      { uomCode: 'TAMBOR', uomName: 'Tambor 200L', factorToBase: 200, allowsFractional: false },
    ]);
    const ok = papelConv.outputQty === 10000 && oleoConv.outputQty === 200;
    return {
      passed: ok,
      details: ok
        ? '2 Caixas = 10.000 Folhas (factor 5000) e 1 Tambor = 200 Litros com precisão absoluta.'
        : `Resultado inesperado: papel=${papelConv.outputQty}, óleo=${oleoConv.outputQty}.`,
    };
  });

  // Cenário B: Segregação Química vs Papelaria + Capacidade
  runCase('SCEN_B', 'Cenário B', 'Poka-Yoke: Bloqueio de Químico em Zona de Papelaria & Sobrecarga', () => {
    const res = validateProductInLocation({
      product: {
        id: 1,
        sku: 'GRF-SOLV-20L',
        name: 'Solvente Industrial',
        unitWeightKg: 20,
        volumeM3: 0.025,
        hazardous: true,
        requiresVentilation: true,
        tempSensitive: false,
        humiditySensitive: false,
        fragile: false,
        compatibilityClassCode: 'QUIMICO',
        allowedStructureTypes: ['ARMARIO_SEGURO'],
      },
      qtyBase: 10,
      stockStatus: 'DISPONIVEL',
      location: {
        id: 2,
        code: 'ESC-01-01',
        name: 'Estante Escritório',
        structureType: 'ESTANTE_PICKING',
        locationType: 'PICKING',
        maxWeightKg: 100,
        maxVolumeM3: 1,
        maxUnits: 500,
        currentWeightKg: 10,
        currentVolumeM3: 0.1,
        currentUnits: 5,
        compatibilityClassCode: 'PAPELARIA',
        allowsMixedSku: true,
        allowsMixedLot: true,
        status: 'ATIVA',
      },
      zone: {
        id: 2,
        code: 'Z-ESC',
        name: 'Escritório',
        zoneType: 'ESCRITORIO',
        temperatureControlled: false,
        humidityControlled: true,
        ventilationRequired: false,
        hazmatApproved: false,
        securityLevel: 'PADRAO',
      },
      existingProductsInLocation: [
        { productId: 99, sku: 'ESC-PAPEL-A4', name: 'Papel A4', compatibilityClassCode: 'PAPELARIA' },
      ],
      existingStatusesInLocation: ['DISPONIVEL'],
      compatibilityClasses: compatClasses,
      rules: compatRules,
    });
    const ok = !res.allowed && res.violations.length >= 3;
    return {
      passed: ok,
      details: ok
        ? `Bloqueado com ${res.violations.length} violações detectadas (Hazmat, Ventilação, Matriz Proibida e Excesso de Peso).`
        : 'Falha: motor deveria ter bloqueado o armazenamento incompatível.',
    };
  });

  // Cenário C: LPN Misto Compatível vs Proibido
  runCase('SCEN_C', 'Cenário C', 'Validação de LPN Misto (Permite Peças Compatíveis, Bloqueia Químico × Papelaria)', () => {
    const allowedMix = validateLpnMix({
      candidateProduct: {
        id: 2,
        sku: 'MEC-ROL-33215',
        name: 'Rolamento',
        compatibilityClassCode: 'MECANICA',
        hazardous: false,
      },
      existingProductsInLpn: [
        {
          productId: 1,
          sku: 'MEC-FLT-90',
          name: 'Filtro',
          compatibilityClassCode: 'MECANICA',
          hazardous: false,
        },
      ],
      rules: compatRules,
    });
    const blockedMix = validateLpnMix({
      candidateProduct: {
        id: 3,
        sku: 'GRF-TINTA',
        name: 'Tinta Solvente',
        compatibilityClassCode: 'QUIMICO',
        hazardous: true,
      },
      existingProductsInLpn: [
        {
          productId: 4,
          sku: 'ESC-PAPEL',
          name: 'Papel A4',
          compatibilityClassCode: 'PAPELARIA',
          hazardous: false,
        },
      ],
      rules: compatRules,
    });
    const ok = allowedMix.allowed && !blockedMix.allowed;
    return {
      passed: ok,
      details: ok
        ? 'LPN Misto MEC+MEC aprovado; LPN Misto QUIMICO+PAPELARIA rejeitado automaticamente.'
        : 'Falha na validação de mistura em LPN.',
    };
  });

  // Cenário D: Shelf-Life & Quarentena FEFO na Recepção
  runCase('SCEN_D', 'Cenário D', 'Recepção FEFO: Quarentena Automática para Shelf-Life Insuficiente & Bloqueio de Expirado', () => {
    const ref = new Date('2026-06-01T10:00:00Z');
    const shortLife = evaluateShelfLife({
      tracksExpiry: true,
      minShelfLifeDays: 90,
      expiryDate: '2026-07-01', // 30 dias < 90 dias
      referenceDate: ref,
    });
    const expired = evaluateShelfLife({
      tracksExpiry: true,
      minShelfLifeDays: 90,
      expiryDate: '2026-05-15',
      referenceDate: ref,
    });
    const ok =
      shortLife.stockStatus === 'QUARENTENA' &&
      shortLife.qualityAction === 'QUARENTENA' &&
      expired.stockStatus === 'EXPIRADO' &&
      expired.qualityAction === 'REJEITADO';
    return {
      passed: ok,
      details: ok
        ? 'Lote com 30d (<90d) enviado para QUARENTENA; lote vencido bloqueado como EXPIRADO/REJEITADO.'
        : `Resultado inesperado: short=${shortLife.stockStatus}, expired=${expired.stockStatus}.`,
    };
  });

  // Cenário E: Putaway Dirigido Inteligente
  runCase('SCEN_E', 'Cenário E', 'Putaway Dirigido: Ranking Automático para Zona Hazmat Ventilada', () => {
    const ranked = rankPutawayLocations({
      product: {
        id: 10,
        sku: 'GRF-TINTA-CYAN',
        name: 'Tinta Cyan',
        unitWeightKg: 5,
        volumeM3: 0.006,
        hazardous: true,
        requiresVentilation: true,
        tempSensitive: false,
        humiditySensitive: false,
        fragile: false,
        compatibilityClassCode: 'QUIMICO',
        allowedStructureTypes: ['ARMARIO_SEGURO'],
        abcClass: 'A',
      },
      qtyBase: 10,
      stockStatus: 'DISPONIVEL',
      locations: [
        {
          id: 101,
          zoneId: 1,
          code: 'ESC-A1',
          name: 'Escritório',
          structureType: 'ESTANTE_PICKING',
          locationType: 'PICKING',
          maxWeightKg: 200,
          maxVolumeM3: 2,
          maxUnits: 200,
          currentWeightKg: 0,
          currentVolumeM3: 0,
          currentUnits: 0,
          compatibilityClassCode: 'PAPELARIA',
          allowsMixedSku: true,
          allowsMixedLot: true,
          status: 'ATIVA',
          checkDigit: 'E1',
          routeSequence: 10,
          priority: 1,
        },
        {
          id: 102,
          zoneId: 2,
          code: 'QUIM-A1',
          name: 'Armário Hazmat',
          structureType: 'ARMARIO_SEGURO',
          locationType: 'PICKING',
          maxWeightKg: 400,
          maxVolumeM3: 3,
          maxUnits: 200,
          currentWeightKg: 0,
          currentVolumeM3: 0,
          currentUnits: 0,
          compatibilityClassCode: 'QUIMICO',
          allowsMixedSku: true,
          allowsMixedLot: true,
          status: 'ATIVA',
          checkDigit: 'Q9',
          routeSequence: 30,
          priority: 1,
        },
      ],
      zones: [
        {
          id: 1,
          code: 'Z-ESC',
          name: 'Escritório',
          zoneType: 'ESCRITORIO',
          temperatureControlled: false,
          humidityControlled: true,
          ventilationRequired: false,
          hazmatApproved: false,
          securityLevel: 'PADRAO',
        },
        {
          id: 2,
          code: 'Z-QUIM',
          name: 'Químicos',
          zoneType: 'QUIMICOS',
          temperatureControlled: false,
          humidityControlled: false,
          ventilationRequired: true,
          hazmatApproved: true,
          securityLevel: 'ALTA',
        },
      ],
      balancesByLocation: new Map(),
      compatibilityClasses: compatClasses,
      rules: compatRules,
    });
    const ok = ranked.length === 1 && ranked[0].locationCode === 'QUIM-A1';
    return {
      passed: ok,
      details: ok
        ? `Motor descartou Z-ESC e sugeriu ${ranked[0].locationCode} (score ${ranked[0].score}).`
        : `Ranking inesperado (${ranked.length} candidatos).`,
    };
  });

  // Cenário F: Alocação FEFO Rigorosa (Excluindo Expirados & Quarentena)
  runCase('SCEN_F', 'Cenário F', 'Alocação FEFO: Prioriza Validade Mais Próxima e Ignora Expirados/Quarentena', () => {
    const plan = planStockAllocation({
      requestedQtyBase: 15,
      rotationPolicy: 'FEFO',
      balances: [
        {
          balanceId: 1,
          productId: 1,
          locationId: 1,
          lpnId: null,
          lotId: 1,
          availableQty: 50,
          stockStatus: 'DISPONIVEL',
          expiryDate: '2020-01-01', // Expirado!
          receivedAtIso: '2025-01-01T00:00:00Z',
          locationType: 'PICKING',
          routeSequence: 1,
          zoneCode: 'Z-QUIM',
          unitCostAoa: 1000,
        },
        {
          balanceId: 2,
          productId: 1,
          locationId: 2,
          lpnId: null,
          lotId: 2,
          availableQty: 10,
          stockStatus: 'DISPONIVEL',
          expiryDate: '2027-02-01', // Vence primeiro (válido)
          receivedAtIso: '2026-01-01T00:00:00Z',
          locationType: 'PICKING',
          routeSequence: 2,
          zoneCode: 'Z-QUIM',
          unitCostAoa: 1000,
        },
        {
          balanceId: 3,
          productId: 1,
          locationId: 3,
          lpnId: null,
          lotId: 3,
          availableQty: 30,
          stockStatus: 'DISPONIVEL',
          expiryDate: '2028-06-01', // Vence depois
          receivedAtIso: '2026-02-01T00:00:00Z',
          locationType: 'PULMAO',
          routeSequence: 3,
          zoneCode: 'Z-QUIM',
          unitCostAoa: 1000,
        },
        {
          balanceId: 4,
          productId: 1,
          locationId: 4,
          lpnId: null,
          lotId: 4,
          availableQty: 100,
          stockStatus: 'QUARENTENA',
          expiryDate: '2027-01-01',
          receivedAtIso: '2026-01-01T00:00:00Z',
          locationType: 'QUARENTENA',
          routeSequence: 4,
          zoneCode: 'Z-QUA',
          unitCostAoa: 1000,
        },
      ],
    });
    const ok =
      plan.totalAllocatedBase === 15 &&
      plan.allocations.length === 2 &&
      plan.allocations[0].balanceId === 2 &&
      plan.allocations[0].allocatedQtyBase === 10 &&
      plan.allocations[1].balanceId === 3 &&
      plan.allocations[1].allocatedQtyBase === 5;
    return {
      passed: ok,
      details: ok
        ? 'Expirado e Quarentena ignorados; alocou 10 UN do lote 2027-02-01 + 5 UN do lote 2028-06-01.'
        : `Plano inesperado: alocado=${plan.totalAllocatedBase}, linhas=${plan.allocations.length}.`,
    };
  });

  // Cenário G: Prioridade VOR & Onda Cluster
  runCase('SCEN_G', 'Cenário G', 'Onda Cluster: Prioridade Absoluta VOR_URGENTE + Atribuição de Slots de Carrinho', () => {
    const route = buildOptimizedPickRoute(
      [
        { id: 1, requisitionId: 20, productId: 5, zoneCode: 'Z-ESC', routeSequence: 5, priority: 'NORMAL' },
        { id: 2, requisitionId: 10, productId: 1, zoneCode: 'Z-MEC-PIC', routeSequence: 40, priority: 'VOR_URGENTE' },
        { id: 3, requisitionId: 10, productId: 2, zoneCode: 'Z-MEC-PIC', routeSequence: 12, priority: 'VOR_URGENTE' },
      ],
      'CLUSTER'
    );
    const ok =
      route[0].priority === 'VOR_URGENTE' &&
      route[0].routeSequence === 12 &&
      route[1].priority === 'VOR_URGENTE' &&
      route[0].clusterSlot === route[1].clusterSlot &&
      route[2].clusterSlot !== route[0].clusterSlot;
    return {
      passed: ok,
      details: ok
        ? `VOR posicionado nas paragens #1 e #2 (${route[0].clusterSlot}) antes de NORMAL (${route[2].clusterSlot}).`
        : 'Falha na ordenação VOR/Cluster.',
    };
  });

  // Cenário H: Reposição Preventiva Pulmão -> Picking
  runCase('SCEN_H', 'Cenário H', 'Reposição Preventiva: Gatilho Automático Pulmão → Picking Abaixo do Mínimo', () => {
    const recs = detectReplenishmentNeeds({
      products: [
        {
          id: 1,
          sku: 'MEC-FLT-90',
          name: 'Filtro Racor',
          rotationPolicy: 'FIFO',
          minPickingQty: 15,
          maxPickingQty: 50,
          compatibilityClassCode: 'MECANICA',
        },
      ],
      locations: [
        { id: 1, locationType: 'PICKING', compatibilityClassCode: 'MECANICA', status: 'ATIVA', routeSequence: 10 },
        { id: 2, locationType: 'PULMAO', compatibilityClassCode: 'MECANICA', status: 'ATIVA', routeSequence: 50 },
      ],
      balances: [
        {
          id: 1,
          productId: 1,
          locationId: 1,
          lotId: null,
          stockStatus: 'DISPONIVEL',
          physicalQty: 5,
          reservedQty: 0,
          expiryDate: null,
          receivedAtIso: '2026-01-01T00:00:00Z',
        },
        {
          id: 2,
          productId: 1,
          locationId: 2,
          lotId: null,
          stockStatus: 'DISPONIVEL',
          physicalQty: 100,
          reservedQty: 0,
          expiryDate: null,
          receivedAtIso: '2026-01-01T00:00:00Z',
        },
      ],
      existingPendingProductIds: new Set(),
    });
    const ok = recs.length === 1 && recs[0].quantityBase === 45 && recs[0].fromLocationId === 2 && recs[0].toLocationId === 1;
    return {
      passed: ok,
      details: ok
        ? `Picking com 5 UN (< mín 15) gerou reposição de exactamente 45 UN (até máx 50) com prioridade ${recs[0].priority}.`
        : 'Falha no cálculo preventivo de reposição.',
    };
  });

  // Cenário I: Check-Digit Determinístico Poka-Yoke
  runCase('SCEN_I', 'Cenário I', 'Dígito Verificador Poka-Yoke Determinístico por Localização', () => {
    const d1 = computeLocationCheckDigit('MEC-P01-N1');
    const d2 = computeLocationCheckDigit('MEC-P01-N1');
    const d3 = computeLocationCheckDigit('QUIM-A01-N1');
    const ok = Boolean(d1) && d1 === d2 && d1.length >= 2 && d3.length >= 2;
    return {
      passed: ok,
      details: ok
        ? `Check-digits determinísticos confirmados: MEC-P01-N1 → ${d1}, QUIM-A01-N1 → ${d3}.`
        : 'Falha na geração determinística do dígito verificador.',
    };
  });

  // Cenário J: Prevenção de Formula Injection em Exportação CSV Contabilística
  runCase('SCEN_J', 'Cenário J', 'Segurança de Relatórios: Protecção Anti-Injecção de Fórmulas em CSV', () => {
    const csv = buildSafeCsv(['SKU', 'Nota'], [['MEC-01', '=CMD|"/C calc"!A0']]);
    const ok = csv.includes("'=CMD") && csv.startsWith('\uFEFF');
    return {
      passed: ok,
      details: ok
        ? 'Prefixo perigoso "=" neutralizado com apóstrofe e codificação UTF-8 BOM aplicada.'
        : 'Falha na sanitização de fórmulas CSV.',
    };
  });

  return results;
}
