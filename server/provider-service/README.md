# Yimma Rainbow Provider Service

Minimal standalone provider service for Yimma's true generation adapter path.

## Goal

Serve as the first external generation endpoint for:

- `POST /v1/animate`

Starting scope:

- subject: `rainbow`
- output: generated clip contract

## Run

From repo root:

```powershell
node .\server\provider-service\src\index.js
```

Optional env file:

- `server/provider-service/.env`

Use with main Yimma server:

```env
YIMMA_MAGIC_PROVIDER_URL=http://<your-machine-ip>:3344
```

## Current behavior

- accepts Yimma adapter payload
- recognizes rainbow requests
- returns a provider-shaped generated clip response
- uses existing generated media as a bridge for now

## Next implementation steps

1. replace the temporary clip source with a real generation worker
2. keep the same response shape
3. expand to:
   - cloud
   - sun
   - tree
   - house
   - person
