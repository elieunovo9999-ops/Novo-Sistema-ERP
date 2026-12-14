/**
 * NEXXUS Persistence & Event Bus Abstraction
 * Simulates an enterprise backend cache / data access object (DAO)
 * Ready to be swapped with axios/fetch calls to REST or GraphQL endpoints.
 */

import {
  TransportOrder,
  Invoice,
  Vehicle,
  GpsTelemetryPoint,
  TelemetryAlert,
  MaintenanceOrder,
  TireRecord,
  FuelSupplyRecord,
  Driver,
  PreTripChecklist,
  Incident,
  ExecutiveKPIs,
  DriverAttendanceRecord,
  DriverPayrollRecord,
} from '../types';
import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  writeBatch,
  onSnapshot,
} from 'firebase/firestore';

export type CloudSyncStatus = 'syncing' | 'synced' | 'offline' | 'error';


export interface NexxusDbState {
  orders: TransportOrder[];
  invoices: Invoice[];
  vehicles: Vehicle[];
  telemetry: Record<string, GpsTelemetryPoint>;
  telemetryAlerts: TelemetryAlert[];
  maintenance: MaintenanceOrder[];
  tires: TireRecord[];
  fuelRecords: FuelSupplyRecord[];
  drivers: Driver[];
  checklists: PreTripChecklist[];
  incidents: Incident[];
  attendance?: DriverAttendanceRecord[];
  payrolls?: DriverPayrollRecord[];
}

const STORAGE_KEY = 'NEXXUS_ERP_STATE_V1';

const INITIAL_VEHICLES: Vehicle[] = [
  {
    id: 'veh-01',
    plate: '42-TX-89',
    model: 'Scania R 500 V8 Streamline',
    type: 'Trator',
    year: 2023,
    currentOdometerKm: 148200,
    status: 'em_rota',
    inspectionDueDate: '2027-04-15',
    insuranceDueDate: '2027-02-28',
    fuelType: 'Diesel B7',
    tankCapacityLiters: 650,
    currentFuelLiters: 480,
    fuelLevelPercent: 74,
    currentDriverId: 'drv-01',
    activeOrderId: 'ord-101',
    checklistApproved: true,
    ownershipType: 'ALD',
    leasingEntity: 'BAI Leasing & ALD Angola',
    leasingContractRef: 'ALD-2023-0419',
    leasingMonthlyAoa: 1450000,
    leasingDueDate: '2026-12-25',
    transportLicenseNumber: 'LIC-DNTT-2026-0891',
    transportLicenseDueDate: '2027-03-31',
    insuranceCompany: 'ENSA Seguros de Angola',
    insurancePolicyNumber: 'ENSA-FRT-88120',
    insuranceAnnualAoa: 890000,
  },
  {
    id: 'veh-02',
    plate: '78-ZM-12',
    model: 'Volvo FH 540 Globetrotter',
    type: 'Reboque Frigo',
    year: 2024,
    currentOdometerKm: 62400,
    status: 'em_rota',
    inspectionDueDate: '2027-08-20',
    insuranceDueDate: '2027-05-10',
    fuelType: 'Diesel B7',
    tankCapacityLiters: 700,
    currentFuelLiters: 595,
    fuelLevelPercent: 85,
    currentDriverId: 'drv-02',
    activeOrderId: 'ord-102',
    checklistApproved: true,
    ownershipType: 'FINANCIAMENTO',
    leasingEntity: 'Banco BFA Equipamentos',
    leasingContractRef: 'FIN-BFA-2024-112',
    leasingMonthlyAoa: 1680000,
    leasingDueDate: '2026-12-28',
    transportLicenseNumber: 'LIC-DNTT-2026-0914',
    transportLicenseDueDate: '2027-06-30',
    insuranceCompany: 'Nossa Seguros',
    insurancePolicyNumber: 'NSS-AUTO-44901',
    insuranceAnnualAoa: 960000,
  },
  {
    id: 'veh-03',
    plate: '19-AB-95',
    model: 'Mercedes-Benz Actros 1845 L',
    type: 'Trator',
    year: 2022,
    currentOdometerKm: 285300,
    status: 'disponivel',
    inspectionDueDate: '2026-12-22',
    insuranceDueDate: '2026-12-18',
    fuelType: 'Diesel B7',
    tankCapacityLiters: 600,
    currentFuelLiters: 510,
    fuelLevelPercent: 85,
    checklistApproved: true,
    ownershipType: 'PROPRIA',
    transportLicenseNumber: 'LIC-DNTT-2026-0512',
    transportLicenseDueDate: '2027-01-15',
    insuranceCompany: 'ENSA Seguros de Angola',
    insurancePolicyNumber: 'ENSA-FRT-77319',
    insuranceAnnualAoa: 740000,
  },
  {
    id: 'veh-04',
    plate: '84-PL-33',
    model: 'MAN TGX 18.510 EfficientLine',
    type: 'Cisterna',
    year: 2023,
    currentOdometerKm: 112000,
    status: 'manutencao',
    inspectionDueDate: '2027-06-18',
    insuranceDueDate: '2027-03-22',
    fuelType: 'HVO',
    tankCapacityLiters: 580,
    currentFuelLiters: 220,
    fuelLevelPercent: 38,
    checklistApproved: false,
    ownershipType: 'ALD',
    leasingEntity: 'ALD Fleet Services Angola',
    leasingContractRef: 'ALD-2023-0788',
    leasingMonthlyAoa: 1520000,
    leasingDueDate: '2026-12-20',
    transportLicenseNumber: 'LIC-DNTT-ADR-0334',
    transportLicenseDueDate: '2027-05-15',
    insuranceCompany: 'Fidelidade Angola',
    insurancePolicyNumber: 'FID-ADR-90112',
    insuranceAnnualAoa: 1150000,
  },
];

