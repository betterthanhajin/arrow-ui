import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Serve the same file as the demo uses, with no source files read at runtime.
export const dynamic = "force-static";

export async function GET() {
  const source = await readFile(
    join(process.cwd(), "components", "ArrowMenu.tsx"),
    "utf8",
  );
  return new Response(source, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="ArrowMenu.tsx"',
      "X-Content-Type-Options": "nosniff",
    },
  });
}
