import React from 'react';
import { DIAGRAM_EDGES, DIAGRAM_ROW1, DIAGRAM_ROW2, GOVERNANCE_NODE, MODULES, CLUSTERS } from '../data/modulesData';
import { ModuleDefinition, ModuleId } from '../types';

interface SystemDiagramProps {
  selectedModuleId: ModuleId | 'core';
  onSelectModule: (id: ModuleId | 'core') => void;
}

export const SystemDiagram: React.FC<SystemDiagramProps> = ({ selectedModuleId, onSelectModule }) => {
  const VIEW_W = 1450;
  const VIEW_H = 490;

  // Compute node positions exactly as defined in the original system specification
  function layoutRow(
    ids: (ModuleId | 'core')[],
    y: number,
    boxW: number,
    boxH: number
  ): Record<string, { x: number; y: number; w: number; h: number }> {
    const n = ids.length;
    const margin = 45;
    const gap = (VIEW_W - margin * 2 - boxW * n) / (n - 1);
    const pos: Record<string, { x: number; y: number; w: number; h: number }> = {};
    ids.forEach((id, i) => {
      pos[id] = { x: margin + i * (boxW + gap), y, w: boxW, h: boxH };
    });
    return pos;
  }

  const P1 = layoutRow(DIAGRAM_ROW1, 65, 142, 64);
  const P2 = layoutRow(DIAGRAM_ROW2, 285, 134, 60);
  const POS = Object.assign({}, P1, P2);

  function center(box: { x: number; y: number; w: number; h: number }) {
    return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  }

  function edgePoint(box: { x: number; y: number; w: number; h: number }, towardX: number) {
    return {
      x: towardX < box.x + box.w / 2 ? box.x : box.x + box.w,
      y: box.y + box.h / 2,
    };
  }

  return (
    <div className="w-full overflow-x-auto rounded-xl border border-[#1D2933] bg-[#131C24] p-4 shadow-xl">
      <div className="flex items-center justify-between mb-3 px-2">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#E2711D] animate-pulse"></span>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Topologia de Dados &amp; Grafo de Dependências entre Módulos
          </span>
        </div>
        <span className="text-xs text-slate-500 font-mono">16 Módulos · 6 Clusters · 1 Camada Core</span>
      </div>

      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="w-full min-w-[1100px] h-auto select-none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <marker
            id="diagram-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" fill="rgba(132,150,168,0.5)" />
          </marker>
          <marker
            id="diagram-arrow-active"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" fill="#E2711D" />
          </marker>
        </defs>

        {/* Row section headers */}
        <text x="45" y="42" fill="#8496A8" fontSize="11" fontWeight="600" letterSpacing="0.08em" className="uppercase font-mono">
          FLUXO OPERACIONAL — CLIENTE ATÉ GOVERNAÇÃO
        </text>
        <line x1="45" y1="48" x2="350" y2="48" stroke="#26333F" strokeWidth="1" />

        <text x="45" y="262" fill="#8496A8" fontSize="11" fontWeight="600" letterSpacing="0.08em" className="uppercase font-mono">
          RECURSOS DE APOIO — FROTA, PESSOAS, CONFORMIDADE E GPS
        </text>
        <line x1="45" y1="268" x2="430" y2="268" stroke="#26333F" strokeWidth="1" />

        {/* EDGES */}
        <g id="diagram-edges">
          {DIAGRAM_EDGES.map(([fromId, toId], idx) => {
            const A = POS[fromId];
            const B = POS[toId];
            if (!A || !B) return null;

            const isRelated = selectedModuleId === fromId || selectedModuleId === toId;
            const p1 =
              A.y === B.y
                ? edgePoint(A, B.x + B.w / 2)
                : { x: center(A).x, y: A.y < B.y ? A.y + A.h : A.y };
            const p2 =
              A.y === B.y
                ? edgePoint(B, A.x + A.w / 2)
                : { x: center(B).x, y: A.y < B.y ? B.y : B.y + B.h };

            const midY = (p1.y + p2.y) / 2;
            const d =
              A.y === B.y
                ? `M${p1.x},${p1.y} L${p2.x},${p2.y}`
                : `M${p1.x},${p1.y} C${p1.x},${midY} ${p2.x},${midY} ${p2.x},${p2.y}`;

            return (
              <path
                key={`edge-${idx}`}
                d={d}
                fill="none"
                stroke={isRelated ? '#E2711D' : 'rgba(132,150,168,0.28)'}
                strokeWidth={isRelated ? 2.2 : 1.4}
                strokeDasharray={isRelated ? undefined : undefined}
                markerEnd={isRelated ? 'url(#diagram-arrow-active)' : 'url(#diagram-arrow)'}
                className="transition-all duration-200"
              />
            );
          })}
        </g>

        {/* NODES */}
        <g id="diagram-nodes">
          {Object.entries(POS).map(([id, box]) => {
            const isGov = id === 'core';
            const mod: ModuleDefinition = isGov
              ? GOVERNANCE_NODE
              : MODULES.find((m) => m.id === id) || GOVERNANCE_NODE;

            const isSelected = selectedModuleId === id;
            const clusterMeta = CLUSTERS[mod.cat];

            return (
              <g
                key={id}
                onClick={() => onSelectModule(id as ModuleId | 'core')}
                className="cursor-pointer transition-all duration-150 group"
                id={`diagram-node-${id}`}
              >
                {/* Node Box */}
                <rect
                  x={box.x}
                  y={box.y}
                  width={box.w}
                  height={box.h}
                  rx={10}
                  fill={isSelected ? '#1E2A36' : isGov ? 'rgba(24, 36, 48, 0.4)' : '#182430'}
                  stroke={
                    isSelected
                      ? '#E2711D'
                      : isGov
                      ? '#8496A8'
                      : clusterMeta
                      ? clusterMeta.color
                      : '#26333F'
                  }
                  strokeWidth={isSelected ? 2.2 : 1.2}
                  strokeDasharray={isGov ? '5 3' : undefined}
                  className="group-hover:stroke-[#E2711D] group-hover:fill-[#1E2D3B] transition-all"
                />

                {/* Cluster Tag Pill inside card */}
                <circle
                  cx={box.x + 14}
                  cy={box.y + 16}
                  r={4}
                  fill={clusterMeta ? clusterMeta.color : '#8496A8'}
                />

                <text
                  x={box.x + 24}
                  y={box.y + 19}
                  fill="#8496A8"
                  fontSize="8.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                  className="uppercase"
                >
                  {isGov ? 'GOV' : mod.cat.substring(0, 4)}
                </text>

                {/* Node Title */}
                <text
                  x={box.x + box.w / 2}
                  y={box.y + 40}
                  textAnchor="middle"
                  fill={isSelected ? '#FFFFFF' : '#E7EDF3'}
                  fontSize="11.5"
                  fontWeight={isSelected ? '700' : '600'}
                  fontFamily="Inter, sans-serif"
                >
                  {mod.shortName || mod.name.split(' — ')[0]}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Legend Bar */}
      <div className="mt-4 flex flex-wrap items-center gap-4 rounded-lg border border-[#1D2933] bg-[#0E151E] px-4 py-2.5 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-[#182430] border border-[#26333F]"></span>
          <span>Módulo do Sistema</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded border border-dashed border-slate-500"></span>
          <span>Governação Core</span>
        </div>
        <div className="h-3 w-px bg-slate-700"></div>
        {Object.values(CLUSTERS).map((c) => (
          <div key={c.id} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }}></span>
            <span>{c.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
