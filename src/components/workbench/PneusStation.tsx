import React, { useState } from 'react';
import {
  CircleDot,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Gauge,
  RotateCcw,
  ArrowRight,
  TrendingDown,
} from 'lucide-react';
import { TireRecord, Vehicle } from '../../types';
import { fleetService } from '../../services/fleetService';
import { db } from '../../services/storage';

interface PneusStationProps {
  vehicles: Vehicle[];
  tires: TireRecord[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

export const PneusStation: React.FC<PneusStationProps> = ({
  vehicles,
  tires,
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicles[0]?.id || '');
  const [selectedTire, setSelectedTire] = useState<TireRecord | null>(null);
  const [newTreadDepth, setNewTreadDepth] = useState<number>(5.5);
  const [newPressurePsi, setNewPressurePsi] = useState<number>(120);
  const [updating, setUpdating] = useState(false);

  // Filter tires for selected vehicle
  const vehicleTires = tires.filter((t) => (selectedVehicleId ? t.vehicleId === selectedVehicleId : true));
  const currentVehicle = vehicles.find((v) => v.id === selectedVehicleId);

  const handleUpdateMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTire) return;

    setUpdating(true);
    try {
      let status: TireRecord['status'] = 'BOM';
      if (newTreadDepth < 1.6) {
        status = 'SUBSTITUIR';
      } else if (newTreadDepth < 3.0) {
        status = 'ALERTA';
      }

      const updated: TireRecord = {
        ...selectedTire,
        treadDepthMm: newTreadDepth,
        pressurePsi: newPressurePsi,
        status,
        lastInspectionDate: new Date().toISOString().split('T')[0],
      };

      await db.saveTire(updated);
      onRefresh();
      setSelectedTire(updated);
      showToast(`Medição do pneu ${updated.serialNumber} (${updated.position}) atualizada com sucesso!`);
    } catch (err: any) {
      showToast(`Erro ao atualizar medição: ${err.message}`);
    } finally {
      setUpdating(false);
    }
  };

  const handleRequestTireService = async (tire: TireRecord) => {
    try {
      const os = await fleetService.requestTireService(
        tire.vehicleId,
        tire.id,
        tire.position,
        tire.treadDepthMm
      );
      onRefresh();
      showToast(
        `Ordem de Serviço ${os.id.toUpperCase()} gerada na Manutenção para intervenção/troca no pneu ${tire.position}!`
      );
    } catch (err: any) {
      showToast(`Erro ao solicitar serviço: ${err.message}`);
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
                Módulo 10 · Cluster Frota
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">Pneus — Gestão de Activos, Sulco &amp; Pressão</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Rastreio individual por número de série, controlo milimétrico de desgaste e acionamento de oficina.
            </p>
          </div>
        </div>

        {/* Vehicle Selector Filter */}
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <span className="text-xs font-mono text-slate-400">Filtrar por Viatura:</span>
            <select
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              className="rounded-lg border border-[#26333F] bg-[#0B1119] px-3 py-1.5 text-xs text-white font-mono focus:border-[#E2711D] focus:outline-none"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plate} ({v.model})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold">
              ≥ 3.0mm: Seguro
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 font-bold">
              1.6 - 3.0mm: Alerta
            </span>
            <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 font-bold">
              &lt; 1.6mm: Ilegal (Substituir)
            </span>
          </div>
        </div>

        {/* Tires Grid and Measurement Editor */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Tires List */}
          <div className="lg:col-span-7 space-y-3 font-mono text-xs">
            <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px] block">
              Pneus Instalados em {currentVehicle?.plate || 'Frota'}
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {vehicleTires.map((tire) => {
                const isSelected = selectedTire?.id === tire.id;
                const isCritical = tire.treadDepthMm < 1.6;
                const isWarning = tire.treadDepthMm < 3.0 && !isCritical;

                return (
                  <div
                    key={tire.id}
                    onClick={() => {
                      setSelectedTire(tire);
                      setNewTreadDepth(tire.treadDepthMm);
                      setNewPressurePsi(tire.pressurePsi);
                    }}
                    className={`rounded-xl border p-4 cursor-pointer transition ${
                      isSelected
                        ? 'border-[#E2711D] bg-[#182430] shadow-md shadow-[#E2711D]/10'
                        : isCritical
                        ? 'border-rose-500/40 bg-rose-950/20'
                        : 'border-[#26333F] bg-[#131C24] hover:bg-[#182430]/60'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-white font-bold block">{tire.position}</span>
                        <span className="text-slate-400 text-[11px]">{tire.brand} {tire.model}</span>
                        <span className="text-slate-500 text-[10px] block mt-0.5">S/N: {tire.serialNumber}</span>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isCritical
                            ? 'bg-rose-500/20 text-rose-400 animate-pulse'
                            : isWarning
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-emerald-500/20 text-emerald-400'
                        }`}
                      >
                        {tire.status}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] border-t border-[#26333F] pt-2">
                      <div>
                        <span className="text-slate-500 block">Prof. Sulco:</span>
                        <strong className={isCritical ? 'text-rose-400' : isWarning ? 'text-amber-400' : 'text-emerald-400'}>
                          {tire.treadDepthMm} mm
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Pressão:</span>
                        <strong className="text-white">{tire.pressurePsi} PSI</strong>
                      </div>
                    </div>

                    {isCritical && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRequestTireService(tire);
                        }}
                        className="mt-3 w-full rounded bg-rose-600 hover:bg-rose-500 py-1.5 text-white font-sans font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 shadow"
                      >
                        <Wrench className="h-3 w-3" />
                        <span>Trocar Pneu na Oficina →</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Measurement Calibration Box */}
          <div className="lg:col-span-5 space-y-4">
            {selectedTire ? (
              <div className="rounded-xl border border-[#26333F] bg-[#182430] p-5 space-y-4 font-sans text-xs">
                <div className="border-b border-[#26333F] pb-3">
                  <span className="text-slate-400 font-mono text-[11px]">Calibração e Medição</span>
                  <h3 className="text-base font-bold text-white font-mono">{selectedTire.position}</h3>
                  <span className="text-xs text-slate-300 font-sans">
                    {selectedTire.brand} {selectedTire.model} (S/N: {selectedTire.serialNumber})
                  </span>
                </div>

                <form onSubmit={handleUpdateMeasurement} className="space-y-4">
                  <div>
                    <label className="text-slate-400 block mb-1">
                      Profundidade de Sulco Medida (mm) — Paquímetro Digital:
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={newTreadDepth}
                      onChange={(e) => setNewTreadDepth(Number(e.target.value))}
                      className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono text-sm focus:border-[#E2711D] focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-slate-400 block mb-1">Pressão de Enchimento (PSI):</label>
                    <input
                      type="number"
                      value={newPressurePsi}
                      onChange={(e) => setNewPressurePsi(Number(e.target.value))}
                      className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono text-sm focus:border-[#E2711D] focus:outline-none"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={updating}
                    className="w-full rounded-lg bg-[#E2711D] hover:bg-[#C86016] py-2.5 font-bold text-white text-xs transition cursor-pointer shadow-lg"
                  >
                    {updating ? 'A atualizar...' : 'Gravar Nova Medição no Ativo'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRequestTireService(selectedTire)}
                    className="w-full rounded-lg border border-[#26333F] bg-[#131C24] hover:bg-[#182430] py-2 text-slate-300 font-bold transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Wrench className="h-3.5 w-3.5 text-amber-400" />
                    <span>Abrir OS de Troca / Rodízio na Manutenção</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-500 text-xs">
                Selecione um pneu para registar medições de paquímetro ou solicitar serviço.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
