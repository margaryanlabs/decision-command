// Generate TanStack's route type registry before TypeScript checks.
// The Vite plugin generates it at buildStart, which otherwise runs after
// npm's prebuild typecheck. A newly added file route needs this earlier pass.
import { Generator, getConfig } from "@tanstack/router-generator";

const root = process.cwd();
const generator = new Generator({ root, config: getConfig({}, root) });
await generator.run();
