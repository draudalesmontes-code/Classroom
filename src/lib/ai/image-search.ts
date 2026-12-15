import { imageSourceLine, orderPicks } from "../editor/images";
import type { ImagePick } from "../editor/types";

async function search(url: string, params: Record<string, string>) {
  const response = await fetch(url + "?" + new URLSearchParams(params), {
    signal: AbortSignal.timeout(8000),
    headers: { "User-Agent": "Homeroom/1.0 (teacher slide editor)" },
  });
  if (!response.ok) return null;
  return response.json();
}

function pick(
  sourceKind: "openverse" | "wikimedia",
  description: string,
  url: string,
  landingUrl: string,
  alt: string,
  creator: string,
  license: string,
): ImagePick[] {
  if (
    !creator?.trim() ||
    !/^https:\/\//.test(url) ||
    !/^https:\/\//.test(landingUrl) ||
    !/^(?:CC BY(?:-SA)?|CC0|Public domain|PDM)(?: [\d.]+)?$/i.test(license)
  )
    return [];
  return [
    {
      sourceKind,
      description,
      url,
      landingUrl,
      alt: alt || description,
      creator,
      license,
      sourceLine: imageSourceLine({ sourceKind, creator, license }),
    },
  ];
}

async function openverse(description: string) {
  const data = await search("https://api.openverse.org/v1/images/", {
    q: description,
    license_type: "commercial,modification",
    page_size: "12",
    mature: "false",
  });
  const results: {
    url: string;
    foreign_landing_url: string;
    title: string;
    creator: string;
    license: string;
    license_version: string;
  }[] = data?.results ?? [];
  return results.flatMap((r) => {
    const code = (r.license ?? "").toUpperCase();
    const license = ((code.startsWith("BY") ? "CC " : "") + code + " " + (r.license_version || "")).trim();
    return pick("openverse", description, r.url, r.foreign_landing_url, r.title, r.creator, license);
  });
}

async function commons(description: string) {
  const data = await search("https://commons.wikimedia.org/w/api.php", {
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrnamespace: "6",
    gsrsearch: description + " filetype:bitmap|drawing",
    gsrlimit: "12",
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "960",
  });
  const pages: {
    title: string;
    imageinfo?: {
      url: string;
      thumburl: string;
      descriptionurl: string;
      extmetadata: Record<string, { value: string }>;
    }[];
  }[] = data?.query?.pages ?? [];
  return pages.flatMap((page) => {
    const info = page.imageinfo?.[0];
    if (!info?.extmetadata) return [];
    const creator = info.extmetadata.Artist?.value.replace(/<[^>]*>/g, "").trim() || "";
    return pick(
      "wikimedia",
      description,
      info.thumburl || info.url,
      info.descriptionurl,
      page.title.replace(/^File:/, ""),
      creator,
      info.extmetadata.LicenseShortName?.value || "",
    );
  });
}

export async function searchImages(description: string) {
  const results = await Promise.allSettled([openverse(description), commons(description)]);
  return orderPicks(results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])));
}
