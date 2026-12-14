import { count, eq } from 'drizzle-orm';
import { db, isDatabaseConfigured } from './index.ts';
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
} from './schema.ts';
import {
  canonicalClassPair,
  computeLocationCheckDigit,
} from '../services/wms/compatibilityEngine.ts';

let seedInFlight: Promise<void> | null = null;

/**
 * Seed preguiçoso e idempotente da Fundação WMS (Etapa 2).
 * Executado apenas dentro de pedidos autenticados quando o armazém ainda está vazio.
 * Nunca invocado no arranque do servidor.
 */
export async function ensureWmsSeeded(actorUid: string, actorName: string): Promise<void> {
  if (!isDatabaseConfigured) {
    return;
  }
  if (seedInFlight) {
    return seedInFlight;
  }

  seedInFlight = (async () => {
    try {
      const existing = await db.select({ total: count() }).from(wmsWarehouses);
      if ((existing[0]?.total ?? 0) > 0) {
        return;
      }

      await db.transaction(async (tx) => {
        const recheck = await tx.select({ total: count() }).from(wmsWarehouses);
        if ((recheck[0]?.total ?? 0) > 0) {
          return;
        }

        // 1. Armazém Físico Principal
        const [warehouse] = await tx
          .insert(wmsWarehouses)
          .values({
            code: 'ARM-VIANA-01',
            name: 'Armazém Central Viana — Base Logística NEXXUS',
            address: 'Estrada Nacional EN230, Polo Industrial de Viana, Luanda',
            province: 'Luanda',
            isActive: true,
          })
          .returning();

        // 2. Zonas Lógicas & Ambientais
        const insertedZones = await tx
          .insert(wmsZones)
          .values([
            {
              warehouseId: warehouse.id,
              code: 'Z-REC',
              name: 'Doca de Recepção & Conferência Cega',
              zoneType: 'RECEPCAO',
              securityLevel: 'STANDARD',
            },
            {
              warehouseId: warehouse.id,
              code: 'Z-INS',
              name: 'Área de Inspecção & Controlo de Qualidade',
              zoneType: 'INSPECCAO',
              securityLevel: 'RESTRICTED',
            },
            {
              warehouseId: warehouse.id,
              code: 'Z-QUA',
              name: 'Zona de Quarentena & Stock Bloqueado',
              zoneType: 'QUARENTENA',
              securityLevel: 'HIGH_SECURITY',
            },
            {
              warehouseId: warehouse.id,
              code: 'Z-MEC-PIC',
              name: 'Oficina — Picking Rápido Peças Pesados',
              zoneType: 'PICKING',
              securityLevel: 'STANDARD',
            },
            {
              warehouseId: warehouse.id,
              code: 'Z-MEC-PUL',
              name: 'Oficina — Pulmão / Reserva Paletizada',
              zoneType: 'PULMAO',
              securityLevel: 'STANDARD',
            },
            {
              warehouseId: warehouse.id,
              code: 'Z-QUIM',
              name: 'Zona Hazmat — Químicos, Óleos, Tintas & Solventes',
              zoneType: 'PICKING',
              ventilationRequired: true,
              hazmatApproved: true,
              securityLevel: 'RESTRICTED',
            },
            {
              warehouseId: warehouse.id,
              code: 'Z-ESC',
              name: 'Escritório, RH & Consumíveis Administrativos',
              zoneType: 'PICKING',
              humidityControlled: true,
              temperatureControlled: true,
              securityLevel: 'STANDARD',
            },
            {
              warehouseId: warehouse.id,
              code: 'Z-MAN',
              name: 'Manutenção Geral, Eléctrica & Instalações',
              zoneType: 'PICKING',
              humidityControlled: true,
              securityLevel: 'STANDARD',
            },
            {
              warehouseId: warehouse.id,
              code: 'Z-PNE',
              name: 'Zona Pesados — Pneus, Jantes & Cantilever',
              zoneType: 'PULMAO',
              securityLevel: 'STANDARD',
            },
            {
              warehouseId: warehouse.id,
              code: 'Z-EXP',
              name: 'Consolidação, Packing & Expedição Interna/Externa',
              zoneType: 'EXPEDICAO',
              securityLevel: 'STANDARD',
            },
            {
              warehouseId: warehouse.id,
              code: 'Z-DEV',
              name: 'Logística Reversa & Devoluções',
              zoneType: 'DEVOLUCAO',
              securityLevel: 'RESTRICTED',
            },
          ])
          .returning();

        const zoneByCode = new Map(insertedZones.map((z) => [z.code, z]));

        // 3. Classes de Compatibilidade Física & Química
        await tx.insert(wmsCompatibilityClasses).values([
          {
            code: 'MECANICA_SECA',
            name: 'Mecânica Seca & Peças Metálicas',
            description: 'Rolamentos, filtros secos, travões, peças de motor e ferragens.',
            colorHex: '#06B6D4',
            requiresHazmatZone: false,
            requiresVentilation: false,
          },
          {
            code: 'LUBRIFICANTE_OLEO',
            name: 'Lubrificantes, Óleos & Fluidos Técnicos',
            description: 'Óleos de motor/caixa, massas lubrificantes e fluidos hidráulicos com bacia de contenção.',
            colorHex: '#F59E0B',
            requiresHazmatZone: true,
            requiresVentilation: true,
          },
          {
            code: 'QUIMICO_TINTA_SOLVENTE',
            name: 'Químicos, Tintas Gráficas & Solventes',
            description: 'Tintas industriais, solventes inflamáveis e químicos sujeitos a ventilação forçada e FEFO.',
            colorHex: '#EF4444',
            requiresHazmatZone: true,
            requiresVentilation: true,
          },
          {
            code: 'PAPELARIA_ESCRITORIO',
            name: 'Papelaria, Escritório & RH',
            description: 'Resmas A4/A3, toners, pastas e consumíveis administrativos sensíveis a derrames e humidade.',
            colorHex: '#3B82F6',
            requiresHumidityControl: true,
          },
          {
            code: 'ELETRICA_SENSIVEL',
            name: 'Eléctrica, Sensores & Iluminação Frágil',
            description: 'Lâmpadas LED, sensores electrónicos, disjuntores e cablagem técnica.',
            colorHex: '#A855F7',
            requiresHumidityControl: true,
          },
          {
            code: 'PNEUS_VOLUMOSOS',
            name: 'Pneus Pesados & Cargas Volumosas',
            description: 'Pneus 315/80R22.5, câmaras de ar, barras e itens de grande porte.',
            colorHex: '#64748B',
          },
          {
            code: 'GERAL_COMPATIVEL',
            name: 'Artigos Gerais & EPIs Compatíveis',
            description: 'EPIs, ferramentas manuais embaladas e artigos gerais não contaminantes.',
            colorHex: '#10B981',
          },
        ]);

        // 4. Matriz de Regras de Segregação Física
        const rawRules: Array<[string, string, 'ALLOWED' | 'PROHIBITED' | 'SEPARATED_ZONE', string]> = [
          [
            'QUIMICO_TINTA_SOLVENTE',
            'PAPELARIA_ESCRITORIO',
            'PROHIBITED',
            'Risco crítico de contaminação química, vapores e inutilização de papelaria A4/A3 e arquivos de RH.',
          ],
          [
            'LUBRIFICANTE_OLEO',
            'PAPELARIA_ESCRITORIO',
            'PROHIBITED',
            'Risco de derrame de hidrocarbonetos sobre papel, toners e material administrativo.',
          ],
          [
            'QUIMICO_TINTA_SOLVENTE',
            'ELETRICA_SENSIVEL',
            'PROHIBITED',
            'Vapores inflamáveis/solventes são incompatíveis com componentes eléctricos e sensores electrónicos.',
          ],
          [
            'LUBRIFICANTE_OLEO',
            'ELETRICA_SENSIVEL',
            'SEPARATED_ZONE',
            'Óleos e fluidos exigem zona separada de sensores electrónicos e iluminação frágil.',
          ],
          [
            'QUIMICO_TINTA_SOLVENTE',
            'MECANICA_SECA',
            'SEPARATED_ZONE',
            'Tintas e solventes devem permanecer em armário/zona Hazmat ventilada, separados de peças mecânicas.',
          ],
          [
            'LUBRIFICANTE_OLEO',
            'MECANICA_SECA',
            'SEPARATED_ZONE',
            'Lubrificantes devem ficar na zona com contenção de derrames separada do picking seco.',
          ],
          [
            'PNEUS_VOLUMOSOS',
            'ELETRICA_SENSIVEL',
            'SEPARATED_ZONE',
            'Cargas pesadas e volumosas não devem partilhar estrutura com itens eléctricos frágeis.',
          ],
          [
            'PNEUS_VOLUMOSOS',
            'PAPELARIA_ESCRITORIO',
            'PROHIBITED',
            'Resíduos de borracha e peso estrutural dos pneus são incompatíveis com zona de escritório/RH.',
          ],
          [
            'MECANICA_SECA',
            'GERAL_COMPATIVEL',
            'ALLOWED',
            'Peças secas embaladas e EPIs/ferramentas são fisicamente compatíveis.',
          ],
          [
            'PAPELARIA_ESCRITORIO',
            'GERAL_COMPATIVEL',
            'ALLOWED',
            'Artigos gerais limpos podem coabitar com material de escritório e RH.',
          ],
          [
            'LUBRIFICANTE_OLEO',
            'QUIMICO_TINTA_SOLVENTE',
            'ALLOWED',
            'Ambos exigem zona Hazmat ventilada com bacia de retenção (respeitando sub-posições dedicadas).',
          ],
        ];

        await tx.insert(wmsCompatibilityRules).values(
          rawRules.map(([a, b, rule, reason]) => {
            const [classACode, classBCode] = canonicalClassPair(a, b);
            return { classACode, classBCode, rule, reason };
          })
        );

        // 5. Localizações Físicas Hierárquicas (Armazém-Zona-Corredor-Estante-Módulo-Nível-Posição)
        const locationDefs = [
          {
            zoneCode: 'Z-REC',
            code: 'VNA-ZREC-01-01-M1-N1-P1',
            name: 'Doca 01 — Recepção & Conferência',
            structureType: 'ZONA_PALETES',
            locationType: 'RECEPCAO',
            aisle: '01',
            rack: '01',
            module: 'M1',
            level: 'N1',
            position: 'P1',
            maxWeightKg: 5000,
            maxVolumeM3: 24,
            maxUnits: 100000,
            compatibilityClassCode: null,
            allowsMixedSku: true,
            allowsMixedLot: true,
            routeSequence: 10,
            priority: 10,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-INS',
            code: 'VNA-ZINS-01-01-M1-N1-P1',
            name: 'Bancada Inspecção Qualidade',
            structureType: 'CHAO',
            locationType: 'INSPECCAO',
            aisle: '01',
            rack: '01',
            module: 'M1',
            level: 'N1',
            position: 'P1',
            maxWeightKg: 1500,
            maxVolumeM3: 8,
            maxUnits: 20000,
            compatibilityClassCode: null,
            allowsMixedSku: true,
            allowsMixedLot: true,
            routeSequence: 20,
            priority: 20,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-QUA',
            code: 'VNA-ZQUA-01-01-M1-N1-P1',
            name: 'Jaula Quarentena & Não Conformes',
            structureType: 'ARMARIO_SEGURO',
            locationType: 'QUARENTENA',
            aisle: '01',
            rack: '01',
            module: 'M1',
            level: 'N1',
            position: 'P1',
            maxWeightKg: 1200,
            maxVolumeM3: 6,
            maxUnits: 10000,
            compatibilityClassCode: null,
            allowsMixedSku: true,
            allowsMixedLot: true,
            routeSequence: 25,
            priority: 90,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-MEC-PIC',
            code: 'VNA-ZMEC-A-01-M1-N1-P1',
            name: 'Picking Oficina — Corredor A, Estante 01 (Curva A)',
            structureType: 'ESTANTE_PICKING',
            locationType: 'PICKING',
            aisle: 'A',
            rack: '01',
            module: 'M1',
            level: 'N1',
            position: 'P1',
            maxWeightKg: 800,
            maxVolumeM3: 3.5,
            maxUnits: 500,
            compatibilityClassCode: 'MECANICA_SECA',
            allowsMixedSku: true,
            allowsMixedLot: false,
            routeSequence: 100,
            priority: 10,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-MEC-PIC',
            code: 'VNA-ZMEC-A-02-M1-N2-P1',
            name: 'Picking Oficina — Travagem & Suspensão',
            structureType: 'ESTANTE_PICKING',
            locationType: 'PICKING',
            aisle: 'A',
            rack: '02',
            module: 'M1',
            level: 'N2',
            position: 'P1',
            maxWeightKg: 600,
            maxVolumeM3: 2.5,
            maxUnits: 300,
            compatibilityClassCode: 'MECANICA_SECA',
            allowsMixedSku: true,
            allowsMixedLot: false,
            routeSequence: 110,
            priority: 20,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-MEC-PUL',
            code: 'VNA-ZMEC-PUL-P-01-M1-N1-P1',
            name: 'Pulmão Oficina — Estante Selectiva Paletes',
            structureType: 'ESTANTE_SELECTIVA',
            locationType: 'PULMAO',
            aisle: 'P',
            rack: '01',
            module: 'M1',
            level: 'N1',
            position: 'P1',
            maxWeightKg: 2500,
            maxVolumeM3: 10,
            maxUnits: 2000,
            compatibilityClassCode: 'MECANICA_SECA',
            allowsMixedSku: true,
            allowsMixedLot: true,
            routeSequence: 150,
            priority: 30,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-QUIM',
            code: 'VNA-ZQUIM-Q-01-M1-N1-P1',
            name: 'Hazmat Q-01 — Tambores & Bidões Lubrificantes',
            structureType: 'ZONA_PALETES',
            locationType: 'PICKING',
            aisle: 'Q',
            rack: '01',
            module: 'M1',
            level: 'N1',
            position: 'P1',
            maxWeightKg: 2200,
            maxVolumeM3: 6,
            maxUnits: 2500,
            compatibilityClassCode: 'LUBRIFICANTE_OLEO',
            allowsMixedSku: true,
            allowsMixedLot: false,
            routeSequence: 200,
            priority: 15,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-QUIM',
            code: 'VNA-ZQUIM-Q-02-M1-N1-P2',
            name: 'Armário Químicos Ventilado — Tintas & Solventes Gráfica',
            structureType: 'ARMARIO_QUIMICOS',
            locationType: 'PICKING',
            aisle: 'Q',
            rack: '02',
            module: 'M1',
            level: 'N1',
            position: 'P2',
            maxWeightKg: 600,
            maxVolumeM3: 2.2,
            maxUnits: 800,
            compatibilityClassCode: 'QUIMICO_TINTA_SOLVENTE',
            allowsMixedSku: true,
            allowsMixedLot: false,
            routeSequence: 210,
            priority: 15,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-ESC',
            code: 'VNA-ZESC-E-01-M1-N1-P1',
            name: 'Escritório & RH — Papel A4/A3 & Toners (Seco)',
            structureType: 'ESTANTE_PICKING',
            locationType: 'PICKING',
            aisle: 'E',
            rack: '01',
            module: 'M1',
            level: 'N1',
            position: 'P1',
            maxWeightKg: 1200,
            maxVolumeM3: 5,
            maxUnits: 300000,
            compatibilityClassCode: 'PAPELARIA_ESCRITORIO',
            allowsMixedSku: true,
            allowsMixedLot: true,
            routeSequence: 300,
            priority: 10,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-ESC',
            code: 'VNA-ZESC-E-02-M1-N1-P2',
            name: 'Escritório & RH — Armário Seguro Consumíveis & EPIs',
            structureType: 'ARMARIO_SEGURO',
            locationType: 'PICKING',
            aisle: 'E',
            rack: '02',
            module: 'M1',
            level: 'N1',
            position: 'P2',
            maxWeightKg: 500,
            maxVolumeM3: 2.5,
            maxUnits: 5000,
            compatibilityClassCode: 'GERAL_COMPATIVEL',
            allowsMixedSku: true,
            allowsMixedLot: true,
            routeSequence: 310,
            priority: 20,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-MAN',
            code: 'VNA-ZMAN-M-01-M1-N1-P1',
            name: 'Manutenção Geral — Lâmpadas LED, Cabos & Eléctrica',
            structureType: 'ESTANTE_PEQUENOS',
            locationType: 'PICKING',
            aisle: 'M',
            rack: '01',
            module: 'M1',
            level: 'N1',
            position: 'P1',
            maxWeightKg: 650,
            maxVolumeM3: 3,
            maxUnits: 4000,
            compatibilityClassCode: 'ELETRICA_SENSIVEL',
            allowsMixedSku: true,
            allowsMixedLot: true,
            routeSequence: 350,
            priority: 15,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-PNE',
            code: 'VNA-ZPNE-T-01-M1-N1-P1',
            name: 'Cantilever & Chão — Pneus Pesados 315/80R22.5',
            structureType: 'CANTILEVER',
            locationType: 'PULMAO',
            aisle: 'T',
            rack: '01',
            module: 'M1',
            level: 'N1',
            position: 'P1',
            maxWeightKg: 4000,
            maxVolumeM3: 18,
            maxUnits: 80,
            compatibilityClassCode: 'PNEUS_VOLUMOSOS',
            allowsMixedSku: false,
            allowsMixedLot: true,
            routeSequence: 400,
            priority: 25,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-EXP',
            code: 'VNA-ZEXP-01-01-M1-N1-P1',
            name: 'Staging Expedição & Entregas Internas Departamentos',
            structureType: 'CHAO',
            locationType: 'EXPEDICAO',
            aisle: 'X',
            rack: '01',
            module: 'M1',
            level: 'N1',
            position: 'P1',
            maxWeightKg: 3500,
            maxVolumeM3: 16,
            maxUnits: 100000,
            compatibilityClassCode: null,
            allowsMixedSku: true,
            allowsMixedLot: true,
            routeSequence: 900,
            priority: 10,
            status: 'ATIVA',
          },
          {
            zoneCode: 'Z-MEC-PIC',
            code: 'VNA-ZMEC-BLK-01-M1-N1-P1',
            name: 'Posição Interditada (Manutenção Estrutural)',
            structureType: 'ESTANTE_SELECTIVA',
            locationType: 'BLOQUEADA',
            aisle: 'B',
            rack: '01',
            module: 'M1',
            level: 'N1',
            position: 'P1',
            maxWeightKg: 500,
            maxVolumeM3: 2,
            maxUnits: 100,
            compatibilityClassCode: 'MECANICA_SECA',
            allowsMixedSku: false,
            allowsMixedLot: false,
            routeSequence: 999,
            priority: 99,
            status: 'BLOQUEADA',
          },
        ];

        const insertedLocations = await tx
          .insert(wmsLocations)
          .values(
            locationDefs.map((loc) => ({
              warehouseId: warehouse.id,
              zoneId: zoneByCode.get(loc.zoneCode)!.id,
              code: loc.code,
              name: loc.name,
              structureType: loc.structureType,
              locationType: loc.locationType,
              aisle: loc.aisle,
              rack: loc.rack,
              module: loc.module,
              level: loc.level,
              position: loc.position,
              maxWeightKg: loc.maxWeightKg,
              maxVolumeM3: loc.maxVolumeM3,
              maxUnits: loc.maxUnits,
              compatibilityClassCode: loc.compatibilityClassCode,
              allowsMixedSku: loc.allowsMixedSku,
              allowsMixedLot: loc.allowsMixedLot,
              routeSequence: loc.routeSequence,
              priority: loc.priority,
              status: loc.status,
              barcode: `LOC-${loc.code}`,
              checkDigit: computeLocationCheckDigit(loc.code),
            }))
          )
          .returning();

        const locByCode = new Map(insertedLocations.map((l) => [l.code, l]));

        // 6. Categorias Dinâmicas Multicategoria (A, B, C, D, E + Extensível)
        const insertedCategories = await tx
          .insert(wmsCategories)
          .values([
            {
              code: 'OFICINA_PECAS',
              name: 'Oficina Mecânica — Peças, Filtros & Pneus',
              departmentScope: 'OFICINA',
              description: 'Peças de reposição para camiões Volvo, Scania e Mercedes-Benz, rolamentos, travões e pneus.',
              defaultRotationPolicy: 'FIFO',
              defaultCompatibilityClassCode: 'MECANICA_SECA',
              requiresLotByDefault: false,
              tracksExpiryByDefault: false,
            },
            {
              code: 'OFICINA_LUBRIFICANTES',
              name: 'Oficina — Óleos, Lubrificantes & Fluidos',
              departmentScope: 'OFICINA',
              description: 'Óleos sintéticos/minerais 15W40, massas e líquidos hidráulicos com controlo FEFO.',
              defaultRotationPolicy: 'FEFO',
              defaultCompatibilityClassCode: 'LUBRIFICANTE_OLEO',
              requiresLotByDefault: true,
              tracksExpiryByDefault: true,
              defaultMinShelfLifeDays: 180,
            },
            {
              code: 'ESCRITORIO_RH',
              name: 'Escritório, RH & Consumíveis Administrativos',
              departmentScope: 'ESCRITORIO_RH',
              description: 'Papel A4/A3, resmas, toners, arquivadores e material de escritório.',
              defaultRotationPolicy: 'FIFO',
              defaultCompatibilityClassCode: 'PAPELARIA_ESCRITORIO',
              requiresLotByDefault: false,
              tracksExpiryByDefault: false,
            },
            {
              code: 'GRAFICA_IMPRESSAO',
              name: 'Gráfica & Equipamentos de Impressão',
              departmentScope: 'GRAFICA',
              description: 'Tintas industriais CMYK, solventes, toners gráficos e peças de impressão com FEFO.',
              defaultRotationPolicy: 'FEFO',
              defaultCompatibilityClassCode: 'QUIMICO_TINTA_SOLVENTE',
              requiresLotByDefault: true,
              tracksExpiryByDefault: true,
              defaultMinShelfLifeDays: 120,
            },
            {
              code: 'MANUTENCAO_GERAL',
              name: 'Manutenção Geral, Eléctrica & Instalações',
              departmentScope: 'MANUTENCAO_GERAL',
              description: 'Lâmpadas industriais, cabos eléctricos, material hidráulico, canalização e construção.',
              defaultRotationPolicy: 'FIFO',
              defaultCompatibilityClassCode: 'ELETRICA_SENSIVEL',
              requiresLotByDefault: false,
              tracksExpiryByDefault: false,
            },
            {
              code: 'ARTIGOS_GERAIS',
              name: 'Artigos Gerais, EPIs & Mobiliário',
              departmentScope: 'GERAL',
              description: 'Equipamentos de protecção individual, mobiliário e futuros artigos corporativos.',
              defaultRotationPolicy: 'FIFO',
              defaultCompatibilityClassCode: 'GERAL_COMPATIVEL',
              requiresLotByDefault: false,
              tracksExpiryByDefault: false,
            },
          ])
          .returning();

        const catByCode = new Map(insertedCategories.map((c) => [c.code, c]));

        // 7. Centros de Custo Multi-Departamento
        const insertedCostCenters = await tx
          .insert(wmsCostCenters)
          .values([
            { code: 'CC-OFICINA-GERAL', name: 'Oficina Mecânica Baía de Viana', department: 'OFICINA', ownerName: 'Carlos Pires (Chefe de Oficina)' },
            { code: 'CC-FROTA-42-TX-89', name: 'Viatura Volvo FH540 (42-TX-89)', department: 'FROTA', vehiclePlate: '42-TX-89', ownerName: 'Gestão de Frota' },
            { code: 'CC-FROTA-78-ZM-12', name: 'Viatura Scania R500 (78-ZM-12)', department: 'FROTA', vehiclePlate: '78-ZM-12', ownerName: 'Gestão de Frota' },
            { code: 'CC-RH', name: 'Recursos Humanos & Formação', department: 'RH', ownerName: 'Direcção de Recursos Humanos' },
            { code: 'CC-ADMINISTRACAO', name: 'Administração & Escritório Sede', department: 'ADMINISTRACAO', ownerName: 'Direcção Administrativa' },
            { code: 'CC-GRAFICA', name: 'Gráfica Interna & Impressão Industrial', department: 'GRAFICA', ownerName: 'Coordenação Gráfica' },
            { code: 'CC-MANUTENCAO-GERAL', name: 'Manutenção de Instalações & Infraestruturas', department: 'MANUTENCAO_GERAL', ownerName: 'Manutenção Predial' },
            { code: 'CC-APROVISIONAMENTO', name: 'Aprovisionamento & Stock Comum', department: 'APROVISIONAMENTO', ownerName: 'Armazém Central' },
          ])
          .returning();

        const ccByCode = new Map(insertedCostCenters.map((c) => [c.code, c]));

        // 8. Fornecedores Credenciados Multicategoria
        const insertedSuppliers = await tx
          .insert(wmsSuppliers)
          .values([
            {
              code: 'FORN-AUTOSUECO',
              name: 'AutoSueco Angola Lda',
              taxId: '5417012345',
              contactEmail: 'pecas@autosueco.ao',
              contactPhone: '+244 923 410 100',
              address: 'Via Expressa, Viana, Luanda',
              paymentTerms: '30 Dias',
              paymentTermsDays: 30,
              suppliedCategoriesJson: JSON.stringify(['OFICINA_PECAS']),
            },
            {
              code: 'FORN-SONANGOL-LUB',
              name: 'Sonangol Lubrificantes & Fluidos S.A.',
              taxId: '5410008891',
              contactEmail: 'comercial.lub@sonangol.co.ao',
              contactPhone: '+244 923 500 220',
              address: 'Zona Industrial do Cazenga, Luanda',
              paymentTerms: '30 Dias',
              paymentTermsDays: 30,
              suppliedCategoriesJson: JSON.stringify(['OFICINA_LUBRIFICANTES']),
            },
            {
              code: 'FORN-PAPELARIA-LDA',
              name: 'Papelaria & Escritório Luanda S.A.',
              taxId: '5402298761',
              contactEmail: 'vendas@papelarialuanda.ao',
              contactPhone: '+244 924 112 900',
              address: 'Ingombota, Luanda',
              paymentTerms: '15 Dias',
              paymentTermsDays: 15,
              suppliedCategoriesJson: JSON.stringify(['ESCRITORIO_RH', 'ARTIGOS_GERAIS']),
            },
            {
              code: 'FORN-GRAFIPRINT',
              name: 'GrafiPrint Angola — Tintas & Equipamentos',
              taxId: '5419901122',
              contactEmail: 'suporte@grafiprint.ao',
              contactPhone: '+244 923 881 440',
              address: 'Talatona, Luanda',
              paymentTerms: '30 Dias',
              paymentTermsDays: 30,
              suppliedCategoriesJson: JSON.stringify(['GRAFICA_IMPRESSAO']),
            },
            {
              code: 'FORN-ELECTROVIANA',
              name: 'ElectroViana Materiais & Instalações Lda',
              taxId: '5418845500',
              contactEmail: 'orcamentos@electroviana.ao',
              contactPhone: '+244 922 773 100',
              address: 'Estrada de Catete Km 18, Viana',
              paymentTerms: '30 Dias',
              paymentTermsDays: 30,
              suppliedCategoriesJson: JSON.stringify(['MANUTENCAO_GERAL', 'ARTIGOS_GERAIS']),
            },
          ])
          .returning();

        const supByCode = new Map(insertedSuppliers.map((s) => [s.code, s]));

        // 9. Catálogo Universal Multicategoria (12 SKUs reais cobrindo todas as 5 áreas) + UOMs
        const productDefs = [
          {
            internalCode: 'ART-0001',
            sku: 'MEC-FLT-RACOR-90',
            barcode: '5601001000011',
            name: 'Filtro Separador de Gasóleo Racor 2040PM',
            description: 'Elemento filtrante 10 mícron para motores pesados Volvo FH / Scania.',
            catCode: 'OFICINA_PECAS',
            subcategory: 'Filtros',
            brand: 'Parker Racor',
            model: '2040PM-OR',
            manufacturer: 'Parker Hannifin',
            manufacturerRef: '2040PM-OR',
            baseUom: 'UN',
            unitWeightKg: 0.65,
            heightCm: 24,
            widthCm: 11,
            lengthCm: 11,
            volumeM3: 0.0029,
            qtyPerCase: 20,
            qtyPerPallet: 400,
            compatibilityClassCode: 'MECANICA_SECA',
            allowedStructures: ['ESTANTE_PICKING', 'ESTANTE_SELECTIVA', 'ZONA_PALETES'],
            ccCode: 'CC-OFICINA-GERAL',
            supCode: 'FORN-AUTOSUECO',
            compatibleModels: ['Volvo FH540', 'Scania R500', 'Mercedes Actros 2645'],
            abcClass: 'A',
            minPickingQty: 10,
            maxPickingQty: 60,
            minStock: 20,
            maxStock: 200,
            averageUnitCostAoa: 28500,
            uoms: [
              { uomCode: 'UN', uomName: 'Unidade', factorToBase: 1, allowsFractional: false, isDefaultOutbound: true },
              { uomCode: 'CAIXA', uomName: 'Caixa (20 Filtros)', factorToBase: 20, allowsFractional: false, isDefaultInbound: true },
              { uomCode: 'PALETE', uomName: 'Palete (20 Caixas / 400 UN)', factorToBase: 400, allowsFractional: false },
            ],
          },
          {
            internalCode: 'ART-0002',
            sku: 'MEC-ROL-SKF-33215',
            barcode: '5601001000028',
            name: 'Rolamento de Roda Cónico SKF 33215/Q',
            description: 'Rolamento de rolos cónicos para cubos de eixo traseiro de camião pesado.',
            catCode: 'OFICINA_PECAS',
            subcategory: 'Rolamentos',
            brand: 'SKF',
            model: '33215/Q',
            manufacturer: 'SKF Sweden',
            manufacturerRef: 'SKF-33215Q',
            baseUom: 'UN',
            unitWeightKg: 2.3,
            heightCm: 14,
            widthCm: 14,
            lengthCm: 5,
            volumeM3: 0.001,
            qtyPerCase: 10,
            qtyPerPallet: 200,
            compatibilityClassCode: 'MECANICA_SECA',
            allowedStructures: ['ESTANTE_PICKING', 'ESTANTE_SELECTIVA'],
            ccCode: 'CC-OFICINA-GERAL',
            supCode: 'FORN-AUTOSUECO',
            compatibleModels: ['Volvo FH540', 'Scania R500'],
            abcClass: 'A',
            minPickingQty: 6,
            maxPickingQty: 30,
            minStock: 10,
            maxStock: 80,
            averageUnitCostAoa: 64000,
            uoms: [
              { uomCode: 'UN', uomName: 'Unidade', factorToBase: 1, allowsFractional: false, isDefaultOutbound: true },
              { uomCode: 'CAIXA', uomName: 'Caixa (10 Rolamentos)', factorToBase: 10, allowsFractional: false, isDefaultInbound: true },
            ],
          },
          {
            internalCode: 'ART-0003',
            sku: 'MEC-PNEU-315-80R225',
            barcode: '5601001000035',
            name: 'Pneu Pesado Direccional 315/80R22.5 156/150L',
            description: 'Pneu radial de longa duração para rotas nacionais Luanda-Benguela-Lubango.',
            catCode: 'OFICINA_PECAS',
            subcategory: 'Pneus',
            brand: 'Michelin',
            model: 'X Multi Z',
            manufacturer: 'Michelin',
            manufacturerRef: 'MCH-31580R225',
            baseUom: 'UN',
            unitWeightKg: 66,
            heightCm: 107,
            widthCm: 31,
            lengthCm: 107,
            volumeM3: 0.355,
            stackable: false,
            requiresSerial: true,
            compatibilityClassCode: 'PNEUS_VOLUMOSOS',
            allowedStructures: ['CANTILEVER', 'CHAO', 'BLOCOS'],
            ccCode: 'CC-OFICINA-GERAL',
            supCode: 'FORN-AUTOSUECO',
            compatibleModels: ['Volvo FH540', 'Scania R500', 'Mercedes Actros'],
            abcClass: 'A',
            minPickingQty: 4,
            maxPickingQty: 20,
            minStock: 8,
            maxStock: 40,
            averageUnitCostAoa: 485000,
            uoms: [
              { uomCode: 'UN', uomName: 'Pneu (Unidade)', factorToBase: 1, allowsFractional: false, isDefaultInbound: true, isDefaultOutbound: true },
            ],
          },
          {
            internalCode: 'ART-0004',
            sku: 'LUB-OLEO-15W40-RIM',
            barcode: '5601001000042',
            name: 'Óleo Motor Diesel Pesado 15W40 API CI-4',
            description: 'Lubrificante de alto desempenho para motores pesados; sujeito a controlo de lote e validade (FEFO).',
            catCode: 'OFICINA_LUBRIFICANTES',
            subcategory: 'Óleos de Motor',
            brand: 'Shell Rimula',
            model: 'R4 X 15W-40',
            manufacturer: 'Shell / Sonangol',
            manufacturerRef: 'RIM-15W40-200L',
            baseUom: 'LITRO',
            unitWeightKg: 0.89,
            heightCm: 10,
            widthCm: 10,
            lengthCm: 10,
            volumeM3: 0.001,
            hazardous: true,
            requiresVentilation: true,
            requiresLot: true,
            tracksExpiry: true,
            minShelfLifeDays: 180,
            rotationPolicy: 'FEFO',
            compatibilityClassCode: 'LUBRIFICANTE_OLEO',
            allowedStructures: ['ZONA_PALETES', 'CHAO', 'ARMARIO_QUIMICOS'],
            ccCode: 'CC-OFICINA-GERAL',
            supCode: 'FORN-SONANGOL-LUB',
            compatibleModels: ['Todos Motores Diesel Pesados'],
            abcClass: 'A',
            minPickingQty: 80,
            maxPickingQty: 400,
            minStock: 200,
            maxStock: 2000,
            averageUnitCostAoa: 4200,
            uoms: [
              { uomCode: 'LITRO', uomName: 'Litro (Base)', factorToBase: 1, allowsFractional: true, isDefaultOutbound: true },
              { uomCode: 'EMBALAGEM', uomName: 'Embalagem (5 Litros)', factorToBase: 5, allowsFractional: false },
              { uomCode: 'BIDAO', uomName: 'Bidão (20 Litros)', factorToBase: 20, allowsFractional: false },
              { uomCode: 'TAMBOR', uomName: 'Tambor Industrial (200 Litros)', factorToBase: 200, allowsFractional: false, isDefaultInbound: true },
            ],
          },
          {
            internalCode: 'ART-0005',
            sku: 'ESC-PAPEL-A4-80G',
            barcode: '5601001000059',
            name: 'Papel Fotocópia A4 80g/m² Branco Premium',
            description: 'Papel multifunções para administração, facturação AGT e contratos de Recursos Humanos.',
            catCode: 'ESCRITORIO_RH',
            subcategory: 'Papel & Resmas',
            brand: 'Navigator',
            model: 'Universal A4 80g',
            manufacturer: 'The Navigator Company',
            manufacturerRef: 'NAV-A4-80',
            baseUom: 'FOLHA',
            unitWeightKg: 0.005,
            heightCm: 0.01,
            widthCm: 21,
            lengthCm: 29.7,
            volumeM3: 0.000006,
            humiditySensitive: true,
            compatibilityClassCode: 'PAPELARIA_ESCRITORIO',
            allowedStructures: ['ESTANTE_PICKING', 'ESTANTE_SELECTIVA', 'ARMARIO_SEGURO'],
            ccCode: 'CC-ADMINISTRACAO',
            supCode: 'FORN-PAPELARIA-LDA',
            abcClass: 'A',
            minPickingQty: 10000,
            maxPickingQty: 50000,
            minStock: 25000,
            maxStock: 250000,
            averageUnitCostAoa: 11,
            uoms: [
              { uomCode: 'FOLHA', uomName: 'Folha A4 (Base)', factorToBase: 1, allowsFractional: false },
              { uomCode: 'RESMA', uomName: 'Resma (500 Folhas)', factorToBase: 500, allowsFractional: false, isDefaultOutbound: true },
              { uomCode: 'CAIXA', uomName: 'Caixa (10 Resmas / 5.000 Folhas)', factorToBase: 5000, allowsFractional: false, isDefaultInbound: true },
              { uomCode: 'PALETE', uomName: 'Palete (40 Caixas / 200.000 Folhas)', factorToBase: 200000, allowsFractional: false },
            ],
          },
          {
            internalCode: 'ART-0006',
            sku: 'ESC-TONER-HP58X',
            barcode: '5601001000066',
            name: 'Toner LaserJet HP 58X (CF258X) Alto Rendimento',
            description: 'Toner preto para impressoras dos departamentos de RH, Contabilidade e Despacho.',
            catCode: 'ESCRITORIO_RH',
            subcategory: 'Toners & Tinteiros',
            brand: 'HP',
            model: 'CF258X',
            manufacturer: 'HP Inc.',
            manufacturerRef: 'CF258X',
            baseUom: 'UN',
            unitWeightKg: 1.35,
            heightCm: 22,
            widthCm: 36,
            lengthCm: 14,
            volumeM3: 0.011,
            fragile: true,
            humiditySensitive: true,
            compatibilityClassCode: 'PAPELARIA_ESCRITORIO',
            allowedStructures: ['ESTANTE_PICKING', 'ARMARIO_SEGURO'],
            ccCode: 'CC-RH',
            supCode: 'FORN-PAPELARIA-LDA',
            abcClass: 'B',
            minPickingQty: 4,
            maxPickingQty: 20,
            minStock: 6,
            maxStock: 40,
            averageUnitCostAoa: 145000,
            uoms: [
              { uomCode: 'UN', uomName: 'Unidade', factorToBase: 1, allowsFractional: false, isDefaultOutbound: true },
              { uomCode: 'CAIXA', uomName: 'Caixa (6 Toners)', factorToBase: 6, allowsFractional: false, isDefaultInbound: true },
            ],
          },
          {
            internalCode: 'ART-0007',
            sku: 'GRF-TINTA-CYAN-5L',
            barcode: '5601001000073',
            name: 'Tinta Industrial Eco-Solvente Cyan (Impressão Gráfica)',
            description: 'Tinta gráfica para plotter/impressora de grande formato; exige zona Hazmat ventilada e FEFO.',
            catCode: 'GRAFICA_IMPRESSAO',
            subcategory: 'Tintas de Impressão',
            brand: 'Mimaki',
            model: 'SS21 Cyan',
            manufacturer: 'Mimaki Engineering',
            manufacturerRef: 'SPC-0501C-5L',
            baseUom: 'LITRO',
            unitWeightKg: 1.05,
            heightCm: 10,
            widthCm: 10,
            lengthCm: 10,
            volumeM3: 0.0012,
            hazardous: true,
            requiresVentilation: true,
            requiresLot: true,
            tracksExpiry: true,
            minShelfLifeDays: 120,
            rotationPolicy: 'FEFO',
            compatibilityClassCode: 'QUIMICO_TINTA_SOLVENTE',
            allowedStructures: ['ARMARIO_QUIMICOS', 'ZONA_PALETES'],
            ccCode: 'CC-GRAFICA',
            supCode: 'FORN-GRAFIPRINT',
            abcClass: 'A',
            minPickingQty: 10,
            maxPickingQty: 50,
            minStock: 15,
            maxStock: 100,
            averageUnitCostAoa: 38000,
            uoms: [
              { uomCode: 'LITRO', uomName: 'Litro (Base)', factorToBase: 1, allowsFractional: true, isDefaultOutbound: true },
              { uomCode: 'GALAO', uomName: 'Galão (5 Litros)', factorToBase: 5, allowsFractional: false, isDefaultInbound: true },
              { uomCode: 'CAIXA', uomName: 'Caixa (4 Galões / 20 Litros)', factorToBase: 20, allowsFractional: false },
            ],
          },
          {
            internalCode: 'ART-0008',
            sku: 'GRF-SOLV-LIMP-20L',
            barcode: '5601001000080',
            name: 'Solvente de Limpeza de Cabeçotes Gráficos',
            description: 'Solvente técnico inflamável para manutenção de rolos e cabeças de impressão.',
            catCode: 'GRAFICA_IMPRESSAO',
            subcategory: 'Solventes',
            brand: 'GrafiChem',
            model: 'CleanJet Pro',
            manufacturer: 'GrafiChem Europe',
            manufacturerRef: 'GC-SOLV-20',
            baseUom: 'LITRO',
            unitWeightKg: 0.85,
            heightCm: 10,
            widthCm: 10,
            lengthCm: 10,
            volumeM3: 0.0011,
            hazardous: true,
            requiresVentilation: true,
            requiresLot: true,
            tracksExpiry: true,
            minShelfLifeDays: 150,
            rotationPolicy: 'FEFO',
            compatibilityClassCode: 'QUIMICO_TINTA_SOLVENTE',
            allowedStructures: ['ARMARIO_QUIMICOS'],
            ccCode: 'CC-GRAFICA',
            supCode: 'FORN-GRAFIPRINT',
            abcClass: 'B',
            minPickingQty: 10,
            maxPickingQty: 60,
            minStock: 20,
            maxStock: 120,
            averageUnitCostAoa: 14500,
            uoms: [
              { uomCode: 'LITRO', uomName: 'Litro (Base)', factorToBase: 1, allowsFractional: true, isDefaultOutbound: true },
              { uomCode: 'BIDAO', uomName: 'Bidão (20 Litros)', factorToBase: 20, allowsFractional: false, isDefaultInbound: true },
            ],
          },
          {
            internalCode: 'ART-0009',
            sku: 'MAN-LED-T8-18W',
            barcode: '5601001000097',
            name: 'Lâmpada Tubular LED Industrial T8 18W 6500K',
            description: 'Iluminação de alto rendimento para naves de oficina, armazém e escritórios.',
            catCode: 'MANUTENCAO_GERAL',
            subcategory: 'Iluminação & Eléctrica',
            brand: 'Philips',
            model: 'Master LEDtube 1200mm',
            manufacturer: 'Signify',
            manufacturerRef: 'PH-T8-18W-6500',
            baseUom: 'UN',
            unitWeightKg: 0.28,
            heightCm: 4,
            widthCm: 4,
            lengthCm: 120,
            volumeM3: 0.0019,
            fragile: true,
            humiditySensitive: true,
            compatibilityClassCode: 'ELETRICA_SENSIVEL',
            allowedStructures: ['ESTANTE_PEQUENOS', 'ESTANTE_PICKING'],
            ccCode: 'CC-MANUTENCAO-GERAL',
            supCode: 'FORN-ELECTROVIANA',
            abcClass: 'B',
            minPickingQty: 12,
            maxPickingQty: 72,
            minStock: 24,
            maxStock: 240,
            averageUnitCostAoa: 6800,
            uoms: [
              { uomCode: 'UN', uomName: 'Unidade', factorToBase: 1, allowsFractional: false, isDefaultOutbound: true },
              { uomCode: 'CAIXA', uomName: 'Caixa (24 Lâmpadas)', factorToBase: 24, allowsFractional: false, isDefaultInbound: true },
            ],
          },
          {
            internalCode: 'ART-0010',
            sku: 'MAN-CABO-3X25MM',
            barcode: '5601001000103',
            name: 'Cabo Eléctrico Flexível 3x2.5mm² (H05VV-F)',
            description: 'Cabo eléctrico para quadros, tomadas industriais e manutenção de instalações.',
            catCode: 'MANUTENCAO_GERAL',
            subcategory: 'Cabos Eléctricos',
            brand: 'General Cable',
            model: 'H05VV-F 3G2.5',
            manufacturer: 'Prysmian Group',
            manufacturerRef: 'GC-3G25-100M',
            baseUom: 'METRO',
            unitWeightKg: 0.14,
            heightCm: 2,
            widthCm: 2,
            lengthCm: 100,
            volumeM3: 0.0004,
            compatibilityClassCode: 'ELETRICA_SENSIVEL',
            allowedStructures: ['ESTANTE_PEQUENOS', 'ESTANTE_PICKING', 'ESTANTE_SELECTIVA'],
            ccCode: 'CC-MANUTENCAO-GERAL',
            supCode: 'FORN-ELECTROVIANA',
            abcClass: 'C',
            minPickingQty: 50,
            maxPickingQty: 300,
            minStock: 100,
            maxStock: 1000,
            averageUnitCostAoa: 1450,
            uoms: [
              { uomCode: 'METRO', uomName: 'Metro (Base)', factorToBase: 1, allowsFractional: true, isDefaultOutbound: true },
              { uomCode: 'ROLO', uomName: 'Rolo (100 Metros)', factorToBase: 100, allowsFractional: false, isDefaultInbound: true },
            ],
          },
          {
            internalCode: 'ART-0011',
            sku: 'GER-EPI-LUVA-NITR',
            barcode: '5601001000110',
            name: 'Luvas de Protecção Nitrilo Anti-Corte (Par)',
            description: 'EPI de uso transversal para operadores de armazém, mecânicos e manutenção geral.',
            catCode: 'ARTIGOS_GERAIS',
            subcategory: 'Equipamentos de Protecção (EPI)',
            brand: '3M',
            model: 'Comfort Grip Cut-3',
            manufacturer: '3M Safety',
            manufacturerRef: '3M-CG-C3',
            baseUom: 'PAR',
            unitWeightKg: 0.12,
            heightCm: 3,
            widthCm: 12,
            lengthCm: 25,
            volumeM3: 0.0009,
            compatibilityClassCode: 'GERAL_COMPATIVEL',
            allowedStructures: ['ESTANTE_PICKING', 'ARMARIO_SEGURO', 'ESTANTE_PEQUENOS'],
            ccCode: 'CC-APROVISIONAMENTO',
            supCode: 'FORN-ELECTROVIANA',
            abcClass: 'B',
            minPickingQty: 20,
            maxPickingQty: 100,
            minStock: 30,
            maxStock: 300,
            averageUnitCostAoa: 4500,
            uoms: [
              { uomCode: 'PAR', uomName: 'Par (Base)', factorToBase: 1, allowsFractional: false, isDefaultOutbound: true },
              { uomCode: 'PACK', uomName: 'Pack (12 Pares)', factorToBase: 12, allowsFractional: false, isDefaultInbound: true },
            ],
          },
        ];

        const prodBySku = new Map<string, typeof wmsProducts.$inferSelect>();

        for (const p of productDefs) {
          const [inserted] = await tx
            .insert(wmsProducts)
            .values({
              internalCode: p.internalCode,
              sku: p.sku,
              barcode: p.barcode,
              name: p.name,
              description: p.description,
              categoryId: catByCode.get(p.catCode)!.id,
              subcategory: p.subcategory,
              brand: p.brand,
              model: p.model,
              manufacturer: p.manufacturer,
              manufacturerRef: p.manufacturerRef,
              baseUom: p.baseUom,
              unitWeightKg: p.unitWeightKg,
              heightCm: p.heightCm,
              widthCm: p.widthCm,
              lengthCm: p.lengthCm,
              volumeM3: p.volumeM3,
              qtyPerCase: p.qtyPerCase ?? 1,
              qtyPerPallet: p.qtyPerPallet ?? 1,
              stackable: p.stackable ?? true,
              fragile: p.fragile ?? false,
              tempSensitive: false,
              humiditySensitive: p.humiditySensitive ?? false,
              hazardous: p.hazardous ?? false,
              requiresVentilation: p.requiresVentilation ?? false,
              requiresLot: p.requiresLot ?? false,
              requiresSerial: p.requiresSerial ?? false,
              tracksExpiry: p.tracksExpiry ?? false,
              minShelfLifeDays: p.minShelfLifeDays ?? 0,
              rotationPolicy: p.rotationPolicy ?? 'FIFO',
              abcClass: p.abcClass,
              compatibilityClassCode: p.compatibilityClassCode,
              allowedStructureTypesJson: JSON.stringify(p.allowedStructures),
              defaultCostCenterId: ccByCode.get(p.ccCode)!.id,
              preferredSupplierId: supByCode.get(p.supCode)!.id,
              compatibleModelsJson: JSON.stringify(p.compatibleModels ?? []),
              minPickingQty: p.minPickingQty,
              maxPickingQty: p.maxPickingQty,
              minStock: p.minStock,
              maxStock: p.maxStock,
              safetyStock: Math.max(2, Math.round(p.minStock * 0.5)),
              averageUnitCostAoa: p.averageUnitCostAoa,
              lastPurchasePriceAoa: p.averageUnitCostAoa,
            })
            .returning();

          prodBySku.set(inserted.sku, inserted);

          await tx.insert(wmsProductUoms).values(
            p.uoms.map((u) => ({
              productId: inserted.id,
              uomCode: u.uomCode,
              uomName: u.uomName,
              factorToBase: u.factorToBase,
              allowsFractional: u.allowsFractional,
              isDefaultInbound: u.isDefaultInbound ?? false,
              isDefaultOutbound: u.isDefaultOutbound ?? false,
            }))
          );
        }

        // 10. Lotes Iniciais (para FEFO — Óleo 15W40 e Tinta Gráfica)
        const oleoProd = prodBySku.get('LUB-OLEO-15W40-RIM')!;
        const tintaProd = prodBySku.get('GRF-TINTA-CYAN-5L')!;
        const filtroProd = prodBySku.get('MEC-FLT-RACOR-90')!;
        const rolamentoProd = prodBySku.get('MEC-ROL-SKF-33215')!;
        const papelProd = prodBySku.get('ESC-PAPEL-A4-80G')!;
        const tonerProd = prodBySku.get('ESC-TONER-HP58X')!;

        const [lotOleo] = await tx
          .insert(wmsLots)
          .values({
            productId: oleoProd.id,
            lotNumber: 'LOT-RIM-2026-04A',
            manufactureDate: '2026-01-15',
            expiryDate: '2028-01-15',
            qualityStatus: 'APROVADO',
            supplierId: supByCode.get('FORN-SONANGOL-LUB')!.id,
            notes: 'Lote certificado Sonangol Lubrificantes',
          })
          .returning();

        const [lotTinta] = await tx
          .insert(wmsLots)
          .values({
            productId: tintaProd.id,
            lotNumber: 'LOT-MMK-2026-09C',
            manufactureDate: '2026-03-01',
            expiryDate: '2027-06-30',
            qualityStatus: 'APROVADO',
            supplierId: supByCode.get('FORN-GRAFIPRINT')!.id,
            notes: 'Tinta Cyan com validade controlada FEFO',
          })
          .returning();

        // 11. LPNs Iniciais (1 Homogéneo Hazmat + 2 Mistos Compatíveis) + Saldos + Ledger Imutável
        const locQuimOleo = locByCode.get('VNA-ZQUIM-Q-01-M1-N1-P1')!;
        const locQuimTinta = locByCode.get('VNA-ZQUIM-Q-02-M1-N1-P2')!;
        const locMecPic = locByCode.get('VNA-ZMEC-A-01-M1-N1-P1')!;
        const locEsc = locByCode.get('VNA-ZESC-E-01-M1-N1-P1')!;

        const seedLpns = [
          {
            code: 'LPN-2026-0001',
            lpnType: 'PALETE',
            isMixed: false,
            location: locQuimOleo,
            costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id,
            lines: [
              {
                product: oleoProd,
                lotId: lotOleo.id,
                qtyBase: 400, // 2 tambores de 200L
                uomCode: 'TAMBOR',
                qtyInUom: 2,
                costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id,
                department: 'OFICINA',
              },
            ],
          },
          {
            code: 'LPN-2026-0002',
            lpnType: 'CAIXA',
            isMixed: true,
            location: locMecPic,
            costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id,
            lines: [
              {
                product: filtroProd,
                lotId: null,
                qtyBase: 40, // 2 caixas de 20
                uomCode: 'CAIXA',
                qtyInUom: 2,
                costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id,
                department: 'OFICINA',
              },
              {
                product: rolamentoProd,
                lotId: null,
                qtyBase: 10,
                uomCode: 'CAIXA',
                qtyInUom: 1,
                costCenterId: ccByCode.get('CC-OFICINA-GERAL')!.id,
                department: 'OFICINA',
              },
            ],
          },
          {
            code: 'LPN-2026-0003',
            lpnType: 'PALETE',
            isMixed: true,
            location: locEsc,
            costCenterId: ccByCode.get('CC-ADMINISTRACAO')!.id,
            lines: [
              {
                product: papelProd,
                lotId: null,
                qtyBase: 50000, // 10 caixas = 100 resmas = 50.000 folhas
                uomCode: 'CAIXA',
                qtyInUom: 10,
                costCenterId: ccByCode.get('CC-ADMINISTRACAO')!.id,
                department: 'ADMINISTRACAO',
              },
              {
                product: tonerProd,
                lotId: null,
                qtyBase: 12,
                uomCode: 'CAIXA',
                qtyInUom: 2,
                costCenterId: ccByCode.get('CC-RH')!.id,
                department: 'RH',
              },
            ],
          },
          {
            code: 'LPN-2026-0004',
            lpnType: 'CONTENTOR',
            isMixed: false,
            location: locQuimTinta,
            costCenterId: ccByCode.get('CC-GRAFICA')!.id,
            lines: [
              {
                product: tintaProd,
                lotId: lotTinta.id,
                qtyBase: 25, // 5 galões de 5L
                uomCode: 'GALAO',
                qtyInUom: 5,
                costCenterId: ccByCode.get('CC-GRAFICA')!.id,
                department: 'GRAFICA',
              },
            ],
          },
        ];

        let txCounter = 1;
        for (const lpnDef of seedLpns) {
          const totalWeight = lpnDef.lines.reduce(
            (sum, ln) => sum + ln.qtyBase * ln.product.unitWeightKg,
            0
          );
          const totalVolume = lpnDef.lines.reduce(
            (sum, ln) => sum + ln.qtyBase * ln.product.volumeM3,
            0
          );
          const totalUnits = lpnDef.lines.reduce((sum, ln) => sum + ln.qtyBase, 0);

          const [createdLpn] = await tx
            .insert(wmsLpns)
            .values({
              code: lpnDef.code,
              lpnType: lpnDef.lpnType,
              isMixed: lpnDef.isMixed,
              warehouseId: warehouse.id,
              locationId: lpnDef.location.id,
              status: 'ARMAZENADO',
              totalWeightKg: Number(totalWeight.toFixed(3)),
              totalVolumeM3: Number(totalVolume.toFixed(5)),
              costCenterId: lpnDef.costCenterId,
              createdBy: actorName,
            })
            .returning();

          for (const ln of lpnDef.lines) {
            await tx.insert(wmsLpnContents).values({
              lpnId: createdLpn.id,
              productId: ln.product.id,
              lotId: ln.lotId,
              quantityBase: ln.qtyBase,
              uomCode: ln.uomCode,
              stockStatus: 'DISPONIVEL',
              costCenterId: ln.costCenterId,
              unitCostAoa: ln.product.averageUnitCostAoa,
            });

            await tx.insert(wmsInventoryBalances).values({
              productId: ln.product.id,
              warehouseId: warehouse.id,
              locationId: lpnDef.location.id,
              lpnId: createdLpn.id,
              lotId: ln.lotId,
              costCenterId: ln.costCenterId,
              stockStatus: 'DISPONIVEL',
              physicalQty: ln.qtyBase,
              reservedQty: 0,
              unitCostAoa: ln.product.averageUnitCostAoa,
            });

            const txNum = `WMS-SEED-${String(txCounter++).padStart(4, '0')}`;
            await tx.insert(wmsInventoryTransactions).values({
              transactionNumber: txNum,
              idempotencyKey: `seed:${txNum}`,
              txType: 'RECEPCAO',
              productId: ln.product.id,
              warehouseId: warehouse.id,
              toLocationId: lpnDef.location.id,
              lpnId: createdLpn.id,
              lotId: ln.lotId,
              costCenterId: ln.costCenterId,
              department: ln.department,
              documentRef: `SALDO-INICIAL-${lpnDef.code}`,
              beforeQty: 0,
              deltaQty: ln.qtyBase,
              afterQty: ln.qtyBase,
              uomCode: ln.uomCode,
              qtyInUom: ln.qtyInUom,
              unitCostAoa: ln.product.averageUnitCostAoa,
              totalCostAoa: Math.round(ln.qtyBase * ln.product.averageUnitCostAoa),
              stockStatus: 'DISPONIVEL',
              actorUid,
              actorName,
              notes: 'Carga inicial certificada da Fundação WMS (Etapa 2)',
            });
          }

          await tx
            .update(wmsLocations)
            .set({
              currentWeightKg: Number(totalWeight.toFixed(3)),
              currentVolumeM3: Number(totalVolume.toFixed(5)),
              currentUnits: totalUnits,
            })
            .where(eq(wmsLocations.id, lpnDef.location.id));

          await tx.insert(wmsDomainEvents).values({
            eventType: 'LPN_CREATED',
            aggregateType: 'LPN',
            aggregateId: createdLpn.code,
            payloadJson: JSON.stringify({
              lpnCode: createdLpn.code,
              lpnType: createdLpn.lpnType,
              isMixed: createdLpn.isMixed,
              locationCode: lpnDef.location.code,
              lineCount: lpnDef.lines.length,
            }),
            actorUid,
            actorName,
            outboxStatus: 'DISPATCHED',
            processedAt: new Date(),
          });
        }

        await tx.insert(wmsAuditLogs).values({
          entityType: 'WAREHOUSE',
          entityId: warehouse.code,
          action: 'FOUNDATION_INITIALIZED',
          newStateJson: JSON.stringify({
            warehouse: warehouse.code,
            zones: insertedZones.length,
            locations: insertedLocations.length,
            categories: insertedCategories.length,
            products: productDefs.length,
            lpns: seedLpns.length,
          }),
          actorUid,
          actorName,
          reason: 'Inicialização da Fundação WMS Multicategoria (Etapa 2)',
        });
      });
    } catch (error) {
      console.error('WMS Foundation seed failed:', error);
      throw new Error('Falha ao inicializar dados base do armazém WMS.', { cause: error });
    } finally {
      seedInFlight = null;
    }
  })();

  return seedInFlight;
}
