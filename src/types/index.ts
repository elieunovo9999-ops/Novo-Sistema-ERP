/**
 * NEXXUS — Enterprise Supply Chain & Logistics Architecture
 * Core Domain Types & Data Contracts
 */

export type ClusterId = 'comercial' | 'operacao' | 'frota' | 'armazem' | 'motoristas' | 'inteligencia' | 'governanca';

export type ModuleId =
  | 'portal-cliente'
  | 'comercial'
  | 'proforma'
  | 'planeamento'
  | 'app-motorista'
  | 'gps'
  | 'frota'
  | 'manutencao'
  | 'armazem'
  | 'checklist'
  | 'pneus'
  | 'combustivel'
  | 'motoristas'
  | 'videotelemetria'
  | 'ocorrencias'
  | 'dashboard'
  | 'custo-km'
  | 'relatorios'
  | 'director-ai'
  | 'core';

export interface ClusterMeta {
  id: ClusterId;
  label: string;
  color: string;
  badgeBg: string;
  border: string;
}

export type UserRole =
  | 'diretor_geral'
  | 'gestor_frota'
  | 'chefe_oficina'
  | 'fiscal_agt'
  | 'operador'
  | 'motorista'
  | 'rh'
  | 'comercial'
  | 'operacoes'
  | 'administrador';

export type ContractType = 'INDETERMINADO' | 'TERMO_CERTO' | 'ESTAGIO' | 'PRESTACAO_SERVICOS';

export interface NexxusUser {
  id: string;
  employeeNumber: string; // Número de Funcionário (ID de Acesso ao Sistema, ex: NX-001, RH-001, MOT-001)
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  roleTitle: string;
  department: string;
  avatarInitials: string;
  badgeColor: string;
  allowedModules: (ModuleId | 'core')[];
  allowedViews: ('dashboard' | 'workbench' | 'gps' | 'overview' | 'roadmap')[];
  defaultModule: ModuleId | 'core';
  defaultView: 'dashboard' | 'workbench' | 'gps' | 'overview' | 'roadmap';
  scopeLabel: string;
  scopeDescription: string;
  baseSalary?: number;
  hasSystemAccess?: boolean; // Se true, possui credenciais e acesso ao ERP; se false, é apenas registo de pessoal/RH sem login
  accessLevel?: 'sem_acesso' | 'parcial' | 'pleno'; // Nível de acesso (Apenas Registo, Parcial por Módulo, Pleno)
  credentialAssignedBy?: string; // Nome e ID do responsável do RH/Direção que atribuiu ou restaurou a credencial
  credentialAssignedAt?: string; // Data/hora do último provisionamento ou restauro da palavra-passe
  pin?: string;
  hireDate?: string;
  status?: 'ativo' | 'inativo' | 'suspenso';
  mustChangePassword?: boolean;
  hiredBy?: string;
  hiredAt?: string;
  supervisorName?: string;
  supervisorRole?: string;
  workSector?: string;
  // Dossiê Contratual & LGT 12/23
  contractType?: ContractType;
  contractEndDate?: string; // Para termo certo
  probationDays?: number; // 30, 60 ou 90 dias
  probationEndDate?: string;
  idDocumentNumber?: string; // BI
  nifNumber?: string;
  inssNumber?: string;
  bankName?: string;
  iban?: string;
  medicalExamStatus?: 'APTO' | 'APTO_RESTRICAO' | 'INAPTO' | 'PENDENTE';
  medicalExamDate?: string;
  medicalExamExpiryDate?: string;
  vacationDaysEntitled?: number; // Padrão 22 dias úteis LGT
  vacationDaysTaken?: number;
  vacationDaysRemaining?: number;
  documentsChecklist?: {
    bi: boolean;
    nif: boolean;
    criminalRecord: boolean;
    academicCertificate: boolean;
    medicalAptitude: boolean;
    signedContract: boolean;
    inssRegistered: boolean;
  };
  driverDetails?: {
    licenseNumber: string;
    tachographCardNumber: string;
    camExpiryDate?: string;
    assignedVehicleId?: string;
  };
}


export interface FlowItem {
  label: string;
  to: ModuleId | 'core' | null;
  d: string;
}

export interface ModuleDefinition {
  id: ModuleId;
  cat: ClusterId;
  name: string;
  shortName: string;
  desc: string;
  receives: FlowItem[];
  sends: FlowItem[];
  processes: string[];
}

/* =========================================================================
   DOMAIN MODELS: COMERCIAL & BILLING
   ========================================================================= */

export type OrderStatus =
  | 'cotacao'
  | 'proforma_emitida'
  | 'pago'
  | 'planeado'
  | 'em_transito'
  | 'entregue'
  | 'faturado';

export interface TransportOrder {
  id: string;
  trackingCode: string;
  clientName: string;
  clientTaxId: string;
  originCity: string;
  destinationCity: string;
  distanceKm: number;
  cargoDescription: string;
  cargoWeightTon: number;
  cargoType: 'geral' | 'refrigerada' | 'perigosa' | 'expresso';
  freightBaseValue: number;
  fuelSurcharge: number;
  tollEstimate: number;
  totalAmount: number;
  estimatedMarginPercent: number;
  status: OrderStatus;
  assignedVehicleId?: string;
  assignedDriverId?: string;
  createdAt: string;
  paidAt?: string;
  deliveredAt?: string;
  // Bloco 1: Rotas Pré-cadastradas, Volta Vazio, 2º Contentor, Km Efetivos & Subcontratados
  routeId?: string;
  tripMode?: 'CARGA' | 'VAZIO' | 'PRESTADOR';
  isReturnEmpty?: boolean;
  parentOrderId?: string;
  containerMode?: 'UNICO' | 'DUPLO_20_PES';
  secondContainerFeeAoa?: number;
  driverBonusAoa?: number;
  kmEfetivos?: number;
  litrosConsumidosEfetivos?: number;
  consumoEfetivoL100km?: number;
  expectedConsumptionL100km?: number;
  consumptionDeviationPercent?: number;
  subcontractorId?: string;
  subcontractorName?: string;
  subcontractorCostAoa?: number;
  billedInvoiceId?: string;
}

