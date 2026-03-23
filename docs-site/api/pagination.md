---
title: Pagination
description: Cursor-based pagination across list endpoints.
---

Most list endpoints return a `next_cursor` in response metadata.

## Pattern
- Request with `limit`
- Pass `cursor` to fetch the next page
