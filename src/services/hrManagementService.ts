/**
 * NEXXUS HR Management Service — Lei Geral do Trabalho de Angola (Lei n.º 12/23)
 * Gestão de Férias (22 dias úteis & subsídio de 50%), Medicina Ocupacional (HST)
 * e Ações Disciplinares & Dossiê Contratual.
 */

import {
  VacationRecord,
  MedicalRecord,
  DisciplinaryAction,
  HrAlertItem,
  NexxusUser,
} from '../types';
import { employeeService } from './employeeService';
import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
} from 'firebase/firestore';
import { correlatedDataService } from './correlatedDataService';

const VACATIONS_STORAGE_KEY = 'NEXXUS_HR_VACATIONS_V1';
const MEDICAL_STORAGE_KEY = 'NEXXUS_HR_MEDICAL_V1';
const DISCIPLINARY_STORAGE_KEY = 'NEXXUS_HR_DISCIPLINARY_V1';

// Preset Inicial de Férias (Ano de Exercício 2026)
const INITIAL_VACATIONS: VacationRecord[] = [
  {
    id: 'FER-2026-001',
    employeeId: 'user-mot-antonio',
    employeeNumber: 'MOT-001',
    employeeName: 'António Silva',
    roleTitle: 'Motorista Sénior de Pesados TIR',
    department: 'Motoristas & Transporte',
    year: 2026,
    startDate: '2026-10-05',
    endDate: '2026-10-23',
    businessDays: 15,
    allowanceAmountAoa: 240000, // 50% do vencimento base de 480.000 Kz
    allowancePaid: true,
    allowancePaymentDate: '2026-09-18',
    substituteEmployeeName: 'Manuel Santos (MOT-002)',
    status: 'APROVADAS',
    approvedBy: 'Dra. Nair Cassoma (RH-001)',
    approvedAt: '2026-09-15',
    guideNumber: 'GZF/2026/014',
    notes: 'Período principal de férias aprovado. Seguro e diárias suspensas durante o gozo.',
  },
  {
    id: 'FER-2026-002',
    employeeId: 'user-mec-joaquim',
    employeeNumber: 'OFI-001',
    employeeName: 'Joaquim Silva',
    roleTitle: 'Mecânico de Pesados & Hidráulica',
    department: 'Oficina & Manutenção Pesados',
    year: 2026,
    startDate: '2026-08-03',
    endDate: '2026-08-28',
    businessDays: 20,
    allowanceAmountAoa: 260000, // 50% de 520.000 Kz
    allowancePaid: true,
    allowancePaymentDate: '2026-07-28',
    substituteEmployeeName: 'Mateus Dala (Oficina)',
    status: 'CONCLUIDAS',
    approvedBy: 'Eliseu Makai · Diretor Geral',
    approvedAt: '2026-07-20',
    guideNumber: 'GZF/2026/008',
    notes: 'Gozo de férias de verão concluído sem incidentes operacionais.',
  },
  {
    id: 'FER-2026-003',
    employeeId: 'user-com-bruno',
    employeeNumber: 'COM-001',
    employeeName: 'Bruno Fernandes',
    roleTitle: 'Gestor Comercial & Contas-Correntes',
    department: 'Comercial & Vendas',
    year: 2026,
    startDate: '2026-11-09',
    endDate: '2026-11-20',
    businessDays: 10,
    allowanceAmountAoa: 310000, // 50% de 620.000 Kz
    allowancePaid: false,
    substituteEmployeeName: 'Dra. Nair Cassoma (RH)',
    status: 'PLANEADAS',
    approvedBy: 'Dra. Nair Cassoma (RH-001)',
    guideNumber: 'GZF/2026/021',
    notes: 'Subsídio a liquidar até 5 dias antes da data de início prevista.',
  },
  {
    id: 'FER-2026-004',
    employeeId: 'user-rh-nair',
    employeeNumber: 'RH-001',
    employeeName: 'Dra. Nair Cassoma',
    roleTitle: 'Gestora Sénior de Recursos Humanos',
    department: 'Recursos Humanos',
    year: 2026,
    startDate: '2026-12-14',
    endDate: '2026-12-31',
    businessDays: 12,
    allowanceAmountAoa: 340000, // 50% de 680.000 Kz
    allowancePaid: false,
    substituteEmployeeName: 'Eliseu Makai · Diretor Geral',
    status: 'PLANEADAS',
    approvedBy: 'Eliseu Makai · Diretor Geral',
    guideNumber: 'GZF/2026/028',
    notes: 'Férias de fim de ano combinadas com a Direção Geral.',
  },
];

