// src/ai/connectors.ts
// نقطة واحدة للموصلات: قايمة أدواتها وتنفيذها. حاليًا GitHub (بتوكن التطبيق). موصلات MCP الخارجية هتتضاف هنا لاحقًا.
import { decodeBlob } from '../github/codec';
import { getGithubToken } from '../github/tokenStore';
import { executeGithubTool, GITHUB_SPECS, GITHUB_TOOL_NAMES, type DecodeResult } from './githubTools';
import type { ToolSpec } from './toolRegistry';
import type { ToolCall, ToolResult } from './toolTypes';

export const CONNECTOR_SPECS: ToolSpec[] = [...GITHUB_SPECS];

export function isConnectorTool(name: string): boolean {
  return GITHUB_TOOL_NAMES.has(name);
}

// الصور بيرجّعها decodeBlob كـ base64 خام، ومش مفيدة للموديل كنص، فبنعاملها كملف ثنائي.
function decode(path: string, b64: string): DecodeResult {
  const r = decodeBlob(path, b64);
  if (!r.ok) return { ok: false, reason: r.reason };
  if (r.encoding !== 'utf-8') return { ok: false, reason: 'binary' };
  return { ok: true, content: r.content };
}

export function executeConnector(call: ToolCall): Promise<ToolResult> {
  return executeGithubTool(call, { getToken: getGithubToken, fetchFn: fetch, decode });
}