export interface Invoice {
  id: string;
  orderId: string;
  invoiceNumber: string;
  clientName: string;
  clientTaxId: string;
  type: 'PROFORMA' | 'FATURA_FINAL';
  subtotal: number;
  taxVatRate: number;
  taxVatAmount: number;
  total: number;
  issuedAt: string;
  status: 'PENDENTE' | 'PAGO' | 'CONCILIADO';
  fuelCostDetectedGps?: number;
  realizedMarginPercent?: number;
  hashAgt?: string;
  agtInvoiceId?: string;
  agtDocumentNumber?: string;
}

/* =========================================================================
   DOMAIN MODELS: FLEET & GPS TELEMETRY
   ========================================================================= */

export type VehicleStatus =
  | 'disponivel'
  | 'em_rota'
  | 'manutencao'
  | 'acidentada_ald'
  | 'imobilizada'
  | 'checklist_pendente';
export type IgnitionStatus = 'ON' | 'OFF' | 'IDLE';

export interface VehicleAccidentDetails {
  date: string;
  description: string;
  claimNumber?: string;
  insurerOrAld?: string;
  surveyStatus: 'AGUARDA_PERITAGEM' | 'EM_REPARACAO_ALD' | 'CONCLUIDO';
}

export interface Vehicle {
  id: string;
  plate: string;
  model: string;
  type: 'Trator' | 'Rígido' | 'Reboque Frigo' | 'Cisterna' | 'Semi-Reboque' | 'Reboque';
  year: number;
  currentOdometerKm: number;
  status: VehicleStatus;
  inspectionDueDate: string;
  insuranceDueDate: string;
  fuelType: 'Diesel B7' | 'Elétrico' | 'HVO';
  tankCapacityLiters: number;
  currentFuelLiters: number;
  fuelLevelPercent: number;
  currentDriverId?: string;
  activeOrderId?: string;
  checklistApproved: boolean;
  // Bloco 2 (Opção B): ALD / Financiamento, Licenças, Seguro & Sinistros
  ownershipType?: 'PROPRIA' | 'ALD' | 'FINANCIAMENTO';
  leasingEntity?: string;
  leasingContractRef?: string;
  leasingMonthlyAoa?: number;
  leasingDueDate?: string;
  transportLicenseNumber?: string;
  transportLicenseDueDate?: string;
  insuranceCompany?: string;
  insurancePolicyNumber?: string;
  insuranceAnnualAoa?: number;
  accidentDetails?: VehicleAccidentDetails;
}

export interface GpsTelemetryPoint {
  vehicleId: string;
  timestamp: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  headingDeg: number;
  ignition: IgnitionStatus;
  fuelLevelPercent: number;
  instantConsumptionL100km: number;
  engineTempC: number;
  currentOdometerKm: number;
  activeAlert?: string;
}

export interface TelemetryAlert {
  id: string;
  vehicleId: string;
  plate: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  timestamp: string;
  lat: number;
  lng: number;
}

/* =========================================================================
   DOMAIN MODELS: CMMS HEAVY DUTY MAINTENANCE, TIRES & FUEL
   ========================================================================= */

export type HeavyVehicleSystem =
  | 'PNEUMATICA_TRAVAGEM'
  | 'MOTOR_INJECAO'
  | 'TRANSMISSAO_DIFERENCIAL'
  | 'EMISSOES_ADBLUE_SCR'
  | 'SUSPENSAO_AR_EIXOS'
  | 'ELETRICA_TACOGRAFO';

export interface CmmsSparePart {
  id: string;
  name: string;
  oemReference: string;
  quantity: number;
  unitCostEur: number;
  totalCostEur: number;
}

export interface CmmsDiagnostic {
  symptoms: string;
  dtcErrorCode?: string; // ex: SPN 5246 FMI 0 (AdBlue), SPN 647 FMI 5
  rootCause: string;
  recommendedAction: string;
  affectedSystem: HeavyVehicleSystem;
}

export interface CmmsTechnician {
  id: string;
  name: string;
  specialty: string;
  hourlyRateEur: number;
  hoursWorked: number;
  employeeNumber?: string;
  isRegisteredEmployee?: boolean;
}

export interface CmmsQualityGate {
  airPressureBar: number; // Mínimo 10 bar
  wheelTorqueNm: number; // 600 Nm
  roadTestPassed: boolean;
  dtcCleared: boolean;
  workshopSupervisor: string;
}

export interface MaintenanceOrder {
  id: string;
  vehicleId: string;
  orderNumber?: string;
  type: 'PREVENTIVA' | 'CORRETIVA' | 'EMERGENCIA' | 'PREDITIVA' | 'INSPECAO_TACOGRAFO';
  priority?: 'BAIXA' | 'MEDIA' | 'ALTA' | 'VEICULO_IMOBILIZADO_VOR';
  description: string;
  estimatedCost: number;
  realCost?: number;
  actualCost?: number;
  approvedByDirector?: boolean;
  status: 'SOLICITADA' | 'EM_EXECUCAO' | 'CONCLUIDA';
  openedAt: string;
  resolvedAt?: string;
  // CMMS Heavy duty additions
  diagnostic?: CmmsDiagnostic;
  technician?: CmmsTechnician;
  spareParts?: CmmsSparePart[];
  qualityGate?: CmmsQualityGate;
  odometerAtService?: number;
}

