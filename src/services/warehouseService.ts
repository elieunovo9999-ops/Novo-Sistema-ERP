/**
 * NEXXUS WAREHOUSE MANAGEMENT SYSTEM (WMS & ARMAZÉM CENTRAL)
 * Serviço central de gestão de inventário, stock de peças pesadas OEM,
 * controlo de entradas com faturas de fornecedores, saídas com débito em stock,
 * associação direta às Ordens de Trabalho (OTs) do CMMS e apropriação no Controle Financeiro (DRE).
 */

import {
  WarehouseCategory,
  WarehouseFinancialSummary,
  WarehouseInventorySession,
  WarehouseItem,
  WarehouseMovement,
  WarehouseSupplier,
  MaintenanceOrder,
} from '../types';
import { db } from './storage';
import { supplierPayablesService } from './supplierPayablesService';

const STORAGE_KEY_ITEMS = 'NEXXUS_WMS_ITEMS_V1';
const STORAGE_KEY_MOVEMENTS = 'NEXXUS_WMS_MOVEMENTS_V1';
const STORAGE_KEY_SUPPLIERS = 'NEXXUS_WMS_SUPPLIERS_V1';

export const INITIAL_WAREHOUSE_SUPPLIERS: WarehouseSupplier[] = [
  {
    id: 'sup-autosueco',
    name: 'AutoSueco Angola S.A. (Volvo Trucks & Buses)',
    taxId: '5403192841',
    contactEmail: 'pecas.luanda@autosueco.co.ao',
    contactPhone: '+244 923 800 110',
    address: 'Estrada de Catete, Km 14 — Viana, Luanda',
    paymentTerms: '30 Dias',
    suppliedCategories: ['PEÇAS_MOTOR', 'TRAVAGEM_PNEUMATICA', 'FILTROS_LUBRIFICANTES', 'SUSPENSAO_EIXOS'],
    rating: 5,
  },
  {
    id: 'sup-somil',
    name: 'Somil Peças Pesadas Lda (Distribuidor Knorr & Wabco)',
    taxId: '5410982312',
    contactEmail: 'vendas@somilangola.com',
    contactPhone: '+244 912 340 990',
    address: 'Av. Deolinda Rodrigues, Zona Industrial — Luanda',
    paymentTerms: '30 Dias',
    suppliedCategories: ['TRAVAGEM_PNEUMATICA', 'ELETRICA_SENSORES', 'CONSUMIVEIS_DIVERSOS'],
    rating: 5,
  },
  {
    id: 'sup-angolauto',
    name: 'Angolauto S.A. (Scania & MAN Parts)',
    taxId: '5401928374',
    contactEmail: 'assistencia@angolauto.co.ao',
    contactPhone: '+244 931 445 600',
    address: 'Via Expressa Fidel Castro, Km 22 — Luanda',
    paymentTerms: '45 Dias',
    suppliedCategories: ['PEÇAS_MOTOR', 'SUSPENSAO_EIXOS', 'FILTROS_LUBRIFICANTES'],
    rating: 4,
  },
  {
    id: 'sup-cimertex',
    name: 'Cimertex Angola Equipamentos & Peças',
    taxId: '5408712944',
    contactEmail: 'comercial@cimertex.co.ao',
    contactPhone: '+244 924 990 120',
    address: 'Polo Industrial de Viana, Rua 4 — Luanda',
    paymentTerms: 'Pronto Pagamento',
    suppliedCategories: ['FERRAMENTAS_EPIS', 'CONSUMIVEIS_DIVERSOS', 'ELETRICA_SENSORES'],
    rating: 4,
  },
  {
    id: 'sup-mobil-angola',
    name: 'Distribuidora Nacional de Lubrificantes (Mobil & Total)',
    taxId: '5418293019',
    contactEmail: 'pedidos@lubrificantes-angola.ao',
    contactPhone: '+244 923 555 777',
    address: 'Zona Portuária de Luanda, Terminal de Cargas',
    paymentTerms: '30 Dias',
    suppliedCategories: ['FILTROS_LUBRIFICANTES', 'CONSUMIVEIS_DIVERSOS'],
    rating: 5,
  },
];

