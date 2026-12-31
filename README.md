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