export type MaintenanceRecord = MaintenanceOrder;

export interface TireRecord {
  id: string;
  vehicleId: string;
  position: 'Eixo 1 Esq' | 'Eixo 1 Dir' | 'Eixo 2 Esq' | 'Eixo 2 Dir';
  brand: string;
  model?: string;
  serialNumber?: string;
  treadDepthMm: number; // Sulco mínimo legal 1.6mm
  pressurePsi: number;
  status: 'BOM' | 'ATENCAO' | 'ALERTA' | 'SUBSTITUIR';
  lastInspectionDate: string;
}

export interface FuelSupplyRecord {
  id: string;
  vehicleId: string;
  date: string;
  timestamp?: string;
  liters: number;
  costEur: number;
  totalCost?: number;
  station: string;
  stationName?: string;
  costPerLiter?: number;
  odometerKm: number;
  kmPerLiter: number;
}

export type FuelRecord = FuelSupplyRecord;

/* =========================================================================
   DOMAIN MODELS: DRIVERS, COMPLIANCE & SAFETY
   ========================================================================= */

export type DriverStatus = 'disponivel' | 'em_viagem' | 'em_pausa' | 'bloqueado_horas';

export interface Driver {
  id: string;
  name: string;
  employeeNumber?: string;
  licenseNumber: string;
  tachographCardNumber: string;
  cardExpiryDate: string;
  camExpiryDate?: string;
  medicalExamExpiryDate?: string;
  status: DriverStatus;
  drivingHoursToday: number; // Máximo diário regular 9.0h
  drivingHoursWeekly: number; // Máximo semanal 56h
  drivingHoursWeek?: number;
  restTimeHoursToday: number;
  safetyScore: number; // 0 a 100
  assignedVehicleId?: string;
  // RH & Payroll fields (valores em AOA/Kz; sufixo Eur mantido apenas por retrocompatibilidade)
  employeeId?: string;
  iban?: string;
  bankName?: string;
  contractType?: 'Sem Termo (Efetivo)' | 'A Termo Certo' | 'Internacional TIR';
  hireDate?: string;
  baseSalaryEur?: number;
  monthlyMealAllowanceEur?: number;
  overtimeHoursAccumulated?: number;
  nightHoursAccumulated?: number;
  attendanceStatus?: 'EM_SERVICO' | 'FOLGA' | 'FERIAS' | 'BAIXA';
  attendanceRatePercent?: number;
}

export interface DriverAttendanceRecord {
  id: string;
  driverId: string;
  driverName: string;
  date: string;
  status: 'PRESENTE' | 'FOLGA' | 'FERIAS' | 'BAIXA_MEDICA' | 'FALTA_JUSTIFICADA';
  checkInTime?: string;
  checkOutTime?: string;
  totalWorkingHours: number;
  drivingHours: number;
  notes?: string;
  standardHours?: number;
  overtimeHours?: number;
  nightHours?: number;
  dailyAllowanceType?: string;
}

export interface DriverPayrollRecord {
  id: string;
  driverId: string;
  driverName: string;
  month: string; // ex: 'Setembro 2026'
  baseSalaryEur: number; // ex: 1450.0
  mealAllowanceEur: number; // ex: 240.0
  diemInternationalEur: number; // Ajudas de custo TIR (ex: 320.0)
  overtimeHours: number; // Horas extras apuradas
  overtimeAmountEur: number; // ex: 180.0
  nightWorkHours: number; // Horas noturnas (22h-06h)
  nightWorkAmountEur: number; // ex: 95.0
  ecoBonusEur: number; // Bónus de condução eficiente e segurança
  grossTotalEur: number; // Total ilíquido (Kz)
  socialSecurityTaxEur: number; // INSS Trabalhador 3% (Kz)
  inssPatronalAoa?: number; // INSS Entidade Patronal 8% (Kz)
  irsWithholdingTaxEur: number; // IRT Grupo A Lei 12/23 (Kz)
  netTotalEur: number; // Salário Líquido a Receber (Kz)
  employeeIban?: string; // IBAN real do colaborador (employeeService)
  employeeBankName?: string; // Banco real do colaborador
  status: 'PROCESSADO' | 'PAGO' | 'PENDENTE';
  paymentDate?: string;
}

export interface PreTripChecklist {
  id: string;
  driverId: string;
  vehicleId: string;
  date: string;
  tiresOk: boolean;
  brakesOk: boolean;
  lightsOk: boolean;
  fluidsOk: boolean;
  documentsOk: boolean;
  approved: boolean;
  notes?: string;
}

export type ChecklistRecord = PreTripChecklist;

/* =========================================================================
   DOMAIN MODELS: INCIDENTS, DASHBOARD & GOVERNANCE
   ========================================================================= */

export interface Incident {
  id: string;
  vehicleId: string;
  driverId?: string;
  type: 'AVARIA_MECANICA' | 'EXCESSO_VELOCIDADE' | 'FADIGA_SENSOR' | 'DESVIO_ROTA' | 'ACIDENTE';
  severity: 'BAIXA' | 'MEDIA' | 'CRITICA';
  description: string;
  location: string;
  status: 'REGISTADO' | 'EM_ANALISE_IA' | 'AGUARDA_DECISAO_CORE' | 'AGUARDANDO_DIRETOR' | 'RESOLVIDO';
  aiProposal?: string;
  proposedSolution?: string;
  directorApproved?: boolean;
  timestamp: string;
}

export type IncidentRecord = Incident;

