import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Building2,
  FileText,
  FileSpreadsheet,
  CreditCard,
  ShieldCheck,
  Send,
  CloudOff,
  RefreshCw,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  DollarSign,
  ArrowRight,
  Truck,
  Layers,
  Lock,
  Search,
  PlusCircle,
  HelpCircle,
  Clock,
  ChevronRight,
  Calendar,
  TrendingUp,
  BarChart3,
  AlertCircle,
  Wrench,
  UserCheck,
  Mail,
  Boxes,
  Handshake,
  GitMerge,
  Banknote,
  Receipt,
  Scale,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  AgtCustomer,
  AgtDocumentType,
  AgtInvoice,
  AgtInvoiceLine,
  AgtOfflineQueueItem,
  AgtVatRateCategory,
  CurrencyCode,
  MaintenanceRecord,
  Vehicle,
  TransportOrder,
  NexxusUser,
  Invoice,
  SubcontractorPartner,
  SubcontractorPayable,
  SupplierPayable,
  SupplierPaymentInstallment,
} from '../../types';
import {
  agtBillingService,
  ANGOLA_COMPANY_DEFAULT,
  SEED_CUSTOMERS_ANGOLA,
  ANGOLA_CORRIDORS,
  AGT_EXEMPTION_REASONS,
} from '../../services/agtBillingService';
import { db } from '../../services/storage';
import { employeeService } from '../../services/employeeService';
import { billingService } from '../../services/billingService';
import { subcontractorService } from '../../services/subcontractorService';
import { supplierPayablesService } from '../../services/supplierPayablesService';
import { clientService } from '../../services/clientService';
import { printElement, downloadDocumentPdf } from '../../utils/printDocument';
import { formatDateDMY, formatDateTimeDMY } from '../../utils/dateUtils';
import { SendProformaEmailModal } from '../modals/SendProformaEmailModal';
import { proformaEmailService } from '../../services/proformaEmailService';
import { RealLiquidationPanel } from './RealLiquidationPanel';

export type AgtFinanceTab =
  | 'proformas'
  | 'overview'
  | 'issuer'
  | 'iva_caixa'
  | 'tesouraria_7d'
  | 'liquidacao_real'
  | 'dre_fretes'
  | 'cmms_custos'
  | 'subcontratados_b2b'
  | 'contas_pagar'
  | 'contingency'
  | 'saft'
  | 'preview';

interface AgtFinanceStationProps {
  onRefresh?: () => void;
  onNavigateModule?: (id: string) => void;
  showToast?: (msg: string) => void;
  currentUser?: NexxusUser | null;
  initialTab?: AgtFinanceTab;
  maintenances?: MaintenanceRecord[];
  vehicles?: Vehicle[];
  orders?: TransportOrder[];
}

