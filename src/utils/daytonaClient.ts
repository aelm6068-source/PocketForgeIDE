// src/utils/daytonaClient.ts
// طبقة الاتصال بـ Daytona API - اختبار المفتاح + إنشاء Sandbox + رفع الملفات + تشغيل المشروع
// (Expo Go عبر رابط معاينة موقّع + نسخة ويب) + تنظيف السيرفرات

import { ProjectFile, buildFilePath } from '../screens/editor/useEditorFile';
import { loadFileContent } from './projectStorage';
import { File, Paths } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { isImageFile } from '../theme/defaultAssets';
import { translate } from '../i18n/translate';

// يحوّل نص base64 لـ Uint8Array عشان نكتب بيانات binary حقيقية (صور) بدل نص
function base64ToBytes(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let encoded = '';
  for (let offset = 0; offset < bytes.length; offset += 3) {
    const first = bytes[offset];
    const hasSecond = offset + 1 < bytes.length;
    const hasThird = offset + 2 < bytes.length;
    const second = hasSecond ? bytes[offset + 1] : 0;
    const third = hasThird ? bytes[offset + 2] : 0;
    encoded += alphabet[first >> 2];
    encoded += alphabet[((first & 0x03) << 4) | (second >> 4)];
    encoded += hasSecond ? alphabet[((second & 0x0f) << 2) | (third >> 6)] : '=';
    encoded += hasThird ? alphabet[third & 0x3f] : '=';
  }
  return encoded;
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

const DAYTONA_API_BASE = 'https://app.daytona.io/api';
const TOOLBOX_PROXY_BASE = 'https://proxy.app.daytona.io/toolbox';
// المجلد اللي بتشتغل فيه الأوامر افتراضيًا جوا أي Sandbox (شفناه في رسائل الخطأ الفعلية:
// "Starting project at /home/daytona") - لازم نرفع الملفات هنا بالظبط عشان npm/expo يلاقوها
const SANDBOX_ROOT = '/home/daytona';
const UPLOAD_PROBE_TIMEOUT_MS = 8000;
const SANDBOX_POLL_INTERVAL_MS = 2000;
const SANDBOX_START_TIMEOUT_MS = 150000;
const UPLOAD_COMMAND_CHUNK_BYTES = 48 * 1024;
const UPLOAD_COMMAND_TIMEOUT_SECONDS = 30;

type UploadMethod = 'A' | 'B' | 'C';
let preferredUploadMethod: UploadMethod | null = null;

function sanitizeDiagnosticValue(value: unknown, apiKey: string): string {
  let text = value === undefined || value === null || value === '' ? 'n/a' : String(value);
  text = text.replace(/[\r\n\t]+/g, ' ').trim();
  const key = apiKey.trim();
  if (key) text = text.split(key).join('[redacted]');
  return text.replace(/([?&](?:token|access_token|api_key|key|auth)=)[^&\s]*/gi, '$1[redacted]');
}

function redactExpoRunSecrets(
  value: string,
  apiKey: string,
  previewUrl: string,
  previewToken?: string
): string {
  let text = sanitizeDiagnosticValue(value, apiKey);
  const expUrl = previewUrl.replace(/^https?:\/\//, 'exp://');
  for (const secret of [previewUrl, expUrl, previewToken]) {
    if (secret) text = text.split(secret).join('[redacted]');
  }
  return text;
}

async function runUploadProbe(
  url: string,
  apiKey: string,
  includeSandboxState: boolean
): Promise<string> {
  let controller: AbortController | undefined;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    controller = new AbortController();
    timeoutId = setTimeout(() => controller?.abort(), UPLOAD_PROBE_TIMEOUT_MS);
    const response = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
      signal: controller.signal,
    });

    if (!includeSandboxState) return `status=${response.status}`;

    let state = 'unknown';
    try {
      const data = await response.json();
      if (typeof data?.state === 'string') state = data.state;
    } catch {
      if (controller.signal.aborted) {
        return `status=${response.status} state=unknown timeout=${UPLOAD_PROBE_TIMEOUT_MS}ms`;
      }
      // Keep the HTTP status even if the response has no readable JSON state.
    }
    return `status=${response.status} state=${sanitizeDiagnosticValue(state, apiKey)}`;
  } catch (error: any) {
    if (controller?.signal.aborted) return `error=timeout after ${UPLOAD_PROBE_TIMEOUT_MS}ms`;
    return `error=${sanitizeDiagnosticValue(error?.message ?? error?.name ?? 'connection failed', apiKey)}`;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function collectUploadDiagnostics(
  xhr: XMLHttpRequest,
  eventName: 'onerror' | 'ontimeout' | 'onabort',
  apiKey: string,
  sandboxId: string,
  fileName: string,
  path: string,
  isImage: boolean,
  tempFile: File
): Promise<string> {
  const safeProperty = (read: () => unknown): string => {
    try {
      return sanitizeDiagnosticValue(read(), apiKey);
    } catch {
      return 'unavailable';
    }
  };
  const lines = [
    `xhr: event=${eventName} readyState=${safeProperty(() => xhr.readyState)} status=${safeProperty(() => xhr.status)} responseURL=${safeProperty(() => xhr.responseURL)} statusText=${safeProperty(() => xhr.statusText)}`,
    `file: name=${sanitizeDiagnosticValue(fileName, apiKey)} path=${sanitizeDiagnosticValue(path, apiKey)} bytes=${safeProperty(() => tempFile.size)} image=${isImage}`,
    `tempFile: uri=${safeProperty(() => tempFile.uri)} exists=${safeProperty(() => tempFile.exists)} bytes=${safeProperty(() => tempFile.size)}`,
  ];

  if (eventName === 'onerror') {
    const [probeSandbox, probeToolbox] = await Promise.all([
      runUploadProbe(`${DAYTONA_API_BASE}/sandbox/${sandboxId}`, apiKey, true),
      runUploadProbe(
        `${TOOLBOX_PROXY_BASE}/${sandboxId}/files?path=${encodeURIComponent(SANDBOX_ROOT)}`,
        apiKey,
        false
      ),
    ]);
    lines.push(`probeSandbox: ${probeSandbox}`, `probeToolbox: ${probeToolbox}`);
  }

  return lines.join('\n');
}

export type ConnectionTestResult = {
  success: boolean;
  message: string;
};

/**
 * يتأكد إن مفتاح Daytona API صحيح وشغال، عن طريق طلب خفيف
 * (قايمة الـ sandboxes) من غير ما ينشئ أي حاجة جديدة.
 */
export async function testDaytonaConnection(
  apiKey: string
): Promise<ConnectionTestResult> {
  if (!apiKey || !apiKey.trim()) {
    return { success: false, message: translate('daytona_key_empty') };
  }

  try {
    const response = await fetch(`${DAYTONA_API_BASE}/sandbox`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
      },
    });

    if (response.status === 401 || response.status === 403) {
      return { success: false, message: translate('daytona_key_invalid') };
    }

    if (!response.ok) {
      return {
        success: false,
        message: translate('daytona_connection_failed_code', { code: response.status }),
      };
    }

    return { success: true, message: translate('daytona_connection_ok') };
  } catch (err: any) {
    return {
      success: false,
      message: translate('daytona_connection_network_error'),
    };
  }
}

