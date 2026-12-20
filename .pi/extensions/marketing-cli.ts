import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const extensionDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(extensionDir, "../..");
const skillsDir = resolve(packageRoot, "skills");

export default function marketingCliPiExtension(pi: {
  on: (event: string, handler: () => Promise<{ skillPaths: string[] }>) => void;
}) {
  pi.on("resources_discover", async () => ({ skillPaths: [skillsDir] }));
}
