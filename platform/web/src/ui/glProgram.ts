// WebGL dasturi fonda yig'iladi (KHR_parallel_shader_compile): oyna ochilayotganda ekran qotmaydi.
const COMPLETE = 0x91b1; // COMPLETION_STATUS_KHR

/** Tayyor dastur; yig'ilmasa yoki kontekst yo'qolsa — null. */
export function buildProgram(gl: WebGLRenderingContext, vert: string, frag: string): Promise<WebGLProgram | null> {
  const pr = gl.createProgram();
  if (!pr) return Promise.resolve(null);
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(pr, sh);
  }
  const bg = !!gl.getExtension('KHR_parallel_shader_compile');
  gl.linkProgram(pr);
  return new Promise((ok) => {
    const look = () => {
      if (gl.isContextLost()) return ok(null);
      if (bg && !gl.getProgramParameter(pr, COMPLETE)) return void window.setTimeout(look, 12);
      ok(gl.getProgramParameter(pr, gl.LINK_STATUS) ? pr : null);
    };
    look();
  });
}
