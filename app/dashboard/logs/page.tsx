"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export default function DashboardPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const fetchLogs = async () => {
    try {
      setLoadingLogs(true);

      const res = await fetch("/api/logs");
      const json = await res.json();

      console.log("LOG DATA:", json);

      setLogs(json?.events || []);
    } catch (err) {
      console.error("Logs error:", err);
      setLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    fetchLogs();

    const interval = setInterval(fetchLogs, 3600000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex justify-between mb-2">
          <h3 className="text-lg font-semibold">📋 Event Logs</h3>

          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => window.open("/api/logs/export", "_blank")}
            >
              📄 PDF
            </Button>

            <Button
              size="sm"
              variant="destructive"
              onClick={async () => {
                if (!confirm("Hapus semua data?")) return;

                await fetch("/api/logs/clear", {
                  method: "DELETE",
                });

                fetchLogs();
              }}
            >
              🗑 Clear
            </Button>
          </div>
        </div>

        <div className="overflow-auto border rounded-lg">
          <table className="w-full text-xs">
            <thead className="bg-muted">
              <tr>
                <th className="p-2">Waktu</th>
                <th className="p-2">Moist M</th>
                <th className="p-2">pH M</th>
                <th className="p-2">N</th>
                <th className="p-2">P</th>
                <th className="p-2">K</th>
                <th className="p-2">Pump Moist</th>
                <th className="p-2">Pump pH</th>
                <th className="p-2">Pump NPK</th>
                <th className="p-2">Kondisi</th>
              </tr>
            </thead>

            <tbody>
              {loadingLogs ? (
                <tr>
                  <td colSpan={10} className="text-center p-4">
                    Loading...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center p-4">
                    Tidak ada data
                  </td>
                </tr>
              ) : (
                logs.map((e: any, i: number) => (
                  <tr key={i} className="border-t">
                    <td className="p-2">
                      {new Date(e.time).toLocaleString()}
                    </td>

                    {/* ONLY MODBUS (NO ANALOG) */}
                    <td className="p-2">{e.moisture_modbus ?? "-"}</td>

                    <td className="p-2">{e.ph_modbus ?? "-"}</td>

                    <td className="p-2">{e.nitrogen ?? "-"}</td>

                    <td className="p-2">{e.phosphorus ?? "-"}</td>

                    <td className="p-2">{e.potassium ?? "-"}</td>

                    <td className="p-2 text-blue-500 font-bold">
                      {e.pump_moist}
                    </td>

                    <td className="p-2 text-purple-500 font-bold">
                      {e.pump_ph}
                    </td>

                    <td className="p-2 text-red-500 font-bold">
                      {e.pump_npk}
                    </td>

                    <td className="p-2 font-semibold">
                      {e.sensor_condition && (
                        <div>{e.sensor_condition}</div>
                      )}

                      {e.condition?.toLowerCase() === "kuncup" && (
                        <div className="text-green-600 text-xs mt-1">
                          🌼 Kuncup
                        </div>
                      )}

                      {!e.sensor_condition && !e.condition && "-"}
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