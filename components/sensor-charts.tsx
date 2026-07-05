"use client";

import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import type { SensorData } from "@/hooks/use-sensor-data";

interface ChartDataPoint {
  time: string;
  moisture_modbus: number;
  ph_modbus: number;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
}

interface SensorChartsProps {
  data: SensorData | undefined;
  isLoading: boolean;
}

const MAX_DATA_POINTS = 30;

export function SensorCharts({
  data,
  isLoading,
}: SensorChartsProps) {
  const [chartData, setChartData] = useState<ChartDataPoint[]>([]);

  const dataRef = useRef<ChartDataPoint[]>([]);
  const latestDataRef = useRef<SensorData | undefined>(undefined);

  // Simpan data sensor terbaru
  useEffect(() => {
    latestDataRef.current = data;
  }, [data]);

  // Tambah titik grafik setiap 15 detik
  useEffect(() => {
    const interval = setInterval(() => {
      if (!latestDataRef.current) return;

      const now = new Date();

      const newPoint: ChartDataPoint = {
        time: now.toLocaleTimeString("en-US", {
          hour12: false,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),

        moisture_modbus: latestDataRef.current.moisture_modbus,
        ph_modbus: latestDataRef.current.ph_modbus,

        nitrogen: latestDataRef.current.nitrogen,
        phosphorus: latestDataRef.current.phosphorus,
        potassium: latestDataRef.current.potassium,
      };

      dataRef.current = [
        ...dataRef.current.slice(-MAX_DATA_POINTS + 1),
        newPoint,
      ];

      setChartData([...dataRef.current]);
    }, 15000);

    return () => clearInterval(interval);
  }, []);

  if (isLoading && chartData.length === 0) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        {[1, 2, 3].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-64 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">

      {/* MOISTURE */}
      <Card>
        <CardHeader>
          <CardTitle>Moisture Levels</CardTitle>
        </CardHeader>

        <CardContent>
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" fontSize={10} />
                <YAxis fontSize={10} />
                <Tooltip />
                <Legend />

                <Line
                  type="monotone"
                  dataKey="moisture_modbus"
                  name="Moisture"
                  stroke="#22c55e"
                  strokeWidth={3}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* PH */}
      <Card>
        <CardHeader>
          <CardTitle>pH Levels</CardTitle>
        </CardHeader>

        <CardContent>
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" fontSize={10} />
                <YAxis domain={[0, 14]} fontSize={10} />
                <Tooltip />
                <Legend />

                <Line
                  type="monotone"
                  dataKey="ph_modbus"
                  name="pH"
                  stroke="#f59e0b"
                  strokeWidth={3}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* NPK */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>NPK Values</CardTitle>
        </CardHeader>

        <CardContent>
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" fontSize={10} />
                <YAxis fontSize={10} />
                <Tooltip />
                <Legend />

                <Line
                  type="monotone"
                  dataKey="nitrogen"
                  name="Nitrogen"
                  stroke="#22c55e"
                  strokeWidth={3}
                  dot={false}
                />

                <Line
                  type="monotone"
                  dataKey="phosphorus"
                  name="Phosphorus"
                  stroke="#facc15"
                  strokeWidth={3}
                  dot={false}
                />

                <Line
                  type="monotone"
                  dataKey="potassium"
                  name="Potassium"
                  stroke="#a855f7"
                  strokeWidth={3}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

    </div>
  );
}