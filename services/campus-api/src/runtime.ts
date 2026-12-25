import {Injectable,UnauthorizedException,ForbiddenException} from '@nestjs/common'
import {PrismaClient} from './generated/client.js'
import {PrismaPg} from '@prisma/adapter-pg'
import {z} from 'zod'
import {parse} from 'cookie'
import type {Request} from 'express'
import {createHash,randomBytes,argon2} from 'node:crypto'
import {promisify} from 'node:util'
import {Server} from 'socket.io'
import {MeterProvider} from '@opentelemetry/sdk-metrics'
import {PrometheusExporter} from '@opentelemetry/exporter-prometheus'

export const env=z.object({
 CAMPUS_PORT:z.coerce.number().int().min(1024).max(65535).default(3200),
 CAMPUS_DB_HOST:z.string().default('127.0.0.1:55434'),
 CAMPUS_DB_PASSWORD:z.string().regex(/^[a-f0-9]{64}$/),
 CAMPUS_DB_NAME:z.string().regex(/^(campusflow|test_[0-9a-f]+)$/).default('campusflow'),
 CAMPUS_PUBLIC:z.string().min(1),
 CAMPUS_SMTP:z.string().default('127.0.0.1'),
 CAMPUS_BIND:z.enum(['127.0.0.1','0.0.0.0']).default('127.0.0.1')
}).parse(process.env)
export const origin='http://127.0.0.1:'+env.CAMPUS_PORT
export const hash=(text:string)=>createHash('sha256').update(text).digest('hex')
export const secret=()=>randomBytes(32).toString('hex')
export const sessionKey=(req:Request)=>hash(parse(req.headers.cookie||'').campus_sid||'')
export async function derive(text:string,salt=randomBytes(16).toString('hex')){
 const result=await promisify(argon2)('argon2id',{message:text,nonce:Buffer.from(salt,'hex'),memory:32768,passes:3,parallelism:1,tagLength:32})
 return salt+':'+result.toString('hex')
}
export const currentDay=(time=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(time)

@Injectable()
export class Campus extends PrismaClient{
 io?:Server
 constructor(){super({adapter:new PrismaPg({connectionString:'postgresql://campus_app:'+env.CAMPUS_DB_PASSWORD+'@'+env.CAMPUS_DB_HOST+'/'+env.CAMPUS_DB_NAME,options:'-c timezone=UTC',max:8,connectionTimeoutMillis:3000})})}
 async accountFor(req:Request,touch=true){
 const where={hash:sessionKey(req),expiresAt:{gt:new Date()},lastSeen:{gt:new Date(Date.now()-1800000)}}
 const session=await this.session.findFirst({where,select:{account:{select:{id:true,email:true,staffOf:true}}}})
 if(!session)throw new UnauthorizedException('Sign in to continue.')
 if(touch)await this.session.updateMany({where,data:{lastSeen:new Date()}})
 return session.account
 }
 async staff(req:Request){
 const account=await this.accountFor(req)
 if(!account.staffOf)throw new ForbiddenException('Staff access required.')
 return account.staffOf
 }
 changed(canteenId:string,accountId:string){
 this.io?.to('staff:'+canteenId).to('student:'+accountId).emit('order.status_changed')
 }
}
const reader=new PrometheusExporter({host:'127.0.0.1',port:env.CAMPUS_PORT===3201?9466:9465})
const meter=new MeterProvider({readers:[reader]}).getMeter('campusflow')
export const placed=meter.createCounter('campus_orders')
export const failed=meter.createCounter('campus_failed_orders')
export const completed=meter.createCounter('campus_completed_orders')
export const prep=meter.createHistogram('campus_preparation',{unit:'s'})
export const wait=meter.createHistogram('campus_wait',{unit:'s'})
export function registerQueue(db:Campus){
 meter.createObservableGauge('campus_active_queue').addCallback(async result=>{
 const rows=await db.canteen.findMany({select:{id:true,_count:{select:{orders:{where:{status:{notIn:['CANCELLED','COMPLETED']}}}}}}})
 for(const row of rows)result.observe(row._count.orders,{canteen:row.id})
 })
}