export interface ExecutiveKPIs {
  totalActiveFleet: number;
  fleetOccupancyRate: number; // %
  monthlyRevenueEur: number;
  totalFreightOrders: number;
  onTimeDeliveryRate: number; // %
  averageFuelConsumption: number; // L/100km
  complianceScore: number; // %
  openIncidentsCount: number;
}

/* =========================================================================
   DOMAIN MODELS: AGT ANGOLA ELECTRONIC INVOICING & TAXATION (2026)
   Decreto Presidencial n.º 71/25 e Decreto Executivo n.º 683/25
   ========================================================================= */

export type AgtDocumentType = 'FT' | 'FR' | 'FA' | 'NC' | 'ND' | 'AF';

export type AgtVatRegime = 'GERAL' | 'SIMPLIFICADO' | 'EXCLUSAO';

export type AgtVatRateCategory = 'NOR' | 'RED_7' | 'RED_5' | 'CAB_2' | 'CAB_1' | 'ISE';

export type AgtSubmissionStatus = 'NAO_COMUNICADO' | 'COMUNICADO_AGT' | 'EM_CONTINGENCIA' | 'REJEITADO_AGT' | 'ANULADO';

export type CurrencyCode = 'AOA' | 'EUR' | 'USD';

export interface AgtCompanyProfile {
  companyName: string;
  tradeName: string;
  taxRegistrationNumber: string; // NIF Angola (ex: 5417088921)
  address: {
    street: string;
    city: string;
    province: string;
    country: string;
  };
  commercialRegistry: string;
  shareCapitalAoa: number;
  vatRegime: AgtVatRegime;
  agtSoftwareCertNumber: string; // ex: "099/AGT/2026"
  agtSoftwareCertKey: string;
  bnaExchangeRateEurToAoa: number; // Ex: 1 EUR = 945.50 AOA
  bnaExchangeRateUsdToAoa: number; // Ex: 1 USD = 890.20 AOA
}

export interface AgtCustomer {
  id: string;
  name: string;
  taxRegistrationNumber: string; // NIF 10 dígitos (Singular ou Coletivo)
  vatRegime: AgtVatRegime;
  isLargeTaxpayer: boolean; // Grande Contribuinte (sujeito a retenção 50% IVA)
  isPublicEntity: boolean; // Entidade Pública / Estado (sujeito a retenção 100% IVA / 6.5% II)
  address: {
    street: string;
    city: string;
    province: string; // Luanda, Benguela, Huambo, Cabinda, etc.
    country: string;
  };
  email: string;
  phone: string;
}

export interface AgtSeries {
  id: string;
  seriesCode: string; // ex: "AGT26"
  documentType: AgtDocumentType; // FT, FR, NC, ND
  year: number; // 2026
  currentNumber: number;
  isActive: boolean;
  agtRegistrationReference: string; // Registo oficial no Portal AGT
}

export interface AgtInvoiceLine {
  lineNumber: number;
  itemCode: string;
  itemDescription: string;
  quantity: number;
  unitOfMeasure: 'KM' | 'VIAGEM' | 'TON' | 'HORA' | 'UNID';
  unitPrice: number; // Na moeda do documento
  discountAmount: number;
  taxRateCategory: AgtVatRateCategory;
  taxPercentage: number; // 14, 7, 5, 2, 1 ou 0
  exemptionReasonCode?: string; // M01, M02, M04, etc.
  exemptionReasonDescription?: string;
  grossAmount: number;
  taxAmount: number;
  netAmount: number;
  // Metadados específicos de transporte rodoviário de mercadorias
  transportDetails?: {
    originLocation: string;
    destinationLocation: string;
    cargoManifestRef?: string;
    vehiclePlate?: string;
    driverName?: string;
  };
}

export interface AgtTaxSummary {
  taxRateCategory: AgtVatRateCategory;
  taxPercentage: number;
  taxableBase: number;
  taxAmount: number;
  exemptionReasonCode?: string;
}

export interface AgtInvoice {
  id: string;
  orderId?: string;
  documentType: AgtDocumentType;
  series: string; // "AGT26"
  documentNumber: string; // "FT AGT26/1"
  systemEntryDate: string; // ISO 8601
  invoiceDate: string; // YYYY-MM-DD
  currency: CurrencyCode;
  exchangeRateBna?: number; // Câmbio para AOA se moeda != AOA
  
  // Intervenientes
  company: AgtCompanyProfile;
  customer: AgtCustomer;

  // Linhas e Totais
  lines: AgtInvoiceLine[];
  taxSummary: AgtTaxSummary[];
  
  grossTotal: number;
  discountTotal: number;
  taxTotal: number;
  netTotal: number; // Total antes de retenções
  
  // Retenções na Fonte Angolanas
  withholdingTaxRate: number; // ex: 6.5% Imposto Industrial sobre Serviços
  withholdingTaxAmount: number;
  vatWithholdingRate: number; // ex: 50% ou 100% de cativação do IVA para Grandes Contribuintes/Estado
  vatWithholdingAmount: number;
  finalPayableAmount: number; // Total a Pagar pelo Cliente

  // Totais convertidos em Kwanzas (Obrigatório por lei se fatura em moeda estrangeira)
  totalGrossAoa: number;
  totalVatAoa: number;
  totalNetAoa: number;
  finalPayableAoa: number;

  // Segurança e Certificação Criptográfica AGT
  hash: string; // Assinatura SHA-256 baseada na cadeia
  previousDocumentHash: string; // Hash do documento anterior da mesma série
  hashControl: string; // 4 caracteres impressos (posições 11, 21, 31, 41)
  