// ---------------------------------------------------------------------------
// إنشاء Sandbox
// ---------------------------------------------------------------------------

export class DaytonaError extends Error {}

async function daytonaFetch(
  apiKey: string,
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    // مهم: كود الحالة (404/409) لازم يفضل جوه الرسالة، لأن deleteSandbox
    // وFilesScreen بيعتمدوا على err.message.includes('404')
    throw new DaytonaError(
      translate('daytona_request_failed', {
        status: response.status,
        url,
        body: bodyText ? ' - ' + bodyText : '',
      })
    );
  }

  return response;
}

/**
 * ينشئ Sandbox جديد بصورة Node.js عشان نقدر نشغّل npm/expo جواه.
 * بيرجع الـ sandboxId اللي هنستخدمه في كل العمليات بعد كده.
 */
export async function createSandbox(apiKey: string): Promise<string> {
  const response = await daytonaFetch(apiKey, `${DAYTONA_API_BASE}/sandbox`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      image: 'node:20',
    }),
  });

  const data = await response.json();
  const sandboxId = data.id;
  if (!sandboxId) {
    throw new DaytonaError(translate('daytona_bad_response'));
  }
  return sandboxId;
}

export type SandboxStateInfo = {
  state: string;
  errorReason?: string;
};

export async function getSandboxState(
  apiKey: string,
  sandboxId: string
): Promise<SandboxStateInfo> {
  const response = await daytonaFetch(
    apiKey,
    `${DAYTONA_API_BASE}/sandbox/${encodeURIComponent(sandboxId)}`
  );
  const data = await response.json();
  return {
    state: typeof data?.state === 'string' ? data.state : 'unknown',
    ...(typeof data?.errorReason === 'string' && data.errorReason
      ? { errorReason: data.errorReason }
      : {}),
  };
}

