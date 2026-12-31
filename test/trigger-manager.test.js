import test from "node:test";
import assert from "node:assert/strict";

import TriggerManager from "../src/TriggerManager.js";

function createActionManager() {
    return {
        triggered: [],
        trigger(action, params) {
            this.triggered.push({ action, params });
        }
    };
}

test("platform interaction takes precedence over global fallback", () => {
    const actions = createActionManager();
    const manager = new TriggerManager(actions, {
        twitch: {
            interactions: [
                {
                    trigger: { type: "COMMAND", command: "!spawn" },
                    action: "SPAWN_PEEPS"
                }
            ]
        },
        youtube: { interactions: [] },
        tiktok: { interactions: [] },
        interactions: [
            {
                trigger: { type: "COMMAND", command: "!spawn" },
                action: "EXPLODE_PEEPS"
            }
        ]
    });

    manager.trigger("COMMAND", { message: "!spawn 25", username: "test", subscriber: false }, "TWITCH");

    assert.equal(actions.triggered[0].action, "SPAWN_PEEPS");
    assert.equal(actions.triggered[0].params.message, "25");
});

test("global fallback is used when platform interaction is missing", () => {
    const actions = createActionManager();
    const manager = new TriggerManager(actions, {
        twitch: { interactions: [] },
        youtube: { interactions: [] },
        tiktok: { interactions: [] },
        interactions: [
            {
                trigger: { type: "CHANNEL_POINTS_REWARD", rewardTitle: "Spawn Peeps", limits: { min: 1, max: 100, default: 100 } },
                action: "SPAWN_PEEPS"
            }
        ]
    });

    manager.trigger("CHANNEL_POINTS_REWARD", { rewardTitle: "Spawn Peeps", message: "500", username: "test" }, "TWITCH");

    assert.equal(actions.triggered[0].action, "SPAWN_PEEPS");
    assert.equal(actions.triggered[0].params.message, "100");
});

test("subscriber-only commands are ignored for non-subscribers", () => {
    const actions = createActionManager();
    const manager = new TriggerManager(actions, {
        twitch: {
            interactions: [
                {
                    trigger: { type: "COMMAND", command: "!vip", subsOnly: true },
                    action: "FIX_RIDES"
                }
            ]
        },
        interactions: []
    });

    manager.trigger("COMMAND", { message: "!vip", username: "test", subscriber: false }, "TWITCH");

    assert.equal(actions.triggered.length, 0);
});

test("action parameters override event parameters", () => {
    const actions = createActionManager();
    const manager = new TriggerManager(actions, {
        twitch: { interactions: [] },
        youtube: { interactions: [] },
        tiktok: { interactions: [] },
        interactions: [
            {
                trigger: { type: "COMMAND", command: "!rain" },
                action: "FORCE_WEATHER",
                actionParams: { message: 4 }
            }
        ]
    });

    manager.trigger("COMMAND", { message: "!rain", username: "test", subscriber: false });

    assert.equal(actions.triggered[0].params.message, 4);
});
