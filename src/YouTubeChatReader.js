class YouTubeChatReader {
    constructor(actionManager, triggerManager, config, integrationApp) {
        this.actionManager = actionManager;
        this.triggerManager = triggerManager;
        this.integrationApp = integrationApp;
        this.config = config.youtube ?? {};
        this.apiKey = this.config.apiKey ?? process.env.YOUTUBE_API_KEY;
        this.channelName = this.config.channelName ?? "";
        this.channelId = this.config.channelId ?? "";
        this.liveVideoId = this.config.liveVideoId ?? "";
        this.chatId = "";
        this.pollInterval = Number(this.config.pollInterval ?? 5000);
        this.previousMessageIds = new Set();
        this.interval = null;
        this.connected = false;
    }

    async connect() {
        if (!this.apiKey) {
            console.warn("YouTube integration disabled: YOUTUBE_API_KEY is not configured");
            return { isConnected: false };
        }

        try {
            if (!this.channelId && this.channelName) {
                this.channelId = await this.getChannelId(this.channelName);
            }
            if (!this.liveVideoId && this.channelId) {
                this.liveVideoId = await this.getLiveVideoId(this.channelId);
            }
            if (!this.liveVideoId) {
                console.warn("YouTube integration disabled: no live video found");
                return { isConnected: false };
            }
            this.chatId = await this.getChatId(this.liveVideoId);
            if (!this.chatId) {
                console.warn("YouTube integration disabled: live chat unavailable");
                return { isConnected: false };
            }
            this.connected = true;
            this.interval = setInterval(() => this.getChatMessages(), this.pollInterval);
            console.log("Connected to YouTube live chat");
            return { youTubeLiveVideoId: this.liveVideoId, chatId: this.chatId, isConnected: true };
        } catch (error) {
            console.error("YouTube connection failed:", error.message);
            return { isConnected: false };
        }
    }

    async disconnect() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
        this.connected = false;
    }

    async getJson(url) {
        const response = await fetch(url);
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error?.message ?? `YouTube API returned ${response.status}`);
        }
        return data;
    }

    async getChannelId(channelName) {
        const handle = encodeURIComponent(channelName.replace(/^@/, ""));
        const data = await this.getJson(`https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=${handle}&key=${encodeURIComponent(this.apiKey)}`);
        return data.items?.[0]?.id ?? "";
    }

    async getLiveVideoId(channelId) {
        const data = await this.getJson(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&eventType=live&channelId=${encodeURIComponent(channelId)}&key=${encodeURIComponent(this.apiKey)}`);
        return data.items?.[0]?.id?.videoId ?? "";
    }

    async getChatId(videoId) {
        const data = await this.getJson(`https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&key=${encodeURIComponent(this.apiKey)}&id=${encodeURIComponent(videoId)}`);
        return data.items?.[0]?.liveStreamingDetails?.activeLiveChatId ?? "";
    }

    async getUserName(userId) {
        const data = await this.getJson(`https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${encodeURIComponent(userId)}&key=${encodeURIComponent(this.apiKey)}`);
        return data.items?.[0]?.snippet?.title ?? userId;
    }

    async getChatMessages() {
        if (!this.chatId) {
            return;
        }
        try {
            const data = await this.getJson(`https://www.googleapis.com/youtube/v3/liveChat/messages?part=id,snippet,authorDetails&key=${encodeURIComponent(this.apiKey)}&liveChatId=${encodeURIComponent(this.chatId)}`);
            for (const item of data.items ?? []) {
                if (this.previousMessageIds.has(item.id)) {
                    continue;
                }
                this.previousMessageIds.add(item.id);
                if (item.snippet?.type !== "textMessageEvent") {
                    continue;
                }
                const username = item.authorDetails?.displayName
                    ?? await this.getUserName(item.snippet.authorChannelId);
                this.triggerManager.trigger("COMMAND", {
                    message: item.snippet.displayMessage,
                    username,
                    subscriber: false
                }, "YOUTUBE");
            }
            if (this.previousMessageIds.size > 1000) {
                this.previousMessageIds = new Set([...this.previousMessageIds].slice(-500));
            }
        } catch (error) {
            console.error("YouTube chat poll failed:", error.message);
        }
    }
}

export default YouTubeChatReader;
