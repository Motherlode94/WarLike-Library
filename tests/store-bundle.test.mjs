import test from 'node:test';
import assert from 'node:assert/strict';
import {parseStoreAsset,planStoreImport,STORE_ORIGIN} from '../js/store-transfer.js';
import {bundleFingerprintInput,digestHex} from '../js/store-bundle.js';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
const url=STORE_ORIGIN+'/assets/free/test/frame.png';
async function packet(){
 const binary={encoding:'base64',data:png.toString('base64'),byteLength:png.length,sha256:await digestHex(png)};
 const metadata={pivot:{x:0,y:1},pixelsPerMeter:64,projection:'iso',clipFps:{walk:8},clipDurations:{walk:1}};
 const frames=[{url,...binary}];const bundle={version:1,metadata,frames,sha256:await digestHex(bundleFingerprintInput(metadata,frames))};
 return {schema:'warlike.store.asset.v1',version:1,asset:{id:'animated-a',name:'Animated',filename:'frame.png',providerUrl:url,frames:{walk:[url,url]},width:1,height:1},binary,bundle};
}
test('offline frame bytes and metadata survive receiver, local upgrade and duplicate import',async()=>{
 const p=await packet(),r=await parseStoreAsset(p);
 assert.deepEqual(r.storeMetadata,p.bundle.metadata);assert.equal(r.animationFiles.length,1);assert.deepEqual(Buffer.from(await r.animationFiles[0].blob.arrayBuffer()),png);
 assert.equal(r.sourceFrames.walk.length,2);assert.equal(r.bundleSha256,p.bundle.sha256);
 const legacy=await parseStoreAsset({...p,bundle:undefined}),edited={...legacy,name:'Edited',favorite:true};
 const upgrade=planStoreImport(r,[edited]);assert.equal(upgrade.updated,true);assert.equal(upgrade.record.id,edited.id);assert.equal(upgrade.record.name,'Edited');assert.equal(upgrade.record.favorite,true);
 assert.equal(planStoreImport(r,[upgrade.record]).record,upgrade.record);
 const other=await parseStoreAsset({...p,asset:{...p.asset,id:'animated-b'}});assert.notEqual(other.id,r.id);assert.equal(planStoreImport(other,[r]).added,true);
});
test('tampered, missing or foreign dependencies fail before storage',async()=>{
 const p=await packet();p.bundle.frames[0].sha256='0'.repeat(64);await assert.rejects(parseStoreAsset(p),/SHA/);
 const q=await packet();q.bundle.frames=[];await assert.rejects(parseStoreAsset(q),/manquantes/);
 const z=await packet();z.asset.frames.walk=['https://bad.invalid/x.png'];await assert.rejects(parseStoreAsset(z),/interdite/);
 const f=await packet();f.bundle.metadata.pivot.x=20;await assert.rejects(parseStoreAsset(f),/Empreinte du bundle/);
});
