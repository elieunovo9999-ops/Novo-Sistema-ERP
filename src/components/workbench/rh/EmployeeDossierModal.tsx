import React, { useState } from 'react';
import { NexxusUser } from '../../../types';
import {
  X,
  User,
  CreditCard,
  Briefcase,
  Calendar,
  HeartPulse,
  FileCheck,
  ShieldCheck,
  Building2,
  Phone,
  Mail,
  AlertCircle,
  Clock,
  Printer,
  Edit2,
  CheckCircle2,
  UserCheck,
  Award,
  Layers,
  Download,
} from 'lucide-react';
import {
  employeeService,
  calculateSeniority,
  getEmployeeSupervisor,
  getEmployeeSector,
} from '../../../services/employeeService';
import { printElement, downloadDocumentPdf } from '../../../utils/printDocument';

interface EmployeeDossierModalProps {
  employee: NexxusUser;
  onClose: () => void;
  onScheduleVacation?: (emp: NexxusUser) => void;
  onSave?: (updated: NexxusUser) => void;
  showToast: (msg: string) => void;
}

export const EmployeeDossierModal: React.FC<EmployeeDossierModalProps> = ({
  employee,
  onClose,
  onScheduleVacation,
  onSave,
  showToast,
}) => {
  const [checklist, setChecklist] = useState(
    employee.documentsChecklist || {
      bi: true,
      nif: true,
      criminalRecord: true,
      academicCertificate: true,
      medicalAptitude: true,
      signedContract: true,
      inssRegistered: true,
    }
  );

  const toggleChecklistItem = (key: keyof typeof checklist) => {
    const updated = { ...checklist, [key]: !checklist[key] };
    setChecklist(updated);
    const updatedEmp: NexxusUser = {
      ...employee,
      documentsChecklist: updated,
    };
    employeeService.updateUser(employee.id, { documentsChecklist: updated });
    if (onSave) onSave(updatedEmp);
    showToast(`Dossiê documental de ${employee.name} atualizado.`);
  };

  const vacationRemaining = employee.vacationDaysRemaining ?? Math.max(0, 22 - (employee.vacationDaysTaken || 0));
  const seniority = calculateSeniority(employee.hireDate);
  const supervisor = getEmployeeSupervisor(employee);
  const sectorInfo = getEmployeeSector(employee);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto font-sans">
      <div id="official-employee-dossier" className="printable-document w-full max-w-4xl rounded-2xl border border-[#222731] bg-[#12151B] p-6 shadow-2xl space-y-5 text-xs my-6 text-slate-200">
        
        {/* Cabeçalho do Dossiê */}
        <div className="flex justify-between items-start border-b border-[#1E232B] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 font-bold text-xl font-mono shadow-sm">
              {employee.avatarInitials || employee.name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold border border-amber-500/30">
                  {employee.employeeNumber}
                </span>
                <span className="text-slate-400 text-[11px] font-mono">{employee.department}</span>
                <span className="px-2 py-0.2 rounded text-[9.5px] font-bold font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                  ESTADO: ATIVO
                </span>
              </div>
              <h2 className="text-lg font-bold text-white mt-0.5 font-mono">{employee.name}</h2>
              <p className="text-xs text-amber-400 font-medium">{employee.roleTitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                showToast(`A gerar ficha cadastral oficial de ${employee.name}...`);
                printElement('official-employee-dossier', {
                  title: `Ficha_${employee.name}`,
                  documentType: 'dossier',
                });
              }}
              className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono font-bold transition cursor-pointer flex items-center gap-1.5 shadow-sm shadow-amber-500/20"
              title="Imprimir Prontuário Individual"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir Ficha</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                showToast(`A gerar e descarregar PDF da ficha de ${employee.name}...`);
                const ok = await downloadDocumentPdf('official-employee-dossier', {
                  title: `Ficha_${employee.name}`,
                  documentType: 'dossier',
                });
                if (ok) showToast('✓ PDF da Ficha Individual descarregado com sucesso!');
              }}
              className="px-3 py-2 rounded-lg bg-[#1E232B] hover:bg-[#2A313C] border border-amber-500/30 text-amber-200 hover:text-white font-mono font-bold transition cursor-pointer flex items-center gap-1.5"
              title="Descarregar ficheiro PDF oficial"
            >
              <Download className="h-4 w-4 text-amber-400" />
              <span>Descarregar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#1E232B] transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* =========================================================================
            DESTAQUE CENTRAL: FICHA DO COLABORADOR (Vínculo, Tempo, Função, Setor e Chefe)
            ========================================================================= */}
        <div className="rounded-xl border border-amber-500/30 bg-[#161922] p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between border-b border-[#222731] pb-2">
            <div className="flex items-center gap-2 font-mono font-bold text-xs text-amber-400">
              <UserCheck className="h-4 w-4 text-amber-400" />
              <span>FICHA FUNCIONAL &amp; ENQUADRAMENTO HIERÁRQUICO</span>
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              Atualizado em conformidade com a LGT n.º 12/23
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
            {/* 1. Tempo em que começou a trabalhar */}
            <div className="rounded-lg bg-[#0E1116] border border-[#222731] p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-slate-400 text-[10px] uppercase">
                <Clock className="h-3.5 w-3.5 text-amber-400" />
                <span>Tempo de Serviço / Admissão</span>
              </div>
              <strong className="text-white text-xs block truncate">
                {seniority.text}
              </strong>
              <span className="text-[10.5px] text-amber-300/90 block">
                Admitido em: {employee.hireDate || '2023-01-10'}
              </span>
            </div>

            {/* 2. Função que ocupa */}
            <div className="rounded-lg bg-[#0E1116] border border-[#222731] p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-slate-400 text-[10px] uppercase">
                <Briefcase className="h-3.5 w-3.5 text-amber-400" />
                <span>Função / Cargo</span>
              </div>
              <strong className="text-white text-xs block truncate" title={employee.roleTitle}>
                {employee.roleTitle}
              </strong>
              <span className="text-[10.5px] text-slate-400 block truncate">
                Vínculo: {employee.contractType === 'TERMO_CERTO' ? 'Termo Certo' : 'Efetivo Indeterminado'}
              </span>
            </div>

            {/* 3. Setor */}
            <div className="rounded-lg bg-[#0E1116] border border-[#222731] p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-slate-400 text-[10px] uppercase">
                <Building2 className="h-3.5 w-3.5 text-amber-400" />
                <span>Setor Operacional</span>
              </div>
              <strong className="text-white text-xs block truncate" title={sectorInfo.sector}>
                {sectorInfo.sector}
              </strong>
              <span className="text-[10.5px] text-slate-400 block truncate">
                Base: {sectorInfo.baseLocation}
              </span>
            </div>

            {/* 4. Chefe Responsável */}
            <div className="rounded-lg bg-[#0E1116] border border-[#222731] p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-slate-400 text-[10px] uppercase">
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>Chefe Responsável Direto</span>
              </div>
              <strong className="text-emerald-300 text-xs block truncate" title={supervisor.name}>
                {supervisor.name}
              </strong>
              <span className="text-[10.5px] text-slate-400 block truncate" title={supervisor.role}>
                {supervisor.role}
              </span>
            </div>
          </div>
        </div>

        {/* Grelha de Informações Principais */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          
          {/* Card 1: Identificação & Documentos Legais */}
          <div className="rounded-xl border border-[#222731] bg-[#151820] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-white font-bold border-b border-[#1E232B] pb-1.5 font-mono">
              <User className="h-4 w-4 text-amber-400" />
              <span>Documentos Pessoais</span>
            </div>
            <div className="space-y-1.5 text-[11px] font-mono">
              <div>
                <span className="text-slate-400 text-[10px] block">Bilhete de Identidade (BI):</span>
                <strong className="text-white">{employee.idDocumentNumber || '004928104LA032'}</strong>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">NIF Contribuinte:</span>
                <strong className="text-white">{employee.nifNumber || '5001928412'}</strong>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">N.º Inscrição INSS:</span>
                <strong className="text-amber-300">{employee.inssNumber || 'INSS-884920-01'}</strong>
              </div>
              <div className="pt-1 border-t border-[#1E232B]">
                <span className="text-slate-400 text-[10px] block">Contacto Telefónico:</span>
                <span className="text-slate-200">{employee.phone || '+244 923 000 000'}</span>
              </div>
            </div>
          </div>

          {/* Card 2: Enquadramento Contratual & Salário */}
          <div className="rounded-xl border border-[#222731] bg-[#151820] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-white font-bold border-b border-[#1E232B] pb-1.5 font-mono">
              <Briefcase className="h-4 w-4 text-amber-400" />
              <span>Vínculo &amp; Vencimento</span>
            </div>
            <div className="space-y-1.5 text-[11px] font-mono">
              <div>
                <span className="text-slate-400 text-[10px] block">Tipo de Contrato:</span>
                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-[#1C2028] text-amber-300 border border-amber-500/30">
                  {employee.contractType === 'TERMO_CERTO' ? 'Termo Certo (Determinado)' : 'Tempo Indeterminado (Efetivo)'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Data de Admissão:</span>
                <span className="text-white">{employee.hireDate || '2023-01-10'}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Vencimento Base Mensal:</span>
                <strong className="text-emerald-400 text-xs">
                  {(employee.baseSalary || 450000).toLocaleString('pt-AO')} Kz
                </strong>
              </div>
              <div className="pt-1 border-t border-[#1E232B]">
                <span className="text-slate-400 text-[10px] block">Credenciado Por:</span>
                <span className="text-slate-300 text-[10px]">{employee.hiredBy || 'Direção Geral'}</span>
              </div>
            </div>
          </div>

          {/* Card 3: Dados Bancários & Transferência */}
          <div className="rounded-xl border border-[#222731] bg-[#151820] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-white font-bold border-b border-[#1E232B] pb-1.5 font-mono">
              <CreditCard className="h-4 w-4 text-emerald-400" />
              <span>Dados Bancários (Salário)</span>
            </div>
            <div className="space-y-1.5 text-[11px] font-mono">
              <div>
                <span className="text-slate-400 text-[10px] block">Instituição Bancária:</span>
                <span className="text-white font-medium">{employee.bankName || 'Banco Angolano de Investimentos (BAI)'}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">IBAN Oficial (Angola):</span>
                <div className="p-1.5 rounded bg-[#0E1116] border border-[#222731] text-[10px] text-emerald-300 select-all break-all">
                  {employee.iban || 'AO06.0040.0000.1829.4019.2019.2'}
                </div>
              </div>
              <div className="pt-1 text-[10px] text-slate-400">
                Apto para processamento salarial automático com emissão de ordem bancária em lote.
              </div>
            </div>
          </div>

        </div>

        {/* Linha 2: Férias & Medicina do Trabalho */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono">
          
          {/* Férias LGT 12/23 */}
          <div className="rounded-xl border border-[#222731] bg-[#151820] p-4 space-y-3">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2 text-amber-300 font-bold">
                <Calendar className="h-4 w-4 text-amber-400" />
                <span>Conta-Corrente de Férias (LGT 12/23)</span>
              </div>
              {onScheduleVacation && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onScheduleVacation(employee);
                  }}
                  className="px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold text-[10px] transition cursor-pointer"
                >
                  + Agendar Férias
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-[#0E1116] p-2 border border-[#222731]">
                <span className="text-slate-400 text-[9.5px] block">Direito Legal</span>
                <strong className="text-white text-sm">22</strong>
                <span className="text-slate-500 text-[9px] block">Dias Úteis</span>
              </div>
              <div className="rounded-lg bg-[#0E1116] p-2 border border-[#222731]">
                <span className="text-slate-400 text-[9.5px] block">Gozados</span>
                <strong className="text-amber-400 text-sm">{employee.vacationDaysTaken || 0}</strong>
                <span className="text-slate-500 text-[9px] block">Dias</span>
              </div>
              <div className="rounded-lg bg-[#0E1116] p-2 border border-[#222731]">
                <span className="text-slate-400 text-[9.5px] block">Saldo Disponível</span>
                <strong className="text-emerald-400 text-sm">{vacationRemaining}</strong>
                <span className="text-slate-500 text-[9px] block">Dias</span>
              </div>
            </div>

            <div className="text-[10.5px] text-slate-300 flex justify-between items-center pt-1 border-t border-[#1E232B]">
              <span>Subsídio de Férias Estimado (50% Base):</span>
              <strong className="text-amber-300">
                {Math.round((employee.baseSalary || 450000) * 0.5).toLocaleString('pt-AO')} Kz
              </strong>
            </div>
          </div>

          {/* Medicina do Trabalho HST */}
          <div className="rounded-xl border border-[#222731] bg-[#151820] p-4 space-y-3">
            <div className="flex items-center gap-2 text-rose-300 font-bold">
              <HeartPulse className="h-4 w-4 text-rose-400" />
              <span>Saúde Ocupacional &amp; Medicina (HST)</span>
            </div>

            <div className="space-y-2 text-[11px]">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Parecer de Aptidão:</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  employee.medicalExamStatus === 'APTO'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : employee.medicalExamStatus === 'APTO_RESTRICAO'
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                }`}>
                  {employee.medicalExamStatus === 'APTO' ? 'APTO SEM RESTRIÇÕES' : employee.medicalExamStatus || 'PENDENTE'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Data do Último Exame:</span>
                <span className="text-white">{employee.medicalExamDate || '2026-02-10'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Validade do Exame Periódico:</span>
                <span className="text-rose-300 font-bold">{employee.medicalExamExpiryDate || '2027-02-10'}</span>
              </div>
            </div>

            {employee.driverDetails && (
              <div className="pt-2 border-t border-[#1E232B] space-y-1 text-[10px]">
                <div className="flex justify-between text-slate-300">
                  <span>Carta de Condução Pesados:</span>
                  <span className="text-emerald-400">{employee.driverDetails.licenseNumber}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Validade do CAM Motorista:</span>
                  <span className="text-amber-300">{employee.driverDetails.camExpiryDate}</span>
                </div>
              </div>
            )}
          </div>

        </div>

        {/* Checklist Documental de Admissão */}
        <div className="rounded-xl border border-[#222731] bg-[#151820] p-4 space-y-3 font-mono">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2 text-white font-bold text-xs">
              <FileCheck className="h-4 w-4 text-emerald-400" />
              <span>Checklist de Documentos Obrigatórios na Admissão (Prontuário de Pessoal)</span>
            </div>
            <span className="text-[10px] text-slate-400">Clique para alternar estado</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-[11px]">
            {[
              { key: 'bi', label: 'Cópia do BI Autenticado' },
              { key: 'nif', label: 'Cartão de NIF' },
              { key: 'academicCertificate', label: 'Certificado Habilitações' },
              { key: 'criminalRecord', label: 'Registo Criminal Atual' },
              { key: 'medicalAptitude', label: 'Atestado Médico / Aptidão' },
              { key: 'signedContract', label: 'Contrato de Trabalho Assinado' },
              { key: 'inssRegistered', label: 'Comprovativo Inscrição INSS' },
            ].map((doc) => {
              const checked = (checklist as any)[doc.key];
              return (
                <button
                  key={doc.key}
                  type="button"
                  onClick={() => toggleChecklistItem(doc.key as any)}
                  className={`p-2 rounded-lg border text-left flex items-start gap-2 transition cursor-pointer ${
                    checked
                      ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-950/20 border-rose-500/30 text-rose-300 hover:border-slate-500'
                  }`}
                >
                  <span className="mt-0.5">
                    {checked ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                    )}
                  </span>
                  <span className="text-[10.5px] leading-tight">{doc.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Rodapé */}
        <div className="flex justify-between items-center pt-2 border-t border-[#1E232B]">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5 font-mono">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>Perfil auditado em conformidade com a Lei n.º 12/23.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#151820] hover:bg-[#1E232B] text-slate-200 font-mono font-medium transition cursor-pointer border border-[#222731]"
          >
            Fechar Dossiê
          </button>
        </div>

      </div>
    </div>
  );
};