export async function ensureSandboxStarted(
  apiKey: string,
  sandboxId: string,
  onStatus?: (message: string) => void
): Promise<void> {
  const deadline = Date.now() + SANDBOX_START_TIMEOUT_MS;
  const terminalStates = new Set(['error', 'build_failed', 'destroyed', 'destroying']);
  let lastState = 'unknown';
  let startRequested = false;
  let waitingMessageSent = false;

  while (Date.now() < deadline) {
    const sandbox = await getSandboxState(apiKey, sandboxId);
    lastState = sandbox.state || 'unknown';

    if (lastState === 'started') return;

    if (terminalStates.has(lastState)) {
      const safeReason = sandbox.errorReason?.trim()
        ? translate('daytona_sandbox_error_reason', {
            reason: sanitizeDiagnosticValue(sandbox.errorReason, apiKey),
          })
        : '';
      throw new DaytonaError(
        translate('daytona_sandbox_start_failed', { state: lastState, reason: safeReason })
      );
    }

    if (lastState === 'stopped' || lastState === 'archived') {
      if (!startRequested) {
        onStatus?.(translate('daytona_sandbox_starting'));
        await daytonaFetch(
          apiKey,
          `${DAYTONA_API_BASE}/sandbox/${encodeURIComponent(sandboxId)}/start`,
          { method: 'POST' }
        );
        startRequested = true;
      } else if (!waitingMessageSent) {
        onStatus?.(translate('daytona_sandbox_waiting'));
        waitingMessageSent = true;
      }
    } else if (!waitingMessageSent) {
      onStatus?.(translate('daytona_sandbox_waiting'));
      waitingMessageSent = true;
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(SANDBOX_POLL_INTERVAL_MS, remainingMs))
    );
  }

  throw new DaytonaError(
    translate('daytona_sandbox_start_timeout', { state: lastState })
  );
}

// ---------------------------------------------------------------------------
// رفع ملفات المشروع
// ---------------------------------------------------------------------------

async function ensureFolder(
  apiKey: string,
  sandboxId: string,
  path: string
): Promise<void> {
  // بنتجاهل فشل "already exists" لو حصل - المهم إن المجلد يبقى موجود في النهاية
  try {
    await daytonaFetch(
      apiKey,
      `${TOOLBOX_PROXY_BASE}/${sandboxId}/files/folder?path=${encodeURIComponent(path)}&mode=755`,
      { method: 'POST' }
    );
  } catch (err) {
    // نتجاهل الخطأ - على الأغلب المجلد موجود بالفعل
  }
}

class UploadAttemptError extends Error {
  constructor(message: string, readonly diagnostics?: string) {
    super(message);
    this.name = 'UploadAttemptError';
  }
}

function getUploadFailureReason(error: unknown, apiKey: string): string {
  const raw = error instanceof Error ? error.message : String(error ?? 'unknown failure');
  return sanitizeDiagnosticValue(raw, apiKey).slice(0, 240);
}

