# 币本位合约 基本信息

Official source:
- https://developers.binance.com/docs/zh-CN/derivatives/coin-margined-futures/general-info

## Core Rules

- REST base URL: `https://dapi.binance.com`
- Testnet REST base URL: `https://testnet.binancefuture.com`
- Testnet WebSocket base URL: `wss://dstream.binancefuture.com`
- Responses are JSON.
- Arrays in responses are sorted in ascending time order.
- Timestamps are Unix milliseconds.

## Request Rules

- `GET` parameters must be sent in the query string.
- `POST`, `PUT`, and `DELETE` parameters may be sent in the query string or in the request body as `application/x-www-form-urlencoded`.
- If the same parameter appears in both places, the query string wins.
- Parameter order does not matter.

## HTTP Status Handling

- `4XX` means invalid request content, behavior, or format.
- `403` means WAF restriction.
- `408` means backend timeout.
- `429` means request rate limit warning and may lead to an IP ban.
- `418` means the IP was banned after repeated `429` violations.
- `5XX` means server-side issues.
- `503` can mean unknown execution status, service unavailable, internal error, or system-level throttling.

## Authentication

- Auth types: `NONE`, `TRADE`, `USER_DATA`, `USER_STREAM`, `MARKET_DATA`.
- API key goes in `X-MBX-APIKEY`.
- `TRADE` and `USER_DATA` requests need a signature.
- Signature uses HMAC SHA256.
- When both query string and body are used, the query string is signed first.

## Time Sync

- Signed requests require a `timestamp`.
- Requests older than 5000 ms are invalid by default.
- `recvWindow` can customize the allowed skew.
- Client timestamps more than 1 second ahead of server time are rejected.
- Binance recommends not using `recvWindow` above 5000 ms.

