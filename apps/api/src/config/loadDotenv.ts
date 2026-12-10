import { existsSync } from "node:fs";

// Node 20.12+/24 can load .env natively; no extra dependency needed.
if (existsSync(".env")) process.loadEnvFile(".env");