  // Validação em Tempo Real AGT
  submissionStatus: AgtSubmissionStatus;
  agtValidationCode?: string; // ex: "AGT-2026-FT-9081249"
  agtSubmissionDate?: string;
  agtQrCodeString?: string;
  isContingency: boolean; // Emitido em contingência offline
  contingencyReason?: string;
  
  // Notas de Crédito / Débito
  referencedDocumentNumber?: string; // Obrigatório em NC/ND
  rectificationReason?: string;

  // Bloco 1: Faturação Agrupada, Mesclagem (PAI/FILHAS) & Liquidação Financeira
  linkedOrderIds?: string[];
  mergeRole?: 'INDEPENDENTE' | 'PAI' | 'FILHA';
  parentInvoiceId?: string;
  childInvoiceIds?: string[];
  dueDate?: string;
  paymentStatus?: 'EM_ABERTO' | 'PARCIAL' | 'PAGO' | 'ATRASADO';
  paidAmountAoa?: number;
  paidAt?: string;
  paymentBankRef?: string;
}

export interface AgtOfflineQueueItem {
  id: string;
  invoiceId: string;
  documentNumber: string;
  createdAt: string;
  retryCount: number;
  lastAttempt?: string;
  lastError?: string;
  status: 'PENDING' | 'SENDING' | 'FAILED' | 'RESOLVED';
  payloadJson: string;
}

export interface InternalMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  senderRoleTitle: string;
  senderDepartment: string;
  senderEmployeeNumber?: string;
  senderAvatarInitials?: string;
  recipientId?: string; // ID do destinatário para mensagens diretas 1-para-1
  recipientName?: string;
  recipientEmployeeNumber?: string;
  channel?: 'geral' | 'oficina' | 'operacoes' | 'rh' | 'motoristas' | 'comercial' | string;
  content: string;
  priority?: 'normal' | 'urgente' | 'informativo';
  contextRef?: {
    type: 'veiculo' | 'ordem_trabalho' | 'viagem' | 'rh';
    id: string;
    label: string;
  };
  readBy?: string[];
  createdAt: string;
}

export type DirectorRuleCategory = 'seguranca' | 'frota' | 'financeiro' | 'rh' | 'cmms' | 'geral';

export interface DirectorRule {
  id: string;
  title: string;
  category: DirectorRuleCategory;
  promptRule: string; // Instrução operacional ou diretriz permanente dada pelo Diretor
  triggerType: 'evento_continuo' | 'recorrente_minutos' | 'manual';
  intervalMinutes?: number;
  isActive: boolean;
  autoExecute: boolean; // Se true, executa intervenção autônoma direta. Se false, solicita autorização rápida do Diretor.
  createdAt: string;
  lastExecutedAt?: string;
  actionsCount: number;
}

export type AiActionType =
  | 'bloquear_veiculo'
  | 'desbloquear_veiculo'
  | 'abrir_os_cmms'
  | 'concluir_os_cmms'
  | 'bloquear_motorista_fadiga'
  | 'desbloquear_motorista'
  | 'enviar_radio_chat'
  | 'ajustar_status_ordem'
  | 'intervencao_emergencia'
  | 'custom_db_write';

export interface AiActionLog {
  id: string;
  timestamp: string;
  actionType: AiActionType;
  targetEntity: string; // Ex: 'Veículo LD-45-88-HX', 'Motorista António Silva', 'Canal #oficina'
  summary: string; // Descrição legível do que foi executado
  details?: Record<string, any>;
  executedBy: 'DIRETRIZ_AUTOMATICA' | 'COMANDO_ESTRUTURADO_DIRETOR' | 'INTERVENCAO_MANUAL' | 'DIRETOR_PROMPT';
  directorName: string;
  status: 'EXECUTADO' | 'REVERTIDO' | 'AGUARDANDO_APROVACAO' | 'CANCELADO';
  revertable: boolean;
  rollbackPayload?: {
    entityType: 'vehicle' | 'order' | 'maintenance' | 'driver' | 'message' | 'pricing' | 'modalities';
    id: string;
    previousState: any;
  };
}

export interface DirectorAiState {
  isAutonomousEnabled: boolean; // Modo de execução autônoma vs aprovação manual
  activeRules: DirectorRule[];
  actionLogs: AiActionLog[];
  lastScanAt?: string;
}

/* =========================================================================
   DOCUMENTOS OFICIAIS DE TRANSPORTE, CMR, GUIA DE REMESSA & POD
   ========================================================================= */

export type TransportDocumentType =
  | 'GUIA_TRANSPORTE'
  | 'CMR_TIR'
  | 'POD'
  | 'ANEXO_DIGITALIZADO';

export interface DocumentAttachment {
  id: string;
  name: string;
  type: 'foto_canhoto' | 'carimbo_armazem' | 'documento_alfandega' | 'outro';
  url: string; // Data URL / Base64
  uploadedAt: string;
  uploadedBy: string;
  sizeKb?: number;
}

export interface PodDeliveryData {
  recipientName: string;
  recipientIdDoc: string; // BI / Passaporte
  deliveredAt: string;
  signatureUrl?: string; // Desenho da assinatura digital
  cargoCondition: 'CONFORME_SEM_RESERVAS' | 'AVARIA_PARCIAL' | 'FALTA_VOLUMES';
  temperatureCelsius?: number;
  notes?: string;
  stampPhotoUrl?: string;
}