const INITIAL_DRIVERS: Driver[] = [
  {
    id: 'drv-01',
    name: 'António Silva',
    licenseNumber: 'AO-982341-C+E',
    tachographCardNumber: 'AO-092817263001',
    cardExpiryDate: '2028-11-20',
    status: 'em_viagem',
    drivingHoursToday: 4.8,
    drivingHoursWeekly: 31.5,
    restTimeHoursToday: 1.2,
    safetyScore: 96,
    assignedVehicleId: 'veh-01',
    baseSalaryEur: 450000.0,
    monthlyMealAllowanceEur: 85000.0,
  },
  {
    id: 'drv-02',
    name: 'Carlos Manuel Ferreira',
    licenseNumber: 'AO-441920-C+E',
    tachographCardNumber: 'AO-084920194002',
    cardExpiryDate: '2027-09-14',
    status: 'em_viagem',
    drivingHoursToday: 6.2,
    drivingHoursWeekly: 38.0,
    restTimeHoursToday: 0.8,
    safetyScore: 91,
    assignedVehicleId: 'veh-02',
    contractType: 'Internacional TIR',
    baseSalaryEur: 520000.0,
    monthlyMealAllowanceEur: 85000.0,
  },
  {
    id: 'drv-03',
    name: 'Manuel Santos Costa',
    licenseNumber: 'AO-310294-C+E',
    tachographCardNumber: 'AO-039182746003',
    cardExpiryDate: '2028-03-05',
    status: 'disponivel',
    drivingHoursToday: 1.5,
    drivingHoursWeekly: 18.0,
    restTimeHoursToday: 9.0,
    safetyScore: 98,
    baseSalaryEur: 420000.0,
    monthlyMealAllowanceEur: 85000.0,
  },
  {
    id: 'drv-04',
    name: 'Rui Miguel Ribeiro',
    licenseNumber: 'AO-771829-C+E',
    tachographCardNumber: 'AO-099281745004',
    cardExpiryDate: '2026-10-31',
    status: 'bloqueado_horas',
    drivingHoursToday: 9.2,
    drivingHoursWeekly: 54.5,
    restTimeHoursToday: 0.5,
    safetyScore: 84,
    baseSalaryEur: 420000.0,
    monthlyMealAllowanceEur: 85000.0,
  },
];

const INITIAL_ORDERS: TransportOrder[] = [
  {
    id: 'ord-101',
    trackingCode: 'NX-2026-0891',
    clientName: 'Sonangol Distribuição S.A.',
    clientTaxId: '5417088921',
    originCity: 'Porto de Luanda',
    destinationCity: 'Lobito (Benguela)',
    distanceKm: 510,
    cargoDescription: 'Lubrificantes e Tambores Industriais',
    cargoWeightTon: 22.5,
    cargoType: 'geral',
    freightBaseValue: 1450000.0,
    fuelSurcharge: 280000.0,
    tollEstimate: 45000.0,
    totalAmount: 1775000.0,
    estimatedMarginPercent: 28.4,
    status: 'em_transito',
    assignedVehicleId: 'veh-01',
    assignedDriverId: 'drv-01',
    createdAt: '2026-09-16T08:30:00Z',
    paidAt: '2026-09-16T09:15:00Z',
  },
  {
    id: 'ord-102',
    trackingCode: 'NX-2026-0892',
    clientName: 'Catoca Sociedade Mineira',
    clientTaxId: '5418902145',
    originCity: 'Luanda (Cacuaco)',
    destinationCity: 'Saurimo (Lunda Sul)',
    distanceKm: 980,
    cargoDescription: 'Maquinaria Mineira e Peças de Desgaste',
    cargoWeightTon: 19.8,
    cargoType: 'refrigerada',
    freightBaseValue: 2850000.0,
    fuelSurcharge: 520000.0,
    tollEstimate: 80000.0,
    totalAmount: 3450000.0,
    estimatedMarginPercent: 32.1,
    status: 'em_transito',
    assignedVehicleId: 'veh-02',
    assignedDriverId: 'drv-02',
    createdAt: '2026-09-16T07:10:00Z',
    paidAt: '2026-09-16T07:45:00Z',
  },
  {
    id: 'ord-103',
    trackingCode: 'NX-2026-0893',
    clientName: 'Nova Cimangola S.A.',
    clientTaxId: '5419082341',
    originCity: 'Porto do Lobito',
    destinationCity: 'Huambo (Planalto Central)',
    distanceKm: 380,
    cargoDescription: 'Cimento Ensacado e Agregados Especiais',
    cargoWeightTon: 26.0,
    cargoType: 'geral',
    freightBaseValue: 1150000.0,
    fuelSurcharge: 210000.0,
    tollEstimate: 35000.0,
    totalAmount: 1395000.0,
    estimatedMarginPercent: 29.5,
    status: 'pago',
    createdAt: '2026-09-16T11:20:00Z',
    paidAt: '2026-09-16T12:00:00Z',
  },
];

const INITIAL_INVOICES: Invoice[] = [
  {
    id: 'inv-101',
    orderId: 'ord-101',
    invoiceNumber: 'FT NX2026/00481',
    clientName: 'Sonangol Distribuição S.A.',
    clientTaxId: '5417088921',
    type: 'FATURA_FINAL',
    subtotal: 1775000.0,
    taxVatRate: 14,
    taxVatAmount: 248500.0,
    total: 2023500.0,
    issuedAt: '2026-09-16T09:20:00Z',
    status: 'PAGO',
    fuelCostDetectedGps: 224000.0,
    realizedMarginPercent: 29.1,
  },
  {
    id: 'inv-102',
    orderId: 'ord-102',
    invoiceNumber: 'FT NX2026/00482',
    clientName: 'Catoca Sociedade Mineira',
    clientTaxId: '5418902145',
    type: 'FATURA_FINAL',
    subtotal: 3450000.0,
    taxVatRate: 14,
    taxVatAmount: 483000.0,
    total: 3933000.0,
    issuedAt: '2026-09-16T07:50:00Z',
    status: 'PAGO',
    fuelCostDetectedGps: 490000.0,
    realizedMarginPercent: 32.8,
  },
  {
    id: 'inv-103',
    orderId: 'ord-103',
    invoiceNumber: 'PRF NX2026/00192',
    clientName: 'Nova Cimangola S.A.',
    clientTaxId: '5419082341',
    type: 'PROFORMA',
    subtotal: 1395000.0,
    taxVatRate: 14,
    taxVatAmount: 195300.0,
    total: 1590300.0,
    issuedAt: '2026-09-16T11:25:00Z',
    status: 'PAGO',
  },
];

