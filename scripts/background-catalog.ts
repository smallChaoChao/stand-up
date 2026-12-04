import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";

export interface BackgroundOption {
  id: string;
  label: string;
  file: string;
  base: string;
  poem: string;
}
const formats = new Set([".png", ".jpg", ".jpeg", ".webp", ".avif"]);
/** Run when Electrobun reads its config, before bundling or copying any assets. */
export function prepareBackgrounds(root = resolve(import.meta.dir, "..")) {
  const directory = join(root, "assets/bg");
  const metadataPath = join(root, "assets/backgrounds.json");
  const metadata: Record<string, Partial<BackgroundOption>> = existsSync(
    metadataPath,
  )
    ? JSON.parse(readFileSync(metadataPath, "utf8"))
    : {};
  const files = readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() && formats.has(extname(entry.name).toLowerCase()),
    )
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const ids = new Set<string>();
  const options = files.map((file) => {
    const id = basename(file, extname(file));
    if (!id || ids.has(id))
      throw new Error("Duplicate background filename stem: " + id);
    ids.add(id);
    const info = metadata[id] ?? {};
    return {
      id,
      file,
      label: info.label || id,
      base: /^#[0-9a-f]{6}$/i.test(info.base ?? "") ? info.base! : "#20211f",
      poem: info.poem || "",
    };
  });
  if (!options.length)
    throw new Error("Add at least one image to assets/bg before building");
  const output = join(root, "src/shared/background-catalog.generated.json");
  const text = JSON.stringify(options, null, 2) + "\n";
  if (!existsSync(output) || readFileSync(output, "utf8") !== text)
    writeFileSync(output, text);
  // Shared resources: originals are packaged once, both WebViews use relative URLs.
  const copy = Object.fromEntries(
    options.map((option) => [
      "assets/bg/" + option.file,
      "views/assets/backgrounds/" + option.file,
    ]),
  );
  return { options, copy };
}
if (import.meta.main)
  console.log(
    "Discovered " +
      prepareBackgrounds().options.length +
      " reminder backgrounds",
  );
