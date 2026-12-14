import React from 'react';
import { VacationRecord, NexxusUser } from '../../../types';
import { Printer, X, ShieldCheck, Calendar, DollarSign, Award, CheckCircle2, Download } from 'lucide-react';

interface VacationGuideModalProps {
  vacation: VacationRecord;
  employee?: NexxusUser;
  onClose: () => void;
  onPrint: () => void;
  onDownloadPdf?: () => void;
}

export const VacationGuideModal: React.FC<VacationGuideModalProps> = ({
  vacation,
  employee,
  onClose,
  onPrint,
  onDownloadPdf,
}) => {
  const returnDate = new Date(vacation.endDate);
  returnDate.setDate(returnDate.getDate() + 1);
  const formattedReturnDate = returnDate.toISOString().slice(0, 10);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-sky-500/40 bg-[#131C24] p-6 shadow-2xl space-y-5 font-sans text-xs my-6 text-slate-200">
        
        {/* Cabeçalho do Modal de Controlo */}
        <div className="flex justify-between items-center border-b border-[#26333F] pb-3">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-sky-500/20 text-sky-400 border border-sky-500/30">
              <Calendar className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-white">Guia Oficial de Gozo de Férias (LGT 12/23)</h3>
              <p className="text-[11px] text-slate-400">Emissão em conformidade com a legislação laboral de Angola</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#182430] transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* DOCUMENTO TIMBRADO IMPRESSO */}
        <div id="vacation-guide-printable" className="printable-document rounded-xl border border-slate-700 bg-white text-slate-900 p-6 space-y-4 shadow font-sans">
          
          {/* Topo Timbrado da Empresa */}
          <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
            <div>
              <h1 className="text-base font-black tracking-wider text-slate-950 uppercase">
                NEXXUS TRANSPORTE &amp; LOGÍSTICA, S.A.
              </h1>
              <p className="text-[10px] text-slate-600 font-mono">
                Direção de Recursos Humanos &amp; Departamento Pessoal
              </p>
              <p className="text-[9.5px] text-slate-500">
                NIF: 5418290192 · Luanda, República de Angola
              </p>
            </div>
            <div className="text-right">
              <span className="inline-block px-2.5 py-1 rounded bg-slate-100 border border-slate-300 font-mono font-bold text-xs text-slate-900">
                {vacation.guideNumber || `GZF/2026/${vacation.id.slice(-3)}`}
              </span>
              <p className="text-[9px] text-slate-500 mt-1">Ano de Exercício: {vacation.year}</p>
            </div>
          </div>

          {/* Título Principal do Aviso */}
          <div className="text-center py-1">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
              AVISO / GUIA DE GOZO DE FÉRIAS REGULAMENTARES
            </h2>
            <p className="text-[10px] text-slate-600">
              Lei n.º 12/23, de 27 de Dezembro (Nova Lei Geral do Trabalho de Angola)
            </p>
          </div>

          {/* Identificação do Colaborador */}
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-[11px] space-y-1.5">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-500 block text-[9.5px] uppercase font-bold">Nome do Trabalhador:</span>
                <strong className="text-slate-900 font-sans text-xs">{vacation.employeeName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[9.5px] uppercase font-bold">N.º de Funcionário:</span>
                <strong className="text-slate-900 font-mono text-xs">{vacation.employeeNumber}</strong>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-200">
              <div>
                <span className="text-slate-500 block text-[9.5px] uppercase">Função / Categoria:</span>
                <span className="text-slate-800 font-medium">{vacation.roleTitle}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[9.5px] uppercase">Departamento:</span>
                <span className="text-slate-800 font-medium">{vacation.department}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[9.5px] uppercase">N.º BI / Passaporte:</span>
                <span className="text-slate-800 font-mono font-medium">{employee?.idDocumentNumber || '004928104LA032'}</span>
              </div>
            </div>

            {employee?.inssNumber && (
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200">
                <div>
                  <span className="text-slate-500 text-[9.5px] uppercase mr-2">Inscrição INSS:</span>
                  <span className="text-slate-800 font-mono">{employee.inssNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-[9.5px] uppercase mr-2">NIF Trabalhador:</span>
                  <span className="text-slate-800 font-mono">{employee.nifNumber || '5001928412'}</span>
                </div>
              </div>
            )}
          </div>

          {/* Dados do Período de Férias */}
          <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3 space-y-2 text-[11px]">
            <div className="flex justify-between items-center text-sky-900 font-bold text-xs border-b border-sky-200 pb-1">
              <span>Período Autorizado de Ausência</span>
              <span className="font-mono bg-sky-100 text-sky-800 px-2 py-0.5 rounded text-[10px]">
                {vacation.businessDays} Dias Úteis Concedidos
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-slate-800">
              <div>
                <span className="text-slate-500 block text-[9.5px]">Data de Início:</span>
                <strong className="text-slate-900 font-mono text-xs">{vacation.startDate}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[9.5px]">Data de Fim:</span>
                <strong className="text-slate-900 font-mono text-xs">{vacation.endDate}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[9.5px]">Apresentação ao Serviço:</span>
                <strong className="text-slate-900 font-mono text-xs">{formattedReturnDate}</strong>
              </div>
            </div>

            {vacation.substituteEmployeeName && (
              <div className="pt-1 border-t border-sky-100 text-[10.5px]">
                <span className="text-slate-600">Substituto Operacional Designado: </span>
                <strong className="text-slate-900">{vacation.substituteEmployeeName}</strong>
              </div>
            )}
          </div>

          {/* Subsídio Legal de Férias (50% Vencimento Base) */}
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 space-y-1.5 text-[11px]">
            <div className="flex justify-between items-center text-emerald-950 font-bold">
              <span>Subsídio de Férias Obrigatório (50% do Salário Base - LGT)</span>
              <span className="text-emerald-700 font-mono text-xs font-bold">
                {vacation.allowanceAmountAoa.toLocaleString('pt-AO')} Kz
              </span>
            </div>
            <div className="flex justify-between text-[10px] text-slate-600">
              <span>Estado da Liquidação:</span>
              <span className="font-bold flex items-center gap-1">
                {vacation.allowancePaid ? (
                  <span className="text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Liquidado a {vacation.allowancePaymentDate || 'Data de processamento'}
                  </span>
                ) : (
                  <span className="text-amber-700">A liquidar antes do início do gozo de férias</span>
                )}
              </span>
            </div>
          </div>

          {/* Notas de Instrução Laboral */}
          <p className="text-[9.5px] text-slate-500 leading-tight">
            * O trabalhador deve apresentar-se no seu posto de trabalho impreterivelmente na data de apresentação indicada, sob pena de incorrer em falta injustificada, sujeita aos procedimentos disciplinares da Lei n.º 12/23.
          </p>

          {/* Assinaturas */}
          <div className="grid grid-cols-2 gap-8 pt-4 border-t border-slate-300 text-center text-[10px]">
            <div>
              <div className="border-b border-slate-400 pb-8 text-slate-400 font-mono text-[9px]">
                {vacation.approvedBy || 'Direção de Recursos Humanos'}
              </div>
              <p className="text-slate-800 font-bold mt-1">Pela Direção de Recursos Humanos</p>
              <p className="text-slate-500 text-[9px]">NEXXUS TRANSPORTE &amp; LOGÍSTICA</p>
            </div>
            <div>
              <div className="border-b border-slate-400 pb-8 text-slate-400 font-mono text-[9px]">
                Assinatura do Trabalhador
              </div>
              <p className="text-slate-800 font-bold mt-1">{vacation.employeeName}</p>
              <p className="text-slate-500 text-[9px]">Tomei Conhecimento em ____/____/2026</p>
            </div>
          </div>
        </div>

        {/* Botões de Ação do Modal */}
        <div className="flex justify-between items-center pt-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>Documento certificado e arquivado no prontuário do colaborador.</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#182430] hover:bg-[#202E3D] text-slate-300 font-medium transition cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="button"
              onClick={onPrint}
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold transition flex items-center gap-1.5 shadow-lg shadow-sky-600/30 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir A4</span>
            </button>
            {onDownloadPdf && (
              <button
                type="button"
                onClick={onDownloadPdf}
                className="px-4 py-2 rounded-lg bg-[#182430] hover:bg-[#22364A] border border-sky-500/40 text-sky-200 hover:text-white font-bold transition flex items-center gap-1.5 cursor-pointer shadow"
              >
                <Download className="h-4 w-4 text-sky-400" />
                <span>Descarregar PDF</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
