import { guard, kubectl, json, ns, apply } from "./local-cluster.mjs";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
export async function checkPolicy() {
  guard();
  const test = "policy-" + randomUUID().slice(0, 8);
  const check = `const net=require('net');function probe(host,port){return new Promise(r=>{const s=net.connect(port,host);s.on('connect',()=>{s.destroy();r('open')});s.on('error',e=>r(e.code));s.setTimeout(2400,()=>{s.destroy();r('timeout')})})}
;(async()=>{const ok=await probe('campus-mail',1025),blocked=await probe('campus-db',5432),ingress=await probe('campusflow',3210);console.log(ok,blocked,ingress);process.exit(ok==='open'&&[blocked,ingress].every(x=>['timeout','ECONNREFUSED','EHOSTUNREACH','ETIMEDOUT'].includes(x))?0:1)})()`;
  apply({
    apiVersion: "batch/v1",
    kind: "Job",
    metadata: { namespace: ns, name: test },
    spec: {
      ttlSecondsAfterFinished: 60,
      backoffLimit: 0,
      activeDeadlineSeconds: 35,
      template: {
        spec: {
          automountServiceAccountToken: false,
          restartPolicy: "Never",
          containers: [
            {
              name: "policy",
              image: "node:24-bookworm-slim",
              imagePullPolicy: "Never",
              command: ["node", "-e", check],
              securityContext: {
                runAsUser: 1000,
                runAsNonRoot: true,
                allowPrivilegeEscalation: false,
                capabilities: { drop: ["ALL"] },
              },
            },
          ],
        },
      },
    },
  });
  for (let i = 0; i < 20; i++) {
    const job = json("get", "job", test, "-n", ns);
    if (job.status.succeeded || job.status.failed) {
      console.log(
        "Network policy (mail, database, workload)",
        kubectl(["logs", "job/" + test, "-n", ns]),
      );
      assert(
        job.status.succeeded,
        "CampusFlow network isolation failed. Check the local Kind network controller before using this environment.",
      );
      break;
    }
    if (i === 19) throw Error("Policy job timeout");
    await delay(1000);
  }
}