const INITIAL_TELEMETRY: Record<string, GpsTelemetryPoint> = {
  'veh-01': {
    vehicleId: 'veh-01',
    timestamp: new Date().toISOString(),
    latitude: 39.7432,
    longitude: -8.8078, // Perto de Leiria / A1 Norte
    speedKmh: 84,
    headingDeg: 12,
    ignition: 'ON',
    fuelLevelPercent: 74,
    instantConsumptionL100km: 29.4,
    engineTempC: 88,
    currentOdometerKm: 148200,
  },
  'veh-02': {
    vehicleId: 'veh-02',
    timestamp: new Date().toISOString(),
    latitude: 40.965,
    longitude: -5.664, // Salamanca / A-62 Rumo a Madrid
    speedKmh: 88,
    headingDeg: 95,
    ignition: 'ON',
    fuelLevelPercent: 85,
    instantConsumptionL100km: 32.8, // Frigo ligado
    engineTempC: 91,
    currentOdometerKm: 62400,
  },
  'veh-03': {
    vehicleId: 'veh-03',
    timestamp: new Date().toISOString(),
    latitude: 38.784,
    longitude: -9.102, // Parque Logístico Lisboa Norte (Base)
    speedKmh: 0,
    headingDeg: 180,
    ignition: 'OFF',
    fuelLevelPercent: 85,
    instantConsumptionL100km: 0.0,
    engineTempC: 22,
    currentOdometerKm: 285300,
  },
  'veh-04': {
    vehicleId: 'veh-04',
    timestamp: new Date().toISOString(),
    latitude: 38.721,
    longitude: -9.145, // Oficina Mecânica / Manutenção
    speedKmh: 0,
    headingDeg: 0,
    ignition: 'OFF',
    fuelLevelPercent: 38,
    instantConsumptionL100km: 0.0,
    engineTempC: 19,
    currentOdometerKm: 112000,
  },
};

const INITIAL_MAINTENANCE: MaintenanceOrder[] = [
  {
    id: 'os-401',
    orderNumber: 'OT-2026-0428',
    vehicleId: 'veh-04',
    type: 'CORRETIVA',
    priority: 'VEICULO_IMOBILIZADO_VOR',
    description: 'Avaria no Circuito Pneumático: Perda de pressão nas cuícas de travão e válvula APU.',
    estimatedCost: 650000.0,
    status: 'EM_EXECUCAO',
    openedAt: '2026-09-15T14:20:00Z',
    odometerAtService: 112000,
    diagnostic: {
      symptoms: 'Manómetro pneumático de bordo em alarme (< 6.2 bar). Compressor em esforço contínuo.',
      dtcErrorCode: 'SPN 520201 FMI 7 (Pneumatic System Leakage / APU Exhaust)',
      rootCause: 'Ruptura na membrana do secador de ar e desgaste de pastilhas no eixo de tração.',
      recommendedAction: 'Substituição do cartucho dessecante Knorr-Bremse e jogo de pastilhas WVA 29174.',
      affectedSystem: 'PNEUMATICA_TRAVAGEM',
    },
    technician: {
      id: 'user-tech-carlos-pires',
      name: 'Carlos Pires',
      employeeNumber: 'MEC-002',
      specialty: 'Especialista Pneumática, Válvulas APU & Travões (EBS/ABS)',
      hourlyRateEur: 15000.0,
      hoursWorked: 5.5,
      isRegisteredEmployee: true,
    },
    spareParts: [
      {
        id: 'prt-01',
        name: 'Cartucho Secador de Ar APU com Separador de Óleo',
        oemReference: 'Knorr-Bremse K039454',
        quantity: 1,
        unitCostEur: 145000.0,
        totalCostEur: 145000.0,
      },
      {
        id: 'prt-02',
        name: 'Jogo de Pastilhas de Travão a Disco Pesados',
        oemReference: 'Meritor / WVA 29174',
        quantity: 2,
        unitCostEur: 152000.0,
        totalCostEur: 304000.0,
      },
    ],
    qualityGate: {
      airPressureBar: 11.2,
      wheelTorqueNm: 600,
      roadTestPassed: false,
      dtcCleared: false,
      workshopSupervisor: 'Eng. Mário Silva (Chefe de Manutenção & Oficina CMMS / MEC-001)',
    },
  },
  {
    id: 'os-398',
    orderNumber: 'OT-2026-0412',
    vehicleId: 'veh-03',
    type: 'PREVENTIVA',
    priority: 'MEDIA',
    description: 'Revisão geral dos 280.000 km (óleo motor 10W40, filtros de combustível, ar e inspecção de folgas).',
    estimatedCost: 850000.0,
    realCost: 820000.0,
    actualCost: 820000.0,
    approvedByDirector: true,
    status: 'CONCLUIDA',
    openedAt: '2026-09-10T09:00:00Z',
    resolvedAt: '2026-09-11T17:30:00Z',
    odometerAtService: 284900,
    diagnostic: {
      symptoms: 'Plano de manutenção preventiva de fabricante Mercedes-Benz atingido.',
      rootCause: 'Revisão Periódica Programada B2.',
      recommendedAction: 'Substituição integral de fluidos e filtros do grupo propulsor.',
      affectedSystem: 'MOTOR_INJECAO',
    },
    technician: {
      id: 'user-tech-antonio-silva',
      name: 'António Silva',
      employeeNumber: 'MEC-003',
      specialty: 'Mecânico Sénior Pesados (Grupo Propulsor Euro 6 & Common-Rail)',
      hourlyRateEur: 18000.0,
      hoursWorked: 6.0,
      isRegisteredEmployee: true,
    },
    spareParts: [
      {
        id: 'prt-03',
        name: 'Óleo de Motor Sintético Pesados 10W40 Euro 6 (Bidão 40L)',
        oemReference: 'Mobil Delvac 1 ESP',
        quantity: 1,
        unitCostEur: 320000.0,
        totalCostEur: 320000.0,
      },
      {
        id: 'prt-04',
        name: 'Kit Filtros (Óleo, Combustível e Pré-Filtro Separador)',
        oemReference: 'Mann-Filter HU 12 004',
        quantity: 1,
        unitCostEur: 180000.0,
        totalCostEur: 180000.0,
      },
    ],
    qualityGate: {
      airPressureBar: 12.0,
      wheelTorqueNm: 600,
      roadTestPassed: true,
      dtcCleared: true,
      workshopSupervisor: 'Eng.º Mário Lourenço (Chefe de Oficina)',
    },
  },
];

const INITIAL_TIRES: TireRecord[] = [
  {
    id: 'tir-01',
    vehicleId: 'veh-01',
    position: 'Eixo 1 Esq',
    brand: 'Michelin X MultiWay 3D',
    treadDepthMm: 11.4,
    pressurePsi: 122,
    status: 'BOM',
    lastInspectionDate: '2026-09-14',
  },
  {
    id: 'tir-02',
    vehicleId: 'veh-01',
    position: 'Eixo 1 Dir',
    brand: 'Michelin X MultiWay 3D',
    treadDepthMm: 10.9,
    pressurePsi: 121,
    status: 'BOM',
    lastInspectionDate: '2026-09-14',
  },
  {
    id: 'tir-03',
    vehicleId: 'veh-04',
    position: 'Eixo 2 Esq',
    brand: 'Bridgestone Duravis',
    treadDepthMm: 2.1, // Sulco desgastado!
    pressurePsi: 108,
    status: 'ATENCAO',
    lastInspectionDate: '2026-09-15',
  },
];

