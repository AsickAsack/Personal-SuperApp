import type { SearchProvider } from "@/app/search";
import { searchFood } from "./food/search";
import { searchWorks } from "./works/search";

export const searchReviews: SearchProvider = async (query, repos) => (await Promise.all([searchWorks(query, repos), searchFood(query, repos)])).flat();
