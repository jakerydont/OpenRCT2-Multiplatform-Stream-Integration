import test from "node:test";
import assert from "node:assert/strict";

import OAuthStateStore from "../src/OAuthStateStore.js";

test("OAuth state is consumed once for the matching platform", () => {
    const store = new OAuthStateStore();
    const state = store.create("twitch");

    assert.equal(store.consume("youtube", state), false);
    assert.equal(store.consume("twitch", state), true);
    assert.equal(store.consume("twitch", state), false);
});

test("OAuth state rejects an unknown or missing state", () => {
    const store = new OAuthStateStore();

    assert.equal(store.consume("twitch", "unknown"), false);
    assert.equal(store.consume("twitch", null), false);
});