export const INITIAL_WAREHOUSE_ITEMS: WarehouseItem[] = [
  {
    id: 'sku-flt-001',
    sku: 'FLT-RACOR-30M',
    name: 'Filtro de Gasóleo Separador Racor 30 Micron (Água/Sedimentos)',
    category: 'FILTROS_LUBRIFICANTES',
    oemReference: 'Parker Racor R90P / Mann WK 1060/1',
    compatibleModels: ['Volvo FH 500', 'Volvo FH 540', 'Scania R 500', 'Mercedes Actros 1845'],
    unit: 'UN',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'A',
      shelf: '01',
      bin: 'A-01',
    },
    currentStock: 28,
    reservedStock: 2,
    availableStock: 26,
    minStock: 10,
    maxStock: 60,
    safetyStock: 6,
    averageUnitCostAoa: 38500,
    lastPurchasePriceAoa: 39000,
    totalValueAoa: 28 * 38500,
    preferredSupplierId: 'sup-autosueco',
    preferredSupplierName: 'AutoSueco Angola S.A.',
    status: 'DISPONIVEL',
    barcode: '560192830011',
    lastMovementDate: '2026-11-08T10:15:00Z',
  },
  {
    id: 'sku-knr-002',
    sku: 'TRV-PST-WVA29174',
    name: 'Jogo de Pastilhas de Travão a Disco Pesados WVA 29174 (Eixo Tração/Direção)',
    category: 'TRAVAGEM_PNEUMATICA',
    oemReference: 'Knorr-Bremse K001925 / Meritor MDP3174',
    compatibleModels: ['Scania R 500', 'Volvo FH 540', 'Mercedes Actros 1845'],
    unit: 'JG',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'B',
      shelf: '02',
      bin: 'B-04',
    },
    currentStock: 14,
    reservedStock: 2,
    availableStock: 12,
    minStock: 6,
    maxStock: 30,
    safetyStock: 4,
    averageUnitCostAoa: 152000,
    lastPurchasePriceAoa: 155000,
    totalValueAoa: 14 * 152000,
    preferredSupplierId: 'sup-somil',
    preferredSupplierName: 'Somil Peças Pesadas Lda',
    status: 'DISPONIVEL',
    barcode: '560192830028',
    lastMovementDate: '2026-11-09T14:30:00Z',
  },
  {
    id: 'sku-oil-003',
    sku: 'LUB-15W40-BD40L',
    name: 'Óleo de Motor Pesados Sintético 15W40 CI-4/SL (Bidão 40L)',
    category: 'FILTROS_LUBRIFICANTES',
    oemReference: 'Mobil Delvac Modern 15W40 Super Defense',
    compatibleModels: ['Universal Pesados Euro 3/4/5', 'Volvo D13', 'Scania DC13', 'Mercedes OM471'],
    unit: 'UN',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'D',
      shelf: '01',
      bin: 'D-PAL-01',
    },
    currentStock: 22,
    reservedStock: 1,
    availableStock: 21,
    minStock: 8,
    maxStock: 50,
    safetyStock: 5,
    averageUnitCostAoa: 310000,
    lastPurchasePriceAoa: 320000,
    totalValueAoa: 22 * 310000,
    preferredSupplierId: 'sup-mobil-angola',
    preferredSupplierName: 'Distribuidora Nacional de Lubrificantes',
    status: 'DISPONIVEL',
    barcode: '560192830035',
    lastMovementDate: '2026-11-10T08:45:00Z',
  },
  {
    id: 'sku-apu-004',
    sku: 'PNU-DRY-K039454',
    name: 'Cartucho Secador de Ar APU com Separador Coalescente de Óleo',
    category: 'TRAVAGEM_PNEUMATICA',
    oemReference: 'Knorr-Bremse K039454 / Wabco 4324102227',
    compatibleModels: ['Volvo FH 500', 'Volvo FH 540', 'Scania R 500', 'MAN TGX'],
    unit: 'UN',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'B',
      shelf: '01',
      bin: 'B-01',
    },
    currentStock: 5,
    reservedStock: 1,
    availableStock: 4,
    minStock: 6,
    maxStock: 20,
    safetyStock: 3,
    averageUnitCostAoa: 145000,
    lastPurchasePriceAoa: 148000,
    totalValueAoa: 5 * 145000,
    preferredSupplierId: 'sup-somil',
    preferredSupplierName: 'Somil Peças Pesadas Lda',
    status: 'STOCK_BAIXO',
    barcode: '560192830042',
    lastMovementDate: '2026-11-07T16:20:00Z',
  },
  {
    id: 'sku-sus-005',
    sku: 'SUS-FOLO-AR661N',
    name: 'Fole Pneumático de Suspensão Traseira com Base Metálica (Mola de Ar)',
    category: 'SUSPENSAO_EIXOS',
    oemReference: 'ContiTech 661 N / Phoenix 1 DF 20',
    compatibleModels: ['Volvo FH 500', 'Scania R 500', 'Reboques Randon / Guerra'],
    unit: 'UN',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'C',
      shelf: '03',
      bin: 'C-08',
    },
    currentStock: 9,
    reservedStock: 0,
    availableStock: 9,
    minStock: 4,
    maxStock: 25,
    safetyStock: 2,
    averageUnitCostAoa: 96000,
    lastPurchasePriceAoa: 98000,
    totalValueAoa: 9 * 96000,
    preferredSupplierId: 'sup-autosueco',
    preferredSupplierName: 'AutoSueco Angola S.A.',
    status: 'DISPONIVEL',
    barcode: '560192830059',
    lastMovementDate: '2026-11-05T11:00:00Z',
  },
  {
    id: 'sku-mot-006',
    sku: 'MOT-CORR-PK2245',
    name: 'Correia Poly-V de Acessórios e Alternador Pesados 8PK2245',
    category: 'PEÇAS_MOTOR',
    oemReference: 'Gates 8PK2245HD / Contitech',
    compatibleModels: ['Volvo D13C', 'Volvo D13A', 'Scania DC13'],
    unit: 'UN',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'A',
      shelf: '02',
      bin: 'A-04',
    },
    currentStock: 16,
    reservedStock: 0,
    availableStock: 16,
    minStock: 5,
    maxStock: 30,
    safetyStock: 3,
    averageUnitCostAoa: 42000,
    lastPurchasePriceAoa: 43000,
    totalValueAoa: 16 * 42000,
    preferredSupplierId: 'sup-autosueco',
    preferredSupplierName: 'AutoSueco Angola S.A.',
    status: 'DISPONIVEL',
    barcode: '560192830066',
    lastMovementDate: '2026-11-04T15:10:00Z',
  },
  {
    id: 'sku-sns-007',
    sku: 'ELE-SNS-NOX-SCR',
    name: 'Sensor de Emissões NOx a Montante/Jusante Catalisador SCR Euro 5/6',
    category: 'ELETRICA_SENSORES',
    oemReference: 'Continental 5WK96644 / Volvo 22303391',
    compatibleModels: ['Volvo FH 500 Globetrotter', 'Volvo FM', 'Scania R 450'],
    unit: 'UN',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'E',
      shelf: '01',
      bin: 'E-SEC-02',
    },
    currentStock: 2,
    reservedStock: 0,
    availableStock: 2,
    minStock: 3,
    maxStock: 10,
    safetyStock: 1,
    averageUnitCostAoa: 380000,
    lastPurchasePriceAoa: 385000,
    totalValueAoa: 2 * 380000,
    preferredSupplierId: 'sup-somil',
    preferredSupplierName: 'Somil Peças Pesadas Lda',
    status: 'STOCK_BAIXO',
    barcode: '560192830073',
    lastMovementDate: '2026-11-06T09:30:00Z',
  },
  {
    id: 'sku-bat-008',
    sku: 'ELE-BAT-225AH',
    name: 'Bateria Pesados 12V 225Ah 1150A Heavy Duty Resistente a Vibrações',
    category: 'ELETRICA_SENSORES',
    oemReference: 'Varta Promotive Silver M18 / Bosch T5',
    compatibleModels: ['Universal Tratores Pesados 24V (Par de Baterias)'],
    unit: 'UN',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'D',
      shelf: '02',
      bin: 'D-PAL-03',
    },
    currentStock: 8,
    reservedStock: 0,
    availableStock: 8,
    minStock: 4,
    maxStock: 20,
    safetyStock: 2,
    averageUnitCostAoa: 245000,
    lastPurchasePriceAoa: 250000,
    totalValueAoa: 8 * 245000,
    preferredSupplierId: 'sup-cimertex',
    preferredSupplierName: 'Cimertex Angola Equipamentos & Peças',
    status: 'DISPONIVEL',
    barcode: '560192830080',
    lastMovementDate: '2026-11-01T14:00:00Z',
  },
  {
    id: 'sku-clt-009',
    sku: 'TRM-KIT-EMB430',
    name: 'Kit de Embraiagem Completo 430mm (Disco, Prensa e Rolamento Desengate)',
    category: 'PEÇAS_MOTOR',
    oemReference: 'Sachs 3400 700 387 / LuK 643 3287 00',
    compatibleModels: ['Scania R 500 Opticruise', 'Volvo FH 500 I-Shift'],
    unit: 'JG',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'C',
      shelf: '01',
      bin: 'C-02',
    },
    currentStock: 1,
    reservedStock: 0,
    availableStock: 1,
    minStock: 2,
    maxStock: 6,
    safetyStock: 1,
    averageUnitCostAoa: 780000,
    lastPurchasePriceAoa: 795000,
    totalValueAoa: 1 * 780000,
    preferredSupplierId: 'sup-angolauto',
    preferredSupplierName: 'Angolauto S.A.',
    status: 'STOCK_BAIXO',
    barcode: '560192830097',
    lastMovementDate: '2026-10-28T17:00:00Z',
  },
  {
    id: 'sku-adb-010',
    sku: 'LUB-ADBLUE-BD20L',
    name: 'Arla 32 / AdBlue Agente Redutor de Emissões SCR (Bidão 20L)',
    category: 'FILTROS_LUBRIFICANTES',
    oemReference: 'ISO 22241 / DIN 70070',
    compatibleModels: ['Todas as viaturas Euro 5 e Euro 6'],
    unit: 'UN',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'D',
      shelf: '03',
      bin: 'D-PAL-04',
    },
    currentStock: 45,
    reservedStock: 0,
    availableStock: 45,
    minStock: 15,
    maxStock: 100,
    safetyStock: 10,
    averageUnitCostAoa: 18500,
    lastPurchasePriceAoa: 19000,
    totalValueAoa: 45 * 18500,
    preferredSupplierId: 'sup-mobil-angola',
    preferredSupplierName: 'Distribuidora Nacional de Lubrificantes',
    status: 'DISPONIVEL',
    barcode: '560192830103',
    lastMovementDate: '2026-11-09T11:20:00Z',
  },
  {
    id: 'sku-epi-011',
    sku: 'EPI-LUV-NITRIL-CX',
    name: 'Luvas de Nitrilo Pesadas para Mecânica e Manuseamento de Hidrocarbonetos',
    category: 'FERRAMENTAS_EPIS',
    oemReference: 'Ansell TouchNTuff 92-600',
    compatibleModels: ['Uso Oficina Geral / Mecânicos'],
    unit: 'CX',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'E',
      shelf: '02',
      bin: 'E-03',
    },
    currentStock: 30,
    reservedStock: 0,
    availableStock: 30,
    minStock: 10,
    maxStock: 80,
    safetyStock: 5,
    averageUnitCostAoa: 12500,
    lastPurchasePriceAoa: 12500,
    totalValueAoa: 30 * 12500,
    preferredSupplierId: 'sup-cimertex',
    preferredSupplierName: 'Cimertex Angola Equipamentos & Peças',
    status: 'DISPONIVEL',
    barcode: '560192830110',
    lastMovementDate: '2026-11-02T13:40:00Z',
  },
  {
    id: 'sku-rad-012',
    sku: 'LUB-ANTICONG-20L',
    name: 'Líquido Anticongelante e Refrigerante Long Life G12+ 50% (Bidão 20L)',
    category: 'CONSUMIVEIS_DIVERSOS',
    oemReference: 'Glysantin G30 / OAT Tech',
    compatibleModels: ['Universal Circuitos de Refrigeração Pesados'],
    unit: 'UN',
    location: {
      warehouse: 'Armazém Central Viana',
      aisle: 'D',
      shelf: '02',
      bin: 'D-02',
    },
    currentStock: 18,
    reservedStock: 0,
    availableStock: 18,
    minStock: 8,
    maxStock: 40,
    safetyStock: 4,
    averageUnitCostAoa: 34000,
    lastPurchasePriceAoa: 35000,
    totalValueAoa: 18 * 34000,
    preferredSupplierId: 'sup-mobil-angola',
    preferredSupplierName: 'Distribuidora Nacional de Lubrificantes',
    status: 'DISPONIVEL',
    barcode: '560192830127',
    lastMovementDate: '2026-11-05T09:10:00Z',
  },
];

