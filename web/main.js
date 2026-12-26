/*
 * Minecraft LCE — port przegladarkowy (WebGL)
 * Silnik voxel napisany od zera na potrzeby przegladarki.
 * Tekstury: oryginalny atlas terrain.png z repo (Minecraft.Client/Common/res/terrain.png),
 * mapowanie kafli odwzorowane z Minecraft.Client/PreStitchedTextureMap.cpp (siatka 16x16).
 */
"use strict";

// ============================ Dane blokow ============================
// kafel = [kolumna, wiersz] w atlasie 16x16 (wiersz 0 = gora)
const T = {
  grassTop:[0,0], stone:[1,0], dirt:[2,0], grassSide:[3,0], planks:[4,0],
  brick:[7,0], tntSide:[8,0], tntTop:[9,0], tntBottom:[10,0], flower:[13,0],
  stoneBrick:[0,1], bedrock:[1,1], sand:[2,1], gravel:[3,1], logSide:[4,1], logTop:[5,1],
  iron:[6,1], gold:[7,1], diamond:[8,1],
  oreGold:[0,2], oreIron:[1,2], oreCoal:[2,2], bookshelf:[3,2], tallgrass:[7,2],
  glass:[1,3], oreDiamond:[2,3], leaves:[4,3],
  pumpkinTop:[6,6], pumpkinSide:[6,7], melonSide:[8,8], melonTop:[9,8],
  water:[13,12]
};
const B = { AIR:0, GRASS:1, DIRT:2, STONE:3, PLANKS:4, LOG:5, LEAVES:6, SAND:7, BEDROCK:8,
  GLASS:9, BRICK:10, STONEBRICK:11, GRAVEL:12, TNT:13, DIAMOND:14, GOLD:15, IRON:16,
  WATER:17, TALLGRASS:18, FLOWER:19, BOOKSHELF:20, PUMPKIN:21, MELON:22,
  ORECOAL:23, OREIRON:24, OREGOLD:25, OREDIAMOND:26 };

const BLOCKS = {};
function def(id,name,top,side,bottom,opts){ BLOCKS[id]=Object.assign({id,name,top:top||side,side,bottom:bottom||side},opts||{}); }
def(B.GRASS,"Trawa",T.grassTop,T.grassSide,T.dirt);
def(B.DIRT,"Ziemia",T.dirt,T.dirt);
def(B.STONE,"Kamień",T.stone,T.stone);
def(B.PLANKS,"Deski",T.planks,T.planks);
def(B.LOG,"Pień dębu",T.logTop,T.logSide);
def(B.LEAVES,"Liście",T.leaves,T.leaves);
def(B.SAND,"Piasek",T.sand,T.sand);
def(B.BEDROCK,"Skała macierzysta",T.bedrock,T.bedrock);
def(B.GLASS,"Szkło",T.glass,T.glass);
def(B.BRICK,"Cegły",T.brick,T.brick);
def(B.STONEBRICK,"Cegły kamienne",T.stoneBrick,T.stoneBrick);
def(B.GRAVEL,"Żwir",T.gravel,T.gravel);
def(B.TNT,"TNT",T.tntTop,T.tntSide,T.tntBottom);
def(B.DIAMOND,"Blok diamentu",T.diamond,T.diamond);
def(B.GOLD,"Blok złota",T.gold,T.gold);
def(B.IRON,"Blok żelaza",T.iron,T.iron);
def(B.BOOKSHELF,"Biblioteczka",T.planks,T.bookshelf,T.planks);
def(B.PUMPKIN,"Dynia",T.pumpkinTop,T.pumpkinSide,T.pumpkinTop);
def(B.MELON,"Arbuz",T.melonTop,T.melonSide,T.melonTop);
def(B.WATER,"Woda",T.water,T.water,T.water,{translucent:true,nonSolid:true});
def(B.TALLGRASS,"Wysoka trawa",T.tallgrass,T.tallgrass,T.tallgrass,{cross:true,nonSolid:true});
def(B.FLOWER,"Kwiatek",T.flower,T.flower,T.flower,{cross:true,nonSolid:true});
def(B.ORECOAL,"Ruda węgla",T.oreCoal,T.oreCoal);
def(B.OREIRON,"Ruda żelaza",T.oreIron,T.oreIron);
def(B.OREGOLD,"Ruda złota",T.oreGold,T.oreGold);
def(B.OREDIAMOND,"Ruda diamentu",T.oreDiamond,T.oreDiamond);

const PALETTE = [B.GRASS,B.DIRT,B.STONE,B.GRAVEL,B.PLANKS,B.LOG,B.LEAVES,B.SAND,B.GLASS,B.BRICK,
  B.STONEBRICK,B.TNT,B.IRON,B.GOLD,B.DIAMOND,B.BOOKSHELF,B.PUMPKIN,B.MELON,B.BEDROCK,B.WATER];

function isOpaque(id){ if(!id) return false; const b=BLOCKS[id]; return b && !b.translucent && !b.cross; }
function isSolid(id){ if(!id) return false; const b=BLOCKS[id]; return b && !b.nonSolid; }

