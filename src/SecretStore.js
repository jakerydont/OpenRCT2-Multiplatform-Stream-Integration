import fs from "node:fs";
import path from "node:path";

class SecretStore {
    constructor(filePath) {
        this.filePath = filePath;
    }

    load() {
        if (!fs.existsSync(this.filePath)) {
            return {};
        }
        return JSON.parse(fs.readFileSync(this.filePath, "utf8"));
    }

    async set(platform, values) {
        const root = this.load();
        root[platform] = {
            ...(root[platform] ?? {}),
            ...values
        };
        await this.write(root);
        return root;
    }

    async write(root) {
        const directory = path.dirname(this.filePath);
        fs.mkdirSync(directory, { recursive: true });
        const temporaryPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
        fs.writeFileSync(temporaryPath, JSON.stringify(root, null, 2), { mode: 0o600 });
        fs.renameSync(temporaryPath, this.filePath);
    }
}

export default SecretStore;