export interface TransportDocument {
  id: string;
  orderId: string;
  trackingCode: string;
  type: TransportDocumentType;
  docNumber: string; // Ex: GT 2026/00492 ou CMR-AO-2026-081
  issuedAt: string;
  hashAgt?: string;
  qrCodeData?: string;
  shipperName: string;
  shipperTaxId: string;
  shipperAddress: string;
  recipientName: string;
  recipientTaxId: string;
  recipientAddress: string;
  vehiclePlate: string;
  trailerPlate?: string;
  driverName: string;
  driverLicenseNumber: string;
  driverEmployeeNumber?: string;
  originCity: string;
  destinationCity: string;
  cargoDescription: string;
  cargoWeightTon: number;
  cargoVolumeM3?: number;
  sealNumber?: string; // Selo / Lacre Aduaneiro
  customsOfficeExit?: string;
  customsOfficeDest?: string;
  podData?: PodDeliveryData;
  attachments: DocumentAttachment[];
}

/* =========================================================================
   FUNDO DE MANEIO DE VIAGEM & PRESTAÇÃO DE CONTAS DO MOTORISTA
   ========================================================================= */

export type ExpenseCategory =
  | 'portagem'
  | 'pesagem_bascula'
  | 'alimentacao_estadia'
  | 'combustivel_emergencia'
  | 'borracheiro_mecanica'
  | 'taxa_aduaneira'
  | 'outros';

export interface TripExpense {
  id: string;
  advanceId: string;
  orderId: string;
  category: ExpenseCategory;
  description: string;
  amountAoa: number;
  location: string;
  receiptNumber?: string;
  receiptPhotoUrl?: string;
  registeredAt: string;
  registeredBy: string;
}

export type AdvanceStatus =
  | 'ADIANTADO'
  | 'EM_TRANSITO'
  | 'PRESTACAO_SUBMETIDA'
  | 'AUDITADO_LIQUIDADO';

export interface TripCashAdvance {
  id: string;
  orderId: string;
  trackingCode: string;
  driverId: string;
  driverName: string;
  driverEmployeeNumber?: string;
  allocatedAmountAoa: number;
  disbursedAt: string;
  disbursedBy: string;
  disbursementMethod: 'DINHEIRO_VIVO' | 'CARTAO_MULTICAIXA' | 'TRANSFERENCIA';
  expenses: TripExpense[];
  totalSpentAoa: number;
  balanceAoa: number; // allocatedAmountAoa - totalSpentAoa
  status: AdvanceStatus;
  closedAt?: string;
  auditedBy?: string;
  auditNotes?: string;
}

/* =========================================================================
   RELATÓRIOS GERENCIAIS EXECUTIVOS COM IDENTIFICADORES UNIVERSAIS
   ========================================================================= */

export type ManagementReportType =
  | 'CUSTO_POR_KM'
  | 'CONSUMO_COMBUSTIVEL'
  | 'SALARIOS_E_DIARIAS'
  | 'CONSOLIDADO_OPERACIONAL';

export interface SavedManagementReport {
  id: string; // Ex: REL-CPK-2026-09-001
  reportType: ManagementReportType;
  title: string;
  periodLabel: string;
  generatedAt: string;
  generatedBy: {
    id: string;
    name: string;
    role: string;
  };
  summaryMetrics: Record<string, number | string>;
  tableHeaders: string[];
  tableRows: (string | number)[][];
  format: 'CSV_EXCEL' | 'PDF_A4' | 'JSON_DATA';
}

/* =========================================================================
   RECURSOS HUMANOS: FÉRIAS LGT 12/23, MEDICINA DO TRABALHO & AÇÃO DISCIPLINAR
   ========================================================================= */

export type VacationStatus =
  | 'PLANEADAS'
  | 'APROVADAS'
  | 'EM_GOZO'
  | 'CONCLUIDAS'
  | 'CANCELADAS';

export interface VacationRecord {
  id: string; // ex: FER-2026-001
  employeeId: string;
  employeeNumber: string;
  employeeName: string;
  roleTitle: string;
  department: string;
  year: number; // 2026
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  businessDays: number; // Dias úteis de gozo (máx 22 dias por ano)
  allowanceAmountAoa: number; // Subsídio de Férias (50% do vencimento base mensal LGT)
  allowancePaid: boolean;
  allowancePaymentDate?: string;
  substituteEmployeeName?: string;
  status: VacationStatus;
  approvedBy: string;
  approvedAt?: string;
  guideNumber?: string; // ex: GZF/2026/042
  notes?: string;
}

export type MedicalExamType =
  | 'ADMISSIONAL'
  | 'PERIODICO_ANUAL'
  | 'RETORNO_TRABALHO'
  | 'MUDANCA_FUNCAO'
  | 'DEMISSIONAL';

export type MedicalFitnessStatus =
  | 'APTO'
  | 'APTO_COM_RESTRICOES'
  | 'INAPTO_TEMPORARIO'
  | 'INAPTO_DEFINITIVO';

export interface MedicalRecord {
  id: string; // ex: MED-2026-001
  employeeId: string;
  employeeNumber: string;
  employeeName: string;
  roleTitle: string;
  department: string;
  examType: MedicalExamType;
  clinicName: string;
  doctorName: string;
  examDate: string;
  expiryDate: string;
  fitnessStatus: MedicalFitnessStatus;
  restrictionsNotes?: string;
  isMedicalLeaveActive?: boolean;
  medicalLeaveDays?: number;
  inssReimbursable?: boolean;
  leaveStartDate?: string;
  leaveEndDate?: string;
  registeredBy: string;
  registeredAt: string;
}

export type DisciplinaryMeasureType =
  | 'ADMOESTACAO_VERBAL'
  | 'CENSURA_REGISTADA'
  | 'SUSPENSAO_TRABALHO'
  | 'DESPEDIMENTO_JUSTA_CAUSA';

export type DisciplinaryStatus =
  | 'NOTA_DE_CULPA_EMITIDA'
  | 'RESPOSTA_DEFESA_RECEBIDA'
  | 'SANCIONADO_CONCLUIDO'
  | 'ARQUIVADO';

