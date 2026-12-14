// Production web server: serves the built Angular app (web/dist) and forwards /api and /.well-known
// to the API on this computer. Never expose `ng serve` (Vite dev server) to other computers: it is a
// development tool that compiles code on request and has allowed remote code execution.
import http from 'node:http';
import {createReadStream,existsSync,statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const DIST=path.join(root,'web','dist','neurolaudos','browser');
const PORT=Number(process.env.WEB_PORT||9091);
const HOST=process.env.WEB_HOST||'0.0.0.0';
const API_PORT=Number(process.env.API_PORT||3001);
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.zip':'application/zip','.wasm':'application/wasm','.onnx':'application/octet-stream','.mp3':'audio/mpeg','.wav':'audio/wav'};

if(!existsSync(path.join(DIST,'index.html'))){console.error(`Tela não compilada (${DIST}). Rode: npm --prefix web run build`);process.exit(1)}

function proxy(req,res){
 const up=http.request({host:'127.0.0.1',port:API_PORT,method:req.method,path:req.url,headers:req.headers},r=>{res.writeHead(r.statusCode||502,r.headers);r.pipe(res)});
 up.on('error',()=>{if(!res.headersSent)res.writeHead(502,{'content-type':'text/plain; charset=utf-8'});res.end('API indisponível')});
 req.pipe(up);
}

function file(req,res){
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{allow:'GET, HEAD'});return res.end()}
 let rel;
 try{rel=decodeURIComponent(new URL(req.url,'http://x').pathname)}catch{res.writeHead(400);return res.end()}
 let full=path.resolve(DIST,'.'+rel);
 if(full!==DIST&&!full.startsWith(DIST+path.sep)){res.writeHead(403);return res.end()}
 let st=existsSync(full)?statSync(full):null;
 const asset=/\.[a-z0-9]+$/i.test(rel);
 if(!st||st.isDirectory()){
  if(asset){res.writeHead(404);return res.end()}
  full=path.join(DIST,'index.html');st=statSync(full); // client-side route
 }
 const ext=path.extname(full).toLowerCase();
 // Hashed bundles never change; index.html and assets/ may change on every update.
 const cache=ext==='.html'||rel.startsWith('/assets/')?'no-cache':'public, max-age=31536000, immutable';
 res.writeHead(200,{'content-type':TYPES[ext]||'application/octet-stream','content-length':st.size,'cache-control':cache,'x-content-type-options':'nosniff','referrer-policy':'same-origin'});
 if(req.method==='HEAD')return res.end();
 createReadStream(full).pipe(res);
}

http.createServer((req,res)=>{
 const p=req.url||'/';
 if(p==='/api'||p.startsWith('/api/')||p.startsWith('/.well-known/'))return proxy(req,res);
 file(req,res);
}).listen(PORT,HOST,()=>console.log(`Tela (produção) em http://localhost:${PORT}`));
