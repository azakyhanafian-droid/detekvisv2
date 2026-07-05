"use client";

import { useSensorData, getSensorStatus } from "@/hooks/use-sensor-data";
import { SensorCharts } from "@/components/sensor-charts";
import { SensorCard } from "@/components/sensor-card";

import { Droplets, FlaskConical, Leaf, Atom, Gauge } from "lucide-react";

export default function ChartPage() {
  const { data, isLoading } = useSensorData();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Chart Sensor + Graph</h2>
        <p className="text-sm text-muted-foreground">
          Visualisasi data sensor real-time
        </p>
      </div>

      {/* SENSOR CARDS */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <SensorCard
          title="Moisture"
          value={data?.moisture_modbus}
          unit="%"
          icon={Droplets}
          status={getSensorStatus("moisture", data?.moisture_modbus ?? 0)}
          isLoading={isLoading}
        />

        <SensorCard
          title="pH"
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

      {/* CHART */}
      <SensorCharts data={data} isLoading={isLoading} />
    </div>
  );
}
