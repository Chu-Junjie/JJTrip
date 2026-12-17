import {createServer} from 'node:http';
import {createHash, randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import pg from 'pg';

const db = process.env.DATABASE_URL && new pg.Pool({
  connectionString: process.env.DATABASE_URL, max: 4, idleTimeoutMillis: 15000,
  connectionTimeoutMillis: 10000, query_timeout: 12000
});
db?.on('error', () => console.error('Database connection closed'));
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
  '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.json':'application/json','.txt':'text/plain'};
const counts = new Map();
setInterval(()=>counts.clear(), 60000).unref();

async function backup(req,res) {
  const reply = (status, body={})=>{
    res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify(body));
  };
  const origin = req.headers.origin;
  if (origin === 'https://chu-junjie.github.io') {
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, If-Match');
    res.setHeader('Access-Control-Allow-Methods','GET, PUT, DELETE, OPTIONS');
  } else if (origin && origin !== 'https://'+req.headers.host && origin !== 'http://'+req.headers.host) {
    return reply(403);
  }
  if (req.method === 'OPTIONS') return reply(204);
  if (!db) return reply(503);
  const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1];
  if (!token) return reply(401);
  const hash = createHash('sha256').update(token).digest('hex');
  const ip = req.headers['x-forwarded-for']?.split(',').at(-1).trim() || req.socket.remoteAddress;
  if (counts.size >= 2000 || (counts.get(ip)||0)>=30) return reply(429);
  counts.set(ip,(counts.get(ip)||0)+1);
  const match = req.headers['if-match'];
  if (match != null && !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(match)) return reply(400);
  if (req.method==='GET') {
    const {rows} = await db.query('SELECT payload,version,updated_at FROM jjtrip_backups WHERE key_hash=$1',[hash]);
    return rows.length ? reply(200,rows[0]) : reply(404);
  }
  if (req.method==='DELETE' && match) {
    const result = await db.query('DELETE FROM jjtrip_backups WHERE key_hash=$1 AND version=$2',[hash,match]);
    return reply(result.rowCount ? 200 : 409);
  }
  if (req.method!=='PUT') return reply(405);
  if (Number(req.headers['content-length'])>524288) return reply(413);
  let payload='';
  for await (const part of req) {
    payload += part.toString('latin1');
    if (payload.length>524288) return reply(413);
  }
  if (payload.length<40 || !/^[a-zA-Z0-9_-]+$/.test(payload)) return reply(400);
  const version=randomUUID();
  // Leave room for indexes, schema and vacuum on a small free database.
  const size = await db.query("SELECT pg_total_relation_size('jjtrip_backups') AS bytes");
  if (Number(size.rows[0].bytes)>400*1024*1024) return reply(507);
  const result = match
    ? await db.query('UPDATE jjtrip_backups SET payload=$2,version=$3,updated_at=now() WHERE key_hash=$1 AND version=$4',[hash,payload,version,match])
    : await db.query('INSERT INTO jjtrip_backups(key_hash,payload,version) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[hash,payload,version]);
  return result.rowCount ? reply(200,{version}) : reply(409);
}

const server = createServer(async (req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options','DENY');
  try {
    let path = req.url.split('?')[0];
    if(path==='/healthz') return res.end('ok');
    if(path==='/api/backup') return await backup(req,res);
    if(path==='/') path='/index.html';
    if(!['GET','HEAD'].includes(req.method) || !/^\/(?:(?:index|classic)\.html|(?:planner|assets|data|vendor)\/[a-zA-Z0-9_./-]+)$/.test(path)
      ||path.includes('..') || !mime[extname(path)]) return res.writeHead(404).end();
    const buf=await readFile(new URL('..'+path,import.meta.url));
    res.writeHead(200,{'Content-Type':mime[extname(path)],'Content-Length':buf.length,
      'Cache-Control': /\.(webp|png|svg)$/.test(path)?'public, max-age=86400':'no-cache'});
    res.end(buf);
  } catch(e) {
    res.writeHead(e.code==='ENOENT'?404:503).end();
  }
});
server.listen(Number(process.env.PORT||3100),'0.0.0.0');
process.on('SIGTERM',()=>server.close(()=>db?.end()));