export interface DisciplinaryAction {
  id: string; // ex: DISC-2026-001
  employeeId: string;
  employeeNumber: string;
  employeeName: string;
  roleTitle: string;
  department: string;
  incidentDate: string;
  infractionTitle: string;
  infractionDescription: string;
  measureType: DisciplinaryMeasureType;
  defenseDeadlineDays: number; // Prazo legal LGT (ex: 5 a 10 dias úteis)
  defenseDeadlineDate: string;
  status: DisciplinaryStatus;
  fineOrSuspensionDays?: number;
  instructorName: string;
  registeredAt: string;
  resolutionNotes?: string;
}

export interface HrAlertItem {
  id: string;
  type: 'CONTRATO_EXPIRAR' | 'PROBATION_FIM' | 'EXAME_MEDICO_VENCIDO' | 'CAM_CARTA_MOTORISTA' | 'FERIAS_PENDENTES';
  employeeNumber: string;
  employeeName: string;
  title: string;
  dueDate: string;
  daysRemaining: number;
  urgency: 'critica' | 'moderada' | 'informativa';
}

/* =========================================================================
   DOMAIN MODELS: WAREHOUSE MANAGEMENT SYSTEM (WMS & ARMAZÉM CENTRAL)
   ========================================================================= */

export type WarehouseCategory =
  | 'PEÇAS_MOTOR'
  | 'TRAVAGEM_PNEUMATICA'
  | 'SUSPENSAO_EIXOS'
  | 'FILTROS_LUBRIFICANTES'
  | 'ELETRICA_SENSORES'
  | 'PNEUS_ACESSORIOS'
  | 'FERRAMENTAS_EPIS'
  | 'CONSUMIVEIS_DIVERSOS';

export type WarehouseMovementType = 'ENTRADA' | 'SAIDA' | 'AJUSTE_INVENTARIO' | 'DEVOLUCAO';

export interface WarehouseItem {
  id: string;
  sku: string; // ex: SKU-FLT-001, SKU-KNR-042
  name: string;
  category: WarehouseCategory;
  oemReference: string; // Ref OEM de fábrica (Knorr, Wabco, Mann, etc.)
  compatibleModels: string[]; // ex: ['Volvo FH 500', 'Scania R450', 'Mercedes Actros']
  unit: 'UN' | 'LITRO' | 'JG' | 'CX' | 'KG' | 'PAR';
  location: {
    warehouse: string; // ex: 'Armazém Central Viana'
    aisle: string;     // Corredor (ex: 'A')
    shelf: string;     // Estante (ex: '03')
    bin: string;       // Prateleira/Gaveta (ex: 'B-02')
  };
  currentStock: number;
  reservedStock: number;
  availableStock: number;
  minStock: number;       // Ponto de encomenda / stock de alerta
  maxStock: number;       // Lotação máxima
  safetyStock: number;    // Stock de reserva crítica
  averageUnitCostAoa: number; // Preço Médio Ponderado (PMP) em Kwanzas
  lastPurchasePriceAoa: number; // Preço da última compra em Kwanzas
  totalValueAoa: number;     // currentStock * averageUnitCostAoa
  preferredSupplierId?: string;
  preferredSupplierName?: string;
  status: 'DISPONIVEL' | 'STOCK_BAIXO' | 'RUPTURA' | 'EXCESSO';
  barcode?: string;
  lastMovementDate?: string;
}

export interface WarehouseMovement {
  id: string;
  movementNumber: string; // ex: ENT-2026-0042, SAI-2026-0118
  type: WarehouseMovementType;
  itemId: string;
  itemSku: string;
  itemName: string;
  category: WarehouseCategory;
  quantity: number;
  unitCostAoa: number;
  totalCostAoa: number;
  timestamp: string;
  registeredBy: string; // Operador ou Fiel de Armazém
  documentRef: string; // Fatura fornecedor, Guia de Remessa, etc.
  
  // VINCULAÇÃO DIRETA AO CMMS (Oficina de Pesados)
  cmmsWorkOrderId?: string;  // ex: 'OT-2026-0412'
  cmmsVehiclePlate?: string; // ex: 'LD-44-22-HG'
  cmmsSystem?: HeavyVehicleSystem;
  
  // VINCULAÇÃO AO CONTROLE FINANCEIRO & CONTABILIDADE
  costCenter: string; // ex: 'CC-FROTA-LD-44-22-HG', 'CC-OFICINA-GERAL', 'CC-APROVISIONAMENTO'
  financialCategory: 'DESPESA_MANUTENCAO_FROTA' | 'COMPRA_STOCK_APROVISIONAMENTO' | 'PERDA_QUEBRA_INVENTARIO';
  financialStatus: 'IMPUTADO_DRE' | 'CONTAS_A_PAGAR_REGISTADO' | 'CONCILIADO';
  notes?: string;
}

export interface WarehouseSupplier {
  id: string;
  name: string;
  taxId: string; // NIF Angolano
  contactEmail: string;
  contactPhone: string;
  address: string;
  paymentTerms: string; // ex: '30 Dias', 'Pronto Pagamento', '60 Dias'
  suppliedCategories: WarehouseCategory[];
  rating: number; // 1 a 5
}

export interface WarehouseInventorySession {
  id: string;
  date: string;
  status: 'ABERTO' | 'CONCLUIDO' | 'APROVADO_DIRECAO';
  responsible: string;
  itemsCounted: {
    itemId: string;
    itemSku: string;
    itemName: string;
    theoreticalStock: number;
    physicalCount: number;
    variance: number;
    unitCostAoa: number;
    varianceValueAoa: number;
    reason?: string;
  }[];
  totalVarianceAoa: number;
  notes: string;
}

