// Usage: node scripts/clone/extract.mjs <raw-dir>
// Turns crawled bean-cargo.mrweb.vn HTML into local JSON (src/data/layout.json, src/data/pages/*.json,
// src/data/routes.json) and mirrors the theme's own CSS/JS into public/assets (CSS images -> WebP).
// Third-party libraries are swapped for pinned CDN builds. Run localize-images.mjs afterwards.
import { readdir, readFile, writeFile, mkdir, access, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ORIGIN = "https://bean-cargo.mrweb.vn";
const [raw] = process.argv.slice(2);
const CAP = { product: 10, article: 10 };

// Contact info from nadtech.app (it lists no street address, so the company name/site stands in).
const CONTACT = [
  [/0981\.427\.229/g, "0859.571.638"],
  [/0981427229/g, "0859571638"],
  [/hello@mrweb\.vn/g, "nad.duyna@gmail.com"],
  [/https?:\/\/(www\.)?facebook\.com\/mrweb\.thietkewebsite/g, "https://www.facebook.com/Saccapabha"],
  [/https?:\/\/(www\.)?instagram\.com\/mrweb\.vn\/?/g, "https://nadtech.app/"],
  [/https?:\/\/mrweb\.vn\/?/g, "https://nadtech.app/"],
  [/108 Trần Đình Xu, Cầu Ông Lãnh, Hồ Chí Minh/g, "NAD Technologies – nadtech.app"],
  [/108%20Tr%E1%BA%A7n%20%C4%90%C3%ACnh%20Xu%2C%20C%E1%BA%A7u%20%C3%94ng%20L%C3%A3nh%2C%20H%E1%BB%93%20Ch%C3%AD%20Minh/g, "NAD%20Technologies"],
];
const T = "/assets/mrweb.dktcdn.net/100/669/966/themes/1120993/assets/";
const CDN = {
  [`${T}jquery.js`]: "https://code.jquery.com/jquery-2.2.3.min.js",
  [`${T}swiper.js`]: "https://cdn.jsdelivr.net/npm/swiper@6.6.2/swiper-bundle.min.js",
  [`${T}lazy.js`]: "https://cdn.jsdelivr.net/npm/vanilla-lazyload@12.4.0/dist/lazyload.min.js",
  [`${T}waypoints.js`]: "https://cdnjs.cloudflare.com/ajax/libs/waypoints/2.0.5/waypoints.min.js",
  [`${T}counterup.js`]: "https://cdnjs.cloudflare.com/ajax/libs/Counter-Up/1.0.0/jquery.counterup.min.js",
  [`${T}aos_anima.js`]: "https://cdn.jsdelivr.net/npm/aos@2.3.4/dist/aos.js",
  [`${T}aos_anima.css`]: "https://cdn.jsdelivr.net/npm/aos@2.3.4/dist/aos.css",
  [`${T}jquery-ui-min.js`]: "https://code.jquery.com/ui/1.12.1/jquery-ui.min.js",
  [`${T}tabletop.js`]: "https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js",
  [`${T}bootstrap-4-3-min.css`]: "https://cdn.jsdelivr.net/npm/bootstrap@4.3.1/dist/css/bootstrap.min.css",
};
const DROP = /googletagmanager|gtag\(|recaptcha|translate\.google|googleTranslate|stats\.min\.js|\/_ext\/|_nuxt|__NUXT__|speculationrules|MrWebAnalytics|fbq\(/;
const localAssets = new Set();

const mapUrl = (u) => {
  const p = u.split("?")[0];
  if (CDN[p]) return CDN[p];
  if (p.startsWith("/assets/cdnjs.cloudflare.com/")) return "https:/" + p.slice(7);
  if (p.startsWith("/assets/") && /\.(css|js)$/.test(p)) { localAssets.add(p); return p; }
  return u;
};
const contact = (s) => CONTACT.reduce((a, [re, to]) => a.replace(re, to), s);
// One file per image: Sapo thumb sizes point back at the original, made absolute so localize-images fetches it.
const images = (s) => s
  .replace(/\/assets\/mrweb\.dktcdn\.net\/thumb\/[a-z0-9]+\//g, "/assets/mrweb.dktcdn.net/")
  .replace(/(?<=["'(\s,])(\/assets\/[^"'\s)<>\\,]+?\.(?:jpe?g|png|gif|webp))(\?[^"'\s)<>\\]*)?(?=["'\s)<>\\,])/gi, `${ORIGIN}$1`);
const scriptsOf = (html) => [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)]
  .filter(([, attrs]) => !/application\/(ld\+)?json/.test(attrs))
  .map(([, attrs, code]) => ({ src: attrs.match(/src=["']?([^"' >]+)/)?.[1] ?? null, code: code.trim() }))
  .filter((s) => (s.src || s.code) && !DROP.test((s.src ?? "") + s.code))
  .map((s) => ({ src: s.src && mapUrl(s.src), code: images(contact(s.code)) }));
const cssOf = (html) => [...new Set([...html.matchAll(/<link[^>]*href="([^"]+)"[^>]*>/g)]
  .filter(([tag]) => /rel="stylesheet"|type="text\/css"/.test(tag) && !/_nuxt|fonts\.googleapis/.test(tag))
  .map(([, href]) => mapUrl(href.replace(/&amp;/g, "&"))))];
const clean = (html) => images(contact(html
  .replace(/<script[\s\S]*?<\/script>/g, "")
  .replace(/<link[^>]*rel="(stylesheet|preload|prefetch)"[^>]*>/g, "")
  .replace(/<link href="[^"]*" rel="stylesheet"[^>]*>/g, "")));

const files = (await readdir(raw)).filter((f) => f.endsWith(".html")).sort();
const htmlOf = Object.fromEntries(await Promise.all(files.map(async (f) => [f, await readFile(path.join(raw, f), "utf8")])));
const typeOf = (f) => htmlOf[f].match(/og:type" content="([a-z]+)"/)?.[1];
// Keep the posts/products the home page links to first, then alphabetical.
const home = htmlOf["index.html"];
const linked = (f) => (home.includes(`href="/${f.replace(/\.html$/, "")}"`) ? 0 : 1);
const keep = new Set(), dropped = {};
for (const type of Object.keys(CAP)) {
  const list = files.filter((f) => typeOf(f) === type).sort((a, b) => linked(a) - linked(b) || a.localeCompare(b));
  list.slice(0, CAP[type]).forEach((f) => keep.add(f));
  list.slice(CAP[type]).forEach((f) => (dropped[f.replace(/\.html$/, "")] = type === "product" ? "/collections/all" : "/tin-tuc"));
}
// Links to posts/products beyond the cap go to their listing page instead of a 404.
const relink = (s) => s.replace(/href="\/([^"?#]+)"/g, (m, slug) => (dropped[slug] ? `href="${dropped[slug]}"` : m));

await rm("src/data/pages", { recursive: true, force: true });
await mkdir("src/data/pages", { recursive: true });
const routes = [];
for (const f of files) {
  if (typeOf(f) && CAP[typeOf(f)] && !keep.has(f)) continue;
  const html = htmlOf[f];
  const body = html.slice(html.indexOf("<body"));
  const h = body.indexOf('<header class="header"'), he = body.indexOf("</header>") + 9, ft = body.indexOf('<footer class="footer"');
  if (h < 0 || ft < 0) { console.warn("skip (no header/footer)", f); continue; }
  const slug = f.replace(/\.html$/, "");
  const page = {
    route: slug === "index" ? "/" : `/${slug.replaceAll("__", "/")}`,
    title: contact(html.match(/<title>([^<]*)/)?.[1] ?? "").trim(),
    description: contact(html.match(/<meta name="description" content="([^"]*)/)?.[1] ?? ""),
    css: cssOf(html),
    html: relink(clean(body.slice(he, ft))),
    // Scripts in document order (head + body); the header/footer ones are identical on every page.
    scripts: scriptsOf(html),
  };
  await writeFile(`src/data/pages/${slug}.json`, JSON.stringify(page));
  routes.push(page.route);
}

const hb = home.slice(home.indexOf("<body"));
const CREDIT = '<div class="nad-credit" style="text-align:center;padding:12px 0;font-size:13px">Design &amp; development by <a href="https://nadtech.app/" style="font-weight:600">NAD</a></div>';
const footer = clean(hb.slice(hb.indexOf('<footer class="footer"'), hb.lastIndexOf("</div></div>")))
  .replace(/(Bản quyền thuộc về[\s\S]{0,200}?>)\s*MrWeb\s*</, "$1NAD Technologies<")
  .replace(/<\/footer>/, `${CREDIT}</footer>`);
await writeFile("src/data/layout.json", JSON.stringify({
  header: relink(clean(hb.slice(hb.indexOf('<header class="header"'), hb.indexOf("</header>") + 9))),
  footer: relink(footer),
}));
await writeFile("src/data/routes.json", JSON.stringify(routes, null, 1));
console.log(routes.length, "pages; dropped", Object.keys(dropped).length, "over-cap posts/products");

// Mirror the theme's own CSS/JS; CSS url() rasters become local WebP.
const exists = (p) => access(p).then(() => true, () => false);
const get = async (p) => {
  const r = await fetch(ORIGIN + p, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(`${r.status} ${p}`);
  return Buffer.from(await r.arrayBuffer());
};
for (const a of localAssets) {
  const dest = path.join("public", a);
  await mkdir(path.dirname(dest), { recursive: true });
  let buf;
  try { buf = await get(a); } catch (e) { console.warn("skip", e.message); continue; }
  if (a.endsWith(".css")) {
    let css = contact(buf.toString());
    for (const [, u] of css.matchAll(/url\(["']?(\/assets\/[^)"'?#]+\.(?:png|jpe?g|gif))/gi)) {
      const local = `/images/css/${path.basename(u).replace(/\.[^.]+$/, "").replace(/[^a-z0-9-_]/gi, "-")}.webp`;
      if (!(await exists("public" + local))) {
        await mkdir("public/images/css", { recursive: true });
        try { await sharp(await get(u)).webp({ quality: 80 }).toFile("public" + local); } catch (e) { console.warn("skip", e.message); continue; }
      }
      css = css.replaceAll(new RegExp(u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(\\?[^)\"']*)?", "g"), local);
    }
    for (const [, u] of css.matchAll(/url\(["']?(\/assets\/[^)"'?#]+\.svg)/gi)) {
      if (!(await exists("public" + u))) try { await mkdir(path.dirname("public" + u), { recursive: true }); await writeFile("public" + u, await get(u)); } catch (e) { console.warn("skip", e.message); }
    }
    await writeFile(dest, css);
  } else await writeFile(dest, contact(buf.toString()));
}
console.log("mirrored", localAssets.size, "theme css/js files");
