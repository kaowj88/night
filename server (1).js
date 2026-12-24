const http=require('http'),fs=require('fs'),{WebSocketServer}=require('ws');
const srv=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});r.end(fs.readFileSync(__dirname+'/rubezh.html'))});
const wss=new WebSocketServer({server:srv,maxPayload:2048});let id=0;
wss.on('connection',ws=>{ws.id=++id;ws.send(JSON.stringify({t:'hi',you:ws.id}));
const all=m=>{for(const c of wss.clients)if(c!==ws&&c.readyState===1)c.send(m)};
ws.on('message',d=>{try{const m=JSON.parse(d);m.id=ws.id;all(JSON.stringify(m))}catch{}});
ws.on('error',()=>{});ws.on('close',()=>all(JSON.stringify({t:'bye',id:ws.id})))});
srv.listen(process.env.PORT||3000);