// ============================ Swiat / generacja ============================
const CH = 16, H = 64, SEA = 28, RD = 3; // rozmiar chunka, wysokosc, poziom morza, zasieg (w chunkach)
let seedNum = 1337, seedStr = "1337";
const chunks = new Map(); // "cx,cz" -> {data:Uint8Array, opaque:{vao,...}, trans:{}}
let edits = {};           // "x,y,z" -> id  (zapisywane w localStorage)

function hashStr(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619);} return h>>>0; }
function hash2(x,z){ let h = seedNum + Math.imul(x,374761393) + Math.imul(z,668265263); h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967295; }
function hash3(x,y,z){ let h = seedNum + Math.imul(x,374761393) + Math.imul(y,2246822519) + Math.imul(z,668265263); h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967295; }
function smooth(t){ return t*t*(3-2*t); }
function vnoise(x,z){
  const ix=Math.floor(x), iz=Math.floor(z), fx=x-ix, fz=z-iz;
  const a=hash2(ix,iz), b=hash2(ix+1,iz), c=hash2(ix,iz+1), d=hash2(ix+1,iz+1);
  const ux=smooth(fx), uz=smooth(fz);
  return a+(b-a)*ux+(c-a)*uz+(a-b-c+d)*ux*uz;
}
function fbm(x,z){ let v=0,amp=.55,f=1; for(let i=0;i<4;i++){ v+=amp*vnoise(x*f,z*f); f*=2.1; amp*=.5; } return v; }
function heightAt(x,z){
  const base = fbm(x*0.011+13.7, z*0.011+7.3);
  const hills = fbm(x*0.045+91.2, z*0.045+3.1);
  const m = fbm(x*0.004+51.0, z*0.004+87.0); // maska gor
  let h = 16 + base*19 + hills*5 + Math.max(0,m-0.62)*38;
  return Math.max(3, Math.min(H-14, Math.floor(h)));
}
function ckey(cx,cz){ return cx+","+cz; }
function idx(lx,y,lz){ return (y*CH+lz)*CH+lx; }

function generateChunk(cx,cz){
  const data = new Uint8Array(CH*CH*H);
  const set=(lx,y,lz,id)=>{ if(y>=0&&y<H) data[idx(lx,y,lz)]=id; };
  for(let lx=0;lx<CH;lx++) for(let lz=0;lz<CH;lz++){
    const wx=cx*CH+lx, wz=cz*CH+lz, h=heightAt(wx,wz);
    const beach = h <= SEA+1;
    for(let y=0;y<=h;y++){
      let id;
      if(y===0) id=B.BEDROCK;
      else if(y===h) id = beach ? B.SAND : B.GRASS;
      else if(y>=h-3) id = beach ? B.SAND : B.DIRT;
      else {
        id=B.STONE;
        const r=hash3(wx,y,wz);
        if(y<28 && r>0.996) id=B.OREDIAMOND;
        else if(y<34 && r>0.992) id=B.OREGOLD;
        else if(r>0.988) id=B.OREIRON;
        else if(r>0.982) id=B.ORECOAL;
        if(hash3(wx*3,y,wz)>0.992 && beach) id=B.GRAVEL;
      }
      set(lx,y,lz,id);
    }
    for(let y=h+1;y<=SEA;y++) set(lx,y,lz,B.WATER);
    // drzewa (z marginesem, zeby liscie nie wychodzily poza chunk)
    if(!beach && h>SEA && lx>=2&&lx<CH-2&&lz>=2&&lz<CH-2 && hash2(wx*7+1,wz*7+5)<0.009){
      const th=4+Math.floor(hash2(wx,wz)*2);
      for(let y=1;y<=th;y++) set(lx,h+y,lz,B.LOG);
      for(let dy=th-1;dy<=th+1;dy++) for(let dx=-2;dx<=2;dx++) for(let dz=-2;dz<=2;dz++){
        if(dx===0&&dz===0&&dy<=th) continue;
        if(Math.abs(dx)===2&&Math.abs(dz)===2&&(dy!==th||hash2(wx+dx,wz+dz)<0.6)) continue;
        const px=lx+dx,pz=lz+dz,py=h+dy;
        if(data[idx(px,py,pz)]===B.AIR) set(px,py,pz,B.LEAVES);
      }
      set(lx,h+th+2,lz,B.LEAVES);
    }
    // rosliny
    if(!beach && h>SEA && h<H-3 && data[idx(lx,h+1,lz)]===B.AIR){
      const r=hash2(wx*13+9,wz*13+3);
      if(r<0.045) set(lx,h+1,lz,B.FLOWER);
      else if(r<0.16) set(lx,h+1,lz,B.TALLGRASS);
    }
  }
  // zastosuj zapisane edycje gracza
  for(const k in edits){ const p=k.split(",").map(Number);
    if(p[0]>=cx*CH&&p[0]<(cx+1)*CH&&p[2]>=cz*CH&&p[2]<(cz+1)*CH)
      data[idx(p[0]-cx*CH,p[1],p[2]-cz*CH)]=edits[k];
  }
  return {cx,cz,data,opaque:null,trans:null};
}
function getBlock(x,y,z){
  if(y<0||y>=H) return 0;
  const cx=Math.floor(x/CH), cz=Math.floor(z/CH);
  const c=chunks.get(ckey(cx,cz));
  if(!c) return 0;
  return c.data[idx(x-cx*CH,y,z-cz*CH)];
}
function setBlock(x,y,z,id){
  const cx=Math.floor(x/CH), cz=Math.floor(z/CH);
  const c=chunks.get(ckey(cx,cz)); if(!c) return;
  c.data[idx(x-cx*CH,y,z-cz*CH)]=id;
  edits[x+","+y+","+z]=id; saveGame();
  buildChunkMesh(c);
  const lx=x-cx*CH, lz=z-cz*CH;
  if(lx===0){const n=chunks.get(ckey(cx-1,cz)); if(n)buildChunkMesh(n);}
  if(lx===CH-1){const n=chunks.get(ckey(cx+1,cz)); if(n)buildChunkMesh(n);}
  if(lz===0){const n=chunks.get(ckey(cx,cz-1)); if(n)buildChunkMesh(n);}
  if(lz===CH-1){const n=chunks.get(ckey(cx,cz+1)); if(n)buildChunkMesh(n);}
}
function groundHeight(x,z){ for(let y=H-1;y>=0;y--){ const id=getBlock(x,y,z); if(id && id!==B.WATER) return y; } return SEA; }

