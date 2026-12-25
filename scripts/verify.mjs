import { run } from "./run.mjs";
for (const check of ["db:generate", "lint", "typecheck", "test", "build"])
  run("run", check);
