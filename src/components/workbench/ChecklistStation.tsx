import React, { useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileCheck,
  Truck,
  User,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { Driver, Vehicle } from '../../types';
import { fleetService } from '../../services/fleetService';

interface ChecklistStationProps {
  vehicles: Vehicle[];
  drivers: Driver[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

export const ChecklistStation: React.FC<ChecklistStationProps> = ({
  vehicles,
  drivers,
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicles[0]?.id || '');
  const [selectedDriverId, setSelectedDriverId] = useState(drivers[0]?.id || '');

  // 5 Critical Safety Items state
  const [tiresOk, setTiresOk] = useState(true);
  const [brakesOk, setBrakesOk] = useState(true);
  const [lightsOk, setLightsOk] = useState(true);
  const [fluidsOk, setFluidsOk] = useState(true);
  const [docsOk, setDocsOk] = useState(true);
  const [notes, setNotes] = useState('Inspecção visual e funcional realizada conforme protocolo.');
  const [submitting, setSubmitting] = useState(false);

  const currentVehicle = vehicles.find((v) => v.id === selectedVehicleId);
  const currentDriver = drivers.find((d) => d.id === selectedDriverId);

  const allPassed = tiresOk && brakesOk && lightsOk && fluidsOk && docsOk;

  const handleSubmitChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicleId || !selectedDriverId) {
      showToast('Selecione a viatura e o motorista condutor.');
      return;
    }

    setSubmitting(true);
    try {
      const items = [
        { name: 'Pneus e Rodas (pressão, sulco > 1.6mm)', passed: tiresOk },
        { name: 'Travões e Circuito Pneumático de Ar', passed: brakesOk },
        { name: 'Luzes, Faróis, Piscas e Sinalização', passed: lightsOk },
        { name: 'Níveis de Óleo, Refrigerante e AdBlue', passed: fluidsOk },
        { name: 'Documentação Legal e Carta de Porte', passed: docsOk },
      ];

      const result = await fleetService.submitChecklist(
        selectedVehicleId,
        selectedDriverId,
        items,
        notes
      );

      onRefresh();
      if (result.approved) {
        showToast(
          `✓ Inspecção APROVADA! Viatura ${currentVehicle?.plate} libertada para o Planeamento!`
        );
      } else {
        showToast(
          `🚨 Inspecção REPROVADA! Viatura ${currentVehicle?.plate} bloqueada e enviada para a Manutenção (OS aberta).`
        );
      }
    } catch (err: any) {
      showToast(`Erro ao submeter checklist: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Station Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E2711D]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#E2711D]">
                Módulo 09 · Cluster Frota
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">Checklist do Motorista — Inspecção Pré-Viagem Diária</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Auditoria de segurança obrigatória que autoriza a viatura no Planeamento ou encaminha para OS na Manutenção.
            </p>
          </div>
        </div>

        {/* Current Vehicle State Cards */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Inspection Form */}
          <div className="rounded-xl border border-[#26333F] bg-[#182430] p-5 space-y-4 font-sans text-xs">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-2">
              <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px] flex items-center gap-2">
                <FileCheck className="h-4 w-4 text-[#E2711D]" />
                Formulário de Inspecção Diária
              </span>
              <span className="text-slate-400 font-mono text-[11px]">Auditado pelo Motorista</span>
            </div>

            <form onSubmit={handleSubmitChecklist} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Viatura a Inspecionar:</label>
                  <select
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#E2711D] focus:outline-none"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate} ({v.model})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Motorista Responsável:</label>
                  <select
                    value={selectedDriverId}
                    onChange={(e) => setSelectedDriverId(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#E2711D] focus:outline-none"
                  >
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 5 Critical Checklist Items */}
              <div className="space-y-2 border border-[#26333F] bg-[#0B1119] p-3 rounded-lg">
                <span className="font-bold text-slate-300 block mb-1 text-[11px] font-mono">
                  VERIFICAÇÃO DOS 5 ITENS CRÍTICOS:
                </span>

                <label className="flex items-center justify-between p-2 rounded bg-[#131C24] hover:bg-[#182430] cursor-pointer">
                  <span className="text-slate-200">1. Pneus e Rodas (sulco &gt; 1.6mm, sem cortes)</span>
                  <input
                    type="checkbox"
                    checked={tiresOk}
                    onChange={(e) => setTiresOk(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-2 rounded bg-[#131C24] hover:bg-[#182430] cursor-pointer">
                  <span className="text-slate-200">2. Travões e Circuito Pneumático de Ar (&gt; 8 bar)</span>
                  <input
                    type="checkbox"
                    checked={brakesOk}
                    onChange={(e) => setBrakesOk(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-2 rounded bg-[#131C24] hover:bg-[#182430] cursor-pointer">
                  <span className="text-slate-200">3. Luzes, Faróis, Piscas e Sinalização</span>
                  <input
                    type="checkbox"
                    checked={lightsOk}
                    onChange={(e) => setLightsOk(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-2 rounded bg-[#131C24] hover:bg-[#182430] cursor-pointer">
                  <span className="text-slate-200">4. Níveis de Óleo, Refrigerante e AdBlue</span>
                  <input
                    type="checkbox"
                    checked={fluidsOk}
                    onChange={(e) => setFluidsOk(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-2 rounded bg-[#131C24] hover:bg-[#182430] cursor-pointer">
                  <span className="text-slate-200">5. Documentação Legal a Bordo (DUA, IPO, CMR)</span>
                  <input
                    type="checkbox"
                    checked={docsOk}
                    onChange={(e) => setDocsOk(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-500 cursor-pointer"
                  />
                </label>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Observações do Motorista:</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-[#E2711D] focus:outline-none"
                />
              </div>

              {/* Automatic Outcome Preview */}
              <div
                className={`p-3 rounded-lg border font-mono text-[11px] ${
                  allPassed
                    ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-950/20 border-rose-500/40 text-rose-300'
                }`}
              >
                {allPassed ? (
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 flex-shrink-0" />
                    <span>
                      Resultado Previsto: <strong>APROVADO</strong>. A viatura será libertada para o Planeamento.
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-rose-400 flex-shrink-0" />
                    <span>
                      Resultado Previsto: <strong>REPROVADO</strong>. A viatura será imobilizada e será aberta Ordem de
                      Serviço na Manutenção.
                    </span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`w-full rounded-lg py-2.5 font-bold text-white text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-lg ${
                  allPassed
                    ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-950'
                    : 'bg-rose-600 hover:bg-rose-500 shadow-rose-950'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{submitting ? 'A registar...' : 'Submeter Checklist de Inspecção'}</span>
              </button>
            </form>
          </div>

          {/* Inspection Fleet Compliance Overview */}
          <div className="rounded-xl border border-[#26333F] bg-[#182430] p-5 space-y-4 font-mono text-xs">
            <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px] block border-b border-[#26333F] pb-2">
              Estado de Inspecção da Frota Ativa
            </span>

            <div className="space-y-3">
              {vehicles.map((veh) => (
                <div
                  key={veh.id}
                  className="rounded-lg border border-[#26333F] bg-[#131C24] p-3 flex justify-between items-center"
                >
                  <div>
                    <strong className="text-white text-sm">{veh.plate}</strong>
                    <span className="text-slate-400 font-sans block text-[11px]">{veh.model}</span>
                    <span className="text-[10px] text-slate-500">Última Inspecção: {veh.lastChecklistDate}</span>
                  </div>

                  <div className="text-right">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        veh.checklistApproved
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-rose-500/20 text-rose-400'
                      }`}
                    >
                      {veh.checklistApproved ? '✓ Checklist Aprovado' : '✗ Pendente / Reprovado'}
                    </span>
                    <span className="text-[10.5px] text-slate-400 block mt-1">Status: {veh.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
