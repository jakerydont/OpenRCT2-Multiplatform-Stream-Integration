class ConnectionStatus {
    constructor(config) {
        const youtubeEnabled = config.youtube?.enabled === true
            || Boolean(config.youtube?.apiKey)
            || Boolean(config.youtube?.channelName)
            || Boolean(config.youtube?.channelId);
        const tiktokEnabled = config.tiktok?.enabled === true
            || Boolean(config.tiktok?.uniqueId)
            || Boolean(config.tiktok?.uniqueID);
        this.status = {
            relay: {
                connected: true,
                detail: "Relay running"
            },
            plugin: {
                connected: false,
                detail: "Waiting for OpenRCT2 plugin"
            },
            twitch: {
                enabled: config.twitch?.enabled !== false,
                connected: false,
                detail: "Connecting..."
            },
            youtube: {
                enabled: youtubeEnabled,
                connected: false,
                detail: youtubeEnabled ? "Connecting..." : "Disabled"
            },
            tiktok: {
                enabled: tiktokEnabled,
                connected: false,
                detail: tiktokEnabled ? "Connecting..." : "Disabled"
            }
        };
    }

    update(platform, connected, detail) {
        if (!this.status[platform]) {
            return;
        }
        if (this.status[platform].enabled === false) {
            this.status[platform].connected = false;
            this.status[platform].detail = "Disabled";
            return;
        }
        this.status[platform] = {
            ...this.status[platform],
            connected,
            detail
        };
    }

    setEnabled(platform, enabled) {
        if (!this.status[platform]) {
            return;
        }
        this.status[platform].enabled = enabled;
        if (!enabled) {
            this.status[platform].connected = false;
        }
    }

    snapshot(pluginConnected = null) {
        if (pluginConnected !== null) {
            this.status.plugin = {
                connected: pluginConnected,
                detail: pluginConnected
                    ? "OpenRCT2 plugin connected"
                    : "Waiting for OpenRCT2 plugin"
            };
        }
        return {
            type: "STATUS",
            relay: { ...this.status.relay },
            plugin: { ...this.status.plugin },
            twitch: { ...this.status.twitch },
            youtube: { ...this.status.youtube },
            tiktok: { ...this.status.tiktok }
        };
    }
}

export default ConnectionStatus;
