import { NextRequest, NextResponse } from "next/server";
import { queryDB } from "@/lib/db";
import bcrypt from "bcryptjs";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();

    // =========================
    // VALIDASI INPUT
    // =========================
    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password required" },
        { status: 400 },
      );
    }

    const cleanEmail = email.toLowerCase().trim();

    // =========================
    // CARI USER (FIX DI SINI)
    // =========================
    const result = await queryDB(
      "SELECT id, name, email, password FROM users WHERE email = $1",
      [cleanEmail],
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 },
      );
    }

    const user = result.rows[0];

    // =========================
    // CEK PASSWORD
    // =========================
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 },
      );
    }

    // =========================
    // LOGIN SUCCESS
    // =========================
    return NextResponse.json(
      {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Login error:", error);

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
