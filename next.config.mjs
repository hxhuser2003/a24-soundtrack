import { fileURLToPath } from "node:url";
import path from "node:path";

/** @type {import('next').NextConfig} */
export default {
  // Pin the root so a stray lockfile in a parent folder isn't picked up.
  outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)),
};
