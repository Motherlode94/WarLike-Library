import {digestHex,pngDimensions} from './store-bundle.js';
// Match the existing Engine sprite grid; compose actual decoded PNGs, not previews.
export function planSpriteAtlas(asset){
 const files=asset.animationFiles;
 if(!Array.isArray(files)||!files.length)return null;
 if(files.length>1024||new Set(files.map(f=>f.url)).size!==files.length)throw Error('Dépendances d’animation invalides.');
 const width=files[0].width,height=files[0].height;
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||files.some(f=>f.width!==width||f.height!==height))throw Error('Toutes les frames doivent partager le même cadrage.');
 const candidates=[];
 for(let columns=1;columns<=files.length;columns++){
  const rows=Math.ceil(files.length/columns),w=columns*width,h=rows*height;
  if(w<=4096&&h<=4096&&columns*rows<=1024)candidates.push({columns,rows,w,h});
 }
 candidates.sort((a,b)=>Math.max(a.w,a.h)-Math.max(b.w,b.h)||a.w*a.h-b.w*b.h||a.columns-b.columns);
 const grid=candidates[0];if(!grid)throw Error('Planche trop grande (4096 px / 1024 cellules).');
 const entries=Object.entries(asset.sourceFrames||{}),index=new Map(files.map((f,i)=>[f.url,i]));
 if(!entries.length||entries.length>64)throw Error('Nombre de clips incompatible.');
 const meta=asset.storeMetadata||{};
 const clips=entries.map(([name,urls])=>{
  const fps=meta.clipFps?.[name]??(meta.clipDurations?.[name]>0?(Math.max(1,urls.length-1)/meta.clipDurations[name]):8);
  if(!name.trim()||name.length>60||!Array.isArray(urls)||!urls.length||urls.length>256||urls.some(url=>!index.has(url))||!Number.isFinite(fps)||fps<.1||fps>120)throw Error('Clip incompatible : '+name);
  return {name,fps,loop:true,sequence:urls.map(url=>index.get(url))};
 });
 return {files,width,height,grid,descriptor:{version:1,columns:grid.columns,rows:grid.rows,activeClip:clips.find(c=>c.name.toLowerCase()==='idle')?.name||clips[0].name,clips,pivot:meta.pivot??null,pixelsPerMeter:meta.pixelsPerMeter??null}};
}
export async function makeSpriteAtlas(asset,{createCanvas=()=>document.createElement('canvas'),decode=blob=>createImageBitmap(blob)}={}){
 const plan=planSpriteAtlas(asset);if(!plan)return null;
 const canvas=createCanvas();canvas.width=plan.grid.w;canvas.height=plan.grid.h;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas 2D indisponible.');
 ctx.imageSmoothingEnabled=false;
 for(const [i,f] of plan.files.entries()){
  if(!(f.blob instanceof Blob))throw Error('Frame locale absente.');
  const raw=new Uint8Array(await f.blob.arrayBuffer());
  if(raw.length!==f.byteLength||await digestHex(raw)!==f.sha256)throw Error('Frame locale modifiée.');
  const [w,h]=pngDimensions(raw);if(w!==plan.width||h!==plan.height)throw Error('Dimensions de frame incohérentes.');
  const image=await decode(f.blob);
  try{if(image.width!==w||image.height!==h)throw Error('Décodage de frame incohérent.');ctx.drawImage(image,(i%plan.grid.columns)*w,Math.floor(i/plan.grid.columns)*h)}
  finally{image.close?.()}
 }
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Encodage PNG impossible.')),'image/png'));
 if(blob.size>1024*1024)throw Error('Planche supérieure à 1 Mio : réduire le nombre ou la résolution des frames.');
 return {bytes:new Uint8Array(await blob.arrayBuffer()),descriptor:plan.descriptor};
}
