class YouTubeChatReader {
    constructor(actionManager, triggerManager, config, integrationApp) {
        this.actionManager = actionManager;
        this.triggerManager = triggerManager;
        this.integrationApp = integrationApp;
        this.config = config.youtube ?? {};
        this.apiKey = this.config.apiKey ?? process.env.YOUTUBE_API_KEY;
        this.clientId = this.config.clientId ?? "";
        this.clientSecret = this.config.clientSecret ?? "";
        this.refreshToken = this.config.refreshToken ?? "";
        this.accessToken = this.config.accessToken ?? "";
        this.tokenExpiresAt = 0;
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
        if (!this.apiKey && (!this.clientId || !this.refreshToken)) {
            console.warn("YouTube integration disabled: API key or OAuth refresh token is not configured");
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
        await this.ensureAccessToken();
        const headers = this.accessToken
            ? { Authorization: `Bearer ${this.accessToken}` }
            : {};
        let response = await fetch(url, { headers });
        if (response.status === 401 && this.refreshToken) {
            await this.refreshAccessToken(true);
            response = await fetch(url, {
                headers: this.accessToken
                    ? { Authorization: `Bearer ${this.accessToken}` }
                    : {}
            });
        }
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error?.message ?? `YouTube API returned ${response.status}`);
        }
        return data;
    }

    async ensureAccessToken() {
        if (this.accessToken && Date.now() < this.tokenExpiresAt) {
            return;
        }
        if (this.refreshToken) {
            await this.refreshAccessToken(false);
        }
    }

    async refreshAccessToken(force) {
        if (!force && !this.refreshToken) {
            return;
        }
        if (!this.clientId || !this.clientSecret) {
            return;
        }
        const response = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                client_id: this.clientId,
                client_secret: this.clientSecret,
                refresh_token: this.refreshToken,
                grant_type: "refresh_token"
            })
        });
        const body = await response.json();
        if (!response.ok) {
            throw new Error(body.error_description || "YouTube token refresh failed.");
        }
        this.accessToken = body.access_token;
        this.tokenExpiresAt = Date.now() + Math.max(60, (body.expires_in ?? 3600) - 60) * 1000;
    }

    async getChannelId(channelName) {
        const handle = encodeURIComponent(channelName.replace(/^@/, ""));
        const data = await this.getJson(this.withApiKey(`https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=${handle}`));
        return data.items?.[0]?.id ?? "";
    }

    async getLiveVideoId(channelId) {
        const data = await this.getJson(this.withApiKey(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&eventType=live&channelId=${encodeURIComponent(channelId)}`));
        return data.items?.[0]?.id?.videoId ?? "";
    }

    async getChatId(videoId) {
        const data = await this.getJson(this.withApiKey(`https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&id=${encodeURIComponent(videoId)}`));
        return data.items?.[0]?.liveStreamingDetails?.activeLiveChatId ?? "";
    }

    async getUserName(userId) {
        const data = await this.getJson(this.withApiKey(`https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${encodeURIComponent(userId)}`));
        return data.items?.[0]?.snippet?.title ?? userId;
    }

    withApiKey(url) {
        if (!this.apiKey) {
            return url;
        }
        return `${url}&key=${encodeURIComponent(this.apiKey)}`;
    }

    async getChatMessages() {
        if (!this.chatId) {
            return;
        }
        try {
            const data = await this.getJson(this.withApiKey(`https://www.googleapis.com/youtube/v3/liveChat/messages?part=id,snippet,authorDetails&liveChatId=${encodeURIComponent(this.chatId)}`));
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