// ============================ Zapis ============================
const SAVE_KEY="minecraft-lce-web-v1";
let hotbar=[B.GRASS,B.DIRT,B.STONE,B.PLANKS,B.LOG,B.LEAVES,B.SAND,B.GLASS,B.BRICK];
let selected=0;
function saveGame(){
  try{ localStorage.setItem(SAVE_KEY, JSON.stringify({seed:seedStr,edits,hotbar,selected})); }catch(e){}
}
function loadGame(){
  try{ const s=JSON.parse(localStorage.getItem(SAVE_KEY)||"null"); if(s&&s.seed){ return s; } }catch(e){}
  return null;
}
function clearWorld(){
  for(const c of chunks.values()){ disposeMesh(c.opaque); disposeMesh(c.trans); }
  chunks.clear(); edits={};
}

// ============================ WebGL ============================
const canvas=document.getElementById("game");
const gl=canvas.getContext("webgl",{antialias:true});
if(!gl){ document.body.innerHTML="<div style='padding:40px;font-size:20px'>Twoja przeglądarka nie obsługuje WebGL.</div>"; throw new Error("no webgl"); }

function shader(type,src){ const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; }
function program(vs,fs){ const p=gl.createProgram(); gl.attachShader(p,shader(gl.VERTEX_SHADER,vs)); gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs)); gl.linkProgram(p); return p; }

const prog=program(`
  attribute vec3 aPos; attribute vec2 aUV; attribute float aShade;
  uniform mat4 uMVP; varying vec2 vUV; varying float vShade; varying float vDist;
  void main(){ vec4 p=uMVP*vec4(aPos,1.0); gl_Position=p; vUV=aUV; vShade=aShade; vDist=p.w; }`,`
  precision mediump float;
  uniform sampler2D uTex; uniform float uMode; uniform vec3 uFogColor; uniform vec2 uFog;
  varying vec2 vUV; varying float vShade; varying float vDist;
  void main(){
    vec4 c=texture2D(uTex,vUV);
    if(uMode<0.5 && c.a<0.08) discard;
    if(uMode>0.5) c.a*=0.78;
    vec3 col=c.rgb*vShade;
    float f=smoothstep(uFog.x,uFog.y,vDist);
    gl_FragColor=vec4(mix(col,uFogColor,f),c.a);
  }`);
const lineProg=program(`
  attribute vec3 aPos; uniform mat4 uMVP; void main(){ gl_Position=uMVP*vec4(aPos,1.0); }`,`
  precision mediump float; uniform vec4 uColor; void main(){ gl_FragColor=uColor; }`);

const tex=gl.createTexture();
const texImg=new Image();
texImg.onload=()=>{
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texImg);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
  texReady=true;
};
texImg.src="assets/terrain.png";
let texReady=false;

// mat4 helpers (kolumnowe, jak w OpenGL)
function matMul(a,b){ const o=new Float32Array(16);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++){ let s=0; for(let k=0;k<4;k++) s+=a[k*4+r]*b[c*4+k]; o[c*4+r]=s; } return o; }
function perspective(fov,asp,n,f){ const t=1/Math.tan(fov/2), o=new Float32Array(16);
  o[0]=t/asp; o[5]=t; o[10]=(f+n)/(n-f); o[11]=-1; o[14]=2*f*n/(n-f); return o; }
function lookAt(eye,center,up){
  let zx=eye[0]-center[0],zy=eye[1]-center[1],zz=eye[2]-center[2]; let l=Math.hypot(zx,zy,zz)||1; zx/=l;zy/=l;zz/=l;
  let xx=up[1]*zz-up[2]*zy, xy=up[2]*zx-up[0]*zz, xz=up[0]*zy-up[1]*zx; l=Math.hypot(xx,xy,xz)||1; xx/=l;xy/=l;xz/=l;
  const yx=zy*xz-zz*xy, yy=zz*xx-zx*xz, yz=zx*xy-zy*xx;
  const o=new Float32Array(16);
  o[0]=xx;o[4]=xy;o[8]=xz;o[1]=yx;o[5]=yy;o[9]=yz;o[2]=zx;o[6]=zy;o[10]=zz;o[15]=1;
  o[12]=-(xx*eye[0]+xy*eye[1]+xz*eye[2]); o[13]=-(yx*eye[0]+yy*eye[1]+yz*eye[2]); o[14]=-(zx*eye[0]+zy*eye[1]+zz*eye[2]);
  return o;
}

