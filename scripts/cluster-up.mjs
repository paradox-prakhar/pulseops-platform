import {
  create,
  guard,
  docker,
  helm,
  kubectl,
  ns,
  run,
} from "./local-cluster.mjs";
import { images, loadImage } from "./cluster-images.mjs";
import { installAgent } from "./cluster-agent.mjs";
import { existsSync, readFileSync } from "node:fs";
const command = (...args) => console.log(run(process.execPath, args));
create();
if (!existsSync(".local/metrics.yaml"))
  throw Error(
    "Get the pinned metrics-server components as documented in docs/KUBERNETES.md",
  );
if (
  kubectl([
    "get",
    "crd",
    "applications.argoproj.io",
    "--ignore-not-found",
    "-o",
    "name",
  ]) &&
  kubectl([
    "get",
    "applications.argoproj.io",
    "campusflow",
    "-n",
    "argocd",
    "--ignore-not-found",
    "-o",
    "name",
  ])
) {
  console.log(
    "Argo CD already owns the deployment. Use the GitOps commands to promote another revision.",
  );
  process.exit(0);
}
for (const image of images) {
  if (image === "campusflow:kind" || image === "campusflow-migrate:local") {
    docker(
      "build",
      "--target",
      image.split(":")[0] === "campusflow" ? "campus" : "campus-migrate",
      "-t",
      image,
      ".",
    );
  } else {
    try {
      docker("image", "inspect", image, "-f", "{{.Id}}");
    } catch {
      docker("pull", image);
    }
  }
  await loadImage(image);
}
guard();
command("scripts/cluster-data.mjs");
command("scripts/cluster-metrics.mjs");
const image = readFileSync(".local/kind-image.txt", "utf8").trim();
console.log(
  helm(
    "upgrade",
    "--install",
    "campusflow",
    "infra/helm/campusflow",
    "--namespace",
    ns,
    "--wait",
    "--timeout",
    "180s",
    "--set-string",
    "image=" + image,
  ),
);
installAgent();
