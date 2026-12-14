/**
 * NEXXUS Proforma Email Dispatch Service
 * Gestão de envio, histórico e auditoria de Pró-formas enviadas por correio eletrónico
 * para clientes corporativos em Angola.
 */

export interface ProformaEmailDispatchLog {
  id: string;
  proformaId: string;
  invoiceNumber: string;
  clientName: string;
  clientTaxId: string;
  recipientEmail: string;
  ccEmail?: string;
  subject: string;
  messageBody: string;
  sentAt: string;
  senderName: string;
  status: 'enviado' | 'falha';
  dispatchChannel: 'SISTEMA_NEXXUS' | 'CLIENTE_LOCAL_MAILTO';
}

const STORAGE_KEY = 'NEXXUS_PROFORMA_EMAIL_LOGS_V1';

class ProformaEmailService {
  private logs: ProformaEmailDispatchLog[] = [];
  private listeners: Array<() => void> = [];

  constructor() {
    this.loadLogs();
  }

  private loadLogs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        this.logs = JSON.parse(raw);
      } else {
        this.logs = [];
      }
    } catch {
      this.logs = [];
    }
  }

  private persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.logs));
    } catch (e) {
      console.warn('Falha ao persistir logs de email de pró-forma:', e);
    }
    this.notify();
  }

  public subscribe(listener: () => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }

  public getAllLogs(): ProformaEmailDispatchLog[] {
    return [...this.logs];
  }

  public getLogsForProforma(proformaIdOrNumber: string): ProformaEmailDispatchLog[] {
    return this.logs.filter(
      (log) =>
        log.proformaId === proformaIdOrNumber ||
        log.invoiceNumber.toLowerCase() === proformaIdOrNumber.toLowerCase()
    );
  }

  public getLastDispatch(proformaIdOrNumber: string): ProformaEmailDispatchLog | undefined {
    const list = this.getLogsForProforma(proformaIdOrNumber);
    return list.length > 0 ? list[0] : undefined;
  }

  public async logDispatch(data: Omit<ProformaEmailDispatchLog, 'id' | 'sentAt'>): Promise<ProformaEmailDispatchLog> {
    const newEntry: ProformaEmailDispatchLog = {
      ...data,
      id: `log-email-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sentAt: new Date().toISOString(),
    };

    this.logs = [newEntry, ...this.logs];
    this.persist();
    return newEntry;
  }
}

export const proformaEmailService = new ProformaEmailService();