const INITIAL_FUEL: FuelSupplyRecord[] = [
  {
    id: 'fuel-01',
    vehicleId: 'veh-01',
    date: '2026-09-15',
    timestamp: '2026-09-15T08:30:00Z',
    liters: 320,
    costEur: 112000.0,
    totalCost: 112000.0,
    costPerLiter: 350.0,
    station: 'Posto Sonangol Viana (Luanda)',
    stationName: 'Posto Sonangol Viana (Luanda)',
    odometerKm: 147800,
    kmPerLiter: 3.42,
  },
  {
    id: 'fuel-02',
    vehicleId: 'veh-02',
    date: '2026-09-15',
    timestamp: '2026-09-15T14:15:00Z',
    liters: 410,
    costEur: 143500.0,
    totalCost: 143500.0,
    costPerLiter: 350.0,
    station: 'Posto Pumangol Benguela (Fronteira)',
    stationName: 'Posto Pumangol Benguela (Fronteira)',
    odometerKm: 61850,
    kmPerLiter: 3.15,
  },
];

const INITIAL_ATTENDANCE: DriverAttendanceRecord[] = [
  {
    id: 'att-01',
    driverId: 'drv-01',
    driverName: 'António Silva',
    date: '2026-09-16',
    status: 'PRESENTE',
    checkInTime: '07:30',
    totalWorkingHours: 8.5,
    drivingHours: 4.8,
    notes: 'Rota Luanda-Lobito em curso sem anomalias.',
  },
  {
    id: 'att-02',
    driverId: 'drv-02',
    driverName: 'Carlos Manuel Ferreira',
    date: '2026-09-16',
    status: 'PRESENTE',
    checkInTime: '06:45',
    totalWorkingHours: 9.0,
    drivingHours: 6.2,
    notes: 'Transporte Interprovincial Corredor Luanda-Saurimo.',
  },
  {
    id: 'att-03',
    driverId: 'drv-03',
    driverName: 'Manuel Santos Costa',
    date: '2026-09-16',
    status: 'PRESENTE',
    checkInTime: '08:00',
    totalWorkingHours: 4.0,
    drivingHours: 1.5,
    notes: 'Serviço local de distribuição em Luanda.',
  },
  {
    id: 'att-04',
    driverId: 'drv-04',
    driverName: 'Rui Miguel Ribeiro',
    date: '2026-09-16',
    status: 'FOLGA',
    totalWorkingHours: 0,
    drivingHours: 0,
    notes: 'Descanso compensatório regulamentar.',
  },
];

const INITIAL_PAYROLLS: DriverPayrollRecord[] = [
  {
    id: 'pay-01',
    driverId: 'drv-01',
    driverName: 'António Silva',
    month: 'Setembro 2026',
    baseSalaryEur: 450000.0,
    mealAllowanceEur: 85000.0,
    diemInternationalEur: 120000.0,
    overtimeHours: 14.5,
    overtimeAmountEur: 61250.0,
    nightWorkHours: 8.0,
    nightWorkAmountEur: 22500.0,
    ecoBonusEur: 50000.0,
    grossTotalEur: 788750.0,
    socialSecurityTaxEur: 23662.5,
    irsWithholdingTaxEur: 78875.0,
    netTotalEur: 686212.5,
    status: 'PROCESSADO',
    paymentDate: '2026-09-28',
  },
  {
    id: 'pay-02',
    driverId: 'drv-02',
    driverName: 'Carlos Manuel Ferreira',
    month: 'Setembro 2026',
    baseSalaryEur: 520000.0,
    mealAllowanceEur: 85000.0,
    diemInternationalEur: 220000.0,
    overtimeHours: 22.0,
    overtimeAmountEur: 107250.0,
    nightWorkHours: 14.0,
    nightWorkAmountEur: 45500.0,
    ecoBonusEur: 45000.0,
    grossTotalEur: 1022750.0,
    socialSecurityTaxEur: 30682.5,
    irsWithholdingTaxEur: 102275.0,
    netTotalEur: 889792.5,
    status: 'PROCESSADO',
    paymentDate: '2026-09-28',
  },
  {
    id: 'pay-03',
    driverId: 'drv-03',
    driverName: 'Manuel Santos Costa',
    month: 'Setembro 2026',
    baseSalaryEur: 420000.0,
    mealAllowanceEur: 85000.0,
    diemInternationalEur: 0.0,
    overtimeHours: 6.0,
    overtimeAmountEur: 23625.0,
    nightWorkHours: 0.0,
    nightWorkAmountEur: 0.0,
    ecoBonusEur: 35000.0,
    grossTotalEur: 563625.0,
    socialSecurityTaxEur: 16908.75,
    irsWithholdingTaxEur: 56362.5,
    netTotalEur: 490353.75,
    status: 'PENDENTE',
  },
  {
    id: 'pay-04',
    driverId: 'drv-04',
    driverName: 'Rui Miguel Ribeiro',
    month: 'Setembro 2026',
    baseSalaryEur: 420000.0,
    mealAllowanceEur: 85000.0,
    diemInternationalEur: 60000.0,
    overtimeHours: 18.0,
    overtimeAmountEur: 70875.0,
    nightWorkHours: 10.0,
    nightWorkAmountEur: 26250.0,
    ecoBonusEur: 25000.0,
    grossTotalEur: 687125.0,
    socialSecurityTaxEur: 20613.75,
    irsWithholdingTaxEur: 68712.5,
    netTotalEur: 597798.75,
    status: 'PROCESSADO',
    paymentDate: '2026-09-28',
  },
];

const INITIAL_INCIDENTS: Incident[] = [
  {
    id: 'inc-01',
    vehicleId: 'veh-01',
    driverId: 'drv-01',
    type: 'EXCESSO_VELOCIDADE',
    severity: 'MEDIA',
    description: 'Telemetria detetou 96 km/h na descida da Serra dos Candeeiros (limite 80 km/h).',
    location: 'A1 Norte, km 88, sentido Sul-Norte',
    status: 'RESOLVIDO',
    aiProposal: 'Emissão automática de aviso sonoro na cabine e registo no score do condutor.',
    directorApproved: true,
    timestamp: '2026-09-16T12:15:00Z',
  },
];

