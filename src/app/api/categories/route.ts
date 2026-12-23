import { route } from "@/server/http";
import { listCategories } from "@/server/services/categories";

export const GET = route(() => listCategories());
