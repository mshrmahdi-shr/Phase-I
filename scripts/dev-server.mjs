import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {extname,join,normalize} from 'node:path';

const args=process.argv.slice(2),value=name=>{const index=args.indexOf(name);return index>=0?args[index+1]:undefined;};
const host=value('--host')||'0.0.0.0',port=Number(value('--port')||4173),root=process.cwd();
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.kml':'application/vnd.google-earth.kml+xml','.kmz':'application/vnd.google-earth.kmz'};
createServer(async(request,response)=>{
  try{
    const pathname=decodeURIComponent(new URL(request.url,'http://local').pathname),relative=normalize(pathname).replace(/^[/\\]+/,'');if(relative==='..'||relative.startsWith(`..${process.platform==='win32'?'\\':'/'}`))throw new Error('Unsafe path');
    let file=join(root,relative||'index.html');if(!(await stat(file)).isFile())file=join(file,'index.html');
    const bytes=await readFile(file);response.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'});response.end(bytes);
  }catch{response.writeHead(404,{'content-type':'text/plain; charset=utf-8'});response.end('Not found');}
}).listen(port,host,()=>console.log(`Phase I preview: http://${host}:${port}`));
