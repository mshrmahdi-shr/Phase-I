import {projectWebMercator} from './placement.mjs';

export function yorkExportRequest(item,bounds){
  if(item?.kind!=='arcgis-cache'||!/^https:\/\/(?:ags2|ww2)\.yorkmaps\.ca\/arcgis\/rest\/services\/CacheMaps\/YR_Imagery\d{4}\/MapServer$/.test(item.url))throw new Error('Invalid York imagery service.');
  const sw=projectWebMercator([bounds.west,bounds.south]),ne=projectWebMercator([bounds.east,bounds.north]);
  const url=new URL(item.url+'/export');
  for(const [key,value] of Object.entries({bbox:[...sw,...ne].join(','),bboxSR:'3857',imageSR:'3857',size:'1400,990',format:'png32',f:'json'}))url.searchParams.set(key,value);
  return {url:url.href,extent:[...sw,...ne]};
}

export function yorkImageCrop(requested,actual,width,height){
  const {xmin,ymin,xmax,ymax}=actual||{};
  if(![xmin,ymin,xmax,ymax,width,height,...requested].every(Number.isFinite)||xmax<=xmin||ymax<=ymin||width<=0||height<=0)throw new Error('York returned an invalid image extent.');
  const [w,s,e,n]=requested,epsilon=1e-5;
  if(w<xmin-epsilon||s<ymin-epsilon||e>xmax+epsilon||n>ymax+epsilon)throw new Error('York image does not cover the requested A3 frame.');
  return [(w-xmin)/(xmax-xmin)*width,(ymax-n)/(ymax-ymin)*height,(e-w)/(xmax-xmin)*width,(n-s)/(ymax-ymin)*height];
}

export async function fetchYorkSheet(item,bounds,{fetchImpl=globalThis.fetch,document,signal}={}){
  const request=yorkExportRequest(item,bounds);
  const response=await fetchImpl(request.url,{signal});
  if(!response.ok)throw new Error('York image request failed ('+response.status+').');
  const data=await response.json();
  if(data.error||!data.href)throw new Error(data.error?.message||'York did not return an image.');
  const imageUrl=new URL(data.href);
  if(imageUrl.origin!==new URL(item.url).origin||!imageUrl.pathname.startsWith('/arcgis/rest/directories/arcgisoutput/'))throw new Error('Unexpected York image URL.');
  const imageResponse=await fetchImpl(imageUrl.href,{signal});
  if(!imageResponse.ok)throw new Error('York image download failed ('+imageResponse.status+').');
  const blob=await imageResponse.blob(),bitmap=await createImageBitmap(blob);
  try{
    signal?.throwIfAborted();
    const crop=yorkImageCrop(request.extent,data.extent,bitmap.width,bitmap.height);
    const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=990;
    const context=canvas.getContext('2d');if(!context)throw new Error('Canvas is unavailable.');
    context.drawImage(bitmap,...crop,0,0,canvas.width,canvas.height);
    const sample=document.createElement('canvas');sample.width=32;sample.height=24;
    const sampleContext=sample.getContext('2d');if(!sampleContext)throw new Error('Canvas is unavailable.');
    sampleContext.drawImage(canvas,0,0,32,24);
    const pixels=sampleContext.getImageData(0,0,32,24).data;
    let minimum=255,maximum=0,visible=0;
    for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]<20)continue;visible++;const value=(pixels[i]+pixels[i+1]+pixels[i+2])/3;minimum=Math.min(minimum,value);maximum=Math.max(maximum,value);}
    if(visible<32*24*0.9||maximum-minimum<2)throw new Error('York returned a blank or incomplete image for this area.');
    const result=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.92));
    if(!result)throw new Error('Could not prepare the York image.');
    signal?.throwIfAborted();return {blob:result,mime:'image/jpeg',width:canvas.width,height:canvas.height};
  }finally{bitmap.close();}
}
