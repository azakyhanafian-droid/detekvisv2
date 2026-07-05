export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { queryDB } from "@/lib/db";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import fs from "fs";
import path from "path";

export async function GET() {
  try {
    /* =====================================================
        DATABASE SENSOR (Hanya mengambil yang minimal 1 Relay ON)
    ===================================================== */
    // Menggunakan kondisi OR. Jika semua bernilai false/0, data TIDAK AKAN DIKEMBALIKAN.
    const sensorQuery = await queryDB(`
      SELECT
        moisture_modbus,
        ph_modbus,
        nitrogen,
        phosphorus,
        potassium,
        relay_moist,
        relay_ph,
        relay_pump,
        relay_n,
        relay_p,
        relay_k,
        created_at
      FROM sensors
      WHERE 
        relay_moist = true OR 
        relay_ph = true OR 
        relay_pump = true OR 
        relay_n = true OR 
        relay_p = true OR 
        relay_k = true
      ORDER BY created_at DESC
      LIMIT 30
    `);

    /* =====================================================
        DATABASE YOLO
    ===================================================== */
    const detectionQuery = await queryDB(`
      SELECT
        image_url,
        status,
        confidence,
        inference_ms,
        created_at
      FROM flower_logs
      ORDER BY created_at DESC
      LIMIT 50
    `);

    const sensors = sensorQuery.rows ?? [];
    const detections = detectionQuery.rows ?? [];

    /* =====================================================
        PDF INIT
    ===================================================== */
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

    let page = pdf.addPage([700, 800]);
    let y = 740;

    /* =====================================================
        HEADER UTAMA
    ===================================================== */
    page.drawText("LAPORAN SMART FARMING IoT + YOLO", {
      x: 50,
      y,
      size: 16,
      font: bold,
    });
    y -= 20;

    page.drawText(`Tanggal Cetak: ${new Date().toLocaleString("id-ID")}`, {
      x: 50,
      y,
      size: 9,
      font,
      color: rgb(0.3, 0.3, 0.3),
    });
    y -= 15;

    page.drawLine({
      start: { x: 50, y },
      end: { x: 650, y },
      thickness: 1.5,
      color: rgb(0.2, 0.6, 0.2),
    });
    y -= 35;

    /* =====================================================
        BAGIAN 1: DATA SENSOR
    ===================================================== */
    page.drawText("I. MONITORING DATA SENSOR (HANYA RELAY AKTIF)", {
      x: 50,
      y,
      size: 12,
      font: bold,
    });
    y -= 25;

    const sensorX = { no: 50, waktu: 80, moist: 160, ph: 220, npk: 270, relay: 400 };
    
    page.drawText("No", { x: sensorX.no, y, size: 9, font: bold });
    page.drawText("Waktu", { x: sensorX.waktu, y, size: 9, font: bold });
    page.drawText("Moist", { x: sensorX.moist, y, size: 9, font: bold });
    page.drawText("pH", { x: sensorX.ph, y, size: 9, font: bold });
    page.drawText("N / P / K", { x: sensorX.npk, y, size: 9, font: bold });
    page.drawText("Kondisi Aktif Relay", { x: sensorX.relay, y, size: 9, font: bold });
    
    y -= 5;
    page.drawLine({ start: { x: 50, y }, end: { x: 650, y }, thickness: 0.5, color: rgb(0.7, 0.7, 0.7) });
    y -= 15;

    // Jika database kosong setelah difilter
    if (sensors.length === 0) {
      page.drawText("Tidak ada data log dengan relay aktif saat ini.", { x: 50, y, size: 9, font, color: rgb(0.5, 0.5, 0.5) });
      y -= 20;
    }

    for (let i = 0; i < sensors.length; i++) {
      const s = sensors[i];

      if (y < 50) {
        page = pdf.addPage([700, 800]);
        y = 740;
      }

      // Memetakan nilai relay yang aktif saja
      const relayArray = [
        s.relay_moist && "MOIST",
        s.relay_ph && "PH",
        s.relay_pump && "PUMP",
        s.relay_n && "N",
        s.relay_p && "P",
        s.relay_k && "K",
      ].filter(Boolean);

      let relayText = "";
      let relayColor = rgb(0.1, 0.5, 0.1); // Hijau untuk aktif sebagian

      if (relayArray.length === 6) {
        relayText = "SEMUA AKTIF (ON)";
        relayColor = rgb(0.8, 0.2, 0.2); // Merah jika semua aktif
      } else {
        relayText = relayArray.join(", ");
      }

      page.drawText(`${i + 1}`, { x: sensorX.no, y, size: 8, font });
      page.drawText(new Date(s.created_at).toLocaleTimeString("id-ID"), {
        x: sensorX.waktu,
        y,
        size: 8,
        font,
      });
      page.drawText(`${s.moisture_modbus ?? "-"}%`, { x: sensorX.moist, y, size: 8, font });
      page.drawText(`${s.ph_modbus ?? "-"}`, { x: sensorX.ph, y, size: 8, font });
      page.drawText(
        `${s.nitrogen ?? 0} / ${s.phosphorus ?? 0} / ${s.potassium ?? 0}`,
        { x: sensorX.npk, y, size: 8, font }
      );
      
      page.drawText(relayText, { 
        x: sensorX.relay, 
        y, 
        size: 8, 
        font, 
        color: relayColor 
      });

      y -= 15;
    }

    /* =====================================================
        BAGIAN 2: YOLO DETECTION
    ===================================================== */
    page = pdf.addPage([700, 800]);
    y = 740;

    page.drawText("II. LOG DETEKSI KAMERA (YOLO V8)", {
      x: 50,
      y,
      size: 12,
      font: bold,
    });
    y -= 25;

    const yoloX = { no: 50, status: 80, conf: 160, inf: 240, waktu: 320, visual: 460 };

    page.drawText("No", { x: yoloX.no, y, size: 9, font: bold });
    page.drawText("Status Objek", { x: yoloX.status, y, size: 9, font: bold });
    page.drawText("Confidence", { x: yoloX.conf, y, size: 9, font: bold });
    page.drawText("Inference", { x: yoloX.inf, y, size: 9, font: bold });
    page.drawText("Waktu Deteksi", { x: yoloX.waktu, y, size: 9, font: bold });
    page.drawText("Visual Objek", { x: yoloX.visual, y, size: 9, font: bold });
    
    y -= 5;
    page.drawLine({ start: { x: 50, y }, end: { x: 650, y }, thickness: 0.5, color: rgb(0.7, 0.7, 0.7) });
    y -= 20;

    const DETECTION_DIR = path.join(
      process.cwd(),
      "app",
      "dashboard",
      "camera",
      "detections"
    );

    for (let i = 0; i < detections.length; i++) {
      const d = detections[i];
      const rowHeight = d.image_url ? 135 : 25;

      if (y - rowHeight < 60) {
        page = pdf.addPage([700, 800]);
        y = 740;
        page.drawText("No   Status Objek     Confidence     Inference      Waktu Deteksi      Visual Objek", { x: 50, y, size: 8, font: bold, color: rgb(0.5, 0.5, 0.5) });
        y -= 20;
      }

      page.drawText(`${i + 1}`, { x: yoloX.no, y, size: 9, font });
      page.drawText(d.status ?? "-", { x: yoloX.status, y, size: 9, font: bold });
      page.drawText(d.confidence != null ? `${(d.confidence * 100).toFixed(1)}%` : "-", {
        x: yoloX.conf,
        y,
        size: 9,
        font,
      });
      page.drawText(d.inference_ms != null ? `${Number(d.inference_ms).toFixed(1)} ms` : "-", {
        x: yoloX.inf,
        y,
        size: 9,
        font,
      });
      page.drawText(new Date(d.created_at).toLocaleString("id-ID"), {
        x: yoloX.waktu,
        y,
        size: 8,
        font,
      });

      if (d.image_url) {
        try {
          let fileName = String(d.image_url).replace(/^\/+\s*/, "").trim();
          const imagePath = path.join(DETECTION_DIR, fileName);

          if (fs.existsSync(imagePath)) {
            const bytes = fs.readFileSync(imagePath);
            let image;

            if (imagePath.toLowerCase().endsWith(".png")) {
              image = await pdf.embedPng(bytes);
            } else {
              image = await pdf.embedJpg(bytes);
            }

            page.drawImage(image, {
              x: yoloX.visual,
              y: y - 105, 
              width: 140,  
              height: 105,
            });
          } else {
            page.drawText("[Gambar Tidak Tersedia]", { x: yoloX.visual, y, size: 8, font, color: rgb(0.6, 0.6, 0.6) });
          }
        } catch (e) {
          console.log("IMAGE ERROR", e);
        }
      }

      y -= rowHeight;
      page.drawLine({ start: { x: 50, y: y + 10 }, end: { x: 650, y: y + 10 }, thickness: 0.3, color: rgb(0.9, 0.9, 0.9) });
    }

    /* =====================================================
        FOOTER GLOBAL
    ===================================================== */
    page.drawText("Laporan otomatis dibuat oleh Sistem Agrikultur Terintegrasi Smart Farming System v2.0", {
      x: 50,
      y: 30,
      size: 8,
      font,
      color: rgb(0.5, 0.5, 0.5),
    });

    const bytes = await pdf.save();

    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": "attachment; filename=laporan_iot_yolo.pdf",
      },
    });
  } catch (error) {
    console.error("PDF ERROR", error);
    return NextResponse.json({ error: "PDF gagal dibuat" }, { status: 500 });
  }
}