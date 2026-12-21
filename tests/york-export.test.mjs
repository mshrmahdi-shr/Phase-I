import test from 'node:test';
import assert from 'node:assert/strict';
import {yorkExportRequest,yorkImageCrop} from '../src/imagery/york-export.mjs';
import {yorkArchiveYears} from '../src/imagery/york.mjs';

test('York export requests projected bounds from the matching trusted year service',()=>{
  const item=yorkArchiveYears()[0],bounds={west:-79.52,east:-79.51,south:43.8,north:43.81};
  const {url,extent}=yorkExportRequest(item,bounds);
  assert.match(url,/YR_Imagery1954\/MapServer\/export/);
  assert.equal(new URL(url).searchParams.get('bbox'),extent.join(','));
  assert.throws(()=>yorkExportRequest({...item,url:'https://example.com'},bounds));
});
test('York image crop accounts for server padding and rejects missing coverage',()=>{
  assert.deepEqual(yorkImageCrop([1,1,9,9],{xmin:0,ymin:0,xmax:10,ymax:10},100,100),[10,10,80,80]);
  assert.throws(()=>yorkImageCrop([-1,1,9,9],{xmin:0,ymin:0,xmax:10,ymax:10},100,100),/cover/);
});
