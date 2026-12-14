/**
 * NEXXUS Employee & Role-Based Access Control (RBAC) Service
 * Registo central de colaboradores, geração de Número de Funcionário (ID de Acesso)
 * e gestão rigorosa de permissões por área.
 */

import { NexxusUser, UserRole, ModuleId, CmmsTechnician } from '../types';
import { db } from './storage';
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

const EMPLOYEES_STORAGE_KEY = 'NEXXUS_EMPLOYEES_REGISTRY_V2';

export interface DepartmentRoleConfig {
  role: UserRole;
  department: string;
  roleTitle: string;
  allowedModules: (ModuleId | 'core')[];
  allowedViews: ('dashboard' | 'workbench' | 'gps' | 'overview' | 'roadmap')[];
  defaultModule: ModuleId | 'core';
  defaultView: 'dashboard' | 'workbench' | 'gps' | 'overview' | 'roadmap';
  scopeLabel: string;
  scopeDescription: string;
  badgeColor: string;
}

export const DEPARTMENT_CONFIGS: Record<string, DepartmentRoleConfig> = {
  motorista: {
    role: 'motorista',
    department: 'Motoristas & Transporte',
    roleTitle: 'Motorista de Pesados & Internacional TIR',
    allowedModules: ['app-motorista'],
    allowedViews: ['workbench'],
    defaultModule: 'app-motorista',
    defaultView: 'workbench',
    scopeLabel: 'App do Motorista (Exclusivo)',
    scopeDescription: 'Acesso estritamente restrito à App do Motorista de bordo (ordens de transporte, rotas, tacógrafo e checklists). Todos os outros módulos ficam bloqueados.',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  },
  rh: {
    role: 'rh',
    department: 'Recursos Humanos',
    roleTitle: 'Técnico / Gestor de Recursos Humanos',
    allowedModules: ['motoristas'],
    allowedViews: ['workbench'],
    defaultModule: 'motoristas',
    defaultView: 'workbench',
    scopeLabel: 'Módulo 12 (RH & Pessoal)',
    scopeDescription: 'Acesso exclusivo ao Módulo 12 (Recursos Humanos, Registo de Colaboradores, Assiduidade, Folha Salarial IRT 12/23 e Simulador LGT).',
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  },
  comercial: {
    role: 'comercial',
    department: 'Comercial & Vendas',
    roleTitle: 'Gestor Comercial & Faturação AGT',
    allowedModules: ['portal-cliente', 'comercial', 'proforma'],
    allowedViews: ['workbench'],
    defaultModule: 'comercial',
    defaultView: 'workbench',
    scopeLabel: 'Comercial & Faturação AGT',
    scopeDescription: 'Acesso exclusivo ao Portal de Clientes, Cotações Comerciais e Faturação Eletrónica AGT (Módulos 1, 2 e 3).',
    badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  },
  operacoes: {
    role: 'operacoes',
    department: 'Operações & Tráfego',
    roleTitle: 'Coordenador de Operações & Despacho',
    allowedModules: [
      'planeamento',
      'app-motorista',
      'gps',
      'frota',
      'manutencao',
      'armazem',
      'checklist',
      'pneus',
      'combustivel',
      'videotelemetria',
      'ocorrencias',
    ],
    allowedViews: ['workbench', 'gps'],
    defaultModule: 'planeamento',
    defaultView: 'workbench',
    scopeLabel: 'Operações, Frota & GPS',
    scopeDescription: 'Acesso a planeamento de rotas, despacho, GPS telemetria, frota, oficina CMMS, armazém, pneus e combustível.',
    badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
  },
  chefe_oficina: {
    role: 'chefe_oficina',
    department: 'Oficina & Manutenção Pesados',
    roleTitle: 'Chefe de Manutenção & Oficina CMMS',
    allowedModules: ['frota', 'manutencao', 'armazem', 'checklist', 'pneus', 'combustivel'],
    allowedViews: ['workbench', 'gps'],
    defaultModule: 'manutencao',
    defaultView: 'workbench',
    scopeLabel: 'Oficina CMMS, Armazém & Frota',
    scopeDescription: 'Acesso exclusivo a CMMS de pesados, ordens de trabalho, armazém de peças WMS, checklists, pneus e postos de combustível.',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  },
  mecanico: {
    role: 'chefe_oficina',
    department: 'Oficina & Manutenção Pesados',
    roleTitle: 'Mecânico de Pesados & Técnico de Manutenção',
    allowedModules: ['frota', 'manutencao', 'armazem', 'checklist', 'pneus'],
    allowedViews: ['workbench'],
    defaultModule: 'manutencao',
    defaultView: 'workbench',
    scopeLabel: 'Oficina & Mecânica Pesados',
    scopeDescription: 'Acesso a Ordens de Trabalho (CMMS), manutenções corretivas/preventivas, requisições de armazém e inspeções.',
    badgeColor: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
  },
  diretor_geral: {
    role: 'diretor_geral',
    department: 'Direção Executiva & Governação Central',
    roleTitle: 'Diretor Geral de Operações & Frota',
    allowedModules: [
      'portal-cliente',
      'comercial',
      'proforma',
      'planeamento',
      'app-motorista',
      'gps',
      'frota',
      'manutencao',
      'armazem',
      'checklist',
      'pneus',
      'combustivel',
      'motoristas',
      'videotelemetria',
      'ocorrencias',
      'dashboard',
      'core',
    ],
    allowedViews: ['dashboard', 'workbench', 'gps', 'overview', 'roadmap'],
    defaultModule: 'dashboard',
    defaultView: 'dashboard',
    scopeLabel: 'Acesso Soberano 100%',
    scopeDescription: 'Autorização soberana em todos os 15 módulos operacionais, torre de controlo executivo e governação.',
    badgeColor: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  },
};

export function isRhOrDirector(user?: NexxusUser | null): boolean {
  if (!user) return false;
  return (
    user.role === 'rh' ||
    user.role === 'diretor_geral' ||
    user.role === 'administrador' ||
    (user.department || '').toLowerCase().includes('recursos humanos') ||
    (user.roleTitle || '').toLowerCase().includes('recursos humanos')
  );
}

