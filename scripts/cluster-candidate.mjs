import { guard, docker, node } from "./local-cluster.mjs";
import { loadImage } from "./cluster-images.mjs";
import { writeFileSync } from "node:fs";
export function pin() {
  guard();
  const digest = docker(
    "exec",
    node,
    "ctr",
    "-n",
    "k8s.io",
    "images",
    "ls",
  ).match(
    /^docker\.io\/library\/campusflow:kind\s+\S+\s+(sha256:[0-9a-f]{64})/m,
  )?.[1];
  if (!digest) throw Error("Expected local CampusFlow image");
  const image = "docker.io/library/campusflow@" + digest;
  docker(
    "exec",
    node,
    "ctr",
    "-n",
    "k8s.io",
    "images",
    "tag",
    "--force",
    "docker.io/library/campusflow:kind",
    image,
  );
  console.log("Loaded release candidate", image);
  writeFileSync(".local/kind-image.txt", image + "\n");
}
if (process.argv[2] === "--build-candidate") {
  guard();
  docker("build", "--target", "campus", "-t", "campusflow:kind", ".");
  await loadImage("campusflow:kind");
  pin();
}
