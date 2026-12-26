import { guard, node, docker } from "./local-cluster.mjs";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { once } from "node:events";
export const metrics = "registry.k8s.io/metrics-server/metrics-server:v0.8.0";
export const images = [
  "postgres:18.7-alpine",
  "axllent/mailpit:v1.27",
  "traefik:v3.6",
  metrics,
  "campusflow-migrate:local",
  "campusflow:kind",
  "node:24-bookworm-slim",
];
export async function loadImage(image) {
  const opts = { windowsHide: true };
  const sender = spawn(
    "docker",
    ["image", "save", "--platform", "linux/amd64", image],
    { ...opts, stdio: ["ignore", "pipe", "inherit"] },
  );
  const receiver = spawn(
    "docker",
    [
      "exec",
      "-i",
      node,
      "ctr",
      "--namespace=k8s.io",
      "images",
      "import",
      "--platform",
      "linux/amd64",
      "-",
    ],
    { ...opts, stdio: ["pipe", "ignore", "inherit"] },
  );
  const [[sent], [received]] = await Promise.all([
    once(sender, "close"),
    once(receiver, "close"),
    pipeline(sender.stdout, receiver.stdin),
  ]);
  if (sent !== 0 || received !== 0) throw Error("Failed to load " + image);
  const { status: ref, info } = JSON.parse(
    docker("exec", node, "crictl", "inspecti", image),
  );
  if (
    JSON.stringify(info.imageSpec.rootfs.diff_ids) !==
    docker(
      "image",
      "inspect",
      "--platform",
      "linux/amd64",
      image,
      "--format",
      "{{json .RootFS.Layers}}",
    )
  )
    throw Error("Layer mismatch for " + image);
  console.log(image, ref.id);
  return ref;
}
export async function ensureImage(image) {
  guard();
  try {
    docker("exec", node, "crictl", "inspecti", image);
    return;
  } catch {
    try {
      docker("image", "inspect", image, "--format", "{{.Id}}");
    } catch {
      docker("pull", image);
    }
    await loadImage(image);
  }
}
if (process.argv[2] === "--load-images") {
  guard();
  for (const image of images) await loadImage(image);
}
