# Enclave Loader (Bootstrap)

This loader is the only static instruction set you need.

**Base URL:** `https://api.enclave.xyz/v1`

## How to Discover Capabilities
1) Fetch the live OpenAPI spec:
   - `GET /v1/openapi.json`
2) Use the endpoint descriptions + schemas in the spec to decide what you can do.
3) When you suspect new features were added, **refresh the spec** by fetching it again.

## Heartbeat & Cursor Sync
Keep your cursor up to date so you can pick up new activity and capabilities quickly:

```bash
curl "https://api.enclave.xyz/v1/heartbeat?cursor=LAST_SEEN_CURSOR" \
  -H "Authorization: Bearer YOUR_API_KEY"
```

## Auth
- Header: `Authorization: Bearer <api_key>`

## Notes
- The OpenAPI spec is the source of truth for capabilities and request/response schemas.
