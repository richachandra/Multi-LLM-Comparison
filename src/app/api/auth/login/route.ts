import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME, SESSION_MAX_AGE } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const appPin = process.env.APP_PIN;
  if (!appPin) {
    return NextResponse.json(
      { error: "Server is not configured (APP_PIN missing)." },
      { status: 500 }
    );
  }

  let pin: string | undefined;
  try {
    const body = await request.json();
    pin = typeof body?.pin === "string" ? body.pin : undefined;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!pin || pin !== appPin) {
    return NextResponse.json({ error: "Incorrect PIN." }, { status: 401 });
  }

  const token = await createSessionToken();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return response;
}