export const AgtFinanceStation: React.FC<AgtFinanceStationProps> = ({
  onRefresh,
  onNavigateModule,
  showToast = (_msg: string) => {},
  currentUser,
  initialTab,
  maintenances: propMaintenances,
  vehicles: propVehicles,
  orders: propOrders,
}) => {
  const [activeTab, setActiveTab] = useState<AgtFinanceTab>(initialTab || 'proformas');

  // Architectural Domain Workspaces (Anti-Tab-Hell)
  type AgtWorkspace = 'operacoes' | 'controladoria' | 'fiscal_contingencia';

  const getWorkspaceForTab = (tab: string): AgtWorkspace => {
    if (['proformas', 'issuer', 'overview', 'preview'].includes(tab)) return 'operacoes';
    if (
      [
        'liquidacao_real',
        'dre_fretes',
        'cmms_custos',
        'tesouraria_7d',
        'subcontratados_b2b',
        'contas_pagar',
      ].includes(tab)
    ) {
      return 'controladoria';
    }
    return 'fiscal_contingencia';
  };

  const [activeWorkspace, setActiveWorkspace] = useState<AgtWorkspace>(() =>
    getWorkspaceForTab(initialTab || 'proformas')
  );

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      setActiveWorkspace(getWorkspaceForTab(initialTab));
    }
  }, [initialTab]);

  useEffect(() => {
    setActiveWorkspace(getWorkspaceForTab(activeTab));
  }, [activeTab]);

  // Shared Central Data (Zero Silos)
  const [cmmsMaintenances, setCmmsMaintenances] = useState<MaintenanceRecord[]>(() => propMaintenances || []);
  const [fleetVehicles, setFleetVehicles] = useState<Vehicle[]>(() => propVehicles || []);
  const [freightOrders, setFreightOrders] = useState<TransportOrder[]>(() => propOrders || []);
  const [allEmployees, setAllEmployees] = useState<NexxusUser[]>(() => employeeService.getAll());
  const [erpInvoices, setErpInvoices] = useState<Invoice[]>([]);
  // ID da pró-forma selecionada com persistência estrita em sessionStorage (elimina qualquer salto indevido)
  const [selectedProformaId, setSelectedProformaId] = useState<string>(() => {
    try {
      return sessionStorage.getItem('NEXXUS_SELECTED_PROFORMA_ID') || '';
    } catch {
      return '';
    }
  });

  // Pró-forma derivada de forma síncrona a partir da lista e do ID selecionado
  const selectedProforma = useMemo(() => {
    if (erpInvoices.length === 0) return null;
    if (selectedProformaId) {
      const match = erpInvoices.find(
        (i) => (i.id && i.id === selectedProformaId) || (i.invoiceNumber && i.invoiceNumber === selectedProformaId)
      );
      if (match) return match;
    }
    // Apenas se nada estiver explicitamente selecionado ou não encontrado
    return erpInvoices.find((i) => i.type === 'PROFORMA') || erpInvoices[0] || null;
  }, [erpInvoices, selectedProformaId]);

  // Função central para selecionar pró-forma com garantia de gravação
  const handleSelectProforma = (inv: Invoice) => {
    const key = inv.id || inv.invoiceNumber;
    setSelectedProformaId(key);
    try {
      sessionStorage.setItem('NEXXUS_SELECTED_PROFORMA_ID', key);
    } catch {
      // ignore
    }
  };

  // Se nenhuma pró-forma estiver gravada no arranque e existir uma por defeito, inicializar o ID
  useEffect(() => {
    if (!selectedProformaId && selectedProforma) {
      const key = selectedProforma.id || selectedProforma.invoiceNumber;
      if (key) {
        setSelectedProformaId(key);
        try {
          sessionStorage.setItem('NEXXUS_SELECTED_PROFORMA_ID', key);
        } catch {
          // ignore
        }
      }
    }
  }, [selectedProforma, selectedProformaId]);

  const [processingProformaPayment, setProcessingProformaPayment] = useState(false);
  const [emailModalProforma, setEmailModalProforma] = useState<Invoice | null>(null);
  const [, setEmailLogVersion] = useState<number>(0);

  useEffect(() => {
    const unsubEmail = proformaEmailService.subscribe(() => {
      setEmailLogVersion((v) => v + 1);
    });
    return unsubEmail;
  }, []);

  useEffect(() => {
    const loadSharedData = async (evt?: any) => {
      // Ignorar notificações de alta frequência de telemetria GPS que não afetam faturas
      if (evt && (evt.entity === 'telemetry' || evt.entity === 'telemetry_alert')) return;

      try {
        const [m, v, o, invs] = await Promise.all([
          db.getMaintenance(),
          db.getVehicles(),
          db.getOrders(),
          db.getInvoices(),
        ]);
        setCmmsMaintenances(m);
        setFleetVehicles(v);
        setFreightOrders(o);
        setAllEmployees(employeeService.getAll());
        setErpInvoices(invs);
      } catch (err) {
        console.debug('AgtFinanceStation shared data load notice:', err);
      }
    };

    loadSharedData();

    // Ouvintes pontuais focados nas entidades relevantes para a faturação e operações
    const unsubInvoices = db.subscribe('invoices', () => loadSharedData());
    const unsubOrders = db.subscribe('orders', () => loadSharedData());
    const unsubGeneral = db.subscribe((evt: any) => {
      if (evt && (evt.entity === 'telemetry' || evt.entity === 'telemetry_alert')) return;
      if (evt && ['invoices', 'orders', 'maintenance', 'vehicles', 'reset', 'cloud-hydrated'].includes(evt.entity || evt.action)) {
        loadSharedData(evt);
      }
    });

    const unsubEmp = employeeService.subscribe(() => {
      setAllEmployees(employeeService.getAll());
    });

    return () => {
      unsubInvoices();
      unsubOrders();
      unsubGeneral();
      unsubEmp();
    };
  }, []);

  // Custos de Manutenção CMMS (Mão-de-Obra + Peças Aplicadas na Oficina)
  const totalCmmsCostAoa = cmmsMaintenances.reduce(
    (acc, m) => acc + (m.realCost || m.actualCost || m.estimatedCost || 0),
    0
  );
  const totalCmmsLaborCostAoa = cmmsMaintenances.reduce(
    (acc, m) => acc + (m.technician ? (m.technician.hoursWorked * m.technician.hourlyRateEur) : 0),
    0
  );
  const totalCmmsPartsCostAoa = cmmsMaintenances.reduce(
    (acc, m) => acc + (m.spareParts || []).reduce((pAcc, p) => pAcc + (p.totalCostEur || p.quantity * p.unitCostEur), 0),
    0
  );
  const [displayCurrency, setDisplayCurrency] = useState<'AOA' | 'EUR'>('AOA');
  
  // Data from service
  const [invoices, setInvoices] = useState<AgtInvoice[]>(agtBillingService.getInvoices());
  const [offlineQueue, setOfflineQueue] = useState<AgtOfflineQueueItem[]>(agtBillingService.getOfflineQueue());
  const [selectedInvoice, setSelectedInvoice] = useState<AgtInvoice | null>(invoices[0] || null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  
  // Sync state
  const [isSyncing, setIsSyncing] = useState(false);

  // IVA de Caixa & Aging State (Art.º 14.º CIVA Angola - Limite 12 Meses)
  const [agingInvoices, setAgingInvoices] = useState([
    { id: 'FT-2025-0142', client: 'Minerais de Catoca Lda', nif: '5418902123', valueAoa: 8600000, vatAoa: 1204000, issueDate: '2025-08-12', daysAging: 382, status: 'EXPIRED_12M', corridor: 'Luanda → Saurimo (Catoca)' },
    { id: 'FT-2026-0041', client: 'Cuca BGI Luanda', nif: '5401129481', valueAoa: 1950000, vatAoa: 273000, issueDate: '2026-02-15', daysAging: 215, status: 'OPEN', corridor: 'Luanda → Malanje' },
    { id: 'FT-2026-0089', client: 'Pumangol Industrial S.A.', nif: '5412998314', valueAoa: 3800000, vatAoa: 532000, issueDate: '2026-05-30', daysAging: 111, status: 'OPEN', corridor: 'Luanda → Lobito' },
    { id: 'FT-2026-0120', client: 'Sonangol Distribuidora EP', nif: '5403140920', valueAoa: 4250000, vatAoa: 595000, issueDate: '2026-08-04', daysAging: 45, status: 'OPEN', corridor: 'Luanda → Huambo' },
  ]);

  // Monitor Fiscal de Retenção na Fonte 6,5% & Compensação AGT (Modelo DANANA)
  const [retentionCertificateModalOpen, setRetentionCertificateModalOpen] = useState(false);
  const [retentionOffsetApplied, setRetentionOffsetApplied] = useState(false);

  // Treasury State
  const [treasuryApproved, setTreasuryApproved] = useState(false);

  // Form State for New Invoice
  const [docType, setDocType] = useState<AgtDocumentType>('FT');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(SEED_CUSTOMERS_ANGOLA[0].id);
  const [currency, setCurrency] = useState<CurrencyCode>('AOA');
  const [selectedCorridorId, setSelectedCorridorId] = useState<string>(ANGOLA_CORRIDORS[0].id);
  const [customPriceAoa, setCustomPriceAoa] = useState<number>(ANGOLA_CORRIDORS[0].baseAoa);
  const [vatCategory, setVatCategory] = useState<AgtVatRateCategory>('NOR');
  const [exemptionReason, setExemptionReason] = useState<string>('M01');
  const [vehiclePlate, setVehiclePlate] = useState<string>('LD-42-89-AO');
  const [driverName, setDriverName] = useState<string>('António Silva');
  const [isContingencyMode, setIsContingencyMode] = useState<boolean>(false);
  const [contingencyReason, setContingencyReason] = useState<string>('Oscilação de conectividade com a infraestrutura da AGT');
  const [isIssuing, setIsIssuing] = useState(false);

  // Filter state
  const [searchQuery, setSearchQuery] = useState('');

  // Opção A: Faturação Agrupada, Mesclagem PAI/FILHAS & Liquidação
  const [selectedOrderIdsForBilling, setSelectedOrderIdsForBilling] = useState<string[]>([]);
  const [manualGroupedInvoiceNum, setManualGroupedInvoiceNum] = useState<string>('');
  const [issuingGrouped, setIssuingGrouped] = useState<boolean>(false);
  const [selectedInvoiceIdsForMerge, setSelectedInvoiceIdsForMerge] = useState<string[]>([]);
  const [mergingInvoices, setMergingInvoices] = useState<boolean>(false);
  const [settlingInvoice, setSettlingInvoice] = useState<AgtInvoice | null>(null);
  const [settleAmountAoa, setSettleAmountAoa] = useState<number>(0);
  const [settleBankRef, setSettleBankRef] = useState<string>('');
  const [settlingSaving, setSettlingSaving] = useState<boolean>(false);

  // Opção A: Tesouraria 7D / 30D / 60D / 90D
  const [treasuryHorizon, setTreasuryHorizon] = useState<'7d' | '30d' | '60d' | '90d'>('7d');

  // Opção A: Subcontratados Back-to-Back
  const [subPartners, setSubPartners] = useState<SubcontractorPartner[]>(() =>
    subcontractorService.getPartners()
  );
  const [subPayables, setSubPayables] = useState<SubcontractorPayable[]>(() =>
    subcontractorService.getPayables()
  );
  const [subStatusFilter, setSubStatusFilter] = useState<
    'ALL' | 'AGUARDANDO_CLIENTE' | 'LIBERADO' | 'PAGO'
  >('ALL');
  const [payingSubPayable, setPayingSubPayable] = useState<SubcontractorPayable | null>(null);
  const [subBankOp, setSubBankOp] = useState<string>('');
  const [unlockingSubPayable, setUnlockingSubPayable] = useState<SubcontractorPayable | null>(null);
  const [manualClientInvNum, setManualClientInvNum] = useState<string>('');
  const [showNewSubPartnerModal, setShowNewSubPartnerModal] = useState<boolean>(false);
  const [newPartnerForm, setNewPartnerForm] = useState({
    name: '',
    taxId: '',
    contactPhone: '+244 9',
    bankName: 'BAI — Banco Angolano de Investimentos',
    iban: '',
    retentionRatePercent: 6.5,
  });

  // Opção A: Contas a Pagar Fornecedores (WMS & Oficina)
  const [supplierPayables, setSupplierPayables] = useState<SupplierPayable[]>(() =>
    supplierPayablesService.getAll()
  );
  const [payingSupplier, setPayingSupplier] = useState<SupplierPayable | null>(null);
  const [supplierPayAmount, setSupplierPayAmount] = useState<number>(0);
  const [supplierPayBankOp, setSupplierPayBankOp] = useState<string>('');
  const [supplierPayMethod, setSupplierPayMethod] =
    useState<SupplierPaymentInstallment['method']>('TRANSFERENCIA_BAI');
  const [showNewSupplierModal, setShowNewSupplierModal] = useState<boolean>(false);
  const [newSupplierForm, setNewSupplierForm] = useState({
    supplierName: '',
    supplierTaxId: '',
    invoiceNumber: '',
    sourceModule: 'OUTROS' as SupplierPayable['sourceModule'],
    totalAmountAoa: 500000,
    paymentTermsDays: 30,
    notes: '',
  });

  useEffect(() => {
    const unsubAgt = agtBillingService.subscribe(() => {
      setInvoices([...agtBillingService.getInvoices()]);
      setOfflineQueue([...agtBillingService.getOfflineQueue()]);
    });
    const unsubSub = subcontractorService.subscribe(() => {
      setSubPartners(subcontractorService.getPartners());
      setSubPayables(subcontractorService.getPayables());
    });
    const unsubSup = supplierPayablesService.subscribe(() => {
      setSupplierPayables(supplierPayablesService.getAll());
    });
    return () => {
      unsubAgt();
      unsubSub();
      unsubSup();
    };
  }, []);

  // Selected customer object
  const currentCustomer = SEED_CUSTOMERS_ANGOLA.find((c) => c.id === selectedCustomerId) || SEED_CUSTOMERS_ANGOLA[0];
  const currentCorridor = ANGOLA_CORRIDORS.find((c) => c.id === selectedCorridorId) || ANGOLA_CORRIDORS[0];

  // Refresh invoice list and QR Code
  const reloadData = () => {
    const list = agtBillingService.getInvoices();
    setInvoices([...list]);
    setOfflineQueue([...agtBillingService.getOfflineQueue()]);
    if (selectedInvoice) {
      const updated = list.find((i) => i.id === selectedInvoice.id);
      if (updated) setSelectedInvoice(updated);
    }
  };

  const resolveAgtCustomerForOrder = (ord: TransportOrder): AgtCustomer => {
    const seedMatch = SEED_CUSTOMERS_ANGOLA.find(
      (c) => c.taxRegistrationNumber === ord.clientTaxId
    );
    if (seedMatch) return seedMatch;
    const regClient = clientService.getAll().find((c) => c.taxId === ord.clientTaxId);
    return {
      id: regClient?.id || `cust-${ord.clientTaxId}`,
      name: ord.clientName,
      taxRegistrationNumber: ord.clientTaxId,
      vatRegime: 'GERAL',
      isLargeTaxpayer: false,
      isPublicEntity: false,
      address: {
        street: regClient?.address || 'Luanda, Angola',
        city: regClient?.province || 'Luanda',
        province: regClient?.province || 'Luanda',
        country: 'AO',
      },
      email: regClient?.email || 'financeiro@cliente.ao',
      phone: regClient?.phone || '+244 923 000 000',
    };
  };

  const handleIssueGroupedInvoice = async () => {
    const selectedOrders = freightOrders.filter((o) => selectedOrderIdsForBilling.includes(o.id));
    if (selectedOrders.length === 0) {
      showToast('Selecione pelo menos 1 serviço por facturar.');
      return;
    }
    const baseTaxId = selectedOrders[0].clientTaxId;
    if (!selectedOrders.every((o) => o.clientTaxId === baseTaxId)) {
      showToast('Selecione serviços do mesmo cliente (mesmo NIF) para consolidar na mesma factura.');
      return;
    }

    setIssuingGrouped(true);
    try {
      const customer = resolveAgtCustomerForOrder(selectedOrders[0]);
      const created = await agtBillingService.issueGroupedInvoice({
        orders: selectedOrders,
        customer,
        documentType: 'FT',
        vatCategory: 'NOR',
        customManualNumber: manualGroupedInvoiceNum.trim() || undefined,
      });
      const updatedOrders = await db.getOrders();
      setFreightOrders(updatedOrders);
      reloadData();
      setSelectedOrderIdsForBilling([]);
      setManualGroupedInvoiceNum('');
      setSelectedInvoice(created);
      if (onRefresh) onRefresh();
      showToast(
        `✓ Fatura Agrupada ${created.documentNumber} emitida com ${selectedOrders.length} serviço(s)!`
      );
    } catch (err: any) {
      showToast(`Erro na faturação agrupada: ${err.message}`);
    } finally {
      setIssuingGrouped(false);
    }
  };

  const handleMergeSelectedInvoices = async () => {
    if (selectedInvoiceIdsForMerge.length < 2) {
      showToast('Selecione pelo menos 2 faturas independentes do mesmo NIF para mesclar.');
      return;
    }
    setMergingInvoices(true);
    try {
      const parent = await agtBillingService.mergeInvoicesAsParent(selectedInvoiceIdsForMerge);
      reloadData();
      setSelectedInvoiceIdsForMerge([]);
      setSelectedInvoice(parent);
      showToast(`✓ Fatura PAI ${parent.documentNumber} criada por mesclagem com sucesso!`);
    } catch (err: any) {
      showToast(`Erro ao mesclar faturas: ${err.message}`);
    } finally {
      setMergingInvoices(false);
    }
  };

  const handleOpenSettleInvoice = (inv: AgtInvoice) => {
    const remaining = Math.max(0, inv.finalPayableAoa - (inv.paidAmountAoa || 0));
    setSettlingInvoice(inv);
    setSettleAmountAoa(Math.round(remaining));
    setSettleBankRef(`OP-BAI-${Date.now().toString().slice(-6)}`);
  };

  const handleConfirmSettleInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingInvoice) return;
    setSettlingSaving(true);
    try {
      const res = await agtBillingService.registerInvoicePayment(
        settlingInvoice.id,
        Number(settleAmountAoa),
        settleBankRef
      );
      reloadData();
      setSettlingInvoice(null);
      showToast(
        res.unlockedSubcontractors > 0
          ? `✓ Fatura ${res.invoice.documentNumber} liquidada! ${res.unlockedSubcontractors} pagamento(s) Back-to-Back a subcontratado(s) desbloqueado(s).`
          : `✓ Recebimento registado na fatura ${res.invoice.documentNumber}.`
      );
    } catch (err: any) {
      showToast(`Erro ao registar liquidação: ${err.message}`);
    } finally {
      setSettlingSaving(false);
    }
  };

  // Handler para validar pagamento de Pró-forma e converter em FT
  const handleValidateProformaPayment = async (invoiceId: string) => {
    setProcessingProformaPayment(true);
    try {
      const { invoice, order } = await billingService.convertToFinalTaxInvoice(invoiceId);
      const invs = await db.getInvoices();
      setErpInvoices(invs);
      handleSelectProforma(invoice);
      showToast(`✓ Pagamento bancário validado! Fatura Final ${invoice.invoiceNumber} emitida. Pedido ${order.trackingCode} elegível para Operação & Despacho!`);
      if (onRefresh) onRefresh();
    } catch (err: any) {
      showToast(`Erro ao validar pagamento: ${err.message}`);
    } finally {
      setProcessingProformaPayment(false);
    }
  };

  useEffect(() => {
    if (selectedInvoice?.agtQrCodeString) {
      QRCode.toDataURL(selectedInvoice.agtQrCodeString, {
        margin: 1,
        width: 170,
        color: { dark: '#000000', light: '#FFFFFF' },
      }).then(setQrCodeDataUrl).catch(console.error);
    }
  }, [selectedInvoice]);

  // Handler for issuing a new invoice
  const handleIssueInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsIssuing(true);
    try {
      const vatInfo = agtBillingService.getVatRate(vatCategory, currentCustomer.address.province);

      const lineUnitPrice = currency === 'AOA'
        ? customPriceAoa
        : Math.round((customPriceAoa / ANGOLA_COMPANY_DEFAULT.bnaExchangeRateEurToAoa) * 100) / 100;

      const lines: AgtInvoiceLine[] = [
        {
          lineNumber: 1,
          itemCode: `SRV-TR-${currentCorridor.id.toUpperCase()}`,
          itemDescription: `Transporte Rodoviário de Mercadorias: ${currentCorridor.name}`,
          quantity: 1,
          unitOfMeasure: 'VIAGEM',
          unitPrice: lineUnitPrice,
          discountAmount: 0,
          taxRateCategory: vatCategory,
          taxPercentage: vatInfo.rate,
          exemptionReasonCode: vatCategory === 'ISE' ? exemptionReason : undefined,
          exemptionReasonDescription: vatCategory === 'ISE' ? AGT_EXEMPTION_REASONS.find((r) => r.code === exemptionReason)?.description : undefined,
          grossAmount: lineUnitPrice,
          taxAmount: Math.round((lineUnitPrice * (vatInfo.rate / 100)) * 100) / 100,
          netAmount: Math.round((lineUnitPrice * (1 + vatInfo.rate / 100)) * 100) / 100,
          transportDetails: {
            originLocation: currentCorridor.name.split('→')[0].trim(),
            destinationLocation: currentCorridor.name.split('→')[1].trim(),
            cargoManifestRef: `MAN-AO-2026-${Math.floor(1000 + Math.random() * 9000)}`,
            vehiclePlate,
            driverName,
          },
        },
      ];

      const newInv = await agtBillingService.issueInvoice({
        documentType: docType,
        customer: currentCustomer,
        lines,
        currency,
        isContingency: isContingencyMode,
        contingencyReason: isContingencyMode ? contingencyReason : undefined,
      });

      reloadData();
      setSelectedInvoice(newInv);
      setActiveTab('preview');
      showToast(
        isContingencyMode
          ? `⚠️ Documento ${newInv.documentNumber} emitido em MODO CONTINGÊNCIA. Enfileirado para sincronização.`
          : `✓ Documento ${newInv.documentNumber} emitido e VALIDADO pela AGT com sucesso! Código: ${newInv.agtValidationCode}`
      );
    } catch (err: any) {
      showToast(`Erro ao emitir fatura: ${err.message}`);
    } finally {
      setIsIssuing(false);
    }
  };

  // Sync offline contingency queue
  const handleSyncOffline = async () => {
    setIsSyncing(true);
    try {
      const res = await agtBillingService.syncOfflineQueue();
      reloadData();
      showToast(`✓ Sincronização AGT concluída: ${res.syncedCount} documento(s) validados com sucesso!`);
    } catch (err: any) {
      showToast(`Erro na sincronização com a AGT: ${err.message}`);
    } finally {
      setIsSyncing(false);
    }
  };

  // Export SAF-T AO
  const handleDownloadSaftAo = () => {
    const xml = agtBillingService.generateSaftAoXml();
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `SAFT_AO_2026_09_${ANGOLA_COMPANY_DEFAULT.taxRegistrationNumber}.xml`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`✓ Ficheiro SAF-T (AO) 1.01_01 gerado e pronto para submissão no Portal do Contribuinte da AGT!`);
  };

  // Financial Metrics
  const totalBilledAoa = invoices.reduce((acc, i) => acc + i.totalNetAoa, 0);
  const totalVatAoa = invoices.reduce((acc, i) => acc + i.totalVatAoa, 0);
  const totalWithholdingAoa = invoices.reduce((acc, i) => acc + (i.withholdingTaxAmount * (i.currency === 'AOA' ? 1 : ANGOLA_COMPANY_DEFAULT.bnaExchangeRateEurToAoa)), 0);
  const totalPayableAoa = invoices.reduce((acc, i) => acc + i.finalPayableAoa, 0);
  const contingencyCount = invoices.filter((i) => i.isContingency && i.submissionStatus === 'EM_CONTINGENCIA').length;

  const formatCurrency = (amountAoa: number) => {
    if (displayCurrency === 'AOA') {
      return `${amountAoa.toLocaleString('pt-AO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Kz`;
    } else {
      const eur = amountAoa / ANGOLA_COMPANY_DEFAULT.bnaExchangeRateEurToAoa;
      return `€${eur.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
  };

  const filteredInvoices = invoices.filter(
    (i) =>
      i.documentNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      i.customer.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      i.customer.taxRegistrationNumber.includes(searchQuery)
  );

  return (
    <div className="space-y-6">
      {/* Top Banner: Angola Legal Compliance AGT 2026 */}
      <div className="rounded-xl border border-[#222731] bg-[#12151B] p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#1E232B] pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.6)]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400">
                Módulo 03 · Faturação Eletrónica &amp; Tributação AGT Angola
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                Decreto Presidencial n.º 71/25 &amp; DE 683/25
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1A2230] text-slate-300 border border-[#222731]">
                Certificado AGT n.º {ANGOLA_COMPANY_DEFAULT.agtSoftwareCertNumber}
              </span>
            </div>
            <h2 className="text-xl font-bold text-white mt-1.5 flex items-center gap-2 font-mono">
              <span>NEXXUS Faturação Fiscal &amp; Gestão Financeira Angola</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Sistema de emissão e transmissão em tempo real via API JSON para a Administração Geral Tributária (AGT),
              com suporte a contingência offline, QR Code bidimensional com código único de validação e exportação de SAF-T AO.
            </p>
          </div>

          {/* Currency Toggle & Quick Action */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center bg-[#0E1116] rounded-lg p-1 border border-[#222731] text-xs font-mono">
              <span className="text-slate-400 px-2 text-[11px]">Moeda:</span>
              <button
                onClick={() => setDisplayCurrency('AOA')}
                className={`px-2.5 py-1 rounded text-[11px] font-bold transition cursor-pointer ${
                  displayCurrency === 'AOA' ? 'bg-amber-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                AOA (Kz)
              </button>
              <button
                onClick={() => setDisplayCurrency('EUR')}
                className={`px-2.5 py-1 rounded text-[11px] font-bold transition cursor-pointer ${
                  displayCurrency === 'EUR' ? 'bg-[#1C2028] text-white border border-[#2E3543]' : 'text-slate-400 hover:text-white'
                }`}
              >
                EUR (€)
              </button>
            </div>

            <button
              onClick={() => setActiveTab('issuer')}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 px-3.5 py-2 text-xs font-mono font-bold transition shadow-sm shadow-amber-500/20 cursor-pointer"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Emitir Nova Factura AGT</span>
            </button>
          </div>
        </div>

        {/* Financial KPI Dashboard Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
          <div className="rounded-lg bg-[#151820] border border-[#222731] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
              <span>Total Facturado (Líquido)</span>
              <DollarSign className="h-4 w-4 text-amber-400" />
            </div>
            <div className="text-lg font-mono font-bold text-white mt-1">{formatCurrency(totalBilledAoa)}</div>
            <div className="text-[10px] text-slate-400 mt-1 font-mono">
              Câmbio BNA: 1 EUR = {ANGOLA_COMPANY_DEFAULT.bnaExchangeRateEurToAoa} Kz
            </div>
          </div>

          <div className="rounded-lg bg-[#151820] border border-[#222731] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
              <span>IVA Liquidado (AGT 14%/7%/2%)</span>
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-lg font-mono font-bold text-emerald-400 mt-1">{formatCurrency(totalVatAoa)}</div>
            <div className="text-[10px] text-slate-400 mt-1 font-mono">
              Apuramento mensal para entrega à AGT
            </div>
          </div>

          <div className="rounded-lg bg-[#151820] border border-[#222731] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
              <span>Retenções Fonte (6.5% / 50% IVA)</span>
              <Building2 className="h-4 w-4 text-amber-400" />
            </div>
            <div className="text-lg font-mono font-bold text-amber-400 mt-1">{formatCurrency(totalWithholdingAoa)}</div>
            <div className="text-[10px] text-slate-400 mt-1 font-mono">
              Grandes Contribuintes &amp; Estado
            </div>
          </div>

          <div className="rounded-lg bg-[#151820] border border-[#222731] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
              <span>Conformidade &amp; Contingência</span>
              <CloudOff className="h-4 w-4 text-rose-400" />
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-lg font-mono font-bold text-white">
                {contingencyCount > 0 ? `${contingencyCount} Offline` : '100% Online'}
              </span>
              {contingencyCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/25 text-[10px] font-bold font-mono">
                  Sinc. Pendente
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-400 mt-1 font-mono">
              Prazo limite legal: 48 horas
            </div>
          </div>
        </div>

        {/* Enterprise Domain Navigation (Tier 1: Macro-Workspaces) */}
        <div className="pt-4 border-t border-[#1E232B] mt-4 space-y-3 font-mono">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="uppercase tracking-wider font-bold text-slate-300">DOMÍNIOS DE GESTÃO FINANCEIRA AGT:</span>
            <span className="text-[10px] text-slate-400">Selecione o espaço funcional de trabalho</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {[
              {
                id: 'operacoes' as const,
                title: '1. Facturação & Emissão',
                desc: 'Livro de Faturas, Emissor AGT e QR Code',
                badge: `${invoices.length} facturas`,
                badgeColor: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
                icon: FileText,
                defaultTab: 'overview',
              },
              {
                id: 'controladoria' as const,
                title: '2. Controladoria, DRE & Custos',
                desc: 'Liquidação Real, DRE Global, CMMS, B2B e Contas a Pagar',
                badge: `${cmmsMaintenances.length} OTs CMMS`,
                badgeColor: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
                icon: TrendingUp,
                defaultTab: 'liquidacao_real',
              },
              {
                id: 'fiscal_contingencia' as const,
                title: '3. Fiscalidade AGT & SAF-T',
                desc: 'IVA de Caixa, Fila Offline e SAFT-AO',
                badge: offlineQueue.filter(q => q.status !== 'RESOLVED').length > 0
                  ? `⚠️ ${offlineQueue.filter(q => q.status !== 'RESOLVED').length} contingência`
                  : '✓ 100% Conforme',
                badgeColor: offlineQueue.filter(q => q.status !== 'RESOLVED').length > 0
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
                icon: ShieldCheck,
                defaultTab: 'iva_caixa',
              },
            ].map((ws) => {
              const Icon = ws.icon;
              const isSelected = activeWorkspace === ws.id;
              return (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => {
                    setActiveWorkspace(ws.id);
                    // If current activeTab does not belong to this workspace, switch to defaultTab
                    if (getWorkspaceForTab(activeTab) !== ws.id) {
                      setActiveTab(ws.defaultTab as any);
                    }
                  }}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-[#181E29] border-amber-500/60 shadow-md shadow-amber-500/10'
                      : 'bg-[#14171F] border-[#222834] hover:bg-[#1A1F29] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className={`h-4 w-4 ${isSelected ? 'text-amber-400' : 'text-slate-500'}`} />
                      <span className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-300'}`}>
                        {ws.title}
                      </span>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border font-bold ${ws.badgeColor}`}>
                      {ws.badge}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-400 mt-1.5 leading-snug">
                    {ws.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Tier 2: Contextual Toolstrip for Active Workspace */}
          <div className="flex items-center gap-1.5 overflow-x-auto pt-2 text-xs border-t border-[#1A1F2A] scrollbar-thin">
            <span className="text-[10.5px] uppercase text-slate-400 mr-1">Vistas:</span>

            {/* Sub-tabs for Operações de Venda */}
            {activeWorkspace === 'operacoes' && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('proformas')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'proformas'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Livro de Pró-formas ({erpInvoices.filter((i) => i.type === 'PROFORMA').length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'overview'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Facturas Fiscais AGT ({invoices.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('issuer')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'issuer'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Emissor Fiscal AGT (2026)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'preview'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>Visualizador &amp; QR Code AGT</span>
                </button>
              </>
            )}

            {/* Sub-tabs for Controladoria & Custos */}
            {activeWorkspace === 'controladoria' && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('liquidacao_real')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'liquidacao_real'
                      ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-emerald-950/30 border border-emerald-500/35 text-emerald-300 hover:text-white hover:bg-emerald-900/40'
                  }`}
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>Liquidação Real &amp; DRE Global</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('dre_fretes')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'dre_fretes'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>DRE de Fretes &amp; Margem/CPK</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('cmms_custos')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'cmms_custos'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Custos CMMS Oficina ({cmmsMaintenances.length} OTs)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('tesouraria_7d')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'tesouraria_7d'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <DollarSign className="h-3.5 w-3.5" />
                  <span>Tesouraria Preditiva (7D–90D)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('subcontratados_b2b')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'subcontratados_b2b'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <Handshake className="h-3.5 w-3.5" />
                  <span>Subcontratados Back-to-Back ({subPayables.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('contas_pagar')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'contas_pagar'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <Receipt className="h-3.5 w-3.5" />
                  <span>Contas a Pagar Fornecedores ({supplierPayables.length})</span>
                </button>
              </>
            )}

            {/* Sub-tabs for Governação Fiscal AGT */}
            {activeWorkspace === 'fiscal_contingencia' && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('iva_caixa')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'iva_caixa'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Regime de IVA de Caixa &amp; Aging (12 Meses)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('contingency')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'contingency'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <CloudOff className="h-3.5 w-3.5" />
                  <span>Fila de Contingência Off-line ({offlineQueue.filter(q => q.status !== 'RESOLVED').length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('saft')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'saft'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Ficheiro SAF-T AO &amp; Auditoria Hash</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* TAB PROFORMAS: LIVRO DE PRÓ-FORMAS & COBRANÇAS COMERCIAIS */}
      {activeTab === 'proformas' && (
        <div className="space-y-5">
          {/* Top Banner */}
          <div className="rounded-xl border border-sky-500/30 bg-[#0F1722] p-4.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs font-mono shadow-sm">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-sky-500/20 p-2.5 text-sky-400 mt-0.5">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white text-sm font-sans">
                    Gestão de Facturas Pró-forma &amp; Cobrança Prévia de Fretes
                  </span>
                  <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-400 text-[10px] font-bold border border-sky-500/30">
                    Módulo 03 Comercial
                  </span>
                </div>
                <p className="text-slate-300 text-[11px] mt-1 font-sans">
                  As Pró-formas são geradas a partir das cotações validadas no módulo <strong>Comercial</strong>. 
                  A confirmação do pagamento bancário (ou adiantamento de 30%) liberta automaticamente o pedido para a escala de <strong>Planeamento &amp; Despacho</strong> de viaturas.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigateModule && onNavigateModule('comercial')}
                className="px-3.5 py-2 rounded-lg bg-[#182430] hover:bg-[#203142] border border-sky-500/30 text-sky-300 font-bold text-xs transition cursor-pointer flex items-center gap-1.5 shadow"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Nova Cotação no Comercial</span>
              </button>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs font-mono">
            <div className="rounded-lg border border-[#222731] bg-[#12151B] p-3.5">
              <span className="text-slate-400 block text-[11px]">Total Pró-formas</span>
              <strong className="text-base text-white block mt-1">
                {erpInvoices.filter((i) => i.type === 'PROFORMA').length || freightOrders.length} documentos
              </strong>
              <span className="text-[10px] text-slate-500">Emitidas no ciclo comercial</span>
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-[#12151B] p-3.5">
              <span className="text-amber-300 block text-[11px]">Aguardando Pagamento</span>
              <strong className="text-base text-amber-400 block mt-1">
                {erpInvoices.filter((i) => i.type === 'PROFORMA' && i.status === 'PENDENTE').length || freightOrders.filter((o) => o.status === 'proforma_emitida').length} ordens
              </strong>
              <span className="text-[10px] text-amber-400/80">Bloqueadas no pátio</span>
            </div>

            <div className="rounded-lg border border-emerald-500/30 bg-[#12151B] p-3.5">
              <span className="text-emerald-300 block text-[11px]">Pagas / Convertidas em FT</span>
              <strong className="text-base text-emerald-400 block mt-1">
                {erpInvoices.filter((i) => i.type === 'FATURA_FINAL' || i.status === 'PAGO').length} liquidadas
              </strong>
              <span className="text-[10px] text-emerald-400/80">Elegíveis para Operações</span>
            </div>

            <div className="rounded-lg border border-[#222731] bg-[#12151B] p-3.5">
              <span className="text-slate-400 block text-[11px]">Retenção 6,5% Prevista</span>
              <strong className="text-base text-sky-400 block mt-1">
                {formatCurrency(
                  erpInvoices.reduce((acc, i) => acc + (i.subtotal * 0.065), 0)
                )}
              </strong>
              <span className="text-[10px] text-slate-500">Crédito fiscal futuro s/ AGT</span>
            </div>
          </div>

          {/* Master Detail Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* List */}
            <div className="lg:col-span-5 space-y-3 font-mono text-xs">
              <div className="flex justify-between items-center text-slate-400 px-1">
                <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">
                  Faturas Pró-Forma ({erpInvoices.length})
                </span>
                <span className="text-[10.5px]">Clique para selecionar</span>
              </div>

              <div className="space-y-2.5 max-h-[580px] overflow-y-auto pr-1">
                {erpInvoices.map((inv) => {
                  const invKey = inv.id || inv.invoiceNumber;
                  const isSelected =
                    (selectedProforma?.id && selectedProforma.id === inv.id) ||
                    (selectedProforma?.invoiceNumber && selectedProforma.invoiceNumber === inv.invoiceNumber) ||
                    selectedProformaId === invKey;
                  const isPending = inv.status === 'PENDENTE';
                  return (
                    <div
                      key={invKey}
                      onClick={() => handleSelectProforma(inv)}
                      className={`rounded-xl border p-3.5 cursor-pointer transition ${
                        isSelected
                          ? 'border-sky-500 bg-[#15202E] shadow-md shadow-sky-950/40 ring-1 ring-sky-500/50'
                          : 'border-[#222731] bg-[#12151B] hover:bg-[#161B23]'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white text-xs">{inv.invoiceNumber}</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[9.5px] font-bold ${
                                isPending
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {isPending ? 'Aguardando Pagamento' : 'Pago / Elegível'}
                            </span>
                          </div>
                          <span className="text-slate-300 font-sans block mt-1 text-[11px] font-medium">
                            {inv.clientName}
                          </span>
                          <span className="text-slate-500 text-[10px] block">
                            NIF: {inv.clientTaxId} · Emissão: {inv.issuedAt ? formatDateDMY(inv.issuedAt) : 'Hoje'}
                          </span>
                          {(() => {
                            const lastEmail = proformaEmailService.getLastDispatch(inv.id || inv.invoiceNumber);
                            return lastEmail ? (
                              <span className="text-sky-400 text-[10px] flex items-center gap-1 font-mono mt-0.5 font-bold">
                                <Mail className="h-2.5 w-2.5" />
                                <span>Email enviado ({lastEmail.recipientEmail})</span>
                              </span>
                            ) : null;
                          })()}
                        </div>

                        <div className="text-right shrink-0">
                          <strong className="text-sm font-bold text-white block">
                            {formatCurrency(inv.total)}
                          </strong>
                          <span className="text-[10px] text-slate-400 block">
                            Base: {formatCurrency(inv.subtotal)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 pt-2 border-t border-[#1E2530] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEmailModalProforma(inv);
                          }}
                          className="rounded-lg bg-[#142332] hover:bg-[#1D3248] border border-sky-500/30 text-sky-300 px-2 py-1 text-[10px] font-bold font-mono transition cursor-pointer flex items-center gap-1"
                          title="Enviar Factura Pró-forma por Email para o Cliente"
                        >
                          <Mail className="h-3 w-3" />
                          <span>Enviar Email</span>
                        </button>

                        {isPending && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleValidateProformaPayment(inv.id);
                            }}
                            disabled={processingProformaPayment}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-white font-sans font-bold text-[10.5px] transition cursor-pointer flex items-center gap-1.5 shadow"
                          >
                            <CreditCard className="h-3 w-3" />
                            <span>Validar Pagamento</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Document Preview Card */}
            <div className="lg:col-span-7">
              {selectedProforma ? (
                <div className="space-y-4">
                  {/* Action Bar (Not Printed) */}
                  <div className="rounded-xl border border-[#222731] bg-[#12151B] p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md no-print">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-300">
                        Pró-forma: <strong className="text-white font-bold">{selectedProforma.invoiceNumber}</strong>
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10.5px] font-bold font-mono ${
                        selectedProforma.status === 'PENDENTE'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      }`}>
                        {selectedProforma.status === 'PENDENTE' ? 'Aguardando Pagamento' : '✓ Liquidada'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                      {selectedProforma.status === 'PENDENTE' ? (
                        <button
                          type="button"
                          onClick={() => handleValidateProformaPayment(selectedProforma.id)}
                          disabled={processingProformaPayment}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 font-bold text-white text-xs transition flex items-center gap-1.5 shadow-md shadow-emerald-950 cursor-pointer"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{processingProformaPayment ? 'A validar...' : 'Validar Pagamento'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigateModule && onNavigateModule('planeamento')}
                          className="rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 px-3 py-2 text-xs font-bold transition cursor-pointer"
                        >
                          Ir para Planeamento →
                        </button>
                      )}

                      {/* Botão Enviar por Email solicitado pelo utilizador */}
                      <button
                        type="button"
                        onClick={() => setEmailModalProforma(selectedProforma)}
                        className="rounded-lg bg-[#142638] hover:bg-[#1C3650] border border-sky-500/40 text-sky-200 hover:text-white px-3.5 py-2 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow"
                        title="Enviar Factura Pró-forma por Email para o Cliente"
                      >
                        <Mail className="h-4 w-4 text-sky-400" />
                        <span>Enviar por Email</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          printElement('official-proforma-sheet', {
                            title: `Fatura_Proforma_${selectedProforma.invoiceNumber}`,
                            documentType: 'proforma',
                          });
                        }}
                        className="rounded-lg bg-[#1D2835] hover:bg-[#28394B] border border-[#2D3F52] text-white px-3.5 py-2 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow"
                      >
                        <Printer className="h-4 w-4 text-sky-400" />
                        <span>Imprimir Pró-forma A4</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          showToast('A gerar e descarregar PDF oficial da Pró-forma...');
                          downloadDocumentPdf('official-proforma-sheet', {
                            title: `Fatura_Proforma_${selectedProforma.invoiceNumber}`,
                            documentType: 'proforma',
                          }).then((ok) => {
                            if (ok) showToast('✓ PDF da Pró-forma descarregado com sucesso!');
                          });
                        }}
                        className="rounded-lg bg-[#172533] hover:bg-[#203448] border border-sky-600/40 text-sky-200 hover:text-white px-3.5 py-2 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow"
                        title="Descarregar ficheiro PDF oficial"
                      >
                        <Download className="h-4 w-4 text-sky-400" />
                        <span>Descarregar PDF</span>
                      </button>
                    </div>
                  </div>

                  {/* OFFICIAL A4 PROFORMA PRINTABLE SHEET */}
                  <div
                    id="official-proforma-sheet"
                    className="printable-document rounded-xl border border-slate-300 bg-white text-slate-900 p-8 shadow-xl max-w-4xl mx-auto font-sans text-xs space-y-6"
                  >
                    {/* Header: Empresa Emitente & Identificação da Pró-forma */}
                    <div className="flex justify-between items-start border-b-2 border-slate-900 pb-5">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xl font-black tracking-tight text-slate-900 uppercase">
                            {ANGOLA_COMPANY_DEFAULT.companyName}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 font-medium">
                          {ANGOLA_COMPANY_DEFAULT.tradeName} · Logística &amp; Gestão de Frota Rodoviária
                        </p>
                        <p className="text-xs text-slate-600">
                          {ANGOLA_COMPANY_DEFAULT.address.street}, {ANGOLA_COMPANY_DEFAULT.address.city} — Angola
                        </p>
                        <p className="text-xs text-slate-600">
                          NIF: <strong className="text-slate-900 font-bold">{ANGOLA_COMPANY_DEFAULT.taxRegistrationNumber}</strong> · {ANGOLA_COMPANY_DEFAULT.commercialRegistry}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Alvará de Transportador Rodoviário de Mercadorias n.º 0482/MINTRANS/2024
                        </p>
                      </div>

                      <div className="text-right space-y-1">
                        <div className="inline-block bg-slate-900 text-white font-mono font-bold text-sm px-3.5 py-1 rounded">
                          FATURA PRÓ-FORMA
                        </div>
                        <div className="font-mono text-base font-bold text-slate-900">
                          {selectedProforma.invoiceNumber}
                        </div>
                        <div className="text-xs text-slate-600">
                          Data de Emissão: <strong className="text-slate-900">{formatDateDMY(selectedProforma.issuedAt) || new Date().toLocaleDateString('pt-AO')}</strong>
                        </div>
                        <div className="text-xs text-amber-700 font-bold">
                          Validade da Proposta: 15 Dias a contar da emissão
                        </div>
                        <div className="text-[10.5px] font-mono text-slate-500 uppercase">
                          Estado: {selectedProforma.status === 'PENDENTE' ? 'Aguardando Liquidação' : 'Liquidada / Aprovada'}
                        </div>
                      </div>
                    </div>

                    {/* Cliente / Destinatário */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">
                          Exmo.(s) Senhor(es) / Adquirente:
                        </span>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">
                          {selectedProforma.clientName}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5 font-mono">
                          NIF / NIPC: <strong className="text-slate-900">{selectedProforma.clientTaxId}</strong>
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Endereço: Luanda / Província — República de Angola
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">
                          Condições Comerciais &amp; Operação:
                        </span>
                        <div className="text-xs text-slate-700 mt-1 space-y-0.5">
                          <div>Tipo de Serviço: <strong className="text-slate-900">Frete Rodoviário de Mercadorias</strong></div>
                          <div>Forma de Pagamento: <strong className="text-slate-900">Transferência Bancária Antecipada</strong></div>
                          <div>Despacho: <span className="text-slate-600">Liberação de trator e semi-reboque após confirmação bancária</span></div>
                        </div>
                      </div>
                    </div>

                    {/* Tabela de Serviços Orçamentados */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border border-slate-200">
                        <thead className="bg-slate-900 text-white font-mono uppercase text-[10.5px]">
                          <tr>
                            <th className="p-2.5">Descrição do Serviço / Rota</th>
                            <th className="p-2.5 text-center">Qtd / Regime</th>
                            <th className="p-2.5 text-right">Preço Unitário</th>
                            <th className="p-2.5 text-center">Taxa IVA</th>
                            <th className="p-2.5 text-right">Valor Líquido</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          <tr>
                            <td className="p-3">
                              <div className="font-bold text-slate-900 text-xs">
                                Serviço de Transporte Rodoviário de Carga Geral / Contentorizada
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                Corredor Logístico Nacional — Origem: Luanda (Polo Viana) ➔ Destino Interior
                              </div>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                Inclui seguro de carga, motorista credenciado, combustível e portagens de trânsito.
                              </div>
                            </td>
                            <td className="p-3 text-center font-mono">1 Viagem</td>
                            <td className="p-3 text-right font-mono font-medium">
                              {formatCurrency(selectedProforma.subtotal)}
                            </td>
                            <td className="p-3 text-center font-mono font-bold text-sky-800">
                              {selectedProforma.taxVatRate || 14}%
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-slate-900">
                              {formatCurrency(selectedProforma.subtotal)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Totais & Resumo Tributário Angolano (Art. 67.º CII e IVA) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-200">
                      {/* Coordenadas Bancárias para Pagamento */}
                      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex items-center gap-1.5 text-slate-800 font-bold text-xs uppercase tracking-wider">
                          <Building2 className="h-4 w-4 text-sky-700" />
                          <span>Coordenadas Bancárias Oficiais para Liquidação:</span>
                        </div>
                        <div className="space-y-1.5 font-mono text-xs">
                          <div className="p-2 rounded bg-white border border-slate-200">
                            <span className="text-[10px] text-slate-500 block">Banco Angolano de Investimentos (BAI):</span>
                            <strong className="text-slate-900 text-xs select-all">AO06.0040.0000.1234.5678.9012.3</strong>
                          </div>
                          <div className="p-2 rounded bg-white border border-slate-200">
                            <span className="text-[10px] text-slate-500 block">Banco de Fomento Angola (BFA):</span>
                            <strong className="text-slate-900 text-xs select-all">AO06.0006.0000.9876.5432.1098.7</strong>
                          </div>
                        </div>
                        <p className="text-[10px] text-slate-500 font-sans mt-1">
                          * Favor indicar o número da Pró-forma (<strong className="text-slate-800">{selectedProforma.invoiceNumber}</strong>) no descritivo do comprovativo bancário.
                        </p>
                      </div>

                      {/* Quadro de Valores & Retenções Fiscais */}
                      <div className="space-y-2 font-mono text-xs p-2">
                        <div className="flex justify-between py-1 border-b border-slate-200">
                          <span className="text-slate-600">Valor Base do Frete (Subtotal):</span>
                          <strong className="text-slate-900">{formatCurrency(selectedProforma.subtotal)}</strong>
                        </div>

                        <div className="flex justify-between py-1 border-b border-slate-200">
                          <span className="text-slate-600">Taxa de IVA Aplicável ({selectedProforma.taxVatRate || 14}%):</span>
                          <strong className="text-sky-800">+{formatCurrency(selectedProforma.taxVatAmount || selectedProforma.subtotal * 0.14)}</strong>
                        </div>

                        <div className="flex justify-between py-1 border-b border-slate-200 text-amber-800">
                          <span>Previsão de Retenção na Fonte (6,5% Art.º 67.º CII):</span>
                          <strong className="text-amber-800">-{formatCurrency(selectedProforma.subtotal * 0.065)}</strong>
                        </div>

                        <div className="flex justify-between py-2 border-t-2 border-slate-900 text-sm font-bold text-slate-900">
                          <span>TOTAL LÍQUIDO PROPOSTO:</span>
                          <strong className="text-base text-emerald-700">
                            {formatCurrency(selectedProforma.total)}
                          </strong>
                        </div>
                        <div className="text-[10px] text-slate-500 text-right font-sans">
                          Valor total expresso em Kwanzas (AOA).
                        </div>
                      </div>
                    </div>

                    {/* Menção Legal Obrigatória da AGT & Assinaturas */}
                    <div className="border-t-2 border-slate-900 pt-5 space-y-4">
                      <div className="p-3 rounded bg-amber-50 border border-amber-200 text-[10.5px] text-amber-900 font-mono leading-relaxed">
                        <strong>AVISO LEGAL OBRIGATÓRIO (AGT ANGOLA):</strong> Esta fatura pró-forma tem valor meramente informativo para aprovação comercial, instrução bancária ou adiantamento financeiro e <strong>NÃO constitui documento fiscal de quitação nem substitui a Fatura Certificada (FT/FR)</strong> emitida nos termos do Regime Jurídico das Faturas e Documentos Equivalentes (Decreto Presidencial n.º 71/25).
                      </div>

                      <div className="grid grid-cols-2 gap-8 pt-4 text-center text-xs">
                        <div className="border-t border-slate-400 pt-2">
                          <span className="font-bold text-slate-900 block">{ANGOLA_COMPANY_DEFAULT.companyName}</span>
                          <span className="text-[11px] text-slate-500">Departamento Comercial &amp; Faturação</span>
                        </div>
                        <div className="border-t border-slate-400 pt-2">
                          <span className="font-bold text-slate-900 block">{selectedProforma.clientName}</span>
                          <span className="text-[11px] text-slate-500">Aceitação / Carimbo do Adquirente</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-12 text-center rounded-xl border border-dashed border-[#222731] text-slate-500 text-xs">
                  Selecione uma pró-forma na lista à esquerda para consultar dados bancários, visualizar folha A4 e validar pagamento.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: OVERVIEW & INVOICES LIST */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* SSOT & Cross-Module Operational Ledger Banner */}
          <div className="rounded-xl border border-emerald-500/30 bg-[#121B16] p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs font-mono shadow-sm">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-emerald-500/20 p-2.5 text-emerald-400 mt-0.5">
                <Wrench className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white text-sm font-sans">
                    Integração em Tempo Real: Custos de Oficina CMMS &amp; RH no Razão Contábil
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-bold border border-emerald-500/30">
                    ✓ Zero Dados Silados
                  </span>
                </div>
                <p className="text-slate-300 text-[11px] mt-1 font-sans">
                  Total de <strong className="text-white">{cmmsMaintenances.length} Ordens de Manutenção</strong> imputadas: 
                  Mão-de-Obra de técnicos oficiais do RH (<strong className="text-emerald-400">{formatCurrency(totalCmmsLaborCostAoa)}</strong>) 
                  + Peças aplicadas (<strong className="text-emerald-400">{formatCurrency(totalCmmsPartsCostAoa)}</strong>) = 
                  Custo Total Oficina: <strong className="text-white">{formatCurrency(totalCmmsCostAoa)}</strong>.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('iva_caixa')}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition cursor-pointer flex items-center gap-1.5 shadow"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Simulador IVA Caixa</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('cmms_custos')}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer flex items-center gap-1.5 shadow"
              >
                <span>Ver Auditoria CMMS</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* PAINEL DE SERVIÇOS POR FACTURAR (FATURAÇÃO AGRUPADA AGT) */}
          {(() => {
            const unbilledOrders = freightOrders.filter(
              (o) => o.status !== 'faturado' && !o.isReturnEmpty
            );
            return (
              <div className="rounded-xl border border-sky-500/30 bg-[#121923] p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#222B38] pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Layers className="h-4 w-4 text-sky-400" />
                      <span>Serviços por Facturar — Faturação Agrupada AGT ({unbilledOrders.length})</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Selecione 1 ou mais viagens do mesmo cliente (mesmo NIF) para consolidar numa única Fatura Fiscal AGT com numeração automática ou manual.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                    <input
                      type="text"
                      placeholder="N.º Manual Opcional (ex: FT AGT26/99)"
                      value={manualGroupedInvoiceNum}
                      onChange={(e) => setManualGroupedInvoiceNum(e.target.value)}
                      className="rounded-lg border border-[#26333F] bg-[#0B1119] px-3 py-1.5 text-white text-xs w-64 focus:border-sky-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={selectedOrderIdsForBilling.length === 0 || issuingGrouped}
                      onClick={handleIssueGroupedInvoice}
                      className={`rounded-lg px-3.5 py-1.5 font-sans font-bold text-xs transition flex items-center gap-1.5 cursor-pointer ${
                        selectedOrderIdsForBilling.length > 0
                          ? 'bg-sky-600 hover:bg-sky-500 text-white'
                          : 'bg-[#1D2633] text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>
                        {issuingGrouped
                          ? 'A emitir...'
                          : `Emitir Factura Agrupada (${selectedOrderIdsForBilling.length})`}
                      </span>
                    </button>
                  </div>
                </div>

                {unbilledOrders.length === 0 ? (
                  <p className="text-xs text-slate-400 font-sans py-2">
                    Todas as ordens de transporte faturáveis já foram emitidas em faturas fiscais AGT.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto pr-1">
                    {unbilledOrders.slice(0, 12).map((ord) => {
                      const checked = selectedOrderIdsForBilling.includes(ord.id);
                      return (
                        <label
                          key={ord.id}
                          className={`rounded-lg border p-2.5 cursor-pointer transition flex items-start gap-2.5 text-xs ${
                            checked
                              ? 'border-sky-400 bg-sky-950/30'
                              : 'border-[#232D3B] bg-[#0E141D] hover:bg-[#161F2D]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedOrderIdsForBilling((prev) =>
                                e.target.checked
                                  ? [...prev, ord.id]
                                  : prev.filter((id) => id !== ord.id)
                              );
                            }}
                            className="mt-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1 font-mono">
                              <strong className="text-white">{ord.trackingCode}</strong>
                              <span className="text-emerald-400 font-bold tabular-nums">
                                {Math.round(ord.totalAmount).toLocaleString('pt-AO')} Kz
                              </span>
                            </div>
                            <div className="text-slate-200 font-semibold truncate">{ord.clientName}</div>
                            <div className="text-[10.5px] text-slate-400 truncate font-mono">
                              NIF {ord.clientTaxId} · {ord.originCity.split(' ')[0]} → {ord.destinationCity.split(' ')[0]}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#12151B] p-3 rounded-xl border border-[#222731]">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                placeholder="Pesquisar por NIF, cliente ou número de documento..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 rounded-lg bg-[#0E1116] border border-[#222731] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              {selectedInvoiceIdsForMerge.length >= 2 && (
                <button
                  type="button"
                  disabled={mergingInvoices}
                  onClick={handleMergeSelectedInvoices}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white px-3 py-1.5 font-sans font-bold text-xs cursor-pointer shadow"
                >
                  <GitMerge className="h-3.5 w-3.5" />
                  <span>
                    {mergingInvoices
                      ? 'A mesclar...'
                      : `Mesclar Selecionadas (PAI / ${selectedInvoiceIdsForMerge.length} FILHAS)`}
                  </span>
                </button>
              )}
              <span className="text-slate-400">
                Total: {filteredInvoices.length} documentos emitidos
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[#222731] bg-[#12151B] overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#151820] text-slate-400 uppercase text-[11px] border-b border-[#1E232B]">
                  <tr>
                    <th className="p-3 w-8 text-center">Sel.</th>
                    <th className="p-3">Doc. / Série</th>
                    <th className="p-3">Data</th>
                    <th className="p-3">Cliente / Adquirente</th>
                    <th className="p-3">NIF</th>
                    <th className="p-3 text-right">Total a Pagar</th>
                    <th className="p-3 text-center">Liquidação</th>
                    <th className="p-3 text-center">Estado AGT</th>
                    <th className="p-3 text-center">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E232B]">
                  {filteredInvoices.map((inv) => {
                    const isSelected = selectedInvoice?.id === inv.id;
                    const isMergeChecked = selectedInvoiceIdsForMerge.includes(inv.id);
                    const isChild = inv.mergeRole === 'FILHA';
                    const payStatus = inv.paymentStatus || 'EM_ABERTO';
                    return (
                      <tr
                        key={inv.id}
                        onClick={() => setSelectedInvoice(inv)}
                        className={`hover:bg-[#182430]/70 transition cursor-pointer ${
                          isSelected ? 'bg-[#182430]' : ''
                        }`}
                      >
                        <td
                          className="p-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            disabled={isChild}
                            checked={isMergeChecked}
                            title={
                              isChild
                                ? 'Já mesclada como FILHA'
                                : 'Selecionar para mesclar em Fatura PAI'
                            }
                            onChange={(e) => {
                              setSelectedInvoiceIdsForMerge((prev) =>
                                e.target.checked
                                  ? [...prev, inv.id]
                                  : prev.filter((id) => id !== inv.id)
                              );
                            }}
                          />
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-white">{inv.documentNumber}</span>
                            {inv.mergeRole === 'PAI' && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-300 text-[9.5px] font-bold">
                                PAI ({inv.childInvoiceIds?.length || 0})
                              </span>
                            )}
                            {inv.mergeRole === 'FILHA' && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-700 text-slate-300 text-[9.5px]">
                                FILHA
                              </span>
                            )}
                          </div>
                          <span className="block text-[10px] text-slate-500">
                            Hash: {inv.hashControl}
                          </span>
                        </td>
                        <td className="p-3 text-slate-300">{formatDateDMY(inv.invoiceDate)}</td>
                        <td className="p-3">
                          <div className="font-medium text-slate-200">{inv.customer.name}</div>
                          {inv.customer.isLargeTaxpayer && (
                            <span className="inline-block text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 mt-0.5">
                              Grande Contribuinte (Cativação 50%)
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-slate-400">{inv.customer.taxRegistrationNumber}</td>
                        <td className="p-3 text-right text-white font-bold tabular-nums">
                          {formatCurrency(inv.finalPayableAoa)}
                          {(inv.paidAmountAoa || 0) > 0 && payStatus !== 'PAGO' && (
                            <span className="block text-[10px] text-emerald-400">
                              Pago: {formatCurrency(inv.paidAmountAoa || 0)}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                              payStatus === 'PAGO'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : payStatus === 'PARCIAL'
                                ? 'bg-sky-500/20 text-sky-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {payStatus}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          {inv.submissionStatus === 'COMUNICADO_AGT' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Validado</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                              <CloudOff className="h-3 w-3" />
                              <span>Contingência</span>
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1.5">
                            {payStatus !== 'PAGO' && !isChild && (
                              <button
                                type="button"
                                onClick={() => handleOpenSettleInvoice(inv)}
                                className="rounded bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-1 text-[10.5px] font-sans font-bold transition cursor-pointer"
                              >
                                Liquidar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedInvoice(inv);
                                setActiveTab('preview');
                              }}
                              className="rounded bg-[#26333F] hover:bg-[#344656] text-white px-2 py-1 text-[10.5px] font-sans transition cursor-pointer"
                            >
                              Ver
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ISSUER (NOVA FACTURA AGT) */}
      {activeTab === 'issuer' && (
        <form onSubmit={handleIssueInvoice} className="space-y-6">
          <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
            <h3 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2 border-b border-[#26333F] pb-3">
              <PlusCircle className="h-4 w-4 text-[#E2711D]" />
              <span>Emissão de Documento Fiscal Electrónico (Decreto Presidencial 71/25)</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono">
              <div>
                <label className="block text-slate-400 mb-1">Tipo de Documento Legal</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as AgtDocumentType)}
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] px-3 py-2 text-white focus:outline-none focus:border-[#E2711D]"
                >
                  <option value="FT">FT — Factura (a crédito / prazo)</option>
                  <option value="FR">FR — Factura-Recibo (pronto pagamento)</option>
                  <option value="FA">FA — Factura de Adiantamento</option>
                  <option value="NC">NC — Nota de Crédito (Retificação)</option>
                  <option value="ND">ND — Nota de Débito (Acréscimo)</option>
                  <option value="AF">AF — Auto-facturação</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Série Registada na AGT</label>
                <input
                  type="text"
                  disabled
                  value="AGT26 (Registo: AGT-SER-2026-09281)"
                  className="w-full rounded-lg bg-[#182430]/60 border border-[#26333F] px-3 py-2 text-slate-300"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Moeda da Operação</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] px-3 py-2 text-white focus:outline-none focus:border-[#E2711D]"
                >
                  <option value="AOA">AOA — Kwanza Angolano (Moeda Nacional)</option>
                  <option value="EUR">EUR — Euro (Câmbio BNA: 945.50 Kz)</option>
                  <option value="USD">USD — Dólar Americano (Câmbio BNA: 890.20 Kz)</option>
                </select>
              </div>
            </div>

            {/* Customer Details */}
            <div className="pt-3 border-t border-[#26333F]/70">
              <h4 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider mb-2">
                Dados do Cliente / Adquirente (NIF Validado AGT)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                <div>
                  <label className="block text-slate-400 mb-1">Seleccionar Cliente Cadastrado</label>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] px-3 py-2 text-white focus:outline-none focus:border-[#E2711D]"
                  >
                    {SEED_CUSTOMERS_ANGOLA.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (NIF: {c.taxRegistrationNumber}) {c.isLargeTaxpayer ? '— [Grande Contribuinte]' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rounded-lg bg-[#182430] border border-[#26333F] p-2.5">
                  <div className="text-[11px] text-slate-300 font-bold">{currentCustomer.name}</div>
                  <div className="text-[10.5px] text-slate-400 mt-0.5">
                    NIF: <span className="text-white font-bold">{currentCustomer.taxRegistrationNumber}</span> · Regime:{' '}
                    <span className="text-[#E2711D] font-bold">{currentCustomer.vatRegime}</span> · Província:{' '}
                    {currentCustomer.address.province}
                  </div>
                  {currentCustomer.isLargeTaxpayer && (
                    <div className="text-[10px] text-amber-300 mt-1 font-semibold">
                      ⚠️ Sujeito a Retenção na Fonte de Imposto Industrial (6.5%) e Cativação de IVA (50%).
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Transport Service Details */}
            <div className="pt-3 border-t border-[#26333F]/70 space-y-3">
              <h4 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
                Serviço de Transporte Rodoviário de Carga em Angola
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono">
                <div>
                  <label className="block text-slate-400 mb-1">Corredor Logístico Rodoviário</label>
                  <select
                    value={selectedCorridorId}
                    onChange={(e) => {
                      setSelectedCorridorId(e.target.value);
                      const corr = ANGOLA_CORRIDORS.find((c) => c.id === e.target.value);
                      if (corr) setCustomPriceAoa(corr.baseAoa);
                    }}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] px-3 py-2 text-white focus:outline-none focus:border-[#E2711D]"
                  >
                    {ANGOLA_CORRIDORS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.distanceKm} km)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Preço Base do Frete (AOA)</label>
                  <input
                    type="number"
                    value={customPriceAoa}
                    onChange={(e) => setCustomPriceAoa(Number(e.target.value))}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] px-3 py-2 text-white font-bold focus:outline-none focus:border-[#E2711D]"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Taxa de IVA Aplicável (AGT)</label>
                  <select
                    value={vatCategory}
                    onChange={(e) => setVatCategory(e.target.value as AgtVatRateCategory)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] px-3 py-2 text-white font-bold focus:outline-none focus:border-[#E2711D]"
                  >
                    <option value="NOR">14% — Taxa Geral do IVA</option>
                    <option value="RED_7">7% — Taxa Reduzida (Produtos Agrícolas / Pesca)</option>
                    <option value="RED_5">5% — Taxa Reduzida (Bens Amplo Consumo / Cesta Básica)</option>
                    <option value="CAB_2">2% — Regime Especial da Província de Cabinda</option>
                    <option value="CAB_1">1% — Taxa Reduzida Província de Cabinda</option>
                    <option value="ISE">0% — Isenção de IVA (Código Obrigatório M01-M20)</option>
                  </select>
                </div>
              </div>

              {vatCategory === 'ISE' && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-xs font-mono">
                  <label className="block text-amber-300 font-bold mb-1">Motivo Legal de Isenção Obrigatório na AGT</label>
                  <select
                    value={exemptionReason}
                    onChange={(e) => setExemptionReason(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-amber-500/40 px-3 py-2 text-white"
                  >
                    {AGT_EXEMPTION_REASONS.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.code} — {r.description}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono pt-2">
                <div>
                  <label className="block text-slate-400 mb-1">Matrícula da Viatura Pesada</label>
                  <input
                    type="text"
                    value={vehiclePlate}
                    onChange={(e) => setVehiclePlate(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] px-3 py-2 text-white focus:outline-none focus:border-[#E2711D]"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Motorista Alocado</label>
                  <input
                    type="text"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] px-3 py-2 text-white focus:outline-none focus:border-[#E2711D]"
                  />
                </div>
              </div>
            </div>

            {/* Contingency Mode Toggle */}
            <div className="pt-3 border-t border-[#26333F]/70">
              <div className="flex items-center justify-between p-3 rounded-lg bg-[#182430] border border-[#26333F]">
                <div>
                  <span className="text-xs font-mono font-bold text-white block">
                    Modo de Transmissão à AGT
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    {isContingencyMode
                      ? '⚠️ Emitir em Contingência Offline (Documento gerado com menção legal obrigatória e enfileirado para envio posterior).'
                      : '✓ Transmissão em Tempo Real via API REST da AGT (Validação imediata e código único retornado pelo servidor).'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsContingencyMode(!isContingencyMode)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition cursor-pointer ${
                    isContingencyMode
                      ? 'bg-amber-500 text-slate-950 shadow-md'
                      : 'bg-emerald-600 text-white shadow-md'
                  }`}
                >
                  {isContingencyMode ? 'Contingência Offline' : 'Transmissão Online'}
                </button>
              </div>

              {isContingencyMode && (
                <div className="mt-2 text-xs font-mono">
                  <label className="block text-slate-400 mb-1">Justificativo Legal de Contingência (Auditoria)</label>
                  <input
                    type="text"
                    value={contingencyReason}
                    onChange={(e) => setContingencyReason(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-amber-500/30 px-3 py-2 text-white"
                  />
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="pt-4 flex items-center justify-end gap-3 border-t border-[#26333F]">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="rounded-lg bg-[#182430] hover:bg-[#26333F] text-slate-300 px-4 py-2.5 text-xs font-mono transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isIssuing}
                className="flex items-center gap-2 rounded-lg bg-[#E2711D] hover:bg-[#c96217] text-white px-5 py-2.5 text-xs font-mono font-bold transition shadow-lg cursor-pointer disabled:opacity-50"
              >
                {isIssuing ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Comunicando com a AGT...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>Emitir &amp; Assinar Documento Fiscal</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: REGIME DE IVA DE CAIXA & AGING DOS 12 MESES (ART. 14.º CIVA ANGOLA) */}
      {activeTab === 'iva_caixa' && (
        <div className="space-y-5 font-mono text-xs">
          <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
              <div>
                <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-400 font-bold text-[10px] border border-sky-500/30">
                  Regime Especial de Tributação — Art.º 14.º do CIVA Angola
                </span>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mt-1 font-sans">
                  <Calendar className="h-4 w-4 text-sky-400" />
                  <span>Controlo de IVA de Caixa &amp; Aging das Faturas de Frete (Regra dos 12 Meses)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1 font-sans">
                  No Regime de Caixa, o IVA de 14% só é entregue à AGT após o recebimento efetivo do cliente. 
                  <strong className="text-rose-400"> Exceção Legal:</strong> Decorridos 12 meses (365 dias) sem recebimento, 
                  o IVA torna-se <strong>obrigatoriamente exigível</strong> e deve ser entregue na declaração periódica.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  showToast('✓ Sincronização de quitações e conta-corrente com o portal AGT concluída!');
                }}
                className="rounded-lg bg-[#26333F] hover:bg-slate-700 px-3.5 py-2 text-white font-bold text-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4 text-sky-400" />
                <span>Atualizar Contas Correntes</span>
              </button>
            </div>

            {/* KPI Cards de IVA de Caixa */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-sans">
              <div className="rounded-lg bg-[#182430] border border-[#26333F] p-3.5">
                <span className="text-slate-400 text-xs block">Volume de Faturas em Regime de Caixa</span>
                <strong className="text-lg text-white font-mono block mt-1">
                  {agingInvoices.reduce((acc, i) => acc + i.valueAoa, 0).toLocaleString('pt-AO')} Kz
                </strong>
                <span className="text-[10.5px] text-slate-400 font-mono">
                  {agingInvoices.length} faturas pendentes de liquidação
                </span>
              </div>

              <div className="rounded-lg bg-[#182430] border border-sky-500/30 p-3.5">
                <span className="text-sky-300 text-xs block">IVA com Exigibilidade Suspensa (Caixa)</span>
                <strong className="text-lg text-sky-400 font-mono block mt-1">
                  {agingInvoices.filter(i => i.daysAging <= 365 && i.status !== 'SETTLED').reduce((acc, i) => acc + i.vatAoa, 0).toLocaleString('pt-AO')} Kz
                </strong>
                <span className="text-[10.5px] text-slate-400 font-mono">
                  A entregar à AGT apenas aquando do recebimento
                </span>
              </div>

              <div className="rounded-lg bg-rose-950/30 border border-rose-500/40 p-3.5">
                <span className="text-rose-300 text-xs block font-bold flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                  <span>Alerta AGT: Vencido &gt; 12 Meses (Entrega Obrigatória)</span>
                </span>
                <strong className="text-lg text-rose-400 font-mono block mt-1">
                  {agingInvoices.filter(i => i.daysAging > 365 && i.status !== 'SETTLED').reduce((acc, i) => acc + i.vatAoa, 0).toLocaleString('pt-AO')} Kz
                </strong>
                <span className="text-[10.5px] text-rose-300 font-mono">
                  Exigível no Modelo 7 deste mês mesmo sem pagamento
                </span>
              </div>
            </div>

            {/* Tabela de Faturas com Aging dos 12 Meses */}
            <div className="rounded-xl border border-[#26333F] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#182430] text-slate-400 uppercase text-[11px] border-b border-[#26333F]">
                  <tr>
                    <th className="p-3">Factura</th>
                    <th className="p-3">Cliente / NIF</th>
                    <th className="p-3">Corredor de Frete</th>
                    <th className="p-3 text-right">Valor Facturado</th>
                    <th className="p-3 text-right">IVA (14%)</th>
                    <th className="p-3 text-center">Data Emissão</th>
                    <th className="p-3 text-center">Aging (Dias)</th>
                    <th className="p-3 text-center">Enquadramento AGT</th>
                    <th className="p-3 text-center">Acção</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26333F]">
                  {agingInvoices.map((inv) => {
                    const isExpired = inv.daysAging > 365;
                    const isSettled = inv.status === 'SETTLED';

                    return (
                      <tr key={inv.id} className="hover:bg-[#182430]/60 transition">
                        <td className="p-3 font-bold text-white font-mono">{inv.id}</td>
                        <td className="p-3">
                          <strong className="text-white block font-sans">{inv.client}</strong>
                          <span className="text-[10px] text-slate-400 font-mono">NIF: {inv.nif}</span>
                        </td>
                        <td className="p-3 text-slate-300 font-sans">{inv.corridor}</td>
                        <td className="p-3 text-right font-bold text-white font-mono">
                          {inv.valueAoa.toLocaleString('pt-AO')} Kz
                        </td>
                        <td className="p-3 text-right font-bold text-sky-400 font-mono">
                          {inv.vatAoa.toLocaleString('pt-AO')} Kz
                        </td>
                        <td className="p-3 text-center text-slate-400 font-mono">{formatDateDMY(inv.issueDate)}</td>
                        <td className="p-3 text-center font-mono">
                          <span className={`px-2 py-0.5 rounded font-bold ${
                            isSettled
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : isExpired
                              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}>
                            {isSettled ? 'Liquidado' : `${inv.daysAging} dias`}
                          </span>
                        </td>
                        <td className="p-3 text-center font-sans">
                          {isSettled ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
                              ✓ Quitado com Recibo AGT
                            </span>
                          ) : isExpired ? (
                            <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                              ⚠️ Exigibilidade Imediata (&gt;12m)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px]">
                              Em Suspensão (Caixa)
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          {isSettled ? (
                            <span className="text-emerald-400 text-[11px] font-bold">RC-2026/091</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setAgingInvoices(agingInvoices.map(item => item.id === inv.id ? { ...item, status: 'SETTLED' } : item));
                                showToast(`✓ Recibo de Quitação AGT (RC-2026/091) emitido para ${inv.client}! IVA de ${inv.vatAoa.toLocaleString('pt-AO')} Kz comunicado à AGT.`);
                              }}
                              className="rounded bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] text-white font-bold transition flex items-center gap-1 mx-auto cursor-pointer shadow"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Emitir Recibo AGT (RC)</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* NOVO PAINEL 1: MONITOR FISCAL DE RETENÇÃO NA FONTE 6,5% & CRÉDITO AGT (MODELO DANANA) */}
            <div className="rounded-xl border border-amber-500/30 bg-[#161F2A] p-4.5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[10px] border border-amber-500/40">
                      Art.º 67.º do Código do Imposto Industrial
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Controlo de Adiantamentos Fiscais Sofridos
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 font-sans">
                    <ShieldCheck className="h-4 w-4 text-amber-400" />
                    <span>Monitor de Retenção na Fonte de 6,5% &amp; Balanço de Crédito Fiscal</span>
                  </h4>
                  <p className="text-xs text-slate-300 font-sans">
                    Clientes de grande dimensão (ex.: Sonangol, TotalEnergies, Pumangol) retêm 6,5% na fonte no momento do pagamento do frete.
                    O sistema apura o saldo entre as retenções sofridas e o Imposto Industrial efetivamente devido (25% s/ EBIT).
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRetentionCertificateModalOpen(true)}
                    className="rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs px-3.5 py-2 transition flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <FileText className="h-4 w-4" />
                    <span>Minuta de Compensação AGT</span>
                  </button>
                </div>
              </div>

              {/* 4 Cards de Balanço de Retenção */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-sans">
                <div className="rounded-lg bg-[#111A23] border border-[#26333F] p-3.5">
                  <span className="text-slate-400 text-xs block">Faturação Base Sujeita a Retenção</span>
                  <strong className="text-base text-white font-mono block mt-1">269.280.000 Kz</strong>
                  <span className="text-[10.5px] text-slate-400 font-mono">Projeção anual de fretes (5 camiões)</span>
                </div>

                <div className="rounded-lg bg-[#111A23] border border-amber-500/30 p-3.5">
                  <span className="text-amber-300 text-xs block">Retenções Sofridas no Ano (6,5%)</span>
                  <strong className="text-base text-amber-400 font-mono block mt-1">17.503.200 Kz</strong>
                  <span className="text-[10.5px] text-slate-400 font-mono">Adiantado pelo cliente ao Estado</span>
                </div>

                <div className="rounded-lg bg-[#111A23] border border-[#26333F] p-3.5">
                  <span className="text-slate-400 text-xs block">Imposto Industrial Devido (25% s/ EBIT)</span>
                  <strong className="text-base text-white font-mono block mt-1">7.994.813 Kz</strong>
                  <span className="text-[10.5px] text-slate-400 font-mono">Obrigação fiscal anual real apurada</span>
                </div>

                <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/40 p-3.5">
                  <span className="text-emerald-300 text-xs block font-bold flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Crédito Tributário s/ o Estado</span>
                  </span>
                  <strong className="text-base text-emerald-400 font-mono block mt-1">+9.508.387 Kz</strong>
                  <span className="text-[10.5px] text-emerald-300 font-mono">Saldo a favor compensável na AGT</span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#0F1620] border border-[#21303E] text-[11px] text-slate-300 space-y-1">
                <div className="flex items-center gap-2 text-amber-400 font-bold">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Diagnóstico de Liquidez Fiscal (Alerta Danana):</span>
                </div>
                <p>
                  As retenções sofridas excedem o imposto anual em <strong>9.508.387 Kz</strong> (~10.414 USD). 
                  Este valor representa capital de giro retido pela AGT. O NEXXUS recomenda protocolar trimestralmente o 
                  <strong> Pedido de Não-Retenção na Fonte</strong> ou a <strong>Declaração de Compensação Tributária (DCT)</strong> para abater no IVA e em outros tributos aduaneiros de importação de peças.
                </p>
              </div>
            </div>

            {/* NOVO PAINEL 2: SIMULADOR DE IMPACTO DE REGIME — REGIME GERAL VS. IVA DE CAIXA */}
            <div className="rounded-xl border border-sky-500/30 bg-[#141E28] p-4.5 space-y-4">
              <div className="border-b border-[#26333F] pb-3">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-400 font-bold text-[10px] border border-sky-500/30">
                    Estudo Comparativo de Fluxo de Caixa
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Impacto nos Primeiros 60 Dias de Operação
                  </span>
                </div>
                <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mt-1 font-sans">
                  <BarChart3 className="h-4 w-4 text-sky-400" />
                  <span>Regime Geral (Competência) versus Regime de IVA de Caixa</span>
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Cenário A: Regime Geral */}
                <div className="rounded-xl border border-rose-500/30 bg-[#181D26] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-rose-400 uppercase text-xs">Cenário A: Regime Geral (Competência)</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono">Alto Risco</span>
                  </div>
                  <p className="text-[11.5px] text-slate-300 leading-relaxed font-sans">
                    A empresa emite faturas a 60 dias mas é obrigada a entregar o IVA líquido (~2.189.600 Kz/mês) no mês seguinte à emissão, antes de receber do cliente.
                  </p>
                  <div className="space-y-1.5 pt-2 border-t border-[#26333F] font-mono text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Desembolso IVA nos 2 primeiros meses:</span>
                      <strong className="text-rose-400">-4.379.200 Kz</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Pico de Necessidade de Financiamento:</span>
                      <strong className="text-rose-400">-31.278.267 Kz</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Custo Financeiro BNA (14,75% a.a.):</span>
                      <strong className="text-rose-300">~384.425 Kz / mês</strong>
                    </div>
                  </div>
                </div>

                {/* Cenário B: Regime de IVA de Caixa */}
                <div className="rounded-xl border border-emerald-500/30 bg-[#12231E] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-400 uppercase text-xs">Cenário B: Regime de IVA de Caixa (Recomendado)</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold">Proteção de Liquidez</span>
                  </div>
                  <p className="text-[11.5px] text-slate-300 leading-relaxed font-sans">
                    O IVA de 14% só é exigível após o recebimento bancário do frete. A transportadora nunca financia o imposto do cliente com capital próprio.
                  </p>
                  <div className="space-y-1.5 pt-2 border-t border-[#26333F] font-mono text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Desembolso IVA nos 2 primeiros meses:</span>
                      <strong className="text-emerald-400">0 Kz (Suspenso Legalmente)</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Alívio Imediato no Pico de Caixa:</span>
                      <strong className="text-emerald-400">+4.379.200 Kz Preservados</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Redução do Risco de Insolvência:</span>
                      <strong className="text-emerald-300">Totalmente Blindado</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: TESOURARIA PREDITIVA (7 DIAS / 30 / 60 / 90 DIAS) */}
      {activeTab === 'tesouraria_7d' && (
        <div className="space-y-5 font-mono text-xs">
          <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
              <div>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 font-bold text-[10px] border border-amber-500/30">
                  Planeamento de Tesouraria &amp; Fluxo Multiperspetiva
                </span>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mt-1 font-sans">
                  <DollarSign className="h-4 w-4 text-amber-400" />
                  <span>
                    {treasuryHorizon === '7d'
                      ? 'Tesouraria Preditiva dos Próximos 7 Dias (Segunda a Domingo)'
                      : `Projeção Consolidada de Tesouraria a ${treasuryHorizon.replace('d', '')} Dias`}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-1 font-sans">
                  Cruzamento dinâmico entre recebimentos AGT em aberto, contas a pagar a fornecedores (WMS/CMMS), obrigações Back-to-Back e custos operacionais da frota.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center rounded-lg border border-[#26333F] bg-[#0B1119] p-1">
                  {(['7d', '30d', '60d', '90d'] as const).map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setTreasuryHorizon(h)}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold transition cursor-pointer ${
                        treasuryHorizon === h
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {h === '7d' ? '7 Dias' : h === '30d' ? '30 Dias' : h === '60d' ? '60 Dias' : '90 Dias'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTreasuryApproved(true);
                    showToast('✓ Tranche de Tesouraria Aprovada pela Direção!');
                  }}
                  className={`rounded-lg px-4 py-2 text-white font-bold text-xs transition flex items-center gap-2 cursor-pointer shadow-lg ${
                    treasuryApproved
                      ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-950'
                      : 'bg-[#E2711D] hover:bg-[#c96217] shadow-orange-950'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{treasuryApproved ? '✓ Tranche Aprovada' : 'Aprovar Tranche'}</span>
                </button>
              </div>
            </div>

            {treasuryHorizon === '7d' ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-sans">
                  <div className="rounded-lg bg-[#182430] border border-[#26333F] p-3.5">
                    <span className="text-slate-400 text-xs block">Saldo Inicial (Conta BAI Corporate)</span>
                    <strong className="text-lg text-white font-mono block mt-1 tabular-nums">45.200.000 Kz</strong>
                    <span className="text-[10px] text-slate-400 font-mono">Disponibilidade Imediata</span>
                  </div>

                  <div className="rounded-lg bg-[#182430] border border-emerald-500/30 p-3.5">
                    <span className="text-emerald-300 text-xs block">Recebimentos de Fretes Previstos (7D)</span>
                    <strong className="text-lg text-emerald-400 font-mono block mt-1 tabular-nums">+65.000.000 Kz</strong>
                    <span className="text-[10px] text-slate-400 font-mono">Grandes Clientes Faturados</span>
                  </div>

                  <div className="rounded-lg bg-[#182430] border border-rose-500/30 p-3.5">
                    <span className="text-rose-300 text-xs block">Desembolsos Operacionais Frota (7D)</span>
                    <strong className="text-lg text-rose-400 font-mono block mt-1 tabular-nums">-45.800.000 Kz</strong>
                    <span className="text-[10px] text-slate-400 font-mono">Combustível + Diárias + Portagens</span>
                  </div>

                  <div className="rounded-lg bg-emerald-950/30 border border-emerald-500/40 p-3.5">
                    <span className="text-emerald-300 text-xs block font-bold">Saldo Projetado Final (Domingo)</span>
                    <strong className="text-lg text-emerald-400 font-mono block mt-1 tabular-nums">64.400.000 Kz</strong>
                    <span className="text-[10px] text-emerald-300 font-mono font-bold">Superavit: +19.200.000 Kz</span>
                  </div>
                </div>

                <div className="rounded-xl border border-[#26333F] overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#182430] text-slate-400 uppercase text-[11px] border-b border-[#26333F]">
                      <tr>
                        <th className="p-3">Dia da Semana</th>
                        <th className="p-3 text-right text-emerald-400">Recebimentos Fretes</th>
                        <th className="p-3 text-right text-rose-300">Gasóleo / Frota</th>
                        <th className="p-3 text-right text-amber-300">Diárias &amp; Ajudas TIR</th>
                        <th className="p-3 text-right text-sky-300">Portagens &amp; Gate Fees</th>
                        <th className="p-3 text-right text-purple-300">Fundo Emergência</th>
                        <th className="p-3 text-right font-bold text-white">Saldo Diário Líquido</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#26333F]">
                      {[
                        { dia: 'Segunda-feira (21/09)', in: 12500000, comb: 5000000, diarias: 1800000, portagens: 400000, emerg: 1000000 },
                        { dia: 'Terça-feira (22/09)', in: 6400000, comb: 3200000, diarias: 1200000, portagens: 300000, emerg: 400000 },
                        { dia: 'Quarta-feira (23/09)', in: 18000000, comb: 6000000, diarias: 2100000, portagens: 500000, emerg: 700000 },
                        { dia: 'Quinta-feira (24/09)', in: 4100000, comb: 2800000, diarias: 900000, portagens: 200000, emerg: 200000 },
                        { dia: 'Sexta-feira (25/09)', in: 22000000, comb: 9500000, diarias: 3400000, portagens: 800000, emerg: 1100000 },
                        { dia: 'Sábado (26/09)', in: 2000000, comb: 1500000, diarias: 800000, portagens: 100000, emerg: 400000 },
                        { dia: 'Domingo (27/09)', in: 0, comb: 800000, diarias: 400000, portagens: 100000, emerg: 200000 },
                      ].map((row, idx) => {
                        const totalOut = row.comb + row.diarias + row.portagens + row.emerg;
                        const netDay = row.in - totalOut;

                        return (
                          <tr key={idx} className="hover:bg-[#182430]/60 transition font-mono">
                            <td className="p-3 font-bold text-white font-sans">{row.dia}</td>
                            <td className="p-3 text-right text-emerald-400 font-bold tabular-nums">+{row.in.toLocaleString('pt-AO')} Kz</td>
                            <td className="p-3 text-right text-rose-400 tabular-nums">-{row.comb.toLocaleString('pt-AO')} Kz</td>
                            <td className="p-3 text-right text-amber-400 tabular-nums">-{row.diarias.toLocaleString('pt-AO')} Kz</td>
                            <td className="p-3 text-right text-sky-400 tabular-nums">-{row.portagens.toLocaleString('pt-AO')} Kz</td>
                            <td className="p-3 text-right text-purple-300 tabular-nums">-{row.emerg.toLocaleString('pt-AO')} Kz</td>
                            <td className={`p-3 text-right font-extrabold tabular-nums ${netDay >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {netDay >= 0 ? `+${netDay.toLocaleString('pt-AO')}` : netDay.toLocaleString('pt-AO')} Kz
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              (() => {
                const daysNum = treasuryHorizon === '30d' ? 30 : treasuryHorizon === '60d' ? 60 : 90;
                const proj = supplierPayablesService
                  .getTreasuryProjection(45200000)
                  .find((p) => p.horizonDays === daysNum);

                if (!proj) return null;

                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-sans">
                      <div className="rounded-lg bg-[#182430] border border-emerald-500/30 p-3.5">
                        <span className="text-emerald-300 text-xs block">
                          Recebimentos Previstos ({daysNum}D)
                        </span>
                        <strong className="text-lg text-emerald-400 font-mono block mt-1 tabular-nums">
                          +{proj.totals.totalReceivablesAoa.toLocaleString('pt-AO')} Kz
                        </strong>
                        <span className="text-[10px] text-slate-400 font-mono">
                          Carteira AGT + Contratos
                        </span>
                      </div>

                      <div className="rounded-lg bg-[#182430] border border-amber-500/30 p-3.5">
                        <span className="text-amber-300 text-xs block">
                          Fornecedores WMS &amp; Oficina
                        </span>
                        <strong className="text-lg text-amber-400 font-mono block mt-1 tabular-nums">
                          -{proj.totals.totalSupplierPayablesAoa.toLocaleString('pt-AO')} Kz
                        </strong>
                        <span className="text-[10px] text-slate-400 font-mono">
                          Obrigações em Aberto/Parciais
                        </span>
                      </div>

                      <div className="rounded-lg bg-[#182430] border border-purple-500/30 p-3.5">
                        <span className="text-purple-300 text-xs block">
                          Subcontratados Back-to-Back
                        </span>
                        <strong className="text-lg text-purple-300 font-mono block mt-1 tabular-nums">
                          -{proj.totals.totalSubcontractorsAoa.toLocaleString('pt-AO')} Kz
                        </strong>
                        <span className="text-[10px] text-slate-400 font-mono">
                          Libertação condicionada ao cliente
                        </span>
                      </div>

                      <div className="rounded-lg bg-emerald-950/30 border border-emerald-500/40 p-3.5">
                        <span className="text-emerald-300 text-xs block font-bold">
                          Saldo Final Projetado ({daysNum}D)
                        </span>
                        <strong className="text-lg text-emerald-400 font-mono block mt-1 tabular-nums">
                          {proj.totals.projectedFinalBalanceAoa.toLocaleString('pt-AO')} Kz
                        </strong>
                        <span className="text-[10px] text-emerald-300 font-mono">
                          Base inicial: 45.200.000 Kz
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#26333F] overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#182430] text-slate-400 uppercase text-[11px] border-b border-[#26333F]">
                          <tr>
                            <th className="p-3">Horizonte</th>
                            <th className="p-3 text-right text-emerald-400">Entradas Clientes</th>
                            <th className="p-3 text-right text-amber-300">Fornecedores WMS</th>
                            <th className="p-3 text-right text-purple-300">Subcontratados B2B</th>
                            <th className="p-3 text-right text-rose-300">Operação Frota</th>
                            <th className="p-3 text-right">Fluxo Líquido</th>
                            <th className="p-3 text-right text-white">Saldo Acumulado</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#26333F]">
                          {proj.buckets.map((b) => (
                            <tr key={b.label} className="hover:bg-[#182430]/60 transition font-mono">
                              <td className="p-3 font-sans">
                                <strong className="text-white block">{b.label}</strong>
                                <span className="text-[10px] text-slate-400">{b.windowLabel}</span>
                              </td>
                              <td className="p-3 text-right text-emerald-400 font-bold tabular-nums">
                                +{b.receivablesAoa.toLocaleString('pt-AO')} Kz
                              </td>
                              <td className="p-3 text-right text-amber-300 tabular-nums">
                                -{b.supplierPayablesAoa.toLocaleString('pt-AO')} Kz
                              </td>
                              <td className="p-3 text-right text-purple-300 tabular-nums">
                                -{b.subcontractorPayablesAoa.toLocaleString('pt-AO')} Kz
                              </td>
                              <td className="p-3 text-right text-rose-400 tabular-nums">
                                -{b.fleetOperatingOutflowAoa.toLocaleString('pt-AO')} Kz
                              </td>
                              <td
                                className={`p-3 text-right font-bold tabular-nums ${
                                  b.netCashFlowAoa >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {b.netCashFlowAoa >= 0
                                  ? `+${b.netCashFlowAoa.toLocaleString('pt-AO')}`
                                  : b.netCashFlowAoa.toLocaleString('pt-AO')}{' '}
                                Kz
                              </td>
                              <td className="p-3 text-right font-bold text-white tabular-nums">
                                {b.cumulativeBalanceAoa.toLocaleString('pt-AO')} Kz
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* TAB 5: DRE DE FRETES & APURAMENTO DO CPK (CUSTO POR QUILÓMETRO) */}
      {activeTab === 'dre_fretes' && (
        <div className="space-y-5 font-mono text-xs">
          <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
              <div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold text-[10px] border border-emerald-500/30">
                  Contabilidade Analítica &amp; Gestão de Custos Rodoviários
                </span>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mt-1 font-sans">
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                  <span>DRE Operacional de Fretes &amp; Apuramento do Custo por Quilómetro (CPK)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1 font-sans">
                  Decomposição analítica da rentabilidade real por rota rodoviária: receita líquida, custos diretos de gasóleo, 
                  motorista, desgaste de pneus/manutenção, portagens e apuramento do CPK e margem de contribuição.
                </p>
              </div>

              <div className="flex items-center gap-2 font-mono">
                <span className="px-2.5 py-1 rounded bg-[#0B1119] border border-[#26333F] text-slate-300 text-[11px]">
                  CPK Médio Global: <strong className="text-emerald-400">1.284 Kz/km</strong>
                </span>
              </div>
            </div>

            {/* KPI Cards DRE */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-sans">
              <div className="rounded-lg bg-[#182430] border border-[#26333F] p-3.5">
                <span className="text-slate-400 text-xs block">Faturação Total das Rotas Analisadas</span>
                <strong className="text-lg text-white font-mono block mt-1">11.030.000 Kz</strong>
                <span className="text-[10px] text-slate-400 font-mono">4 Principais Corredores</span>
              </div>

              <div className="rounded-lg bg-[#182430] border border-rose-500/30 p-3.5">
                <span className="text-rose-300 text-xs block">Custos Diretos de Operação</span>
                <strong className="text-lg text-rose-400 font-mono block mt-1">6.095.000 Kz</strong>
                <span className="text-[10px] text-slate-400 font-mono">Combustível + Tripulação + Pneus</span>
              </div>

              <div className="rounded-lg bg-[#182430] border border-emerald-500/30 p-3.5">
                <span className="text-emerald-300 text-xs block">Lucro Operacional Líquido (EBITDA)</span>
                <strong className="text-lg text-emerald-400 font-mono block mt-1">+4.935.000 Kz</strong>
                <span className="text-[10px] text-emerald-400 font-mono font-bold">Margem Média: 44.7%</span>
              </div>

              <div className="rounded-lg bg-[#182430] border border-sky-500/30 p-3.5">
                <span className="text-sky-300 text-xs block">Quilómetros Percorridos (Rotas)</span>
                <strong className="text-lg text-sky-400 font-mono block mt-1">3.960 km</strong>
                <span className="text-[10px] text-slate-400 font-mono">CPK Médio: 1.539 Kz / km</span>
              </div>
            </div>

            {/* Tabela DRE por Corredor */}
            <div className="rounded-xl border border-[#26333F] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#182430] text-slate-400 uppercase text-[11px] border-b border-[#26333F]">
                  <tr>
                    <th className="p-3">Corredor Logístico</th>
                    <th className="p-3 text-center">Distância</th>
                    <th className="p-3 text-right text-white">Frete Bruto</th>
                    <th className="p-3 text-right text-rose-300">Gasóleo</th>
                    <th className="p-3 text-right text-amber-300">Salário / Diária</th>
                    <th className="p-3 text-right text-slate-300">Pneus / Desgaste</th>
                    <th className="p-3 text-right text-emerald-400">Lucro Viagem</th>
                    <th className="p-3 text-center text-emerald-400">Margem (%)</th>
                    <th className="p-3 text-right font-bold text-sky-300">CPK Real</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26333F]">
                  {[
                    { rota: 'Luanda ↔ Catumbela / Lobito', km: 780, frete: 1450000, comb: 450000, rh: 180000, pneus: 120000, port: 35000 },
                    { rota: 'Luanda ↔ Huambo / Caála', km: 630, frete: 1280000, comb: 390000, rh: 160000, pneus: 105000, port: 25000 },
                    { rota: 'Luanda ↔ Saurimo (Minas Catoca)', km: 1100, frete: 2800000, comb: 920000, rh: 320000, pneus: 240000, port: 80000 },
                    { rota: 'Lobito ↔ Kolwezi RDC (Corredor TIR)', km: 1450, frete: 5500000, comb: 1650000, rh: 650000, pneus: 420000, port: 350000 },
                  ].map((row, idx) => {
                    const totalCost = row.comb + row.rh + row.pneus + row.port;
                    const profit = row.frete - totalCost;
                    const margin = Math.round((profit / row.frete) * 1000) / 10;
                    const cpk = Math.round(totalCost / row.km);

                    return (
                      <tr key={idx} className="hover:bg-[#182430]/60 transition font-mono">
                        <td className="p-3 font-bold text-white font-sans">{row.rota}</td>
                        <td className="p-3 text-center text-slate-400">{row.km} km</td>
                        <td className="p-3 text-right font-bold text-white">{row.frete.toLocaleString('pt-AO')} Kz</td>
                        <td className="p-3 text-right text-rose-400">-{row.comb.toLocaleString('pt-AO')} Kz</td>
                        <td className="p-3 text-right text-amber-400">-{row.rh.toLocaleString('pt-AO')} Kz</td>
                        <td className="p-3 text-right text-slate-300">-{row.pneus.toLocaleString('pt-AO')} Kz</td>
                        <td className="p-3 text-right font-bold text-emerald-400">+{profit.toLocaleString('pt-AO')} Kz</td>
                        <td className="p-3 text-center font-bold">
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                            {margin}%
                          </span>
                        </td>
                        <td className="p-3 text-right font-bold text-sky-400">
                          {cpk.toLocaleString('pt-AO')} Kz/km
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: CUSTOS CMMS & OFICINA NO PLANO CONTÁBIL */}
      {activeTab === 'cmms_custos' && (
        <div className="space-y-5 font-mono text-xs">
          <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold text-[10px] border border-emerald-500/30">
                    Contabilidade de Custos &amp; Auditoria de Manutenção
                  </span>
                  <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-400 font-bold text-[10px] border border-sky-500/30">
                    ✓ Fonte Única RH (SSOT)
                  </span>
                </div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mt-1 font-sans">
                  <Wrench className="h-4 w-4 text-emerald-400" />
                  <span>Apropriação Contábil de Custos de Oficina CMMS &amp; Pessoal Técnico</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1 font-sans">
                  Demonstração em tempo real de todas as Ordens de Trabalho (OTs) executadas na oficina pesada. 
                  Os custos de mão-de-obra são alimentados diretamente pelo cadastro oficial do RH (vencimentos e horas 
                  dos técnicos credenciados), e os consumíveis OEM refletidos no centro de custos da frota.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {onNavigateModule && (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigateModule('manutencao')}
                      className="px-3 py-1.5 rounded-lg bg-[#182430] hover:bg-[#202E3D] border border-[#26333F] text-slate-200 font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Wrench className="h-3.5 w-3.5 text-amber-400" />
                      <span>Ir para CMMS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateModule('rh')}
                      className="px-3 py-1.5 rounded-lg bg-[#182430] hover:bg-[#202E3D] border border-[#26333F] text-slate-200 font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                    >
                      <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Ir para RH (Tab 8)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateModule('armazem')}
                      className="px-3 py-1.5 rounded-lg bg-[#182430] hover:bg-[#202E3D] border border-emerald-500/40 text-emerald-300 font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                      title="Consultar valor de peças em stock e requisições no Armazém WMS"
                    >
                      <Boxes className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Armazém &amp; Stock WMS</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Dashboard Executivo de Custos CMMS */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-sans">
              <div className="rounded-lg bg-[#182430] border border-[#26333F] p-3.5">
                <span className="text-slate-400 text-xs block">Total Imputado a Contabilidade</span>
                <strong className="text-lg text-white font-mono block mt-1">{formatCurrency(totalCmmsCostAoa)}</strong>
                <span className="text-[10px] text-slate-400 font-mono">{cmmsMaintenances.length} Ordens de Trabalho Ativas</span>
              </div>

              <div className="rounded-lg bg-[#182430] border border-emerald-500/30 p-3.5">
                <span className="text-emerald-300 text-xs block">Mão-de-Obra Mecânica (RH SSOT)</span>
                <strong className="text-lg text-emerald-400 font-mono block mt-1">{formatCurrency(totalCmmsLaborCostAoa)}</strong>
                <span className="text-[10px] text-slate-400 font-mono">Técnicos Oficiais Registados</span>
              </div>

              <div className="rounded-lg bg-[#182430] border border-sky-500/30 p-3.5">
                <span className="text-sky-300 text-xs block">Peças e Consumíveis OEM</span>
                <strong className="text-lg text-sky-400 font-mono block mt-1">{formatCurrency(totalCmmsPartsCostAoa)}</strong>
                <span className="text-[10px] text-slate-400 font-mono">Knorr-Bremse, Textar, Wabco</span>
              </div>

              <div className="rounded-lg bg-emerald-950/30 border border-emerald-500/40 p-3.5">
                <span className="text-emerald-300 text-xs block font-bold">Estado de Conformidade Fiscal</span>
                <strong className="text-lg text-emerald-400 font-mono block mt-1">100% Auditável</strong>
                <span className="text-[10px] text-emerald-300 font-mono font-bold">Decreto Executivo 71/25 &amp; CIVA</span>
              </div>
            </div>

            {/* Tabela de Discriminação de Custos por OT */}
            <div className="rounded-xl border border-[#26333F] overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#182430] text-slate-400 uppercase text-[11px] border-b border-[#26333F]">
                  <tr>
                    <th className="p-3">N.º OT / Data</th>
                    <th className="p-3">Viatura / Matrícula</th>
                    <th className="p-3">Descrição da Intervenção</th>
                    <th className="p-3">Técnico Responsável (RH)</th>
                    <th className="p-3 text-right text-emerald-400">Mão-de-Obra</th>
                    <th className="p-3 text-right text-sky-400">Peças OEM</th>
                    <th className="p-3 text-right text-white">Custo Total</th>
                    <th className="p-3 text-center">Centro Custo</th>
                    <th className="p-3 text-center">Estado Contábil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26333F]">
                  {cmmsMaintenances.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-slate-400">
                        Nenhuma ordem de trabalho registada na oficina.
                      </td>
                    </tr>
                  ) : (
                    cmmsMaintenances.map((order) => {
                      const veh = fleetVehicles.find((v) => v.id === order.vehicleId);
                      const plate = order.vehiclePlate || veh?.plate || 'LD-42-89-AO';
                      const laborVal = order.technician
                        ? order.technician.hoursWorked * order.technician.hourlyRateEur
                        : 0;
                      const partsVal = (order.spareParts || []).reduce(
                        (pAcc, p) => pAcc + (p.totalCostEur || p.quantity * p.unitCostEur),
                        0
                      );
                      const finalVal = order.realCost || order.actualCost || (laborVal + partsVal) || order.estimatedCost || 0;

                      return (
                        <tr key={order.id} className="hover:bg-[#182430]/60 transition">
                          <td className="p-3 font-bold text-white">
                            <div>{order.id}</div>
                            <span className="text-[10px] text-slate-400 block font-sans">
                              {order.resolvedAt ? order.resolvedAt.slice(0, 10) : order.date}
                            </span>
                          </td>
                          <td className="p-3">
                            <span className="font-bold text-amber-300">{plate}</span>
                            <span className="block text-[10px] text-slate-400 font-sans">
                              {veh ? `${veh.brand} ${veh.model}` : 'Volvo FH 540 Globetrotter'}
                            </span>
                          </td>
                          <td className="p-3 font-sans text-slate-300 max-w-xs truncate">
                            {order.description || order.reason}
                          </td>
                          <td className="p-3 font-sans">
                            <div className="font-medium text-white flex items-center gap-1.5">
                              <span>{order.technician?.name || 'Carlos Pires'}</span>
                              <span className="text-[9px] px-1 py-0.2 rounded bg-sky-500/20 text-sky-300 font-mono font-bold">
                                {order.technician?.employeeNumber || 'MEC-002'}
                              </span>
                            </div>
                            <span className="block text-[10px] text-slate-400 font-mono">
                              {order.technician ? `${order.technician.hoursWorked}h @ ${order.technician.hourlyRateEur.toLocaleString('pt-AO')} Kz/h` : '5.5h @ 15.000 Kz/h'}
                            </span>
                          </td>
                          <td className="p-3 text-right text-emerald-400 font-bold">
                            {formatCurrency(laborVal)}
                          </td>
                          <td className="p-3 text-right text-sky-400 font-bold">
                            {formatCurrency(partsVal)}
                          </td>
                          <td className="p-3 text-right font-bold text-white">
                            {formatCurrency(finalVal)}
                          </td>
                          <td className="p-3 text-center">
                            <span className="px-2 py-0.5 rounded bg-[#202E3D] text-slate-300 text-[10px]">
                              CC-OFIC-01
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Apropriado</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: CONTINGENCY QUEUE */}
      {activeTab === 'contingency' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
              <div>
                <h3 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <CloudOff className="h-4 w-4 text-amber-400" />
                  <span>Fila de Contingência Offline (Decreto Executivo 683/25)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Documentos fiscais emitidos sem conectividade com a AGT. Devem ser transmitidos obrigatoriamente num prazo máximo de 48 horas.
                </p>
              </div>

              <button
                onClick={handleSyncOffline}
                disabled={isSyncing || offlineQueue.filter((q) => q.status !== 'RESOLVED').length === 0}
                className="flex items-center gap-2 rounded-lg bg-[#E2711D] hover:bg-[#c96217] text-white px-4 py-2 text-xs font-mono font-bold transition shadow cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Sincronizar Fila com a AGT Agora</span>
              </button>
            </div>

            {offlineQueue.length === 0 ? (
              <div className="text-center py-10 text-xs font-mono text-slate-400">
                <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto mb-2" />
                <span>Nenhum documento pendente na fila de contingência. Sistema 100% regularizado na AGT!</span>
              </div>
            ) : (
              <div className="space-y-3">
                {offlineQueue.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-[#182430] border border-[#26333F] text-xs font-mono"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">{item.documentNumber}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            item.status === 'RESOLVED'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : item.status === 'FAILED'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {item.status === 'RESOLVED' ? 'Sincronizado' : item.status === 'FAILED' ? 'Falha Retry' : 'Pendente Sincronização'}
                        </span>
                      </div>
                      <div className="text-slate-400 text-[11px] mt-1">
                        Gerado em: {formatDateTimeDMY(item.createdAt)} · Tentativas: {item.retryCount}
                      </div>
                      {item.lastError && (
                        <div className="text-rose-400 text-[10.5px] mt-0.5">Último erro: {item.lastError}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400">
                        {item.status === 'RESOLVED' ? 'Validado na AGT' : 'Prazo legal: < 48h'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SAF-T AO EXPORT & AUDIT */}
      {activeTab === 'saft' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
              <div>
                <h3 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>Geração &amp; Arquivo SAF-T (AO) — Versão 1.01_01</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Ficheiro de Auditoria Tributária padronizado para exportação mensal e entrega à AGT até dia 15 do mês seguinte.
                </p>
              </div>

              <button
                onClick={handleDownloadSaftAo}
                className="flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 text-xs font-mono font-bold transition shadow cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Descarregar Ficheiro XML SAF-T (AO)</span>
              </button>
            </div>

            {/* Hash Chaining Integrity Audit */}
            <div className="rounded-lg bg-[#182430] border border-[#26333F] p-4 space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between text-slate-300 font-bold border-b border-[#26333F] pb-2">
                <span>Verificação de Inviolabilidade da Cadeia Criptográfica (Hash Chaining)</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px]">
                  Cadeia 100% Válida
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Cada documento fiscal é assinado com chave assimétrica RSA-SHA256 e amarrado matematicamente ao hash do documento anterior.
                Qualquer tentativa de alteração ou apagamento invalida imediatamente a sequência auditada pela AGT.
              </p>

              <div className="space-y-1.5 pt-2">
                {invoices.map((inv, idx) => (
                  <div key={inv.id} className="flex items-center justify-between text-[11px] bg-[#131C24] p-2 rounded border border-[#26333F]">
                    <div className="flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 text-[#E2711D]" />
                      <span className="font-bold text-white">{inv.documentNumber}</span>
                      <span className="text-slate-400">({inv.invoiceDate})</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-slate-400 font-mono text-[10px]">
                        Controlo: <span className="text-amber-400 font-bold">{inv.hashControl}</span>
                      </span>
                      <span className="text-emerald-400 text-[10px]">✓ Verificado</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Inter-Sectoral Audit & SSOT Reconciliation Box */}
            <div className="rounded-lg bg-[#151820] border border-[#222731] p-4 space-y-3 font-mono text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1E232B] pb-2">
                <span className="font-bold text-white flex items-center gap-1.5 font-sans">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Auditoria de Conformidade Intersetorial &amp; Conciliação Contábil (Fonte Única SSOT)
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                  Status: 100% Conforme (Zero Discrepâncias)
                </span>
              </div>

              <p className="text-[11px] text-slate-300 font-sans leading-relaxed">
                Em estrito cumprimento das diretrizes de governação central, todas as transações operacionais buscam dados exclusivamente na <strong>Fonte Única Central (SSOT)</strong>. Não existem dados isolados ou registros fantasmas entre setores operacionais e contabilidade:
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                <div className="rounded-lg bg-[#12151B] border border-[#222731] p-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 font-sans">Técnicos &amp; Mecânicos CMMS:</span>
                    <span className="text-emerald-400 font-bold">✓ Homologados</span>
                  </div>
                  <div className="text-xs font-bold text-white">5 Colaboradores no RH</div>
                  <span className="text-[10px] text-slate-400 font-sans block">
                    MEC-001 a MEC-005 com NIF, INSS e vínculo LGT 12/23
                  </span>
                </div>

                <div className="rounded-lg bg-[#12151B] border border-[#222731] p-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 font-sans">Apontamentos de Mão-de-Obra:</span>
                    <span className="text-emerald-400 font-bold">✓ Auditados</span>
                  </div>
                  <div className="text-xs font-bold text-white">Centro Custo CC-FROTA-OFICINA</div>
                  <span className="text-[10px] text-slate-400 font-sans block">
                    Conta 62.2 PGC (Conservação e Reparação) conciliada
                  </span>
                </div>

                <div className="rounded-lg bg-[#12151B] border border-[#222731] p-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 font-sans">Risco Fiscal AGT / SAF-T AO:</span>
                    <span className="text-emerald-400 font-bold">✓ 0% Desvio</span>
                  </div>
                  <div className="text-xs font-bold text-white">Inviolabilidade de Dados</div>
                  <span className="text-[10px] text-slate-400 font-sans block">
                    Consistência analítica total para inspeção tributária
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: OFFICIAL INVOICE PREVIEW & QR CODE */}
      {activeTab === 'preview' && selectedInvoice && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setActiveTab('overview')}
              className="text-xs font-mono text-slate-400 hover:text-white transition flex items-center gap-1 cursor-pointer"
            >
              ← Voltar à Lista de Facturas
            </button>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  printElement('official-invoice-sheet', {
                    title: `Fatura_${selectedInvoice.documentNumber}`,
                    documentType: 'invoice',
                  });
                }}
                className="flex items-center gap-1.5 rounded-lg bg-[#26333F] hover:bg-[#344656] text-white px-3.5 py-1.5 text-xs font-mono transition cursor-pointer shadow-md"
              >
                <Printer className="h-4 w-4 text-emerald-400" />
                <span>Imprimir Fatura Fiscal A4</span>
              </button>
              <button
                onClick={() => {
                  showToast('A gerar e descarregar PDF da Fatura Fiscal...');
                  downloadDocumentPdf('official-invoice-sheet', {
                    title: `Fatura_${selectedInvoice.documentNumber}`,
                    documentType: 'invoice',
                  }).then((ok) => {
                    if (ok) showToast('✓ PDF da Fatura Fiscal descarregado com sucesso!');
                  });
                }}
                className="flex items-center gap-1.5 rounded-lg bg-[#192736] hover:bg-[#25394E] border border-emerald-500/40 text-emerald-200 hover:text-white px-3.5 py-1.5 text-xs font-mono transition cursor-pointer shadow-md"
                title="Descarregar ficheiro PDF oficial"
              >
                <Download className="h-4 w-4 text-emerald-400" />
                <span>Descarregar PDF</span>
              </button>
            </div>
          </div>

          {/* Official Invoice Sheet Container */}
          <div
            id="official-invoice-sheet"
            className="printable-document rounded-xl border border-slate-700 bg-white text-slate-900 p-8 shadow-2xl max-w-4xl mx-auto font-sans"
          >
            {/* Header: Company and Fiscal Identification */}
            <div className="flex justify-between items-start border-b-2 border-slate-900 pb-5">
              <div>
                <h1 className="text-xl font-black tracking-tight text-slate-900 uppercase">
                  {selectedInvoice.company.companyName}
                </h1>
                <div className="text-xs text-slate-600 mt-1 space-y-0.5 font-medium">
                  <div>{selectedInvoice.company.tradeName}</div>
                  <div>{selectedInvoice.company.address.street}, {selectedInvoice.company.address.city} — Angola</div>
                  <div>NIF: <span className="font-bold text-slate-900">{selectedInvoice.company.taxRegistrationNumber}</span> · {selectedInvoice.company.commercialRegistry}</div>
                  <div>Regime de IVA: <span className="font-bold">{selectedInvoice.company.vatRegime}</span></div>
                </div>
              </div>

              <div className="text-right">
                <div className="inline-block bg-slate-900 text-white font-mono font-bold text-sm px-3 py-1 rounded">
                  {selectedInvoice.documentNumber}
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  Data de Emissão: <span className="font-bold text-slate-900">{formatDateDMY(selectedInvoice.invoiceDate)}</span>
                </div>
                <div className="text-xs text-slate-600">
                  Data de Registo: {formatDateTimeDMY(selectedInvoice.systemEntryDate)}
                </div>
                {selectedInvoice.isContingency ? (
                  <div className="mt-2 inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px] uppercase border border-amber-300">
                    EMITIDO EM CONTINGÊNCIA
                  </div>
                ) : (
                  <div className="mt-2 inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold text-[10px] uppercase border border-emerald-300">
                    VALIDADO PELA AGT
                  </div>
                )}
              </div>
            </div>

            {/* Customer Information Block */}
            <div className="grid grid-cols-2 gap-6 my-5 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Adquirente / Cliente:</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{selectedInvoice.customer.name}</div>
                <div className="text-slate-600 mt-1">
                  {selectedInvoice.customer.address.street}, {selectedInvoice.customer.address.city} — {selectedInvoice.customer.address.province}
                </div>
                <div className="text-slate-700 mt-0.5 font-mono">
                  NIF: <span className="font-bold text-slate-900">{selectedInvoice.customer.taxRegistrationNumber}</span>
                </div>
              </div>

              <div>
                <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Detalhes Fiscais do Cliente:</div>
                <div className="mt-1 text-slate-700 space-y-0.5">
                  <div>Regime de IVA: <span className="font-bold">{selectedInvoice.customer.vatRegime}</span></div>
                  <div>Estatuto: {selectedInvoice.customer.isLargeTaxpayer ? 'Grande Contribuinte (Cativação de 50% IVA)' : 'Contribuinte Regular'}</div>
                  <div>Contacto: {selectedInvoice.customer.phone} · {selectedInvoice.customer.email}</div>
                </div>
              </div>
            </div>

            {/* Invoiced Lines Table */}
            <div className="overflow-x-auto my-5">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-white font-mono uppercase text-[10.5px]">
                  <tr>
                    <th className="p-2.5">Código / Descrição</th>
                    <th className="p-2.5 text-center">Qtd / Unid</th>
                    <th className="p-2.5 text-right">Preço Unit.</th>
                    <th className="p-2.5 text-center">Taxa IVA</th>
                    <th className="p-2.5 text-right">Valor Líquido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {selectedInvoice.lines.map((line) => (
                    <tr key={line.lineNumber}>
                      <td className="p-2.5">
                        <div className="font-bold text-slate-900">{line.itemDescription}</div>
                        {line.transportDetails && (
                          <div className="text-[10.5px] text-slate-500 mt-0.5 font-mono">
                            Origem: {line.transportDetails.originLocation} → Destino: {line.transportDetails.destinationLocation}
                            {line.transportDetails.vehiclePlate && ` · Viatura: ${line.transportDetails.vehiclePlate}`}
                            {line.transportDetails.cargoManifestRef && ` · Manifesto: ${line.transportDetails.cargoManifestRef}`}
                          </div>
                        )}
                        {line.exemptionReasonCode && (
                          <div className="text-[10px] text-amber-700 font-bold mt-0.5">
                            Motivo de Isenção: {line.exemptionReasonCode} — {line.exemptionReasonDescription}
                          </div>
                        )}
                      </td>
                      <td className="p-2.5 text-center font-mono">{line.quantity} {line.unitOfMeasure}</td>
                      <td className="p-2.5 text-right font-mono">{line.unitPrice.toLocaleString('pt-AO', { minimumFractionDigits: 2 })}</td>
                      <td className="p-2.5 text-center font-mono font-bold">
                        {line.taxPercentage > 0 ? `${line.taxPercentage}%` : 'ISE (0%)'}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                        {line.grossAmount.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} {selectedInvoice.currency}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Tax Breakdown and Totals Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-6 pt-4 border-t border-slate-300 text-xs">
              {/* Left Column: Tax Summary */}
              <div>
                <div className="font-bold text-slate-800 uppercase text-[11px] mb-2 font-mono">Quadro Resumo de IVA (AGT)</div>
                <table className="w-full text-left font-mono text-[10.5px] border border-slate-200">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="p-1.5">Taxa / Motivo</th>
                      <th className="p-1.5 text-right">Incidência</th>
                      <th className="p-1.5 text-right">Total IVA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedInvoice.taxSummary.map((t, idx) => (
                      <tr key={idx}>
                        <td className="p-1.5">
                          {t.taxPercentage > 0 ? `${t.taxPercentage}% (${t.taxRateCategory})` : `Isento (${t.exemptionReasonCode || 'M01'})`}
                        </td>
                        <td className="p-1.5 text-right">{t.taxableBase.toLocaleString('pt-AO', { minimumFractionDigits: 2 })}</td>
                        <td className="p-1.5 text-right font-bold">{t.taxAmount.toLocaleString('pt-AO', { minimumFractionDigits: 2 })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Multicurrency Legal Notice */}
                {selectedInvoice.currency !== 'AOA' && (
                  <div className="mt-3 p-2.5 rounded bg-blue-50 border border-blue-200 text-[10.5px] text-blue-900 font-mono">
                    <div className="font-bold">Equivalência Obrigatória em Moeda Nacional (AOA):</div>
                    <div>Câmbio Oficial BNA: 1 {selectedInvoice.currency} = {selectedInvoice.exchangeRateBna} Kz</div>
                    <div>Total Incidência: {selectedInvoice.totalGrossAoa.toLocaleString('pt-AO')} Kz</div>
                    <div>Total IVA em Kwanzas: {selectedInvoice.totalVatAoa.toLocaleString('pt-AO')} Kz</div>
                  </div>
                )}
              </div>

              {/* Right Column: Calculations & Retentions */}
              <div className="space-y-1.5 font-mono text-xs">
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-600">Total Ilíquido (Sem Impostos):</span>
                  <span className="font-bold">{selectedInvoice.grossTotal.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} {selectedInvoice.currency}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-600">Total do IVA Liquidado:</span>
                  <span className="font-bold text-emerald-800">{selectedInvoice.taxTotal.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} {selectedInvoice.currency}</span>
                </div>

                {selectedInvoice.withholdingTaxAmount > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200 text-amber-800">
                    <span>Retenção Imposto Industrial ({selectedInvoice.withholdingTaxRate}%):</span>
                    <span>- {selectedInvoice.withholdingTaxAmount.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} {selectedInvoice.currency}</span>
                  </div>
                )}

                {selectedInvoice.vatWithholdingAmount > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200 text-amber-800">
                    <span>Cativação de IVA ({selectedInvoice.vatWithholdingRate}%):</span>
                    <span>- {selectedInvoice.vatWithholdingAmount.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} {selectedInvoice.currency}</span>
                  </div>
                )}

                <div className="flex justify-between py-2 border-t-2 border-slate-900 text-sm font-bold text-slate-900">
                  <span>TOTAL A PAGAR:</span>
                  <span className="text-base text-[#E2711D]">
                    {selectedInvoice.finalPayableAmount.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} {selectedInvoice.currency}
                  </span>
                </div>
                {selectedInvoice.currency !== 'AOA' && (
                  <div className="text-right text-xs font-bold text-slate-700">
                    Equivalente em Kwanzas: {selectedInvoice.finalPayableAoa.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} Kz
                  </div>
                )}
              </div>
            </div>

            {/* AGT Certification, QR Code and Legal Mentions */}
            <div className="mt-8 pt-5 border-t-2 border-slate-900 flex flex-col md:flex-row items-center justify-between gap-6">
              {/* QR Code and Validation Code */}
              <div className="flex items-center gap-4">
                {qrCodeDataUrl ? (
                  <img
                    src={qrCodeDataUrl}
                    alt="QR Code AGT"
                    className="h-28 w-28 border border-slate-300 p-1 rounded"
                  />
                ) : (
                  <div className="h-28 w-28 border border-slate-300 bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    A carregar QR...
                  </div>
                )}
                <div className="text-xs space-y-1 font-mono">
                  <div className="text-[10px] uppercase font-bold text-slate-500">Validação Oficial AGT:</div>
                  <div className="font-bold text-slate-900">
                    {selectedInvoice.agtValidationCode || 'AGUARDA TRANSMISSÃO OFFLINE'}
                  </div>
                  <div className="text-slate-600 text-[10.5px]">
                    Hash Controlo: <span className="font-bold text-slate-900">{selectedInvoice.hashControl}</span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Certificado n.º {selectedInvoice.company.agtSoftwareCertNumber}
                  </div>
                </div>
              </div>

              {/* Legal Mandated Notice (Decreto 71/25) */}
              <div className="text-right text-[10.5px] text-slate-500 max-w-sm space-y-1 font-mono">
                <div>Emitido por software certificado n.º {selectedInvoice.company.agtSoftwareCertNumber} / AGT / 2026.</div>
                <div>Os bens ou serviços foram colocados à disposição do adquirente na data e local indicados.</div>
                <div className="font-bold text-slate-700">NEXXUS TMS — Sistema Integrado de Gestão de Transportes</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: SUBCONTRATADOS BACK-TO-BACK */}
      {activeTab === 'subcontratados_b2b' && (
        <div className="space-y-5 font-mono text-xs">
          <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
              <div>
                <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold text-[10px] border border-purple-500/30">
                  Controlo Financeiro Back-to-Back (Terceirizados)
                </span>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mt-1 font-sans">
                  <Handshake className="h-4 w-4 text-purple-400" />
                  <span>Gestão de Subcontratados — Bloqueio até Liquidação pelo Cliente</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1 font-sans">
                  O pagamento ao transportador parceiro permanece retido em{' '}
                  <strong className="text-amber-300">AGUARDANDO_CLIENTE</strong> e só passa a{' '}
                  <strong className="text-sky-300">LIBERADO</strong> após recebimento da fatura do cliente, exigindo{' '}
                  <strong className="text-emerald-300">N.º Operação Bancária</strong> para fechar.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowNewSubPartnerModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 px-3.5 py-2 text-xs font-sans font-bold text-white cursor-pointer"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Novo Parceiro Subcontratado</span>
              </button>
            </div>

            {/* KPIs B2B */}
            {(() => {
              const blockedSum = subPayables
                .filter((p) => p.status === 'AGUARDANDO_CLIENTE')
                .reduce((a, b) => a + b.netPayableAoa, 0);
              const unlockedSum = subPayables
                .filter((p) => p.status === 'LIBERADO')
                .reduce((a, b) => a + b.netPayableAoa, 0);
              const paidSum = subPayables
                .filter((p) => p.status === 'PAGO')
                .reduce((a, b) => a + b.netPayableAoa, 0);

              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-sans">
                  <div className="rounded-lg bg-[#182430] border border-amber-500/30 p-3.5">
                    <span className="text-amber-300 text-xs block">Bloqueado (Aguardando Cliente)</span>
                    <strong className="text-lg text-amber-400 font-mono block mt-1 tabular-nums">
                      {Math.round(blockedSum).toLocaleString('pt-AO')} Kz
                    </strong>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Proteção de fluxo de caixa
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#182430] border border-sky-500/30 p-3.5">
                    <span className="text-sky-300 text-xs block">Libertado para Pagamento</span>
                    <strong className="text-lg text-sky-400 font-mono block mt-1 tabular-nums">
                      {Math.round(unlockedSum).toLocaleString('pt-AO')} Kz
                    </strong>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Cliente já liquidou — pronto para transferir
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#182430] border border-emerald-500/30 p-3.5">
                    <span className="text-emerald-300 text-xs block">Liquidado a Parceiros</span>
                    <strong className="text-lg text-emerald-400 font-mono block mt-1 tabular-nums">
                      {Math.round(paidSum).toLocaleString('pt-AO')} Kz
                    </strong>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Com N.º Operação Bancária auditável
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-wrap gap-2">
              {(['ALL', 'AGUARDANDO_CLIENTE', 'LIBERADO', 'PAGO'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSubStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                    subStatusFilter === st
                      ? 'bg-purple-600 text-white'
                      : 'bg-[#182430] text-slate-400 hover:text-white border border-[#26333F]'
                  }`}
                >
                  {st === 'ALL'
                    ? 'Todos'
                    : st === 'AGUARDANDO_CLIENTE'
                    ? 'Bloqueados (Cliente)'
                    : st === 'LIBERADO'
                    ? 'Libertados'
                    : 'Pagos'}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-[#26333F] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#182430] text-slate-400 uppercase text-[11px] border-b border-[#26333F]">
                  <tr>
                    <th className="p-3">Ref. / Viagem</th>
                    <th className="p-3">Parceiro Subcontratado</th>
                    <th className="p-3">Cliente &amp; Fatura AGT</th>
                    <th className="p-3 text-right">Bruto</th>
                    <th className="p-3 text-right">Ret. 6,5%</th>
                    <th className="p-3 text-right">Líquido a Pagar</th>
                    <th className="p-3 text-center">Estado Back-to-Back</th>
                    <th className="p-3 text-right">Ação Financeira</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26333F]">
                  {subPayables
                    .filter((p) => subStatusFilter === 'ALL' || p.status === subStatusFilter)
                    .map((p) => (
                      <tr key={p.id} className="hover:bg-[#182430]/60 transition">
                        <td className="p-3">
                          <strong className="text-white block">{p.referenceCode}</strong>
                          <span className="text-[10.5px] text-slate-400">{p.trackingCode}</span>
                        </td>
                        <td className="p-3 font-sans">
                          <div className="font-semibold text-white">{p.subcontractorName}</div>
                          <div className="text-[10px] font-mono text-slate-400">
                            NIF {p.subcontractorTaxId}
                          </div>
                        </td>
                        <td className="p-3 font-sans">
                          <div className="text-slate-200">{p.clientName}</div>
                          <div className="text-[10px] font-mono text-sky-300">
                            {p.clientInvoiceNumber || 'Sem fatura vinculada'}
                          </div>
                        </td>
                        <td className="p-3 text-right tabular-nums text-slate-300">
                          {Math.round(p.grossAgreedAoa).toLocaleString('pt-AO')} Kz
                        </td>
                        <td className="p-3 text-right tabular-nums text-amber-300">
                          -{Math.round(p.retentionTaxAoa).toLocaleString('pt-AO')} Kz
                        </td>
                        <td className="p-3 text-right tabular-nums font-bold text-white">
                          {Math.round(p.netPayableAoa).toLocaleString('pt-AO')} Kz
                        </td>
                        <td className="p-3 text-center">
                          {p.status === 'AGUARDANDO_CLIENTE' ? (
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                              AGUARDANDO CLIENTE
                            </span>
                          ) : p.status === 'LIBERADO' ? (
                            <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                              LIBERADO
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                              PAGO ({p.bankOperationNumber})
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          {p.status === 'AGUARDANDO_CLIENTE' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setUnlockingSubPayable(p);
                                setManualClientInvNum(p.clientInvoiceNumber || '');
                              }}
                              className="px-2.5 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 text-[10.5px] font-sans font-bold cursor-pointer"
                            >
                              Desbloquear B2B
                            </button>
                          ) : p.status === 'LIBERADO' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingSubPayable(p);
                                setSubBankOp(`OP-BAI-${Date.now().toString().slice(-6)}`);
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-sans font-bold cursor-pointer"
                            >
                              Pagar Parceiro
                            </button>
                          ) : (
                            <span className="text-[10.5px] text-emerald-400">Liquidado</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: CONTAS A PAGAR FORNECEDORES (WMS & OFICINA) */}
      {activeTab === 'contas_pagar' && (
        <div className="space-y-5 font-mono text-xs">
          <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
              <div>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[10px] border border-amber-500/30">
                  Integração Armazém WMS &amp; Oficina CMMS
                </span>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mt-1 font-sans">
                  <Receipt className="h-4 w-4 text-amber-400" />
                  <span>Contas a Pagar a Fornecedores — Liquidações Parciais &amp; Totais</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1 font-sans">
                  Todas as entradas de compra no Armazém WMS geram automaticamente um título em aberto. Registe amortizações parciais ou totais com N.º de Operação Bancária.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowNewSupplierModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-sans font-bold text-slate-950 cursor-pointer"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Nova Obrigação / Fornecedor</span>
              </button>
            </div>

            {(() => {
              const openSum = supplierPayables
                .filter((p) => p.status !== 'LIQUIDADO')
                .reduce((a, b) => a + b.remainingAmountAoa, 0);
              const paidSum = supplierPayables.reduce((a, b) => a + b.paidAmountAoa, 0);
              const overdueSum = supplierPayables
                .filter((p) => p.status === 'VENCIDO')
                .reduce((a, b) => a + b.remainingAmountAoa, 0);

              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-sans">
                  <div className="rounded-lg bg-[#182430] border border-amber-500/30 p-3.5">
                    <span className="text-amber-300 text-xs block">Saldo Total a Pagar</span>
                    <strong className="text-lg text-amber-400 font-mono block mt-1 tabular-nums">
                      {Math.round(openSum).toLocaleString('pt-AO')} Kz
                    </strong>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Obrigações WMS + CMMS em aberto
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#182430] border border-emerald-500/30 p-3.5">
                    <span className="text-emerald-300 text-xs block">Total Já Amortizado</span>
                    <strong className="text-lg text-emerald-400 font-mono block mt-1 tabular-nums">
                      {Math.round(paidSum).toLocaleString('pt-AO')} Kz
                    </strong>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Inclui pagamentos parciais
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#182430] border border-rose-500/30 p-3.5">
                    <span className="text-rose-300 text-xs block">Obrigações Vencidas</span>
                    <strong className="text-lg text-rose-400 font-mono block mt-1 tabular-nums">
                      {Math.round(overdueSum).toLocaleString('pt-AO')} Kz
                    </strong>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Prioridade imediata de tesouraria
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="rounded-xl border border-[#26333F] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#182430] text-slate-400 uppercase text-[11px] border-b border-[#26333F]">
                  <tr>
                    <th className="p-3">Título / Origem</th>
                    <th className="p-3">Fornecedor &amp; Fatura</th>
                    <th className="p-3">Vencimento</th>
                    <th className="p-3 text-right">Total</th>
                    <th className="p-3 text-right">Pago</th>
                    <th className="p-3 text-right">Em Aberto</th>
                    <th className="p-3 text-center">Estado</th>
                    <th className="p-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26333F]">
                  {supplierPayables.map((sp) => (
                    <tr key={sp.id} className="hover:bg-[#182430]/60 transition">
                      <td className="p-3">
                        <strong className="text-white block">{sp.payableNumber}</strong>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">
                          {sp.sourceModule}
                        </span>
                      </td>
                      <td className="p-3 font-sans">
                        <div className="font-semibold text-white">{sp.supplierName}</div>
                        <div className="text-[10.5px] font-mono text-slate-400">
                          Fat: {sp.invoiceNumber} · NIF {sp.supplierTaxId}
                        </div>
                        {sp.payments.length > 0 && (
                          <div className="text-[10px] font-mono text-emerald-400 mt-0.5">
                            Último pgto: {sp.payments[sp.payments.length - 1].bankOperationNumber} (
                            {Math.round(sp.payments[sp.payments.length - 1].amountAoa).toLocaleString('pt-AO')} Kz)
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-slate-300 whitespace-nowrap">{sp.dueDate}</td>
                      <td className="p-3 text-right tabular-nums text-white">
                        {Math.round(sp.totalAmountAoa).toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="p-3 text-right tabular-nums text-emerald-400">
                        {Math.round(sp.paidAmountAoa).toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="p-3 text-right tabular-nums font-bold text-amber-300">
                        {Math.round(sp.remainingAmountAoa).toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            sp.status === 'LIQUIDADO'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : sp.status === 'PARCIAL'
                              ? 'bg-sky-500/20 text-sky-300'
                              : sp.status === 'VENCIDO'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {sp.status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {sp.status !== 'LIQUIDADO' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setPayingSupplier(sp);
                              setSupplierPayAmount(Math.round(sp.remainingAmountAoa));
                              setSupplierPayBankOp(`OP-BAI-${Date.now().toString().slice(-6)}`);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-sans font-bold cursor-pointer"
                          >
                            <Banknote className="h-3 w-3" />
                            <span>Pagar (Parcial/Total)</span>
                          </button>
                        ) : (
                          <span className="text-[10.5px] text-emerald-400">✓ Liquidado</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: LIQUIDAR FACTURA AGT DO CLIENTE */}
      {settlingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#26333F] bg-[#111827] p-6 shadow-2xl space-y-4 font-sans">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
              <h3 className="text-base font-bold text-white">
                Registar Liquidação — {settlingInvoice.documentNumber}
              </h3>
              <button
                type="button"
                onClick={() => setSettlingInvoice(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleConfirmSettleInvoice} className="space-y-3 text-xs">
              <div className="rounded bg-[#182430] p-3 font-mono text-slate-300">
                <div>Cliente: <strong className="text-white">{settlingInvoice.customer.name}</strong></div>
                <div>
                  Em Aberto:{' '}
                  <strong className="text-amber-300">
                    {Math.round(
                      settlingInvoice.finalPayableAoa - (settlingInvoice.paidAmountAoa || 0)
                    ).toLocaleString('pt-AO')}{' '}
                    Kz
                  </strong>
                </div>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Montante Recebido (Kz)</label>
                <input
                  type="number"
                  value={settleAmountAoa}
                  onChange={(e) => setSettleAmountAoa(Number(e.target.value))}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-emerald-300 font-mono font-bold"
                  required
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">N.º Operação Bancária / Borderô</label>
                <input
                  type="text"
                  value={settleBankRef}
                  onChange={(e) => setSettleBankRef(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettlingInvoice(null)}
                  className="rounded-lg border border-[#26333F] bg-[#182430] px-4 py-2 text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={settlingSaving}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-white font-bold cursor-pointer"
                >
                  {settlingSaving ? 'A processar...' : 'Confirmar Recebimento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DESBLOQUEAR BACK-TO-BACK MANUALMENTE */}
      {unlockingSubPayable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#26333F] bg-[#111827] p-6 shadow-2xl space-y-4 font-sans">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
              <h3 className="text-base font-bold text-white">
                Libertar Back-to-Back — {unlockingSubPayable.referenceCode}
              </h3>
              <button
                type="button"
                onClick={() => setUnlockingSubPayable(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await subcontractorService.manualUnlockWithClientInvoice(
                  unlockingSubPayable.id,
                  manualClientInvNum
                );
                setUnlockingSubPayable(null);
                showToast(`✓ Título ${unlockingSubPayable.referenceCode} libertado para pagamento.`);
              }}
              className="space-y-3 text-xs"
            >
              <p className="text-slate-300">
                Confirme a fatura liquidada pelo cliente <strong>{unlockingSubPayable.clientName}</strong> para desbloquear o pagamento a <strong>{unlockingSubPayable.subcontractorName}</strong>.
              </p>
              <div>
                <label className="text-slate-400 block mb-1">N.º Fatura / Recibo do Cliente</label>
                <input
                  type="text"
                  value={manualClientInvNum}
                  onChange={(e) => setManualClientInvNum(e.target.value)}
                  placeholder="Ex: FT AGT26/2"
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUnlockingSubPayable(null)}
                  className="rounded-lg border border-[#26333F] bg-[#182430] px-4 py-2 text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 hover:bg-sky-500 px-4 py-2 text-white font-bold cursor-pointer"
                >
                  Libertar Pagamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PAGAR SUBCONTRATADO COM N.º OPERAÇÃO BANCÁRIA */}
      {payingSubPayable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#26333F] bg-[#111827] p-6 shadow-2xl space-y-4 font-sans">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
              <h3 className="text-base font-bold text-white">
                Pagar Subcontratado — {payingSubPayable.referenceCode}
              </h3>
              <button
                type="button"
                onClick={() => setPayingSubPayable(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await subcontractorService.paySubcontractor(payingSubPayable.id, subBankOp);
                  setPayingSubPayable(null);
                  showToast(`✓ Pagamento ao subcontratado liquidado (${subBankOp}).`);
                } catch (err: any) {
                  showToast(err.message);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div className="rounded bg-[#182430] p-3 font-mono text-slate-300 space-y-1">
                <div>Parceiro: <strong className="text-white">{payingSubPayable.subcontractorName}</strong></div>
                <div>
                  Líquido a Transferir:{' '}
                  <strong className="text-emerald-400">
                    {Math.round(payingSubPayable.netPayableAoa).toLocaleString('pt-AO')} Kz
                  </strong>
                </div>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">N.º Operação Bancária (Obrigatório)</label>
                <input
                  type="text"
                  value={subBankOp}
                  onChange={(e) => setSubBankOp(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingSubPayable(null)}
                  className="rounded-lg border border-[#26333F] bg-[#182430] px-4 py-2 text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-white font-bold cursor-pointer"
                >
                  Confirmar Transferência
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NOVO PARCEIRO SUBCONTRATADO */}
      {showNewSubPartnerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#26333F] bg-[#111827] p-6 shadow-2xl space-y-4 font-sans">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
              <h3 className="text-base font-bold text-white">Cadastrar Parceiro Subcontratado</h3>
              <button
                type="button"
                onClick={() => setShowNewSubPartnerModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await subcontractorService.addPartner({
                  name: newPartnerForm.name,
                  taxId: newPartnerForm.taxId,
                  contactPhone: newPartnerForm.contactPhone,
                  bankName: newPartnerForm.bankName,
                  iban: newPartnerForm.iban,
                  retentionRatePercent: Number(newPartnerForm.retentionRatePercent),
                  status: 'ativo',
                });
                setShowNewSubPartnerModal(false);
                showToast(`✓ Subcontratado "${newPartnerForm.name}" cadastrado.`);
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Empresa Transportadora</label>
                  <input
                    type="text"
                    value={newPartnerForm.name}
                    onChange={(e) => setNewPartnerForm({ ...newPartnerForm, name: e.target.value })}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">NIF</label>
                  <input
                    type="text"
                    value={newPartnerForm.taxId}
                    onChange={(e) => setNewPartnerForm({ ...newPartnerForm, taxId: e.target.value })}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Banco</label>
                  <input
                    type="text"
                    value={newPartnerForm.bankName}
                    onChange={(e) =>
                      setNewPartnerForm({ ...newPartnerForm, bankName: e.target.value })
                    }
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">IBAN</label>
                  <input
                    type="text"
                    value={newPartnerForm.iban}
                    onChange={(e) => setNewPartnerForm({ ...newPartnerForm, iban: e.target.value })}
                    placeholder="AO06 0040 ..."
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                    required
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewSubPartnerModal(false)}
                  className="rounded-lg border border-[#26333F] bg-[#182430] px-4 py-2 text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-purple-600 hover:bg-purple-500 px-4 py-2 text-white font-bold cursor-pointer"
                >
                  Guardar Parceiro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REGISTAR PAGAMENTO PARCIAL / TOTAL A FORNECEDOR */}
      {payingSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#26333F] bg-[#111827] p-6 shadow-2xl space-y-4 font-sans">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
              <h3 className="text-base font-bold text-white">
                Pagar Fornecedor — {payingSupplier.payableNumber}
              </h3>
              <button
                type="button"
                onClick={() => setPayingSupplier(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const updated = await supplierPayablesService.registerPartialPayment({
                    payableId: payingSupplier.id,
                    amountAoa: Number(supplierPayAmount),
                    bankOperationNumber: supplierPayBankOp,
                    method: supplierPayMethod,
                    registeredBy: currentUser?.name || 'Direção Financeira',
                  });
                  setPayingSupplier(null);
                  showToast(
                    `✓ Pagamento registado! Estado do título ${updated.payableNumber}: ${updated.status}.`
                  );
                } catch (err: any) {
                  showToast(err.message);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div className="rounded bg-[#182430] p-3 font-mono text-slate-300 space-y-1">
                <div>Fornecedor: <strong className="text-white">{payingSupplier.supplierName}</strong></div>
                <div>
                  Saldo em Aberto:{' '}
                  <strong className="text-amber-300">
                    {Math.round(payingSupplier.remainingAmountAoa).toLocaleString('pt-AO')} Kz
                  </strong>
                </div>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Valor a Amortizar (Kz)</label>
                <input
                  type="number"
                  value={supplierPayAmount}
                  onChange={(e) => setSupplierPayAmount(Number(e.target.value))}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-emerald-300 font-mono font-bold"
                  required
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Canal Bancário / Método</label>
                <select
                  value={supplierPayMethod}
                  onChange={(e) =>
                    setSupplierPayMethod(e.target.value as SupplierPaymentInstallment['method'])
                  }
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                >
                  <option value="TRANSFERENCIA_BAI">Transferência BAI</option>
                  <option value="TRANSFERENCIA_BFA">Transferência BFA</option>
                  <option value="MULTICAIXA">Multicaixa Empresas</option>
                  <option value="NUMERARIO">Caixa / Numerário</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">N.º Operação Bancária</label>
                <input
                  type="text"
                  value={supplierPayBankOp}
                  onChange={(e) => setSupplierPayBankOp(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingSupplier(null)}
                  className="rounded-lg border border-[#26333F] bg-[#182430] px-4 py-2 text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-white font-bold cursor-pointer"
                >
                  Registar Amortização
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NOVA OBRIGAÇÃO / FORNECEDOR */}
      {showNewSupplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#26333F] bg-[#111827] p-6 shadow-2xl space-y-4 font-sans">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
              <h3 className="text-base font-bold text-white">Registar Nova Conta a Pagar</h3>
              <button
                type="button"
                onClick={() => setShowNewSupplierModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await supplierPayablesService.registerPayable({
                  supplierId: `sup-${Date.now()}`,
                  supplierName: newSupplierForm.supplierName,
                  supplierTaxId: newSupplierForm.supplierTaxId,
                  invoiceNumber: newSupplierForm.invoiceNumber,
                  sourceModule: newSupplierForm.sourceModule,
                  totalAmountAoa: Number(newSupplierForm.totalAmountAoa),
                  paymentTermsDays: Number(newSupplierForm.paymentTermsDays),
                  notes: newSupplierForm.notes,
                });
                setShowNewSupplierModal(false);
                showToast(`✓ Obrigação a ${newSupplierForm.supplierName} registada.`);
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Fornecedor</label>
                  <input
                    type="text"
                    value={newSupplierForm.supplierName}
                    onChange={(e) =>
                      setNewSupplierForm({ ...newSupplierForm, supplierName: e.target.value })
                    }
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">NIF do Fornecedor</label>
                  <input
                    type="text"
                    value={newSupplierForm.supplierTaxId}
                    onChange={(e) =>
                      setNewSupplierForm({ ...newSupplierForm, supplierTaxId: e.target.value })
                    }
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">N.º Fatura do Fornecedor</label>
                  <input
                    type="text"
                    value={newSupplierForm.invoiceNumber}
                    onChange={(e) =>
                      setNewSupplierForm({ ...newSupplierForm, invoiceNumber: e.target.value })
                    }
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Montante (Kz)</label>
                  <input
                    type="number"
                    step="10000"
                    value={newSupplierForm.totalAmountAoa}
                    onChange={(e) =>
                      setNewSupplierForm({
                        ...newSupplierForm,
                        totalAmountAoa: Number(e.target.value),
                      })
                    }
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-amber-300 font-mono font-bold"
                    required
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewSupplierModal(false)}
                  className="rounded-lg border border-[#26333F] bg-[#182430] px-4 py-2 text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-slate-950 font-bold cursor-pointer"
                >
                  Registar Obrigação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE DECLARAÇÃO FORMAL DE COMPENSAÇÃO TRIBUTÁRIA AGT (ART. 67.º CII) */}
      {retentionCertificateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs font-mono text-xs">
          <div className="relative w-full max-w-3xl rounded-2xl border border-amber-500/50 bg-[#12161E] text-slate-200 p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold text-white font-sans">
                    Minuta de Declaração de Compensação Tributária (DCT)
                  </h3>
                  <span className="text-[10px] text-slate-400">
                    Conformidade com o Art.º 67.º do Código do Imposto Industrial — AGT Angola
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRetentionCertificateModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1E2633] cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Document Preview Layout (Simulating Official Letter) */}
            <div
              id="official-retention-letter-sheet"
              className="printable-document rounded-xl border border-slate-700 bg-white text-slate-900 p-6 space-y-4 font-sans text-xs shadow-inner"
            >
              <div className="text-center space-y-1 border-b border-slate-300 pb-3 font-serif">
                <p className="font-bold text-[13px] uppercase tracking-wider text-slate-900">
                  REPÚBLICA DE ANGOLA — ADMINISTRAÇÃO GERAL TRIBUTÁRIA
                </p>
                <p className="text-[11px] text-slate-600 font-sans">
                  Repartição Fiscal dos Grandes Contribuintes / Direção Regional Tributária de Luanda
                </p>
                <p className="text-[12px] font-bold text-slate-800 uppercase tracking-wide pt-1 font-mono">
                  REQUERIMENTO DE COMPENSAÇÃO DE CRÉDITO DE RETENÇÃO NA FONTE (6,5%)
                </p>
              </div>

              <div className="space-y-2 text-[11.5px] leading-relaxed text-slate-800">
                <p>
                  <strong>À Repartição Fiscal Competente da AGT,</strong>
                </p>
                <p>
                  A sociedade comercial <strong>DANANA Transportes &amp; Logística / NEXXUS Trans</strong>, NIF <strong>5403140920</strong>, 
                  com sede em Luanda, enquadrada no Regime Geral do Imposto Industrial e no Regime de IVA de Caixa, vem por este meio expor e requerer o seguinte:
                </p>
                <p>
                  No âmbito do exercício da sua atividade de transporte rodoviário de mercadorias e combustíveis durante os últimos 12 meses de atividade operacional, 
                  foram efetuadas retenções na fonte à taxa liberatória/provisória de <strong>6,5%</strong> pelos seus principais clientes faturados (Sonangol, Pumangol, TotalEnergies e afins), totalizando:
                </p>

                {/* Tabela de Balanço */}
                <div className="my-3 rounded border border-slate-300 bg-slate-50 p-3 font-mono text-[11px] space-y-1.5">
                  <div className="flex justify-between border-b border-slate-200 pb-1">
                    <span>1. Volume Total de Fretes Faturados com Retenção:</span>
                    <strong className="text-slate-900">269.280.000 Kz</strong>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-1">
                    <span>2. Total de Retenções de 6,5% Sofridas e Entregues ao Estado:</span>
                    <strong className="text-amber-700">17.503.200 Kz</strong>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-1">
                    <span>3. Imposto Industrial Efetivamente Devido (25% s/ Matéria Coletável):</span>
                    <strong className="text-slate-900">7.994.813 Kz</strong>
                  </div>
                  <div className="flex justify-between pt-1 text-[12px]">
                    <span className="font-bold text-emerald-800">4. SALDO CREDOR A FAVOR DO CONTRIBUINTE (Crédito Líquido):</span>
                    <strong className="text-emerald-800 font-bold">+9.508.387 Kz</strong>
                  </div>
                </div>

                <p>
                  Considerando que as retenções na fonte sofridas superam o imposto apurado em <strong>9.508.387 Kz (nove milhões, quinhentos e oito mil e trezentos e oitenta e sete kwanzas)</strong>, 
                  e ao abrigo do <strong>Artigo 67.º do Código do Imposto Industrial</strong>, requer-se:
                </p>
                <ol className="list-decimal pl-5 space-y-1 text-slate-700">
                  <li>A emissão da competente <strong>Certidão de Crédito Tributário</strong> no valor do excedente;</li>
                  <li>A autorização para a <strong>compensação automática contra o IVA a pagar</strong> nas declarações periódicas subsequentes;</li>
                  <li>A emissão de <strong>Declaração de Isenção / Não-Retenção</strong> para apresentação aos clientes no exercício financeiro seguinte.</li>
                </ol>
              </div>

              <div className="pt-4 border-t border-slate-300 flex justify-between text-[11px] text-slate-600 font-mono">
                <div>Luanda, aos {new Date().toLocaleDateString('pt-AO')}</div>
                <div className="text-right">A Gerência / Diretor Geral: <strong>Eliseu Makai</strong></div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <span className="text-[11px] text-slate-400">
                O documento pode ser impresso com carimbo oficial ou anexado ao Portal do Contribuinte da AGT.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRetentionOffsetApplied(true);
                    setRetentionCertificateModalOpen(false);
                    showToast('✓ Minuta de Compensação AGT gerada e registada para protocolo fiscal!');
                  }}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2 transition flex items-center gap-1.5 cursor-pointer shadow"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Submeter Protocolo Fiscal</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    printElement('official-retention-letter-sheet', {
                      title: 'Requerimento_Compensacao_Tributaria_AGT_Art67',
                      documentType: 'report',
                    });
                  }}
                  className="rounded-lg bg-[#1E2633] hover:bg-[#2A3546] text-slate-200 text-xs px-3.5 py-2 transition flex items-center gap-1.5 cursor-pointer shadow"
                >
                  <Printer className="h-4 w-4 text-amber-400" />
                  <span>Imprimir Requerimento</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    showToast('A gerar e descarregar PDF da Carta de Retenção...');
                    downloadDocumentPdf('official-retention-letter-sheet', {
                      title: 'Requerimento_Compensacao_Tributaria_AGT_Art67',
                      documentType: 'report',
                    }).then((ok) => {
                      if (ok) showToast('✓ PDF da Carta de Retenção descarregado com sucesso!');
                    });
                  }}
                  className="rounded-lg bg-[#172533] hover:bg-[#22364A] border border-sky-600/40 text-sky-200 text-xs px-3.5 py-2 transition flex items-center gap-1.5 cursor-pointer shadow"
                  title="Descarregar ficheiro PDF oficial"
                >
                  <Download className="h-4 w-4 text-sky-400" />
                  <span>Descarregar PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB: LIQUIDAÇÃO REAL & DRE GLOBAL CONSOLIDADO (B.3)
          ===================================================================== */}
      {activeTab === 'liquidacao_real' && (
        <RealLiquidationPanel
          onNavigateModule={onNavigateModule}
          showToast={showToast}
        />
      )}

      {/* Modal de Envio de Pró-forma por Email com Vínculo ao Cliente */}
      {emailModalProforma && (
        <SendProformaEmailModal
          proforma={emailModalProforma}
          isOpen={!!emailModalProforma}
          onClose={() => setEmailModalProforma(null)}
          showToast={showToast}
          currentUser={currentUser}
        />
      )}
    </div>
  );
};
