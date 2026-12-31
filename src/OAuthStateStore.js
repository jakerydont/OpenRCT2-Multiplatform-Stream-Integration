import crypto from "node:crypto";

class OAuthStateStore {
    constructor() {
        this.states = new Map();
    }

    create(platform) {
        this.prune();
        const state = crypto.randomBytes(32).toString("hex");
        this.states.set(state, {
            platform,
            expiresAt: Date.now() + 10 * 60 * 1000
        });
        return state;
    }

    consume(platform, state) {
        if (!state) {
            return false;
        }
        const entry = this.states.get(state);
        if (!entry || entry.platform !== platform) {
            return false;
        }
        this.states.delete(state);
        return entry.expiresAt >= Date.now();
    }

    prune() {
        for (const [state, entry] of this.states) {
            if (entry.expiresAt < Date.now()) {
                this.states.delete(state);
            }
        }
    }
}

export default OAuthStateStore;
