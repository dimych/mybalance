import { route } from "@/server/http";
import { listTags } from "@/server/services/categories";

export const GET = route(() => listTags());