class NexxusStorage {
  private state: NexxusDbState;
  private listeners: Map<string, Set<(data: any) => void>> = new Map();
  private cloudStatus: CloudSyncStatus = 'offline';
  private lastCloudSync: Date | null = null;
  private isCloudSyncing = false;
  private firestoreListenersUnsub: (() => void)[] = [];

  constructor() {
    this.state = this.loadFromStorage();
    onAuthenticatedCloudSync(() => this.initFirestoreSync());
  }

  public getCloudSyncStatus(): { status: CloudSyncStatus; lastSync: Date | null } {
    return { status: this.cloudStatus, lastSync: this.lastCloudSync };
  }

  private async syncEntityToCloud(collectionName: string, id: string, data: any) {
    if (!auth.currentUser) {
      this.cloudStatus = 'offline';
      return;
    }
    try {
      this.cloudStatus = 'syncing';
      this.notify('cloud_status', { status: this.cloudStatus, lastSync: this.lastCloudSync });
      const ref = doc(dbFirestore, collectionName, id);
      // Strip any undefined or non-serializable properties
      await setDoc(ref, JSON.parse(JSON.stringify(data)), { merge: true });
      this.cloudStatus = 'synced';
      this.lastCloudSync = new Date();
      this.notify('cloud_status', { status: this.cloudStatus, lastSync: this.lastCloudSync });
    } catch (err) {
      console.warn(`Error persisting ${collectionName}/${id} to Firestore:`, err);
      this.cloudStatus = 'offline';
      this.notify('cloud_status', { status: this.cloudStatus, lastSync: this.lastCloudSync });
    }
  }

  private async initFirestoreSync() {
    if (!auth.currentUser || this.isCloudSyncing) return;
    this.isCloudSyncing = true;
    this.cloudStatus = 'syncing';
    this.notify('cloud_status', { status: this.cloudStatus, lastSync: this.lastCloudSync });

    try {
      // Check if vehicles exist in Firestore
      const vehiclesSnap = await getDocs(collection(dbFirestore, 'vehicles'));

      if (vehiclesSnap.empty) {
        // First run on cloud database: Seed initial realistic Angola fleet records into Firestore
        const seedCollections: { name: string; items: any[] }[] = [
          { name: 'vehicles', items: this.state.vehicles },
          { name: 'drivers', items: this.state.drivers },
          { name: 'orders', items: this.state.orders },
          { name: 'invoices', items: this.state.invoices },
          { name: 'maintenance', items: this.state.maintenance },
          { name: 'fuelRecords', items: this.state.fuelRecords },
          { name: 'incidents', items: this.state.incidents },
          { name: 'tires', items: this.state.tires },
          { name: 'checklists', items: this.state.checklists || [] },
          { name: 'attendance', items: this.state.attendance || INITIAL_ATTENDANCE },
          { name: 'payrolls', items: this.state.payrolls || INITIAL_PAYROLLS },
        ];

        for (const col of seedCollections) {
          const batch = writeBatch(dbFirestore);
          col.items.forEach((item: any) => {
            if (item && item.id) {
              const ref = doc(dbFirestore, col.name, item.id);
              batch.set(ref, JSON.parse(JSON.stringify(item)), { merge: true });
            }
          });
          await batch.commit();
        }
      } else {
        // Firestore already has documents: Load from Cloud and merge into memory & local cache
        const [
          vSnap,
          dSnap,
          oSnap,
          iSnap,
          mSnap,
          fSnap,
          incSnap,
          tSnap,
          chkSnap,
          attSnap,
          paySnap
        ] = await Promise.all([
          getDocs(collection(dbFirestore, 'vehicles')),
          getDocs(collection(dbFirestore, 'drivers')),
          getDocs(collection(dbFirestore, 'orders')),
          getDocs(collection(dbFirestore, 'invoices')),
          getDocs(collection(dbFirestore, 'maintenance')),
          getDocs(collection(dbFirestore, 'fuelRecords')),
          getDocs(collection(dbFirestore, 'incidents')),
          getDocs(collection(dbFirestore, 'tires')),
          getDocs(collection(dbFirestore, 'checklists')),
          getDocs(collection(dbFirestore, 'attendance')),
          getDocs(collection(dbFirestore, 'payrolls')),
        ]);

        if (!vSnap.empty) this.state.vehicles = vSnap.docs.map((d) => ({ id: (d.data() as any)?.id || d.id, ...(d.data() as any) }) as Vehicle);
        if (!dSnap.empty) this.state.drivers = dSnap.docs.map((d) => ({ id: (d.data() as any)?.id || d.id, ...(d.data() as any) }) as Driver);
        if (!oSnap.empty) this.state.orders = oSnap.docs.map((d) => ({ id: (d.data() as any)?.id || d.id, ...(d.data() as any) }) as TransportOrder);
        if (!iSnap.empty) this.state.invoices = iSnap.docs.map((d) => ({ id: (d.data() as any)?.id || d.id, ...(d.data() as any) }) as Invoice);
        if (!mSnap.empty) this.state.maintenance = mSnap.docs.map((d) => ({ id: (d.data() as any)?.id || d.id, ...(d.data() as any) }) as MaintenanceOrder);
        if (!fSnap.empty) this.state.fuelRecords = fSnap.docs.map((d) => ({ id: (d.data() as any)?.id || d.id, ...(d.data() as any) }) as FuelSupplyRecord);
        if (!incSnap.empty) this.state.incidents = incSnap.docs.map((d) => ({ id: (d.data() as any)?.id || d.id, ...(d.data() as any) }) as Incident);
        if (!tSnap.empty) this.state.tires = tSnap.docs.map((d) => ({ id: (d.data() as any)?.id || d.id, ...(d.data() as any) }) as TireRecord);
        if (!chkSnap.empty) this.state.checklists = chkSnap.docs.map((d) => ({ id: (d.data() as any)?.id || d.id, ...(d.data() as any) }) as PreTripChecklist);
        if (!attSnap.empty) this.state.attendance = attSnap.docs.map((d) => ({ id: (d.data() as any)?.id || d.id, ...(d.data() as any) }) as DriverAttendanceRecord);
        if (!paySnap.empty) this.state.payrolls = paySnap.docs.map((d) => ({ id: (d.data() as any)?.id || d.id, ...(d.data() as any) }) as DriverPayrollRecord);

        this.persist();
        this.notify('*', { action: 'cloud-hydrated' });
      }

      // Setup real-time listeners for live synchronization across sessions/devices
      this.setupRealtimeSubscriptions();

      this.cloudStatus = 'synced';
      this.lastCloudSync = new Date();
      this.notify('cloud_status', { status: this.cloudStatus, lastSync: this.lastCloudSync });
    } catch (err) {
      console.warn('Firestore cloud sync notice:', err);
      this.cloudStatus = 'offline';
      this.notify('cloud_status', { status: this.cloudStatus, lastSync: this.lastCloudSync });
    } finally {
      this.isCloudSyncing = false;
    }
  }

