import React from 'react';
import { ArrowRight, Box, CheckCircle2, PlayCircle, Shield } from 'lucide-react';
import { CLUSTERS, GOVERNANCE_NODE, MODULES } from '../data/modulesData';
import { ModuleDefinition, ModuleId } from '../types';

interface ModuleBlueprintDetailProps {
  moduleId: ModuleId | 'core';
  onNavigateModule: (id: ModuleId | 'core') => void;
  onOpenWorkbench: (id: ModuleId | 'core') => void;
}

export const ModuleBlueprintDetail: React.FC<ModuleBlueprintDetailProps> = ({
  moduleId,
  onNavigateModule,
  onOpenWorkbench,
}) => {
  const isGov = moduleId === 'core';
  const mod: ModuleDefinition = isGov
    ? GOVERNANCE_NODE
    : MODULES.find((m) => m.id === moduleId) || MODULES[0];
  const cat = CLUSTERS[mod.cat];

  return (
    <div className="space-y-6" id="module-blueprint-detail">
      {/* Page Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-6 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold border"
              style={{
                backgroundColor: cat?.badgeBg,
                borderColor: cat?.border,
                color: cat?.color,
              }}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cat?.color }}></span>
              {cat?.label}
            </span>
            <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs text-[#E2711D] border border-amber-500/30">
              Arquitetura Mapeada &amp; Serviço Desacoplado
            </span>
          </div>

          {/* Action to switch to live interactive workbench */}
          <button
            onClick={() => onOpenWorkbench(mod.id)}
            className="flex items-center gap-2 rounded-lg bg-[#E2711D] hover:bg-[#C86016] px-4 py-2 text-xs font-bold text-white shadow-lg transition cursor-pointer"
          >
            <PlayCircle className="h-4 w-4" />
            <span>Operar Módulo na Bancada Live</span>
          </button>
        </div>

        <h1 className="mt-4 text-2xl font-bold text-white tracking-tight">{mod.name}</h1>
        <p className="mt-2 text-sm text-slate-300 leading-relaxed max-w-3xl">{mod.desc}</p>
      </div>

      {/* Information Flow Cards: Receives & Sends */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Receives */}
        <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-2">
            <Box className="h-4 w-4 text-[#5B8FBF]" />
            Recebe informação de
          </h3>
          <div className="divide-y divide-[#1D2933]">
            {mod.receives.map((r, i) => (
              <div key={i} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                <span className="text-[#E2711D] text-sm font-bold mt-0.5">➔</span>
                <div>
                  <div
                    onClick={() => r.to && onNavigateModule(r.to)}
                    className={`text-xs font-bold ${
                      r.to
                        ? 'text-white hover:text-[#E2711D] cursor-pointer underline decoration-slate-700 underline-offset-4 transition'
                        : 'text-slate-300'
                    }`}
                  >
                    {r.label}
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{r.d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Sends */}
        <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-2">
            <ArrowRight className="h-4 w-4 text-[#E2711D]" />
            Envia informação para
          </h3>
          <div className="divide-y divide-[#1D2933]">
            {mod.sends.map((s, i) => (
              <div key={i} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                <span className="text-[#E2711D] text-sm font-bold mt-0.5">➔</span>
                <div>
                  <div
                    onClick={() => s.to && onNavigateModule(s.to)}
                    className={`text-xs font-bold ${
                      s.to
                        ? 'text-white hover:text-[#E2711D] cursor-pointer underline decoration-slate-700 underline-offset-4 transition'
                        : 'text-slate-300'
                    }`}
                  >
                    {s.label}
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{s.d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Covered Processes */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#6FA37A]" />
          Processos de Negócio que este Módulo Cobre
        </h3>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {mod.processes.map((proc, i) => (
            <li key={i} className="flex items-start gap-2.5 text-xs text-slate-200">
              <span className="h-2 w-2 rounded-full bg-[#E2711D] flex-shrink-0 mt-1.5"></span>
              <span className="leading-relaxed">{proc}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