export const INITIAL_WAREHOUSE_MOVEMENTS: WarehouseMovement[] = [
  {
    id: 'mov-001',
    movementNumber: 'ENT-2026-0038',
    type: 'ENTRADA',
    itemId: 'sku-oil-003',
    itemSku: 'LUB-15W40-BD40L',
    itemName: 'Óleo de Motor Pesados Sintético 15W40 CI-4/SL (Bidão 40L)',
    category: 'FILTROS_LUBRIFICANTES',
    quantity: 15,
    unitCostAoa: 320000,
    totalCostAoa: 15 * 320000,
    timestamp: '2026-11-05T09:00:00Z',
    registeredBy: 'Mateus Kiala (Fiel de Armazém Central)',
    documentRef: 'FT LUB-2026/0912 (Distribuidora Nacional)',
    costCenter: 'CC-APROVISIONAMENTO-STOCK',
    financialCategory: 'COMPRA_STOCK_APROVISIONAMENTO',
    financialStatus: 'CONTAS_A_PAGAR_REGISTADO',
    notes: 'Recebimento de lote de 15 bidões de óleo para revisão de frota.',
  },
  {
    id: 'mov-002',
    movementNumber: 'SAI-2026-0089',
    type: 'SAIDA',
    itemId: 'sku-apu-004',
    itemSku: 'PNU-DRY-K039454',
    itemName: 'Cartucho Secador de Ar APU com Separador Coalescente de Óleo',
    category: 'TRAVAGEM_PNEUMATICA',
    quantity: 1,
    unitCostAoa: 145000,
    totalCostAoa: 145000,
    timestamp: '2026-11-07T16:20:00Z',
    registeredBy: 'Mateus Kiala (Fiel de Armazém Central)',
    documentRef: 'OT-2026-081',
    cmmsWorkOrderId: 'os-1',
    cmmsVehiclePlate: '42-TX-89',
    cmmsSystem: 'PNEUMATICA_TRAVAGEM',
    costCenter: 'CC-FROTA-42-TX-89',
    financialCategory: 'DESPESA_MANUTENCAO_FROTA',
    financialStatus: 'IMPUTADO_DRE',
    notes: 'Requisitado para reparação urgente de fuga pneumática na Scania R 500.',
  },
  {
    id: 'mov-003',
    movementNumber: 'SAI-2026-0090',
    type: 'SAIDA',
    itemId: 'sku-knr-002',
    itemSku: 'TRV-PST-WVA29174',
    itemName: 'Jogo de Pastilhas de Travão a Disco Pesados WVA 29174 (Eixo Tração/Direção)',
    category: 'TRAVAGEM_PNEUMATICA',
    quantity: 2,
    unitCostAoa: 152000,
    totalCostAoa: 304000,
    timestamp: '2026-11-08T09:15:00Z',
    registeredBy: 'Mateus Kiala (Fiel de Armazém Central)',
    documentRef: 'OT-2026-081',
    cmmsWorkOrderId: 'os-1',
    cmmsVehiclePlate: '42-TX-89',
    cmmsSystem: 'PNEUMATICA_TRAVAGEM',
    costCenter: 'CC-FROTA-42-TX-89',
    financialCategory: 'DESPESA_MANUTENCAO_FROTA',
    financialStatus: 'IMPUTADO_DRE',
    notes: 'Substituição das pastilhas desgastadas do eixo de tração.',
  },
  {
    id: 'mov-004',
    movementNumber: 'ENT-2026-0039',
    type: 'ENTRADA',
    itemId: 'sku-flt-001',
    itemSku: 'FLT-RACOR-30M',
    itemName: 'Filtro de Gasóleo Separador Racor 30 Micron (Água/Sedimentos)',
    category: 'FILTROS_LUBRIFICANTES',
    quantity: 20,
    unitCostAoa: 39000,
    totalCostAoa: 20 * 39000,
    timestamp: '2026-11-08T10:15:00Z',
    registeredBy: 'Mateus Kiala (Fiel de Armazém Central)',
    documentRef: 'FT AS-2026/4109 (AutoSueco Angola)',
    costCenter: 'CC-APROVISIONAMENTO-STOCK',
    financialCategory: 'COMPRA_STOCK_APROVISIONAMENTO',
    financialStatus: 'CONTAS_A_PAGAR_REGISTADO',
    notes: 'Entrada de 20 filtros para stock de segurança da frota TIR.',
  },
  {
    id: 'mov-005',
    movementNumber: 'SAI-2026-0091',
    type: 'SAIDA',
    itemId: 'sku-oil-003',
    itemSku: 'LUB-15W40-BD40L',
    itemName: 'Óleo de Motor Pesados Sintético 15W40 CI-4/SL (Bidão 40L)',
    category: 'FILTROS_LUBRIFICANTES',
    quantity: 1,
    unitCostAoa: 320000,
    totalCostAoa: 320000,
    timestamp: '2026-11-09T11:00:00Z',
    registeredBy: 'Mateus Kiala (Fiel de Armazém Central)',
    documentRef: 'OT-2026-0412',
    cmmsWorkOrderId: 'os-398',
    cmmsVehiclePlate: '19-AB-95',
    cmmsSystem: 'MOTOR_INJECAO',
    costCenter: 'CC-FROTA-19-AB-95',
    financialCategory: 'DESPESA_MANUTENCAO_FROTA',
    financialStatus: 'IMPUTADO_DRE',
    notes: 'Aplicação na revisão programada dos 280.000 km do Actros 1845.',
  },
];

