import assert from "node:assert/strict";
import test from "node:test";
import { checkDeployment } from "../src/lib/config-health.ts";

const deployment = {
  url: "https://school.supabase.co",
  site: "https://screens.example.org",
  publicKey: "sb_publishable_example",
  serverKey: "sb_secret_example",
};

test("empty configuration is a demo, partial configuration fails readiness", () => {
  assert.deepEqual(checkDeployment({}), { demo: true, errors: [] });
  for (const field of Object.keys(deployment)) {
    const health = checkDeployment({ ...deployment, [field]: "" });
    assert.equal(health.demo, false);
    assert.ok(health.errors.length);
  }
});

test("the image build accepts public values alone but rejects a privileged browser key without logging it", () => {
  const config = { ...deployment, serverKey: undefined };
  assert.deepEqual(checkDeployment(config, true).errors, []);
  const errors = checkDeployment({ ...config, publicKey: deployment.serverKey }, true).errors;
  assert.ok(errors.length);
  assert.ok(!errors.join().includes(deployment.serverKey));
});

test("legacy local Supabase keys and loopback addresses work; insecure remote addresses fail", () => {
  const key = (role: string) => `header.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.signature`;
  const local = {
    url: "http://127.0.0.1:54321", site: "http://localhost:3000",
    publicKey: key("anon"), serverKey: key("service_role"),
  };
  assert.deepEqual(checkDeployment(local).errors, []);
  assert.ok(checkDeployment({ ...local, publicKey: local.serverKey }).errors.length);
  for (const url of ["http://remote.example.org", "https://example.org/path", "https://user:password@example.org"]) {
    assert.ok(checkDeployment({ ...deployment, url }).errors.length);
  }
});
