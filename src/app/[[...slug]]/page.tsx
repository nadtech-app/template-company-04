import { getPage, allSlugs } from "@/lib/site";

export const dynamicParams = false;
export const generateStaticParams = allSlugs;

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const page = getPage((await params).slug)!;
  return <div style={{ display: "contents" }} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: page.html }} />;
}
