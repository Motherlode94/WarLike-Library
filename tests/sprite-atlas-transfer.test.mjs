import test from 'node:test';
import assert from 'node:assert/strict';
import {planSpriteAtlas,makeSpriteAtlas} from '../js/sprite-atlas-transfer.js';
import {digestHex} from '../js/store-bundle.js';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
async function asset(){
 const sha256=await digestHex(png),files=['a','b'].map(url=>({url,width:1,height:1,byteLength:png.length,sha256,blob:new Blob([png],{type:'image/png'})}));
 return {animationFiles:files,sourceFrames:{idle:['a','b','a'],walk:['b','a']},storeMetadata:{pivot:{x:0,y:1},pixelsPerMeter:64,clipFps:{idle:4,walk:8}}};
}
test('atlas plan maps unique frames to real native clip sequences and preserves pivot',async()=>{
 const a=await asset(),p=planSpriteAtlas(a);
 assert.deepEqual(p.descriptor.clips.map(c=>c.sequence),[[0,1,0],[1,0]]);assert.equal(p.descriptor.clips[1].fps,8);assert.equal(p.grid.columns*p.grid.rows,2);assert.deepEqual(p.descriptor.pivot,a.storeMetadata.pivot);
 assert.equal(planSpriteAtlas({}),null);
 a.sourceFrames.walk.push('missing');assert.throws(()=>planSpriteAtlas(a),/Clip incompatible/);
});
test('atlas composer decodes and draws every verified local frame exactly once',async()=>{
 const a=await asset(),calls=[],canvas={getContext:()=>({drawImage:(...args)=>calls.push(args)}),toBlob:cb=>cb(new Blob([png],{type:'image/png'}))};
 let closed=0;const opts={createCanvas:()=>canvas,decode:async()=>({width:1,height:1,close(){closed++}})};
 const r=await makeSpriteAtlas(a,opts);assert.equal(calls.length,2);assert.equal(closed,2);assert.equal(canvas.width*canvas.height,2);assert.equal(r.descriptor.activeClip,'idle');
 a.animationFiles[0].sha256='0'.repeat(64);await assert.rejects(makeSpriteAtlas(a,opts),/modifiée/);
});