// Preset Inicial de Medicina no Trabalho & Exames Ocupacionais
const INITIAL_MEDICAL_RECORDS: MedicalRecord[] = [
  {
    id: 'MED-2026-001',
    employeeId: 'user-mot-antonio',
    employeeNumber: 'MOT-001',
    employeeName: 'António Silva',
    roleTitle: 'Motorista Sénior de Pesados TIR',
    department: 'Motoristas & Transporte',
    examType: 'PERIODICO_ANUAL',
    clinicName: 'Clínica Sagrada Esperança (Luanda)',
    doctorName: 'Dr. Manuel Domingos (OM 4120)',
    examDate: '2026-02-10',
    expiryDate: '2027-02-10',
    fitnessStatus: 'APTO',
    restrictionsNotes: 'Acuidade visual e reflexos psicotécnicos 100% aptos para articulados pesados.',
    registeredBy: 'Dra. Nair Cassoma (RH)',
    registeredAt: '2026-02-11',
  },
  {
    id: 'MED-2026-002',
    employeeId: 'user-mec-joaquim',
    employeeNumber: 'OFI-001',
    employeeName: 'Joaquim Silva',
    roleTitle: 'Mecânico de Pesados & Hidráulica',
    department: 'Oficina & Manutenção Pesados',
    examType: 'PERIODICO_ANUAL',
    clinicName: 'Centro Médico Girassol',
    doctorName: 'Dra. Luísa Faria',
    examDate: '2025-10-15',
    expiryDate: '2026-10-15',
    fitnessStatus: 'APTO_COM_RESTRICOES',
    restrictionsNotes: 'Obrigatório uso contínuo de protetor auricular e calçado ortopédico com biqueira de aço.',
    registeredBy: 'Dra. Nair Cassoma (RH)',
    registeredAt: '2025-10-16',
  },
  {
    id: 'MED-2026-003',
    employeeId: 'user-ope-carlos',
    employeeNumber: 'OPE-001',
    employeeName: 'Carlos Bento',
    roleTitle: 'Coordenador de Operações & Despacho',
    department: 'Operações & Tráfego',
    examType: 'PERIODICO_ANUAL',
    clinicName: 'Clínica Multiperfil (Luanda)',
    doctorName: 'Dr. Alberto Kiluanje',
    examDate: '2026-05-20',
    expiryDate: '2027-05-20',
    fitnessStatus: 'APTO',
    registeredBy: 'Dra. Nair Cassoma (RH)',
    registeredAt: '2026-05-21',
  },
];

// Preset Inicial de Ações Disciplinares LGT 12/23
const INITIAL_DISCIPLINARY: DisciplinaryAction[] = [
  {
    id: 'DISC-2026-001',
    employeeId: 'user-mot-antonio',
    employeeNumber: 'MOT-001',
    employeeName: 'António Silva',
    roleTitle: 'Motorista Sénior de Pesados TIR',
    department: 'Motoristas & Transporte',
    incidentDate: '2026-06-14',
    infractionTitle: 'Excesso de Velocidade e Paragem não autorizada na rota Luanda - Benguela',
    infractionDescription: 'Registado na videotelemetria velocidade de 98 km/h em zona de 60 km/h e paragem de 45 min fora do corredor autorizado com carga de combustíveis.',
    measureType: 'CENSURA_REGISTADA',
    defenseDeadlineDays: 8,
    defenseDeadlineDate: '2026-06-25',
    status: 'SANCIONADO_CONCLUIDO',
    instructorName: 'Dra. Nair Cassoma (RH)',
    registeredAt: '2026-06-15',
    resolutionNotes: 'O trabalhador apresentou justificação de emergência mecânica parcial. Aplicada censura registada com compromisso de reciclagem de condução defensiva.',
  },
];

class HrManagementService {
  private isCloudSyncing = false;
  private hasSnapshotListener = false;

  constructor() {
    onAuthenticatedCloudSync(() => this.initFirestoreSync());
  }

