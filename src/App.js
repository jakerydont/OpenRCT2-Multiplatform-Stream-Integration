import TwitchCom from "./TwitchCom.js";
import ActionManager from "./ActionManager.js";
import TriggerManager from "./TriggerManager.js";
import YouTubeChatReader from "./YouTubeChatReader.js";
import TikTokChatReader from "./TikTokChatReader.js";
import ConnectionStatus from "./ConnectionStatus.js";

class App {
    constructor(config) {
        this.twitchCom = new TwitchCom(config, this);

        this.actionManager = new ActionManager(this);
        this.triggerManager = new TriggerManager(this.actionManager, config);
        this.connectionStatus = new ConnectionStatus(config);
        this.youTubeChatReader = config.youtube?.enabled === false
            ? null
            : new YouTubeChatReader(this.actionManager, this.triggerManager, config, this);
        this.tikTokChatReader = config.tiktok?.enabled === false
            ? null
            : new TikTokChatReader(this.actionManager, this.triggerManager, config, this);

        this.readyFlag = 0;
    }

    connect() {
        this.twitchCom.connect();
        this.actionManager.connect();
        this.youTubeChatReader?.connect().then((result) => {
            this.updateStatus(
                "youtube",
                result?.isConnected === true,
                result?.isConnected === true ? "YouTube live chat connected" : "YouTube live chat unavailable"
            );
        });
        this.tikTokChatReader?.connect().then((result) => {
            this.updateStatus(
                "tiktok",
                result?.isConnected === true,
                result?.isConnected === true ? "TikTok live chat connected" : "TikTok live chat unavailable"
            );
        });
    }

    updateStatus(platform, connected, detail) {
        this.connectionStatus.update(platform, connected, detail);
        this.actionManager.sendStatus(this.connectionStatus.snapshot());
    }

    getStatus() {
        return this.connectionStatus.snapshot(
            this.actionManager.activeSocket !== null
        );
    }

    addReadyFlag(mask) {
        this.readyFlag = this.readyFlag | mask;

        if (this.readyFlag == (1 | 2 | 4 | 8)) {
            console.log("All systems are up and running. Ready to stream!");
        }
        else if (this.readyFlag == (1 | 2 | 4)) {
            console.log("All systems are up and running. Waiting for OpenRCT2 plugin to connect...");
        }
    }

    removeReadyFlag(mask) {
        this.readyFlag = this.readyFlag & ~mask;

        if (this.readyFlag != 1 | 2 | 4 | 8) {
            console.warn("One or more systems failed. Please standby");
        }
    }
}

export default App;
