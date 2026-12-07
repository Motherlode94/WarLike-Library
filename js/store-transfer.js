import {inspectImportedBytes} from './import-validation.js';
import {MAX_FILE} from './core.js';
import {BUNDLE_MAX_BYTES,BUNDLE_MAX_FRAMES,bundleMetadata,bundleFingerprintInput,digestHex,pngDimensions} from './store-bundle.js';
export const STORE_ORIGIN='https://warlike-asset-stores.pages.dev';
export function validStoreMessage(event,{opener,channel}){return !!opener&&event.source===opener&&event.origin===STORE_ORIGIN&&event.data?.channel===channel&&/^[a-f0-9]{40}$/.test(channel||'');}
const text=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max?v.trim():null;
export async function parseStoreAsset(pack,{digest=bytes=>crypto.subtle.digest('SHA-256',bytes),now=()=>new Date().toISOString()}={}){
 if(pack?.schema!=='warlike.store.asset.v1'||pack.version!==1||!pack.asset||!pack.binary)throw Error('Paquet Store non reconnu.');
 const a=pack.asset,b=pack.binary,name=text(a.name,160),filename=text(a.filename,180);
 if(!name||!filename||!/^[a-zA-Z0-9_. -]+\.(glb|png|webp|jpg|jpeg|ogg|wav)$/i.test(filename)||typeof a.id!=='string'||!a.id||a.id.length>180)throw Error('Métadonnées de ressource invalides.');
 const provider=new URL(a.providerUrl);if(provider.origin!==STORE_ORIGIN||!provider.pathname.startsWith('/assets/free/'))throw Error('Fournisseur non autorisé.');
 if(b.encoding!=='base64'||typeof b.data!=='string'||b.data.length>MAX_FILE*1.34||!Number.isSafeInteger(b.byteLength)||b.byteLength<1||b.byteLength>25*1024*1024||!/^[a-f0-9]{64}$/.test(b.sha256||''))throw Error('Contenu binaire invalide.');
 let bytes;try{const raw=atob(b.data);bytes=Uint8Array.from(raw,c=>c.charCodeAt(0))}catch{throw Error('Contenu binaire illisible.')}
 if(bytes.byteLength!==b.byteLength)throw Error('Taille binaire incohérente.');
 const actual=Array.from(new Uint8Array(await digest(bytes)),n=>n.toString(16).padStart(2,'0')).join('');if(actual!==b.sha256)throw Error('Empreinte SHA-256 incorrecte.');
 const info=inspectImportedBytes(filename,bytes.buffer),type=filename.split('.').at(-1).toLowerCase();
 const mime={glb:'model/gltf-binary',png:'image/png',webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',ogg:'audio/ogg',wav:'audio/wav'}[type];
 const record={id:'store-'+actual,name,filename,kind:info.kind,collection:text(a.collection,80)||'Store',tags:['Store',String(a.pack||'').slice(0,80)].filter(Boolean),author:text(a.author,100)||'Auteur non précisé',license:text(a.license,100)||'Licence non précisée',sourceUrl:typeof a.sourceUrl==='string'&&a.sourceUrl.startsWith('https://')?a.sourceUrl:null,thumbnail:(()=>{try{const u=new URL(a.thumbnail);return u.origin===STORE_ORIGIN&&u.pathname.startsWith('/assets/free/')?u.href:undefined}catch{return undefined}})(),providerUrl:provider.href,storeAssetId:a.id,blob:new Blob([bytes],{type:mime}),size:bytes.length,sha256:actual,addedAt:now(),width:Number(a.width)||0,height:Number(a.height)||0,sourceFrames:a.frames&&typeof a.frames==='object'?structuredClone(a.frames):null,...info};
 if(pack.bundle!=null)await attachBundle(record,pack.bundle,a,digest);
 return record;
}
function storeFrameURL(value){
 if(typeof value!=='string'||value.length>2048)throw Error('Référence de frame invalide.');
 const u=new URL(value);if(u.origin!==STORE_ORIGIN||u.username||u.password||!u.pathname.startsWith('/assets/free/')||/%2f|%5c|%2e/i.test(u.pathname)||!u.pathname.toLowerCase().endsWith('.png'))throw Error('Référence de frame interdite.');
 return u.href;
}
async function attachBundle(record,bundle,a,digest){
 if(bundle.version!==1||!Array.isArray(bundle.frames)||bundle.frames.length>BUNDLE_MAX_FRAMES||!/^[a-f0-9]{64}$/.test(bundle.sha256||''))throw Error('Bundle Store invalide.');
 const metadata=bundleMetadata(bundle.metadata||{}),clips=a.frames||{},entries=Object.entries(clips);
 if(entries.length>128)throw Error('Trop de clips.');
 const refs=new Set();let references=0;
 for(const [name,paths] of entries){
  if(!name||name.length>100||!Array.isArray(paths))throw Error('Clip invalide.');
  references+=paths.length;if(references>4096)throw Error('Trop de références.');
  for(const p of paths)refs.add(storeFrameURL(p));
 }
 if(refs.size!==bundle.frames.length||refs.size&&record.kind!=='image')throw Error('Frames manquantes ou surnuméraires.');
 let total=record.blob.size;const seen=new Set(),files=[];
 for(const f of bundle.frames){
  const url=storeFrameURL(f.url);
  if(!refs.has(url)||seen.has(url)||f.encoding!=='base64'||!Number.isSafeInteger(f.byteLength)||f.byteLength<1||typeof f.data!=='string'||f.data.length>Math.ceil(f.byteLength/3)*4||!/^[a-f0-9]{64}$/.test(f.sha256||''))throw Error('Frame invalide.');
  total+=f.byteLength;if(total>BUNDLE_MAX_BYTES)throw Error('Bundle supérieur à 25 Mo.');
  const bytes=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0));
  if(bytes.length!==f.byteLength||await digestHex(bytes,digest)!==f.sha256)throw Error('Empreinte SHA-256 de frame incorrecte.');
  const [width,height]=pngDimensions(bytes);seen.add(url);
  files.push({url,byteLength:bytes.length,sha256:f.sha256,width,height,blob:new Blob([bytes],{type:'image/png'})});
 }
 if(await digestHex(bundleFingerprintInput(metadata,files),digest)!==bundle.sha256)throw Error('Empreinte du bundle incorrecte.');
 if(metadata.materialSlots){
  if(record.kind!=='model')throw Error('Matériaux sans GLB.');
  const buffer=await record.blob.arrayBuffer(),n=new DataView(buffer).getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,n)));
  for(const slot of metadata.materialSlots){const m=doc.materials?.[slot.index],p=m?.pbrMetallicRoughness||{};if(!m||m.name!==slot.name||JSON.stringify(p.baseColorFactor||[1,1,1,1])!==JSON.stringify(slot.baseColorFactor)||(p.roughnessFactor??1)!==slot.roughnessFactor||(p.metallicFactor??1)!==slot.metallicFactor)throw Error('Slot différent du GLB.')}
 }
 record.storeMetadata=metadata;record.animationFiles=files;record.bundleSha256=bundle.sha256;record.bundleBytes=total;
 // Distinct clips can have the same cover. Keep the identity of the complete bundle.
 if(files.length)record.id='store-'+await digestHex(new TextEncoder().encode(JSON.stringify([record.storeAssetId,record.sha256,bundle.sha256])),digest);
}
export function planStoreImport(record,existing){
 if(record.bundleSha256){
  const exact=existing.find(x=>!x.deleted&&x.sha256===record.sha256&&x.storeAssetId===record.storeAssetId&&x.bundleSha256===record.bundleSha256);
  if(exact)return {record:exact,added:false};
  const legacy=existing.find(x=>!x.deleted&&x.sha256===record.sha256&&x.storeAssetId===record.storeAssetId&&!x.bundleSha256);
  if(legacy)return {record:{...legacy,storeMetadata:record.storeMetadata,sourceFrames:record.sourceFrames,animationFiles:record.animationFiles,bundleSha256:record.bundleSha256,bundleBytes:record.bundleBytes},added:false,updated:true};
  const sameId=existing.find(x=>!x.deleted&&x.id===record.id);
  if(sameId)return {record:{...sameId,storeMetadata:record.storeMetadata,sourceFrames:record.sourceFrames,animationFiles:record.animationFiles,bundleSha256:record.bundleSha256,bundleBytes:record.bundleBytes},added:false,updated:true};
  return {record,added:true};
 }
 const match=existing.find(x=>!x.deleted&&x.sha256===record.sha256);return match?{record:match,added:false}:{record,added:true};
}
