import { NextResponse } from "next/server";
import type { ApiError, ApiSuccess } from "@/core/types";

export function ok<T>(data: T, status = 200): NextResponse<ApiSuccess<T>> {
  return NextResponse.json({ data }, { status });
}

export function fail(
  code: string,
  message: string,
  status = 400
): NextResponse<ApiError> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    { status }
  );
}
