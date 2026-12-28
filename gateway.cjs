const http = require('node:http')
const fs = require('node:fs')
const net = require('node:net')
const crypto = require('node:crypto')
const host = 'factory.bonistech.com'
const root = '/opt/web/'
const files = new Set(JSON.parse(fs.readFileSync(root+'.orca-web-client-files.json')))
const types = {html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json',wasm:'application/wasm',svg:'image/svg+xml',png:'image/png',woff2:'font/woff2',woff:'font/woff',webp:'image/webp',jpg:'image/jpeg',gif:'image/gif',ico:'image/x-icon'}
const secret = process.env.ORCA_WEB_PASSWORD || ''
const hash = s => crypto.createHash('sha256').update(s).digest()
const expected = hash('Basic '+Buffer.from('admin:'+secret).toString('base64'))
const enabled = /^[!-~]{20,128}$/.test(secret)
// The mobile endpoint is an extra admission check, never an Orca device token.
// Keep it stable across redeploys. Never forward its query string to Orca.
function loadMobileKey() {
  const file = process.env.ORCA_USER_DATA_PATH + '/gateway-mobile.key'
  try {
    fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), {flag:'wx', mode:0o600})
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  const key = fs.readFileSync(file, 'utf8')
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Invalid mobile key')
  return key
}
let mobileDigest
if (enabled && process.env.ORCA_USER_DATA_PATH) {
  try {
    fs.mkdirSync(process.env.ORCA_USER_DATA_PATH, {recursive:true, mode:0o700})
    mobileDigest = hash('/orca-mobile?k=' + loadMobileKey())
  } catch {
    console.error('Mobile gateway disabled: check profile directory and gateway-mobile.key')
  }
}
function secureHost(req) {
  return enabled && req.headers.host === host && req.headers['x-forwarded-proto'] === 'https'
}
function mobileUpgrade(req) {
  const origin = req.headers.origin
  return mobileDigest && secureHost(req) &&
    (origin === undefined || origin === 'https://'+host || origin === 'https://'+host+':443') &&
    crypto.timingSafeEqual(mobileDigest, hash(req.url))
}
function authorized(req) {
  return secureHost(req) &&
    crypto.timingSafeEqual(expected, hash(req.headers.authorization || ''))
}
const server = http.createServer((req,res)=>{
  res.setHeader('X-Factory-Gateway','mobile-v1')
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Referrer-Policy','no-referrer')
  if (!enabled) return res.writeHead(503).end('Web access disabled')
  if (req.headers.host !== host || req.headers['x-forwarded-proto'] !== 'https') return res.writeHead(403).end()
  if (!authorized(req)) return res.writeHead(401,{'WWW-Authenticate':'Basic realm="Orca"'}).end()
  let file
  try { file=decodeURIComponent(new URL(req.url,'https://'+host).pathname.slice(1)) } catch {return res.writeHead(400).end()}
  if (!file || file==='index.html') file='web-index.html'
  if (!['GET','HEAD'].includes(req.method) || !files.has(file) || file.includes('..') || file.includes('\\')) return res.writeHead(404).end()
  res.setHeader('Content-Type',types[file.split('.').pop()] || 'application/octet-stream')
  fs.createReadStream(root+file).on('error',()=>res.destroy()).pipe(res)
})
server.on('upgrade',(req,socket,head)=>{
  const mobile = mobileUpgrade(req)
  const browser = authorized(req) && req.headers.origin === 'https://'+host && !req.url.startsWith('/orca-mobile')
  if ((!mobile && !browser) || req.headers.upgrade?.toLowerCase()!=='websocket' || req.method!=='GET' || !req.url.startsWith('/')) return socket.destroy()
  const upstream=net.connect(6769,'127.0.0.1',()=>{
    const lines=['GET '+(mobile ? '/' : req.url)+' HTTP/1.1','Host: '+host,'Connection: Upgrade','Upgrade: websocket','Origin: https://'+host]
    for(const [key,value] of Object.entries(req.headers)) if(key.startsWith('sec-websocket-')) lines.push(key+': '+value)
    upstream.write(lines.join('\r\n')+'\r\n\r\n')
    if(head.length) upstream.write(head)
    upstream.pipe(socket).pipe(upstream)
  })
  socket.on('error',()=>upstream.destroy()).on('close',()=>upstream.destroy())
  upstream.on('error',()=>socket.destroy()).on('close',()=>socket.destroy())
})
server.listen(6768,'0.0.0.0',()=>console.log(enabled?'Web gateway ready on 6768':'Set ORCA_WEB_PASSWORD (20-128 printable ASCII characters without spaces)'))