// ------------------------- meshing chunkow -------------------------
const FACES=[
  {dir:[1,0,0], shade:.86, tile:"side",  v:[[1,0,1],[1,0,0],[1,1,0],[1,1,1]]},
  {dir:[-1,0,0],shade:.86, tile:"side",  v:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]},
  {dir:[0,1,0], shade:1.0, tile:"top",   v:[[0,1,1],[1,1,1],[1,1,0],[0,1,0]]},
  {dir:[0,-1,0],shade:.55, tile:"bottom",v:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]},
  {dir:[0,0,1], shade:.72, tile:"side",  v:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]},
  {dir:[0,0,-1],shade:.72, tile:"side",  v:[[1,0,0],[0,0,0],[0,1,0],[1,1,0]]}
];
function tileUV(t){
  const eps=0.02, u0=(t[0]+eps)/16, u1=(t[0]+1-eps)/16;
  const vTop=1-(t[1]+eps)/16, vBot=1-(t[1]+1-eps)/16;
  return [u0,vTop,u1,vBot];
}
function faceVisible(id,nid){
  if(nid===id && (id===B.GLASS||id===B.WATER)) return false;
  if(!nid) return true;
  const nb=BLOCKS[nid];
  if(nb.cross) return true;
  if(nb.translucent) return id!==B.WATER;
  return false;
}
function buildChunkMesh(c){
  disposeMesh(c.opaque); disposeMesh(c.trans);
  const op={pos:[],uv:[],shade:[],idx:[]}, tr={pos:[],uv:[],shade:[],idx:[]};
  const push=(m,x,y,z,u,v,s)=>{ m.pos.push(x,y,z); m.uv.push(u,v); m.shade.push(s); };
  const quad=(m,verts,uv,s)=>{
    const base=m.pos.length/3;
    const uvC=[[uv[0],uv[3]],[uv[2],uv[3]],[uv[2],uv[1]],[uv[0],uv[1]]];
    verts.forEach((p,i)=>push(m,p[0],p[1],p[2],uvC[i][0],uvC[i][1],s));
    m.idx.push(base,base+1,base+2, base,base+2,base+3);
  };
  for(let y=0;y<H;y++) for(let lz=0;lz<CH;lz++) for(let lx=0;lx<CH;lx++){
    const id=c.data[idx(lx,y,lz)]; if(!id) continue;
    const b=BLOCKS[id]; if(!b) continue;
    const wx=c.cx*CH+lx, wz=c.cz*CH+lz;
    if(b.cross){
      const uv=tileUV(b.side);
      quad(op,[[wx,y,wz],[wx+1,y,wz+1],[wx+1,y+1,wz+1],[wx,y+1,wz]],uv,0.95);
      quad(op,[[wx+1,y,wz],[wx,y,wz+1],[wx,y+1,wz+1],[wx+1,y+1,wz]],uv,0.95);
      continue;
    }
    const m=b.translucent?tr:op;
    for(const f of FACES){
      const nid=getBlock(wx+f.dir[0],y+f.dir[1],wz+f.dir[2]);
      if(!faceVisible(id,nid)) continue;
      const verts=f.v.map(p=>[wx+p[0],y+p[1],wz+p[2]]);
      quad(m,verts,tileUV(b[f.tile]),f.shade);
    }
  }
  c.opaque=uploadMesh(op); c.trans=uploadMesh(tr);
}
function uploadMesh(m){
  if(!m.pos.length) return null;
  const mk=(arr,el)=>{ const buf=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,new (el===gl.ELEMENT_ARRAY_BUFFER?Uint32Array:Float32Array)(arr),gl.STATIC_DRAW); return buf; };
  return {pos:mk(m.pos),uv:mk(m.uv),shade:mk(m.shade),idx:mk(m.idx,gl.ELEMENT_ARRAY_BUFFER),count:m.idx.length};
}
function disposeMesh(m){ if(!m) return; [m.pos,m.uv,m.shade,m.idx].forEach(b=>gl.deleteBuffer(b)); }
function drawMesh(m,mode,mvp){
  if(!m) return;
  gl.useProgram(prog);
  gl.uniformMatrix4fv(gl.getUniformLocation(prog,"uMVP"),false,mvp);
  gl.uniform1i(gl.getUniformLocation(prog,"uTex"),0);
  gl.uniform1f(gl.getUniformLocation(prog,"uMode"),mode);
  gl.uniform3f(gl.getUniformLocation(prog,"uFogColor"),0.48,0.65,1.0);
  gl.uniform2f(gl.getUniformLocation(prog,"uFog"),RD*CH*0.55,RD*CH*0.95);
  const ap=gl.getAttribLocation(prog,"aPos"), au=gl.getAttribLocation(prog,"aUV"), as=gl.getAttribLocation(prog,"aShade");
  gl.bindBuffer(gl.ARRAY_BUFFER,m.pos); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,m.uv); gl.enableVertexAttribArray(au); gl.vertexAttribPointer(au,2,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,m.shade); gl.enableVertexAttribArray(as); gl.vertexAttribPointer(as,1,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.idx);
  gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0);
  gl.disableVertexAttribArray(ap); gl.disableVertexAttribArray(au); gl.disableVertexAttribArray(as);
}

