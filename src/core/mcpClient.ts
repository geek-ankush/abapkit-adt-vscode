import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

interface PendingReq {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

export class McpClient {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private nextId = 1;
  private buf = "";
  private pending = new Map<number, PendingReq>();
  private stderrBuf: string[] = [];

  get isConnected(): boolean {
    return !!this.proc && !this.proc.killed;
  }

  async connect(nodePath: string, serverPath: string, env: Record<string, string>): Promise<void> {
    this.dispose();
    const proc = spawn(nodePath || "node", [serverPath], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, ...env },
      windowsHide: true,
    });
    this.proc = proc;
    proc.stdout.setEncoding("utf8");
    proc.stderr.setEncoding("utf8");
    proc.stdout.on("data", (chunk: string) => {
      if (this.proc !== proc) return;
      this.onData(chunk);
    });
    proc.stderr.on("data", (chunk: string) => {
      if (this.proc !== proc) return;
      this.stderrBuf.push(chunk.trim());
      if (this.stderrBuf.length > 40) this.stderrBuf.shift();
    });
    proc.on("exit", (code) => {
      if (this.proc !== proc) return;
      const err = new Error(`abapkit-mcp exited (code ${code})${this.stderrBuf.length ? `: ${this.stderrBuf.slice(-3).join(" | ")}` : ""}`);
      for (const [, p] of this.pending) {
        clearTimeout(p.timer);
        p.reject(err);
      }
      this.pending.clear();
      this.proc = null;
    });

    await this.request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "abapkit-adt-vscode", version: "1.0.0" },
    }, 20_000);
    this.notify("notifications/initialized", {});
  }

  async callTool(name: string, args: Record<string, unknown>, timeoutMs = 60_000): Promise<string> {
    const res = (await this.request("tools/call", { name, arguments: args }, timeoutMs)) as {
      content?: Array<{ type: string; text?: string }>;
      isError?: boolean;
    };
    const text = (res?.content ?? []).map((c) => c.text ?? "").join("\n").trim();
    if (res?.isError) throw new Error(text || `MCP tool ${name} failed`);
    return text;
  }

  private notify(method: string, params: Record<string, unknown>): void {
    if (!this.proc?.stdin.writable) return;
    this.proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
  }

  private request(method: string, params: Record<string, unknown>, timeoutMs: number): Promise<unknown> {
    if (!this.proc?.stdin.writable) return Promise.reject(new Error("MCP server is not connected. Click Connect (plug icon) to sign in to SAP."));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP request '${method}' timed out after ${Math.round(timeoutMs / 1000)}s`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.proc!.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  }

  private onData(chunk: string): void {
    this.buf += chunk;
    let idx: number;
    while ((idx = this.buf.indexOf("\n")) >= 0) {
      const line = this.buf.slice(0, idx).trim();
      this.buf = this.buf.slice(idx + 1);
      if (!line) continue;
      let msg: { id?: number; result?: unknown; error?: { message?: string } };
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (typeof msg.id === "number") {
        const p = this.pending.get(msg.id);
        if (!p) continue;
        this.pending.delete(msg.id);
        clearTimeout(p.timer);
        if (msg.error) p.reject(new Error(msg.error.message || "MCP error"));
        else p.resolve(msg.result);
      }
    }
  }

  dispose(): void {
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error("MCP client disposed"));
    }
    this.pending.clear();
    if (this.proc) {
      try { this.proc.kill(); } catch { /* ignore */ }
      this.proc = null;
    }
    this.buf = "";
  }
}
