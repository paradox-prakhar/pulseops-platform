import { spawn } from "node:child_process";
import { guard, context, config } from "./local-cluster.mjs";
export async function forward(namespace, target, remote, local = "") {
  const child = spawn(
    "kubectl",
    [
      "--context",
      context,
      "--kubeconfig",
      config,
      "-n",
      namespace,
      "port-forward",
      "--address",
      "127.0.0.1",
      target,
      local + ":" + remote,
    ],
    { windowsHide: true },
  );
  const close = () => child.kill();
  const done = new Promise((resolve) => child.once("exit", resolve));
  const base = await new Promise((resolve, reject) => {
    let error = "";
    const timeout = setTimeout(() => {
      close();
      reject(Error("Forwarding timed out"));
    }, 30000);
    child.on("error", reject);
    child.stderr.on("data", (buffer) => {
      error = buffer.toString().slice(-240);
    });
    child.once("exit", () => {
      clearTimeout(timeout);
      reject(Error("Forwarding stopped. " + error));
    });
    child.stdout.on("data", (buffer) => {
      const port = buffer.toString().match(/127\.0\.0\.1:(\d+)/)?.[1];
      if (port) {
        clearTimeout(timeout);
        resolve("http://127.0.0.1:" + port);
      }
    });
  });
  return { base, close, done };
}
export async function serve(name, port, targetPort) {
  let closing = false,
    stop;
  const quit = () => {
    closing = true;
    stop?.();
  };
  process.on("SIGTERM", quit);
  process.on("SIGINT", quit);
  let retries = 0;
  while (!closing) {
    guard();
    let tunnel;
    try {
      tunnel = await forward(
        "monitoring",
        "deployment/" + name,
        targetPort,
        port,
      );
      retries = 0;
    } catch (error) {
      if (
        ++retries > 5 ||
        /address already in use|unable to listen/i.test(error.message)
      )
        throw error;
      console.log("Waiting for the " + name + " pod");
      await new Promise((resolve) => setTimeout(resolve, 3000));
      continue;
    }
    console.log(name + " listening at " + tunnel.base);
    stop = tunnel.close;
    if (closing) stop();
    await tunnel.done;
    if (!closing) await new Promise((r) => setTimeout(r, 2500));
  }
}
if (process.argv[2] === "--desk") await serve("operations", 3400, 8080);
