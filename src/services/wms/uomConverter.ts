/**
 * Motor de Conversão de Unidades de Medida (UOM) — WMS Inteligente NEXXUS
 *
 * Regras de negócio:
 * - Todo o stock é contabilizado e reconciliado na unidade base do SKU (ex: FOLHA, LITRO, UN, METRO).
 * - Conversões entre unidades alternativas (ex: CAIXA -> RESMA -> FOLHA, TAMBOR -> BIDAO -> LITRO)
 *   preservam precisão de 6 casas decimais e respeitam o flag `allowsFractional`.
 */

export interface UomDefinition {
  uomCode: string;
  uomName: string;
  factorToBase: number;
  allowsFractional: boolean;
}

export interface UomConversionResult {
  inputQty: number;
  fromUom: string;
  toUom: string;
  outputQty: number;
  baseQty: number;
  baseUom: string;
  factorApplied: number;
}

const PRECISION_FACTOR = 1_000_000;

export function roundUomQty(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error('Quantidade inválida para conversão de unidade de medida.');
  }
  return Math.round(value * PRECISION_FACTOR) / PRECISION_FACTOR;
}

function normalizeCode(code: string): string {
  return String(code || '').trim().toUpperCase();
}

function isEffectivelyInteger(value: number): boolean {
  return Math.abs(value - Math.round(value)) < 1e-6;
}

function findUom(uomCode: string, baseUom: string, uoms: UomDefinition[]): UomDefinition {
  const target = normalizeCode(uomCode);
  const normalizedBase = normalizeCode(baseUom);

  if (!target) {
    throw new Error('Código da unidade de medida (UOM) é obrigatório.');
  }

  const found = uoms.find((u) => normalizeCode(u.uomCode) === target);
  if (found) {
    if (!Number.isFinite(found.factorToBase) || found.factorToBase <= 0) {
      throw new Error(`Factor de conversão inválido (${found.factorToBase}) para a unidade ${found.uomCode}.`);
    }
    return found;
  }

  if (target === normalizedBase) {
    return {
      uomCode: normalizedBase,
      uomName: normalizedBase,
      factorToBase: 1,
      allowsFractional: false,
    };
  }

  throw new Error(`Unidade de medida "${target}" não está configurada para este artigo (base: ${normalizedBase}).`);
}

/**
 * Converte uma quantidade numa UOM específica para a unidade base do artigo.
 */
export function toBaseUnit(
  qty: number,
  fromUomCode: string,
  baseUom: string,
  uoms: UomDefinition[]
): { baseQty: number; factorToBase: number; uom: UomDefinition } {
  if (!Number.isFinite(qty) || qty < 0) {
    throw new Error('A quantidade a converter deve ser um número válido e não negativo.');
  }

  const uom = findUom(fromUomCode, baseUom, uoms);
  if (!uom.allowsFractional && !isEffectivelyInteger(qty)) {
    throw new Error(
      `A unidade "${uom.uomName}" (${uom.uomCode}) não admite quantidades fraccionárias (recebido: ${qty}).`
    );
  }

  const baseQty = roundUomQty(qty * uom.factorToBase);
  return { baseQty, factorToBase: uom.factorToBase, uom };
}

/**
 * Converte uma quantidade na unidade base para uma UOM alvo.
 */
export function fromBaseUnit(
  qtyBase: number,
  toUomCode: string,
  baseUom: string,
  uoms: UomDefinition[],
  strictFractionalCheck = false
): { outputQty: number; factorToBase: number; uom: UomDefinition } {
  if (!Number.isFinite(qtyBase) || qtyBase < 0) {
    throw new Error('A quantidade na unidade base deve ser um número válido e não negativo.');
  }

  const uom = findUom(toUomCode, baseUom, uoms);
  const outputQty = roundUomQty(qtyBase / uom.factorToBase);

  if (strictFractionalCheck && !uom.allowsFractional && !isEffectivelyInteger(outputQty)) {
    throw new Error(
      `Conversão resultaria em quantidade fraccionária (${outputQty} ${uom.uomCode}) não permitida para "${uom.uomName}".`
    );
  }

  return { outputQty, factorToBase: uom.factorToBase, uom };
}

/**
 * Converte uma quantidade directamente entre duas UOMs configuradas do mesmo artigo.
 */
export function convertUom(
  qty: number,
  fromUomCode: string,
  toUomCode: string,
  baseUom: string,
  uoms: UomDefinition[],
  strictTargetFractional = false
): UomConversionResult {
  const normalizedBase = normalizeCode(baseUom);
  const stepToBase = toBaseUnit(qty, fromUomCode, normalizedBase, uoms);
  const stepToTarget = fromBaseUnit(
    stepToBase.baseQty,
    toUomCode,
    normalizedBase,
    uoms,
    strictTargetFractional
  );

  return {
    inputQty: roundUomQty(qty),
    fromUom: normalizeCode(fromUomCode),
    toUom: normalizeCode(toUomCode),
    outputQty: stepToTarget.outputQty,
    baseQty: stepToBase.baseQty,
    baseUom: normalizedBase,
    factorApplied: roundUomQty(stepToBase.factorToBase / stepToTarget.factorToBase),
  };
}
