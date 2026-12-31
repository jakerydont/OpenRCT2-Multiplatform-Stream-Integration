class TikTokChatReader {
    constructor(actionManager, triggerManager, config, integrationApp) {
        this.actionManager = actionManager;
        this.triggerManager = triggerManager;
        this.integrationApp = integrationApp;
        this.uniqueId = config.tiktok?.uniqueId ?? config.tiktok?.uniqueID ?? "";
        this.connection = null;
        this.connected = false;
    }

    async connect() {
        if (!this.uniqueId) {
            console.warn("TikTok integration disabled: uniqueId is not configured");
            return { isConnected: false };
        }
        try {
            const packageName = "tiktok-live-connector";
            const { TikTokLiveConnection } = await import(packageName);
            this.connection = new TikTokLiveConnection(this.uniqueId);
            this.connection.on("chat", (message) => {
                this.triggerManager.trigger("COMMAND", {
                    message: message.comment,
                    username: message.uniqueId,
                    subscriber: Boolean(message.isSubscriber)
                }, "TIKTOK");
            });
            this.connection.on("gift", (message) => {
                if ((message.diamondCount ?? 0) >= 1) {
                    this.triggerManager.trigger("CHANNEL_POINTS_REWARD", {
                        rewardTitle: "Thanos",
                        message: String(message.diamondCount),
                        username: message.uniqueId,
                        subscriber: Boolean(message.isSubscriber)
                    }, "TIKTOK");
                }
            });
            await this.connection.connect();
            this.connected = true;
            console.log("Connected to TikTok live chat");
            return { isConnected: true };
        } catch (error) {
            console.error("TikTok connection failed:", error.message);
            return { isConnected: false };
        }
    }

    async disconnect() {
        if (this.connection?.disconnect) {
            await this.connection.disconnect();
        }
        this.connected = false;
    }
}

export default TikTokChatReader;