// ============================ Gracz ============================
const player={ pos:[8.5,40,8.5], vel:[0,0,0], yaw:0.6, pitch:-0.15, onGround:false, fly:false };
const keys={};
let mode="menu"; // menu | play
let started=false;
const isTouch=("ontouchstart" in window);

function collides(px,py,pz){
  const x0=Math.floor(px-0.3), x1=Math.floor(px+0.3), y0=Math.floor(py), y1=Math.floor(py+1.8), z0=Math.floor(pz-0.3), z1=Math.floor(pz+0.3);
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++) if(isSolid(getBlock(x,y,z))) return true;
  return false;
}
function moveAxis(axis,amt){
  if(!amt) return;
  player.pos[axis]+=amt;
  const p=player.pos;
  // znajdz kolizje w AABB
  const x0=Math.floor(p[0]-0.3),x1=Math.floor(p[0]+0.3),y0=Math.floor(p[1]),y1=Math.floor(p[1]+1.8),z0=Math.floor(p[2]-0.3),z1=Math.floor(p[2]+0.3);
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++){
    if(!isSolid(getBlock(x,y,z))) continue;
    if(axis===0) p[0]= amt>0 ? x-0.3-0.001 : x+1+0.3+0.001;
    if(axis===2) p[2]= amt>0 ? z-0.3-0.001 : z+1+0.3+0.001;
    if(axis===1){ if(amt<0){ p[1]=y+1; player.onGround=true; } else p[1]=y-1.8-0.001; player.vel[1]=0; }
    if(axis!==1) player.vel[axis]=0;
    return;
  }
}
const joyVec={x:0,y:0};
let touchJump=false;
function updatePlayer(dt){
  const p=player, inWater=getBlock(Math.floor(p.pos[0]),Math.floor(p.pos[1]+0.4),Math.floor(p.pos[2]))===B.WATER;
  const fwd=(keys.KeyW?1:0)-(keys.KeyS?1:0)-joyVec.y;
  const strafe=(keys.KeyA?-1:0)+(keys.KeyD?1:0)+joyVec.x;
  const sin=Math.sin(p.yaw), cos=Math.cos(p.yaw);
  let mx=(-sin)*fwd + cos*strafe, mz=(-cos)*fwd + (-sin)*strafe;
  const len=Math.hypot(mx,mz); if(len>1){mx/=len;mz/=len;}
  const sprint=keys.ShiftLeft||keys.ShiftRight;
  const speed=p.fly?(sprint?20:11):(sprint?7:4.4);
  const accel=p.onGround||p.fly?14:3;
  p.vel[0]+= (mx*speed-p.vel[0])*Math.min(1,accel*dt);
  p.vel[2]+= (mz*speed-p.vel[2])*Math.min(1,accel*dt);
  if(p.fly){
    let vy=0; if(keys.Space||touchJump)vy=1; if(sprint)vy=-1;
    p.vel[1]+=(vy*speed*0.75-p.vel[1])*Math.min(1,10*dt);
  }else if(inWater){
    p.vel[1]-=10*dt; p.vel[1]*=0.9;
    if(keys.Space||touchJump) p.vel[1]=3.5;
    p.vel[1]=Math.max(p.vel[1],-3);
  }else{
    p.vel[1]-=28*dt; if(p.vel[1]<-55)p.vel[1]=-55;
    if((keys.Space||touchJump)&&p.onGround){ p.vel[1]=9.2; p.onGround=false; }
  }
  p.onGround=false;
  moveAxis(1,p.vel[1]*dt);
  moveAxis(0,p.vel[0]*dt);
  moveAxis(2,p.vel[2]*dt);
  if(p.pos[1]<2) respawn();
}
function respawn(){
  const h=groundHeight(Math.floor(player.pos[0]),Math.floor(player.pos[2]));
  player.pos=[Math.floor(player.pos[0])+0.5, Math.max(h+1,SEA+1)+0.1, Math.floor(player.pos[2])+0.5];
  player.vel=[0,0,0];
}
function spawnPlayer(){
  ensureChunkSync(Math.floor(8/CH),Math.floor(8/CH));
  const h=groundHeight(8,8);
  player.pos=[8.5,Math.max(h+1,SEA+1)+0.5,8.5]; player.vel=[0,0,0];
}

// raycast DDA (jak voxel traversal)
function raycast(maxDist){
  const p=player.pos, eye=[p[0],p[1]+1.62,p[2]];
  const dir=[-Math.sin(player.yaw)*Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw)*Math.cos(player.pitch)];
  let x=Math.floor(eye[0]),y=Math.floor(eye[1]),z=Math.floor(eye[2]);
  const step=[Math.sign(dir[0]),Math.sign(dir[1]),Math.sign(dir[2])];
  const tDelta=[Math.abs(1/(dir[0]||1e-9)),Math.abs(1/(dir[1]||1e-9)),Math.abs(1/(dir[2]||1e-9))];
  const bd=[ step[0]>0?(x+1-eye[0]):(eye[0]-x), step[1]>0?(y+1-eye[1]):(eye[1]-y), step[2]>0?(z+1-eye[2]):(eye[2]-z) ];
  let tMax=[bd[0]*tDelta[0],bd[1]*tDelta[1],bd[2]*tDelta[2]];
  let face=[0,0,0], t=0;
  for(let i=0;i<128;i++){
    const id=getBlock(x,y,z);
    if(id && id!==B.WATER) return {x,y,z,id,face,t};
    if(tMax[0]<tMax[1]&&tMax[0]<tMax[2]){ x+=step[0]; t=tMax[0]; tMax[0]+=tDelta[0]; face=[-step[0],0,0]; }
    else if(tMax[1]<tMax[2]){ y+=step[1]; t=tMax[1]; tMax[1]+=tDelta[1]; face=[0,-step[1],0]; }
    else { z+=step[2]; t=tMax[2]; tMax[2]+=tDelta[2]; face=[0,0,-step[2]]; }
    if(t>maxDist) break;
  }
  return null;
}

