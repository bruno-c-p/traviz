import "server-only";
import { APP_VERSION } from "@/features/app-shell/app-version";
import { TEXT_HEADERS, isSameOrigin } from "@/shared/server/owned-action";

export function handleAppVersion(request: Request): Promise<Response> {
  return Promise.resolve(
    isSameOrigin(request)
      ? new Response(APP_VERSION, { headers: TEXT_HEADERS })
      : new Response("", { status: 403, headers: TEXT_HEADERS }),
  );
}
