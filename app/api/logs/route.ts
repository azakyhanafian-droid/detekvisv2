import { NextResponse } from "next/server";
import { queryDB } from "@/lib/db";

export async function GET() {
  try {
    // ==============================
    // SENSOR (AMBIL DATA DARI DB)
    // ==============================
    const sensors = await queryDB(`
      SELECT 
        moisture_modbus,
        ph_modbus,
        nitrogen,
        phosphorus,
        potassium,
        relay_moist,
        relay_ph,
        relay_pump,
        created_at
      FROM sensors
      ORDER BY created_at DESC
      LIMIT 40 -- Diperbesar sedikit agar kuota limit aman setelah difilter
    `);

    // ==============================
    // YOLO DETECTION (KONDISI AI)
    // ==============================
    let detections: any[] = [];

    try {
      const res = await queryDB(`
        SELECT status, created_at
        FROM flower_logs
        ORDER BY created_at DESC
        LIMIT 50
      `);

      detections = res.rows || [];
    } catch (e) {
      console.log("flower_logs kosong / belum ada");
    }

    // ==============================
    // CARI DETEKSI TERDEKAT
    // ==============================
    const findNearestDetection = (sensorTime: Date) => {
      if (!detections.length) return null;

      let closest = null;
      let minDiff = Infinity;

      for (const d of detections) {
        const diff = Math.abs(
          new Date(d.created_at).getTime() -
          new Date(sensorTime).getTime()
        );

        if (diff < minDiff) {
          minDiff = diff;
          closest = d;
        }
      }

      if (minDiff > 30000) return null;
      return closest;
    };

    // ==============================
    // BUILD EVENTS (DENGAN PENYARINGAN "ALL OFF")
    // ==============================
    let events: any[] = [];

    for (const s of sensors.rows || []) {
      // Check apakah ada salah satu pompa yang bernilai true/aktif
      const isAnyPumpActive = s.relay_moist || s.relay_ph || s.relay_pump;

      // 🔥 PERBAIKAN UTAMA: Jika semua pompa OFF, langsung SKIP (jangan masukkan ke array)
      if (!isAnyPumpActive) {
        continue;
      }

      const det = findNearestDetection(s.created_at);

      events.push({
        time: s.created_at,

        moisture_modbus: s.moisture_modbus ?? "-",
        ph_modbus: s.ph_modbus ?? "-",

        nitrogen: s.nitrogen ?? "-",
        phosphorus: s.phosphorus ?? "-",
        potassium: s.potassium ?? "-",

        pump_moist: s.relay_moist ? "ON" : "OFF",
        pump_ph: s.relay_ph ? "ON" : "OFF",
        pump_npk: s.relay_pump ? "ON" : "OFF",

        condition: det?.status || null,
      });
    }

    // ==============================
    // YOLO ONLY EVENTS (TETAP DIJAGA AGAR KONDISI AI TIDAK HILANG)
    // ==============================
    for (const d of detections) {
      const isAlreadyUsed = events.some((e) => {
        const diff = Math.abs(
          new Date(e.time).getTime() - new Date(d.created_at).getTime()
        );
        return diff < 30000;
      });

      // Jika data deteksi AI di jam tersebut belum masuk ke list (karena sensornya all OFF dan di-skip di atas)
      // Maka data AI tersebut akan berdiri sendiri sebagai log murni dengan status pompa "-"
      if (!isAlreadyUsed) {
        events.push({
          time: d.created_at,

          moisture_modbus: "-",
          ph_modbus: "-",

          nitrogen: "-",
          phosphorus: "-",
          potassium: "-",

          pump_moist: "-",
          pump_ph: "-",
          pump_npk: "-",

          condition: d.status, // Kondisi AI tetap aman & muncul di web
        });
      }
    }

    // ==============================
    // SORT + LIMIT
    // ==============================
    events.sort(
      (a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()
    );

    events = events.slice(0, 60);

    return NextResponse.json({ events });
  } catch (error) {
    console.error("❌ LOGS ERROR:", error);
    return NextResponse.json({ events: [] }, { status: 200 });
  }
}