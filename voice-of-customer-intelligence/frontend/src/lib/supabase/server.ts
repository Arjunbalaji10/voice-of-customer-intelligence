import "server-only";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { getAuthConfig } from "../env";
import { createSession, type CookieValue } from "./session";
import { PRIVATE_HEADERS } from "../auth/policy";

/** Route/Proxy writes are copied onto every final response, including redirects. */
export function requestSession(request: NextRequest) {
  const config = getAuthConfig();
  const pending: CookieValue[] = [];
  const cacheHeaders: Record<string, string> = {};
  const session = createSession(config, () => request.cookies.getAll(), (values, headers) => {
    for (const value of values) {
      request.cookies.set(value.name, value.value);
      pending.push(value);
    }
    Object.assign(cacheHeaders, headers);
  });
  function apply(response: Response) {
    const result = new NextResponse(response.body, { status: response.status, headers: response.headers });
    for (const item of pending) result.cookies.set(item.name, item.value, item.options);
    for (const [name, value] of Object.entries({ ...cacheHeaders, ...PRIVATE_HEADERS })) result.headers.set(name, value);
    return result;
  }
  return { ...session, config, apply };
}

/** Server Components cannot write cookies; Proxy refreshes before rendering. */
export async function readSession() {
  const store = await cookies();
  return createSession(getAuthConfig(), () => store.getAll(), () => {});
}
