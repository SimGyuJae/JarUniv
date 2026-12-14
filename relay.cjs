// 장독대학교 • LAN relay, no external packages
const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),crypto=require('node:crypto');
const page=fs.readFileSync(__dirname+'/index.html','utf8').replace('const LAN=false;','const LAN=true;');
const rooms=new Map(),port=Number(process.env.PORT||8787);
function write(stream,value){if(stream&&!stream.destroyed&&stream.writableLength<65536)stream.write('data: '+JSON.stringify(value)+'\n\n')}
function remove(code,r){
 if(rooms.get(code)!==r)return;
 rooms.delete(code);for(const out of r.viewers){write(out,{gone:true});out.end()}for(const p of r)if(p){write(p.out,{gone:true});p.out.end()}
}
const server=http.createServer((req,res)=>{
 req.socket.setNoDelay(true);const url=new URL(req.url,'http://localhost'),q=url.searchParams,code=q.get('room'),slot=q.get('slot');
 const reply=(status,data='')=>{res.writeHead(status,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end(data)};
 if(['/watch','/rooms','/watch-events'].includes(url.pathname)){
 if(req.method!=='GET'||!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||! /^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/.test(req.headers.host)||req.headers['sec-fetch-site']==='cross-site')return reply(403);
 if(url.pathname==='/rooms')return reply(200,JSON.stringify([...rooms.keys()].filter(id=>rooms.get(id)[1])));
 if(url.pathname==='/watch-events'){
  const room=rooms.get(code);if(!room?.[1])return reply(404);
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});res.flushHeaders();
  room.viewers.add(res);res.on('close',()=>room.viewers.delete(res));
  if(room.latest)write(res,{packet:room.latest});return
 }
 }
 if(req.method==='GET'&&['/','/watch'].includes(url.pathname)){
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY'});res.end(page);return}
 if(!/^[0-9]{6}$/.test(code)||!['0','1'].includes(slot))return reply(404);
 const i=Number(slot);let r=rooms.get(code);
 if(req.method==='GET'&&url.pathname==='/events'){
 if(req.headers['sec-fetch-site']==='cross-site')return reply(403);
 res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive'});res.flushHeaders();
 if((!r&&i)||r?.[i]||(!r&&rooms.size>=32)){write(res,{error:'방 번호를 확인하거나 새 방을 만들어 주세요.'});res.end();return}
 if(!r){r=[null,null];r.viewers=new Set();rooms.set(code,r)}
 let p=r[i]={out:res,token:crypto.randomUUID(),last:Date.now()};
 write(res,{token:p.token});res.on('close',()=>remove(code,r));
 if(i){write(r[1].out,{paired:true});write(r[0].out,{paired:true})}return
 }
 if(req.method!=='POST'||url.pathname!=='/send'||!r?.[i]||req.headers['x-game-token']!==r[i].token)return reply(403);
 let body='';req.on('data',b=>{if(body.length<16384)body+=b});
 req.on('end',()=>{
 if(body.length>12000||rooms.get(code)!==r)return reply(400);
 try{let data=JSON.parse(body);r[i].last=Date.now();write(r[1-i]?.out,{packet:data});reply(204);if(i===0&&data?.type==="frame"){r.latest=data;for(const out of r.viewers)write(out,{packet:data})}}catch{reply(400)}
 })
});
setInterval(()=>{for(let [code,r] of rooms){if(r.some(p=>p&&Date.now()-p.last>(r[1]?18000:300000)))remove(code,r);else for(let p of r)if(p)p.out.write(': ping\n\n')}},4000).unref();
server.listen(port,process.env.HOST||'0.0.0.0',()=>{
 console.log('Jar University  /  Open the SAME address on both phones (same Wi-Fi).');
 for(let list of Object.values(os.networkInterfaces()))for(let ip of list)if(ip.family==='IPv4'&&!ip.internal)console.log('http://'+ip.address+':'+port+'/');
 console.log('Spectator: http://localhost:'+port+'/watch');console.log('Desktop test: http://127.0.0.1:'+port+'/   Stop: Ctrl+C')
});
