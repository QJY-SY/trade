import { promises as fs } from "node:fs";
import path from "node:path";
import readline from "node:readline";

const SERVER_NAME = "Binance Futures Docs MCP";
const PROTOCOL_VERSION = "2025-11-25";
const DOC_ROOT = path.resolve(process.cwd(), "docs");
const JsonRpcError = {
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
};

let nextRequestId = 1;
const pendingRequests = new Map();

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function sendResult(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

function requireNonEmptyString(value, name) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string.`);
  }
  return value.trim();
}

function normalizeText(value) {
  return value
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function firstHeading(text) {
  const match = text.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim() ?? null;
}

function firstParagraph(text) {
  const stripped = text.replace(/^---[\s\S]*?---\s*/m, "").trim();
  const lines = stripped.split(/\r?\n/);
  const paragraph = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (paragraph.length > 0) {
        break;
      }
      continue;
    }
    if (trimmed.startsWith("#")) {
      if (paragraph.length > 0) {
        break;
      }
      continue;
    }
    paragraph.push(trimmed);
  }
  return paragraph.join(" ").trim();
}

function snippetFor(text, query) {
  const normalizedText = normalizeText(text);
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) {
    return text.slice(0, 280).trim();
  }
  const index = normalizedText.indexOf(normalizedQuery);
  if (index === -1) {
    return text.slice(0, 280).trim();
  }
  const start = Math.max(0, index - 120);
  const end = Math.min(text.length, index + normalizedQuery.length + 180);
  return text.slice(start, end).trim();
}

function scoreText(text, query) {
  const normalizedText = normalizeText(text);
  const tokens = normalizeText(query)
    .split(/[^a-z0-9\u4e00-\u9fff]+/u)
    .filter(Boolean);
  if (tokens.length === 0) {
    return 0;
  }
  let score = 0;
  for (const token of tokens) {
    const occurrences = normalizedText.split(token).length - 1;
    score += occurrences * (token.length >= 6 ? 3 : 1);
  }
  return score;
}

function uriForRelative(relativePath) {
  return `binance-futures://${relativePath.replace(/\\/g, "/").replace(/\.md$/i, "")}`;
}

function marketFromRelativePath(relativePath) {
  const normalized = relativePath.replace(/\\/g, "/");
  if (normalized.startsWith("usdm/")) {
    return "usdm";
  }
  if (normalized.startsWith("coinm/")) {
    return "coinm";
  }
  return "all";
}

async function loadDocs() {
  const files = await walkMarkdownFiles(DOC_ROOT);
  const docs = [];
  for (const filePath of files) {
    const content = await fs.readFile(filePath, "utf8");
    const relativePath = path.relative(DOC_ROOT, filePath);
    const uri = uriForRelative(relativePath);
    const title = firstHeading(content) ?? path.basename(filePath, ".md");
    const description = firstParagraph(content);
    docs.push({
      uri,
      title,
      description,
      content,
      filePath,
      relativePath: relativePath.replace(/\\/g, "/"),
      market: marketFromRelativePath(relativePath),
      searchText: normalizeText([title, description, content].join("\n")),
    });
  }
  return docs.sort((a, b) => a.uri.localeCompare(b.uri));
}

async function walkMarkdownFiles(rootDir) {
  const entries = await fs.readdir(rootDir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkMarkdownFiles(fullPath)));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      files.push(fullPath);
    }
  }
  return files;
}

