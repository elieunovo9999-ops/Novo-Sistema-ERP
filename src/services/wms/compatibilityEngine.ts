/**
 * Motor de Segregação Física, Compatibilidade, Capacidade & Poka-Yoke — WMS Inteligente NEXXUS
 *
 * Responsável por:
 * 1. Gerar dígito de verificação determinístico (Check-Digit) para cada localização física.
 * 2. Avaliar compatibilidade simétrica entre classes de artigos (Matriz configurável).
 * 3. Validar se um artigo/quantidade pode ser armazenado numa localização física (regras de zona,
 *    estrutura, perigosidade, ventilação, temperatura, humidade, mistura de SKUs, estados de stock
 *    e limites de peso/volume/unidades).
 * 4. Validar se múltiplos artigos podem coexistir dentro do mesmo LPN Misto.
 */

export type CompatibilityRuleType = 'ALLOWED' | 'PROHIBITED' | 'SEPARATED_ZONE';

export interface CompatibilityClassSpec {
  code: string;
  name: string;
  requiresHazmatZone: boolean;
  requiresVentilation: boolean;
  requiresTempControl: boolean;
  requiresHumidityControl: boolean;
}

export interface CompatibilityRuleSpec {
  classACode: string;
  classBCode: string;
  rule: CompatibilityRuleType;
  reason: string;
}

export interface ProductSegregationSpec {
  id: number;
  sku: string;
  name: string;
  unitWeightKg: number;
  volumeM3: number;
  hazardous: boolean;
  requiresVentilation: boolean;
  tempSensitive: boolean;
  humiditySensitive: boolean;
  fragile: boolean;
  compatibilityClassCode: string;
  allowedStructureTypes: string[];
}

export interface ZoneSegregationSpec {
  id: number;
  code: string;
  name: string;
  zoneType: string;
  temperatureControlled: boolean;
  humidityControlled: boolean;
  ventilationRequired: boolean;
  hazmatApproved: boolean;
  securityLevel: string;
}

export interface LocationSegregationSpec {
  id: number;
  code: string;
  name: string;
  structureType: string;
  locationType: string;
  maxWeightKg: number;
  maxVolumeM3: number;
  maxUnits: number;
  currentWeightKg: number;
  currentVolumeM3: number;
  currentUnits: number;
  compatibilityClassCode: string | null;
  allowsMixedSku: boolean;
  allowsMixedLot: boolean;
  status: string;
}

export interface SegregationValidationInput {
  product: ProductSegregationSpec;
  qtyBase: number;
  stockStatus?: string;
  location: LocationSegregationSpec;
  zone: ZoneSegregationSpec;
  existingProductsInLocation: Array<{
    productId: number;
    sku: string;
    name: string;
    compatibilityClassCode: string;
  }>;
  existingStatusesInLocation: string[];
  compatibilityClasses: CompatibilityClassSpec[];
  rules: CompatibilityRuleSpec[];
}

export interface SegregationValidationResult {
  allowed: boolean;
  violations: string[];
  warnings: string[];
  projectedOccupancy: {
    weightKg: number;
    weightPct: number;
    volumeM3: number;
    volumePct: number;
    units: number;
    unitsPct: number;
  };
}

const RESTRICTED_STOCK_STATUSES = new Set([
  'BLOQUEADO',
  'QUARENTENA',
  'DANIFICADO',
  'EXPIRADO',
  'REJEITADO',
]);

/**
 * Gera um dígito de verificação Poka-Yoke de 2 dígitos (00–99) determinístico a partir do código da localização.
 */
export function computeLocationCheckDigit(locationCode: string): string {
  const clean = String(locationCode || '').trim().toUpperCase();
  let sum = 0;
  for (let i = 0; i < clean.length; i++) {
    sum += clean.charCodeAt(i) * (i + 7);
  }
  return String((sum % 97) + 1).padStart(2, '0');
}

/**
 * Normaliza um par de classes de compatibilidade em ordem canónica para pesquisa/upsert simétrico.
 */
export function canonicalClassPair(classA: string, classB: string): [string, string] {
  const a = String(classA || '').trim().toUpperCase();
  const b = String(classB || '').trim().toUpperCase();
  return a <= b ? [a, b] : [b, a];
}

/**
 * Consulta a matriz configurável de compatibilidade entre duas classes (simétrica).
 */
export function getPairCompatibilityRule(
  classA: string,
  classB: string,
  rules: CompatibilityRuleSpec[]
): { rule: CompatibilityRuleType; reason: string } {
  const a = String(classA || '').trim().toUpperCase();
  const b = String(classB || '').trim().toUpperCase();

  if (!a || !b || a === b) {
    return { rule: 'ALLOWED', reason: 'Mesma classe de compatibilidade logística.' };
  }

  const match = rules.find((r) => {
    const ra = r.classACode.toUpperCase();
    const rb = r.classBCode.toUpperCase();
    return (ra === a && rb === b) || (ra === b && rb === a);
  });

  if (match) {
    return { rule: match.rule, reason: match.reason };
  }

  return { rule: 'ALLOWED', reason: 'Sem restrição explícita configurada na matriz.' };
}

