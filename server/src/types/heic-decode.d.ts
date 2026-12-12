declare module 'heic-decode' {
  interface Decoded { width: number; height: number; data: Uint8ClampedArray }
  function decode(opts: { buffer: ArrayBufferLike | Buffer }): Promise<Decoded>;
  export default decode;
}
