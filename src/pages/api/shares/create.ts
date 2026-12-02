import type { APIRoute } from "astro";
import { handleShareCreate } from "@/features/sharing/server";

export const POST: APIRoute = ({ request, locals }) => handleShareCreate(request, locals.userId);