/**
 * Validação completa de segregação física, ambiental, matriz de compatibilidade e capacidade física.
 */
export function validateProductInLocation(
  input: SegregationValidationInput
): SegregationValidationResult {
  const violations: string[] = [];
  const warnings: string[] = [];
  const {
    product,
    qtyBase,
    stockStatus = 'DISPONIVEL',
    location,
    zone,
    existingProductsInLocation,
    existingStatusesInLocation,
    compatibilityClasses,
    rules,
  } = input;

  // 1. Estado operacional da localização
  if (location.status === 'BLOQUEADA' || location.status === 'MANUTENCAO') {
    violations.push(
      `Localização ${location.code} está no estado "${location.status}" e não aceita armazenagem.`
    );
  }

  // 2. Requisitos da classe de compatibilidade e do produto vs Zona Física
  const prodClass = compatibilityClasses.find(
    (c) => c.code.toUpperCase() === product.compatibilityClassCode.toUpperCase()
  );

  const needsHazmat = product.hazardous || Boolean(prodClass?.requiresHazmatZone);
  const needsVentilation = product.requiresVentilation || Boolean(prodClass?.requiresVentilation);
  const needsTemp = product.tempSensitive || Boolean(prodClass?.requiresTempControl);
  const needsHumidity = product.humiditySensitive || Boolean(prodClass?.requiresHumidityControl);

  if (needsHazmat && !zone.hazmatApproved) {
    violations.push(
      `Artigo perigoso/químico (${product.sku}) exige zona aprovada Hazmat; a zona ${zone.code} (${zone.name}) não possui certificação Hazmat.`
    );
  }

  if (needsVentilation && !zone.ventilationRequired) {
    violations.push(
      `Artigo "${product.name}" exige ventilação forçada; a zona ${zone.code} (${zone.name}) não dispõe de ventilação certificada.`
    );
  }

  if (needsTemp && !zone.temperatureControlled) {
    violations.push(
      `Artigo sensível à temperatura (${product.sku}) não pode ser armazenado na zona ${zone.code} sem controlo térmico.`
    );
  }

  if (needsHumidity && !zone.humidityControlled) {
    warnings.push(
      `Atenção: Artigo sensível à humidade (${product.sku}); recomenda-se zona com controlo de humidade.`
    );
  }

  // 3. Estrutura física permitida pelo SKU
  if (
    Array.isArray(product.allowedStructureTypes) &&
    product.allowedStructureTypes.length > 0 &&
    !product.allowedStructureTypes.includes(location.structureType)
  ) {
    violations.push(
      `Estrutura da localização (${location.structureType}) incompatível com as estruturas autorizadas para ${product.sku} (${product.allowedStructureTypes.join(', ')}).`
    );
  }

  // 4. Matriz de Compatibilidade contra a classe principal da localização
  if (location.compatibilityClassCode) {
    const locRule = getPairCompatibilityRule(
      product.compatibilityClassCode,
      location.compatibilityClassCode,
      rules
    );
    if (locRule.rule === 'PROHIBITED') {
      violations.push(
        `Segregação proibida na localização ${location.code} (${location.compatibilityClassCode} × ${product.compatibilityClassCode}): ${locRule.reason}`
      );
    } else if (locRule.rule === 'SEPARATED_ZONE') {
      violations.push(
        `Exige zona separada (${location.compatibilityClassCode} × ${product.compatibilityClassCode}): ${locRule.reason}`
      );
    }
  }

  // 5. Matriz de Compatibilidade contra os artigos já existentes na localização + regra Mixed SKU
  const otherProducts = existingProductsInLocation.filter((p) => p.productId !== product.id);
  if (!location.allowsMixedSku && otherProducts.length > 0) {
    violations.push(
      `Localização ${location.code} não permite mistura de SKUs diferentes (já contém ${otherProducts[0].sku}).`
    );
  }

  for (const existing of otherProducts) {
    const pairRule = getPairCompatibilityRule(
      product.compatibilityClassCode,
      existing.compatibilityClassCode,
      rules
    );
    if (pairRule.rule === 'PROHIBITED' || pairRule.rule === 'SEPARATED_ZONE') {
      violations.push(
        `Incompatibilidade com artigo existente "${existing.name}" (${existing.sku} / ${existing.compatibilityClassCode}): ${pairRule.reason}`
      );
    }
  }

  // 6. Segregação lógica de estados de stock (nunca misturar bloqueados/quarentena com disponíveis)
  const incomingIsRestricted = RESTRICTED_STOCK_STATUSES.has(stockStatus.toUpperCase());
  const hasAvailable = existingStatusesInLocation.some(
    (st) => !RESTRICTED_STOCK_STATUSES.has(st.toUpperCase())
  );
  const hasRestricted = existingStatusesInLocation.some((st) =>
    RESTRICTED_STOCK_STATUSES.has(st.toUpperCase())
  );

  if (incomingIsRestricted && hasAvailable) {
    violations.push(
      `Proibido misturar stock em estado "${stockStatus}" com stock DISPONÍVEL na mesma localização (${location.code}).`
    );
  } else if (!incomingIsRestricted && hasRestricted) {
    violations.push(
      `Localização ${location.code} contém stock em Quarentena/Bloqueado; proibido armazenar stock "${stockStatus}" na mesma posição.`
    );
  }

  // 7. Validação de Capacidade Física (Peso, Volume e Unidades)
  const safeQty = Math.max(0, Number(qtyBase) || 0);
  const addedWeight = safeQty * (product.unitWeightKg || 0);
  const addedVolume = safeQty * (product.volumeM3 || 0);

  const projectedWeight = Number((location.currentWeightKg + addedWeight).toFixed(4));
  const projectedVolume = Number((location.currentVolumeM3 + addedVolume).toFixed(6));
  const projectedUnits = Number((location.currentUnits + safeQty).toFixed(4));

  const weightPct = location.maxWeightKg > 0 ? Math.round((projectedWeight / location.maxWeightKg) * 100) : 0;
  const volumePct = location.maxVolumeM3 > 0 ? Math.round((projectedVolume / location.maxVolumeM3) * 100) : 0;
  const unitsPct = location.maxUnits > 0 ? Math.round((projectedUnits / location.maxUnits) * 100) : 0;

  if (location.maxWeightKg > 0 && projectedWeight > location.maxWeightKg + 1e-6) {
    violations.push(
      `Excesso de peso na localização ${location.code}: ${projectedWeight.toFixed(1)} kg excede a capacidade máxima estrutural de ${location.maxWeightKg.toFixed(1)} kg.`
    );
  }
  if (location.maxVolumeM3 > 0 && projectedVolume > location.maxVolumeM3 + 1e-6) {
    violations.push(
      `Excesso de volume na localização ${location.code}: ${projectedVolume.toFixed(3)} m³ excede o limite de ${location.maxVolumeM3.toFixed(3)} m³.`
    );
  }
  if (location.maxUnits > 0 && projectedUnits > location.maxUnits + 1e-6) {
    violations.push(
      `Excesso de unidades na localização ${location.code}: ${projectedUnits} excede o limite de ${location.maxUnits} unidades.`
    );
  }

  if (weightPct >= 85 && weightPct <= 100) {
    warnings.push(`Ocupação de peso elevada (${weightPct}%) após esta operação.`);
  }
  if (volumePct >= 85 && volumePct <= 100) {
    warnings.push(`Ocupação volumétrica elevada (${volumePct}%) após esta operação.`);
  }

  return {
    allowed: violations.length === 0,
    violations,
    warnings,
    projectedOccupancy: {
      weightKg: projectedWeight,
      weightPct,
      volumeM3: projectedVolume,
      volumePct,
      units: projectedUnits,
      unitsPct,
    },
  };
}

