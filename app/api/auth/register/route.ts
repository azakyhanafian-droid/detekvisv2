import { NextRequest, NextResponse } from "next/server";
import { queryDB } from "@/lib/db";
import bcrypt from "bcryptjs";

export async function POST(req: NextRequest) {
  try {
    const { name, email, password } = await req.json();

    // =========================
    // VALIDASI INPUT
    // =========================
    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Name, email, and password are required" },
        { status: 400 },
      );
    }

    const cleanEmail = email.toLowerCase().trim();

    // =========================
    // CEK EMAIL SUDAH ADA
    // =========================
    const userCheck = await queryDB("SELECT * FROM users WHERE email = $1", [
      cleanEmail,
    ]);

    if (userCheck.rows.length > 0) {
      return NextResponse.json(
        { error: "Email already exists" },
        { status: 409 },
      );
    }

    // =========================
    // HASH PASSWORD
    // =========================
    const hashedPassword = await bcrypt.hash(password, 10);

    // =========================
    // INSERT USER
    // =========================
    const result = await queryDB(
      `INSERT INTO users (name, email, password)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, created_at`,
      [name, cleanEmail, hashedPassword],
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error("Registration error:", error);

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