  private async initFirestoreSync() {
    if (!auth.currentUser || this.isCloudSyncing) return;
    this.isCloudSyncing = true;
    try {
      const [vacSnap, medSnap, discSnap] = await Promise.all([
        getDocs(collection(dbFirestore, 'vacations')),
        getDocs(collection(dbFirestore, 'medicalRecords')),
        getDocs(collection(dbFirestore, 'disciplinaryActions')),
      ]);

      if (vacSnap.empty) {
        const batch = writeBatch(dbFirestore);
        const seedVac = this.getVacations();
        seedVac.forEach((v) => {
          batch.set(doc(dbFirestore, 'vacations', v.id), JSON.parse(JSON.stringify(v)), { merge: true });
        });
        await batch.commit();
      } else {
        const loaded = vacSnap.docs.map((d) => d.data() as VacationRecord);
        localStorage.setItem(VACATIONS_STORAGE_KEY, JSON.stringify(loaded));
      }

      if (medSnap.empty) {
        const batch = writeBatch(dbFirestore);
        const seedMed = this.getMedicalRecords();
        seedMed.forEach((m) => {
          batch.set(doc(dbFirestore, 'medicalRecords', m.id), JSON.parse(JSON.stringify(m)), { merge: true });
        });
        await batch.commit();
      } else {
        const loaded = medSnap.docs.map((d) => d.data() as MedicalRecord);
        localStorage.setItem(MEDICAL_STORAGE_KEY, JSON.stringify(loaded));
      }

      if (discSnap.empty) {
        const batch = writeBatch(dbFirestore);
        const seedDisc = this.getDisciplinaryActions();
        seedDisc.forEach((d) => {
          batch.set(doc(dbFirestore, 'disciplinaryActions', d.id), JSON.parse(JSON.stringify(d)), { merge: true });
        });
        await batch.commit();
      } else {
        const loaded = discSnap.docs.map((d) => d.data() as DisciplinaryAction);
        localStorage.setItem(DISCIPLINARY_STORAGE_KEY, JSON.stringify(loaded));
      }

      // Escuta em tempo real
      if (!this.hasSnapshotListener) {
        this.hasSnapshotListener = true;
        onSnapshot(collection(dbFirestore, 'vacations'), (snap) => {
          if (!snap.empty) {
            const list = snap.docs.map((d) => d.data() as VacationRecord);
            localStorage.setItem(VACATIONS_STORAGE_KEY, JSON.stringify(list));
          }
        });
        onSnapshot(collection(dbFirestore, 'medicalRecords'), (snap) => {
          if (!snap.empty) {
            const list = snap.docs.map((d) => d.data() as MedicalRecord);
            localStorage.setItem(MEDICAL_STORAGE_KEY, JSON.stringify(list));
          }
        });
        onSnapshot(collection(dbFirestore, 'disciplinaryActions'), (snap) => {
          if (!snap.empty) {
            const list = snap.docs.map((d) => d.data() as DisciplinaryAction);
            localStorage.setItem(DISCIPLINARY_STORAGE_KEY, JSON.stringify(list));
          }
        });
      }
    } catch (e) {
      console.debug('HrManagementService cloud sync notice:', e);
    } finally {
      this.isCloudSyncing = false;
    }
  }

  // =========================================================================
  // FÉRIAS (22 DIAS ÚTEIS LGT 12/23)
  // =========================================================================

  getVacations(): VacationRecord[] {
    try {
      const data = localStorage.getItem(VACATIONS_STORAGE_KEY);
      if (!data) {
        localStorage.setItem(VACATIONS_STORAGE_KEY, JSON.stringify(INITIAL_VACATIONS));
        return INITIAL_VACATIONS;
      }
      return JSON.parse(data);
    } catch {
      return INITIAL_VACATIONS;
    }
  }

