# YIMMA OS Local Development

## Local OpenAI Configuration

1. Copy `.env.example` to `.env`.
2. Insert your own API key:
   `OPENAI_API_KEY=`
3. Select provider:
   `ADAPTER_OVERRIDE=openai_image`
4. Start the API:
   `npm run start:yimma-os-api`

If `OPENAI_API_KEY` is missing, YIMMA OS will continue using the local mock provider adapter.
