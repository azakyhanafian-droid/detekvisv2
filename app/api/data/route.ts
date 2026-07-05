import { NextResponse } from "next/server";
import { queryDB } from "@/lib/db";

export async function GET() {
  try {
    const result = await queryDB(`
      SELECT *
      FROM sensors
      ORDER BY created_at DESC
      LIMIT 1
    `);

    if (result.rows.length === 0) {
      return NextResponse.json({});
    }

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { error: "Failed to fetch sensor data" },
      { status: 500 }
    );
  }
}