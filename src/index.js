import fs from "fs";
import open from "open";

import App from "./App.js";
const appConfig = {
    appClientID: "xijp8ir7bscb5n7sfsuinlzw6c0k86",
    redirectUri: "http://localhost",
    pubSubHost: "wss://pubsub-edge.twitch.tv"
}

function loadConfig(file) {
    console.log("Loading config: " + file);
    if (!fs.existsSync(file)) {
        throw new Error("Failed to locate \"" + file + "\". Please make sure that the config file is present.");
    }
    const str = fs.readFileSync(file);
    let config = JSON.parse(str);
    const secretsPath = new URL("../.secrets.json", import.meta.url);
    const secretsFile = secretsPath.pathname.startsWith("/")
        ? secretsPath.pathname.slice(1)
        : secretsPath.pathname;
    if (fs.existsSync(secretsFile)) {
        const secrets = JSON.parse(fs.readFileSync(secretsFile, "utf8"));
        config = mergeConfig(config, secrets);
    }
    return config;
}

function mergeConfig(base, override) {
    const result = { ...base };
    for (const [key, value] of Object.entries(override ?? {})) {
        if (value && typeof value === "object" && !Array.isArray(value)
            && base[key] && typeof base[key] === "object") {
            result[key] = mergeConfig(base[key], value);
        } else if (value !== undefined) {
            result[key] = value;
        }
    }
    return result;
}

let configPath = "config.json";
if (process.argv) {
    if (process.argv[2] && !process.argv[2].startsWith("--")) {
        configPath = process.argv[2];
    }
}

const config = loadConfig(configPath);
config.appConfig = appConfig;
config.secretFilePath = process.env.OPENRCT2_SECRETS_FILE
    ?? new URL("../.secrets.json", import.meta.url).pathname
        .replace(/^\/([A-Z]:)/, "$1");

let app = new App(config);

app.connect();
if (process.argv.includes("--setup")) {
    setTimeout(() => open("http://localhost:" + config.callbackPort + "/setup"), 500);
}
