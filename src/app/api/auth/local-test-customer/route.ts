import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/server/auth/session";
import {
  LOCAL_TEST_CUSTOMER_CENTRAL_ID,
  LOCAL_TEST_CUSTOMER_EMAIL,
  localTestCustomerAllowed,
} from "@/server/auth/local-test-customer";

function allowed(request: Request): boolean {
  return localTestCustomerAllowed({
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
  });
}

export async function GET(request: Request) {
  if (!allowed(request)) return new NextResponse(null, { status: 404 });
  return NextResponse.json({ available: true });
}

export async function POST(request: Request) {
  if (!allowed(request)) return new NextResponse(null, { status: 404 });
  const user = await prisma.user.findUnique({
    where: { email: LOCAL_TEST_CUSTOMER_EMAIL },
    select: { id: true, role: true, isActive: true, centralUserId: true },
  });
  if (!user || user.role !== "user" || user.isActive === false || user.centralUserId !== LOCAL_TEST_CUSTOMER_CENTRAL_ID) {
    return new NextResponse(null, { status: 404 });
  }
  await createSession(user.id, { centralUserId: user.centralUserId });
  const host = (request.headers.get("host") ?? "").split(",")[0]?.trim() ?? "";
  const name = host.split(":")[0];
  const stay = name === "localhost" || name === "127.0.0.1" ? host : new URL(request.url).host;
  return NextResponse.redirect(new URL("/studio/app", `http://${stay}`), 303);
}
