// Minimal ambient declarations for Bun + Node built-in modules used by mktg-cloud.
// Keeps cloud/ self-contained with zero node_modules/ required for `tsc --noEmit`.

interface ImportMeta {
  readonly main?: boolean;
  readonly dir: string;
  readonly url: string;
}

type BufferEncoding = "utf8" | "utf-8" | "hex" | "base64" | "base64url" | "ascii" | "latin1";

interface Buffer extends Uint8Array<ArrayBuffer> {
  toString(encoding?: BufferEncoding, start?: number, end?: number): string;
  equals(otherBuffer: Uint8Array): boolean;
  subarray(start?: number, end?: number): Buffer;
  copy(target: Uint8Array, targetStart?: number, sourceStart?: number, sourceEnd?: number): number;
  writeUInt32BE(value: number, offset?: number): number;
  writeBigUInt64BE(value: bigint, offset?: number): number;
  readUInt32BE(offset?: number): number;
}

interface BufferConstructor {
  from(value: string, encoding?: BufferEncoding): Buffer;
  from(arrayBuffer: ArrayBufferLike, byteOffset?: number, length?: number): Buffer;
  from(data: ArrayLike<number> | Uint8Array): Buffer;
  alloc(size: number, fill?: string | number | Uint8Array, encoding?: BufferEncoding): Buffer;
  concat(list: readonly Uint8Array[], totalLength?: number): Buffer;
  isBuffer(obj: unknown): obj is Buffer;
}

declare const Buffer: BufferConstructor;

declare const process: {
  readonly argv: string[];
  readonly env: Record<string, string | undefined>;
  readonly pid: number;
  exit(code?: number): never;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  cwd(): string;
  chdir(directory: string): void;
};

interface BunServer {
  readonly port: number;
  stop(closeActiveConnections?: boolean): void | Promise<void>;
}

interface BunSubprocess {
  readonly stdout: ReadableStream<Uint8Array>;
  readonly stderr: ReadableStream<Uint8Array>;
  readonly exited: Promise<number>;
  kill(signal?: string | number): void;
}

interface BunSyncSubprocess {
  readonly exitCode: number;
  readonly stdout: Buffer;
  readonly stderr: Buffer;
}

declare namespace Bun {
  function serve(options: {
    port?: number;
    hostname?: string;
    fetch(req: Request): Response | Promise<Response>;
  }): BunServer;

  const YAML: {
    parse(input: string): unknown;
  };

  function spawnSync(
    cmd: string[],
    options?: {
      cwd?: string;
      env?: Record<string, string | undefined>;
    },
  ): BunSyncSubprocess;

  function spawn(
    cmd: string[],
    options?: {
      cwd?: string;
      env?: Record<string, string | undefined>;
      stdout?: "pipe" | "inherit" | "ignore";
      stderr?: "pipe" | "inherit" | "ignore";
    },
  ): BunSubprocess;
}

declare module "bun:sqlite" {
  export type SQLQueryBindings =
    | string
    | number
    | bigint
    | boolean
    | Uint8Array
    | null;

  export interface Statement {
    all(...params: SQLQueryBindings[]): unknown[];
    get(...params: SQLQueryBindings[]): unknown;
    run(...params: SQLQueryBindings[]): { changes: number; lastInsertRowid?: number | bigint };
  }

  export class Database {
    constructor(
      filename?: string,
      options?: { create?: boolean; readonly?: boolean; readwrite?: boolean },
    );
    exec(sql: string): void;
    query(sql: string): Statement;
    close(): void;
  }
}

declare module "bun" {
  export interface SqlTransaction {
    unsafe(query: string, params?: unknown[]): Promise<unknown[]>;
  }

  export class SQL {
    constructor(url: string);
    unsafe(query: string, params?: unknown[]): Promise<unknown[]>;
    begin<T>(fn: (tx: SqlTransaction) => Promise<T>): Promise<T>;
    close(): Promise<void>;
  }
}

declare module "bun:test" {
  export function describe(label: string, fn: () => void | Promise<void>): void;
  export function test(label: string, fn: () => void | Promise<void>, timeout?: number): void;

