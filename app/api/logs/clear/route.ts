import { NextResponse } from "next/server";
import { queryDB } from "@/lib/db";
import fs from "fs";
import path from "path";

export async function DELETE() {
  try {
    // =========================
    // 1. CLEAR DATABASE SENSOR
    // =========================
    await queryDB(`DELETE FROM sensors`);

    // =========================
    // 2. CLEAR DATABASE YOLO
    // =========================
    await queryDB(`DELETE FROM flower_logs`);

    // =========================
    // 3. RESET AUTO INCREMENT (OPTIONAL tapi bagus)
    // =========================
    await queryDB(`ALTER SEQUENCE sensors_id_seq RESTART WITH 1`);
    await queryDB(`ALTER SEQUENCE flower_logs_id_seq RESTART WITH 1`);

    // =========================
    // 4. DELETE IMAGE FOLDER YOLO
    // =========================
    const dir = path.join(process.cwd(), "detections");

    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir);

      for (const file of files) {
        fs.unlinkSync(path.join(dir, file));
      }
    }

    return NextResponse.json({
      success: true,
      message: "System cleared successfully",
    });
  } catch (err) {
    console.error("CLEAR ERROR:", err);
    return NextResponse.json({ error: "gagal clear system" }, { status: 500 });
  }
}
