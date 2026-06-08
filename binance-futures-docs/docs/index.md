# Binance Futures Docs

This plugin packages the official Binance futures general-info pages for both markets.

Use it when you need to compare:
- REST base URLs
- testnet endpoints
- request encoding rules
- signature requirements
- rate limits and HTTP status handling
- timestamp and `recvWindow` behavior

Official sources:
- U本位合约 general-info: https://developers.binance.com/docs/zh-CN/derivatives/usds-margined-futures/general-info
- 币本位合约 general-info: https://developers.binance.com/docs/zh-CN/derivatives/coin-margined-futures/general-info

## Quick Compare

| Item | U本位 | 币本位 |
| --- | --- | --- |
| REST base URL | `https://fapi.binance.com` | `https://dapi.binance.com` |
| Testnet REST | `https://demo-fapi.binance.com` | `https://testnet.binancefuture.com` |
| Testnet WebSocket | `wss://fstream.binancefuture.com` | `wss://dstream.binancefuture.com` |
| Signature | HMAC SHA256 | HMAC SHA256 |
| Time sync | 5s default window; `recvWindow` configurable | 5s default window; `recvWindow` configurable |

## Local Resources

- `binance-futures://index`
- `binance-futures://compare`
- `binance-futures://usdm/summary`
- `binance-futures://usdm/general-info`
- `binance-futures://coinm/summary`
- `binance-futures://coinm/general-info`
