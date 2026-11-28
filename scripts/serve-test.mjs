// Production assets mounted under a repository-style subpath for Pages QA.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root=resolve('dist');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.wasm':'application/wasm','.svg':'image/svg+xml','.zip':'application/zip'};
createServer(async(req,res)=>{
  try {
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(!path.startsWith('/fixture/')){res.writeHead(404).end();return;}
    const file=resolve(root,path.slice('/fixture/'.length)||'index.html');
    if(!file.startsWith(root+sep)||!(await stat(file)).isFile()){res.writeHead(404).end();return;}
    const body=await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Content-Length':body.length});res.end(body);
  }catch{res.writeHead(404).end();}
}).listen(4173,'127.0.0.1',()=>console.log('Production preview: http://127.0.0.1:4173/fixture/'));
