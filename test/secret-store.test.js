import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import SecretStore from "../src/SecretStore.js";

test("secret store atomically merges platform credentials", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "openrct2-secrets-"));
    const filePath = path.join(directory, ".secrets.json");
    const store = new SecretStore(filePath);

    await store.set("twitch", { clientId: "client", clientSecret: "secret" });
    await store.set("twitch", { accessToken: "access", refreshToken: "refresh" });

    const secrets = store.load();
    assert.deepEqual(secrets.twitch, {
        clientId: "client",
        clientSecret: "secret",
        accessToken: "access",
        refreshToken: "refresh"
    });
    fs.rmSync(directory, { recursive: true });
});