// ============================ Chunki / streaming ============================
function remeshNeighbors(cx,cz){
  [[1,0],[-1,0],[0,1],[0,-1]].forEach(d=>{ const n=chunks.get(ckey(cx+d[0],cz+d[1])); if(n) buildChunkMesh(n); });
}
function ensureChunkSync(cx,cz){
  const k=ckey(cx,cz);
  if(!chunks.has(k)){ const c=generateChunk(cx,cz); chunks.set(k,c); buildChunkMesh(c); remeshNeighbors(cx,cz); }
}
function streamChunks(centerX,centerZ){
  const ccx=Math.floor(centerX/CH), ccz=Math.floor(centerZ/CH);
  let built=0;
  const want=[];
  for(let dx=-RD;dx<=RD;dx++)for(let dz=-RD;dz<=RD;dz++) want.push([ccx+dx,ccz+dz,dx*dx+dz*dz]);
  want.sort((a,b)=>a[2]-b[2]);
  for(const [cx,cz] of want){
    if(!chunks.has(ckey(cx,cz)) && built<2){
      const c=generateChunk(cx,cz); chunks.set(ckey(cx,cz),c); buildChunkMesh(c); built++;
    }
  }
  for(const [k,c] of [...chunks.entries()]){
    if(Math.abs(c.cx-ccx)>RD+2||Math.abs(c.cz-ccz)>RD+2){ disposeMesh(c.opaque); disposeMesh(c.trans); chunks.delete(k); }
  }
}

// ============================ UI ============================
const $=id=>document.getElementById(id);
function tileStyle(t){ return `background-position:${t[0]/15*100}% ${t[1]/15*100}%`; }
function renderHotbar(){
  const hb=$("hotbar"); hb.innerHTML="";
  hotbar.forEach((id,i)=>{
    const d=document.createElement("div"); d.className="slot"+(i===selected?" sel":"");
    const b=BLOCKS[id];
    d.innerHTML=`<div class="tile" style="${tileStyle(b.side)}"></div><span class="num">${i+1}</span><span class="nm">${b.name}</span>`;
    d.onclick=()=>{selected=i;renderHotbar();};
    hb.appendChild(d);
  });
  saveGame();
}
function renderPalette(){
  const pal=$("palette"); pal.innerHTML="";
  PALETTE.forEach(id=>{
    const b=BLOCKS[id], d=document.createElement("div"); d.className="pal";
    d.innerHTML=`<div class="tile" style="${tileStyle(b.side)}"></div><span class="tip">${b.name}</span>`;
    d.onclick=()=>{ hotbar[selected]=id; renderHotbar(); };
    pal.appendChild(d);
  });
}

// ============================ Wejscie ============================
document.addEventListener("keydown",e=>{
  keys[e.code]=true;
  if(mode!=="play") return;
  if(e.code.startsWith("Digit")){ const n=+e.code.slice(5); if(n>=1&&n<=9){selected=n-1;renderHotbar();} }
  if(e.code==="KeyF"){ player.fly=!player.fly; player.vel=[0,0,0]; }
  if(e.code==="Space") e.preventDefault();
});
document.addEventListener("keyup",e=>keys[e.code]=false);
document.addEventListener("wheel",e=>{
  if(mode!=="play")return;
  selected=(selected+(e.deltaY>0?1:-1)+9)%9; renderHotbar();
},{passive:true});
document.addEventListener("mousemove",e=>{
  if(mode!=="play"||document.pointerLockElement!==canvas) return;
  player.yaw-=e.movementX*0.0022;
  player.pitch-=e.movementY*0.0022;
  player.pitch=Math.max(-1.55,Math.min(1.55,player.pitch));
});
document.addEventListener("contextmenu",e=>e.preventDefault());
let mouseDown={};
canvas.addEventListener("mousedown",e=>{
  if(mode!=="play")return;
  if(!isTouch&&document.pointerLockElement!==canvas){ canvas.requestPointerLock(); return; }
  mouseDown[e.button]=true; applyMouse(e.button);
});
document.addEventListener("mouseup",e=>mouseDown[e.button]=false);
let actionTimer=0;
function applyMouse(btn){
  const hit=raycast(6); if(!hit) return;
  if(btn===0){
    if(hit.id===B.BEDROCK) return;
    setBlock(hit.x,hit.y,hit.z,B.AIR);
    // trawa pod kwiatem itp: prosty fallback - kwiaty znikaja przy braku podpory przy okazji kopania
  }else if(btn===2){
    const nx=hit.x+hit.face[0], ny=hit.y+hit.face[1], nz=hit.z+hit.face[2];
    if(ny<0||ny>=H) return;
    if(getBlock(nx,ny,nz)!==B.AIR && getBlock(nx,ny,nz)!==B.WATER) return;
    // nie stawiaj w graczu
    const p=player.pos;
    if(nx+1>p[0]-0.3&&nx<p[0]+0.3&&nz+1>p[2]-0.3&&nz<p[2]+0.3&&ny+1>p[1]&&ny<p[1]+1.8) return;
    const id=hotbar[selected];
    if(BLOCKS[id].cross){ // kwiat tylko na ziemi
      const below=getBlock(nx,ny-1,nz);
      if(!below||below===B.WATER) return;
    }
    setBlock(nx,ny,nz,id);
  }
  actionTimer=0.22;
}
canvas.addEventListener("click",()=>{
  if(mode==="play"&&!isTouch&&document.pointerLockElement!==canvas) canvas.requestPointerLock();
});
document.addEventListener("pointerlockchange",()=>{
  if(mode==="play"&&document.pointerLockElement!==canvas&&!isTouch){
    $("menu").classList.remove("hidden"); $("hud").classList.add("hidden"); mode="menu";
  }
});