const DOCS = await loadDocs();
const DOC_BY_URI = new Map(DOCS.map((doc) => [doc.uri, doc]));
const DOC_BY_SUFFIX = new Map(DOCS.map((doc) => [doc.uri.replace(/^binance-futures:\/\//, ""), doc]));

function listResourcesPayload() {
  return {
    resources: DOCS.map((doc) => ({
      uri: doc.uri,
      name: doc.title,
      title: doc.title,
      description: doc.description,
      mimeType: "text/markdown",
    })),
  };
}

function resourceReadPayload(uri) {
  const doc = DOC_BY_URI.get(uri) ?? DOC_BY_SUFFIX.get(uri);
  if (!doc) {
    throw new Error(`Unknown Binance Futures doc resource: ${uri}`);
  }
  return {
    contents: [
      {
        uri: doc.uri,
        mimeType: "text/markdown",
        text: doc.content,
      },
    ],
  };
}

function searchDocs(query, market, limit) {
  const normalizedMarket = market ?? "all";
  const matches = DOCS.filter((doc) => normalizedMarket === "all" || doc.market === normalizedMarket)
    .map((doc) => ({
      ...doc,
      score: scoreText(doc.searchText, query) +
        (scoreText(doc.title, query) * 2) +
        (scoreText(doc.description, query) * 2),
    }))
    .filter((doc) => doc.score > 0 || doc.searchText.includes(normalizeText(query)))
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, limit);

  return matches.map((doc) => ({
    uri: doc.uri,
    title: doc.title,
    market: doc.market,
    description: doc.description,
    snippet: snippetFor(doc.content, query),
  }));
}

function getDocByIdOrUri(input) {
  const candidates = [];
  if (typeof input === "string") {
    candidates.push(input);
  } else if (input && typeof input === "object") {
    if (typeof input.uri === "string") candidates.push(input.uri);
    if (typeof input.docId === "string") candidates.push(input.docId);
  }

  for (const candidate of candidates) {
    const normalized = candidate.trim();
    if (!normalized) continue;
    const doc =
      DOC_BY_URI.get(normalized) ??
      DOC_BY_SUFFIX.get(normalized.replace(/^binance-futures:\/\//, "")) ??
      DOCS.find((entry) => entry.uri.endsWith(normalized.replace(/^binance-futures:\/\//, ""))) ??
      DOCS.find((entry) => entry.title.toLowerCase() === normalized.toLowerCase());
    if (doc) {
      return doc;
    }
  }
  return null;
}

async function handleToolCall(id, params) {
  const name = params?.name;
  const args = params?.arguments ?? {};

  if (name === "search_binance_futures_docs") {
    const query = requireNonEmptyString(args.query, "query");
    const market = args.market ?? "all";
    const limit = Number.isInteger(args.limit) ? args.limit : 5;
    const results = searchDocs(query, market, Math.min(Math.max(limit, 1), 10));
    sendResult(id, {
      content: [
        {
          type: "text",
          text: results.length
            ? results
                .map((doc, index) => {
                  return `${index + 1}. ${doc.title} (${doc.uri})\n${doc.snippet}`;
                })
                .join("\n\n")
            : `No Binance Futures docs matched "${query}".`,
        },
      ],
      structuredContent: {
        query,
        market,
        results,
      },
    });
    return;
  }

  if (name === "get_binance_futures_doc") {
    const doc = getDocByIdOrUri(args);
    if (!doc) {
      throw new Error("Unknown docId or uri. Use resources/list to inspect available docs.");
    }
    sendResult(id, {
      content: [
        {
          type: "text",
          text: doc.content,
        },
      ],
      structuredContent: {
        uri: doc.uri,
        title: doc.title,
        market: doc.market,
        description: doc.description,
      },
    });
    return;
  }

  sendError(id, JsonRpcError.INVALID_PARAMS, `Unknown tool: ${name ?? ""}`);
}

async function handleRequest(message) {
  const { id, method, params } = message;

  if (method === "initialize") {
    sendResult(id, {
      protocolVersion: params?.protocolVersion ?? PROTOCOL_VERSION,
      capabilities: {
        tools: {},
        resources: {},
      },
      serverInfo: {
        name: SERVER_NAME,
        version: "0.1.0",
      },
      instructions:
        "Use search_binance_futures_docs to find Binance U本位/币本位 general-info content, then read the matching resource or call get_binance_futures_doc for the full markdown page. The docs cover REST base URLs, testnet URLs, request encoding rules, signing, rate limits, HTTP status handling, and time sync behavior.",
    });
    return;
  }

  if (method === "ping") {
    sendResult(id, {});
    return;
  }

  if (method === "tools/list") {
    sendResult(id, {
      tools: [
        {
          name: "search_binance_futures_docs",
          title: "Search Binance Futures Docs",
          description:
            "Search the local Binance USD-M and COIN-M futures general-info docs by keyword, market, or concept such as base URL, testnet, signing, rate limits, HTTP codes, or recvWindow.",
          inputSchema: {
            type: "object",
            properties: {
              query: {
                type: "string",
                description: "Keyword or phrase to search for.",
                minLength: 1,
              },
              market: {
                type: "string",
                description: "Optional market filter.",
                enum: ["all", "usdm", "coinm"],
                default: "all",
              },
              limit: {
                type: "integer",
                description: "Maximum number of results to return.",
                minimum: 1,
                maximum: 10,
                default: 5,
              },
            },
            required: ["query"],
          },
          annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
          },
        },
        {
          name: "get_binance_futures_doc",
          title: "Get Binance Futures Doc",
          description:
            "Read one local Binance Futures doc by uri, docId, or title. Use this after searching when you want the full markdown page.",
          inputSchema: {
            type: "object",
            properties: {
              uri: {
                type: "string",
                description: "Resource URI such as binance-futures://usdm/general-info.",
              },
              docId: {
                type: "string",
                description: "Document id or suffix, such as usdm/general-info.",
              },
            },
          },
          annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
          },
        },
      ],
    });
    return;
  }

  if (method === "resources/list") {
    sendResult(id, listResourcesPayload());
    return;
  }

  if (method === "resources/read") {
    try {
      const uri = requireNonEmptyString(params?.uri, "uri");
      sendResult(id, resourceReadPayload(uri));
    } catch (error) {
      sendError(
        id,
        JsonRpcError.INVALID_PARAMS,
        error instanceof Error ? error.message : String(error),
      );
    }
    return;
  }

  if (method === "tools/call") {
    try {
      await handleToolCall(id, params);
    } catch (error) {
      sendError(
        id,
        error instanceof Error && Number.isInteger(error.code) ? error.code : JsonRpcError.INTERNAL_ERROR,
        error instanceof Error ? error.message : String(error),
      );
    }
    return;
  }

  if (id !== undefined) {
    sendError(id, JsonRpcError.METHOD_NOT_FOUND, `Method not found: ${method}`);
  }
}

const lines = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

lines.on("line", (line) => {
  if (line.trim().length === 0) {
    return;
  }

  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }

  if (message.method === undefined && message.id !== undefined) {
    const pending = pendingRequests.get(message.id);
    if (pending !== undefined) {
      pendingRequests.delete(message.id);
      if (message.error !== undefined) {
        pending.reject(new Error(message.error.message ?? "MCP request failed."));
      } else {
        pending.resolve(message.result);
      }
    }
    return;
  }

  void handleRequest(message);
});