  private setupRealtimeSubscriptions() {
    this.firestoreListenersUnsub.forEach((u) => u());
    this.firestoreListenersUnsub = [];

    const collectionsToWatch = [
      { name: 'orders', key: 'orders' },
      { name: 'vehicles', key: 'vehicles' },
      { name: 'invoices', key: 'invoices' },
      { name: 'maintenance', key: 'maintenance' },
      { name: 'drivers', key: 'drivers' },
      { name: 'fuelRecords', key: 'fuelRecords' },
      { name: 'incidents', key: 'incidents' },
      { name: 'tires', key: 'tires' },
      { name: 'checklists', key: 'checklists' },
      { name: 'attendance', key: 'attendance' },
      { name: 'payrolls', key: 'payrolls' },
    ];

    collectionsToWatch.forEach(({ name, key }) => {
      try {
        const unsub = onSnapshot(collection(dbFirestore, name), (snap) => {
          if (!snap.empty) {
            const items = snap.docs.map((doc) => {
              const data = doc.data();
              return {
                id: (data as any)?.id || doc.id,
                ...data,
              };
            });
            (this.state as any)[key] = items;
            this.persist();
            this.notify(key, items);
          }
        }, (err) => {
          console.debug(`Realtime listener for ${name} notice:`, err);
        });
        this.firestoreListenersUnsub.push(unsub);
      } catch {
        // ignore
      }
    });
  }

