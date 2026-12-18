import test from 'node:test';
import assert from 'node:assert/strict';
import {hasStreetNumber,searchProjectAddress} from '../src/address-search.mjs';

const response=value=>({ok:true,async json(){return value;}});
test('address search prefers an exact York Region civic address over approximate results',async()=>{
  const fetchImpl=async url=>String(url).includes('YorkRegionAddressesPlus')?response({candidates:[{address:'100 Test Road, Vaughan',location:{x:-79.5,y:43.8},score:98,attributes:{Addr_type:'PointAddress',AddNum:'100'}}]}):response([{display_name:'Test Road, Vaughan, Ontario',lat:'43.801',lon:'-79.501',importance:.7,address:{road:'Test Road'},addresstype:'road'}]);
  const matches=await searchProjectAddress('100 Test Road, Vaughan, ON',{fetchImpl});
  assert.equal(matches[0].source,'York Region');assert.equal(matches[0].confidence,'exact');assert.equal(matches[0].lat,43.8);
});

test('address search keeps an approximate result selectable when one service fails',async()=>{
  const fetchImpl=async url=>{if(String(url).includes('YorkRegionAddressesPlus'))throw Error('offline');return response([{display_name:'10 Main Street, Ottawa, Ontario',lat:'45.4',lon:'-75.7',importance:.8,address:{house_number:'10'},addresstype:'house'}]);};
  const matches=await searchProjectAddress('10 Main Street, Ottawa, ON',{fetchImpl});
  assert.equal(matches.length,1);assert.equal(matches[0].source,'OpenStreetMap');assert.equal(matches[0].confidence,'exact');
  assert.equal(hasStreetNumber('10 Main Street'),true);assert.equal(hasStreetNumber('Main Street'),false);
});
