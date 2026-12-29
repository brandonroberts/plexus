// Minimal Web Fetch <-> Plexus WASM Host ABI shim (< 2 KB).
// Runs identically in Cloudflare Workers, Vercel Edge, Netlify Edge, Deno, and Node 22+.

const enc = new TextEncoder();
const dec = new TextDecoder();

export async function createPlexusFetch(wasmBytes) {
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const e = instance.exports;
  if (typeof e.__wasm_call_ctors === "function") e.__wasm_call_ctors();

  const u8 = () => new Uint8Array(e.memory.buffer);
  const dv = () => new DataView(e.memory.buffer);

  return async function fetch(request) {
    const url = new URL(request.url);
    const m = enc.encode(request.method.toUpperCase());
    const p = enc.encode(url.pathname);
    const b = request.method === "GET" || request.method === "HEAD"
      ? new Uint8Array(0)
      : new Uint8Array(await request.arrayBuffer());

    const reqLen = 2 + m.length + 2 + p.length + 4 + b.length;
    const reqPtr = e.blood_alloc(reqLen, 16) >>> 0;
    if (!reqPtr) throw new Error("plexus wasm alloc failed");

    let outCap = 16384;
    let outPtr = e.blood_alloc(outCap, 16) >>> 0;
    try {
      let off = reqPtr;
      dv().setUint16(off, m.length, true); off += 2;
      u8().set(m, off); off += m.length;
      dv().setUint16(off, p.length, true); off += 2;
      u8().set(p, off); off += p.length;
      dv().setUint32(off, b.length, true); off += 4;
      u8().set(b, off);

      let packed = BigInt.asUintN(64, e.plexus_handle(reqPtr, reqLen, outPtr, outCap));
      let code = Number(packed >> 32n);
      let len = Number(packed & 0xffffffffn);

      if (code === 1) {
        e.blood_free(outPtr, outCap);
        outCap = len;
        outPtr = e.blood_alloc(outCap, 16) >>> 0;
        packed = BigInt.asUintN(64, e.plexus_handle(reqPtr, reqLen, outPtr, outCap));
        code = Number(packed >> 32n);
        len = Number(packed & 0xffffffffn);
      }
      if (code !== 0) return new Response("Bad Request", { status: 400 });

      const mem = u8();
      const view = dv();
      let ro = outPtr;
      const status = view.getUint16(ro, true); ro += 2;
      const hCount = view.getUint16(ro, true); ro += 2;
      const headers = new Headers();
      for (let i = 0; i < hCount; i++) {
        const kl = view.getUint16(ro, true); ro += 2;
        const k = dec.decode(mem.subarray(ro, ro + kl)); ro += kl;
        const vl = view.getUint16(ro, true); ro += 2;
        const v = dec.decode(mem.subarray(ro, ro + vl)); ro += vl;
        headers.append(k, v);
      }
      const bl = view.getUint32(ro, true); ro += 4;
      const body = status === 204 || request.method === "HEAD" ? null : mem.slice(ro, ro + bl);
      return new Response(body, { status, headers });
    } finally {
      e.blood_free(reqPtr, reqLen);
      e.blood_free(outPtr, outCap);
    }
  };
}
