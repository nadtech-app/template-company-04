import Script from "next/script";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPage } from "@/lib/site";
import layout from "@/data/layout.json";
import ScriptLoader from "@/components/ScriptLoader";
import "../globals.css";

type Params = { params: Promise<{ slug?: string[] }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const page = getPage((await params).slug);
  return { title: page?.title, description: page?.description };
}

export default async function RootLayout({ children, params }: Params & { children: React.ReactNode }) {
  const page = getPage((await params).slug);
  if (!page) notFound();
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css" /><link rel="stylesheet" href="/fa-icon-size.css" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@200..800&family=Raleway:ital,wght@0,100..900;1,100..900&display=swap" />
        {page.css.map((href) => <link key={href} rel="stylesheet" href={href} />)}
      </head>
      <body suppressHydrationWarning>
        <div className="trevi-page" suppressHydrationWarning>
          <div style={{ display: "contents" }} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: layout.header }} />
          {children}
          <div style={{ display: "contents" }} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: layout.footer }} />
        </div>
        <ScriptLoader scripts={page.scripts} />
        <Script src="/gsap-fx.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
