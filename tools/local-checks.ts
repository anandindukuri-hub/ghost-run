import type { IncomingHttpHeaders, IncomingMessage } from "node:http";
import type { Readable } from "node:stream";

export const MAX_BODY = 1024 * 1024;

export type BodyResult = { ok: true; body: unknown } | { ok: false; status: 400 | 413 };

// A request body source. An IncomingMessage is one; tests pass a plain stream with headers.
type BodySource = Readable & { headers: IncomingHttpHeaders };

export function isOwnHost(host: string | undefined, port: number): boolean {
  if (host === undefined) return false;
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

export function postAllowed(contentType: string | undefined, ghostRun: string | undefined): boolean {
  if (contentType === undefined) return false;
  const media = contentType.split(";")[0].trim().toLowerCase();
  return media === "application/json" && ghostRun === "1";
}

export function readJsonBody(req: IncomingMessage | BodySource): Promise<BodyResult> {
  return new Promise((resolve) => {
    let done = false;
    let size = 0;
    const chunks: Buffer[] = [];

    const finish = (result: BodyResult) => {
      if (done) return;
      done = true;
      chunks.length = 0;
      resolve(result);
    };

    const declared = Number(req.headers["content-length"]);
    if (Number.isFinite(declared) && declared > MAX_BODY) {
      finish({ ok: false, status: 413 });
      req.resume();
      return;
    }

    req.on("data", (chunk: Buffer | string) => {
      if (done) return;
      const bytes = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
      size += bytes.length;
      if (size > MAX_BODY) {
        finish({ ok: false, status: 413 });
        return;
      }
      chunks.push(bytes);
    });

    req.on("end", () => {
      if (done) return;
      finish(parse(Buffer.concat(chunks)));
    });

    const fail = () => finish({ ok: false, status: 400 });
    req.on("error", fail);
    req.on("aborted", fail);
    req.on("close", fail);
  });
}

function parse(bytes: Buffer): BodyResult {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400 };
  }
}
