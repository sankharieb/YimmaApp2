# Yimma Generation Proxy V1

This development proxy keeps `OPENAI_API_KEY` on the server while the Expo app submits Brush Hair lesson scene generation requests.

## Scope

- Supported route: `POST /generate-scene-image`
- Supported scenes: Brush Hair scenes 1-9
- Supported provider payload: the existing OpenAI generation adapter envelope from the app

## Setup

1. Open a terminal in `server/yimma-generation-proxy`
2. Run `npm install`
3. Copy `.env.example` to `.env`
4. Fill in `OPENAI_API_KEY`
5. Start the proxy with `npm start`

Default port is `3001`.

## Environment

`.env`

```env
OPENAI_API_KEY=your_server_side_key_here
PORT=3001
OPENAI_IMAGE_MODEL=gpt-image-1
```

`OPENAI_API_KEY` must stay on the server only. Do not add it to Expo config or mobile app code.

## App Proxy URL Configuration

The mobile app already reads:

- `EXPO_PUBLIC_YIMMA_GENERATION_PROXY_URL`
- or `expo.extra.yimmaGenerationProxyUrl`

Use either of these values:

- Base URL: `http://192.168.1.25:3001`
- Full endpoint URL: `http://192.168.1.25:3001/generate-scene-image`

The client will normalize the base URL and append `/generate-scene-image` when needed.

## Android Phone Testing

Do not use `localhost` from the phone.

Use your computer's local network IP address instead, for example:

`http://192.168.1.25:3001`

Example PowerShell launch:

```powershell
$env:EXPO_PUBLIC_YIMMA_GENERATION_PROXY_URL="http://192.168.1.25:3001"
npx expo start --tunnel
```

If you prefer LAN:

```powershell
$env:EXPO_PUBLIC_YIMMA_GENERATION_PROXY_URL="http://192.168.1.25:3001"
npx expo start --lan
```

Your phone and development machine must be on the same network when using a LAN IP.

## Request Shape

The app sends the existing OpenAI provider payload envelope. The proxy expects:

- `provider: "openai"`
- `sceneNumber: 1-9` for Brush Hair
- `targetFilename` matching the target scene asset
- `payload.input` containing the visual prompt

When mascot reference locking is requested, the proxy resolves the official Yimma asset from:

- `assets/mascot/poses/mascot_idle.png`

and forces `gpt-image-1` if needed so it can use `client.images.edit(...)` with the real mascot image attached.

## Response Shape

```json
{
  "success": true,
  "imageUrl": "https://...",
  "imageBase64": "optional_base64_png",
  "provider": "openai",
  "sceneNumber": 2,
  "targetFilename": "scene-02-find-hairbrush.png"
}
```

The app can consume either `imageUrl` or `imageBase64`. If `imageBase64` is returned, the app writes it into document storage and attaches the runtime URI to the lesson scene asset.

## End-to-End Flow

1. Scene Generation Queue creates Brush Hair scene jobs.
2. Generation Monitor submits the queued job.
3. App builds the provider-neutral `GenerationRequest`.
4. OpenAI adapter converts it into an OpenAI payload envelope.
5. App posts that envelope to this proxy.
6. Proxy resolves the official Yimma mascot reference and, when possible, calls OpenAI `images.edit(...)` with the real image attached.
7. Proxy returns `imageBase64` or `imageUrl`.
8. App writes the image into document storage:
   `FileSystem.documentDirectory/yimma-generated-scenes/brush-hair/scene-02-find-hairbrush.png`
9. App stores that runtime URI on the lesson scene asset.
10. After approval, Lesson Player prefers that runtime URI over fallback visuals.
