// "Fire" for big hits: flames catch at the bottom of the frame, race up both
// sides and across the top, burn around the whole outline, then die down.
// The flames are a WebGL shader (layered, warped noise rising like real fire);
// embers drift off them on a 2D canvas. Nothing to download, and the output
// keeps its transparency, so it sits on top of the stream in OBS.
// The control panel triggers it (control.js writes smjOverlay/current/fire)
// and app.js calls window.playFire().
(function(){
  const FIRE_MS=5200;          // whole effect, ignite to last ember
  const IGNITE_MS=700;         // time for the flames to travel round the frame
  const BURN_END_MS=3500;      // flames start dying down here
  const FADE_MS=1200;          // ...and are gone this long after
  // How far the flames reach in from each edge, in px on the 1080x1920 frame.
  const REACH={bottom:250,side:115,top:90};
  const SCALE=.5;              // render size; flames are soft so half size looks the same and is light on OBS

  const host=document.querySelector(".src-frame,.overlay-frame")||document.body;
  if(!host)return;
  const wrap=document.createElement("div");
  wrap.className="fire-layer";
  const glc=document.createElement("canvas"),emc=document.createElement("canvas");
  wrap.append(glc,emc);
  host.appendChild(wrap);
  let W=1080,H=1920;

  // ---------- flames (WebGL) ----------
  const gl=glc.getContext("webgl",{premultipliedAlpha:true,alpha:true,antialias:false});
  let prog=null;const uni={};
  if(gl){
    const vs="attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
    const fs=`precision highp float;
uniform vec2 res;uniform float t,inten,front,scale;uniform vec3 reach;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
// distance round the frame from bottom centre, 0..1 (1 = top centre)
float travel(vec2 q){float bx=abs(q.x-res.x*.5);
  float d=q.y<reach.x?bx:(q.y>res.y-reach.z?res.x*.5+res.y+(res.x*.5-bx):res.x*.5+q.y);
  return d/(res.x+res.y);}
void main(){
  vec2 px=gl_FragCoord.xy/scale; // frame px, y up
  // normalised distance from each edge (0 at the edge, 1 at the flame tips)
  float f=min(min(px.y/reach.x,(res.y-px.y)/reach.z),min(px.x/reach.y,(res.x-px.x)/reach.y));
  if(f>1.6){gl_FragColor=vec4(0.);return;}
  // rising, warped noise: the tongues of the flames
  vec2 uv=px*vec2(.0105,.0072);
  vec2 w=vec2(fbm(uv*1.3+vec2(0.,-t*1.1)),fbm(uv*1.3+vec2(5.2,-t*1.3)));
  float k=fbm(uv+w*1.6+vec2(0.,-t*2.4));
  float k2=fbm(uv*2.4+w+vec2(3.,-t*3.6));
  float heat=(1.-f)*1.15+(k-.5)*1.8+(k2-.5)*.6-.15;
  // ignition travelling round the frame, and overall strength
  float lit=smoothstep(front+.04,front-.06,travel(px));
  heat=heat*lit-(1.-inten)*1.1;
  heat=clamp(heat,0.,1.4);
  // colour: deep red -> orange -> yellow -> near white at the hottest
  vec3 c=mix(vec3(.45,.03,0.),vec3(1.,.28,.02),smoothstep(.05,.45,heat));
  c=mix(c,vec3(1.,.66,.12),smoothstep(.4,.8,heat));
  c=mix(c,vec3(1.,.95,.75),smoothstep(.85,1.3,heat));
  float a=smoothstep(.06,.75,heat)*.92;
  // soft orange glow a little beyond the flames
  float glow=clamp(1.-f*.7,0.,1.)*.22*inten*lit;
  vec3 col=c*a+vec3(1.,.35,.05)*glow*(1.-a);
  gl_FragColor=vec4(col,max(a,glow*.6));
}`;
    const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){console.error(gl.getShaderInfoLog(s));return null}return s};
    const v=sh(gl.VERTEX_SHADER,vs),f=sh(gl.FRAGMENT_SHADER,fs);
    if(v&&f){
      prog=gl.createProgram();gl.attachShader(prog,v);gl.attachShader(prog,f);gl.linkProgram(prog);
      if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){console.error(gl.getProgramInfoLog(prog));prog=null}
    }
    if(prog){
      gl.useProgram(prog);
      const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
      const loc=gl.getAttribLocation(prog,"p");gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
      ["res","t","inten","front","reach","scale"].forEach(k=>uni[k]=gl.getUniformLocation(prog,k));
    }
  }

  // ---------- embers (2D) ----------
  const ctx=emc.getContext("2d");
  const ember=document.createElement("canvas");ember.width=ember.height=32;
  (()=>{const g=ember.getContext("2d"),r=g.createRadialGradient(16,16,0,16,16,16);
    r.addColorStop(0,"rgba(255,245,210,1)");r.addColorStop(.25,"rgba(255,170,50,.9)");r.addColorStop(1,"rgba(255,60,0,0)");
    g.fillStyle=r;g.fillRect(0,0,32,32)})();
  let embers=[];

  function size(){
    W=host.clientWidth||1080;H=host.clientHeight||1920;
    [glc,emc].forEach(c=>{c.width=Math.round(W*SCALE);c.height=Math.round(H*SCALE)});
  }
  function travel(x,y){ // same as the shader (y down here)
    const bx=Math.abs(x-W/2),yu=H-y;
    const d=yu<REACH.bottom?bx:(yu>H-REACH.top?W/2+H+(W/2-bx):W/2+yu);
    return d/(W+H);
  }
  function intensity(ms){
    if(ms<BURN_END_MS)return 1;
    return Math.max(0,1-(ms-BURN_END_MS)/FADE_MS);
  }
  function spawnEmber(front){
    const s=Math.random()*2*(W+H);let x,y,vx,vy;
    if(s<W){x=s;y=H-REACH.bottom*(.2+Math.random()*.6);vx=(Math.random()-.5)*80;vy=-(120+Math.random()*200)}
    else if(s<W+H){x=REACH.side*(.2+Math.random()*.7);y=s-W;vx=20+Math.random()*80;vy=-(80+Math.random()*160)}
    else if(s<W+2*H){x=W-REACH.side*(.2+Math.random()*.7);y=s-W-H;vx=-(20+Math.random()*80);vy=-(80+Math.random()*160)}
    else{x=s-W-2*H;y=REACH.top*(.3+Math.random()*.6);vx=(Math.random()-.5)*80;vy=-(20+Math.random()*60)}
    if(travel(x,y)>front)return;
    embers.push({x,y,vx,vy,age:0,life:1+Math.random()*1.6,r:2.5+Math.random()*4,seed:Math.random()*1000});
  }

  let start=0,last=0,raf=0;
  function frame(now){
    const ms=now-start,dt=Math.min(.05,(now-last)/1000);last=now;
    const I=intensity(ms),front=Math.min(1.1,ms/IGNITE_MS),t=ms/1000;

    if(prog){
      gl.viewport(0,0,glc.width,glc.height);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uni.res,W,H);gl.uniform1f(uni.t,t+3.7);gl.uniform1f(uni.inten,I);gl.uniform1f(uni.front,front);
      gl.uniform1f(uni.scale,glc.width/W);
      gl.uniform3f(uni.reach,REACH.bottom,REACH.side,REACH.top);
      gl.drawArrays(gl.TRIANGLES,0,6);
    }

    let m=90*I*dt;while(m>0){if(Math.random()<m)spawnEmber(front);m-=1}
    ctx.setTransform(SCALE,0,0,SCALE,0,0);
    ctx.clearRect(0,0,W,H);
    ctx.globalCompositeOperation="lighter";
    for(let i=embers.length-1;i>=0;i--){
      const p=embers[i];p.age+=dt;
      const a=p.age/p.life;
      if(a>=1){embers[i]=embers[embers.length-1];embers.pop();continue}
      p.vy-=40*dt;p.vx+=Math.sin(t*4+p.seed)*90*dt;p.vx*=1-.8*dt;
      p.x+=p.vx*dt;p.y+=p.vy*dt;
      ctx.globalAlpha=(1-a)*(.55+.45*Math.sin(t*22+p.seed));
      const r=p.r*2.4;
      ctx.drawImage(ember,p.x-r,p.y-r,r*2,r*2);
    }
    ctx.globalAlpha=1;

    if(ms<FIRE_MS||embers.length)raf=requestAnimationFrame(frame);
    else stop();
  }
  function stop(){
    cancelAnimationFrame(raf);embers=[];
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,emc.width,emc.height);
    if(prog){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)}
    wrap.classList.remove("on");
  }

  window.playFire=function(){
    size();
    cancelAnimationFrame(raf);embers=[];
    start=last=performance.now();
    wrap.classList.add("on");
    raf=requestAnimationFrame(frame);
  };
  window.SMJ_FIRE_MS=FIRE_MS;
})();
