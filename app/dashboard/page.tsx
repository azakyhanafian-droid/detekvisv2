"use client";

import { useEffect, useState, useCallback } from "react";
import { useSensorData, getSensorStatus } from "@/hooks/use-sensor-data";
import { SensorCard } from "@/components/sensor-card";
import { SensorCharts } from "@/components/sensor-charts";
import ThemeToggle from "@/components/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

import {
  Droplets,
  Gauge,
  FlaskConical,
  Leaf,
  Atom,
  RefreshCw,
  AlertTriangle,
  Video,
  FileText,
  Trash2,
} from "lucide-react";

export default function DashboardPage() {
  const { data, isLoading, isError, refresh } = useSensorData();

  const [logs, setLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [cuaca, setCuaca] = useState<any>(null);

  const STREAM_URL = "http://localhost:5000/video";

  const fetchLogs = useCallback(async () => {
    try {
      setLoadingLogs(true);
      const res = await fetch("/api/logs", {
        cache: "no-store",
      });
      const json = await res.json();
      setLogs(Array.isArray(json?.events) ? json.events : []);
    } catch (err) {
      console.error("Logs error:", err);
      setLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  const fetchCuaca = useCallback(async () => {
    try {
      const res = await fetch("/api/cuaca", {
        cache: "no-store",
      });
      const json = await res.json();
      setCuaca(json);
    } catch (err) {
      console.error("Cuaca error:", err);
      setCuaca(null);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
    fetchCuaca();

    const interval = setInterval(() => {
      fetchLogs();
      fetchCuaca();
    }, 30000);

    return () => clearInterval(interval);
  }, [fetchLogs, fetchCuaca]);

  const getBg = (cuaca: string) => {
    if (!cuaca) return "from-blue-500/10 to-cyan-500/5 dark:from-blue-500/5 dark:to-transparent";
    if (cuaca.includes("Hujan"))
      return "from-slate-500/20 via-blue-500/15 to-blue-500/5 border-blue-500/20";
    if (cuaca.includes("Cerah"))
      return "from-amber-400/20 via-orange-400/10 to-transparent border-amber-500/20";
    return "from-blue-500/15 via-indigo-500/10 to-transparent border-indigo-500/10";
  };

  return (
    <div className="space-y-6 p-1 max-w-[1600px] mx-auto">
      
      {/* ==========================================
          HEADER SECTION
         ========================================== */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b pb-5">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Sensor Overview</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Real-time IoT soil monitoring integrated with edge AI object detection.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-9 shadow-sm"
            onClick={() => {
              refresh();
              fetchLogs();
              fetchCuaca();
            }}
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh Data
          </Button>
          <ThemeToggle />
        </div>
      </div>

      {/* ==========================================
          WEATHER (BMKG) CARD
         ========================================== */}
      <div className={`w-full rounded-xl border p-6 shadow-sm bg-gradient-to-br transition-all duration-300 ${getBg(cuaca?.cuaca)}`}>
        {!cuaca ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-4 justify-center">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Memuat data cuaca BMKG...
          </div>
        ) : cuaca.error ? (
          <p className="text-sm text-destructive font-medium">❌ Gagal mengambil data cuaca aktual.</p>
        ) : (
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider bg-primary/10 text-primary px-2 py-0.5 rounded">BMKG Live</span>
              </div>
              <h3 className="font-bold text-xl mt-1.5">{cuaca.lokasi}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Pembaruan: {new Date(cuaca.waktu).toLocaleString("id-ID")}
              </p>
            </div>

            <div className="flex items-center gap-4 bg-background/40 backdrop-blur-sm px-6 py-3 rounded-xl border shadow-inner">
              <div className="text-5xl filter drop-shadow-sm">
                {cuaca.cuaca?.includes("Hujan") ? "🌧️" : cuaca.cuaca?.includes("Cerah") ? "☀️" : cuaca.cuaca?.includes("Berawan") ? "☁️" : "🌦️"}
              </div>
              <div>
                <p className="text-4xl font-extrabold tracking-tight">{cuaca.suhu}°C</p>
                <p className="text-xs font-medium text-muted-foreground">{cuaca.cuaca}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 text-right md:text-left">
              <p className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">Kelembaban Udara</p>
              <p className="font-bold text-2xl text-foreground">{cuaca.kelembaban}%</p>
            </div>
          </div>
        )}
      </div>

      {/* ERROR SENSOR HANDLER */}
      {isError && (
        <Alert variant="destructive" className="shadow-sm">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Sensor Telemetry Connection Lost</AlertTitle>
          <AlertDescription>Gagal mengambil data dari gateway sensor. Periksa koneksi lokal jaringan Modbus.</AlertDescription>
        </Alert>
      )}

      {/* ==========================================
          SENSOR CARDS GRID (OPTIMIZED FOR 5 CARDS)
         ========================================== */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
        <SensorCard
          title="Moisture (Modbus)"
          value={data?.moisture_modbus}
          unit="%"
          icon={Droplets}
          status={getSensorStatus("moisture", data?.moisture_modbus ?? 0)}
          isLoading={isLoading}
        />

        <SensorCard
          title="pH (Modbus)"
          value={data?.ph_modbus}
          unit="pH"
          icon={FlaskConical}
          status={getSensorStatus("ph", data?.ph_modbus ?? 0)}
          isLoading={isLoading}
        />

        <SensorCard
          title="Nitrogen"
          value={data?.nitrogen}
          unit="mg/kg"
          icon={Leaf}
          status={getSensorStatus("nitrogen", data?.nitrogen ?? 0)}
          isLoading={isLoading}
        />

        <SensorCard
          title="Phosphorus"
          value={data?.phosphorus}
          unit="mg/kg"
          icon={Atom}
          status={getSensorStatus("phosphorus", data?.phosphorus ?? 0)}
          isLoading={isLoading}
        />

        <SensorCard
          title="Potassium"
          value={data?.potassium}
          unit="mg/kg"
          icon={Gauge}
          status={getSensorStatus("potassium", data?.potassium ?? 0)}
          isLoading={isLoading}
        />
      </div>

      {/* ==========================================
          GRAPHICS & VISUALIZATIONS
         ========================================== */}
      <div className="bg-card rounded-xl border shadow-sm p-4">
        <SensorCharts data={data} isLoading={isLoading} />
      </div>

      {/* ==========================================
          YOLO LIVE CAMERA STREAM
         ========================================== */}
      <div className="space-y-3 bg-card border rounded-xl p-5 shadow-sm">
        <div className="flex items-center gap-2 border-b pb-3">
          <Video className="h-5 w-5 text-rose-500" />
          <h3 className="text-lg font-bold tracking-tight">YOLO Edge Camera Detection</h3>
        </div>

        <div className="relative aspect-video w-full max-w-[900px] mx-auto bg-slate-950 rounded-xl overflow-hidden border shadow-inner group">
          {/* Badge Indikator Live Streaming */}
          <div className="absolute top-4 left-4 z-10 flex items-center gap-1.5 bg-black/70 backdrop-blur-md text-[10px] font-bold text-white px-2.5 py-1 rounded-full uppercase tracking-widest border border-white/10">
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
            Live Stream
          </div>
          <img
            src={`${STREAM_URL}`}
            className="w-full h-full object-contain transition-transform duration-300"
            alt="YOLO Object Detection Telemetry Stream"
          />
        </div>
      </div>

      {/* ==========================================
          EVENT LOGS TABLE
         ========================================== */}
      <div className="bg-card border rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-4">
          <div>
            <h3 className="text-lg font-bold tracking-tight">Telemetry Event Logs</h3>
            <p className="text-xs text-muted-foreground">Histori otomatisasi sistem irigasi & deteksi tanaman.</p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-8 shadow-sm text-xs"
              onClick={() => window.open("/api/logs/export", "_blank")}
            >
              <FileText className="h-3.5 w-3.5 mr-1.5 text-blue-500" />
              Export PDF
            </Button>

            <Button
              size="sm"
              variant="destructive"
              className="h-8 shadow-sm text-xs"
              onClick={async () => {
                if (!confirm("Apakah Anda yakin ingin menghapus permanen seluruh data log?")) return;
                await fetch("/api/logs/clear", { method: "DELETE" });
                fetchLogs();
              }}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Clear Logs
            </Button>
          </div>
        </div>

        {/* CONTEN TABLE */}
        <div className="overflow-x-auto rounded-lg border bg-background">
          <table className="w-full min-w-[800px] text-left border-collapse">
            <thead>
              <tr className="bg-muted/60 border-b text-[11px] uppercase font-bold text-muted-foreground tracking-wider">
                <th className="p-3 pl-4">Waktu</th>
                <th className="p-3">Moist M</th>
                <th className="p-3">pH M</th>
                <th className="p-3">N (Nit)</th>
                <th className="p-3">P (Pho)</th>
                <th className="p-3">K (Pot)</th>
                <th className="p-3 text-center">Pump Moist</th>
                <th className="p-3 text-center">Pump pH</th>
                <th className="p-3 text-center">Pump NPK</th>
                <th className="p-3 pr-4 text-right">Kondisi AI</th>
              </tr>
            </thead>

            <tbody className="text-xs divide-y">
              {loadingLogs ? (
                <tr>
                  <td colSpan={10} className="text-center py-8 text-muted-foreground font-medium">
                    <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2" />
                    Sinkronisasi basis data logs...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-8 text-muted-foreground italic">
                    Belum ada rekaman log telemetry yang terdaftar.
                  </td>
                </tr>
              ) : (
                logs.map((e: any, i: number) => (
                  <tr key={i} className="hover:bg-muted/30 transition-colors odd:bg-muted/10">
                    <td className="p-3 pl-4 font-mono text-muted-foreground text-[11px]">
                      {new Date(e.time).toLocaleString("id-ID")}
                    </td>
                    <td className="p-3 font-medium">{e.moisture_modbus ?? "-"}%</td>
                    <td className="p-3 font-medium">{e.ph_modbus ?? "-"}</td>
                    <td className="p-3 text-muted-foreground">{e.nitrogen ?? "-"}</td>
                    <td className="p-3 text-muted-foreground">{e.phosphorus ?? "-"}</td>
                    <td className="p-3 text-muted-foreground">{e.potassium ?? "-"}</td>
                    
                    {/* Status Pompa dengan Badge Ringan */}
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${e.pump_moist === "ON" ? "bg-blue-500/10 text-blue-600" : "bg-slate-100 text-slate-400 dark:bg-slate-800"}`}>
                        {e.pump_moist}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${e.pump_ph === "ON" ? "bg-purple-500/10 text-purple-600" : "bg-slate-100 text-slate-400 dark:bg-slate-800"}`}>
                        {e.pump_ph}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${e.pump_npk === "ON" ? "bg-emerald-500/10 text-emerald-600" : "bg-slate-100 text-slate-400 dark:bg-slate-800"}`}>
                        {e.pump_npk}
                      </span>
                    </td>

                    {/* AI Condition Result */}
                    <td className="p-3 pr-4 text-right font-medium">
                      {e.condition?.toLowerCase() === "kuncup" ? (
                        <span className="inline-flex items-center gap-1 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border border-amber-500/20">
                          🌼 Kuncup
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-600">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}