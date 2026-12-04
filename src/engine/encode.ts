// The tagged value encoding in design.md. Values cross the sandbox boundary as this JSON text.

// decode gives this marker for a function. The grader treats it as the function kind.
export const FN_VALUE: { readonly kind: "function" } = Object.freeze({ kind: "function" });

// ENC_SNIPPET is this function's source text, so it uses only language built ins and
// refers to nothing outside itself. seen holds the objects above this one, to catch a cycle.
function encodeValue(value: unknown, seen: unknown[] = []): string {
  if (value === undefined) return '{"$t":"undef"}';
  if (value === null || typeof value === "boolean" || typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (Number.isNaN(value)) return '{"$t":"num","v":"NaN"}';
    if (value === Infinity) return '{"$t":"num","v":"Inf"}';
    if (value === -Infinity) return '{"$t":"num","v":"-Inf"}';
    if (Object.is(value, -0)) return '{"$t":"num","v":"-0"}';
    return String(value);
  }
  if (typeof value === "bigint") return '{"$t":"big","v":"' + String(value) + '"}';
  if (typeof value === "function") return '{"$t":"fn"}';
  if (typeof value !== "object") throw new TypeError("A symbol cannot be compared.");
  if (seen.indexOf(value) !== -1) {
    throw new TypeError("A value that contains itself cannot be compared.");
  }
  seen.push(value);
  let text: string;
  if (Array.isArray(value)) {
    const items: string[] = [];
    const pairs: string[] = [];
    for (let i = 0; i < value.length; i++) {
      if (!Object.hasOwn(value, i)) continue;
      const item = encodeValue(value[i], seen);
      items.push(item);
      pairs.push("[" + i + "," + item + "]");
    }
    text =
      items.length === value.length
        ? "[" + items.join(",") + "]"
        : '{"$t":"arr","len":' + value.length + ',"v":[' + pairs.join(",") + "]}";
  } else if (Object.prototype.toString.call(value) === "[object Date]") {
    // The sandbox replaces the Date global, so the built in tag is safer than instanceof.
    const time = (value as Date).getTime();
    text = '{"$t":"date","v":' + (Number.isNaN(time) ? '"NaN"' : String(time)) + "}";
  } else if (value instanceof Map) {
    const pairs: string[] = [];
    value.forEach((item, key) => {
      pairs.push("[" + encodeValue(key, seen) + "," + encodeValue(item, seen) + "]");
    });
    text = '{"$t":"map","v":[' + pairs.join(",") + "]}";
  } else if (value instanceof Set) {
    const items: string[] = [];
    value.forEach((item) => {
      items.push(encodeValue(item, seen));
    });
    text = '{"$t":"set","v":[' + items.join(",") + "]}";
  } else {
    const keys = Object.keys(value);
    const entries: string[] = [];
    for (let i = 0; i < keys.length; i++) {
      const item = (value as Record<string, unknown>)[keys[i]];
      entries.push(JSON.stringify(keys[i]) + ":" + encodeValue(item, seen));
    }
    const body = "{" + entries.join(",") + "}";
    text = keys.indexOf("$t") === -1 ? body : '{"$t":"obj","v":' + body + "}";
  }
  seen.pop();
  return text;
}

// The sandbox evaluates this to define the global __enc, the same function as encode.
export const ENC_SNIPPET = "globalThis.__enc = " + encodeValue.toString() + ";";

export function encode(value: unknown): string {
  return encodeValue(value);
}

export function decode(text: string): unknown {
  return revive(readJson(text));
}

// JSON.parse in some V8 versions, Node 24's too, can return a wrong object key (nodejs/node
// issue 66916): after the key "\" a later one character key written with an escape, like "\"",
// can come back as "\". So this reads arrays and objects itself and parses one token at a time.
const TOKEN = /"(?:[^"\\]|\\[\s\S])*"|[[\]{}:,]|[^ \t\n\r[\]{}:,"]+|"/g;

function readJson(text: string): unknown {
  const tokens = text.match(TOKEN) ?? [];
  let at = 0;
  const take = (): string => {
    if (at === tokens.length) throw new SyntaxError("An encoded value ends too soon.");
    return tokens[at++];
  };
  const fail = (token: string): never => {
    throw new SyntaxError("Unexpected " + token + " in an encoded value.");
  };
  // Reads the items of a list or an object up to its closing mark.
  const items = (close: string, item: () => void): void => {
    if (tokens[at] === close) {
      at++;
      return;
    }
    for (;;) {
      item();
      const token = take();
      if (token === close) return;
      if (token !== ",") fail(token);
    }
  };
  const key = (): string => {
    const token = take();
    if (!token.startsWith('"')) fail(token);
    const colon = take();
    if (colon !== ":") fail(colon);
    return JSON.parse(token) as string;
  };
  const value = (): unknown => {
    const token = take();
    if (token === "[") {
      const list: unknown[] = [];
      items("]", () => list.push(value()));
      return list;
    }
    if (token === "{") {
      const pairs: [string, unknown][] = [];
      items("}", () => pairs.push([key(), value()]));
      return Object.fromEntries(pairs);
    }
    return JSON.parse(token);
  };
  const result = value();
  if (at !== tokens.length) fail(tokens[at]);
  return result;
}

function revive(json: unknown): unknown {
  if (Array.isArray(json)) return json.map((item) => revive(item));
  if (json === null || typeof json !== "object") return json;
  if (!Object.hasOwn(json, "$t")) return reviveObject(json);
  const { $t: tag, v, len } = json as { $t: unknown; v?: unknown; len?: unknown };
  switch (tag) {
    case "undef":
      return undefined;
    case "num":
      if (v === "NaN") return NaN;
      if (v === "Inf") return Infinity;
      if (v === "-Inf") return -Infinity;
      if (v === "-0") return -0;
      break;
    case "big":
      return BigInt(v as string);
    case "date":
      return new Date(v === "NaN" ? NaN : (v as number));
    case "map":
      return new Map(
        (v as [unknown, unknown][]).map(([key, item]): [unknown, unknown] => [
          revive(key),
          revive(item),
        ]),
      );
    case "set":
      return new Set((v as unknown[]).map((item) => revive(item)));
    case "fn":
      return FN_VALUE;
    case "arr":
      return reviveHoles(len as number, v as [unknown, unknown][]);
    case "obj":
      return reviveObject(v as object);
  }
  throw new Error("Cannot decode a value tagged " + String(tag));
}

// fromEntries makes own properties, so a key named __proto__ never sets a prototype.
function reviveObject(json: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(json).map(([key, item]) => [key, revive(item)]));
}

// Only present indexes are listed. Every other index stays a hole.
function reviveHoles(len: number, pairs: [unknown, unknown][]): unknown[] {
  const out: unknown[] = new Array(len);
  for (const [index, item] of pairs) {
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= len) {
      throw new Error("Bad array index in an encoded value: " + String(index));
    }
    out[index] = revive(item);
  }
  return out;
}
