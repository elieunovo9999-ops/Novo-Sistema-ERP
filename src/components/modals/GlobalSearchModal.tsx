import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  X,
  Truck,
  User,
  Package,
  FileText,
  Layers,
  ArrowRight,
  CornerDownLeft,
  Shield,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { TransportOrder, Vehicle, Driver, Invoice, ModuleId } from '../../types';
import { MODULES } from '../../data/modulesData';

export interface GlobalSearchResult {
  id: string;
  category: 'modulo' | 'viatura' | 'motorista' | 'carga' | 'fatura';
  title: string;
  subtitle: string;
  badge: string;
  badgeColor: string;
  targetModuleId: string;
  targetSubTab?: string;
  dataRef?: any;
}

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (moduleId: string, subTab?: string) => void;
  orders: TransportOrder[];
  vehicles: Vehicle[];
  drivers: Driver[];
  invoices: Invoice[];
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
  orders = [],
  vehicles = [],
  drivers = [],
  invoices = [],
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto focus input on open
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Aggregate and search results in real-time
  const results = useMemo<GlobalSearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    const items: GlobalSearchResult[] = [];

    // If query is empty, suggest quick shortcuts & active modules
    if (!q) {
      // Suggest essential modules
      MODULES.slice(0, 6).forEach((mod) => {
        items.push({
          id: `mod-${mod.id}`,
          category: 'modulo',
          title: mod.name,
          subtitle: mod.desc,
          badge: 'Módulo',
          badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
          targetModuleId: mod.id,
        });
      });
      return items;
    }

    // 1. Search Vehicles (Matrícula, modelo, tipo)
    vehicles.forEach((v) => {
      if (
        v.plate.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        (v.type && v.type.toLowerCase().includes(q))
      ) {
        items.push({
          id: `veh-${v.id}`,
          category: 'viatura',
          title: `${v.plate} — ${v.model}`,
          subtitle: `Estado: ${v.status} · ${v.currentOdometerKm.toLocaleString('pt-AO')} km · ${v.checklistApproved ? 'Checklist OK' : 'Checklist Pendente'}`,
          badge: v.status === 'disponivel' ? 'Disponível' : v.status === 'em_viagem' ? 'Em Viagem' : 'Oficina',
          badgeColor:
            v.status === 'disponivel'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              : v.status === 'em_viagem'
              ? 'bg-sky-500/20 text-sky-300 border-sky-500/30'
              : 'bg-amber-500/20 text-amber-300 border-amber-500/30',
          targetModuleId: 'frota',
          dataRef: v,
        });
      }
    });

    // 2. Search Drivers (Nome, licença, tacógrafo)
    drivers.forEach((d) => {
      if (
        d.name.toLowerCase().includes(q) ||
        (d.licenseNumber && d.licenseNumber.toLowerCase().includes(q)) ||
        d.id.toLowerCase().includes(q)
      ) {
        items.push({
          id: `drv-${d.id}`,
          category: 'motorista',
          title: d.name,
          subtitle: `Condução Hoje: ${d.drivingHoursToday}h / 9h · Estado: ${d.status} · Licença: ${d.licenseNumber || '—'}`,
          badge: d.status === 'disponivel' ? 'Apto Condução' : d.status === 'em_descanso' ? 'Em Repouso' : d.status,
          badgeColor:
            d.status === 'disponivel'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              : 'bg-purple-500/20 text-purple-300 border-purple-500/30',
          targetModuleId: 'motoristas',
          dataRef: d,
        });
      }
    });

    // 3. Search Orders / Cargas (Código NX-, cliente, rota, cidade)
    orders.forEach((o) => {
      if (
        o.trackingCode.toLowerCase().includes(q) ||
        o.clientName.toLowerCase().includes(q) ||
        o.originCity.toLowerCase().includes(q) ||
        o.destinationCity.toLowerCase().includes(q) ||
        o.cargoDescription.toLowerCase().includes(q)
      ) {
        items.push({
          id: `ord-${o.id}`,
          category: 'carga',
          title: `${o.trackingCode} — ${o.clientName}`,
          subtitle: `${o.originCity.split(' ')[0]} → ${o.destinationCity.split(' ')[0]} (${o.distanceKm} km) · ${o.cargoWeightTon}t ${o.cargoType}`,
          badge:
            o.status === 'entregue'
              ? 'Entregue'
              : o.status === 'em_transito'
              ? 'Em Trânsito'
              : o.status === 'pago'
              ? 'Pronto p/ Despacho'
              : 'Pro-forma',
          badgeColor:
            o.status === 'entregue'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              : o.status === 'em_transito'
              ? 'bg-sky-500/20 text-sky-300 border-sky-500/30'
              : 'bg-purple-500/20 text-purple-300 border-purple-500/30',
          targetModuleId: o.status === 'pago' ? 'planeamento' : 'comercial',
          dataRef: o,
        });
      }
    });

    // 4. Search Invoices / Facturas (FT-, NIF, cliente)
    invoices.forEach((inv) => {
      if (
        inv.documentNumber.toLowerCase().includes(q) ||
        inv.customer.name.toLowerCase().includes(q) ||
        inv.customer.taxRegistrationNumber.includes(q)
      ) {
        items.push({
          id: `inv-${inv.id}`,
          category: 'fatura',
          title: `${inv.documentNumber} — ${inv.customer.name}`,
          subtitle: `Total: ${inv.totals.grossTotal.toLocaleString('pt-AO')} Kz · NIF: ${inv.customer.taxRegistrationNumber} · Data: ${inv.documentDate}`,
          badge: inv.status === 'EMITIDA' ? 'AGT Transmitida' : inv.status,
          badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
          targetModuleId: 'proforma',
          dataRef: inv,
        });
      }
    });

    // 5. Search Modules by name or description
    MODULES.forEach((mod) => {
      if (
        mod.name.toLowerCase().includes(q) ||
        mod.shortName.toLowerCase().includes(q) ||
        mod.desc.toLowerCase().includes(q)
      ) {
        items.push({
          id: `mod-${mod.id}`,
          category: 'modulo',
          title: `${mod.shortName} · ${mod.name}`,
          subtitle: mod.desc,
          badge: 'Módulo do Sistema',
          badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
          targetModuleId: mod.id,
        });
      }
    });

    return items.slice(0, 12);
  }, [query, vehicles, drivers, orders, invoices]);

  // Handle item selection and navigation
  const handleSelect = (result: GlobalSearchResult) => {
    onNavigate(result.targetModuleId, result.targetSubTab);
    onClose();
  };

  // Keyboard navigation (arrows + enter + esc)
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < results.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : results.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[selectedIndex]) {
        handleSelect(results[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/75 backdrop-blur-xs transition-opacity animate-in fade-in duration-150">
      <div
        className="fixed inset-0"
        onClick={onClose}
      />

      <div
        className="relative w-full max-w-2xl rounded-2xl border border-[#2E3646] bg-[#10131A] shadow-2xl overflow-hidden font-mono text-xs z-10 flex flex-col"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#1E2430] bg-[#141822]">
          <Search className="h-5 w-5 text-amber-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Pesquisar matrícula (ex: 42-TX), motorista, carga (NX-), cliente ou módulo..."
            className="w-full bg-transparent text-white placeholder-slate-500 text-sm font-sans focus:outline-none"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="text-slate-500 hover:text-white p-1"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-block px-2 py-0.5 rounded bg-[#1C2230] border border-[#2B3448] text-[10px] text-slate-400">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#181D28] p-2">
          {results.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              <Search className="h-8 w-8 mx-auto mb-2 opacity-40 text-slate-400" />
              <p className="text-sm font-bold text-slate-400 font-sans">Nenhum resultado encontrado</p>
              <p className="text-xs text-slate-500 mt-1 font-sans">
                Tente pesquisar pela matrícula do camião, nome do motorista, código de carga NX ou nome do cliente.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {results.map((res, idx) => {
                const isSelected = idx === selectedIndex;
                const Icon =
                  res.category === 'viatura'
                    ? Truck
                    : res.category === 'motorista'
                    ? User
                    : res.category === 'carga'
                    ? Package
                    : res.category === 'fatura'
                    ? FileText
                    : Layers;

                return (
                  <div
                    key={res.id}
                    onClick={() => handleSelect(res)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`flex items-center justify-between p-3 rounded-xl transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#1C2333] border border-amber-500/40 text-white shadow-sm'
                        : 'hover:bg-[#151A24] text-slate-300 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 pr-3">
                      <div
                        className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 border ${
                          isSelected
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-[#181D28] text-slate-400 border-[#222836]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 truncate">
                          <span className="font-bold text-white text-[12.5px] truncate font-sans">
                            {res.title}
                          </span>
                          <span className={`text-[9.5px] px-1.5 py-0.5 rounded-full border font-bold shrink-0 ${res.badgeColor}`}>
                            {res.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5 font-sans">
                          {res.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5 text-slate-400 text-[11px]">
                      {isSelected ? (
                        <div className="flex items-center gap-1 text-amber-400 font-bold">
                          <span>Abrir</span>
                          <CornerDownLeft className="h-3.5 w-3.5" />
                        </div>
                      ) : (
                        <ArrowRight className="h-4 w-4 opacity-50" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer shortcuts helper */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#0C0E14] border-t border-[#1C212D] text-[10.5px] text-slate-500">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#181D28] text-slate-400 border border-[#242C3C]">↑</kbd>{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-[#181D28] text-slate-400 border border-[#242C3C]">↓</kbd> Navegar
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#181D28] text-slate-400 border border-[#242C3C]">ENTER</kbd> Selecionar
            </span>
          </div>
          <span className="text-slate-400">
            {results.length} resultados encontrados
          </span>
        </div>
      </div>
    </div>
  );
};
