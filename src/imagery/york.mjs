export const YORK_WMS_URL='https://ww3.yorkmaps.ca/arcgis/services/WMS/YorkRegion_OrthoImages_WMS/MapServer/WMSServer';
export const YORK_TERMS_URL='https://www.york.ca/york-region/privacy-and-disclaimer/website-terms-use';
const YORK_BOUNDS={west:-79.9,south:43.7,east:-79.0,north:44.5};
export const YORK_ARCHIVE_YEARS=Object.freeze([1954,1970,1978,1988,1995,1999,2002,2005,2006,2007,2009,2011,2012,2013,2014,2015,2016,2017,2018,2019,2020,2021,2022,2023,2024,2025,2026]);

function archiveService(year){
  const host=year>=2025?'https://ags2.yorkmaps.ca':'https://ww2.yorkmaps.ca';
  return `${host}/arcgis/rest/services/CacheMaps/YR_Imagery${year}/MapServer`;
}

export function yorkArchiveYears(){
  return YORK_ARCHIVE_YEARS.map(year=>({year,kind:'arcgis-cache',url:archiveService(year),coverage:{...YORK_BOUNDS}}));
}

export function yorkArchiveTileUrl(item,{z,x,y}){
  if(item?.kind!=='arcgis-cache'||!Number.isInteger(z)||!Number.isInteger(x)||!Number.isInteger(y)||z<10)throw new Error('York Region tile coordinates are invalid.');
  return `${item.url}/tile/${Math.min(11,z-10)}/${y}/${x}`;
}

export function nearYork(point){return Boolean(point&&point.lng>=YORK_BOUNDS.west&&point.lng<=YORK_BOUNDS.east&&point.lat>=YORK_BOUNDS.south&&point.lat<=YORK_BOUNDS.north);}

export function parseYorkCapabilities(xml,Parser){
  if(typeof xml!=='string'||xml.length>1_000_000||typeof Parser!=='function')throw new Error('York Region year catalogue is invalid or too large.');
  const doc=new Parser().parseFromString(xml,'application/xml');
  if(doc.getElementsByTagName('parsererror').length||doc.documentElement?.localName!=='WMS_Capabilities')throw new Error('York Region year catalogue is not valid WMS XML.');
  const children=(parent,name)=>[...parent.children].filter(element=>element.localName===name);
  const one=(parent,name)=>children(parent,name)[0];
  const text=(parent,name)=>one(parent,name)?.textContent?.trim()||'';
  const years=[];
  for(const group of doc.getElementsByTagNameNS('http://www.opengis.net/wms','Layer')){
    const match=/^(\d{4}) Ortho Images$/.exec(text(group,'Title'));
    if(!match)continue;
    const image=children(group,'Layer').find(layer=>/^(Image|\d{4} Images)$/.test(text(layer,'Title'))&&/^\d+$/.test(text(layer,'Name')));
    const box=one(group,'EX_GeographicBoundingBox');
    if(!image||!box)continue;
    const coverage={west:Number(text(box,'westBoundLongitude')),east:Number(text(box,'eastBoundLongitude')),south:Number(text(box,'southBoundLatitude')),north:Number(text(box,'northBoundLatitude'))};
    if(!Object.values(coverage).every(Number.isFinite)||coverage.west>=coverage.east||coverage.south>=coverage.north)continue;
    years.push({year:Number(match[1]),layer:text(image,'Name'),coverage});
  }
  if(!years.length)throw new Error('York Region did not publish any usable historical imagery years.');
  return years.sort((a,b)=>a.year-b.year);
}

export function yorkYearsAtSite(years,location){return years.filter(({coverage})=>location&&location.lng>=coverage.west&&location.lng<=coverage.east&&location.lat>=coverage.south&&location.lat<=coverage.north);}

export async function loadYorkYears({fetchImpl=globalThis.fetch,signal,Parser=globalThis.DOMParser}={}){
  signal?.throwIfAborted?.();
  return yorkArchiveYears();
}
