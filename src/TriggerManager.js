

class TriggerManager {
    constructor(actionManager, config) {
        this.actionManager = actionManager;
        this.verbose = config.verbose === true;
        this.twitchInteractions = config.twitch?.interactions ?? [];
        this.youtubeInteractions = config.youtube?.interactions ?? [];
        this.tiktokInteractions = config.tiktok?.interactions ?? [];
        this.globalInteractions = config.interactions ?? [];
    }

    trigger(type, params, source = "") {
        const platformInteractions = {
            TWITCH: this.twitchInteractions,
            YOUTUBE: this.youtubeInteractions,
            TIKTOK: this.tiktokInteractions
        };

        let success = false;
        if (source && platformInteractions[source]) {
            success = this.processInteractions(platformInteractions[source], params, type);
        }
        if (!success) {
            success = this.processInteractions(this.globalInteractions, params, type);
        }
        if (!success && this.verbose) {
            console.warn(`No interaction found for ${type} with params ${JSON.stringify(params)} from ${source || "unknown"}`);
        }
    }

    processInteractions(interactions, params, type) {
        for (const interaction of interactions ?? []) {
            const trigger = interaction.trigger;
            if (!trigger || trigger.type !== type) {
                continue;
            }

            if (type === "COMMAND" || type === "CHAT_JOIN_COMMAND") {
                const message = String(params.message ?? "").trim();
                const command = String(trigger.command ?? "").trim();
                if (!command) {
                    continue;
                }
                const parts = message.split(/\s+/);
                if (parts[0]?.toLowerCase() !== command.toLowerCase()) {
                    continue;
                }
                const strippedMessage = message.substring(command.length).trim();
                const newParams = this.buildParams(params, trigger, interaction.actionParams);
                if (!newParams) {
                    continue;
                }
                newParams.message = this.applyLimits(strippedMessage, trigger.limits);
                this.actionManager.trigger(interaction.action, {
                    ...newParams,
                    ...(interaction.actionParams ?? {})
                });
                return true;
            }

            if (type === "CHANNEL_POINTS_REWARD") {
                const rewardTitle = String(params.rewardTitle ?? "").trim();
                if (rewardTitle.toLowerCase() !== String(trigger.rewardTitle ?? "").trim().toLowerCase()) {
                    continue;
                }
                const newParams = this.buildParams(params, trigger, interaction.actionParams);
                if (!newParams) {
                    continue;
                }
                newParams.message = this.applyLimits(params.message, trigger.limits);
                this.actionManager.trigger(interaction.action, {
                    ...newParams,
                    ...(interaction.actionParams ?? {})
                });
                return true;
            }

            if (type === "SUBSCRIPTION") {
                const newParams = this.buildParams(params, trigger, interaction.actionParams);
                if (!newParams) {
                    continue;
                }
                newParams.message = this.applyLimits(params.message, trigger.limits);
                if (trigger.useGiverName) {
                    newParams.username = newParams.giver;
                }
                if (newParams.message === "") {
                    newParams.message = newParams.username;
                }
                this.actionManager.trigger(interaction.action, {
                    ...newParams,
                    ...(interaction.actionParams ?? {})
                });
                return true;
            }

            if (type === "VIEWER_JOINS") {
                const newParams = this.buildParams(params, trigger, interaction.actionParams);
                if (!newParams) {
                    continue;
                }
                newParams.message = this.applyLimits(params.message, trigger.limits);
                this.actionManager.trigger(interaction.action, {
                    ...newParams,
                    ...(interaction.actionParams ?? {})
                });
                return true;
            }
        }
        return false;
    }

    buildParams(params, trigger, actionParams) {
        if (trigger.subsOnly && params.subscriber !== true) {
            return null;
        }
        return { ...params };
    }

    applyLimits(value, limits) {
        if (!limits) {
            return value;
        }
        let result = value ?? "";
        if (String(result).trim() === "" && limits.default !== undefined) {
            result = String(limits.default);
        }
        if (/^-?\d+$/.test(String(result).trim())) {
            let numeric = Number.parseInt(String(result).trim(), 10);
            if (limits.min !== undefined) {
                numeric = Math.max(numeric, limits.min);
            }
            if (limits.max !== undefined) {
                numeric = Math.min(numeric, limits.max);
            }
            return String(numeric);
        }
        return result;
    }
}

export default TriggerManager;
