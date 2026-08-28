import { NextResponse } from "next/server";

export function apiError(err: unknown) {
  if (err instanceof Error && err.message === "UNAUTHENTICATED") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (err instanceof Error && err.message === "FORBIDDEN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  console.error("[api]", err);
  return NextResponse.json({ error: "Internal error" }, { status: 500 });
}