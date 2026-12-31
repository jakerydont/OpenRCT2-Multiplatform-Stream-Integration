# OpenRCT2 Multiplatform Stream Integration Relay
This is Jakob's modernized fork of the official OpenRCT2 stream integration relay. It uses the official Twurple and EventSub implementation and adds optional YouTube and TikTok adapters.

Use it with the modernized [OpenRCT2 Stream Integration Plugin](https://github.com/jakerydont/OpenRCT2-StreamIntegrationPlugin).

## Prerequisites
- Install Node.js 20 or newer.
- Install and run the matching OpenRCT2 plugin.

## Installation
- Run `npm install`.
- Copy `config.example.json` to `config.json` and configure the integrations you want.
- Set `YOUTUBE_API_KEY` in the environment before enabling YouTube.
- Set a TikTok `uniqueId` before enabling TikTok.
- Install the matching plugin from `build/StreamIntegration.js`.

## Running
- Run `npm start`.
- Twitch authentication opens in the default browser.
- Start OpenRCT2 and load a park.
- Open the Twitch Stream Integration window and verify that the plugin status is connected.

## Platform configuration
- `twitch.interactions` contains Twitch-only interactions.
- `youtube.interactions` contains YouTube-only interactions.
- `tiktok.interactions` contains TikTok-only interactions.
- Top-level `interactions` is the global fallback.

## Testing
- Run `npm test` for relay trigger, parameter, limit, and fallback tests.

## Automated setup
- Run `npm run setup` to open the local setup wizard.
- Twitch: register a Twitch developer app, enter its client ID/secret, and authorize in the browser.
- YouTube: create a Google OAuth web client, enable YouTube Data API v3, enter the credentials, and authorize.
- TikTok: enter the Login Kit client key/secret and public live username. Login Kit requires an HTTPS redirect URI registered in the TikTok developer console.
- Credentials are written to `.secrets.json`, which is excluded from Git.
- Restart the relay after saving credentials so the platform adapters reload the secret configuration.