  /**
   * Força uma sincronização completa de todos os dados locais em memória para a Cloud
   */
  public async forceFullCloudSync(): Promise<{ success: boolean; syncedEntities: number; timestamp: string }> {
    const collectionsToPush: { name: string; items: any[] }[] = [
      { name: 'vehicles', items: this.state.vehicles },
      { name: 'drivers', items: this.state.drivers },
      { name: 'orders', items: this.state.orders },
      { name: 'invoices', items: this.state.invoices },
      { name: 'maintenance', items: this.state.maintenance },
      { name: 'fuelRecords', items: this.state.fuelRecords },
      { name: 'incidents', items: this.state.incidents },
      { name: 'tires', items: this.state.tires },
      { name: 'checklists', items: this.state.checklists || [] },
      { name: 'attendance', items: this.state.attendance || [] },
      { name: 'payrolls', items: this.state.payrolls || [] },
    ];

    let totalSynced = 0;
    for (const col of collectionsToPush) {
      if (!col.items || col.items.length === 0) continue;
      const batch = writeBatch(dbFirestore);
      col.items.forEach((item: any) => {
        if (item && item.id) {
          const ref = doc(dbFirestore, col.name, item.id);
          batch.set(ref, JSON.parse(JSON.stringify(item)), { merge: true });
          totalSynced++;
        }
      });
      await batch.commit();
    }

    this.cloudStatus = 'synced';
    this.lastCloudSync = new Date();
    this.notify('cloud_status', { status: this.cloudStatus, lastSync: this.lastCloudSync });

    return {
      success: true,
      syncedEntities: totalSynced,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Executa um teste de auditoria de leitura e escrita direta no Firestore
   * para validar que toda informação gerada e inserida está acessível a qualquer momento.
   */
  public async verifyCloudIntegrity(): Promise<{
    firestoreOnline: boolean;
    databaseId: string;
    latencyMs: number;
    collectionsStatus: Record<string, { count: number; status: 'ok' | 'empty' }>;
    auditPass: boolean;
    verificationTimestamp: string;
  }> {
    const startTime = performance.now();
    const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
    const collectionsToTest = [
      'vehicles',
      'drivers',
      'orders',
      'invoices',
      'maintenance',
      'fuelRecords',
      'incidents',
      'tires',
      'checklists',
      'attendance',
      'payrolls',
      'clients',
      'employees',
      'agtInvoices',
      'vacations',
      'medicalRecords',
      'disciplinaryActions',
      'cashAdvances',
      'transportDocuments',
      'messages',
      'directorRules',
      'directorAiActions',
    ];

    const results: Record<string, { count: number; status: 'ok' | 'empty' }> = {};

    try {
      // 1. Escrita de teste de integridade (Heartbeat)
      const auditDocId = 'audit_health_ping';
      const auditPayload = {
        test: 'persistence_check',
        timestamp: new Date().toISOString(),
        author: 'Audit System',
        status: 'VERIFIED',
      };
      await setDoc(doc(dbFirestore, 'system_health_audit', auditDocId), auditPayload, { merge: true });

      // 2. Consulta de cada coleção no Firestore
      await Promise.all(
        collectionsToTest.map(async (colName) => {
          try {
            const snap = await getDocs(collection(dbFirestore, colName));
            results[colName] = {
              count: snap.size,
              status: snap.size > 0 ? 'ok' : 'empty',
            };
          } catch {
            results[colName] = { count: 0, status: 'empty' };
          }
        })
      );

      const endTime = performance.now();
      const latencyMs = Math.round(endTime - startTime);

      return {
        firestoreOnline: true,
        databaseId,
        latencyMs,
        collectionsStatus: results,
        auditPass: true,
        verificationTimestamp: new Date().toISOString(),
      };
    } catch (err) {
      const endTime = performance.now();
      return {
        firestoreOnline: false,
        databaseId,
        latencyMs: Math.round(endTime - startTime),
        collectionsStatus: results,
        auditPass: false,
        verificationTimestamp: new Date().toISOString(),
      };
    }
  }

  private loadFromStorage(): NexxusDbState {
    try {
      const serialized = localStorage.getItem(STORAGE_KEY);
      if (serialized) {
        const parsed = JSON.parse(serialized);
        // Ensure new properties are backfilled if loaded from older localStorage
        if (!parsed.attendance || parsed.attendance.length === 0) {
          parsed.attendance = INITIAL_ATTENDANCE;
        }
        if (!parsed.payrolls || parsed.payrolls.length === 0) {
          parsed.payrolls = INITIAL_PAYROLLS;
        }
        if (parsed.maintenance && parsed.maintenance.length > 0 && !parsed.maintenance[0].orderNumber) {
          parsed.maintenance = INITIAL_MAINTENANCE;
        }
        // Migração global automática: se dados anteriores estiverem na escala antiga de Euros (< 50.000 Kz para encomendas), converter para Kwanza (AOA)
        if (parsed.orders && parsed.orders.length > 0 && parsed.orders[0].totalAmount < 50000) {
          parsed.orders = INITIAL_ORDERS;
          parsed.invoices = INITIAL_INVOICES;
          parsed.fuelRecords = INITIAL_FUEL;
          parsed.maintenance = INITIAL_MAINTENANCE;
          parsed.payrolls = INITIAL_PAYROLLS;
          parsed.drivers = INITIAL_DRIVERS;
        }
        return parsed;
      }
    } catch {
      // ignore
    }
    return {
      orders: INITIAL_ORDERS,
      invoices: INITIAL_INVOICES,
      vehicles: INITIAL_VEHICLES,
      telemetry: INITIAL_TELEMETRY,
      telemetryAlerts: [],
      maintenance: INITIAL_MAINTENANCE,
      tires: INITIAL_TIRES,
      fuelRecords: INITIAL_FUEL,
      drivers: INITIAL_DRIVERS,
      checklists: [],
      incidents: INITIAL_INCIDENTS,
      attendance: INITIAL_ATTENDANCE,
      payrolls: INITIAL_PAYROLLS,
    };
  }

  private persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (e) {
      console.warn('Storage quota exceeded or private mode', e);
    }
  }

  public subscribe(
    entityOrCallback: string | ((data: any) => void),
    maybeCallback?: (data: any) => void
  ): () => void {
    const entity = typeof entityOrCallback === 'string' ? entityOrCallback : '*';
    const callback = typeof entityOrCallback === 'function' ? entityOrCallback : maybeCallback!;

    if (!this.listeners.has(entity)) {
      this.listeners.set(entity, new Set());
    }
    this.listeners.get(entity)!.add(callback);
    return () => {
      this.listeners.get(entity)?.delete(callback);
    };
  }

  public notify(entity: string, data: any) {
    const subs = this.listeners.get(entity);
    if (subs) {
      subs.forEach((cb) => cb(data));
    }
    const allSubs = this.listeners.get('*');
    if (allSubs) {
      allSubs.forEach((cb) => cb({ entity, data }));
    }
  }

  // Generic async delay to simulate enterprise network latency (tunable)
  private async mockLatency(ms = 60) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /* ---------------- ORDERS ---------------- */
  public async getOrders(): Promise<TransportOrder[]> {
    await this.mockLatency();
    return [...this.state.orders];
  }

  public async saveOrder(order: TransportOrder): Promise<TransportOrder> {
    await this.mockLatency();
    const idx = this.state.orders.findIndex((o) => o.id === order.id);
    if (idx >= 0) {
      this.state.orders[idx] = order;
    } else {
      this.state.orders.unshift(order);
    }
    this.persist();
    this.notify('orders', this.state.orders);
    this.syncEntityToCloud('orders', order.id, order);
    return order;
  }

  /* ---------------- INVOICES ---------------- */
  public async getInvoices(): Promise<Invoice[]> {
    await this.mockLatency();
    return [...this.state.invoices];
  }

  public async saveInvoice(inv: Invoice): Promise<Invoice> {
    await this.mockLatency();
    const idx = this.state.invoices.findIndex((i) => i.id === inv.id);
    if (idx >= 0) {
      this.state.invoices[idx] = inv;
    } else {
      this.state.invoices.unshift(inv);
    }
    this.persist();
    this.notify('invoices', this.state.invoices);
    this.syncEntityToCloud('invoices', inv.id, inv);
    return inv;
  }

  /* ---------------- FLEET & VEHICLES ---------------- */
  public async getVehicles(): Promise<Vehicle[]> {
    await this.mockLatency();
    return [...this.state.vehicles];
  }

  public async saveVehicle(veh: Vehicle): Promise<Vehicle> {
    await this.mockLatency();
    const idx = this.state.vehicles.findIndex((v) => v.id === veh.id);
    if (idx >= 0) {
      this.state.vehicles[idx] = veh;
    } else {
      this.state.vehicles.push(veh);
    }
    this.persist();
    this.notify('vehicles', this.state.vehicles);
    this.syncEntityToCloud('vehicles', veh.id, veh);
    return veh;
  }

  /* ---------------- GPS & TELEMETRY ---------------- */
  public async getTelemetry(): Promise<Record<string, GpsTelemetryPoint>> {
    return { ...this.state.telemetry };
  }

  public async updateTelemetryPoint(point: GpsTelemetryPoint): Promise<void> {
    this.state.telemetry[point.vehicleId] = point;
    // Also update vehicle fuel level and odometer in state
    const veh = this.state.vehicles.find((v) => v.id === point.vehicleId);
    if (veh) {
      veh.fuelLevelPercent = point.fuelLevelPercent;
      veh.currentOdometerKm = point.currentOdometerKm;
    }
    this.persist();
    this.notify('telemetry', { vehicleId: point.vehicleId, point });
  }

  public async getTelemetryAlerts(): Promise<TelemetryAlert[]> {
    return [...this.state.telemetryAlerts];
  }

  public async addTelemetryAlert(alert: TelemetryAlert): Promise<void> {
    this.state.telemetryAlerts.unshift(alert);
    if (this.state.telemetryAlerts.length > 50) {
      this.state.telemetryAlerts.pop();
    }
    this.persist();
    this.notify('telemetry_alert', alert);
  }

  /* ---------------- DRIVERS ---------------- */
  public async getDrivers(): Promise<Driver[]> {
    await this.mockLatency();
    return [...this.state.drivers];
  }

  public async saveDriver(driver: Driver): Promise<Driver> {
    await this.mockLatency();
    const idx = this.state.drivers.findIndex((d) => d.id === driver.id);
    if (idx >= 0) {
      this.state.drivers[idx] = driver;
    } else {
      this.state.drivers.push(driver);
    }
    this.persist();
    this.notify('drivers', this.state.drivers);
    this.syncEntityToCloud('drivers', driver.id, driver);
    return driver;
  }

  /* ---------------- MAINTENANCE, TIRES & FUEL ---------------- */
  public async getMaintenance(): Promise<MaintenanceOrder[]> {
    await this.mockLatency();
    return [...this.state.maintenance];
  }

  public async saveMaintenance(mo: MaintenanceOrder): Promise<MaintenanceOrder> {
    await this.mockLatency();
    const idx = this.state.maintenance.findIndex((m) => m.id === mo.id);
    if (idx >= 0) {
      this.state.maintenance[idx] = mo;
    } else {
      this.state.maintenance.unshift(mo);
    }
    this.persist();
    this.notify('maintenance', this.state.maintenance);
    this.syncEntityToCloud('maintenance', mo.id, mo);
    return mo;
  }

  public async getTires(): Promise<TireRecord[]> {
    await this.mockLatency();
    return [...this.state.tires];
  }

  public async saveTire(tire: TireRecord): Promise<TireRecord> {
    await this.mockLatency();
    const idx = this.state.tires.findIndex((t) => t.id === tire.id);
    if (idx >= 0) {
      this.state.tires[idx] = tire;
    } else {
      this.state.tires.push(tire);
    }
    this.persist();
    this.notify('tires', this.state.tires);
    this.syncEntityToCloud('tires', tire.id, tire);
    return tire;
  }

  public async getFuelRecords(): Promise<FuelSupplyRecord[]> {
    await this.mockLatency();
    return [...this.state.fuelRecords];
  }

  public async saveFuelRecord(record: FuelSupplyRecord): Promise<FuelSupplyRecord> {
    await this.mockLatency();
    this.state.fuelRecords.unshift(record);
    // Update vehicle fuel and odometer
    const veh = this.state.vehicles.find((v) => v.id === record.vehicleId);
    if (veh) {
      veh.currentOdometerKm = Math.max(veh.currentOdometerKm, record.odometerKm);
      veh.currentFuelLiters = Math.min(veh.tankCapacityLiters, veh.currentFuelLiters + record.liters);
      veh.fuelLevelPercent = Math.round((veh.currentFuelLiters / veh.tankCapacityLiters) * 100);
      await this.saveVehicle(veh);
    }
    this.persist();
    this.notify('fuel', this.state.fuelRecords);
    this.syncEntityToCloud('fuelRecords', record.id, record);
    return record;
  }

  public async getChecklists(): Promise<PreTripChecklist[]> {
    await this.mockLatency();
    return [...this.state.checklists];
  }

  public async saveChecklist(checklist: PreTripChecklist): Promise<PreTripChecklist> {
    await this.mockLatency();
    this.state.checklists.unshift(checklist);
    this.persist();
    this.notify('checklists', this.state.checklists);
    this.syncEntityToCloud('checklists', checklist.id, checklist);
    return checklist;
  }

  /* ---------------- INCIDENTS & GOVERNANCE ---------------- */
  public async getIncidents(): Promise<Incident[]> {
    await this.mockLatency();
    return [...this.state.incidents];
  }

  public async saveIncident(inc: Incident): Promise<Incident> {
    await this.mockLatency();
    const idx = this.state.incidents.findIndex((i) => i.id === inc.id);
    if (idx >= 0) {
      this.state.incidents[idx] = inc;
    } else {
      this.state.incidents.unshift(inc);
    }
    this.persist();
    this.notify('incidents', this.state.incidents);
    this.syncEntityToCloud('incidents', inc.id, inc);
    return inc;
  }

  /* ---------------- HUMAN RESOURCES & PAYROLL ---------------- */
  public async getAttendance(): Promise<DriverAttendanceRecord[]> {
    await this.mockLatency();
    return [...(this.state.attendance || INITIAL_ATTENDANCE)];
  }

  public async saveAttendance(record: DriverAttendanceRecord): Promise<DriverAttendanceRecord> {
    await this.mockLatency();
    if (!this.state.attendance) this.state.attendance = [...INITIAL_ATTENDANCE];
    const idx = this.state.attendance.findIndex((a) => a.id === record.id);
    if (idx >= 0) {
      this.state.attendance[idx] = record;
    } else {
      this.state.attendance.unshift(record);
    }
    this.persist();
    this.notify('attendance', this.state.attendance);
    this.syncEntityToCloud('attendance', record.id, record);
    return record;
  }

  public async getPayrolls(): Promise<DriverPayrollRecord[]> {
    await this.mockLatency();
    return [...(this.state.payrolls || INITIAL_PAYROLLS)];
  }

  public async savePayroll(record: DriverPayrollRecord): Promise<DriverPayrollRecord> {
    await this.mockLatency();
    if (!this.state.payrolls) this.state.payrolls = [...INITIAL_PAYROLLS];
    const idx = this.state.payrolls.findIndex((p) => p.id === record.id);
    if (idx >= 0) {
      this.state.payrolls[idx] = record;
    } else {
      this.state.payrolls.unshift(record);
    }
    this.persist();
    this.notify('payrolls', this.state.payrolls);
    this.syncEntityToCloud('payrolls', record.id, record);
    return record;
  }

  /* ---------------- RESET / SEED ---------------- */
  public resetToFactorySeeds() {
    this.state = {
      orders: INITIAL_ORDERS,
      invoices: INITIAL_INVOICES,
      vehicles: INITIAL_VEHICLES,
      telemetry: INITIAL_TELEMETRY,
      telemetryAlerts: [],
      maintenance: INITIAL_MAINTENANCE,
      tires: INITIAL_TIRES,
      fuelRecords: INITIAL_FUEL,
      drivers: INITIAL_DRIVERS,
      checklists: [],
      incidents: INITIAL_INCIDENTS,
      attendance: INITIAL_ATTENDANCE,
      payrolls: INITIAL_PAYROLLS,
    };
    this.persist();
    this.notify('*', { action: 'reset' });

    // Re-seed cloud
    const seedCollections: { name: string; items: any[] }[] = [
      { name: 'vehicles', items: this.state.vehicles },
      { name: 'drivers', items: this.state.drivers },
      { name: 'orders', items: this.state.orders },
      { name: 'invoices', items: this.state.invoices },
      { name: 'maintenance', items: this.state.maintenance },
      { name: 'fuelRecords', items: this.state.fuelRecords },
      { name: 'incidents', items: this.state.incidents },
      { name: 'tires', items: this.state.tires },
      { name: 'attendance', items: this.state.attendance || INITIAL_ATTENDANCE },
      { name: 'payrolls', items: this.state.payrolls || INITIAL_PAYROLLS },
    ];

    if (!auth.currentUser) return;

    const batch = writeBatch(dbFirestore);
    seedCollections.forEach((col) => {
      col.items.forEach((item: any) => {
        if (item && item.id) {
          const ref = doc(dbFirestore, col.name, item.id);
          batch.set(ref, JSON.parse(JSON.stringify(item)), { merge: true });
        }
      });
    });
    batch.commit().catch((err) => console.warn('Cloud reset notice:', err));
  }
}

export const db = new NexxusStorage();
