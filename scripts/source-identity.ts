// Source identity for evaluation runs: hashes every local file that the entry
// files import, directly or indirectly, so a checkpoint can't be resumed after
// any behavior dependency changes. Imports are found by reading the source;
// relative paths and the "@/" alias (tsconfig paths) are followed.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const EXTENSIONS = [".ts", ".tsx", ".mts", ".js", ".mjs", ".json"];
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;

function resolveLocal(specifier: string, fromFile: string, root: string): string | null {
  const base = specifier.startsWith("@/") ? join(root, specifier.slice(2)) : specifier.startsWith(".") ? resolve(dirname(fromFile), specifier) : null;
  if (!base) return null; // a package: covered by the lockfile hash
  const candidates = [base, ...EXTENSIONS.map((ext) => base + ext), ...EXTENSIONS.map((ext) => join(base, `index${ext}`))];
  const found = candidates.find((c) => existsSync(c) && statSync(c).isFile());
  if (!found) throw new Error(`Cannot resolve "${specifier}" imported by ${relative(root, fromFile)}`);
  return found;
}

/** Sorted, root-relative paths of the entry files and every local file they import. */
export function sourceClosure(entries: string[], root: string): string[] {
  const seen = new Set<string>();
  const queue = entries.map((e) => resolve(root, e));
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (file.endsWith(".json")) continue;
    for (const [, specifier] of readFileSync(file, "utf8").matchAll(SPECIFIER)) {
      const dep = resolveLocal(specifier, file, root);
      if (dep && !seen.has(dep)) queue.push(dep);
    }
  }
  return [...seen].map((f) => relative(root, f)).sort();
}

/** One hash over the source closure plus the dependency lockfile. */
export function sourceIdentity(entries: string[], root: string): { hash: string; files: string[] } {
  const files = sourceClosure(entries, root);
  const lock = ["package-lock.json"].filter((f) => existsSync(join(root, f)));
  const hasher = createHash("sha256");
  for (const file of [...files, ...lock]) hasher.update(file).update("\0").update(readFileSync(join(root, file))).update("\0");
  return { hash: hasher.digest("hex"), files: [...files, ...lock] };
}