  saveVacation(record: Omit<VacationRecord, 'id' | 'guideNumber'> & { id?: string }): VacationRecord {
    const vacations = this.getVacations();
    const count = vacations.length + 1;
    const guideNumber = `GZF/2026/${String(count).padStart(3, '0')}`;
    
    let updatedRecord: VacationRecord;

    if (record.id) {
      updatedRecord = {
        ...(record as VacationRecord),
        guideNumber: (record as VacationRecord).guideNumber || guideNumber,
      };
      const index = vacations.findIndex((v) => v.id === record.id);
      if (index >= 0) {
        vacations[index] = updatedRecord;
      } else {
        vacations.unshift(updatedRecord);
      }
    } else {
      updatedRecord = {
        ...record,
        id: `FER-2026-${String(Date.now()).slice(-4)}`,
        guideNumber,
      };
      vacations.unshift(updatedRecord);
    }

    localStorage.setItem(VACATIONS_STORAGE_KEY, JSON.stringify(vacations));

    // Atualiza saldo no perfil do colaborador se concluído ou aprovado
    this.syncEmployeeVacationBalance(updatedRecord.employeeId);

    // Persistência imediata no Firestore
    setDoc(doc(dbFirestore, 'vacations', updatedRecord.id), JSON.parse(JSON.stringify(updatedRecord)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao salvar férias no Firestore:', e));

    correlatedDataService.saveRecord({
      originModule: 'recursos_humanos',
      originTab: 'Gestao_Ferias',
      recordType: 'ferias',
      title: `Guia de Férias ${updatedRecord.guideNumber} - ${updatedRecord.employeeName}`,
      data: updatedRecord,
      author: {
        id: 'user-rh',
        name: 'Recursos Humanos',
        role: 'rh',
        origin_type: 'user',
      },
      customId: updatedRecord.id,
      crossReference: {
        driver_id: updatedRecord.employeeId,
        driver_name: updatedRecord.employeeName,
        tags: ['ferias', updatedRecord.status, updatedRecord.guideNumber],
      },
    }).catch(() => {});

    return updatedRecord;
  }

  updateVacationStatus(id: string, status: VacationRecord['status'], approvedBy?: string): void {
    const vacations = this.getVacations();
    const item = vacations.find((v) => v.id === id);
    if (item) {
      item.status = status;
      if (approvedBy) {
        item.approvedBy = approvedBy;
        item.approvedAt = new Date().toISOString().slice(0, 10);
      }
      localStorage.setItem(VACATIONS_STORAGE_KEY, JSON.stringify(vacations));
      this.syncEmployeeVacationBalance(item.employeeId);
      setDoc(doc(dbFirestore, 'vacations', id), JSON.parse(JSON.stringify(item)), { merge: true }).catch(
        (e) => console.warn('Erro ao atualizar férias no Firestore:', e)
      );
    }
  }

  markAllowancePaid(id: string): void {
    const vacations = this.getVacations();
    const item = vacations.find((v) => v.id === id);
    if (item) {
      item.allowancePaid = true;
      item.allowancePaymentDate = new Date().toISOString().slice(0, 10);
      localStorage.setItem(VACATIONS_STORAGE_KEY, JSON.stringify(vacations));
      setDoc(doc(dbFirestore, 'vacations', id), JSON.parse(JSON.stringify(item)), { merge: true }).catch(
        (e) => console.warn('Erro ao atualizar subsídio de férias no Firestore:', e)
      );
    }
  }

  deleteVacation(id: string): void {
    const vacations = this.getVacations().filter((v) => v.id !== id);
    localStorage.setItem(VACATIONS_STORAGE_KEY, JSON.stringify(vacations));
    deleteDoc(doc(dbFirestore, 'vacations', id)).catch((e) =>
      console.warn('Erro ao eliminar férias no Firestore:', e)
    );
  }

  // Recalcula o saldo de férias do colaborador
  syncEmployeeVacationBalance(employeeId: string): void {
    try {
      const vacations = this.getVacations().filter(
        (v) => v.employeeId === employeeId && v.status !== 'CANCELADAS'
      );
      const daysTaken = vacations.reduce((sum, v) => sum + v.businessDays, 0);
      const employees = employeeService.getEmployees();
      const emp = employees.find((e) => e.id === employeeId);
      if (emp) {
        const entitled = emp.vacationDaysEntitled ?? 22;
        const vacationDaysRemaining = Math.max(0, entitled - daysTaken);
        employeeService.updateUser(employeeId, {
          vacationDaysTaken: daysTaken,
          vacationDaysRemaining,
        });
      }
    } catch (e) {
      console.warn('Erro ao sincronizar saldo de férias:', e);
    }
  }

  // =========================================================================
  // MEDICINA DO TRABALHO & SAÚDE OCUPACIONAL (HST)
  // =========================================================================

  getMedicalRecords(): MedicalRecord[] {
    try {
      const data = localStorage.getItem(MEDICAL_STORAGE_KEY);
      if (!data) {
        localStorage.setItem(MEDICAL_STORAGE_KEY, JSON.stringify(INITIAL_MEDICAL_RECORDS));
        return INITIAL_MEDICAL_RECORDS;
      }
      return JSON.parse(data);
    } catch {
      return INITIAL_MEDICAL_RECORDS;
    }
  }

  saveMedicalRecord(record: Omit<MedicalRecord, 'id' | 'registeredAt'> & { id?: string }): MedicalRecord {
    const records = this.getMedicalRecords();
    let updatedRecord: MedicalRecord;

    if (record.id) {
      updatedRecord = {
        ...record,
        id: record.id,
        registeredAt: new Date().toISOString().slice(0, 10),
      } as MedicalRecord;
      const index = records.findIndex((r) => r.id === record.id);
      if (index >= 0) {
        records[index] = updatedRecord;
      } else {
        records.unshift(updatedRecord);
      }
    } else {
      updatedRecord = {
        ...record,
        id: `MED-2026-${String(Date.now()).slice(-4)}`,
        registeredAt: new Date().toISOString().slice(0, 10),
      };
      records.unshift(updatedRecord);
    }

    localStorage.setItem(MEDICAL_STORAGE_KEY, JSON.stringify(records));

    // Persistência imediata no Firestore
    setDoc(doc(dbFirestore, 'medicalRecords', updatedRecord.id), JSON.parse(JSON.stringify(updatedRecord)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao salvar registo médico no Firestore:', e));

    // Atualiza status médico no perfil do colaborador
    try {
      const employees = employeeService.getEmployees();
      const emp = employees.find((e) => e.id === updatedRecord.employeeId);
      if (emp) {
        const medicalExamStatus = updatedRecord.fitnessStatus.startsWith('APTO')
          ? updatedRecord.fitnessStatus === 'APTO_COM_RESTRICOES'
            ? 'APTO_RESTRICAO'
            : 'APTO'
          : 'INAPTO';
        employeeService.updateUser(emp.id, {
          medicalExamStatus,
          medicalExamDate: updatedRecord.examDate,
          medicalExamExpiryDate: updatedRecord.expiryDate,
        });
      }
    } catch (e) {
      console.warn('Erro ao atualizar exame no perfil:', e);
    }

    return updatedRecord;
  }

  deleteMedicalRecord(id: string): void {
    const records = this.getMedicalRecords().filter((r) => r.id !== id);
    localStorage.setItem(MEDICAL_STORAGE_KEY, JSON.stringify(records));
    deleteDoc(doc(dbFirestore, 'medicalRecords', id)).catch((e) =>
      console.warn('Erro ao eliminar exame médico no Firestore:', e)
    );
  }

  // =========================================================================
  // AÇÕES DISCIPLINARES & NOTAS DE CULPA (LGT 12/23)
  // =========================================================================

  getDisciplinaryActions(): DisciplinaryAction[] {
    try {
      const data = localStorage.getItem(DISCIPLINARY_STORAGE_KEY);
      if (!data) {
        localStorage.setItem(DISCIPLINARY_STORAGE_KEY, JSON.stringify(INITIAL_DISCIPLINARY));
        return INITIAL_DISCIPLINARY;
      }
      return JSON.parse(data);
    } catch {
      return INITIAL_DISCIPLINARY;
    }
  }

  saveDisciplinaryAction(
    action: Omit<DisciplinaryAction, 'id' | 'registeredAt'> & { id?: string }
  ): DisciplinaryAction {
    const list = this.getDisciplinaryActions();
    let updatedAction: DisciplinaryAction;

    if (action.id) {
      updatedAction = {
        ...action,
        id: action.id,
        registeredAt: new Date().toISOString().slice(0, 10),
      } as DisciplinaryAction;
      const index = list.findIndex((a) => a.id === action.id);
      if (index >= 0) {
        list[index] = updatedAction;
      } else {
        list.unshift(updatedAction);
      }
    } else {
      updatedAction = {
        ...action,
        id: `DISC-2026-${String(Date.now()).slice(-4)}`,
        registeredAt: new Date().toISOString().slice(0, 10),
      };
      list.unshift(updatedAction);
    }

    localStorage.setItem(DISCIPLINARY_STORAGE_KEY, JSON.stringify(list));
    setDoc(doc(dbFirestore, 'disciplinaryActions', updatedAction.id), JSON.parse(JSON.stringify(updatedAction)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao salvar processo disciplinar no Firestore:', e));

    return updatedAction;
  }

  deleteDisciplinaryAction(id: string): void {
    const list = this.getDisciplinaryActions().filter((a) => a.id !== id);
    localStorage.setItem(DISCIPLINARY_STORAGE_KEY, JSON.stringify(list));
    deleteDoc(doc(dbFirestore, 'disciplinaryActions', id)).catch((e) =>
      console.warn('Erro ao eliminar processo disciplinar no Firestore:', e)
    );
  }

  // =========================================================================
  // MOTOR DE ALERTAS DO TÉCNICO DE RH (CENTRAL DE INTELIGÊNCIA LABORAL)
  // =========================================================================

  getHrAlerts(employees: NexxusUser[]): HrAlertItem[] {
    const alerts: HrAlertItem[] = [];
    const today = new Date();
    const medicalRecords = this.getMedicalRecords();

    employees.forEach((emp) => {
      // 1. Contratos a termo com fim próximo (30 a 60 dias)
      if (emp.contractType === 'TERMO_CERTO' && emp.contractEndDate) {
        const endDate = new Date(emp.contractEndDate);
        const diffDays = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 45 && diffDays >= 0) {
          alerts.push({
            id: `alert-contrato-${emp.id}`,
            type: 'CONTRATO_EXPIRAR',
            employeeNumber: emp.employeeNumber,
            employeeName: emp.name,
            title: `Contrato a Termo Certo caduca em ${diffDays} dias (${emp.contractEndDate})`,
            dueDate: emp.contractEndDate,
            daysRemaining: diffDays,
            urgency: diffDays <= 15 ? 'critica' : 'moderada',
          });
        }
      }

      // 2. Período Experimental a findar (LGT: 30 a 90 dias)
      if (emp.probationEndDate) {
        const probEnd = new Date(emp.probationEndDate);
        const diffDays = Math.ceil((probEnd.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 20 && diffDays >= 0) {
          alerts.push({
            id: `alert-prob-${emp.id}`,
            type: 'PROBATION_FIM',
            employeeNumber: emp.employeeNumber,
            employeeName: emp.name,
            title: `Período Experimental de 60/90 dias termina em ${diffDays} dias`,
            dueDate: emp.probationEndDate,
            daysRemaining: diffDays,
            urgency: diffDays <= 7 ? 'critica' : 'moderada',
          });
        }
      }

      // 3. Exames Médicos Ocupacionais
      const latestExam = medicalRecords.find((m) => m.employeeId === emp.id || m.employeeNumber === emp.employeeNumber);
      const expiry = latestExam?.expiryDate || emp.medicalExamExpiryDate;
      if (expiry) {
        const expDate = new Date(expiry);
        const diffDays = Math.ceil((expDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 30) {
          alerts.push({
            id: `alert-med-${emp.id}`,
            type: 'EXAME_MEDICO_VENCIDO',
            employeeNumber: emp.employeeNumber,
            employeeName: emp.name,
            title: diffDays < 0
              ? `Exame Médico Ocupacional VENCIDO há ${Math.abs(diffDays)} dias!`
              : `Exame Médico Periódico expira em ${diffDays} dias`,
            dueDate: expiry,
            daysRemaining: diffDays,
            urgency: diffDays <= 0 ? 'critica' : 'moderada',
          });
        }
      }

      // 4. CAM ou Licença de Condução de Motoristas
      if (emp.driverDetails?.camExpiryDate) {
        const camDate = new Date(emp.driverDetails.camExpiryDate);
        const diffDays = Math.ceil((camDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 45) {
          alerts.push({
            id: `alert-cam-${emp.id}`,
            type: 'CAM_CARTA_MOTORISTA',
            employeeNumber: emp.employeeNumber,
            employeeName: emp.name,
            title: `Certificado CAM de Motorista Pesado expira em ${diffDays} dias`,
            dueDate: emp.driverDetails.camExpiryDate,
            daysRemaining: diffDays,
            urgency: diffDays <= 15 ? 'critica' : 'moderada',
          });
        }
      }

      // 5. Saldo excessivo de férias não agendadas (> 15 dias e já passamos do meio do ano)
      const remainingVacation = emp.vacationDaysRemaining ?? 22;
      if (remainingVacation >= 18) {
        alerts.push({
          id: `alert-vac-${emp.id}`,
          type: 'FERIAS_PENDENTES',
          employeeNumber: emp.employeeNumber,
          employeeName: emp.name,
          title: `Trabalhador ainda tem ${remainingVacation} dias de férias por agendar no plano anual`,
          dueDate: '2026-12-31',
          daysRemaining: remainingVacation,
          urgency: 'informativa',
        });
      }
    });

    return alerts.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }
}

export const hrManagementService = new HrManagementService();
