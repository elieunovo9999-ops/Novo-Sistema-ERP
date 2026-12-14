/**
 * Motores de Domínio da Etapa 4 — WMS Inteligente NEXXUS
 *
 * Contém regras puras, determinísticas e testáveis para:
 * 1. Priorização VOR (Veículo Imobilizado em Oficina) vs Alocação Multi-Departamento
 * 2. Alocação Atómica de Stock respeitando FEFO / FIFO e preferência Picking -> Pulmão
 * 3. Optimização de Rota de Picking (Sequência S-Shape / Zona / Cluster / Batch)
 */

import { sortBalancesByRotation, type AllocationBalanceCandidate } from './inboundEngine.ts';

export type WmsPriority = 'VOR_URGENTE' | 'ALTA' | 'NORMAL' | 'BAIXA';
export type WmsWaveStrategy = 'DISCRETO' | 'CLUSTER' | 'BATCH' | 'ZONA';

export function getPriorityWeight(priority: string): number {
  switch (String(priority).toUpperCase()) {
    case 'VOR_URGENTE':
      return 100;
    case 'ALTA':
      return 70;
    case 'NORMAL':
      return 40;
    case 'BAIXA':
      return 10;
    default:
      return 30;
  }
}

export interface StockAllocationBalanceInput extends AllocationBalanceCandidate {
  locationType: string;
  routeSequence: number;
  zoneCode: string;
  unitCostAoa: number;
}

export interface PlannedAllocation {
  balanceId: number;
  locationId: number;
  lpnId: number | null;
  lotId: number | null;
  routeSequence: number;
  zoneCode: string;
  allocatedQtyBase: number;
  unitCostAoa: number;
}

export interface StockAllocationPlan {
  allocations: PlannedAllocation[];
  totalAllocatedBase: number;
  shortageQtyBase: number;
}

/**
 * Planeia a alocação de stock para uma linha de requisição:
 * - Respeita estritamente FEFO (validade mais próxima, excluindo expirados) ou FIFO.
 * - Dá preferência a posições PICKING antes de recorrer a posições PULMAO.
 * - Nunca reserva stock em QUARENTENA, BLOQUEADO, EXPIRADO ou DANIFICADO.
 */
export function planStockAllocation(params: {
  requestedQtyBase: number;
  rotationPolicy: 'FIFO' | 'FEFO' | string;
  balances: StockAllocationBalanceInput[];
}): StockAllocationPlan {
  const { requestedQtyBase, rotationPolicy, balances } = params;
  const target = Math.max(0, Number(requestedQtyBase) || 0);
  if (target <= 0) {
    return { allocations: [], totalAllocatedBase: 0, shortageQtyBase: 0 };
  }

  const pickingPool = balances.filter((b) => b.locationType === 'PICKING');
  const bulkPool = balances.filter((b) => b.locationType !== 'PICKING');

  const orderedPicking = sortBalancesByRotation(pickingPool, rotationPolicy) as StockAllocationBalanceInput[];
  const orderedBulk = sortBalancesByRotation(bulkPool, rotationPolicy) as StockAllocationBalanceInput[];

  // Para FEFO rigoroso, se houver lote no pulmão mais próximo de expirar do que no picking,
  // combinamos ambos ordenados por FEFO; para FIFO, priorizamos picking antes de pulmão.
  const combined =
    rotationPolicy === 'FEFO'
      ? (sortBalancesByRotation(balances, 'FEFO') as StockAllocationBalanceInput[])
      : [...orderedPicking, ...orderedBulk];

  const allocations: PlannedAllocation[] = [];
  let remaining = target;

  for (const bal of combined) {
    if (remaining <= 1e-6) break;
    if (bal.availableQty <= 0) continue;

    const take = Math.min(remaining, bal.availableQty);
    allocations.push({
      balanceId: bal.balanceId,
      locationId: bal.locationId,
      lpnId: bal.lpnId,
      lotId: bal.lotId,
      routeSequence: bal.routeSequence,
      zoneCode: bal.zoneCode,
      allocatedQtyBase: Number(take.toFixed(4)),
      unitCostAoa: bal.unitCostAoa,
    });
    remaining = Number((remaining - take).toFixed(4));
  }

  const totalAllocatedBase = Number((target - remaining).toFixed(4));
  const shortageQtyBase = Math.max(0, Number(remaining.toFixed(4)));

  return {
    allocations,
    totalAllocatedBase,
    shortageQtyBase,
  };
}

export interface RoutePickCandidate {
  id?: number;
  requisitionId: number;
  productId: number;
  zoneCode: string;
  routeSequence: number;
  priority: string;
}

/**
 * Ordena tarefas de picking numa Onda minimizando deslocações (S-Shape / routeSequence),
 * mantendo prioridade absoluta para VOR_URGENTE e atribuindo slots de carrinho em CLUSTER.
 */
export function buildOptimizedPickRoute<T extends RoutePickCandidate>(
  tasks: T[],
  strategy: WmsWaveStrategy
): Array<T & { clusterSlot: string; stopNumber: number }> {
  const slotByReq = new Map<number, string>();
  let nextSlot = 1;
  for (const t of tasks) {
    if (!slotByReq.has(t.requisitionId)) {
      slotByReq.set(t.requisitionId, `SLOT-${nextSlot++}`);
    }
  }

  const sorted = [...tasks].sort((a, b) => {
    const pDiff = getPriorityWeight(b.priority) - getPriorityWeight(a.priority);
    if (pDiff !== 0) return pDiff;

    if (strategy === 'ZONA') {
      const zDiff = a.zoneCode.localeCompare(b.zoneCode);
      if (zDiff !== 0) return zDiff;
    }

    if (strategy === 'BATCH') {
      const seqDiff = a.routeSequence - b.routeSequence;
      if (seqDiff !== 0) return seqDiff;
      return a.productId - b.productId;
    }

    const seqDiff = a.routeSequence - b.routeSequence;
    if (seqDiff !== 0) return seqDiff;
    return a.requisitionId - b.requisitionId;
  });

  return sorted.map((item, idx) => ({
    ...item,
    clusterSlot: strategy === 'CLUSTER' ? slotByReq.get(item.requisitionId) || 'SLOT-1' : '',
    stopNumber: idx + 1,
  }));
}
