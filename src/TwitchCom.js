import { request } from 'node:https';
import open from 'open';
import express from "express";
import fs from "fs";
import path from "node:path";

import PubSub from "./PubSub.js";
import TwitchIRC from "./TwitchIRC.js";
import SecretStore from "./SecretStore.js";
import OAuthStateStore from "./OAuthStateStore.js";

class TwitchCom {
    constructor(config, app) {
        this.app = app;
        this.appClientID = config.twitch?.clientId
            ?? config.appConfig.appClientID;
        this.appClientSecret = config.twitch?.clientSecret ?? "";
        this.redirectUri = config.appConfig.redirectUri;
        this.secretStore = new SecretStore(
            config.secretFilePath ?? path.resolve(".secrets.json")
        );
        this.oauthStateStore = new OAuthStateStore();
        this.refreshToken = config.twitch?.refreshToken
            ?? config.twitch?.botRefreshToken
            ?? "";

        this.channelID = "";
        this.channelName = "";

        this.storedAccessToken = "";
        if (config.twitch?.accessToken) {
            this.storedAccessToken = config.twitch.accessToken;
        } else if (fs.existsSync("access_token.bin")) {
            this.storedAccessToken = fs.readFileSync("access_token.bin").toString();
        }

        this.loginResolve = null;

        this.webServerPort = config.callbackPort;
        this.webServer = express();
        this.webServer.use(express.json());
        this.webServer.get('/', (req, res) => {
            res.sendFile(path.resolve("public/index.html"));
        })
        this.webServer.get('/status', (req, res) => {
                res.json(this.app.getStatus());
            })
        this.webServer.get('/setup', (req, res) => {
            res.sendFile(path.resolve("public/setup.html"));
        });
        this.webServer.get('/setup/status', (req, res) => {
            const secrets = this.secretStore.load();
            res.json({
                twitch: {
                    configured: Boolean(secrets.twitch?.clientId && secrets.twitch?.clientSecret),
                    authenticated: Boolean(secrets.twitch?.accessToken || secrets.twitch?.refreshToken),
                    channel: secrets.twitch?.channelName ?? this.config.twitch?.channelName ?? ""
                },
                youtube: {
                    configured: Boolean(secrets.youtube?.clientId && secrets.youtube?.clientSecret),
                    authenticated: Boolean(secrets.youtube?.refreshToken),
                    apiKeyConfigured: Boolean(secrets.youtube?.apiKey)
                },
                tiktok: {
                    configured: Boolean(secrets.tiktok?.clientKey && secrets.tiktok?.clientSecret),
                    authenticated: Boolean(secrets.tiktok?.accessToken || secrets.tiktok?.refreshToken),
                    uniqueIdConfigured: Boolean(secrets.tiktok?.uniqueId)
                }
            });
        });
        this.webServer.post('/setup/twitch', async (req, res) => {
            try {
                await this.secretStore.set("twitch", {
                    clientId: String(req.body.clientId ?? "").trim(),
                    clientSecret: String(req.body.clientSecret ?? "").trim(),
                    channelName: String(req.body.channelName ?? "").trim(),
                    botName: String(req.body.botName ?? req.body.channelName ?? "").trim()
                });
                this.appClientID = req.body.clientId;
                this.appClientSecret = req.body.clientSecret;
                res.json({ saved: true });
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });
        this.webServer.get('/setup/twitch/start', (req, res) => {
            if (!this.appClientID || !this.appClientSecret) {
                res.status(400).json({
                    error: "Save the Twitch client ID and client secret first."
                });
                return;
            }
            const state = this.oauthStateStore.create("twitch");
            const redirectUri = `http://localhost:${this.webServerPort}/setup/twitch/callback`;
            const scopes = [
                "chat:read",
                "chat:edit",
                "bits:read",
                "channel:read:subscriptions",
                "channel:read:redemptions",
                "channel_subscriptions"
            ];
            const url = "https://id.twitch.tv/oauth2/authorize"
                + `?client_id=${encodeURIComponent(this.appClientID)}`
                + `&redirect_uri=${encodeURIComponent(redirectUri)}`
                + "&response_type=code"
                + `&scope=${encodeURIComponent(scopes.join(" "))}`
                + `&state=${encodeURIComponent(state)}`
                + "&force_verify=true";
            res.redirect(url);
        });
        this.webServer.get('/setup/twitch/callback', async (req, res) => {
            if (!this.oauthStateStore.consume("twitch", req.query.state)) {
                res.status(400).send("OAuth state validation failed.");
                return;
            }
            try {
                const redirectUri = `http://localhost:${this.webServerPort}/setup/twitch/callback`;
                const response = await fetch("https://id.twitch.tv/oauth2/token", {
                    method: "POST",
                    headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: new URLSearchParams({
                        client_id: this.appClientID,
                        client_secret: this.appClientSecret,
                        code: String(req.query.code ?? ""),
                        grant_type: "authorization_code",
                        redirect_uri: redirectUri
                    })
                });
                const body = await response.json();
                if (!response.ok) {
                    throw new Error(body.message || "Twitch authorization failed.");
                }
                await this.secretStore.set("twitch", {
                    accessToken: body.access_token,
                    refreshToken: body.refresh_token,
                    expiresIn: body.expires_in
                });
                this.storedAccessToken = body.access_token;
                this.refreshToken = body.refresh_token;
                fs.writeFileSync("access_token.bin", this.storedAccessToken);
                await this.validate(this.storedAccessToken);
                res.send("Twitch authorized. You can close this window.");
            } catch (error) {
                res.status(500).send(`Twitch authorization failed: ${error.message}`);
            }
        });
        this.webServer.post('/setup/youtube', async (req, res) => {
            try {
                await this.secretStore.set("youtube", {
                    apiKey: String(req.body.apiKey ?? "").trim(),
                    clientId: String(req.body.clientId ?? "").trim(),
                    clientSecret: String(req.body.clientSecret ?? "").trim(),
                    channelName: String(req.body.channelName ?? "").trim(),
                    channelId: String(req.body.channelId ?? "").trim(),
                    liveVideoId: String(req.body.liveVideoId ?? "").trim()
                });
                res.json({ saved: true });
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });
        this.webServer.get('/setup/youtube/start', async (req, res) => {
            const secrets = this.secretStore.load();
            const clientId = secrets.youtube?.clientId;
            if (!clientId || !secrets.youtube?.clientSecret) {
                res.status(400).json({
                    error: "Save the YouTube OAuth client ID and client secret first."
                });
                return;
            }
            const state = this.oauthStateStore.create("youtube");
            const redirectUri = `http://localhost:${this.webServerPort}/setup/youtube/callback`;
            const scopes = [
                "https://www.googleapis.com/auth/youtube.readonly",
                "https://www.googleapis.com/auth/youtube.force-ssl"
            ];
            const url = "https://accounts.google.com/o/oauth2/v2/auth"
                + `?client_id=${encodeURIComponent(clientId)}`
                + `&redirect_uri=${encodeURIComponent(redirectUri)}`
                + "&response_type=code"
                + `&scope=${encodeURIComponent(scopes.join(" "))}`
                + `&state=${encodeURIComponent(state)}`
                + "&access_type=offline"
                + "&prompt=consent";
            res.redirect(url);
        });
        this.webServer.get('/setup/youtube/callback', async (req, res) => {
            if (!this.oauthStateStore.consume("youtube", req.query.state)) {
                res.status(400).send("OAuth state validation failed.");
                return;
            }
            try {
                const secrets = this.secretStore.load();
                const redirectUri = `http://localhost:${this.webServerPort}/setup/youtube/callback`;
                const response = await fetch("https://oauth2.googleapis.com/token", {
                    method: "POST",
                    headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: new URLSearchParams({
                        code: String(req.query.code ?? ""),
                        client_id: secrets.youtube?.clientId,
                        client_secret: secrets.youtube?.clientSecret,
                        redirect_uri: redirectUri,
                        grant_type: "authorization_code"
                    })
                });
                const body = await response.json();
                if (!response.ok) {
                    throw new Error(body.error_description || "YouTube authorization failed.");
                }
                if (!body.refresh_token) {
                    throw new Error("No refresh token returned. Reauthorize and grant offline access.");
                }
                await this.secretStore.set("youtube", {
                    accessToken: body.access_token,
                    refreshToken: body.refresh_token,
                    expiresIn: body.expires_in
                });
                res.send("YouTube authorized. You can close this window.");
            } catch (error) {
                res.status(500).send(`YouTube authorization failed: ${error.message}`);
            }
        });
        this.webServer.post('/setup/tiktok', async (req, res) => {
            try {
                await this.secretStore.set("tiktok", {
                    clientKey: String(req.body.clientKey ?? "").trim(),
                    clientSecret: String(req.body.clientSecret ?? "").trim(),
                    uniqueId: String(req.body.uniqueId ?? "").trim(),
                    redirectUri: String(req.body.redirectUri ?? "").trim()
                });
                res.json({ saved: true });
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });
        this.webServer.get('/setup/tiktok/start', (req, res) => {
            const secrets = this.secretStore.load();
            const clientKey = secrets.tiktok?.clientKey;
            const redirectUri = secrets.tiktok?.redirectUri;
            if (!clientKey || !secrets.tiktok?.clientSecret) {
                res.status(400).json({
                    error: "Save the TikTok client key and client secret first."
                });
                return;
            }
            if (!redirectUri || !redirectUri.startsWith("https://")) {
                res.status(400).json({
                    error: "TikTok Login Kit requires an HTTPS redirect URI registered in the TikTok developer console."
                });
                return;
            }
            const state = this.oauthStateStore.create("tiktok");
            const url = "https://www.tiktok.com/v2/auth/authorize/"
                + `?client_key=${encodeURIComponent(clientKey)}`
                + "&scope=user.info.basic"
                + "&response_type=code"
                + `&redirect_uri=${encodeURIComponent(redirectUri)}`
                + `&state=${encodeURIComponent(state)}`;
            res.redirect(url);
        });
        this.webServer.get('/setup/tiktok/callback', async (req, res) => {
            if (!this.oauthStateStore.consume("tiktok", req.query.state)) {
                res.status(400).send("OAuth state validation failed.");
                return;
            }
            try {
                const secrets = this.secretStore.load();
                const redirectUri = secrets.tiktok?.redirectUri;
                const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
                    method: "POST",
                    headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: new URLSearchParams({
                        client_key: secrets.tiktok?.clientKey,
                        client_secret: secrets.tiktok?.clientSecret,
                        code: String(req.query.code ?? ""),
                        grant_type: "authorization_code",
                        redirect_uri: redirectUri
                    })
                });
                const body = await response.json();
                const data = body.data ?? body;
                if (!response.ok || !data.access_token) {
                    throw new Error(body.error?.message || "TikTok authorization failed.");
                }
                await this.secretStore.set("tiktok", {
                    accessToken: data.access_token,
                    refreshToken: data.refresh_token
                });
                res.send("TikTok authorized. You can close this window.");
            } catch (error) {
                res.status(500).send(`TikTok authorization failed: ${error.message}`);
            }
        });
        this.webServer.post('/access_token', (req, res) => {
            if (this.loginResolve) {
                this.setAccessToken(req.body.access_token);

                this.validate(this.storedAccessToken).then(() => {
                    this.loginResolve();
                });
            }
        })
        this.webServer.listen(this.webServerPort);

        this.config = config;
    }

    setAccessToken(token) {
        this.storedAccessToken = token;
        fs.writeFileSync("access_token.bin", this.storedAccessToken);
    }

    async refreshTwitchToken() {
        if (!this.refreshToken || !this.appClientID || !this.appClientSecret) {
            return null;
        }
        const response = await fetch("https://id.twitch.tv/oauth2/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                grant_type: "refresh_token",
                refresh_token: this.refreshToken,
                client_id: this.appClientID,
                client_secret: this.appClientSecret
            })
        });
        const body = await response.json();
        if (!response.ok) {
            throw new Error(body.message || "Twitch token refresh failed.");
        }
        await this.secretStore.set("twitch", {
            accessToken: body.access_token,
            refreshToken: body.refresh_token ?? this.refreshToken,
            expiresIn: body.expires_in
        });
        this.storedAccessToken = body.access_token;
        this.refreshToken = body.refresh_token ?? this.refreshToken;
        fs.writeFileSync("access_token.bin", this.storedAccessToken);
        return this.storedAccessToken;
    }

    validate(token) {
        const that = this;
        return new Promise(resolve => {

            console.log("Validating token...");
            const options = {
                hostname: "id.twitch.tv",
                port: 443,
                path: "/oauth2/validate",
                method: "GET",
                headers: {
                    "Authorization": "OAuth " + token
                }
            };
            const req = request(options, res => {
                if (res.statusCode == 401) {
                    that.refreshTwitchToken()
                        .then((refreshedToken) => {
                            if (refreshedToken) {
                                that.validate(refreshedToken).then(resolve);
                            } else {
                                that.login().then(resolve);
                            }
                        })
                        .catch(() => that.login().then(resolve));
                }
                else if (res.statusCode >= 200 && res.statusCode < 203) {
                    console.log("Twitch authentication token has been validated");
                    // All good to go
                    let str = "";
                    res.on('data', function (chunk) {
                        str += chunk;
                    });
                    res.on('end', function () {
                        let obj = JSON.parse(str);
                        that.channelID = obj.user_id;
                        that.channelName = obj.login;
                        resolve();
                    });
                }
                else {
                    throw new Error("Unexpected response from Twitch. Twitch responded with " + res.statusCode + " upon token validation.");
                }
            });

            req.on('error', (e) => {
                throw new Error(e);
            });
            req.end();
        });
    }

    login() {
        return new Promise(resolve => {
            this.loginResolve = resolve;
            open(`http://localhost:${this.webServerPort}/setup`);
            resolve();
        });
    }

    authenticate() {
        return new Promise(resolve => {
            if (this.storedAccessToken != null && this.storedAccessToken != "") {
                this.validate(this.storedAccessToken).then(() => {
                    resolve();
                });
            } else if (this.refreshToken) {
                this.refreshTwitchToken()
                    .then((token) => token ? this.validate(token) : null)
                    .then(() => resolve())
                    .catch(() => this.login().then(resolve));
            }
            else {
                this.login().then(() => {
                    resolve();
                });
            }
        });
    }

    apiGetRequest(path) {
        const that = this;
        return new Promise(resolve => {
            const options = {
                hostname: "api.twitch.tv",
                port: 443,
                path: path,
                method: "GET",
                headers: {
                    "Authorization": "Bearer " + that.storedAccessToken,
                    "Client-ID": this.appClientID
                }
            };
            const req = request(options, res => {
                if (res.statusCode == 401) {
                    // Invalid token
                    console.log("Failed to access API. Restart the Relay");

                    let str = "";
                    res.on('data', function (chunk) {
                        str += chunk;
                    });
                    res.on('end', function () {
                        let obj = JSON.parse(str);
                    });
                    /*
                    this.storedAccessToken = "";
                    this.login().then(() => {
                        resolve();
                    });*/
                }
                else if (res.statusCode >= 200 && res.statusCode < 203) {
                    // All good to go
                    let str = "";
                    res.on('data', function (chunk) {
                        str += chunk;
                    });
                    res.on('end', function () {
                        let obj = JSON.parse(str);
                        resolve(obj);
                    });
                }
                else {
                    throw new Error("Unexpected response from Twitch. Twitch responded with " + res.statusCode + " upon " + path + ".");
                }
            });

            req.on('error', (e) => {
                throw new Error(e);
            });
            req.end();
        });
    }

    tmiRequest(path) {
        // tmi.twitch.tv/group/user/andrelczyk/chatters
        const that = this;
        return new Promise(resolve => {
            const options = {
                hostname: "tmi.twitch.tv",
                port: 443,
                path: path,
                method: "GET"
            };
            const req = https.request(options, res => {
                if (res.statusCode == 401) {
                    // Invalid token
                    console.log("Failed to access API");

                    let str = "";
                    res.on('data', function (chunk) {
                        str += chunk;
                    });
                    res.on('end', function () {
                        let obj = JSON.parse(str);
                        console.log(obj);
                    });
                    /*
                    this.storedAccessToken = "";
                    this.login().then(() => {
                        resolve();
                    });*/
                }
                else if (res.statusCode >= 200 && res.statusCode < 203) {
                    // All good to go
                    let str = "";
                    res.on('data', function (chunk) {
                        str += chunk;
                    });
                    res.on('end', function () {
                        let obj = JSON.parse(str);
                        resolve(obj);
                    });
                }
                else {
                    throw new Error("Unexpected response from Twitch. Twitch responded with " + res.statusCode + " upon " + path + ".");
                }
            });

            req.on('error', (e) => {
                throw new Error(e);
            });
            req.end();
        });
    }

    connect() {
        this.authenticate().then(() => {
            console.log("Completed Twitch authentication");
            this.app.addReadyFlag(1);
            this.app.updateStatus("twitch", true, "Twitch authenticated");

            console.log("Creating PubSub");
            let pubSub = new PubSub(this.config, this.storedAccessToken, this.channelID, this);

            console.log("Connecting PubSub");
            pubSub.connect();

            console.log("Creating Chat");
            let ircCom = new TwitchIRC(this.config, this.storedAccessToken, this.channelName, this);
            ircCom.connect();

            /*
            this.apiGetRequest("/helix/kraken/channel").then((data) => {
                console.log("helix get channel");
                console.log(data);
            });*/

        }).catch((error) => {
            console.error("Failed Twitch authentication");
            this.app.updateStatus("twitch", false, "Twitch authentication failed");
            console.error("An error occurred:", error); // Log the entire error object
            console.error("Error name:", error.name); // Log the type of error (e.g., ReferenceError)
            console.error("Error message:", error.message);
        });
    }
}

export default TwitchCom;

