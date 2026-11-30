import { readFileSync } from "node:fs";
import path from "node:path";
import routes from "@/data/routes.json";

export type Script = { src: string | null; code: string };
export type Page = { route: string; title: string; description: string; css: string[]; html: string; scripts: Script[] };

const DATA = path.join(process.cwd(), "src/data");
const toRoute = (slug?: string[]) => (slug?.length ? `/${slug.map(decodeURIComponent).join("/")}` : "/");

export const allSlugs = () => routes.map((r) => ({ slug: r === "/" ? [] : r.split("/").filter(Boolean) }));
export const getPage = (slug?: string[]): Page | null => {
  const r = toRoute(slug);
  if (!routes.includes(r)) return null;
  return JSON.parse(readFileSync(path.join(DATA, "pages", `${r === "/" ? "index" : r.slice(1).replaceAll("/", "__")}.json`), "utf8"));
};