/**
 * Valida se um artigo candidato pode ser adicionado a um LPN Misto já contendo outros artigos.
 */
export function validateLpnMix(params: {
  candidateProduct: Pick<ProductSegregationSpec, 'id' | 'sku' | 'name' | 'compatibilityClassCode' | 'hazardous'>;
  existingProductsInLpn: Array<{
    productId: number;
    sku: string;
    name: string;
    compatibilityClassCode: string;
    hazardous: boolean;
  }>;
  rules: CompatibilityRuleSpec[];
}): { allowed: boolean; violations: string[] } {
  const violations: string[] = [];
  const { candidateProduct, existingProductsInLpn, rules } = params;

  for (const existing of existingProductsInLpn) {
    if (existing.productId === candidateProduct.id) continue;

    if (candidateProduct.hazardous !== existing.hazardous) {
      violations.push(
        `LPN Misto inválido: proibido combinar artigo perigoso com artigo não perigoso (${candidateProduct.sku} × ${existing.sku}).`
      );
    }

    const pair = getPairCompatibilityRule(
      candidateProduct.compatibilityClassCode,
      existing.compatibilityClassCode,
      rules
    );
    if (pair.rule !== 'ALLOWED') {
      violations.push(
        `LPN Misto bloqueado (${candidateProduct.compatibilityClassCode} × ${existing.compatibilityClassCode}): ${pair.reason}`
      );
    }
  }

  return {
    allowed: violations.length === 0,
    violations,
  };
}
