// The look of the maps: the pixel art is drawn as before, then the graphics card lights it.
// Lamps cast shadows from walls, stone catches the light, water moves, snow stays outside, and bright things glow.
// Without WebGL 2 nothing here switches on and the plain drawing in local.js and map.js is used.
const Look = (() => {
  const cv = document.createElement('canvas'), off = (() => { try { return localStorage.getItem('effects') == 'off'; } catch { } })(), gl = off || /[?&]plain/.test(location.search) ? null : cv.getContext('webgl2', {alpha: false, antialias: false, powerPreference: 'high-performance'});
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) ) return {on: false};
  cv.id = 'gl'; cv.setAttribute('aria-hidden', 'true');
  const VS = `#version 300 es
  in vec2 a; uniform vec4 box; out vec2 v; void main(){ vec2 p=mix(box.xy,box.zw,a); v=p; gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.); }`;
  const HEAD = `#version 300 es
  precision highp float; in vec2 v;
  float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ return noise(p)*.55+noise(p*2.1+7.)*.28+noise(p*4.3+19.)*.17; }
  `;
  // cam: map square at the top left corner. span: squares across the screen. dim: squares in the map.
  const LIGHT_FS = HEAD + `
  uniform sampler2D near,soft; uniform vec2 cam,span,dim; uniform vec4 lamp; uniform vec3 col; uniform vec2 flame; uniform float base; uniform vec2 sun;
  layout(location=0) out vec4 A; layout(location=1) out vec4 B;
  float solid(vec2 p){ return texture(soft,p/dim).a; }
  void main(){
    vec2 p=cam+v*span; vec4 n=texture(near,p/dim); float kind=floor(n.g*255.+.5);
    if(base>.5){
      float s=1.; if(kind<.5) for(int i=1;i<=7;i++){ s=min(s,1.-smoothstep(.35,.75,solid(p+sun*float(i)/7.))); } if(kind>.5&&kind<1.5) s=.55;
      float o=0.; for(int i=0;i<8;i++){ float a=float(i)*.785; o+=solid(p+vec2(cos(a),sin(a))*.62); } if(kind>.5) o=0.;
      A=vec4(0,0,0,s); B=vec4(0,0,0,1.-o/8.*.75); return; }
    vec2 d=flame-p; float r=length(d*vec2(1.,1.08))/lamp.z, f=max(0.,1.-r*r); f*=f/(1.+r*r*9.)*1.9; if(f<=.001) discard;
    float vis=1.; if(kind>1.5) vis=.10; else { vec2 q=p; if(kind>.5) q.y=floor(p.y)+1.12; vec2 e=lamp.xy-q; float len=length(e); vec2 st=e/18.;
      for(int i=1;i<18;i++){ vec2 u=q+st*float(i); if(length(u-lamp.xy)<.3) break; vis*=1.-smoothstep(.42,.8,solid(u))*.75; } }
    vec3 c=col*f*vis; float w=dot(c,vec3(.4)); A=vec4(c,0.); B=vec4(normalize(d+1e-4)*w,w,0.); }`;
  const LOCAL_FS = HEAD + `
  uniform sampler2D pic,near,soft,lit,dir,glow; uniform vec2 cam,span,dim,at,size,px; uniform float zoom,t,bright,haze,cloud,fog,fogk,wetk,low,drop,inside; uniform vec3 amb,sunc,tintc,hazec; uniform vec4 fall; uniform vec3 fallc; uniform vec2 focus; out vec4 o;
  vec3 lin(vec3 c){ return c*c*(c*.3+.7); }
  vec2 sharp(vec2 q){ vec2 p=q-.5,i=floor(p),f=p-i; f=clamp((f-.5)*zoom+.5,0.,1.); return (i+f+.5)/size; }
  float flakes(vec2 p,float n,float r){ vec2 g=p*n; g.x+=sin(t*.6+floor(g.y)*2.)*.0; vec2 i=floor(g),f=fract(g); float h=hash(i); if(h>fall.w) return 0.; vec2 c=vec2(.25+.5*hash(i+3.),.25+.5*hash(i+9.)); c.x+=sin(t*(.6+h)+h*40.)*.12; return smoothstep(r,r*.35,length(f-c))*(.45+.55*hash(i+5.)); }
  void main(){
    vec2 p=cam+v*span, m=p/dim; vec4 s=texture(soft,m), n=texture(near,m); float kind=floor(n.g*255.+.5);
    vec2 q=(p*48.-at)*px; float wet=s.r*wetk;
    vec2 rip=vec2(0.); if(wet>.3&&low<.5){ rip=vec2(noise(p*3.+t*.55)-.5,noise(p*3.4-t*.45+9.)-.5)*3.2*smoothstep(.3,.8,wet)*px.x; }
    vec2 uv=sharp(q+rip); vec3 c=texture(pic,uv).rgb; vec2 e=1./size; const vec3 L=vec3(.35,.5,.15);
    float gx=dot(texture(pic,uv+vec2(e.x,0)).rgb-texture(pic,uv-vec2(e.x,0)).rgb,L), gy=dot(texture(pic,uv+vec2(0,e.y)).rgb-texture(pic,uv-vec2(0,e.y)).rgb,L);
    vec3 N=normalize(vec3(-gx*2.6,-gy*2.6,1.)); vec2 fv=vec2(v.x,1.-v.y); vec4 A=texture(lit,fv),B=texture(dir,fv);
    vec2 D=B.z>.0001?B.xy/B.z:vec2(0.); float bump=.62+.62*max(0.,dot(N,normalize(vec3(D*1.15,.62)))); 
    float out_=1.-smoothstep(.35,.65,s.g); float cs=1.; if(cloud>0.) cs=1.-cloud*smoothstep(.45,.75,fbm(p*.085+vec2(t*.018,t*.008)))*out_;
    vec3 a=lin(c), ambi=amb*mix(1.,inside,1.-out_)*(kind>1.5?.58:1.)*mix(.5,1.,B.a);
    vec3 light=ambi+sunc*A.a*cs*out_*(.7+.5*dot(N,normalize(vec3(-.6,-.6,.55))))+A.rgb*bump*(1.+.25*out_);
    float hot=dot(light,vec3(.4,.4,.2)); light/=1.+max(0.,hot-1.05)*.45; light=mix(light,light*vec3(1.08,.95,.80),smoothstep(.2,.9,A.r-A.b)); vec2 e3=e*3.5; vec3 av=lin((texture(pic,uv+e3).rgb+texture(pic,uv-e3).rgb+texture(pic,uv+vec2(e3.x,-e3.y)).rgb+texture(pic,uv+vec2(-e3.x,e3.y)).rgb)*.25); light/=1.+max(0.,dot(av,vec3(.3,.6,.1))-.24)*max(0.,max(light.r,light.b)-.6)*2.1; vec3 r=a*light; r+=a*(smoothstep(.35,.7,c.r-c.b)*smoothstep(.75,.95,c.r)*min(A.r,1.6)*vec3(1.1,1.15,.9)+smoothstep(.3,.6,c.b-c.r)*smoothstep(.75,.95,c.b)*min(A.b,1.6));
    if(wet>.3){ float g=1.-abs(noise(p*vec2(1.1,1.7)+vec2(t*.30,-t*.16)+noise(p*2.3-t*.2)*.7)*2.-1.); float k=(pow(g,9.)*.5+smoothstep(.80,.86,noise(p*vec2(5.,9.)+vec2(t*.5,0.)))*step(.62,noise(p*.9-t*.13))*.6)*smoothstep(.4,.9,wet); r+=k*(sunc*.5+amb*.4+A.rgb*.8)*.34; }
    float air=fbm(p*.45+vec2(t*.05,-t*.03)); r+=A.rgb*haze*(.35+air)*.055; r+=hazec*air*air*out_*haze*.10;
    if(fogk>0.){ float f=fbm(p*.22+vec2(t*.06,t*.02)); r=mix(r,hazec*(amb+.1)+A.rgb*.12,clamp(f*1.5-.35,0.,1.)*fogk*mix(.35,1.,out_)); }
    r+=texture(glow,fv).rgb*bright;
    if(fall.w>0.){ float w=0.; if(fall.z>1.5){ vec2 u=vec2(p.x+p.y*.18,p.y*.09); for(int i=0;i<2;i++){ float k=float(i); vec2 g=u*vec2(5.+k*2.,5.)+vec2(k*3.7,-t*fall.y*.09*(5.+k)); vec2 j=floor(g),h=fract(g); if(hash(j)<fall.w) w+=smoothstep(.06,.0,abs(h.x-.5))*smoothstep(0.,.5,h.y)*.5; } }
      else { vec2 w0=-vec2(fall.x,fall.y)*t; w=flakes(p*1.+w0,1.5,.085)+flakes(p*1.13+w0*.7+5.,2.3,.095)*.8; if(low<.5) w+=flakes(p*.86+w0*1.6+11.,.8,.07)*.9+flakes(p*1.2+w0*.5+3.,3.6,.11)*.5; }
      r+=fallc*w*out_*(.35+amb*.9+A.rgb*.7); }
    float vg=length((v-.5)*vec2(1.05,1.)); r*=1.-smoothstep(.38,.95,vg)*.55; r*=tintc; r=mix(r,vec3(dot(r,vec3(.3,.6,.1)))*vec3(1.1,.5,.45),drop*smoothstep(.3,.75,vg));
    r=mix(r,.72+.28*tanh((r-.72)/.28),step(.72,r)); r=pow(max(r,0.),vec3(1./1.95));
    if(fog>0.){ float f=noise(p*.9+t*.05)*.6+noise(p*2.1-t*.07)*.4, vis=smoothstep(.22,.92,s.b-f*.26); vec3 k=mix(vec3(.022,.026,.045),vec3(.075,.085,.13),fbm(p*.35+vec2(t*.025,-t*.015))); r=mix(r,k,(1.-vis)*fog); }
    vec2 edge=smoothstep(vec2(-.02),vec2(.02),p)*smoothstep(vec2(-.02),vec2(.02),dim-p); r=mix(vec3(.03,.028,.036),r,edge.x*edge.y);
    r+=(hash(gl_FragCoord.xy+fract(t))-.5)*.012; o=vec4(r,1.); }`;
  const WORLD_FS = HEAD + `
  uniform sampler2D pic,near; uniform vec2 cam,span,dim,size; uniform float zoom,t,low,dusk; out vec4 o;
  vec2 sharp(vec2 q){ vec2 p=q-.5,i=floor(p),f=p-i; f=clamp((f-.5)*zoom+.5,0.,1.); return (i+f+.5)/size; }
  void main(){
    vec2 p=cam+v*span,m=p/dim; float sea=texture(near,clamp(m,.002,.998)).r; vec2 b=max(-p,p-dim); float off=max(b.x,b.y);
    vec2 q=clamp(p,vec2(.3),dim-.3)*12.; vec2 rip=vec2(noise(p*.9+t*.4)-.5,noise(p*1.1-t*.35)-.5)*2.4*smoothstep(.5,.95,sea);
    vec3 c=zoom<1.?texture(pic,(q+rip)/size).rgb:texture(pic,sharp(q+rip)).rgb; vec2 e=1./size; const vec3 L=vec3(.35,.5,.15); vec2 uv=(q+rip)/size;
    float d=dot(texture(pic,uv+e*vec2(1.2,1.2)).rgb-texture(pic,uv-e*vec2(1.2,1.2)).rgb,L); c=c*c*(c*.3+.7);
    c*=1.06-d*1.1*(1.-sea*.6); vec3 sun=vec3(1.1,1.02,.88);
    float w=smoothstep(.55,.95,sea); float g=1.-abs(noise(p*vec2(.35,.6)+vec2(t*.16,-t*.09)+noise(p*.8-t*.12)*.8)*2.-1.); c=mix(c,c*vec3(.62,.86,1.02),w*.45); c+=w*(pow(g,10.)*.16+smoothstep(.83,.9,noise(p*vec2(1.6,3.4)+vec2(t*.35,0.)))*step(.55,noise(p*.3-t*.08))*.4)*vec3(.4,.58,.64); c+=w*vec3(.0,.02,.04)*fbm(p*.12);
    vec2 wind=vec2(t*.22,t*.07); float cl=fbm((p+wind)*.055)+.12*noise((p+wind)*.4)-.08, sh=fbm((p+wind+vec2(-2.4,-3.2))*.055)+.04;
    float k=smoothstep(.62,.9,cl), ks=smoothstep(.58,.86,sh); c*=sun*(1.-ks*.42);
    float far=clamp(1.3-zoom*.55,.0,1.); c=mix(c,vec3(.93,.95,.98)*(.82+.3*cl),k*.6*far);
    float rim=smoothstep(-9.,3.,off+(fbm(p*.13+vec2(t*.02,0.))-.5)*13.); vec3 mist=mix(vec3(.035,.05,.085),vec3(.16,.21,.29),fbm(p*.09+vec2(t*.03,t*.012))); c=mix(c,mist,rim);
    float vg=length((v-.5)*vec2(1.05,1.)); c*=1.-smoothstep(.36,.95,vg)*.6; c=mix(c,.72+.28*tanh((c-.72)/.28),step(.72,c)); c=pow(max(c,0.),vec3(1./1.95)); c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.08); o=vec4(c+(hash(gl_FragCoord.xy)-.5)*.012,1.); }`;
  const BRIGHT_FS = HEAD + `uniform sampler2D pic,lit; uniform vec2 cam,span,at,size,px; out vec4 o; void main(){ vec2 p=cam+v*span; vec3 c=texture(pic,(p*48.-at)*px/size).rgb; vec3 l=texture(lit,vec2(v.x,1.-v.y)).rgb; float m=max(c.r,max(c.g,c.b)); o=vec4(c*c*smoothstep(.72,1.,m)*min(l,vec3(2.2))*1.1+max(l-1.1,0.)*.16,1.); }`;
  const BLUR_FS = HEAD + `uniform sampler2D pic; uniform vec2 st; out vec4 o; void main(){ vec3 c=texture(pic,vec2(v.x,1.-v.y)).rgb*.2; for(int i=1;i<5;i++){ float w=.2*exp(-float(i*i)/7.); vec2 d=st*float(i)*1.4; c+=(texture(pic,vec2(v.x,1.-v.y)+d).rgb+texture(pic,vec2(v.x,1.-v.y)-d).rgb)*w; } o=vec4(c*.72,1.); }`;
  const SPARK_VS = `#version 300 es
  in float n; uniform vec2 cam,span,flame; uniform float t,big,seed,cold; out float a; float h(float x){ return fract(sin(x*91.7+seed*13.1)*4375.5); }
  void main(){ float life=1.6+h(n)*2.2, k=fract(t/life+h(n+7.)), up=cold>.5?.7:1.6; vec2 p=flame+vec2((h(n+3.)-.5)*(.35+k*.9)+sin(t*2.+n*3.)*.1*k,-k*up*(.6+h(n+5.))); a=(1.-k)*smoothstep(0.,.12,k)*(.6+.4*h(n+floor(t*9.))); vec2 q=(p-cam)/span; gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.); gl_PointSize=max(1.5,big*(.6+h(n+11.)*.7)); }`;
  const SPARK_FS = `#version 300 es
  precision mediump float; in float a; uniform vec3 col; out vec4 o; void main(){ o=vec4(col*a,1.); }`;

  const make = (vs, fs) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.bindAttribLocation(p, 0, vs == VS ? 'a' : 'n'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const x = gl.getActiveUniform(p, i); u[x.name] = [gl.getUniformLocation(p, x.name), x.type]; } return {p, u}; };
  let P, quad, dots; const tex = {}, fbo = {}, units = ['pic', 'near', 'soft', 'lit', 'dir', 'glow'];
  const texture = (name, filter = gl.LINEAR) => { const t = tex[name] ||= gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  function target(name, w, h, n = 1) { let f = fbo[name]; if (f && f.w == w && f.h == h) return f; f = fbo[name] ||= {f: gl.createFramebuffer()}; f.w = w; f.h = h; gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); f.t = []; for (let i = 0; i < n; i++) { const t = texture(name + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); f.t.push(t); } gl.drawBuffers(f.t.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return f; }
  function start() { P = {light: make(VS, LIGHT_FS), local: make(VS, LOCAL_FS), world: make(VS, WORLD_FS), bright: make(VS, BRIGHT_FS), blur: make(VS, BLUR_FS), spark: make(SPARK_VS, SPARK_FS)}; quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); dots = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, dots); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(24).map((_, i) => i), gl.STATIC_DRAW); }
  try { start(); target('try', 4, 4, 2); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) != gl.FRAMEBUFFER_COMPLETE) throw Error('no light pictures'); } catch (e) { console.warn('Lighting is off: ' + e.message); return {on: false}; }
  let P0; const use = p => { P0 = p; gl.useProgram(p.p); for (const n of units) if (p.u[n]) gl.uniform1i(p.u[n][0], units.indexOf(n)); };
  const set = o => { for (const k in o) { const u = P0.u[k]; if (!u) continue; const v = o[k]; if (u[1] == gl.FLOAT) gl.uniform1f(u[0], v); else gl[{[gl.FLOAT_VEC2]: 'uniform2fv', [gl.FLOAT_VEC3]: 'uniform3fv', [gl.FLOAT_VEC4]: 'uniform4fv'}[u[1]]](u[0], v); } };
  const bind = o => { for (const k in o) { gl.activeTexture(gl.TEXTURE0 + units.indexOf(k)); gl.bindTexture(gl.TEXTURE_2D, o[k]); } };
  const rect = (b = [0, 0, 1, 1]) => { gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.uniform4fv(P0.u.box[0], b); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const upload = (name, src, filter) => { texture(name, filter); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); return tex[name]; };
  const bytes = (name, w, h, d, filter) => { texture(name, filter); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); };

  // ambient light, sun or moon, colour of the air, final tint, cloud shadows, light inside houses
  const MOOD = {
    day: {amb: [.62, .68, .82], sun: [.62, .54, .38], air: [.8, .86, .95], tint: [1.03, 1, .96], cloud: .55, bright: .9, inside: .72, haze: .5, lamp: .75},
    dusk: {amb: [.21, .23, .47], sun: [.46, .20, .085], air: [.72, .42, .46], tint: [1.04, .98, 1.02], cloud: .5, bright: 1.1, inside: .8, haze: .8, lamp: 1.25},
    night: {amb: [.135, .175, .37], sun: [.07, .11, .21], air: [.28, .38, .66], tint: [1, 1, 1.05], cloud: .6, bright: 1.25, inside: .82, haze: 1.2, lamp: 1.3},
    dark: {amb: [.035, .042, .08], sun: [0, 0, 0], air: [.12, .14, .24], tint: [1, 1, 1.04], cloud: 0, bright: 1.3, inside: 1, haze: 1.3, lamp: 1.6}
  };
  // sideways, down, kind (1 flakes, 2 streaks), how many; colour; fog
  const SKY = {'fx-snow': [[.35, .75, 1, .5], [.95, .98, 1], .12], 'fx-blizzard': [[2.6, 1.6, 1, .85], [.95, .98, 1], .55], 'fx-rain': [[0, 9, 2, .55], [.5, .62, .8], .15], 'fx-storm': [[0, 12, 2, .8], [.5, .62, .8], .35], 'fx-ash': [[.3, .4, 1, .4], [.5, .48, .5], .3], 'fx-embers': [[.3, -.7, 1, .3], [2.2, .8, .2], .1], 'fx-leaves': [[.8, .6, 1, .16], [.9, .55, .18], 0], 'fx-ether-motes': [[.1, -.25, 1, .28], [.3, 1.5, 1.9], .1], 'fx-fog': [[0, 0, 0, 0], [0, 0, 0], .95], 'fx-mist-green': [[0, 0, 0, 0], [0, 0, 0], .9], 'fx-smog': [[0, 0, 0, 0], [0, 0, 0], 1]};
  const AIR = {'fx-mist-green': [.3, .75, .4], 'fx-smog': [.5, .42, .3], 'fx-ash': [.4, .36, .38]};
  const still = matchMedia('(prefers-reduced-motion: reduce)'), t0 = performance.now(), me = {on: true, cv, MOOD, SKY, q: 1, low: 0, now: () => still.matches ? 40 : (performance.now() - t0) / 1000 % 5000, hurt: 0, still, frame: 0};
  const fit = (w, h, dpr) => { const cap = Math.min(1, Math.sqrt(3.2e6 / (w * h * dpr * dpr))) * me.q, W = Math.round(w * dpr * cap), H = Math.round(h * dpr * cap); if (cv.width != W || cv.height != H) { cv.width = W; cv.height = H; } };

  // w: what the map view hands over, see below
  me.local = w => {
    if (gl.isContextLost()) return; const T = me.now(), M = MOOD[w.mood] || MOOD.day, sky = SKY[w.weather]; fit(w.vw, w.vh, w.dpr); me.frame++;
    if (w.pic) upload('pic', w.pic); if (w.grid) { bytes('near', w.dim[0], w.dim[1], w.grid[0], gl.NEAREST); bytes('soft', w.dim[0], w.dim[1], w.grid[1], gl.LINEAR); }
    const lw = Math.min(520, Math.ceil(w.vw / 3)), lh = Math.ceil(lw * w.vh / w.vw), g = {cam: w.cam, span: w.span, dim: w.dim, at: w.at, size: w.size, px: [w.sk, w.sk], t: T};
    const F = target('lit', lw, lh, 2); gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.viewport(0, 0, lw, lh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    use(P.light); bind({near: tex.near, soft: tex.soft}); set({...g, base: 1, sun: [-.85, -.95]}); rect(); set({base: 0});
    for (const l of w.lamps) { const f = still.matches || !l.flick ? 1 : 1 + .10 * Math.sin(T * 9 + l.x * 7) + .07 * Math.sin(T * 17.3 + l.y * 5) + .05 * Math.sin(T * 31 + l.x); const k = M.lamp * l.k * f, b = [l.fx - l.r, l.fy - l.r, l.fx + l.r, l.fy + l.r].map((n, i) => (n - w.cam[i & 1]) / w.span[i & 1]); if (b[0] > 1 || b[1] > 1 || b[2] < 0 || b[3] < 0) continue; set({lamp: [l.x, l.y, l.r, 0], flame: [l.fx, l.fy], col: l.col.map(c => c * k)}); rect(b); }
    gl.disable(gl.BLEND);
    const bw = lw >> 1, bh = lh >> 1, a = target('b1', bw, bh), b = target('b2', bw, bh), run = (f, src, st) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); gl.viewport(0, 0, f.w, f.h); bind({pic: src}); set({st}); rect(); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.f); gl.viewport(0, 0, bw, bh); use(P.bright); bind({pic: tex.pic, lit: F.t[0]}); set(g); rect();
    use(P.blur); run(b, a.t[0], [1 / bw, 0]); run(a, b.t[0], [0, 1 / bh]); run(b, a.t[0], [2.4 / bw, 0]); run(a, b.t[0], [0, 2.4 / bh]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); use(P.local); bind({pic: tex.pic, near: tex.near, soft: tex.soft, lit: F.t[0], dir: F.t[1], glow: a.t[0]});
    const build = w.build; set({...g, zoom: Math.max(1, cv.width / (w.span[0] * 48 * w.sk)), bright: M.bright, haze: M.haze, cloud: build ? 0 : M.cloud, fog: w.fog, fogk: build ? 0 : sky?.[2] || 0, wetk: 1, low: me.low, drop: me.hurt, inside: M.inside, amb: build && w.mood != 'day' ? M.amb.map(c => c * 1.6 + .25) : M.amb, sunc: M.sun, tintc: M.tint, hazec: AIR[w.weather] || M.air, fall: build || still.matches ? [0, 0, 0, 0] : sky?.[0] || [0, 0, 0, 0], fallc: sky?.[1] || [1, 1, 1]}); rect();
    if (!still.matches && !build) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use(P.spark); gl.bindBuffer(gl.ARRAY_BUFFER, dots); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0); set({cam: w.cam, span: w.span, t: T, big: cv.width / w.span[0] / 48 * 2.4}); for (const l of w.lamps) if (l.spark && (!w.fog || l.seen)) { set({flame: [l.fx, l.fy], seed: l.x + l.y * 3, cold: l.cold ? 1 : 0, col: l.cold ? [.25, .8, 1] : [1, .55, .16]}); gl.drawArrays(gl.POINTS, 0, l.spark); } gl.disable(gl.BLEND); }
  };
  me.world = w => {
    if (gl.isContextLost()) return; fit(w.vw, w.vh, w.dpr); me.frame++; if (w.pic) upload('land', w.pic); if (w.sea) bytes('sea', w.dim[0], w.dim[1], w.sea, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.BLEND); use(P.world); bind({pic: tex.land, near: tex.sea}); set({cam: w.cam, span: w.span, dim: w.dim, size: w.size, zoom: cv.width / (w.span[0] * 12), t: me.now(), low: me.low}); rect();
  };
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); }); cv.addEventListener('webglcontextrestored', () => { for (const o of [tex, fbo]) for (const k in o) delete o[k]; start(); me.lost?.(); });
  return me;
})();
