// Prisma 7 reads the database address from here, not from schema.prisma.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Relative SQLite paths resolve from the backend/ directory (always run commands from backend/).
  datasource: { url: process.env["DATABASE_URL"] ?? "file:./dev.db" },
});
