import React from 'react';
import {
  Binary,
  Boxes,
  Cpu,
  Database,
  Globe,
  HardDrive,
  Layers,
  Network,
  Rocket,
  Server,
  Shield,
  Smartphone,
  Terminal,
  Zap,
} from 'lucide-react';

export const EngineeringRoadmap: React.FC = () => {
  return (
    <div className="space-y-8" id="engineering-roadmap">
      {/* Header Banner */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-6 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E2711D]/15 text-[#E2711D]">
            <Server className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-400 border border-amber-500/30">
                Enterprise Architecture Spec
              </span>
              <span className="text-xs text-slate-500 font-mono">v1.0 · Produção &amp; Deploy</span>
            </div>
            <h1 className="text-xl font-bold text-white mt-1">Roadmap de Engenharia &amp; Deploy do NEXXUS</h1>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-300 leading-relaxed max-w-4xl">
          Diretrizes arquiteturais para transição do protótipo desacoplado para microsserviços em nuvem de alta
          disponibilidade, ingestão de telemetria massiva com bancos geoespaciais e empacotamento nativo
          Desktop (Tauri/Rust) e Mobile (Capacitor/React Native).
        </p>
      </div>

      {/* Grid: 4 Core Pillars */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Pillar 1: Backend Architecture & Technology Stack */}
        <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-[#26333F] pb-3">
            <Cpu className="h-4 w-4 text-[#5B8FBF]" />
            <span>1. Estrutura do Backend (Node.js vs Go vs Python/FastAPI)</span>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            Recomenda-se uma arquitetura de <strong>Monólito Modular Hexagonal</strong> ou <strong>Microsserviços orientados a eventos (EDA)</strong>:
          </p>

          <div className="space-y-2.5 text-xs">
            <div className="rounded-lg border border-[#26333F] bg-[#0B1119] p-3">
              <span className="font-bold text-emerald-400 block mb-1">⭐ Escolha Principal: Go (Golang) para Ingestão GPS</span>
              <p className="text-slate-400">
                Consumo ultrabaixo de memória e concorrência nativa via <em>goroutines</em>. Capaz de sustentar 100.000+ conexões TCP/MQTT simultâneas de rastreadores veiculares consumindo menos de 500MB de RAM.
              </p>
            </div>

            <div className="rounded-lg border border-[#26333F] bg-[#0B1119] p-3">
              <span className="font-bold text-[#5B8FBF] block mb-1">Node.js (NestJS / TypeScript) para ERP &amp; Faturação</span>
              <p className="text-slate-400">
                Permite partilha 1:1 das interfaces TypeScript já desenhadas nesta Service Layer. Injeção de dependências nativa, OpenAPI (Swagger) automático e regras de negócio de frete expressivas.
              </p>
            </div>

            <div className="rounded-lg border border-[#26333F] bg-[#0B1119] p-3">
              <span className="font-bold text-purple-400 block mb-1">Python (FastAPI) para o Módulo de Inteligência &amp; IA</span>
              <p className="text-slate-400">
                Ideal para os módulos de Ocorrências e Dashboard Executivo (IA Mestre), com integração aos modelos Gemini e bibliotecas de roteirização (OR-Tools, GeoPandas).
              </p>
            </div>
          </div>
        </div>

        {/* Pillar 2: Database Architecture for GPS & High-Frequency Telemetry */}
        <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-[#26333F] pb-3">
            <Database className="h-4 w-4 text-[#E2711D]" />
            <span>2. Banco de Dados para Telemetria &amp; Dados Geoespaciais</span>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            Uma única base não deve suportar simultaneamente transações financeiras ACID e milhões de pings de GPS. A estratégia ótima é poliglota:
          </p>

          <div className="space-y-2.5 text-xs">
            <div className="rounded-lg border border-[#26333F] bg-[#0B1119] p-3">
              <span className="font-bold text-[#E2711D] block mb-1">PostgreSQL + PostGIS + TimescaleDB (Recomendação Primária)</span>
              <p className="text-slate-400">
                <strong>PostGIS</strong> oferece índices espaciais (GIST/SP-GIST), cálculo de <code>ST_Distance</code>, cruzamento com <em>geofences</em> (cercas virtuais) e rotas reais. <strong>TimescaleDB</strong> ativa <em>hypertables</em> que particionam os pings de GPS por tempo automaticamente com compressão de até 93%.
              </p>
            </div>

            <div className="rounded-lg border border-[#26333F] bg-[#0B1119] p-3">
              <span className="font-bold text-rose-400 block mb-1">Redis GEO (Cache de Última Posição Conhecida)</span>
              <p className="text-slate-400">
                Comandos <code>GEOADD</code> e <code>GEORADIUS</code> em memória com latência sub-milissegundo para o mapa ao vivo e consulta instantânea da frota.
              </p>
            </div>

            <div className="rounded-lg border border-[#26333F] bg-[#0B1119] p-3">
              <span className="font-bold text-sky-400 block mb-1">InfluxDB ou ClickHouse (Alternativa Analítica)</span>
              <p className="text-slate-400">
                Para frotas superiores a 5.000 veículos onde se exija agregação em tempo real de gigabytes de dados de sensores CANbus (temperatura, rotação de motor, travagens).
              </p>
            </div>
          </div>
        </div>

        {/* Pillar 3: IoT Ingestion Pipeline & Message Brokers */}
        <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-[#26333F] pb-3">
            <Network className="h-4 w-4 text-[#6FA37A]" />
            <span>3. Pipeline de Ingestão IoT &amp; Message Brokers</span>
          </div>

          <div className="rounded-lg border border-[#26333F] bg-[#0B1119] p-3 font-mono text-xs text-slate-300 leading-relaxed">
            <div className="text-emerald-400 font-bold mb-1">[Hardware Tracker / OBD-II]</div>
            <div className="text-slate-500">↓ (Protocolo TCP/UDP / MQTT)</div>
            <div className="text-sky-300 font-bold">Broker IoT: EMQX / Mosquitto</div>
            <div className="text-slate-500">↓ (Streaming Buffer Assíncrono)</div>
            <div className="text-amber-300 font-bold">Apache Kafka / RabbitMQ Streams</div>
            <div className="text-slate-500">↓ (Consumers Paralelos)</div>
            <div className="text-purple-300 font-bold">Rules Engine &rarr; Alertas, Faturação &amp; TimescaleDB</div>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Este desacoplamento garante que mesmo se o banco de dados entrar em manutenção, nenhum pacote de rastreamento é perdido no ar.
          </p>
        </div>

        {/* Pillar 4: Native Packaging (Desktop & Mobile) */}
        <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-[#26333F] pb-3">
            <Smartphone className="h-4 w-4 text-purple-400" />
            <span>4. Passos para Empacotamento Nativo (Desktop &amp; Mobile)</span>
          </div>

          <div className="space-y-2.5 text-xs text-slate-300">
            <div className="rounded-lg border border-[#26333F] bg-[#0B1119] p-3">
              <span className="font-bold text-purple-300 block mb-1">Desktop: Tauri v2 (Rust) vs Electron</span>
              <p className="text-slate-400">
                <strong>Recomendação: Tauri.</strong> O instalador final tem menos de 15MB (contra 120MB+ do Electron) e consome ~40MB de RAM. Executa este frontend React diretamente sobre a webview nativa do Windows/macOS/Linux com acesso direto a portas seriais e periféricos de escritório (impressoras térmicas de guias).
              </p>
            </div>

            <div className="rounded-lg border border-[#26333F] bg-[#0B1119] p-3">
              <span className="font-bold text-emerald-400 block mb-1">Mobile: Capacitor v6 (Android / iOS)</span>
              <p className="text-slate-400">
                Empacota os módulos móveis (ex: App do Motorista e Checklist) para APK e IPA sem precisar reescrever em Swift/Kotlin. Permite acesso a GPS em background, câmara para fotos de avarias e Bluetooth para impressoras portáteis.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Migration Checklist to Production */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 mb-3 flex items-center gap-2">
          <Rocket className="h-4 w-4 text-[#E2711D]" />
          Como Mudar da Service Layer Atual (localStorage) para a REST/GraphQL API Real
        </h3>
        <p className="text-xs text-slate-300 leading-relaxed mb-3">
          Como o código foi desenhado estritamente no padrão <strong>Service Layer independente com chamadas assíncronas (async/await)</strong>, a transição para a nuvem requer apenas a substituição interna dos métodos dentro de <code>src/services/*.ts</code>:
        </p>

        <div className="rounded-lg border border-[#26333F] bg-[#080D13] p-3 font-mono text-[11px] text-slate-300 overflow-x-auto">
          <span className="text-slate-500">// Exemplo de migração transparente em src/services/orderService.ts:</span><br />
          <span className="text-rose-400">- const orders = await db.getOrders();</span><br />
          <span className="text-emerald-400">+ const response = await fetch('/api/v1/orders', &#123; headers: &#123; Authorization: `Bearer $&#123;token&#125;` &#125; &#125;);</span><br />
          <span className="text-emerald-400">+ const orders = await response.json();</span><br />
          <span className="text-slate-400">// Zero alterações necessárias na interface gráfica (UI)!</span>
        </div>
      </div>
    </div>
  );
};
