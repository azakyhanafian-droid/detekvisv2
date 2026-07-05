import { NextRequest, NextResponse } from "next/server";
import { queryDB } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const { label, confidence, image_path } = await req.json();

    if (!label || confidence === undefined || !image_path) {
      return NextResponse.json(
        { error: "Label, confidence, and image_path required" },
        { status: 400 },
      );
    }

    // Check last detection record timestamp
    const lastRecord = await queryDB(
      "SELECT created_at FROM detections ORDER BY created_at DESC LIMIT 1",
    );

    if (lastRecord.rows.length > 0) {
      const lastTime = new Date(lastRecord.rows[0].created_at).getTime();
      const currentTime = Date.now();
      const twentyFourHoursMs = 24 * 60 * 60 * 1000;

      // Only store if 24 hours have passed
      if (currentTime - lastTime < twentyFourHoursMs) {
        return NextResponse.json(
          {
            message: "Detection not stored yet. Next storage in 24 hours.",
            nextStorageTime: new Date(lastTime + twentyFourHoursMs),
          },
          { status: 202 },
        );
      }
    }

    // Insert detection record
    const result = await queryDB(
      "INSERT INTO detections (label, confidence, image_path) VALUES ($1, $2, $3) RETURNING *",
      [label, confidence, image_path],
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error("Detection storage error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