// --- Dotyk ---
if(isTouch){
  let joyId=null, lookId=null, lastLX=0,lastLY=0;
  const joy=$("joy"), knob=$("joyKnob");
  joy.addEventListener("touchstart",e=>{joyId=e.changedTouches[0].identifier;},{passive:true});
  canvas.addEventListener("touchstart",e=>{
    for(const t of e.changedTouches){ if(t.clientX>window.innerWidth/2){ lookId=t.identifier; lastLX=t.clientX; lastLY=t.clientY; } }
  },{passive:true});
  document.addEventListener("touchmove",e=>{
    for(const t of e.changedTouches){
      if(t.identifier===joyId){
        const r=joy.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height/2;
        let dx=(t.clientX-cx)/40, dy=(t.clientY-cy)/40;
        const l=Math.hypot(dx,dy); if(l>1){dx/=l;dy/=l;}
        joyVec.x=dx; joyVec.y=dy;
        knob.style.transform=`translate(calc(-50% + ${dx*32}px), calc(-50% + ${dy*32}px))`;
      }else if(t.identifier===lookId){
        player.yaw-=(t.clientX-lastLX)*0.005; player.pitch-=(t.clientY-lastLY)*0.005;
        player.pitch=Math.max(-1.55,Math.min(1.55,player.pitch));
        lastLX=t.clientX; lastLY=t.clientY;
      }
    }
    if(mode==="play") e.preventDefault();
  },{passive:false});
  document.addEventListener("touchend",e=>{
    for(const t of e.changedTouches){
      if(t.identifier===joyId){ joyId=null; joyVec.x=joyVec.y=0; knob.style.transform="translate(-50%,-50%)"; }
      if(t.identifier===lookId) lookId=null;
    }
  });
  document.querySelectorAll("#touchBtns button").forEach(b=>{
    b.addEventListener("touchstart",e=>{ e.preventDefault();
      const a=b.dataset.act;
      if(a==="jump") touchJump=true;
      if(a==="break"){ mouseDown[0]=true; applyMouse(0); }
      if(a==="place"){ mouseDown[2]=true; applyMouse(2); }
    },{passive:false});
    b.addEventListener("touchend",()=>{ const a=b.dataset.act; if(a==="jump")touchJump=false; if(a==="break")mouseDown[0]=false; if(a==="place")mouseDown[2]=false; });
  });
}

// ============================ Start / menu ============================
function newWorld(seed){
  clearWorld();
  seedStr=String(seed); seedNum=hashStr(seedStr);
  $("seedInput").value=seedStr;
  $("loading").classList.remove("hidden");
  ensureChunkSync(0,0); spawnPlayer();
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++) ensureChunkSync(dx,dz);
  $("loading").classList.add("hidden");
  started=true; saveGame();
}
function startPlay(fromContinue){
  const desired=$("seedInput").value.trim();
  if(fromContinue||!started||desired===seedStr){ /* kontynuuj obecny */ }
  else if(desired){ newWorld(desired); }
  if(!started) newWorld(desired||"1337");
  $("menu").classList.add("hidden"); $("hud").classList.remove("hidden");
  if(isTouch) $("touchUI").classList.remove("hidden");
  mode="play";
  if(!isTouch) canvas.requestPointerLock();
}
$("btnPlay").onclick=()=>startPlay(false);
$("btnContinue").onclick=()=>startPlay(true);
$("btnNew").onclick=()=>{ const s=String(Math.floor(Math.random()*900000000)+1); $("seedInput").value=s; newWorld(s); startPlay(true); };
$("seedInput").addEventListener("change",e=>{ const v=e.target.value.trim(); if(v&&v!==seedStr){ newWorld(v); } });

// init ze zapisem
(function init(){
  const s=loadGame();
  if(s){ seedStr=s.seed; seedNum=hashStr(seedStr); edits=s.edits||{};
    if(Array.isArray(s.hotbar)&&s.hotbar.length===9) hotbar=s.hotbar;
    if(typeof s.selected==="number") selected=Math.max(0,Math.min(8,s.selected));
    $("seedInput").value=seedStr; $("btnContinue").classList.remove("hidden");
  }
  ensureChunkSync(0,0);
  renderHotbar(); renderPalette();
  resize();
})();