class WarehouseService {
  private items: WarehouseItem[] = [];
  private movements: WarehouseMovement[] = [];
  private suppliers: WarehouseSupplier[] = [];
  private listeners: Set<() => void> = new Set();

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage() {
    try {
      const storedItems = localStorage.getItem(STORAGE_KEY_ITEMS);
      if (storedItems) {
        this.items = JSON.parse(storedItems);
      } else {
        this.items = [...INITIAL_WAREHOUSE_ITEMS];
        this.saveItems();
      }

      const storedMovs = localStorage.getItem(STORAGE_KEY_MOVEMENTS);
      if (storedMovs) {
        this.movements = JSON.parse(storedMovs);
      } else {
        this.movements = [...INITIAL_WAREHOUSE_MOVEMENTS];
        this.saveMovements();
      }

      const storedSups = localStorage.getItem(STORAGE_KEY_SUPPLIERS);
      if (storedSups) {
        this.suppliers = JSON.parse(storedSups);
      } else {
        this.suppliers = [...INITIAL_WAREHOUSE_SUPPLIERS];
        this.saveSuppliers();
      }
    } catch (err) {
      console.error('Error loading warehouse data from storage:', err);
      this.items = [...INITIAL_WAREHOUSE_ITEMS];
      this.movements = [...INITIAL_WAREHOUSE_MOVEMENTS];
      this.suppliers = [...INITIAL_WAREHOUSE_SUPPLIERS];
    }
  }

