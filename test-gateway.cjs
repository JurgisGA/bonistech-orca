// Run with Node 24 in an isolated test environment (ports 6768 and 6769).
const {test} = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {spawn} = require('node:child_process')
const {once} = require('node:events')
const host = 'factory.bonistech.com'
const password = 'test-fixture-not-a-production-password'
const authorization = 'Basic '+Buffer.from('admin:'+password).toString('base64')
const origin = 'https://'+host
const ws = {upgrade:'websocket',connection:'Upgrade','sec-websocket-version':'13',
  'sec-websocket-key':require('node:crypto').randomBytes(16).toString('base64')}

function request(url, headers={}) {
  return new Promise((resolve,reject)=>{
    const req = http.get({hostname:'127.0.0.1', port:6768, path:url, agent:false,
      headers:{host,'x-forwarded-proto':'https',...headers}}, res=>{
      res.resume()
      resolve(res.statusCode)
    })
    req.on('upgrade',(res,socket)=>{ socket.destroy(); resolve(res.statusCode) })
    req.on('error',e=>e.code==='ECONNRESET'?resolve('closed'):reject(e))
    req.setTimeout(2000,()=>req.destroy(new Error('timeout')))
  })
}

test('mobile admission and browser isolation', {timeout:10000}, async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orca-test-'))
  let child
  const received=[]
  const upstream=http.createServer()
  t.after(()=>{child?.kill();upstream.close();fs.rmSync(dir,{recursive:true,force:true})})
  upstream.on('upgrade',(req,socket)=>{
    received.push([req.url,req.headers.authorization,req.headers.origin])
    socket.end('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n')
  })
  upstream.listen(6769,'127.0.0.1')
  await once(upstream,'listening')
  fs.writeFileSync(path.join(dir,'.orca-web-client-files.json'),'["web-index.html"]')
  fs.writeFileSync(path.join(dir,'web-index.html'),'ok')
  const src=fs.readFileSync(path.join(__dirname,'gateway.cjs'),'utf8')
    .replace("'/opt/web/'",JSON.stringify(dir+'/')).replace("'0.0.0.0'","'127.0.0.1'")
  async function launch(secret){
    if(child){child.kill();await once(child,'exit')}
    child=spawn(process.execPath,['-e',src],{env:{ORCA_WEB_PASSWORD:secret,ORCA_USER_DATA_PATH:dir}})
    await once(child.stdout,'data')
  }
  await launch(password)
  const file=path.join(dir,'gateway-mobile.key')
  assert.equal(fs.statSync(file).mode&0o777,0o600)
  const mobile='/orca-mobile?k='+fs.readFileSync(file,'utf8')
  assert.equal(await request('/'),401)
  assert.equal(await request(mobile),401)
  assert.equal(await request('/',{authorization}),200)
  assert.equal(await request('/',{...ws,origin}),'closed')
  assert.equal(await request('/',{...ws,authorization}),'closed')
  assert.equal(await request('/',{...ws,origin,authorization}),101)
  assert.equal(await request('/orca-mobile',ws),'closed')
  assert.equal(await request(mobile+'x',ws),'closed')
  for(const bad of [{origin:'https://example.org'},{host:'example.org'},{'x-forwarded-proto':'http'}]){
    assert.equal(await request(mobile,{...ws,...bad}),'closed')
  }
  assert.equal(await request(mobile,{...ws,origin}),101)
  await launch(password)
  assert.equal(await request(mobile,ws),101)
  assert.deepEqual(received,Array(3).fill(['/',undefined,origin]))
  await launch('')
  assert.equal(await request('/'),503)
  assert.equal(await request(mobile,ws),'closed')
})
