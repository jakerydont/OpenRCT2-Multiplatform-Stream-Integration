import test from "node:test";
import assert from "node:assert/strict";

import ConnectionStatus from "../src/ConnectionStatus.js";

test("status snapshot contains all platforms and plugin state", () => {
    const status = new ConnectionStatus({
        twitch: { enabled: true },
        youtube: { enabled: true },
        tiktok: { enabled: true }
    });

    status.update("twitch", true, "Twitch chat connected");
    status.update("youtube", false, "YouTube live chat unavailable");
    status.update("tiktok", true, "TikTok live chat connected");

    const snapshot = status.snapshot(true);

    assert.equal(snapshot.type, "STATUS");
    assert.equal(snapshot.relay.connected, true);
    assert.equal(snapshot.plugin.connected, true);
    assert.equal(snapshot.twitch.connected, true);
    assert.equal(snapshot.youtube.connected, false);
    assert.equal(snapshot.tiktok.connected, true);
});

test("disabled platform remains disabled and disconnected", () => {
    const status = new ConnectionStatus({
        twitch: { enabled: true },
        youtube: { enabled: false },
        tiktok: { enabled: false }
    });

    status.update("youtube", true, "Unexpected connected state");
    const snapshot = status.snapshot(false);

    assert.equal(snapshot.youtube.connected, false);
    assert.equal(snapshot.youtube.detail, "Disabled");
});
