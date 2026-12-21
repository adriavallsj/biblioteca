import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { isAllowedValue, pemToArrayBuffer, replaceFrontMatterValue } from "./index.js";

test("accepts only the known book statuses", () => {
  for (const status of ["abandonat", "llegint", "llegit", "pendent"]) {
    assert.equal(isAllowedValue("estat", status), true);
  }
  assert.equal(isAllowedValue("estat", "esborrat"), false);
  assert.equal(isAllowedValue("estat", "Llegit"), false);
});

test("accepts ratings from 0 to 5 without reinterpreting zero", () => {
  for (let rating = 0; rating <= 5; rating += 1) {
    assert.equal(isAllowedValue("valoracio", rating), true);
  }
  assert.equal(isAllowedValue("valoracio", -1), false);
  assert.equal(isAllowedValue("valoracio", 6), false);
  assert.equal(isAllowedValue("valoracio", 2.5), false);
  assert.equal(isAllowedValue("valoracio", null), false);
  assert.equal(isAllowedValue("valoracio", true), false);
});

test("updates only the requested front matter field and preserves the rest", () => {
  const source = [
    "---",
    'titol: "El llibre"',
    'valoracio: "0"',
    "estat: pendent",
    "publicar: true",
    "---",
    "",
    "Text del llibre.",
    "",
  ].join("\n");

  const updated = replaceFrontMatterValue(source, "estat", "llegit");
  assert.match(updated, /estat: llegit/);
  assert.match(updated, /valoracio: "0"/);
  assert.match(updated, /Text del llibre\./);
});

test("can batch status and rating changes in one markdown update", () => {
  const source = "---\nestat: pendent\nvaloracio: 2\npublicar: true\n---\n";
  const updated = replaceFrontMatterValue(
    replaceFrontMatterValue(source, "estat", "llegit"),
    "valoracio",
    5,
  );
  assert.match(updated, /estat: llegit/);
  assert.match(updated, /valoracio: 5/);
});

test("refuses missing, duplicate, or disallowed fields", () => {
  assert.equal(replaceFrontMatterValue("---\nestat: pendent\n---\n", "tags", []), null);
  assert.equal(
    replaceFrontMatterValue("---\nestat: pendent\nestat: llegit\n---\n", "estat", "llegit"),
    null,
  );
  assert.equal(
    replaceFrontMatterValue("---\nestat: pendent\n---\n", "estat", "unknown"),
    null,
  );
});

test("imports both PKCS#1 and PKCS#8 GitHub App private keys", async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pkcs1 = privateKey.export({ format: "pem", type: "pkcs1" }).toString();
  const pkcs8 = privateKey.export({ format: "pem", type: "pkcs8" }).toString();

  for (const pem of [pkcs1, pkcs8]) {
    const imported = await crypto.subtle.importKey(
      "pkcs8",
      pemToArrayBuffer(pem),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"],
    );
    assert.equal(imported.type, "private");
  }
});
