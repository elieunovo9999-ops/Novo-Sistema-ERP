import React, { useState } from 'react';
import {
  UserCheck,
  PlusCircle,
  Clock,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  Award,
  Calendar,
  AlertOctagon,
  UserX,
} from 'lucide-react';
import { Driver } from '../../types';
import { driverService } from '../../services/driverService';

interface MotoristasStationProps {
  drivers: Driver[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

export const MotoristasStation: React.FC<MotoristasStationProps> = ({
  drivers,
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('Tiago Manuel Ferreira');
  const [license, setLicense] = useState('P-8849204-C+E');
  const [camDate, setCamDate] = useState('2028-11-20');
  const [tachographCard, setTachographCard] = useState('E10009482939000');
  const [adding, setAdding] = useState(false);

  const handleRegisterRest = async (driverId: string, driverName: string) => {
    try {
      await driverService.recordRestPeriod(driverId, 11);
      onRefresh();
      showToast(
        `✓ Descanso regulamentar de 11h registado para ${driverName}! Horas zeradas e condutor elegível para Planeamento.`
      );
    } catch (err: any) {
      showToast(`Erro ao registar descanso: ${err.message}`);
    }
  };

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      await driverService.registerDriver({
        name,
        licenseNumber: license,
        camExpiryDate: camDate,
        tachographCardNumber: tachographCard,
      });
      onRefresh();
      setShowAddModal(false);
      showToast(`Motorista ${name} registado com sucesso no sistema!`);
    } catch (err: any) {
      showToast(`Erro ao registar motorista: ${err.message}`);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Station Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#9381FF]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#9381FF]">
                Módulo 12 · Cluster Motoristas &amp; Segurança
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">Motoristas &amp; Compliance — Tacógrafo Digital (CE 561/2006)</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Auditoria de tempos de condução e repouso, certificação CAM, pontuação de comportamento e bloqueio automático.
            </p>
          </div>
        </div>

        {/* Action Header */}
        <div className="mt-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-400">
              Total de Motoristas: <strong className="text-white">{drivers.length} condutores</strong>
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-xs font-mono text-emerald-400 font-bold">
              {drivers.filter((d) => d.status === 'disponivel').length} Disponíveis
            </span>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="rounded-lg bg-[#9381FF] hover:bg-[#806DFB] px-4 py-2 text-xs font-bold text-white transition flex items-center gap-2 cursor-pointer shadow-lg"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Registar Novo Motorista</span>
          </button>
        </div>

        {/* Drivers Grid */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
          {drivers.map((drv) => {
            const isBlocked = drv.status === 'bloqueado_horas';
            const remainingHours = Math.max(0, 9.0 - drv.drivingHoursToday);
            const hoursPercent = Math.min(100, (drv.drivingHoursToday / 9.0) * 100);

            return (
              <div
                key={drv.id}
                className={`rounded-xl border p-4 space-y-3 transition ${
                  isBlocked
                    ? 'border-rose-500/40 bg-rose-950/20 shadow-md shadow-rose-950/20'
                    : 'border-[#26333F] bg-[#182430]'
                }`}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <div className="flex items-center gap-2">
                      <strong className="text-base text-white font-sans">{drv.name}</strong>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          drv.status === 'disponivel'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : drv.status === 'em_viagem'
                            ? 'bg-sky-500/20 text-sky-400'
                            : 'bg-rose-500/20 text-rose-400'
                        }`}
                      >
                        {drv.status === 'bloqueado_horas' ? 'Bloqueado (CE 561)' : drv.status}
                      </span>
                    </div>
                    <span className="text-slate-400 text-[11px] block mt-0.5">Carta: {drv.licenseNumber}</span>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-full bg-purple-500/20 border border-purple-500/30 px-2.5 py-1 text-purple-300 font-bold text-[11px]">
                    <Award className="h-3.5 w-3.5" />
                    <span>Score {drv.safetyScore}/100</span>
                  </div>
                </div>

                {/* Tachograph Compliance Visual Bar */}
                <div className="space-y-1.5 bg-[#0B1119] p-3 rounded-lg border border-[#26333F]">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-sky-400" />
                      Condução Contínua Hoje (Máx 9.0h):
                    </span>
                    <strong className={isBlocked ? 'text-rose-400' : 'text-white'}>
                      {drv.drivingHoursToday}h / 9.0h
                    </strong>
                  </div>

                  {/* Progress bar */}
                  <div className="h-2 w-full rounded-full bg-[#182430] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isBlocked ? 'bg-rose-500' : hoursPercent > 80 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${hoursPercent}%` }}
                    />
                  </div>

                  <div className="flex justify-between text-[10.5px] text-slate-500 pt-1">
                    <span>Semanal: {drv.drivingHoursWeek}h / 56h</span>
                    <span className={remainingHours < 1.5 ? 'text-amber-400 font-bold' : 'text-slate-400'}>
                      Resta para conduzir: {remainingHours.toFixed(1)}h
                    </span>
                  </div>
                </div>

                {/* Driver Credentials and Reset Action */}
                <div className="flex items-center justify-between border-t border-[#26333F] pt-2 text-[11px]">
                  <span className="text-slate-400">CAM Válido até: {drv.camExpiryDate}</span>

                  <button
                    onClick={() => handleRegisterRest(drv.id, drv.name)}
                    className="rounded bg-emerald-600/20 border border-emerald-500/40 hover:bg-emerald-600/30 px-2.5 py-1 text-emerald-300 font-bold transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Registar Repouso (11h)</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal: Add Driver */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-2xl space-y-4 font-sans text-xs">
            <div className="flex justify-between items-center border-b border-[#26333F] pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#9381FF]" />
                Registar Novo Motorista Profissional
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <form onSubmit={handleAddDriver} className="space-y-3">
              <div>
                <label className="text-slate-400 block mb-1">Nome Completo:</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-[#9381FF] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Nº Carta de Condução (C+E):</label>
                <input
                  type="text"
                  value={license}
                  onChange={(e) => setLicense(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#9381FF] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Validade do CAM:</label>
                  <input
                    type="date"
                    value={camDate}
                    onChange={(e) => setCamDate(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#9381FF] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Cartão de Tacógrafo:</label>
                  <input
                    type="text"
                    value={tachographCard}
                    onChange={(e) => setTachographCard(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#9381FF] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 rounded border border-[#26333F] bg-[#182430] py-2 text-slate-300 font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="flex-1 rounded bg-[#9381FF] hover:bg-[#806DFB] py-2 text-white font-bold transition shadow-lg"
                >
                  {adding ? 'A registar...' : 'Gravar Motorista'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