function resize(){
  const dpr=Math.min(window.devicePixelRatio||1,2);
  canvas.width=Math.floor(innerWidth*dpr); canvas.height=Math.floor(innerHeight*dpr);
  gl.viewport(0,0,canvas.width,canvas.height);
}
addEventListener("resize",resize);

// ============================ Petla gry ============================
let lastT=performance.now(), menuAngle=0, fpsAcc=0, fpsN=0, fpsShown=0, debugTimer=0;
function frame(now){
  requestAnimationFrame(frame);
  let dt=(now-lastT)/1000; lastT=now;
  if(dt>0.05)dt=0.05; if(dt<=0)dt=0.001;

  let eye, center;
  if(mode==="play"){
    updatePlayer(dt);
    // ciagle kopanie/stawianie przy przytrzymanym przycisku
    actionTimer-=dt;
    if(actionTimer<=0&&(mouseDown[0]||mouseDown[2])) applyMouse(mouseDown[0]?0:2);
    const p=player.pos;
    eye=[p[0],p[1]+1.62,p[2]];
    center=[eye[0]-Math.sin(p.yaw)*Math.cos(p.pitch), eye[1]+Math.sin(p.pitch), eye[2]-Math.cos(p.yaw)*Math.cos(p.pitch)];
    streamChunks(p[0],p[2]);
  }else{
    menuAngle+=dt*0.07;
    eye=[Math.sin(menuAngle)*30, SEA+22, Math.cos(menuAngle)*30];
    center=[0.5,SEA+2,0.5];
    streamChunks(0,0);
  }

  const proj=perspective(75*Math.PI/180, canvas.width/canvas.height, 0.08, 1000);
  const view=lookAt(eye,center,[0,1,0]);
  const mvp=matMul(proj,view);

  gl.clearColor(0.48,0.65,1.0,1);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  if(texReady){
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,tex);
    const sorted=[...chunks.values()].sort((a,b)=>{
      const da=(a.cx*CH-eye[0])**2+(a.cz*CH-eye[2])**2, db=(b.cx*CH-eye[0])**2+(b.cz*CH-eye[2])**2; return db-da;
    });
    for(const c of sorted) if(c.opaque) drawMesh(c.opaque,0,mvp);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for(const c of sorted) if(c.trans) drawMesh(c.trans,1,mvp);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  // podswietlenie wybranego bloku
  if(mode==="play"){
    const hit=raycast(6);
    $("targetName").textContent=hit?BLOCKS[hit.id].name:"";
    if(hit&&texReady){
      const verts=[];
      const x=hit.x,y=hit.y,z=hit.z, e=0.002;
      const c=[[[x-e,y-e,z-e],[x+1+e,y-e,z-e]],[[x+1+e,y-e,z-e],[x+1+e,y-e,z+1+e]],[[x+1+e,y-e,z+1+e],[x-e,y-e,z+1+e]],[[x-e,y-e,z+1+e],[x-e,y-e,z-e]],
               [[x-e,y+1+e,z-e],[x+1+e,y+1+e,z-e]],[[x+1+e,y+1+e,z-e],[x+1+e,y+1+e,z+1+e]],[[x+1+e,y+1+e,z+1+e],[x-e,y+1+e,z+1+e]],[[x-e,y+1+e,z+1+e],[x-e,y+1+e,z-e]],
               [[x-e,y-e,z-e],[x-e,y+1+e,z-e]],[[x+1+e,y-e,z-e],[x+1+e,y+1+e,z-e]],[[x+1+e,y-e,z+1+e],[x+1+e,y+1+e,z+1+e]],[[x-e,y-e,z+1+e],[x-e,y+1+e,z+1+e]]];
      c.forEach(seg=>verts.push(...seg[0],...seg[1]));
      const buf=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.DYNAMIC_DRAW);
      gl.useProgram(lineProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(lineProg,"uMVP"),false,mvp);
      gl.uniform4f(gl.getUniformLocation(lineProg,"uColor"),0,0,0,0.85);
      const ap=gl.getAttribLocation(lineProg,"aPos");
      gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap,3,gl.FLOAT,false,0,0);
      gl.disable(gl.CULL_FACE);
      gl.drawArrays(gl.LINES,0,verts.length/3);
      gl.enable(gl.CULL_FACE);
      gl.disableVertexAttribArray(ap); gl.deleteBuffer(buf);
    }
  }

  // debug / FPS
  fpsAcc+=1/Math.max(dt,0.001); fpsN++; debugTimer-=dt;
  if(debugTimer<=0){ debugTimer=0.25; fpsShown=Math.round(fpsAcc/Math.max(1,fpsN)); fpsAcc=0; fpsN=0;
    const p=player.pos;
    $("debug").textContent=`Minecraft LCE Web (WebGL)\nFPS: ${fpsShown}  Seed: ${seedStr}\nXYZ: ${p[0].toFixed(1)} / ${p[1].toFixed(1)} / ${p[2].toFixed(1)}\nTryb: ${player.fly?"latanie":"chodzenie"}  Chunki: ${chunks.size}`;
  }
}
requestAnimationFrame(frame);