export interface WarehouseFinancialSummary {
  totalStockValueAoa: number;
  totalInflowMonthAoa: number;
  totalOutflowMonthAoa: number;
  cmmsConsumedAoa: number;
  varianceAoa: number;
  topConsumedParts: {
    itemName: string;
    itemSku: string;
    quantity: number;
    totalCostAoa: number;
  }[];
  vehicleCostDistribution: {
    vehiclePlate: string;
    totalCostAoa: number;
    otsCount: number;
  }[];
}

/* =========================================================================
   DOMAIN MODELS: ROTAS CONTRATUAIS, SUBCONTRATADOS B2B, PLANOS & CONTAS A PAGAR
   ========================================================================= */

export interface RoutePricingEntry {
  id: string;
  routeCode: string; // ex: RT-001
  clientTaxId: string;
  clientName: string;
  originCity: string;
  destinationCity: string;
  distanceKm: number;
  cargoType: 'geral' | 'refrigerada' | 'perigosa' | 'expresso';
  cargoDescription: string;
  defaultFreightAoa: number;
  internalDriverBonusAoa: number;
  supportsSecondContainer20ft: boolean;
  secondContainerSurchargeAoa: number;
  expectedConsumptionL100km: number;
  isActive: boolean;
  notes?: string;
  createdAt: string;
}

export interface SubcontractorPartner {
  id: string;
  code: string; // SUB-001
  name: string;
  taxId: string;
  contactPhone: string;
  bankName: string;
  iban: string;
  retentionRatePercent: number; // Padrão 6.5% Angola
  status: 'ativo' | 'suspenso';
}

export type SubcontractorPaymentStatus = 'AGUARDANDO_CLIENTE' | 'LIBERADO' | 'PAGO';

export interface SubcontractorPayable {
  id: string;
  referenceCode: string; // B2B-2026-001
  subcontractorId: string;
  subcontractorName: string;
  subcontractorTaxId: string;
  orderId: string;
  trackingCode: string;
  routeSummary: string;
  clientName: string;
  clientTaxId: string;
  clientInvoiceId?: string;
  clientInvoiceNumber?: string;
  grossAgreedAoa: number;
  retentionTaxAoa: number;
  netPayableAoa: number;
  status: SubcontractorPaymentStatus;
  createdAt: string;
  unlockedAt?: string;
  paidAt?: string;
  bankOperationNumber?: string;
  notes?: string;
}

export interface ClientPaymentPlanInstallment {
  number: number;
  dueDate: string;
  amountAoa: number;
  status: 'PENDENTE' | 'PAGO';
  paidAt?: string;
  bankRef?: string;
}

export interface ClientPaymentPlan {
  id: string;
  clientId: string;
  clientCode: string;
  clientName: string;
  clientTaxId: string;
  totalDebtAoa: number;
  installmentsCount: number;
  frequency: 'MENSAL' | 'QUINZENAL';
  startDate: string;
  status: 'ATIVO' | 'CONCLUIDO' | 'INCUMPRIDO';
  installments: ClientPaymentPlanInstallment[];
  notes?: string;
  createdAt: string;
}

export interface SupplierPaymentInstallment {
  id: string;
  date: string;
  amountAoa: number;
  bankOperationNumber: string;
  method: 'TRANSFERENCIA_BAI' | 'MULTICAIXA_EMPRESA' | 'CHEQUE' | 'NUMERARIO';
  registeredBy: string;
}

export interface SupplierPayable {
  id: string;
  payableNumber: string; // CP-2026-001
  supplierId: string;
  supplierName: string;
  supplierTaxId: string;
  invoiceNumber: string;
  sourceModule: 'ARMAZEM_WMS' | 'CMMS_OFICINA' | 'OPERACOES_FROTA' | 'GERAL';
  warehouseMovementId?: string;
  issueDate: string;
  dueDate: string;
  totalAmountAoa: number;
  paidAmountAoa: number;
  remainingAmountAoa: number;
  status: 'ABERTO' | 'PARCIAL' | 'LIQUIDADO' | 'VENCIDO';
  payments: SupplierPaymentInstallment[];
  notes?: string;
}

/* =========================================================================
   DOMAIN MODELS: DESPESAS DE CIRCULAÇÃO & LEITURA OCR (BLOCO 2 - OPÇÃO B)
   ========================================================================= */

export type CirculationExpenseCategory =
  | 'COMBUSTIVEL'
  | 'PORTAGEM'
  | 'AVARIA_ESTRADA'
  | 'GASOSA'
  | 'MULTA'
  | 'ALIMENTACAO'
  | 'ADUANA_BASCULA'
  | 'OUTROS';

export interface CirculationExpense {
  id: string;
  expenseNumber: string; // ex: DC-2026-001
  date: string; // YYYY-MM-DD
  category: CirculationExpenseCategory;
  vehicleId: string;
  vehiclePlate: string;
  driverId?: string;
  driverName?: string;
  orderId?: string;
  trackingCode?: string;
  description: string;
  location: string;
  amountAoa: number;
  liters?: number;
  receiptNumber?: string;
  supplierName?: string;
  paymentMethod: 'FUNDO_MANEIO' | 'CARTAO_FROTA' | 'CAIXA_OPERACIONAL' | 'TRANSFERENCIA';
  ocrExtracted?: boolean;
  ocrRawText?: string;
  status: 'REGISTADO' | 'CONCILIADO' | 'REEMBOLSAR';
  linkedCashAdvanceId?: string;
  linkedCashAdvanceExpenseId?: string;
  createdBy: string;
  createdAt: string;
}



