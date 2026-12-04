// Local-only preview; does not store or log passwords, tokens or request bodies.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),remote='https://onezlzixbvotmfiybben.supabase.co';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.mp4':'video/mp4'};
http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://127.0.0.1:16160');
 if(url.pathname.startsWith('/supabase/')){
  const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>32768){res.writeHead(413);res.end();return;}chunks.push(chunk);}
  const headers={};for(const k of ['content-type','apikey','authorization'])if(req.headers[k])headers[k]=req.headers[k];
  const r=await fetch(remote+url.pathname.slice(9)+url.search,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});
  res.writeHead(r.status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(Buffer.from(await r.arrayBuffer()));return;
 }
 let filename=path.resolve(root,'.'+decodeURIComponent(url.pathname));if(filename!==root&&!filename.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
 if(fs.existsSync(filename)&&fs.statSync(filename).isDirectory())filename=path.join(filename,'index.html');
 if(!fs.existsSync(filename)){res.writeHead(404);res.end('Not found');return;}
 let data=fs.readFileSync(filename);if(/transmission(?:-admin)?\.js$/.test(filename))data=Buffer.from(data.toString().replace(remote,'http://127.0.0.1:16160/supabase'));
 res.writeHead(200,{'Content-Type':types[path.extname(filename)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
 }catch{res.writeHead(502);res.end('Preview unavailable');}}).listen(16160,'127.0.0.1',()=>console.log('Local preview: http://127.0.0.1:16160/solicitar-video/'));