  private saveItems() {
    try {
      localStorage.setItem(STORAGE_KEY_ITEMS, JSON.stringify(this.items));
    } catch (err) {
      console.error('Error saving warehouse items to storage:', err);
    }
  }

  private saveMovements() {
    try {
      localStorage.setItem(STORAGE_KEY_MOVEMENTS, JSON.stringify(this.movements));
    } catch (err) {
      console.error('Error saving warehouse movements to storage:', err);
    }
  }

  private saveSuppliers() {
    try {
      localStorage.setItem(STORAGE_KEY_SUPPLIERS, JSON.stringify(this.suppliers));
    } catch (err) {
      console.error('Error saving warehouse suppliers to storage:', err);
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((listener) => {
      try {
        listener();
      } catch (err) {
        console.error('Error executing warehouse listener:', err);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // CONSULTAS DE ARTIGOS / SKUs
  // ---------------------------------------------------------------------------
  public getItems(
    search?: string,
    category?: WarehouseCategory | 'TODAS',
    status?: string
  ): WarehouseItem[] {
    let result = [...this.items];

    if (category && category !== 'TODAS') {
      result = result.filter((item) => item.category === category);
    }

    if (status && status !== 'TODOS') {
      result = result.filter((item) => item.status === status);
    }

    if (search && search.trim()) {
      const q = search.toLowerCase().trim();
      result = result.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          item.oemReference.toLowerCase().includes(q) ||
          item.location.shelf.toLowerCase().includes(q) ||
          item.location.aisle.toLowerCase().includes(q) ||
          item.location.bin.toLowerCase().includes(q) ||
          item.compatibleModels.some((m) => m.toLowerCase().includes(q))
      );
    }

    return result;
  }

  public getItemById(id: string): WarehouseItem | undefined {
    return this.items.find((item) => item.id === id);
  }

  public getItemBySku(sku: string): WarehouseItem | undefined {
    return this.items.find((item) => item.sku.toLowerCase() === sku.toLowerCase());
  }

  // ---------------------------------------------------------------------------
  // CADASTRO E EDIÇÃO DE ARTIGO
  // ---------------------------------------------------------------------------
  public addItem(itemData: Omit<WarehouseItem, 'id' | 'totalValueAoa' | 'availableStock' | 'status'>): WarehouseItem {
    const id = `sku-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const availableStock = Math.max(0, itemData.currentStock - itemData.reservedStock);
    const totalValueAoa = itemData.currentStock * itemData.averageUnitCostAoa;

    let status: WarehouseItem['status'] = 'DISPONIVEL';
    if (itemData.currentStock <= 0) {
      status = 'RUPTURA';
    } else if (itemData.currentStock <= itemData.minStock) {
      status = 'STOCK_BAIXO';
    } else if (itemData.currentStock > itemData.maxStock) {
      status = 'EXCESSO';
    }

    const newItem: WarehouseItem = {
      ...itemData,
      id,
      availableStock,
      totalValueAoa,
      status,
      lastMovementDate: new Date().toISOString(),
    };

    this.items.unshift(newItem);
    this.saveItems();
    this.notify();
    return newItem;
  }

  public updateItem(id: string, updates: Partial<WarehouseItem>): WarehouseItem | null {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) return null;

    const existing = this.items[idx];
    const updated = { ...existing, ...updates };

    // Recalcular campos derivados
    updated.availableStock = Math.max(0, updated.currentStock - updated.reservedStock);
    updated.totalValueAoa = updated.currentStock * updated.averageUnitCostAoa;

    if (updated.currentStock <= 0) {
      updated.status = 'RUPTURA';
    } else if (updated.currentStock <= updated.minStock) {
      updated.status = 'STOCK_BAIXO';
    } else if (updated.currentStock > updated.maxStock) {
      updated.status = 'EXCESSO';
    } else {
      updated.status = 'DISPONIVEL';
    }

    this.items[idx] = updated;
    this.saveItems();
    this.notify();
    return updated;
  }

  public deleteItem(id: string): boolean {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) return false;
    this.items.splice(idx, 1);
    this.saveItems();
    this.notify();
    return true;
  }

  // ---------------------------------------------------------------------------
  // REGISTO DE ENTRADAS (COMPRAS / RECEBIMENTO DE MATERIAL)
  // Recalcula o Preço Médio Ponderado (PMP) e gera registo financeiro de contas a pagar
  // ---------------------------------------------------------------------------
  public registerInbound(payload: {
    itemId: string;
    quantity: number;
    unitPriceAoa: number;
    supplierId: string;
    supplierInvoiceNumber: string;
    registeredBy: string;
    notes?: string;
  }): { item: WarehouseItem; movement: WarehouseMovement } {
    if (payload.quantity <= 0) {
      throw new Error('A quantidade de entrada deve ser superior a zero.');
    }
    if (payload.unitPriceAoa < 0) {
      throw new Error('O preço unitário não pode ser negativo.');
    }

    const item = this.getItemById(payload.itemId);
    if (!item) {
      throw new Error('Artigo não encontrado no catálogo do armazém.');
    }

    const supplier = this.suppliers.find((s) => s.id === payload.supplierId);
    const supplierName = supplier ? supplier.name : 'Fornecedor Credenciado';

    // Cálculo do novo Preço Médio Ponderado (PMP)
    const oldStock = item.currentStock;
    const oldCost = item.averageUnitCostAoa;
    const inQty = payload.quantity;
    const inCost = payload.unitPriceAoa;

    const newStock = oldStock + inQty;
    const newAverageUnitCost =
      newStock > 0 ? Math.round((oldStock * oldCost + inQty * inCost) / newStock) : inCost;

    // Atualização do artigo
    item.currentStock = newStock;
    item.averageUnitCostAoa = newAverageUnitCost;
    item.lastPurchasePriceAoa = inCost;
    item.availableStock = Math.max(0, item.currentStock - item.reservedStock);
    item.totalValueAoa = item.currentStock * item.averageUnitCostAoa;
    item.lastMovementDate = new Date().toISOString();

    if (item.currentStock > item.minStock) {
      item.status = item.currentStock > item.maxStock ? 'EXCESSO' : 'DISPONIVEL';
    }

    // Criação do movimento auditável
    const movementId = `mov-${Date.now()}`;
    const seq = this.movements.filter((m) => m.type === 'ENTRADA').length + 1;
    const movementNumber = `ENT-2026-${String(seq).padStart(4, '0')}`;
    const totalCostAoa = inQty * inCost;

    const movement: WarehouseMovement = {
      id: movementId,
      movementNumber,
      type: 'ENTRADA',
      itemId: item.id,
      itemSku: item.sku,
      itemName: item.name,
      category: item.category,
      quantity: inQty,
      unitCostAoa: inCost,
      totalCostAoa,
      timestamp: new Date().toISOString(),
      registeredBy: payload.registeredBy,
      documentRef: `FT ${payload.supplierInvoiceNumber} (${supplierName})`,
      costCenter: 'CC-APROVISIONAMENTO-STOCK',
      financialCategory: 'COMPRA_STOCK_APROVISIONAMENTO',
      financialStatus: 'CONTAS_A_PAGAR_REGISTADO',
      notes: payload.notes || `Entrada de fornecedor ${supplierName} via fatura ${payload.supplierInvoiceNumber}.`,
    };

    this.movements.unshift(movement);
    this.saveItems();
    this.saveMovements();
    this.notify();

    // Regista automaticamente em Contas a Pagar a Fornecedores (Bloco 1)
    const termsMatch = supplier?.paymentTerms?.match(/\d+/);
    const termsDays = termsMatch ? Number(termsMatch[0]) : 30;
    supplierPayablesService
      .registerPayable({
        supplierId: payload.supplierId,
        supplierName,
        supplierTaxId: supplier?.taxId || '5400000000',
        invoiceNumber: payload.supplierInvoiceNumber,
        sourceModule: 'ARMAZEM_WMS',
        warehouseMovementId: movement.id,
        totalAmountAoa: totalCostAoa,
        paymentTermsDays: termsDays,
        notes: `Entrada WMS ${movementNumber}: ${inQty} ${item.unit} × ${item.name}`,
      })
      .catch((err) => console.debug('WMS->Payables sync notice:', err));

    return { item, movement };
  }

  // ---------------------------------------------------------------------------
  // REGISTO DE SAÍDAS / REQUISIÇÕES (LIGAÇÃO DIRETA AO CMMS & CONTROLE FINANCEIRO)
  // Deduz stock e adiciona a peça à Ordem de Trabalho (OT) do CMMS, recalculando custos!
  // ---------------------------------------------------------------------------
  public registerOutbound(payload: {
    itemId: string;
    quantity: number;
    registeredBy: string;
    destinationType: 'cmms_ot' | 'frota_direta' | 'oficina_geral';
    cmmsWorkOrderId?: string;
    vehiclePlate?: string;
    notes?: string;
  }): { item: WarehouseItem; movement: WarehouseMovement } {
    if (payload.quantity <= 0) {
      throw new Error('A quantidade de saída deve ser maior que zero.');
    }

    const item = this.getItemById(payload.itemId);
    if (!item) {
      throw new Error('Artigo não encontrado no armazém.');
    }

    if (item.availableStock < payload.quantity) {
      throw new Error(
        `Stock insuficiente para a saída. Disponível: ${item.availableStock} ${item.unit}, Solicitado: ${payload.quantity} ${item.unit}.`
      );
    }

    // Deduz stock
    item.currentStock = Math.max(0, item.currentStock - payload.quantity);
    item.availableStock = Math.max(0, item.currentStock - item.reservedStock);
    item.totalValueAoa = item.currentStock * item.averageUnitCostAoa;
    item.lastMovementDate = new Date().toISOString();

    if (item.currentStock <= 0) {
      item.status = 'RUPTURA';
    } else if (item.currentStock <= item.minStock) {
      item.status = 'STOCK_BAIXO';
    }

    const totalCostAoa = payload.quantity * item.averageUnitCostAoa;
    const movementId = `mov-${Date.now()}`;
    const seq = this.movements.filter((m) => m.type === 'SAIDA').length + 1;
    const movementNumber = `SAI-2026-${String(seq).padStart(4, '0')}`;

    // Determina Centro de Custos e Referência Documental
    let documentRef = 'Requisição Geral de Oficina';
    let costCenter = 'CC-OFICINA-MANUTENCAO-GERAL';
    let vehiclePlate = payload.vehiclePlate || '';

    // Se associado a uma OT do CMMS
    if (payload.destinationType === 'cmms_ot' && payload.cmmsWorkOrderId) {
      documentRef = `OT CMMS: ${payload.cmmsWorkOrderId}`;
      if (vehiclePlate) {
        costCenter = `CC-FROTA-${vehiclePlate.replace(/\s+/g, '-').toUpperCase()}`;
      } else {
        costCenter = `CC-CMMS-${payload.cmmsWorkOrderId}`;
      }

      // VINCULAÇÃO REAL AO CMMS NO STORAGE
      this.attachPartToCmmsWorkOrder(payload.cmmsWorkOrderId, {
        name: item.name,
        oemReference: item.oemReference,
        quantity: payload.quantity,
        unitCostAoa: item.averageUnitCostAoa,
        totalCostAoa,
      });
    } else if (payload.destinationType === 'frota_direta' && vehiclePlate) {
      documentRef = `Manutenção Direta Viatura: ${vehiclePlate}`;
      costCenter = `CC-FROTA-${vehiclePlate.replace(/\s+/g, '-').toUpperCase()}`;
    }

    const movement: WarehouseMovement = {
      id: movementId,
      movementNumber,
      type: 'SAIDA',
      itemId: item.id,
      itemSku: item.sku,
      itemName: item.name,
      category: item.category,
      quantity: payload.quantity,
      unitCostAoa: item.averageUnitCostAoa,
      totalCostAoa,
      timestamp: new Date().toISOString(),
      registeredBy: payload.registeredBy,
      documentRef,
      cmmsWorkOrderId: payload.cmmsWorkOrderId,
      cmmsVehiclePlate: vehiclePlate,
      costCenter,
      financialCategory: 'DESPESA_MANUTENCAO_FROTA',
      financialStatus: 'IMPUTADO_DRE',
      notes: payload.notes || `Saída de peças requisitada por ${payload.registeredBy} para ${documentRef}.`,
    };

    this.movements.unshift(movement);
    this.saveItems();
    this.saveMovements();
    this.notify();

    return { item, movement };
  }

  // ---------------------------------------------------------------------------
  // ASSOCIAÇÃO REAL AO CMMS: Insere peça na Ordem de Trabalho e atualiza custos
  // ---------------------------------------------------------------------------
  private async attachPartToCmmsWorkOrder(
    workOrderId: string,
    partData: {
      name: string;
      oemReference: string;
      quantity: number;
      unitCostAoa: number;
      totalCostAoa: number;
    }
  ) {
    try {
      const maintenances = await db.getMaintenance();
      if (!maintenances || !Array.isArray(maintenances)) return;

      const idx = maintenances.findIndex(
        (ot) => ot.id === workOrderId || ot.orderNumber === workOrderId
      );

      if (idx !== -1) {
        const ot = maintenances[idx];
        const existingParts = ot.spareParts || [];

        const newPart = {
          id: `part-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: partData.name,
          oemReference: partData.oemReference,
          quantity: partData.quantity,
          unitCostEur: partData.unitCostAoa, // Alinhado com o campo de custo em Kz
          totalCostEur: partData.totalCostAoa,
        };

        const updatedParts = [...existingParts, newPart];
        const totalPartsCost = updatedParts.reduce((acc, p) => acc + (p.totalCostEur || 0), 0);
        const laborCost = ot.technician ? (ot.technician.hourlyRateEur || 0) * (ot.technician.hoursWorked || 0) : 0;
        const newActualCost = totalPartsCost + laborCost;

        const updatedOt = {
          ...ot,
          spareParts: updatedParts,
          actualCost: newActualCost,
          realCost: newActualCost,
        };

        await db.saveMaintenance(updatedOt);
      }
    } catch (err) {
      console.error('Falha ao associar peça à OT do CMMS no banco de dados:', err);
    }
  }

  // ---------------------------------------------------------------------------
  // REGISTO DE AJUSTE DE INVENTÁRIO (Auditoria Física e Desvios)
  // ---------------------------------------------------------------------------
  public registerInventoryAdjustment(payload: {
    itemId: string;
    physicalCount: number;
    reason: string;
    registeredBy: string;
  }): { item: WarehouseItem; movement: WarehouseMovement } {
    const item = this.getItemById(payload.itemId);
    if (!item) {
      throw new Error('Artigo não encontrado no catálogo do armazém.');
    }

    const previousStock = item.currentStock;
    const variance = payload.physicalCount - previousStock;
    const varianceValueAoa = Math.abs(variance) * item.averageUnitCostAoa;

    item.currentStock = Math.max(0, payload.physicalCount);
    item.availableStock = Math.max(0, item.currentStock - item.reservedStock);
    item.totalValueAoa = item.currentStock * item.averageUnitCostAoa;
    item.lastMovementDate = new Date().toISOString();

    if (item.currentStock <= 0) {
      item.status = 'RUPTURA';
    } else if (item.currentStock <= item.minStock) {
      item.status = 'STOCK_BAIXO';
    } else if (item.currentStock > item.maxStock) {
      item.status = 'EXCESSO';
    } else {
      item.status = 'DISPONIVEL';
    }

    const movementId = `mov-${Date.now()}`;
    const seq = this.movements.filter((m) => m.type === 'AJUSTE_INVENTARIO').length + 1;
    const movementNumber = `INV-2026-${String(seq).padStart(4, '0')}`;

    const movement: WarehouseMovement = {
      id: movementId,
      movementNumber,
      type: 'AJUSTE_INVENTARIO',
      itemId: item.id,
      itemSku: item.sku,
      itemName: item.name,
      category: item.category,
      quantity: Math.abs(variance),
      unitCostAoa: item.averageUnitCostAoa,
      totalCostAoa: varianceValueAoa,
      timestamp: new Date().toISOString(),
      registeredBy: payload.registeredBy,
      documentRef: `Auditoria Física: ${variance >= 0 ? '+' : ''}${variance} un`,
      costCenter: 'CC-AUDITORIA-INVENTARIO',
      financialCategory: 'PERDA_QUEBRA_INVENTARIO',
      financialStatus: 'CONCILIADO',
      notes: payload.reason || `Ajuste de inventário físico. Stock anterior: ${previousStock}, contagem real: ${payload.physicalCount}.`,
    };

    this.movements.unshift(movement);
    this.saveItems();
    this.saveMovements();
    this.notify();

    return { item, movement };
  }

  // ---------------------------------------------------------------------------
  // MOVIMENTOS E FORNECEDORES
  // ---------------------------------------------------------------------------
  public getMovements(type?: string): WarehouseMovement[] {
    if (!type || type === 'TODOS') return [...this.movements];
    return this.movements.filter((m) => m.type === type);
  }

  public getSuppliers(): WarehouseSupplier[] {
    return [...this.suppliers];
  }

  public addSupplier(supplierData: Omit<WarehouseSupplier, 'id'>): WarehouseSupplier {
    const newSupplier: WarehouseSupplier = {
      ...supplierData,
      id: `sup-${Date.now()}`,
    };
    this.suppliers.push(newSupplier);
    this.saveSuppliers();
    this.notify();
    return newSupplier;
  }

  // ---------------------------------------------------------------------------
  // CONTROLE FINANCEIRO RECONCILIADO & APROPRIAÇÃO DRE
  // ---------------------------------------------------------------------------
  public getFinancialSummary(): WarehouseFinancialSummary {
    const totalStockValueAoa = this.items.reduce((acc, item) => acc + item.totalValueAoa, 0);

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    let totalInflowMonthAoa = 0;
    let totalOutflowMonthAoa = 0;
    let cmmsConsumedAoa = 0;
    let varianceAoa = 0;

    const partConsumptionMap: Record<string, { itemName: string; itemSku: string; quantity: number; totalCostAoa: number }> = {};
    const vehicleCostMap: Record<string, { vehiclePlate: string; totalCostAoa: number; otsCount: Set<string> }> = {};

    this.movements.forEach((mov) => {
      const movDate = new Date(mov.timestamp);
      const isCurrentMonth = movDate.getMonth() === currentMonth && movDate.getFullYear() === currentYear;

      if (mov.type === 'ENTRADA' && isCurrentMonth) {
        totalInflowMonthAoa += mov.totalCostAoa;
      }

      if (mov.type === 'SAIDA') {
        if (isCurrentMonth) {
          totalOutflowMonthAoa += mov.totalCostAoa;
        }

        if (mov.cmmsWorkOrderId || mov.cmmsVehiclePlate) {
          cmmsConsumedAoa += mov.totalCostAoa;
        }

        // Top Peças Consumidas
        if (!partConsumptionMap[mov.itemId]) {
          partConsumptionMap[mov.itemId] = {
            itemName: mov.itemName,
            itemSku: mov.itemSku,
            quantity: 0,
            totalCostAoa: 0,
          };
        }
        partConsumptionMap[mov.itemId].quantity += mov.quantity;
        partConsumptionMap[mov.itemId].totalCostAoa += mov.totalCostAoa;

        // Distribuição de Custo por Camião
        if (mov.cmmsVehiclePlate) {
          const plate = mov.cmmsVehiclePlate;
          if (!vehicleCostMap[plate]) {
            vehicleCostMap[plate] = {
              vehiclePlate: plate,
              totalCostAoa: 0,
              otsCount: new Set(),
            };
          }
          vehicleCostMap[plate].totalCostAoa += mov.totalCostAoa;
          if (mov.cmmsWorkOrderId) {
            vehicleCostMap[plate].otsCount.add(mov.cmmsWorkOrderId);
          }
        }
      }

      if (mov.type === 'AJUSTE_INVENTARIO' && isCurrentMonth) {
        varianceAoa += mov.totalCostAoa;
      }
    });

    const topConsumedParts = Object.values(partConsumptionMap)
      .sort((a, b) => b.totalCostAoa - a.totalCostAoa)
      .slice(0, 5);

    const vehicleCostDistribution = Object.values(vehicleCostMap)
      .map((entry) => ({
        vehiclePlate: entry.vehiclePlate,
        totalCostAoa: entry.totalCostAoa,
        otsCount: entry.otsCount.size,
      }))
      .sort((a, b) => b.totalCostAoa - a.totalCostAoa);

    return {
      totalStockValueAoa,
      totalInflowMonthAoa,
      totalOutflowMonthAoa,
      cmmsConsumedAoa,
      varianceAoa,
      topConsumedParts,
      vehicleCostDistribution,
    };
  }
}

export const warehouseService = new WarehouseService();
