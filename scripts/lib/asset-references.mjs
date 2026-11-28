import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const site = new URL("https://hub.example/");
const htmlReferences = /\b(?:src|href)\s*=\s*(["'])([^"'\n]+)\1/gi;
const moduleReferences = /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)(["'`])((?:\.{1,2}\/|\/)[^"'`\n]+)\1/g;
const quotedReferences = /(["'`])([^"'`\s]+)\1|\burl\(\s*([^\s"')]+)\s*\)/g;

function localReference(reference, from) {
  const url = URL.parse(reference, new URL(from, site));
  return url?.origin === site.origin ? url : null;
}

function localPath(url) {
  try {
    return decodeURIComponent(url.pathname.slice(1));
  } catch {
    return null;
  }
}

function versions(references) {
  const byPath = new Map();
  for (const url of references) {
    if (!url.searchParams.has("v")) continue;
    const path = localPath(url);
    if (!path) continue;
    if (!byPath.has(path)) byPath.set(path, new Set());
    byPath.get(path).add(url.search);
  }
  return byPath;
}

function listFiles(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1));
}

export function checkAssetReferences(root) {
  const read = (path) => readFileSync(join(root, path), "utf8");
  const html = read("index.html");
  const manifest = read("manifest.webmanifest");
  const shell = read("sw.js").match(/\bconst\s+SHELL_ASSETS\s*=\s*\[([\s\S]*?)\]\s*;/)?.[1];
  const assets = listFiles(join(root, "assets")).map((path) => `assets/${path}`).sort();
  const scripts = assets.filter((path) => path.startsWith("assets/js/") && /\.m?js$/.test(path));
  const references = [
    ...Array.from(html.matchAll(htmlReferences), (match) => localReference(match[2], "index.html")),
    ...(JSON.parse(manifest).icons || []).map(({ src }) => localReference(src, "manifest.webmanifest")),
    ...scripts.flatMap((path) => Array.from(read(path).matchAll(moduleReferences), (match) => localReference(match[2], path))),
  ].filter(Boolean);
  const cached = Array.from((shell || "").matchAll(quotedReferences), (match) => localReference(match[2] || match[3], "sw.js")).filter(Boolean);

  const errors = [];
  if (!shell) errors.push("sw.js: SHELL_ASSETS is missing or empty.");
  const sourceVersions = versions(references);
  const shellVersions = versions(cached);
  for (const path of new Set([...sourceVersions.keys(), ...shellVersions.keys()])) {
    const declared = sourceVersions.get(path) || new Set();
    const precached = shellVersions.get(path) || new Set();
    if (declared.size !== 1 || precached.size !== 1 || [...declared].some((version) => !precached.has(version))) {
      const sourceQueries = [...declared].join(", ") || "no version";
      const shellQueries = [...precached].join(", ") || "no version";
      errors.push(`${path}: expected one matching version. References use ${sourceQueries}. sw.js SHELL_ASSETS uses ${shellQueries}.`);
    }
    if (!existsSync(join(root, path))) errors.push(`${path}: versioned shell asset does not exist.`);
  }

  const deployedSources = [
    ...assets.filter((path) => /\.(?:css|m?js|svg)$/.test(path)),
    ...listFiles(join(root, "data")).filter((path) => path.endsWith(".json")).map((path) => `data/${path}`),
  ];
  const used = new Set([...references, ...cached].map((url) => localPath(url)));
  for (const path of deployedSources) {
    for (const [, , quoted, unquoted] of read(path).matchAll(quotedReferences)) {
      const target = localReference(quoted || unquoted, path);
      if (target && target.pathname !== new URL(path, site).pathname) used.add(localPath(target));
    }
  }

  const warnings = assets
    // Self-hosted fonts ship their license notices as standalone files.
    .filter((path) => !used.has(path) && !/^assets\/fonts\/[^/]+-OFL\.txt$/.test(path))
    .map((path) => `Unreferenced asset: ${path}`);
  return { errors, warnings };
}