  export interface Matchers<T> {
    toBe(expected: unknown): void;
    toEqual(expected: unknown): void;
    toMatchObject(expected: Record<string, unknown>): void;
    toContain(expected: unknown): void;
    toMatch(expected: RegExp | string): void;
    toBeNull(): void;
    toBeUndefined(): void;
    toBeDefined(): void;
    toBeTruthy(): void;
    toBeFalsy(): void;
    toBeGreaterThan(expected: number): void;
    toBeGreaterThanOrEqual(expected: number): void;
    toBeLessThan(expected: number): void;
    toBeLessThanOrEqual(expected: number): void;
    toBeInstanceOf(ctor: abstract new (...args: never[]) => unknown): void;
    toThrow(expected?: unknown): void;
    readonly not: Matchers<T>;
    readonly rejects: {
      toThrow(expected?: unknown): Promise<void>;
    };
  }

  export function expect<T>(actual: T): Matchers<T>;
}

declare module "node:crypto" {
  export interface Hash {
    update(data: string | Uint8Array, inputEncoding?: BufferEncoding): this;
    digest(): Buffer;
    digest(encoding: BufferEncoding): string;
  }

  export interface Hmac {
    update(data: string | Uint8Array, inputEncoding?: BufferEncoding): this;
    digest(): Buffer;
    digest(encoding: BufferEncoding): string;
  }

  export interface CipherGCM {
    setAAD(buffer: Uint8Array): this;
    update(data: Uint8Array): Buffer;
    final(): Buffer;
    getAuthTag(): Buffer;
  }

  export interface DecipherGCM {
    setAAD(buffer: Uint8Array): this;
    setAuthTag(buffer: Uint8Array): this;
    update(data: Uint8Array): Buffer;
    final(): Buffer;
  }

  export interface KeyObject {
    export(options: { type: "spki" | "pkcs8" | "pkcs1" | "sec1"; format: "pem" }): string;
    export(options: { type: "spki" | "pkcs8" | "pkcs1" | "sec1"; format: "der" }): Buffer;
  }

  export function createHash(algorithm: string): Hash;
  export function createHmac(algorithm: string, key: string | Uint8Array): Hmac;
  export function createCipheriv(
    algorithm: "aes-256-gcm",
    key: Uint8Array,
    iv: Uint8Array,
  ): CipherGCM;
  export function createDecipheriv(
    algorithm: "aes-256-gcm",
    key: Uint8Array,
    iv: Uint8Array,
  ): DecipherGCM;
  export function createPublicKey(key: string | Buffer): KeyObject;
  export function generateKeyPairSync(
    type: "ec",
    options: { namedCurve: string },
  ): { publicKey: KeyObject; privateKey: KeyObject };
  export function generateKeyPairSync(
    type: "ed25519",
  ): { publicKey: KeyObject; privateKey: KeyObject };
  export function randomBytes(size: number): Buffer;
  export function randomUUID(): string;
  export function sign(
    algorithm: string | null | undefined,
    data: Uint8Array,
    key: KeyObject | string | Buffer,
  ): Buffer;
  export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean;
  export function verify(
    algorithm: string | null | undefined,
    data: Uint8Array,
    key: KeyObject | string | Buffer,
    signature: Uint8Array,
  ): boolean;
}

declare module "node:dns/promises" {
  export interface LookupAddress {
    address: string;
    family: number;
  }

  export function lookup(hostname: string, options: { all: true }): Promise<LookupAddress[]>;
  export function lookup(hostname: string): Promise<LookupAddress>;
}

declare module "node:net" {
  export function isIP(input: string): 0 | 4 | 6;
}

declare module "node:os" {
  export function hostname(): string;
  export function tmpdir(): string;
}

declare module "node:fs" {
  export const constants: {
    readonly F_OK: number;
    readonly R_OK: number;
    readonly W_OK: number;
    readonly X_OK: number;
  };

  export function accessSync(path: string, mode?: number): void;
  export function chmodSync(path: string, mode: number): void;
  export function existsSync(path: string): boolean;
  export function mkdirSync(
    path: string,
    options?: { recursive?: boolean; mode?: number },
  ): string | undefined;
  export function mkdtempSync(prefix: string): string;
  export function readdirSync(path: string): string[];
  export function readFileSync(path: string, encoding: "utf8" | "utf-8"): string;
  export function readFileSync(path: string): Buffer;
  export function rmSync(path: string, options?: { recursive?: boolean; force?: boolean }): void;
  export function statSync(path: string): {
    isDirectory(): boolean;
    isFile(): boolean;
    size: number;
  };
}

declare module "node:path" {
  export function dirname(p: string): string;
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
}
