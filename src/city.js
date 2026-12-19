'use strict';
const City=(()=>{
  const {rng}=typeof module==='undefined'?Grid:require('./model');
  const bend=(v,scene)=>[34,48,0,19][scene]*Math.sin(v*1.65+.65);
  function point(u,v,scene,side=u<2?-1:1){
    const tilt=[-.31,-.43,-.17,-.36][scene];
    return [600+(u-2.5)*197+(v-2)*150*tilt+bend(v,scene)+side*(scene===2?5:32),
      423+(v-2)*153+(u-2.5)*20];
  }
  function generate(g){
    const r=rng(g.seed+811), buildings=[],centers=[],s=g.size;
    const peaks=Array.from({length:6},()=>[r()*4+.5,r()*3+.5]);
    for(let i=0;i<20;i++){
      const x=i%5,y=i/5|0,node=g.nodes[i];
      const p=point(x+.5+node.dx*.3,y+.5+node.dy*.3,g.scene);
      centers.push([p[0],p[1]-22]);
      for(let j=0;j<s;j++)for(let k=0;k<s;k++){
        const u=x+(k+.5)/s,v=y+(j+.5)/s;
        const [a,b]=point(u,v,g.scene);
        const d=Math.min(...peaks.map(([m,n])=>(u-m)**2+(v-n)**2));
        const scale=12/s, high=Math.exp(-d*5), hill=g.scene===1?12*Math.sin(3*u+v)*Math.cos(v*4):0;
        const w=scale*(7+r()*6)*(k%3===0?.78:1), depth=scale*(4+r()*4)*(j%3===0?.75:1);
        const h=(5+Math.pow(r(),2)*(24+high*113)+(high>.75&&r()<.12?50:0))*(g.scene===3?.65:1);
        buildings.push({x:a,y:b-hill,w,d:depth,h,id:i,color:r()});
      }
    }
    buildings.sort((a,b)=>a.y-b.y);
    return {centers,buildings};
  }
  const windows=(city,s)=>city.buildings.map(b=>!s.dark.includes(b.id));

  // Orthographic instanced prisms. A single district mask drives every lit facade.
  function renderer(canvas,city){
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,preserveDrawingBuffer:true});
    if(!gl)return null;
    const program=gl.createProgram();
    function compile(type,src){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,'#version 300 es\n'+src);
      gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);
    }
    compile(gl.VERTEX_SHADER,`
      layout(location=0) in vec3 corner;
      layout(location=1) in vec4 box;
      layout(location=2) in vec3 data;
      uniform float lit[20];
      out vec2 uv;
      flat out vec4 style;
      void main(){
        float side=corner.z, w=box.z, d=box.w, h=data.x;
        vec2 a=vec2(w,w*.13), b=vec2(-d*.57,d), c=vec2(0.,-h);
        vec2 p=box.xy-(a+b)*.5;
        if(side==0.) p+=b+a*corner.x+c*corner.y;
        if(side==1.) p+=a+b*corner.x+c*corner.y;
        if(side==2.) p+=c+a*corner.x+b*corner.y;
        gl_Position=vec4(p/vec2(600.,-410.)+vec2(-1.,1.),0.,1.);
        uv=corner.xy*vec2(side==0.?w:d,h);
        style=vec4(side,data.z,lit[int(data.y)],h);
      }`);
    compile(gl.FRAGMENT_SHADER,`
      precision highp float;
      in vec2 uv;
      flat in vec4 style;
      out vec4 color;
      void main(){
        float face=style.x, seed=style.y, power=style.z;
        vec3 base=face==0.?vec3(.056,.12,.195):vec3(.027,.065,.12);
        if(face==2.) base=vec3(.13,.216,.30)*(.5+seed*.65);
        base*=.46+power*.54;
        vec2 coord=uv/vec2(seed>.87?1.95:3.0,3.6);
        vec2 cell=floor(coord);
        float v=fract(sin(dot(cell,vec2(17.7,41.3))+seed*33.)*434.9);
        vec2 f=abs(fract(coord)-.5);
        if(face<2. && v>.39 && power>.5){
          vec3 glass=seed<.53?vec3(1.,.67,.27):seed<.69?vec3(1.,.9,.65):vec3(.40,.82,1.);
          float lamp=(1.-smoothstep(.18,.36,f.y))*(1.-smoothstep(.22,.42,f.x));
          base+=glass*(.07+lamp*(.35+v*.78))*(face==1.?.7:1.);
        }
        if(style.w>52. && face<2. && uv.y>style.w-1.4)base+=vec3(.21,.69,1.)*power;
        color=vec4(base,1.);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const vertices=[];
    for(let face=0;face<3;face++)for(const i of [0,1,2,2,1,3])vertices.push(i%2,i>>1,face);
    function upload(arr){
      const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.STATIC_DRAW);
    }
    upload(vertices);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    upload(city.buildings.flatMap(b=>[b.x,b.y,b.w,b.d,b.h,b.id,b.color]));
    for(const i of [1,2]){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===1?4:3,gl.FLOAT,false,28,i===1?0:16);
      gl.vertexAttribDivisor(i,1);
    }
    const loc=gl.getUniformLocation(program,'lit[0]');
    const draw=s=>{
      gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1fv(loc,Array.from({length:20},(_,i)=>+!s.dark.includes(i)));
      gl.drawArraysInstanced(gl.TRIANGLES,0,18,city.buildings.length);
    };
    draw.dispose=()=>gl.getExtension("WEBGL_lose_context")?.loseContext();
    return draw;
  }
  function ground(c,g,city,s){
    const r=rng(g.seed),pt=(u,v,side)=>point(u,v,g.scene,side);
    c.fillStyle='#06101f';c.fillRect(0,0,1200,820);
    function path(pts,col,w=1,fill=false){
      c.beginPath();for(const p of pts)c.lineTo(...p);
      c.lineWidth=w;c.strokeStyle=c.fillStyle=col;fill?c.fill():c.stroke();
    }
    for(let i=0;i<86;i++){
      let x=r()*1370-80,y=r()*920-30;
      for(let j=0;j<4;j++){
        c.beginPath();c.ellipse(x,y,j*8+40,j*6+22,-.42,0,Math.PI*2);
        c.strokeStyle='#35598120';c.stroke();
      }
    }
    const bank=side=>Array.from({length:151},(_,i)=>pt(2,i/25-1,side));
    if(g.scene!==2){
      path([...bank(-1),...bank(1).reverse()],'#082341',1,true);
      for(let j=0;j<1900;j++){
        const [x,y]=pt(2,r()*6-1,r()*2-1);
        c.fillStyle=r()<.85?'#307ca332':'#45a9dd55';c.fillRect(x,y,r()*6,1);
      }
      for(const side of [1,-1])path(bank(side),'#24618a',2);
      for(const v of [.25,1.25,2,2.75,3.75]){
        const ends=[pt(2,v,-1),pt(2,v,1)];
        path(ends,'#030914',10);path(ends,'#425577',6);path(ends,'#15243c',4);
      }
    }
    for(let id=0;id<20;id++){
      const x=id%5,y=id/5|0, side=x<2?-1:1,live=!s.dark.includes(id);
      const lamps=rng(g.seed+id);
      const p=(u,v)=>pt(x+u,y+v,side);
      const strip=(t,vert)=>Array.from({length:13},(_,k)=>vert?p(t,k/12):p(k/12,t));
      path([...strip(0,false),...strip(1,true),...strip(1,false).reverse(),...strip(0,true).reverse()],live?'#182738':'#0a1423',1,true);
      for(let j=0;j<=g.size;j+=3)for(const vert of [true,false]){
        const pts=strip(j/g.size,vert);
        path(pts,'#091526',j?4:7);
        if(!live)continue;
        path(pts,j?'#ffaa4888':'#ffb663cd',j?1.2:2);
        for(let k=0;k<pts.length;k++){
          const [a,b]=pts[k];
          c.fillStyle=lamps()<.4?'#ffb149':'#ffe5a7';c.fillRect(a,b,2.6,1.6);
        }
      }
    }
  }
  function fallback(c,city,s){
    for(const b of city.buildings){
      const live=!s.dark.includes(b.id);
      c.fillStyle=live?'#132438':'#081222';c.fillRect(b.x-b.w/2,b.y-b.h,b.w,b.h);
      c.fillStyle=live?'#294258':'#101b2a';c.fillRect(b.x-b.w/2,b.y-b.h,b.w,b.d*.5);
      if(live){
        c.fillStyle=b.color<.65?'#edb779':'#87c7e4';
        for(let y=4;y<b.h;y+=4) for(let x=1;x<b.w-1;x+=3)
          if(Math.sin(x*3+y*b.color)>.1)c.fillRect(b.x-b.w/2+x,b.y-y,1.6,1.5);
      }
    }
  }
  return {generate,windows,ground,renderer,fallback};
})();
if(typeof module!=='undefined')module.exports=City;
