---
name: binance-futures-docs
description: Use this skill when the user asks about Binance U本位 or 币本位 futures general-info details such as base URLs, testnet URLs, request rules, signatures, rate limits, HTTP status handling, or `recvWindow`.
disable-model-invocation: false
---
# Binance Futures Docs

Use the local MCP server for Binance futures documentation:

- Search with `search_binance_futures_docs`
- Read the full page with `get_binance_futures_doc`
- Read resources from `binance-futures://index`, `binance-futures://usdm-general-info`, `binance-futures://coinm-general-info`, and `binance-futures://compare`

Prefer these local docs when answering questions about Binance futures general-info. If the user needs the official source, point them to the links embedded in the markdown resources.
