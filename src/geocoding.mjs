export const YORK_GEOCODER_URL='https://ww3.yorkmaps.ca/arcgis/rest/services/YorkLocators_Pro/YorkRegionAddressesPlus_WGS84/GeocodeServer/findAddressCandidates';
export const NOMINATIM_URL='https://nominatim.openstreetmap.org/search';

const finitePoint=(lat,lng)=>Number.isFinite(Number(lat))&&Number.isFinite(Number(lng))&&Number(lat)>=-90&&Number(lat)<=90&&Number(lng)>=-180&&Number(lng)<=180;
export const hasStreetNumber=query=>/^\s*\d+[A-Za-z-]?\b/.test(String(query));

function yorkCandidate(value,index){
  const lat=Number(value?.location?.y),lng=Number(value?.location?.x),attributes=value?.attributes||{},score=Number(value?.score)||0;
  if(!finitePoint(lat,lng))return null;
  const type=String(attributes.Addr_type||''),number=String(attributes.AddNum||'').trim();
  const exact=score>=90&&Boolean(number)&&['PointAddress','Subaddress','StreetAddress'].includes(type);
  return {id:`york-${index}`,label:String(value.address||attributes.LongLabel||attributes.Match_addr||'York Region result'),lat,lng,source:'York Region',confidence:exact?'exact':'approximate',score,boundary:null};
}

function osmBoundary(value){
  const geometry=value?.geojson;if(!geometry||!['Polygon','MultiPolygon'].includes(geometry.type))return null;
  return geometry;
}

function osmCandidate(value,index){
  const lat=Number(value?.lat),lng=Number(value?.lon),address=value?.address||{};
  if(!finitePoint(lat,lng))return null;
  const exact=Boolean(address.house_number)&&['house','building','residential','commercial','industrial'].includes(String(value.addresstype||value.type||''));
  return {id:`osm-${index}`,label:String(value.display_name||'OpenStreetMap result'),lat,lng,source:'OpenStreetMap',confidence:exact?'exact':'approximate',score:(Number(value.importance)||0)*100,boundary:osmBoundary(value)};
}

async function jsonRequest(fetchImpl,url,signal){
  const response=await fetchImpl(url,{signal,credentials:'omit',headers:{Accept:'application/json','Accept-Language':'en'}});
  if(!response.ok)throw new Error(`Address service returned HTTP ${response.status}.`);
  return response.json();
}

function closeEnough(a,b){return Math.abs(a.lat-b.lat)<.00004&&Math.abs(a.lng-b.lng)<.00004;}
export async function searchProjectAddress(query,{fetchImpl=globalThis.fetch,signal}={}){
  const text=String(query).trim();if(text.length<3)throw new Error('Enter a complete property address.');
  const york=new URL(YORK_GEOCODER_URL);york.search=new URLSearchParams({SingleLine:text,f:'json',outFields:'*',outSR:'4326',maxLocations:'5'}).toString();
  const osm=new URL(NOMINATIM_URL);osm.search=new URLSearchParams({format:'jsonv2',polygon_geojson:'1',addressdetails:'1',countrycodes:'ca',dedupe:'1',limit:'5',q:text}).toString();
  const [yr,nom]=await Promise.allSettled([jsonRequest(fetchImpl,york.href,signal),jsonRequest(fetchImpl,osm.href,signal)]);
  signal?.throwIfAborted?.();
  const candidates=[];
  if(yr.status==='fulfilled')for(const [index,value] of (yr.value?.candidates||[]).entries()){const item=yorkCandidate(value,index);if(item)candidates.push(item);}
  if(nom.status==='fulfilled')for(const [index,value] of (Array.isArray(nom.value)?nom.value:[]).entries()){const item=osmCandidate(value,index);if(item)candidates.push(item);}
  const ranked=candidates.sort((a,b)=>(b.confidence==='exact')-(a.confidence==='exact')||b.score-a.score||a.source.localeCompare(b.source));
  const unique=[];for(const item of ranked)if(!unique.some(existing=>closeEnough(existing,item)))unique.push(item);
  if(!unique.length){const reason=[yr,nom].find(result=>result.status==='rejected')?.reason;if(yr.status==='rejected'&&nom.status==='rejected')throw new Error(reason?.message||'Address services are unavailable.');throw new Error('Address not found. Add the street number, municipality and province, or use Set SITE.');}
  return unique.slice(0,6);
}
