const fs=require('node:fs')
const sharp=require('sharp')
async function main(){
  const sizes=[16,24,32,48,64,128,256]
  const buffers=await Promise.all(sizes.map(size=>sharp('src/assets/television.svg',{density:600}).resize(size,size,{fit:'contain',background:'#0000'}).png().toBuffer()))
  const head=Buffer.alloc(6+16*sizes.length)
  head.writeUInt16LE(1,2)
  head.writeUInt16LE(sizes.length,4)
  let offset=head.length
  for(let i=0;i<sizes.length;i++){
    const index=6+i*16
    head[index]=head[index+1]=sizes[i] & 255
    head.writeUInt16LE(1,index+4)
    head.writeUInt16LE(32,index+6)
    head.writeUInt32LE(buffers[i].length,index+8)
    head.writeUInt32LE(offset,index+12)
    offset+=buffers[i].length
  }
  fs.writeFileSync('src/assets/app.ico',Buffer.concat([head,...buffers]))
}
main().catch(e=>{console.error(e);process.exitCode=1})
