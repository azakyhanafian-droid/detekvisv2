import { NextRequest, NextResponse } from "next/server";
import { queryDB } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const sensorData = await req.json();

    const {
  moisture_modbus,
  moisture_analog,
  ph_modbus,
  ph_analog,
  nitrogen,
  phosphorus,
  potassium,
  relay,
  } = sensorData;

  const relay_moist = relay?.moist ?? false;
  const relay_ph = relay?.ph ?? false;
  const relay_pump = relay?.pump ?? false;

  const relay_n = relay?.N ?? false;
  const relay_p = relay?.P ?? false;
  const relay_k = relay?.K ?? false;

    // Check last sensor record timestamp
    const lastRecord = await queryDB(
      "SELECT created_at FROM sensors ORDER BY created_at DESC LIMIT 1",
    );

    if (lastRecord.rows.length > 0) {
      const lastTime = new Date(lastRecord.rows[0].created_at).getTime();
      const currentTime = Date.now();
      const fiveHoursMs = 5 * 60 * 60 * 1000;

      // Only store if 5 hours have passed
      if (currentTime - lastTime < fiveHoursMs) {
        return NextResponse.json(
          {
            message: "Data not stored yet. Next storage in 5 hours.",
            nextStorageTime: new Date(lastTime + fiveHoursMs),
          },
          { status: 202 },
        );
      }
    }

    // Insert sensor data
    const result = await queryDB(
      `INSERT INTO sensors (
        moisture_modbus, moisture_analog, ph_modbus, ph_analog,
        nitrogen, phosphorus, potassium,
        relay_moist, relay_ph, relay_pump, relay_n, relay_p, relay_k
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *`,
      [
        moisture_modbus,
        moisture_analog,
        ph_modbus,
        ph_analog,
        nitrogen,
        phosphorus,
        potassium,
        relay_moist || false,
        relay_ph || false,
        relay_pump || false,
        relay_n || false,
        relay_p || false,
        relay_k || false,
      ],
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error("Sensor storage error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
