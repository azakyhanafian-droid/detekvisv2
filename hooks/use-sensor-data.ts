"use client";

import useSWR from "swr";

export interface SensorData {
  moisture_modbus: number;
  ph_modbus: number;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
}

const API_URL = "/api/data";

const fetcher = async (url: string): Promise<SensorData> => {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Failed to fetch sensor data");
  }

  return response.json();
};

export function useSensorData() {
  const { data, error, isLoading, mutate } = useSWR<SensorData>(
    API_URL,
    fetcher,
    {
      refreshInterval: 2000,
      revalidateOnFocus: false,
      dedupingInterval: 1000,
      shouldRetryOnError: true,
    }
  );

  return {
    data,
    isLoading,
    isError: error,
    refresh: mutate,
  };
}

export function getSensorStatus(
  sensorType: string,
  value: number
): "good" | "warning" | "danger" {
  switch (sensorType) {
    case "moisture":
      if (value >= 40 && value <= 70) return "good";
      if (value >= 25 && value < 40) return "warning";
      if (value > 70 && value <= 85) return "warning";
      return "danger";

    case "ph":
      if (value >= 6.0 && value <= 7.5) return "good";
      if (value >= 5.5 && value < 6.0) return "warning";
      if (value > 7.5 && value <= 8.0) return "warning";
      return "danger";

    case "nitrogen":
      if (value >= 20 && value <= 50) return "good";
      if (value >= 10 && value < 20) return "warning";
      if (value > 50 && value <= 70) return "warning";
      return "danger";

    case "phosphorus":
      if (value >= 15 && value <= 40) return "good";
      if (value >= 8 && value < 15) return "warning";
      if (value > 40 && value <= 60) return "warning";
      return "danger";

    case "potassium":
      if (value >= 100 && value <= 200) return "good";
      if (value >= 60 && value < 100) return "warning";
      if (value > 200 && value <= 280) return "warning";
      return "danger";

    default:
      return "good";
  }
}