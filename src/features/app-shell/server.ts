import "server-only";
import { APP_VERSION } from "@/features/app-shell/app-version";
import { isSameOrigin } from "@/features/marks/server";

const TEXT_HEADERS = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };

export function handleAppVersion(request: Request): Promise<Response> {
  return Promise.resolve(
    isSameOrigin(request)
      ? new Response(APP_VERSION, { headers: TEXT_HEADERS })
      : new Response("", { status: 403, headers: TEXT_HEADERS }),
  );
}