async function uploadWithExpoFetch(
  apiKey: string,
  sandboxId: string,
  path: string,
  tempFile: File,
  fileName: string
): Promise<void> {
  const form = new FormData();
  (form.append as any)('file', tempFile, fileName);
  const uploadUrl = `${TOOLBOX_PROXY_BASE}/${sandboxId}/files/upload?path=${encodeURIComponent(path)}`;
  const response = await expoFetch(uploadUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey.trim()}` },
    body: form,
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    const safeBody = sanitizeDiagnosticValue(body, apiKey).slice(0, 240);
    throw new UploadAttemptError(`HTTP ${response.status}${safeBody ? `: ${safeBody}` : ''}`);
  }
}

async function uploadWithXhr(
  apiKey: string,
  sandboxId: string,
  path: string,
  fileName: string,
  isImage: boolean,
  tempFile: File
): Promise<void> {
  const form = new FormData();
  form.append('file', {
    uri: tempFile.uri,
    name: fileName,
    type: isImage ? 'image/png' : 'text/plain',
  } as any);

  const uploadUrl = `${TOOLBOX_PROXY_BASE}/${sandboxId}/files/upload?path=${encodeURIComponent(path)}`;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl);
    xhr.setRequestHeader('Authorization', `Bearer ${apiKey.trim()}`);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        const body = sanitizeDiagnosticValue(xhr.responseText, apiKey).slice(0, 240);
        reject(new UploadAttemptError(`HTTP ${xhr.status}${body ? `: ${body}` : ''}`));
      }
    };
    const rejectWithDiagnostics = async (eventName: 'onerror' | 'ontimeout' | 'onabort') => {
      let details = `xhr: event=${eventName} diagnosticCollection=failed`;
      try {
        details = await collectUploadDiagnostics(
          xhr,
          eventName,
          apiKey,
          sandboxId,
          fileName,
          path,
          isImage,
          tempFile
        );
      } catch {
        // Keep the original upload failure visible if diagnostic collection itself fails.
      }
      reject(new UploadAttemptError(`XHR ${eventName}`, details));
    };
    xhr.onerror = () => {
      void rejectWithDiagnostics('onerror');
    };
    xhr.ontimeout = () => {
      void rejectWithDiagnostics('ontimeout');
    };
    xhr.onabort = () => {
      void rejectWithDiagnostics('onabort');
    };
    xhr.send(form as any);
  });
}

async function executeToolboxCommand(
  apiKey: string,
  sandboxId: string,
  command: string
): Promise<{ exitCode: number; result: string }> {
  const response = await fetch(`${TOOLBOX_PROXY_BASE}/${sandboxId}/process/execute`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      command,
      cwd: SANDBOX_ROOT,
      timeout: UPLOAD_COMMAND_TIMEOUT_SECONDS,
    }),
  });
  if (!response.ok) {
    throw new UploadAttemptError(`HTTP ${response.status}`);
  }

  let data: any;
  try {
    data = await response.json();
  } catch {
    throw new UploadAttemptError('invalid command response');
  }
  if (!Number.isInteger(data?.exitCode)) {
    throw new UploadAttemptError('command response missing exitCode');
  }
  return {
    exitCode: data.exitCode,
    result: typeof data.result === 'string' ? data.result : String(data.result ?? ''),
  };
}

async function uploadWithProcessCommands(
  apiKey: string,
  sandboxId: string,
  path: string,
  tempFile: File
): Promise<void> {
  const bytes = await tempFile.bytes();
  const parentPath = path.slice(0, path.lastIndexOf('/')) || SANDBOX_ROOT;
  const quotedParent = shellQuote(parentPath);
  const quotedPath = shellQuote(path);
  const chunkCount = Math.max(1, Math.ceil(bytes.length / UPLOAD_COMMAND_CHUNK_BYTES));

  for (let index = 0; index < chunkCount; index++) {
    const start = index * UPLOAD_COMMAND_CHUNK_BYTES;
    const chunk = bytes.subarray(start, Math.min(start + UPLOAD_COMMAND_CHUNK_BYTES, bytes.length));
    const encoded = bytesToBase64(chunk);
    const prepareDirectory = index === 0 ? `mkdir -p -- ${quotedParent} && ` : '';
    const redirect = index === 0 ? '>' : '>>';
    const command = `${prepareDirectory}printf '%s' '${encoded}' | base64 -d ${redirect} ${quotedPath}`;
    const response = await executeToolboxCommand(apiKey, sandboxId, command);
    if (response.exitCode !== 0) {
      throw new UploadAttemptError(`chunk ${index + 1}/${chunkCount} exitCode=${response.exitCode}`);
    }
  }

  const sizeResponse = await executeToolboxCommand(apiKey, sandboxId, `wc -c < ${quotedPath}`);
  if (sizeResponse.exitCode !== 0) {
    throw new UploadAttemptError(`size check exitCode=${sizeResponse.exitCode}`);
  }
  const finalSize = Number(sizeResponse.result.trim());
  if (!Number.isSafeInteger(finalSize) || finalSize !== bytes.length) {
    throw new UploadAttemptError(`size mismatch expected=${bytes.length} actual=${sizeResponse.result.trim() || 'unknown'}`);
  }
}

async function uploadFileContent(
  apiKey: string,
  sandboxId: string,
  path: string,
  content: string
): Promise<UploadMethod> {
  const fileName = path.split('/').pop() || 'file.txt';
  const isImage = isImageFile(fileName);
  const tempFile = new File(Paths.cache, `upload-${Date.now()}-${fileName}`);
  try {
    if (isImage) {
      await tempFile.write(base64ToBytes(content));
    } else {
      await tempFile.write(content);
    }

    const handlers: Record<UploadMethod, () => Promise<void>> = {
      A: () => uploadWithExpoFetch(apiKey, sandboxId, path, tempFile, fileName),
      B: () => uploadWithXhr(apiKey, sandboxId, path, fileName, isImage, tempFile),
      C: () => uploadWithProcessCommands(apiKey, sandboxId, path, tempFile),
    };
    const methodOrder: UploadMethod[] = preferredUploadMethod
      ? [preferredUploadMethod, ...(['A', 'B', 'C'] as UploadMethod[]).filter((m) => m !== preferredUploadMethod)]
      : ['A', 'B', 'C'];
    const failures: Array<{ method: UploadMethod; reason: string; diagnostics?: string }> = [];

    for (const method of methodOrder) {
      try {
        await handlers[method]();
        preferredUploadMethod = method;
        return method;
      } catch (error) {
        failures.push({
          method,
          reason: getUploadFailureReason(error, apiKey),
          ...(error instanceof UploadAttemptError && error.diagnostics
            ? { diagnostics: error.diagnostics }
            : {}),
        });
      }
    }

    const failureLines = (['A', 'B', 'C'] as UploadMethod[]).map((method) => {
      const failure = failures.find((entry) => entry.method === method);
      return `${method}: ${failure?.reason ?? 'not attempted'}`;
    });
    const diagnosticLines = failures.flatMap((failure) =>
      failure.diagnostics
        ? failure.diagnostics.split('\n').map((line) => sanitizeDiagnosticValue(line, apiKey))
        : []
    );
    throw new DaytonaError(
      translate('daytona_upload_methods_failed', {
        details: [...failureLines, ...diagnosticLines].join('\n'),
      })
    );
  } finally {
    try {
      tempFile.delete();
    } catch (e) {
      // مفيش مشكلة لو الحذف فشل - الملف في cache وهيتنضف تلقائيًا
    }
  }
}

export type UploadProgress = {
  done: number;
  total: number;
  currentFile: string;
  method: UploadMethod;
};

/**
 * يرفع كل ملفات المشروع لـ Sandbox معين، محافظًا على هيكل المجلدات الحقيقي
 * (باستخدام buildFilePath). بيستدعي onProgress بعد كل ملف عشان تقدر تعرض تقدّم فعلي.
 */
export async function uploadProjectFiles(
  apiKey: string,
  sandboxId: string,
  projectId: string,
  allFiles: ProjectFile[],
  onProgress?: (progress: UploadProgress) => void
): Promise<void> {
  const folders = allFiles.filter((f) => f.type === 'folder');
  const files = allFiles.filter((f) => f.type === 'file');

  // المجلدات الأول (لازم تكون موجودة قبل ما نرفعلها ملفات جواها)
  for (const folder of folders) {
    const path = `${SANDBOX_ROOT}/${buildFilePath(folder.id, allFiles)}`;
    await ensureFolder(apiKey, sandboxId, path);
  }

  let done = 0;
  for (const file of files) {
    const path = `${SANDBOX_ROOT}/${buildFilePath(file.id, allFiles)}`;
    const content = (await loadFileContent(projectId, file.id)) ?? '';
    const method = await uploadFileContent(apiKey, sandboxId, path, content);
    done += 1;
    onProgress?.({ done, total: files.length, currentFile: path, method });
  }
}

// ---------------------------------------------------------------------------
// تشغيل المشروع في Expo Go (npm install ثم expo start + رابط معاينة موقّع)
// ---------------------------------------------------------------------------

async function createSession(apiKey: string, sandboxId: string): Promise<string> {
  const sessionId = `session-${Date.now()}`;
  await daytonaFetch(
    apiKey,
    `${TOOLBOX_PROXY_BASE}/${sandboxId}/process/session`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    }
  );
  return sessionId;
}

async function execInSession(
  apiKey: string,
  sandboxId: string,
  sessionId: string,
  command: string,
  runAsync: boolean
): Promise<string> {
  const response = await daytonaFetch(
    apiKey,
    `${TOOLBOX_PROXY_BASE}/${sandboxId}/process/session/${sessionId}/exec`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command, runAsync }),
    }
  );
  const data = await response.json();
  return data.cmdId;
}

async function getCommandLogs(
  apiKey: string,
  sandboxId: string,
  sessionId: string,
  commandId: string
): Promise<string> {
  const response = await daytonaFetch(
    apiKey,
    `${TOOLBOX_PROXY_BASE}/${sandboxId}/process/session/${sessionId}/command/${commandId}/logs`,
    { method: 'GET' }
  );
  return response.text();
}

// نمط جاهزية Metro/Expo - بندور عليه في اللوجز عشان نعرف إن السيرفر بقى شغال فعليًا
const METRO_READY_REGEX = /Metro waiting on|Waiting on|Starting Metro Bundler/i;

export type RunProgressStage = 'installing' | 'starting' | 'ready' | 'failed';

export type RunProgress = {
  stage: RunProgressStage;
  message: string;
  tunnelUrl?: string;
};

/**
 * يجيب رابط معاينة موقّع (signed) لبورت معين جوا Sandbox من Daytona نفسه -
 * الرابط ده بيتضمن التوكن جواه (من غير ما نحتاج أي header إضافي)، وده بديل مباشر
 * وأكتر ثباتًا من tunnel بتاع Expo (اللي بيعتمد على ngrok الخارجي وبيفشل كتير).
 */
async function getSignedPreviewUrl(
  apiKey: string,
  sandboxId: string,
  port: number,
  expiresInSeconds: number = 3600
): Promise<{ url: string; token?: string }> {
  const response = await daytonaFetch(
    apiKey,
    `${DAYTONA_API_BASE}/sandbox/${sandboxId}/ports/${port}/signed-preview-url?expiresInSeconds=${expiresInSeconds}`,
    { method: 'GET' }
  );
  return response.json();
}

/**
 * يشغّل npm install ثم expo start (من غير --tunnel خالص، يعني من غير أي اعتماد على
 * ngrok) جوا Sandbox، وبعد ما Metro يبقى جاهز، بياخد رابط معاينة عام من Daytona
 * نفسه لبورت 8081 ويحوّله لصيغة exp:// عشان Expo Go يقدر يفتحه مباشرة.
 * (الاسم القديم runExpoTunnel اتسابت كما هي عشان مفيش حاجة تانية تتغير في الاستدعاءات)
 */
export async function runExpoTunnel(
  apiKey: string,
  sandboxId: string,
  onProgress: (progress: RunProgress) => void
): Promise<string> {
  const sessionId = await createSession(apiKey, sandboxId);
  const METRO_PORT = 8081;

  // نجيب رابط المعاينة الأول (قبل ما نشغّل حاجة) عشان نقدر نبلّغ Metro بيه
  // كمتغيرات بيئة - من غيرها Metro بيفتكر إنه شغال محليًا ويوجّه Expo Go
  // لـ 127.0.0.1 (مش وصول من الموبايل)
  onProgress({ stage: 'installing', message: translate('daytona_preparing_preview_link') });
  const preview = await getSignedPreviewUrl(apiKey, sandboxId, METRO_PORT, 3600);
  const previewUrl = preview.url;
  const previewHost = previewUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');

  onProgress({ stage: 'installing', message: translate('daytona_installing_and_starting') });
  // ملحوظة: مبقيناش محتاجين توكن Expo أو @expo/ngrok خالص هنا، لأننا مش بنستخدم
  // tunnel بتاع Expo أصلًا - العرض العام بيحصل عبر Daytona preview URL مباشرة
  //
  // مهم: npm install وتشغيل expo لازم يبقوا في نفس الأمر المتصل بـ && (مش
  // استدعائين منفصلين) - جرّبنا قبل كده استدعاء npm install لوحده بـ
  // runAsync:false على افتراض إنه هيستنى التثبيت يخلص، لكنه مبيستناش فعليًا
  // بشكل موثوق، فكان expo start بيتشغل قبل ما التثبيت يخلص ("module 'expo' is
  // not installed"). الدمج في أمر واحد بيضمن إن الشل نفسه يستنى.
  //
  // EXPO_PACKAGER_PROXY_URL و REACT_NATIVE_PACKAGER_HOSTNAME بيخلوا Metro يبلّغ
  // عن العنوان العام الصح بدل 127.0.0.1 (نفس الطريقة اللي Replit وDaytona بيستخدموها).
  // وقبلها بنقفل أي سيرفر قديم شغال على نفس البورت من محاولة سابقة (لو الـ Sandbox معاد استخدامه)
  const runCommandId = await execInSession(
    apiKey,
    sandboxId,
    sessionId,
    `pkill -f "expo start" 2>/dev/null; pkill -f "metro" 2>/dev/null; sleep 1; export EXPO_PACKAGER_PROXY_URL="${previewUrl}"; export REACT_NATIVE_PACKAGER_HOSTNAME="${previewHost}"; cd ${SANDBOX_ROOT} && echo "[pf] $(date +%T) node $(node -v) npm $(npm -v)" && echo "[pf] $(date +%T) npm install start" && npm install --legacy-peer-deps && echo "[pf] $(date +%T) npm install done" && echo "[pf] $(date +%T) expo start" && CI=1 npx expo start --port ${METRO_PORT}`,
    true
  );

  // بننتظر لحد ما Metro يبقى جاهز فعليًا (بنراقب اللوجز)، بحد أقصى حوالي 5 دقايق
  const maxAttempts = 100;
  let lastLogError: string | null = null;
  let lastLogsSnapshot = '';
  let metroReady = false;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 3000));

    let logs = '';
    try {
      logs = await getCommandLogs(apiKey, sandboxId, sessionId, runCommandId);
      lastLogError = null;
      if (logs) lastLogsSnapshot = logs;
    } catch (err: any) {
      lastLogError = err?.message ?? translate('daytona_unknown_log_error');
      continue;
    }

    if (/npm error|npm ERR!/i.test(logs)) {
      onProgress({ stage: 'failed', message: translate('daytona_npm_install_failed') });
      throw new DaytonaError(
        translate('daytona_install_packages_failed', { logs: logs.slice(-500) })
      );
    }

    onProgress({
      stage: 'starting',
      message: translate('daytona_starting_expo', { current: attempt + 1, max: maxAttempts }),
    });

    if (METRO_READY_REGEX.test(logs)) {
      metroReady = true;
      break;
    }
  }

  if (!metroReady) {
    onProgress({ stage: 'failed', message: translate('daytona_expo_not_ready') });
    const safeLogLines = lastLogsSnapshot
      .split(/\r?\n/)
      .map((line) => redactExpoRunSecrets(line, apiKey, previewUrl, preview.token));
    const logsTail = safeLogLines.join('\n').slice(-500);
    const markerLines = safeLogLines.filter((line) => line.includes('[pf]'));
    const firstAndLastMarkers = markerLines.length > 0
      ? Array.from(new Set([markerLines[0], markerLines[markerLines.length - 1]]))
      : [];
    const missingMarkers = firstAndLastMarkers.filter((line) => !logsTail.includes(line));
    const snapshotPreview = lastLogsSnapshot
      ? `${translate('daytona_last_logs', { logs: logsTail })}${missingMarkers.length ? `\n${missingMarkers.join('\n')}` : ''}`
      : translate('daytona_logs_empty');
    const safeLogError = lastLogError
      ? redactExpoRunSecrets(lastLogError, apiKey, previewUrl, preview.token)
      : '';
    throw new DaytonaError(
      safeLogError
        ? `${translate('daytona_timeout_log_error', { error: safeLogError })}\n${snapshotPreview}`
        : translate('daytona_timeout_metro', { details: snapshotPreview })
    );
  }

  // نستخدم نفس رابط المعاينة اللي جهزناه بالظبط (بدل ما نطلبه تاني) عشان يتطابق مع اللي Metro اتظبط عليه
  const expUrl = previewUrl.replace(/^https?:\/\//, 'exp://');

  onProgress({ stage: 'ready', message: translate('daytona_app_running'), tunnelUrl: expUrl });
  return expUrl;
}
// ---------------------------------------------------------------------------
// تنظيف الـ Sandboxes - مسح سيرفر مشروع معين + تنضيف أي سيرفرات تايهة
// ---------------------------------------------------------------------------

export type DaytonaSandboxInfo = {
  id: string;
};

/**
 * يجيب قائمة بكل الـ Sandboxes الموجودة فعليًا على حساب المستخدم في Daytona
 */
export async function listSandboxes(apiKey: string): Promise<DaytonaSandboxInfo[]> {
  const response = await daytonaFetch(apiKey, `${DAYTONA_API_BASE}/sandbox`, {
    method: 'GET',
  });
  const data = await response.json();
  // الرد بييجي بصيغة { items: [...], nextCursor: ... } مش array مباشرة
  const items = Array.isArray(data) ? data : (Array.isArray(data.items) ? data.items : []);
  return items.map((item: any) => ({ id: item.id }));
}

/**
 * يحذف Sandbox واحد بالـ id بتاعه. بنتجاهل خطأ 404 (يبقى أصلًا اتمسح أو مات
 * لوحده) و409 (في حالة تغيير جارية) عشان عملية التنظيف الجماعية متقفش على
 * sandbox واحد.
 */
export async function deleteSandbox(apiKey: string, sandboxId: string): Promise<void> {
  try {
    await daytonaFetch(apiKey, `${DAYTONA_API_BASE}/sandbox/${sandboxId}`, {
      method: 'DELETE',
    });
  } catch (err: any) {
    if (!err?.message?.includes('404') && !err?.message?.includes('409')) {
      throw err;
    }
  }
}

// ---------------------------------------------------------------------------
// تشغيل نسخة ويب من المشروع (لمعاينة المتصفح الحقيقية)
// ---------------------------------------------------------------------------

/**
 * يبني نسخة ويب ثابتة من نفس المشروع (expo export) ويقدّمها على بورت منفصل (8082)
 * عن بورت الموبايل (8081) عشان يقدروا يشتغلوا مع بعض من غير تعارض لو المستخدم
 * فاتح "فتح في Expo Go" في نفس الوقت. بترجع رابط ويب عادي (https) جاهز للعرض
 * جوه WebView مباشرة.
 */
export async function runExpoWeb(
  apiKey: string,
  sandboxId: string,
  onProgress: (progress: RunProgress) => void
): Promise<string> {
  const sessionId = await createSession(apiKey, sandboxId);
  const WEB_PORT = 8082;

  onProgress({ stage: 'installing', message: translate('daytona_preparing_web_link') });
  const preview = await getSignedPreviewUrl(apiKey, sandboxId, WEB_PORT, 3600);
  const previewUrl = preview.url;

  onProgress({ stage: 'installing', message: translate('daytona_building_static') });
  // بنعمل export ثابت (static) بدل تشغيل سيرفر تطوير حي - في وضع التطوير Metro
  // بيحمّل أجزاء من الكود بشكل كسول (lazy) مباشرة من السيرفر وقت التشغيل نفسه،
  // وده بيتعارض مع تحذير Daytona (الأجزاء دي بترجع صفحة التحذير بدل الكود
  // الحقيقي، والخطأ بيحصل جوه كود الصفحة نفسه فمش بيظهر كخطأ WebView). النسخة
  // الثابتة بتجمع كل حاجة في ملفات عادية من غير أي اعتماد على سيرفر حي بعد كده
  const runCommandId = await execInSession(
    apiKey,
    sandboxId,
    sessionId,
    `pkill -f "serve dist" 2>/dev/null; cd ${SANDBOX_ROOT} && echo "[pf] $(date +%T) node $(node -v) npm $(npm -v)" && npm install --legacy-peer-deps && REACT_VERSION=$(node -e "console.log(require('./node_modules/react/package.json').version)") && npm install react-dom@$REACT_VERSION react-native-web --legacy-peer-deps && npx expo export --platform web --no-bytecode && npx serve dist --listen ${WEB_PORT}`,
    true
  );

  const maxAttempts = 80;
  let lastLogsSnapshot = '';
  let webReady = false;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 3000));

    let logs = '';
    try {
      logs = await getCommandLogs(apiKey, sandboxId, sessionId, runCommandId);
      if (logs) lastLogsSnapshot = logs;
    } catch (err: any) {
      continue;
    }

    if (/npm error|npm ERR!/i.test(logs)) {
      onProgress({ stage: 'failed', message: translate('daytona_install_failed_short') });
      const errorIndex = logs.search(/npm error|npm ERR!/i);
      const relevantLogs = logs.slice(Math.max(0, errorIndex - 100), errorIndex + 900);
      throw new DaytonaError(translate('daytona_install_packages_failed', { logs: relevantLogs }));
    }

    onProgress({
      stage: 'starting',
      message: translate('daytona_building_web', { current: attempt + 1, max: maxAttempts }),
    });

    // "serve" بيطبع رسالة زي "Accepting connections at" لما يجهز فعليًا
    if (/Accepting connections|Local:\s*http/i.test(logs)) {
      webReady = true;
      break;
    }
  }

  if (!webReady) {
    onProgress({ stage: 'failed', message: translate('daytona_web_not_ready') });
    throw new DaytonaError(
      translate('daytona_timeout_web', { details: lastLogsSnapshot.slice(-500) })
    );
  }

  onProgress({ stage: 'ready', message: translate('daytona_web_ready'), tunnelUrl: previewUrl });
  return previewUrl;
}