export function calculateSeniority(hireDateStr?: string): { years: number; months: number; days: number; text: string; fullDetails: string } {
  if (!hireDateStr) return { years: 0, months: 0, days: 0, text: 'Recém-admitido', fullDetails: 'Admissão recente' };
  try {
    const hire = new Date(hireDateStr);
    const now = new Date();
    let years = now.getFullYear() - hire.getFullYear();
    let months = now.getMonth() - hire.getMonth();
    let days = now.getDate() - hire.getDate();
    if (days < 0) {
      months -= 1;
      days += 30;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    years = Math.max(0, years);
    months = Math.max(0, months);
    days = Math.max(0, days);

    const parts: string[] = [];
    if (years > 0) parts.push(`${years} ${years === 1 ? 'ano' : 'anos'}`);
    if (months > 0) parts.push(`${months} ${months === 1 ? 'mês' : 'meses'}`);
    if (days > 0 || parts.length === 0) parts.push(`${days} ${days === 1 ? 'dia' : 'dias'}`);

    const text = parts.join(' e ');
    return {
      years,
      months,
      days,
      text,
      fullDetails: `${text} de serviço contínuo (desde ${hire.toLocaleDateString('pt-AO', { day: '2-digit', month: 'long', year: 'numeric' })})`,
    };
  } catch (_e) {
    return { years: 0, months: 0, days: 0, text: 'Admitido em ' + hireDateStr, fullDetails: 'Admissão em ' + hireDateStr };
  }
}

export function getEmployeeSupervisor(emp: NexxusUser): { name: string; role: string; contact?: string } {
  if (emp.supervisorName) {
    return {
      name: emp.supervisorName,
      role: emp.supervisorRole || 'Superior Hierárquico Direto',
    };
  }
  if (emp.role === 'diretor_geral') {
    return {
      name: 'Conselho de Administração / Assembleia Geral',
      role: 'Órgão de Governação Central & Acionistas',
      contact: 'assembleia.acionistas@nexxus.ao',
    };
  }
  if (emp.role === 'motorista') {
    return {
      name: 'Carlos Bento',
      role: 'Coordenador Geral de Operações & Tráfego (OPE-001)',
      contact: '+244 924 555 666',
    };
  }
  if (emp.role === 'chefe_oficina' || (emp.department || '').toLowerCase().includes('oficina')) {
    if (emp.id === 'user-mario' || emp.employeeNumber === 'MEC-001') {
      return {
        name: 'Carlos Bento',
        role: 'Coordenador Geral de Operações & Frota (OPE-001)',
        contact: '+244 924 555 666',
      };
    }
    return {
      name: 'Eng. Mário Silva',
      role: 'Chefe de Manutenção & Oficina CMMS (MEC-001)',
      contact: '+244 923 111 222',
    };
  }
  return {
    name: 'Eliseu Makai',
    role: 'Diretor Geral Executivo & Soberano (NX-001)',
    contact: '+244 923 000 001',
  };
}

export function getEmployeeSector(emp: NexxusUser): { sector: string; baseLocation: string; operationalCluster: string } {
  if (emp.workSector) {
    return {
      sector: emp.workSector,
      baseLocation: 'Polo Logístico de Luanda (Viana)',
      operationalCluster: emp.department,
    };
  }
  if (emp.role === 'motorista') {
    return {
      sector: 'Corredores Rodoviários Nacionais & Longo Curso (TIR)',
      baseLocation: 'Parque de Pesados Viana / Corredor EN-100 / EN-230',
      operationalCluster: 'Operações & Tráfego Rodoviário',
    };
  }
  if (emp.role === 'chefe_oficina') {
    return {
      sector: 'Oficina Central de Pesados & Manutenção Mecânica CMMS',
      baseLocation: 'Hangar de Manutenção Pesada — Viana (Luanda)',
      operationalCluster: 'Engenharia de Manutenção & Frota',
    };
  }
  if (emp.role === 'comercial') {
    return {
      sector: 'Secretaria Comercial, Gestão de Clientes & Faturação AGT',
      baseLocation: 'Edifício Sede NEXXUS (Talatona / Luanda)',
      operationalCluster: 'Administração & Faturação Fiscal',
    };
  }
  if (emp.role === 'rh') {
    return {
      sector: 'Gabinete de Recursos Humanos, Dossiês & Medicina Ocupacional',
      baseLocation: 'Edifício Sede NEXXUS (Talatona / Luanda)',
      operationalCluster: 'Gestão de Pessoas & Conformidade LGT',
    };
  }
  if (emp.role === 'operacoes') {
    return {
      sector: 'Torre de Controlo Operacional, Despacho & Telemetria CANbus/GPS',
      baseLocation: 'Sala de Monitorização Central — Viana (Luanda)',
      operationalCluster: 'Comando & Coordenação de Tráfego',
    };
  }
  return {
    sector: 'Direção Executiva & Governação Central Soberana',
    baseLocation: 'Edifício Sede NEXXUS (Talatona / Luanda)',
    operationalCluster: 'Governação Estratégica & Conselho',
  };
}

export const ROOT_DIRECTOR_GENERAL: NexxusUser = {
  id: 'user-eliseu',
  employeeNumber: 'NX-001',
  name: 'Eliseu Makai',
  email: 'eliseumakai@gmail.com',
  phone: '+244 923 000 001',
  role: 'diretor_geral',
  roleTitle: 'Diretor Geral Executivo & Soberano',
  department: 'Direção Executiva & Governação Central',
  avatarInitials: 'EM',
  badgeColor: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  allowedModules: DEPARTMENT_CONFIGS.diretor_geral.allowedModules,
  allowedViews: DEPARTMENT_CONFIGS.diretor_geral.allowedViews,
  defaultModule: 'dashboard',
  defaultView: 'dashboard',
  scopeLabel: 'Acesso Soberano 100%',
  scopeDescription: 'Autorização soberana em todos os 15 módulos operacionais, torre de controlo executivo e governação.',
  baseSalary: 1800000,
  pin: '123456',
  status: 'ativo',
  hireDate: '2022-01-15',
  hiredBy: 'Assembleia de Acionistas NEXXUS',
  supervisorName: 'Conselho de Administração / Assembleia Geral',
  supervisorRole: 'Órgão de Governação Central & Acionistas',
  workSector: 'Direção Executiva & Governação Central Soberana',
  contractType: 'INDETERMINADO',
  idDocumentNumber: '003920194LA042',
  nifNumber: '5001928412',
  inssNumber: 'INSS-782910-01',
  bankName: 'Banco Angolano de Investimentos (BAI)',
  iban: 'AO06.0040.0000.1293.8102.1023.4',
  medicalExamStatus: 'APTO',
  medicalExamDate: '2026-01-10',
  medicalExamExpiryDate: '2027-01-10',
  vacationDaysEntitled: 22,
  vacationDaysTaken: 0,
  vacationDaysRemaining: 22,
  documentsChecklist: {
    bi: true,
    nif: true,
    criminalRecord: true,
    academicCertificate: true,
    medicalAptitude: true,
    signedContract: true,
    inssRegistered: true,
  },
};

export const DEMO_STAFF_PRESET: NexxusUser[] = [
  ROOT_DIRECTOR_GENERAL,
  {
    id: 'user-rh-nair',
    employeeNumber: 'RH-001',
    name: 'Dra. Nair Cassoma',
    email: 'nair.cassoma@nexxus.ao',
    phone: '+244 923 456 781',
    role: 'rh',
    roleTitle: 'Gestora Sénior de Recursos Humanos',
    department: 'Recursos Humanos',
    avatarInitials: 'NC',
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    allowedModules: ['motoristas'],
    allowedViews: ['workbench'],
    defaultModule: 'motoristas',
    defaultView: 'workbench',
    scopeLabel: 'Módulo 12 (RH & Pessoal)',
    scopeDescription: 'Acesso exclusivo ao Módulo 12 (RH, Registo de Colaboradores, Assiduidade, Salários IRT 12/23 e Simulador LGT).',
    baseSalary: 680000,
    pin: '123456',
    status: 'ativo',
    hireDate: '2023-04-01',
    hiredBy: 'Eliseu Makai · Diretor Geral',
    supervisorName: 'Eliseu Makai',
    supervisorRole: 'Diretor Geral Executivo & Soberano (NX-001)',
    workSector: 'Gabinete de Recursos Humanos, Dossiês & Medicina Ocupacional',
    contractType: 'INDETERMINADO',
    idDocumentNumber: '004928103LA038',
    nifNumber: '5002938102',
    inssNumber: 'INSS-883921-02',
    bankName: 'Banco de Fomento Angola (BFA)',
    iban: 'AO06.0006.0000.4920.1928.3019.2',
    medicalExamStatus: 'APTO',
    medicalExamDate: '2026-03-12',
    medicalExamExpiryDate: '2027-03-12',
    vacationDaysEntitled: 22,
    vacationDaysTaken: 12,
    vacationDaysRemaining: 10,
    documentsChecklist: {
      bi: true,
      nif: true,
      criminalRecord: true,
      academicCertificate: true,
      medicalAptitude: true,
      signedContract: true,
      inssRegistered: true,
    },
  },
  {
    id: 'user-com-bruno',
    employeeNumber: 'COM-001',
    name: 'Bruno Fernandes',
    email: 'bruno.fernandes@nexxus.ao',
    phone: '+244 931 222 333',
    role: 'comercial',
    roleTitle: 'Gestor Comercial & Contas-Correntes',
    department: 'Comercial & Vendas',
    avatarInitials: 'BF',
    badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    allowedModules: ['portal-cliente', 'comercial', 'proforma'],
    allowedViews: ['workbench'],
    defaultModule: 'comercial',
    defaultView: 'workbench',
    scopeLabel: 'Comercial & Faturação AGT',
    scopeDescription: 'Acesso exclusivo a Cotações, Propostas Comerciais, Pedidos de Clientes e Faturação Fiscal AGT.',
    baseSalary: 620000,
    pin: '123456',
    status: 'ativo',
    hireDate: '2023-08-10',
    hiredBy: 'Eliseu Makai · Diretor Geral',
    supervisorName: 'Eliseu Makai',
    supervisorRole: 'Diretor Geral Executivo & Soberano (NX-001)',
    workSector: 'Secretaria Comercial, Gestão de Clientes & Faturação AGT',
    contractType: 'INDETERMINADO',
    idDocumentNumber: '002938104LA011',
    nifNumber: '5003928104',
    inssNumber: 'INSS-992019-03',
    bankName: 'Banco Millennium Atlântico (BMA)',
    iban: 'AO06.0055.0000.8291.0293.4019.8',
    medicalExamStatus: 'APTO',
    medicalExamDate: '2026-04-15',
    medicalExamExpiryDate: '2027-04-15',
    vacationDaysEntitled: 22,
    vacationDaysTaken: 10,
    vacationDaysRemaining: 12,
    documentsChecklist: {
      bi: true,
      nif: true,
      criminalRecord: true,
      academicCertificate: true,
      medicalAptitude: true,
      signedContract: true,
      inssRegistered: true,
    },
  },
  {
    id: 'user-ope-carlos',
    employeeNumber: 'OPE-001',
    name: 'Carlos Bento',
    email: 'carlos.bento@nexxus.ao',
    phone: '+244 924 555 666',
    role: 'operacoes',
    roleTitle: 'Coordenador de Operações & Despacho',
    department: 'Operações & Tráfego',
    avatarInitials: 'CB',
    badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
    allowedModules: [
      'planeamento',
      'app-motorista',
      'gps',
      'frota',
      'manutencao',
      'armazem',
      'checklist',
      'pneus',
      'combustivel',
      'videotelemetria',
      'ocorrencias',
    ],
    allowedViews: ['workbench', 'gps'],
    defaultModule: 'planeamento',
    defaultView: 'workbench',
    scopeLabel: 'Operações, Frota & GPS',
    scopeDescription: 'Acesso operacional a planeamento de rotas, despacho, GPS, frota, oficina CMMS e combustível.',
    baseSalary: 750000,
    pin: '123456',
    status: 'ativo',
    hireDate: '2022-09-01',
    hiredBy: 'Eliseu Makai · Diretor Geral',
    supervisorName: 'Eliseu Makai',
    supervisorRole: 'Diretor Geral Executivo & Soberano (NX-001)',
    workSector: 'Torre de Controlo Operacional, Despacho & Telemetria CANbus/GPS',
    contractType: 'INDETERMINADO',
    idDocumentNumber: '001928301LA029',
    nifNumber: '5004829103',
    inssNumber: 'INSS-102938-04',
    bankName: 'Banco BIC Angola',
    iban: 'AO06.0051.0000.9102.3910.2938.1',
    medicalExamStatus: 'APTO',
    medicalExamDate: '2026-05-20',
    medicalExamExpiryDate: '2027-05-20',
    vacationDaysEntitled: 22,
    vacationDaysTaken: 0,
    vacationDaysRemaining: 22,
    documentsChecklist: {
      bi: true,
      nif: true,
      criminalRecord: true,
      academicCertificate: true,
      medicalAptitude: true,
      signedContract: true,
      inssRegistered: true,
    },
  },
  {
    id: 'user-mot-tiago',
    employeeNumber: 'MOT-001',
    name: 'Tiago Manuel Ferreira',
    email: 'tiago.ferreira@nexxus.ao',
    phone: '+244 912 888 999',
    role: 'motorista',
    roleTitle: 'Motorista de Pesados Internacional TIR',
    department: 'Motoristas & Transporte',
    avatarInitials: 'TF',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    allowedModules: ['app-motorista'],
    allowedViews: ['workbench'],
    defaultModule: 'app-motorista',
    defaultView: 'workbench',
    scopeLabel: 'App do Motorista (Exclusivo)',
    scopeDescription: 'Acesso estritamente restrito à App do Motorista de bordo. Todos os restantes módulos da empresa estão bloqueados.',
    baseSalary: 450000,
    pin: '123456',
    status: 'ativo',
    hireDate: '2023-01-10',
    hiredBy: 'Dra. Nair Cassoma · Recursos Humanos',
    supervisorName: 'Carlos Bento',
    supervisorRole: 'Coordenador Geral de Operações & Tráfego (OPE-001)',
    workSector: 'Corredores Rodoviários Nacionais & Longo Curso (TIR)',
    contractType: 'TERMO_CERTO',
    contractEndDate: '2026-11-30',
    probationDays: 60,
    idDocumentNumber: '005829102LA019',
    nifNumber: '5005829104',
    inssNumber: 'INSS-291029-05',
    bankName: 'Banco Standard Bank Angola (SBA)',
    iban: 'AO06.0044.0000.3920.1928.4019.2',
    medicalExamStatus: 'APTO',
    medicalExamDate: '2026-02-10',
    medicalExamExpiryDate: '2027-02-10',
    vacationDaysEntitled: 22,
    vacationDaysTaken: 15,
    vacationDaysRemaining: 7,
    documentsChecklist: {
      bi: true,
      nif: true,
      criminalRecord: true,
      academicCertificate: true,
      medicalAptitude: true,
      signedContract: true,
      inssRegistered: true,
    },
    driverDetails: {
      licenseNumber: 'AO-8849204-C+E',
      tachographCardNumber: 'AO10009482939000',
      camExpiryDate: '2026-11-20',
      assignedVehicleId: 'veh-01',
    },
  },
  {
    id: 'user-mario',
    employeeNumber: 'MEC-001',
    name: 'Eng. Mário Silva',
    email: 'mario.silva@nexxus.ao',
    phone: '+244 923 111 222',
    role: 'chefe_oficina',
    roleTitle: 'Chefe de Manutenção & Oficina CMMS',
    department: 'Oficina & Manutenção Pesados',
    avatarInitials: 'MS',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    allowedModules: ['frota', 'manutencao', 'armazem', 'checklist', 'pneus', 'combustivel'],
    allowedViews: ['workbench', 'gps'],
    defaultModule: 'manutencao',
    defaultView: 'workbench',
    scopeLabel: 'Oficina CMMS & Frota',
    scopeDescription: 'Acesso exclusivo a CMMS de pesados, ordens de trabalho, checklists, pneus e postos de combustível.',
    baseSalary: 820000,
    pin: '123456',
    status: 'ativo',
    hireDate: '2022-03-15',
    hiredBy: 'Eliseu Makai · Diretor Geral',
    supervisorName: 'Carlos Bento',
    supervisorRole: 'Coordenador Geral de Operações & Frota (OPE-001)',
    workSector: 'Oficina Central de Pesados & Manutenção Mecânica CMMS (Viana)',
    contractType: 'INDETERMINADO',
    idDocumentNumber: '006928103LA045',
    nifNumber: '5006928105',
    inssNumber: 'INSS-391029-06',
    bankName: 'Banco Sol Angola',
    iban: 'AO06.0048.0000.1928.3019.4920.1',
    medicalExamStatus: 'APTO_RESTRICAO',
    medicalExamDate: '2025-10-15',
    medicalExamExpiryDate: '2026-10-15',
    vacationDaysEntitled: 22,
    vacationDaysTaken: 20,
    vacationDaysRemaining: 2,
    documentsChecklist: {
      bi: true,
      nif: true,
      criminalRecord: true,
      academicCertificate: true,
      medicalAptitude: true,
      signedContract: true,
      inssRegistered: true,
    },
  },
  {
    id: 'user-tech-carlos-pires',
    employeeNumber: 'MEC-002',
    name: 'Carlos Pires',
    email: 'carlos.pires@nexxus.ao',
    phone: '+244 923 881 102',
    role: 'chefe_oficina',
    roleTitle: 'Especialista Pneumática, Válvulas APU & Travões (EBS/ABS)',
    department: 'Oficina & Manutenção Pesados',
    avatarInitials: 'CP',
    badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    allowedModules: ['manutencao', 'checklist', 'pneus'],
    allowedViews: ['workbench'],
    defaultModule: 'manutencao',
    defaultView: 'workbench',
    scopeLabel: 'Oficina CMMS · Especialista Pneumática',
    scopeDescription: 'Intervenções em circuitos pneumáticos, compressores, secadores de ar APU e diagnóstico de travagem EBS.',
    baseSalary: 520000,
    pin: '123456',
    status: 'ativo',
    hireDate: '2023-02-15',
    hiredBy: 'Eng. Mário Silva · Chefe de Manutenção',
    supervisorName: 'Eng. Mário Silva',
    supervisorRole: 'Chefe de Manutenção & Oficina CMMS (MEC-001)',
    workSector: 'Oficina Central de Pesados & Manutenção Mecânica CMMS (Viana)',
    contractType: 'INDETERMINADO',
    idDocumentNumber: '007928104LA051',
    nifNumber: '5007928106',
    inssNumber: 'INSS-491030-07',
    bankName: 'Banco Angolano de Investimentos (BAI)',
    iban: 'AO06.0040.0000.7819.2019.3019.5',
    medicalExamStatus: 'APTO',
    medicalExamDate: '2026-02-12',
    medicalExamExpiryDate: '2027-02-12',
    vacationDaysEntitled: 22,
    vacationDaysTaken: 8,
    vacationDaysRemaining: 14,
    documentsChecklist: {
      bi: true,
      nif: true,
      criminalRecord: true,
      academicCertificate: true,
      medicalAptitude: true,
      signedContract: true,
      inssRegistered: true,
    },
  },
  {
    id: 'user-tech-antonio-silva',
    employeeNumber: 'MEC-003',
    name: 'António Silva',
    email: 'antonio.silva.oficina@nexxus.ao',
    phone: '+244 924 772 203',
    role: 'chefe_oficina',
    roleTitle: 'Mecânico Sénior Pesados (Grupo Propulsor Euro 6 & Common-Rail)',
    department: 'Oficina & Manutenção Pesados',
    avatarInitials: 'AS',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    allowedModules: ['manutencao', 'checklist', 'pneus'],
    allowedViews: ['workbench'],
    defaultModule: 'manutencao',
    defaultView: 'workbench',
    scopeLabel: 'Oficina CMMS · Mecânico Sénior Pesados',
    scopeDescription: 'Revisões aprofundadas Euro 6, turbocompressores, injetores e caixas automatizadas Opticruise/I-Shift.',
    baseSalary: 600000,
    pin: '123456',
    status: 'ativo',
    hireDate: '2022-06-01',
    hiredBy: 'Eng. Mário Silva · Chefe de Manutenção',
    supervisorName: 'Eng. Mário Silva',
    supervisorRole: 'Chefe de Manutenção & Oficina CMMS (MEC-001)',
    workSector: 'Oficina Central de Pesados & Manutenção Mecânica CMMS (Viana)',
    contractType: 'INDETERMINADO',
    idDocumentNumber: '008928105LA062',
    nifNumber: '5008928107',
    inssNumber: 'INSS-591031-08',
    bankName: 'Banco de Fomento Angola (BFA)',
    iban: 'AO06.0006.0000.9102.3819.4920.6',
    medicalExamStatus: 'APTO',
    medicalExamDate: '2026-05-18',
    medicalExamExpiryDate: '2027-05-18',
    vacationDaysEntitled: 22,
    vacationDaysTaken: 11,
    vacationDaysRemaining: 11,
    documentsChecklist: {
      bi: true,
      nif: true,
      criminalRecord: true,
      academicCertificate: true,
      medicalAptitude: true,
      signedContract: true,
      inssRegistered: true,
    },
  },
  {
    id: 'user-tech-vitor-cerqueira',
    employeeNumber: 'MEC-004',
    name: 'Vítor Cerqueira',
    email: 'vitor.cerqueira@nexxus.ao',
    phone: '+244 925 663 304',
    role: 'chefe_oficina',
    roleTitle: 'Eletricista Auto 24V, Tacógrafo Digital & Diagnóstico OBD/CANbus',
    department: 'Oficina & Manutenção Pesados',
    avatarInitials: 'VC',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    allowedModules: ['manutencao', 'checklist', 'pneus'],
    allowedViews: ['workbench'],
    defaultModule: 'manutencao',
    defaultView: 'workbench',
    scopeLabel: 'Oficina CMMS · Eletricista & Tacógrafo',
    scopeDescription: 'Diagnóstico OBD/DTC com scanner industrial, calibração de tacógrafo digital e cablagens 24V.',
    baseSalary: 480000,
    pin: '123456',
    status: 'ativo',
    hireDate: '2023-09-10',
    hiredBy: 'Eng. Mário Silva · Chefe de Manutenção',
    supervisorName: 'Eng. Mário Silva',
    supervisorRole: 'Chefe de Manutenção & Oficina CMMS (MEC-001)',
    workSector: 'Oficina Central de Pesados & Manutenção Mecânica CMMS (Viana)',
    contractType: 'INDETERMINADO',
    idDocumentNumber: '009928106LA073',
    nifNumber: '5009928108',
    inssNumber: 'INSS-691032-09',
    bankName: 'Banco BIC Angola',
    iban: 'AO06.0051.0000.8201.3910.4820.7',
    medicalExamStatus: 'APTO',
    medicalExamDate: '2026-08-22',
    medicalExamExpiryDate: '2027-08-22',
    vacationDaysEntitled: 22,
    vacationDaysTaken: 6,
    vacationDaysRemaining: 16,
    documentsChecklist: {
      bi: true,
      nif: true,
      criminalRecord: true,
      academicCertificate: true,
      medicalAptitude: true,
      signedContract: true,
      inssRegistered: true,
    },
  },
  {
    id: 'user-tech-joao-matos',
    employeeNumber: 'MEC-005',
    name: 'João Matos',
    email: 'joao.matos@nexxus.ao',
    phone: '+244 926 554 405',
    role: 'chefe_oficina',
    roleTitle: 'Técnico Mecânico Multimarca, Suspensão Pneumática & Transmissão',
    department: 'Oficina & Manutenção Pesados',
    avatarInitials: 'JM',
    badgeColor: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
    allowedModules: ['manutencao', 'checklist', 'pneus'],
    allowedViews: ['workbench'],
    defaultModule: 'manutencao',
    defaultView: 'workbench',
    scopeLabel: 'Oficina CMMS · Mecânico Multimarca',
    scopeDescription: 'Manutenção de eixos, substituição de foles de suspensão a ar, calibração de 5ª roda e alinhamento.',
    baseSalary: 420000,
    pin: '123456',
    status: 'ativo',
    hireDate: '2024-01-15',
    hiredBy: 'Eng. Mário Silva · Chefe de Manutenção',
    supervisorName: 'Eng. Mário Silva',
    supervisorRole: 'Chefe de Manutenção & Oficina CMMS (MEC-001)',
    workSector: 'Oficina Central de Pesados & Manutenção Mecânica CMMS (Viana)',
    contractType: 'INDETERMINADO',
    idDocumentNumber: '010928107LA084',
    nifNumber: '5010928109',
    inssNumber: 'INSS-791033-10',
    bankName: 'Banco Millennium Atlântico (BMA)',
    iban: 'AO06.0055.0000.7301.2910.5820.8',
    medicalExamStatus: 'APTO',
    medicalExamDate: '2026-01-20',
    medicalExamExpiryDate: '2027-01-20',
    vacationDaysEntitled: 22,
    vacationDaysTaken: 4,
    vacationDaysRemaining: 18,
    documentsChecklist: {
      bi: true,
      nif: true,
      criminalRecord: true,
      academicCertificate: true,
      medicalAptitude: true,
      signedContract: true,
      inssRegistered: true,
    },
  },
  {
    id: 'user-aux-antonio',
    employeeNumber: 'AUX-001',
    name: 'António Kapita',
    email: 'antonio.kapita@nexxus.ao',
    phone: '+244 928 111 444',
    role: 'operacoes',
    roleTitle: 'Ajudante de Carga & Estivador de Pátio',
    department: 'Operações & Logística',
    avatarInitials: 'AK',
    badgeColor: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
    allowedModules: [],
    allowedViews: [],
    defaultModule: 'frota',
    defaultView: 'workbench',
    scopeLabel: 'Apenas Registo RH (Sem Acesso ERP)',
    scopeDescription: 'Colaborador registado para assiduidade manual, folha salarial IRT e medicina no trabalho. Não possui login nem credenciais no sistema.',
    baseSalary: 220000,
    hasSystemAccess: false,
    accessLevel: 'sem_acesso',
    status: 'ativo',
    hireDate: '2024-02-01',
    hiredBy: 'Dra. Nair Cassoma (RH-001)',
    supervisorName: 'Carlos Bento',
    supervisorRole: 'Coordenador Geral de Operações & Tráfego (OPE-001)',
    workSector: 'Pátio de Cargas & Armazém de Trânsito — Viana',
    contractType: 'INDETERMINADO',
    idDocumentNumber: '007182910LA044',
    nifNumber: '5007182910',
    inssNumber: 'INSS-441029-07',
    bankName: 'Banco Sol',
    iban: 'AO06.0044.0000.1192.8391.0291.1',
    medicalExamStatus: 'APTO',
    medicalExamDate: '2026-02-10',
    medicalExamExpiryDate: '2027-02-10',
    vacationDaysEntitled: 22,
    vacationDaysTaken: 0,
    vacationDaysRemaining: 22,
    documentsChecklist: {
      bi: true,
      nif: true,
      criminalRecord: true,
      academicCertificate: true,
      medicalAptitude: true,
      signedContract: true,
      inssRegistered: true,
    },
  },
];

// O estado inicial por defeito pode ser o Modo Fundador (Apenas Director Geral) conforme solicitado no Ponto 6:
export const INITIAL_EMPLOYEES: NexxusUser[] = [ROOT_DIRECTOR_GENERAL];

class EmployeeService {
  private employees: NexxusUser[] = [];
  private listeners: Set<() => void> = new Set();
  private isCloudSyncing = false;
  private hasSnapshotListener = false;

  constructor() {
    this.loadFromStorage();
    onAuthenticatedCloudSync(() => this.initFirestoreSync());
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify() {
    this.listeners.forEach((cb) => cb());
  }

  private async initFirestoreSync() {
    if (!auth.currentUser || this.isCloudSyncing) return;
    this.isCloudSyncing = true;
    try {
      const snap = await getDocs(collection(dbFirestore, 'employees'));
      if (snap.empty) {
        // Primeira inicialização na Cloud
        const batch = writeBatch(dbFirestore);
        const seedItems = this.employees.length > 0 ? this.employees : INITIAL_EMPLOYEES;
        seedItems.forEach((emp) => {
          const ref = doc(dbFirestore, 'employees', emp.id);
          batch.set(ref, JSON.parse(JSON.stringify(emp)), { merge: true });
        });
        await batch.commit();
      } else {
        // Carregar colaboradores do banco de dados na Cloud
        this.employees = snap.docs.map((d) => d.data() as NexxusUser);
        this.saveToStorage();
        this.notify();
      }

      // Escuta em tempo real
      if (!this.hasSnapshotListener) {
        this.hasSnapshotListener = true;
        onSnapshot(collection(dbFirestore, 'employees'), (snapshot) => {
          if (!snapshot.empty) {
            this.employees = snapshot.docs.map((d) => d.data() as NexxusUser);
            this.saveToStorage();
            this.notify();
          }
        });
      }
    } catch (err) {
      console.debug('EmployeeService cloud sync notice:', err);
    } finally {
      this.isCloudSyncing = false;
    }
  }

  private loadFromStorage() {
    try {
      const stored = localStorage.getItem(EMPLOYEES_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.employees = parsed.map((e: NexxusUser) => {
            if (e.hasSystemAccess === undefined) {
              const noAccess = e.employeeNumber?.startsWith('AUX-') || e.accessLevel === 'sem_acesso';
              return {
                ...e,
                hasSystemAccess: !noAccess,
                accessLevel: noAccess ? 'sem_acesso' : (e.allowedModules?.length >= 15 ? 'pleno' : 'parcial'),
              };
            }
            return e;
          });
          // Fonte Única de Verdade (SSOT): Garante que todos os técnicos de manutenção CMMS
          // constem no RH (Módulo 12), evitando silos de dados entre oficina e contabilidade
          let merged = false;
          for (const staff of DEMO_STAFF_PRESET) {
            const exists = this.employees.some(
              (e) => e.id === staff.id || e.employeeNumber === staff.employeeNumber
            );
            if (!exists) {
              this.employees.push(staff);
              merged = true;
            }
          }
          if (merged) {
            this.saveToStorage();
          }
          return;
        }
      }
    } catch {
      // Ignore parse failure
    }
    this.employees = [...DEMO_STAFF_PRESET];
    this.saveToStorage();
  }

  private saveToStorage() {
    try {
      localStorage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify(this.employees));
    } catch {
      // Ignore
    }
  }

  public getAll(): NexxusUser[] {
    if (this.employees.length === 0) {
      this.loadFromStorage();
    }
    return [...this.employees];
  }

  public getById(id: string): NexxusUser | undefined {
    return this.getAll().find((u) => u.id === id);
  }

  public getByEmployeeNumber(empNumber: string): NexxusUser | undefined {
    if (!empNumber) return undefined;
    const cleanNumber = empNumber.trim().toUpperCase();
    return this.getAll().find((u) => u.employeeNumber?.trim().toUpperCase() === cleanNumber);
  }

  public findByEmailOrNumber(identifier: string): NexxusUser | undefined {
    if (!identifier) return undefined;
    const clean = identifier.trim().toLowerCase();
    return this.getAll().find(
      (u) =>
        u.employeeNumber?.toLowerCase() === clean ||
        u.email?.toLowerCase() === clean ||
        u.name?.toLowerCase().includes(clean)
    );
  }

  public suggestNextEmployeeNumber(roleKey: string): string {
    const prefix =
      roleKey === 'motorista'
        ? 'MOT'
        : roleKey === 'rh'
        ? 'RH'
        : roleKey === 'comercial'
        ? 'COM'
        : roleKey === 'operacoes'
        ? 'OPE'
        : roleKey === 'chefe_oficina' || roleKey === 'mecanico'
        ? 'MEC'
        : 'NX';

    const existingWithPrefix = this.getAll().filter((u) =>
      u.employeeNumber?.toUpperCase().startsWith(prefix)
    );
    const nextSeq = existingWithPrefix.length + 1;
    return `${prefix}-${nextSeq.toString().padStart(3, '0')}`;
  }

  public resetToFounderMode(): NexxusUser[] {
    this.employees = [{ ...ROOT_DIRECTOR_GENERAL }];
    this.saveToStorage();
    return [...this.employees];
  }

  public loadDemoPreset(): NexxusUser[] {
    this.employees = [...DEMO_STAFF_PRESET];
    this.saveToStorage();
    return [...this.employees];
  }

  public isFounderOnly(): boolean {
    const all = this.getAll();
    return all.length === 1 && all[0].role === 'diretor_geral';
  }

  public canManageCredentials(user?: NexxusUser | null): boolean {
    return isRhOrDirector(user);
  }

  public generateUniqueSecureCode(roleKey?: string, employeeNumber?: string): string {
    // Gera um código único seguro e individual para o colaborador
    const existingPins = new Set(this.getAll().map((u) => u.pin).filter(Boolean));
    for (let attempts = 0; attempts < 100; attempts++) {
      const randomNum = Math.floor(100000 + Math.random() * 900000).toString();
      if (!existingPins.has(randomNum) && randomNum !== '123456') {
        return randomNum;
      }
    }
    return Math.floor(200000 + Math.random() * 799999).toString();
  }

  public authenticate(employeeNumberOrIdentifier: string, pin: string): { user: NexxusUser; mustChangePassword: boolean } {
    if (!employeeNumberOrIdentifier || !employeeNumberOrIdentifier.trim()) {
      throw new Error('Por favor introduza o Número de Funcionário (ID de Acesso).');
    }
    const cleanId = employeeNumberOrIdentifier.trim().toUpperCase();
    const cleanRaw = employeeNumberOrIdentifier.trim().toLowerCase();
    
    const user = this.getAll().find(
      (u) =>
        u.employeeNumber?.trim().toUpperCase() === cleanId ||
        u.email?.trim().toLowerCase() === cleanRaw
    );

    if (!user) {
      throw new Error(`Colaborador com ID de acesso "${cleanId}" não se encontra registado.`);
    }

    if (user.status === 'inativo' || user.status === 'suspenso') {
      throw new Error(`A conta do colaborador ${user.name} (${user.employeeNumber}) está ${user.status}. Contacte a Direção Geral.`);
    }

    // Ponto 1: Validação de Acesso ao Sistema (Apenas Registo vs Com Acesso)
    if (user.hasSystemAccess === false) {
      throw new Error(
        `Acesso Recusado: O colaborador ${user.name} (${user.employeeNumber}) está cadastrado exclusivamente para registo administrativo/laboral e não possui permissões de acesso ao sistema ERP. Contacte o Departamento de Recursos Humanos (RH) para ativação de credenciais.`
      );
    }

    if (!user.pin || user.pin.trim() === '') {
      throw new Error(
        `O colaborador ${user.name} (${user.employeeNumber}) não possui palavra-passe ativa atribuída. Solicite a emissão do Código Único ao Gabinete de Recursos Humanos (RH).`
      );
    }

    const expectedPin = user.pin;
    if (expectedPin !== pin.trim()) {
      throw new Error(`Código Único / Palavra-passe incorreta para ${user.name} (${user.employeeNumber}).`);
    }

    return { user, mustChangePassword: !!user.mustChangePassword };
  }

  public resetEmployeePassword(params: {
    employeeId: string;
    newPin: string;
    operator?: NexxusUser | null;
    mustChangePassword?: boolean;
  }): NexxusUser {
    if (params.operator && !this.canManageCredentials(params.operator)) {
      throw new Error(
        `Ação Não Autorizada: O utilizador ${params.operator.name} (${params.operator.roleTitle}) não pertence aos Recursos Humanos nem à Direção Geral. Apenas o RH pode atribuir ou restaurar palavras-passe.`
      );
    }
    const cleanPin = params.newPin?.trim();
    if (!cleanPin || cleanPin.length < 4) {
      throw new Error('A palavra-passe / código único deve conter pelo menos 4 caracteres.');
    }
    const opLabel = params.operator
      ? `${params.operator.name} (${params.operator.employeeNumber || params.operator.roleTitle})`
      : 'Gabinete de Recursos Humanos';

    const emp = this.getById(params.employeeId);
    if (!emp) throw new Error('Colaborador não encontrado.');

    return this.updateEmployee(params.employeeId, {
      pin: cleanPin,
      hasSystemAccess: true,
      accessLevel: emp.accessLevel === 'sem_acesso' ? 'parcial' : (emp.accessLevel || 'parcial'),
      mustChangePassword: params.mustChangePassword !== undefined ? params.mustChangePassword : true,
      credentialAssignedBy: opLabel,
      credentialAssignedAt: new Date().toISOString(),
    });
  }

  public toggleEmployeeSystemAccess(params: {
    employeeId: string;
    hasAccess: boolean;
    operator?: NexxusUser | null;
    initialPin?: string;
    allowedModules?: (ModuleId | 'core')[];
    accessLevel?: 'parcial' | 'pleno';
  }): NexxusUser {
    if (params.operator && !this.canManageCredentials(params.operator)) {
      throw new Error(
        'Ação Não Autorizada: Apenas o Gestor de Recursos Humanos ou a Direção Geral podem alterar o estatuto de acesso ao sistema.'
      );
    }
    const emp = this.getById(params.employeeId);
    if (!emp) throw new Error('Colaborador não encontrado.');

    const opLabel = params.operator
      ? `${params.operator.name} (${params.operator.employeeNumber || params.operator.roleTitle})`
      : 'Gabinete de Recursos Humanos';

    if (!params.hasAccess) {
      // Revogar acesso ao sistema (tornar apenas registo RH)
      return this.updateEmployee(params.employeeId, {
        hasSystemAccess: false,
        accessLevel: 'sem_acesso',
        pin: '',
        mustChangePassword: false,
        scopeLabel: 'Apenas Registo RH (Sem Acesso ERP)',
        scopeDescription: 'Colaborador registado para arquivo e folha de pessoal. Sem credenciais de acesso ao sistema.',
        allowedModules: [],
        credentialAssignedBy: `Acesso revogado por ${opLabel}`,
        credentialAssignedAt: new Date().toISOString(),
      });
    } else {
      // Conceder acesso ao sistema
      const pinToUse = params.initialPin?.trim() || this.generateUniqueSecureCode(emp.role, emp.employeeNumber);
      const deptConfig = DEPARTMENT_CONFIGS[emp.role] || DEPARTMENT_CONFIGS.operacoes;
      const modules = params.allowedModules || (emp.allowedModules && emp.allowedModules.length > 0 ? emp.allowedModules : deptConfig.allowedModules);
      const level = params.accessLevel || (modules.length >= 15 ? 'pleno' : 'parcial');

      return this.updateEmployee(params.employeeId, {
        hasSystemAccess: true,
        accessLevel: level,
        pin: pinToUse,
        mustChangePassword: true,
        allowedModules: modules,
        allowedViews: deptConfig.allowedViews,
        defaultModule: deptConfig.defaultModule,
        defaultView: deptConfig.defaultView,
        scopeLabel: deptConfig.scopeLabel,
        scopeDescription: deptConfig.scopeDescription,
        credentialAssignedBy: opLabel,
        credentialAssignedAt: new Date().toISOString(),
      });
    }
  }

  public completeFirstPasswordChange(userId: string, newPin: string): NexxusUser {
    if (!newPin || newPin.trim().length < 4) {
      throw new Error('A nova palavra-passe deve conter pelo menos 4 caracteres.');
    }
    if (newPin.trim() === '123456') {
      throw new Error('A nova palavra-passe não pode ser o PIN provisório (123456). Escolha uma combinação segura.');
    }
    return this.updateUser(userId, {
      pin: newPin.trim(),
      mustChangePassword: false,
    });
  }

  public hireRhPersonnel(params: {
    name: string;
    employeeNumber?: string;
    roleTitle?: string;
    phone?: string;
    baseSalary?: number;
    pin: string;
    hiredBy?: string;
  }): Promise<NexxusUser> {
    const empNumber = params.employeeNumber?.trim().toUpperCase() || this.suggestNextEmployeeNumber('rh');
    return this.registerEmployee({
      name: params.name,
      employeeNumber: empNumber,
      roleKey: 'rh',
      roleTitle: params.roleTitle || 'Técnico de Recursos Humanos & Pessoal',
      email: `${params.name.toLowerCase().replace(/\s+/g, '.')}@nexxus.ao`,
      phone: params.phone,
      baseSalary: params.baseSalary || 650000,
      hasSystemAccess: true,
      accessLevel: 'parcial',
      pin: params.pin,
      hiredBy: params.hiredBy || 'Eliseu Makai · Diretor Geral',
    });
  }

  public async registerEmployee(params: {
    name: string;
    employeeNumber: string;
    roleKey: string;
    email?: string;
    phone?: string;
    roleTitle?: string;
    baseSalary?: number;
    hasSystemAccess?: boolean;
    accessLevel?: 'sem_acesso' | 'parcial' | 'pleno';
    pin?: string;
    customAllowedModules?: (ModuleId | 'core')[];
    hiredBy?: string;
    driverDetails?: {
      licenseNumber: string;
      tachographCardNumber: string;
      camExpiryDate?: string;
      assignedVehicleId?: string;
    };
  }): Promise<NexxusUser> {
    const config = DEPARTMENT_CONFIGS[params.roleKey] || DEPARTMENT_CONFIGS.operacoes;

    const initials = params.name
      .split(' ')
      .filter(Boolean)
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'NX';

    const cleanEmpNumber = params.employeeNumber.trim().toUpperCase();
    const cleanName = params.name.trim();
    const emailToUse = params.email?.trim() || `${cleanEmpNumber.toLowerCase()}@nexxus.ao`;

    const hasAccess = params.hasSystemAccess !== false;
    const finalAccessLevel = !hasAccess
      ? 'sem_acesso'
      : (params.accessLevel || (params.customAllowedModules && params.customAllowedModules.length < 15 ? 'parcial' : (config.allowedModules.length >= 15 ? 'pleno' : 'parcial')));

    const finalPin = !hasAccess
      ? ''
      : (params.pin?.trim() || this.generateUniqueSecureCode(params.roleKey, cleanEmpNumber));

    const finalAllowedModules = !hasAccess
      ? []
      : (params.customAllowedModules || config.allowedModules);

    const finalScopeLabel = !hasAccess
      ? 'Apenas Registo RH (Sem Acesso ERP)'
      : config.scopeLabel;

    const finalScopeDescription = !hasAccess
      ? 'Colaborador registado para efeitos de contrato, assiduidade física e folha salarial IRT. Sem acesso ao sistema informático.'
      : config.scopeDescription;

    const newEmp: NexxusUser = {
      id: `emp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      employeeNumber: cleanEmpNumber,
      name: cleanName,
      email: emailToUse,
      phone: params.phone?.trim() || '',
      role: config.role,
      roleTitle: params.roleTitle?.trim() || config.roleTitle,
      department: config.department,
      avatarInitials: initials,
      badgeColor: !hasAccess ? 'bg-slate-500/20 text-slate-300 border-slate-500/30' : config.badgeColor,
      hasSystemAccess: hasAccess,
      accessLevel: finalAccessLevel,
      credentialAssignedBy: hasAccess ? (params.hiredBy || 'Gabinete de Recursos Humanos') : undefined,
      credentialAssignedAt: hasAccess ? new Date().toISOString() : undefined,
      allowedModules: finalAllowedModules,
      allowedViews: !hasAccess ? [] : config.allowedViews,
      defaultModule: config.defaultModule,
      defaultView: config.defaultView,
      scopeLabel: finalScopeLabel,
      scopeDescription: finalScopeDescription,
      baseSalary: params.baseSalary || (config.role === 'motorista' ? 450000 : 500000),
      pin: finalPin,
      status: 'ativo',
      hireDate: new Date().toISOString().slice(0, 10),
      hiredBy: params.hiredBy || 'Direção Geral NEXXUS',
      supervisorName:
        config.role === 'motorista' || config.role === 'chefe_oficina'
          ? 'Carlos Bento'
          : config.role === 'diretor_geral'
          ? 'Conselho de Administração / Assembleia Geral'
          : 'Eliseu Makai',
      supervisorRole:
        config.role === 'motorista' || config.role === 'chefe_oficina'
          ? 'Coordenador Geral de Operações & Frota (OPE-001)'
          : config.role === 'diretor_geral'
          ? 'Órgão de Governação Central & Acionistas'
          : 'Diretor Geral Executivo & Soberano (NX-001)',
      workSector:
        config.role === 'motorista'
          ? 'Corredores Rodoviários Nacionais & Longo Curso (TIR)'
          : config.role === 'chefe_oficina'
          ? 'Oficina Central de Pesados & Manutenção Mecânica CMMS (Viana)'
          : config.role === 'comercial'
          ? 'Secretaria Comercial, Gestão de Clientes & Faturação AGT'
          : config.role === 'rh'
          ? 'Gabinete de Recursos Humanos, Dossiês & Medicina Ocupacional'
          : config.role === 'operacoes'
          ? 'Torre de Controlo Operacional, Despacho & Telemetria CANbus/GPS'
          : 'Direção Executiva & Governação Central',
      mustChangePassword: hasAccess,
      contractType: 'INDETERMINADO',
      medicalExamStatus: 'APTO',
      medicalExamDate: new Date().toISOString().slice(0, 10),
      medicalExamExpiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      vacationDaysEntitled: 22,
      vacationDaysTaken: 0,
      vacationDaysRemaining: 22,
      documentsChecklist: {
        bi: true,
        nif: true,
        criminalRecord: true,
        academicCertificate: true,
        medicalAptitude: true,
        signedContract: true,
        inssRegistered: true,
      },
      driverDetails: params.driverDetails,
    };

    // Check if number is already in use, if so update or append
    const existingIndex = this.employees.findIndex(
      (e) => e.employeeNumber?.toUpperCase() === newEmp.employeeNumber
    );

    if (existingIndex >= 0) {
      this.employees[existingIndex] = newEmp;
    } else {
      this.employees.unshift(newEmp);
    }

    this.saveToStorage();
    this.notify();

    // Persistência imediata no Banco de Dados em Nuvem Firestore
    try {
      await setDoc(doc(dbFirestore, 'employees', newEmp.id), JSON.parse(JSON.stringify(newEmp)), {
        merge: true,
      });
      // Registo correlacionado com identificador
      await correlatedDataService.saveRecord({
        originModule: 'recursos_humanos',
        originTab: 'Colaboradores_&_Acessos',
        recordType: 'colaborador',
        title: `${newEmp.name} (${newEmp.employeeNumber})`,
        data: newEmp,
        author: {
          id: 'user-rh',
          name: 'Recursos Humanos',
          role: 'rh',
          origin_type: 'user',
        },
        customId: newEmp.id,
        crossReference: {
          driver_id: newEmp.id,
          driver_name: newEmp.name,
          tags: ['colaborador', newEmp.role, newEmp.department],
        },
      });
    } catch (e) {
      console.warn('Erro ao sincronizar colaborador com Firestore:', e);
    }

    // If registered as motorista, also sync with Driver in storage so it participates in operational dispatch
    if (newEmp.role === 'motorista') {
      try {
        await db.saveDriver({
          id: `drv-${newEmp.id}`,
          name: newEmp.name,
          licenseNumber: newEmp.driverDetails?.licenseNumber || 'AO-00000-C+E',
          tachographCardNumber: newEmp.driverDetails?.tachographCardNumber || `AO-${newEmp.employeeNumber}`,
          cardExpiryDate: '2029-12-31',
          camExpiryDate: newEmp.driverDetails?.camExpiryDate || '2029-12-31',
          status: 'disponivel',
          drivingHoursToday: 0,
          drivingHoursWeekly: 0,
          restTimeHoursToday: 11,
          safetyScore: 100,
          baseSalaryEur: newEmp.baseSalary,
          assignedVehicleId: newEmp.driverDetails?.assignedVehicleId,
        });
      } catch (err) {
        console.error('Failed to sync driver to db:', err);
      }
    }

    return newEmp;
  }

  public deleteEmployee(id: string): void {
    this.employees = this.employees.filter((e) => e.id !== id);
    this.saveToStorage();
    this.notify();
    deleteDoc(doc(dbFirestore, 'employees', id)).catch((e) =>
      console.warn('Erro ao eliminar colaborador no Firestore:', e)
    );
  }

  public updateEmployee(id: string, updates: Partial<NexxusUser>): NexxusUser {
    const idx = this.employees.findIndex((e) => e.id === id);
    if (idx < 0) throw new Error('Colaborador não encontrado');
    const updatedEmp = { ...this.employees[idx], ...updates };
    this.employees[idx] = updatedEmp;
    this.saveToStorage();
    this.notify();
    setDoc(doc(dbFirestore, 'employees', id), JSON.parse(JSON.stringify(updatedEmp)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao atualizar colaborador no Firestore:', e));

    // Sincronização bidirecional RH -> Operações (A.2): propaga IBAN, banco, salário e carta ao Driver
    if (updatedEmp.role === 'motorista') {
      db.getDrivers()
        .then((drivers) => {
          const match = drivers.find(
            (d) =>
              d.employeeId === updatedEmp.id ||
              d.id === `drv-${updatedEmp.id}` ||
              (d.employeeNumber &&
                d.employeeNumber.toUpperCase() === updatedEmp.employeeNumber?.toUpperCase()) ||
              d.name.trim().toLowerCase() === updatedEmp.name.trim().toLowerCase()
          );
          if (match) {
            db.saveDriver({
              ...match,
              employeeId: updatedEmp.id,
              employeeNumber: updatedEmp.employeeNumber,
              name: updatedEmp.name,
              iban: updatedEmp.iban ?? match.iban,
              bankName: updatedEmp.bankName ?? match.bankName,
              baseSalaryEur: updatedEmp.baseSalary ?? match.baseSalaryEur,
              licenseNumber: updatedEmp.driverDetails?.licenseNumber || match.licenseNumber,
              tachographCardNumber:
                updatedEmp.driverDetails?.tachographCardNumber || match.tachographCardNumber,
              camExpiryDate: updatedEmp.driverDetails?.camExpiryDate || match.camExpiryDate,
              medicalExamExpiryDate:
                updatedEmp.medicalExamExpiryDate || match.medicalExamExpiryDate,
            }).catch(() => {});
          }
        })
        .catch(() => {});
    }

    return updatedEmp;
  }

  public updateUser(id: string, updates: Partial<NexxusUser>): NexxusUser {
    return this.updateEmployee(id, updates);
  }

  public getEmployees(): NexxusUser[] {
    return this.getAll();
  }

  /**
   * Obtém todos os técnicos e mecânicos disponíveis para o CMMS.
   * Integra diretamente os colaboradores registados nos Recursos Humanos (RH)
   * que pertençam à Oficina, Manutenção ou possuam cargo técnico/mecânico,
   * combinando com a equipa de mestres especialistas da oficina.
   */
  public getTechnicians(): CmmsTechnician[] {
    const employees = this.getAll();

    // Filtra colaboradores que são da oficina/manutenção ou têm função mecânica/técnica
    const isWorkshopTech = (u: NexxusUser) => {
      if (u.role === 'chefe_oficina') return true;
      const dept = (u.department || '').toLowerCase();
      const title = (u.roleTitle || '').toLowerCase();
      const empNum = (u.employeeNumber || '').toUpperCase();
      return (
        dept.includes('oficina') ||
        dept.includes('manuten') ||
        dept.includes('mecanic') ||
        title.includes('mecân') ||
        title.includes('mecan') ||
        title.includes('técn') ||
        title.includes('tecn') ||
        title.includes('oficina') ||
        title.includes('eletric') ||
        title.includes('pneu') ||
        title.includes('serralh') ||
        title.includes('lubrif') ||
        title.includes('soldad') ||
        title.includes('chefe') ||
        empNum.startsWith('MEC') ||
        empNum.startsWith('OFI')
      );
    };

    const techEmployees = employees.filter(isWorkshopTech);

    // Converte colaboradores registados do RH em técnicos oficiais do CMMS
    return techEmployees.map((emp) => {
      // Taxa horária da oficina baseada na categoria do colaborador ou vencimento base
      let hourly = 15000;
      if (emp.employeeNumber === 'MEC-001') hourly = 25000;
      else if (emp.employeeNumber === 'MEC-002') hourly = 15000;
      else if (emp.employeeNumber === 'MEC-003') hourly = 18000;
      else if (emp.employeeNumber === 'MEC-004') hourly = 14000;
      else if (emp.employeeNumber === 'MEC-005') hourly = 12000;
      else if (emp.baseSalary) {
        hourly = Math.max(12000, Math.round((emp.baseSalary / 176) * 2.2));
      }

      return {
        id: emp.id,
        name: emp.name,
        specialty: emp.roleTitle || 'Mecânico de Pesados & Manutenção',
        hourlyRateEur: hourly,
        hoursWorked: 4.5,
        employeeNumber: emp.employeeNumber,
        isRegisteredEmployee: true,
      };
    });
  }
}

export const employeeService = new EmployeeService();
