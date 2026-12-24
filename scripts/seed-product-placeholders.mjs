/** Test catalog illustrations. Default is a dry run; --apply uploads and patches
 * only missing or provably absent local paths in the test project. */
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

const apply=process.argv.includes('--apply');
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
if(!url||new URL(url).hostname!=='ddddzrqoffmnpdltcrkr.supabase.co')throw Error('Test project guard');
const db=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const bucket='product-placeholders';
const refreshId=process.argv.find(arg=>arg.startsWith('--refresh-id='))?.slice(13)??null;
const revision=refreshId?'demo-v3':'demo-v1';
const dir='/tmp/zooprofi-product-placeholders';
await fs.mkdir(dir,{recursive:true,mode:0o700});
const {data:products,error}=await db.from('products').select('id,name,slug,images,updated_at,category:categories(name,slug,pet_type)').eq('is_active',true).order('id');
if(error)throw Error(error.message);

const palette=[
 ['#d9eee8','#11766b','#b2ddd0','#094f47'],['#e4e9f5','#566da4','#bccbea','#354879'],
 ['#f9e8ce','#c07530','#f4c58f','#8a4b1e'],['#ebdff4','#805c9c','#ccb8e4','#553f75'],
 ['#e5eed9','#687d40','#d2dfb9','#43572c'],['#f7e3dd','#b66452','#f0b7a8','#79392c']
];
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function illustration(p){
 const kind=p.category?.slug??'dry-food'; const cat=p.category?.pet_type==='cat';
 const [bg,accent,soft,dark]=palette[(p.id-1)%palette.length];
 const isWet=kind.includes('wet-food'), isTreat=kind.endsWith('treats'), isCare=kind==='grooming';
 const type=isWet?'ВОЛОГИЙ КОРМ':isTreat?'ЛАСОЩІ':isCare?'ЗАСОБИ ДОГЛЯДУ':'СУХИЙ КОРМ';
 const pet=cat?'ДЛЯ КОТІВ':'ДЛЯ СОБАК';
 const weight=(p.name.match(/(\d+(?:[.,]\d+)?)\s*(kg|кг|g|г)(?!\p{L})/iu)||[]).slice(1);
 const w=weight.length?weight[0].replace('.',',')+' '+(/kg|кг/i.test(weight[1])?'кг':'г'):'';
 const body=isWet?'M251 157 Q400 142 549 157 L532 589 Q400 629 268 589Z':isTreat?'M234 235 Q400 211 566 235 L551 586 Q400 620 249 586Z':isCare?'M285 162 H515 L523 601 H277Z':'M220 135 Q400 116 580 135 L590 555 Q592 599 557 615 Q400 648 243 615 Q208 599 210 555Z';
 const x=isCare?285:isWet?251:isTreat?234:220;
 const top=isTreat?245:isCare?175:isWet?170:146;
 const labelY=isTreat?328:265;
 const petArt=cat?`<path d="M-61 6 Q-76 -32 -54 -61 L-34 -35 Q0 -49 34 -35 L54 -61 Q76 -32 61 6 Q60 45 0 48 Q-60 45 -61 6Z" fill="${soft}" stroke="${dark}" stroke-width="4" stroke-linejoin="round"/><path d="M-26 2h6M20 2h6M-8 18q8 11 16 0M-61 13l-27 -4M-63 22l-28 6M61 13l27 -4M63 22l28 6" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round"/>`:`<path d="M-60 -14 Q-98 -45 -77 20 Q-70 46 -42 28 M60 -14 Q98 -45 77 20 Q70 46 42 28" fill="${accent}" stroke="${dark}" stroke-width="5"/><path d="M-56 -10 Q-58 -50 0 -52 Q58 -50 56 -10 L53 15 Q52 48 0 50 Q-52 48 -53 15Z" fill="${soft}" stroke="${dark}" stroke-width="4"/><path d="M-26 -4h5M21 -4h5" stroke="${dark}" stroke-width="7" stroke-linecap="round"/><path d="M-13 8 Q0 1 13 8 Q12 19 0 20 Q-12 18 -13 8Z" fill="${dark}"/><path d="M0 20v7 M-16 28q16 15 32 0" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round"/>`;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 800 800">
 <defs>
 <linearGradient id="back" x2="1" y2="1"><stop stop-color="#ffffff"/><stop offset=".8" stop-color="${bg}"/></linearGradient>
 <linearGradient id="pack" x1="0" y1="0" x2="1" y2=".4"><stop stop-color="#faf8f3"/><stop offset=".55" stop-color="#ffffff"/><stop offset="1" stop-color="#e5e4df"/></linearGradient>
 <linearGradient id="band" x1="0" x2="1"><stop stop-color="${dark}"/><stop offset=".5" stop-color="${accent}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
 <clipPath id="package"><path d="${body}"/></clipPath>
 </defs>
 <rect width="800" height="800" rx="24" fill="url(#back)"/>
 <circle cx="400" cy="377" r="310" fill="${bg}" opacity=".72"/>
 <circle cx="400" cy="377" r="258" fill="none" stroke="white" stroke-width="2" opacity=".7"/>
 <ellipse cx="400" cy="642" rx="212" ry="30" fill="${dark}" opacity=".08"/>
 <ellipse cx="400" cy="632" rx="176" ry="26" fill="${dark}" opacity=".14"/>
 <path d="${body}" fill="url(#pack)" stroke="#b3b7b2" stroke-width="2"/>
 <g clip-path="url(#package)">
  <path d="M180 ${top}H620V${top+19}H180Z" fill="${accent}"/>
  <path d="M190 ${top+22}H610V${top+26}H190Z" fill="${dark}" opacity=".3"/>
  <path d="M190 468 Q400 418 610 468V660H190Z" fill="url(#band)"/>
  <path d="M190 495 Q400 444 610 495V660H190Z" fill="${accent}" opacity=".48"/>
  <path d="M560 125 L603 125 L603 660L561 630Q587 422 560 125Z" fill="${dark}" opacity=".10"/>
  <path d="M205 135 L233 135 Q217 380 242 617 L199 641Z" fill="#303030" opacity=".06"/>
  <text x="400" y="${labelY-38}" text-anchor="middle" font-family="Arial,sans-serif" font-size="17" font-weight="700" fill="${accent}" letter-spacing="3">PET CARE</text>
  <text x="400" y="${labelY}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${isCare?22:25}" font-weight="800" fill="${dark}">${esc(type)}</text>
  <text x="400" y="${labelY+31}" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" font-weight="600" fill="#64716c" letter-spacing="2">${pet}</text>
  <g transform="translate(400 ${isTreat?416:402})">${petArt}</g>
  <text x="400" y="548" text-anchor="middle" font-family="Arial,sans-serif" font-size="26" font-weight="700" fill="white">${esc(w||'ДЕМО')}</text>
  <text x="400" y="577" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="600" letter-spacing="2" fill="white" opacity=".88">МАКЕТ УПАКОВКИ</text>
  <path d="M200 608 Q400 636 600 608" fill="none" stroke="white" stroke-opacity=".25" stroke-width="3"/>
 </g>
 <rect x="226" y="698" width="348" height="38" rx="19" fill="white" opacity=".9"/>
 <text x="400" y="723" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" font-weight="600" fill="#5e6965">ІЛЮСТРАТИВНЕ ЗОБРАЖЕННЯ</text>
 </svg>`;
}
async function isMissing(p){
 if(!Array.isArray(p.images)||p.images.length===0)return true;
 // Only replace broken seed URLs if every entry is an absent local placeholder.
 for(const u of p.images){
  if(typeof u!=='string'||!/^\/img\/products\/[a-z0-9_.-]+$/i.test(u))return false;
  try{await fs.access(path.join(process.cwd(),'public',u));return false;}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 return true;
}
const targets=[];
for(const p of products){
 if(refreshId ? String(p.id)!==refreshId || !Array.isArray(p.images) || p.images.length!==1 || !['demo-v1','demo-v2'].some(r=>p.images[0]===url+'/storage/v1/object/public/'+bucket+'/'+r+'/product-'+p.id+'.webp') : !await isMissing(p))continue;
 const filename=`product-${p.id}.webp`;
 const file=path.join(dir,filename);
 await sharp(Buffer.from(illustration(p))).webp({quality:87}).toFile(file);
 targets.push({...p,filename,file});
}
console.log('Illustrations generated:',targets.length);
if(!apply){console.log('Dry run only.');process.exit(0);}
const {data:buckets,error:bucketErr}=await db.storage.listBuckets();
if(bucketErr)throw Error(bucketErr.message);
const existing=buckets.find(b=>b.name===bucket);
if(existing&&!existing.public)throw Error('Existing placeholder bucket is private; stopping');
if(!existing){
 const {error}=await db.storage.createBucket(bucket,{public:true,allowedMimeTypes:['image/webp'],fileSizeLimit:1048576});if(error)throw Error(error.message);
}
const plan=[];
for(const p of targets){
 const storagePath=`${revision}/${p.filename}`;
 const {error}=await db.storage.from(bucket).upload(storagePath,await fs.readFile(p.file),{contentType:'image/webp',cacheControl:'3600',upsert:false});
 if(error&&!/already exists|Duplicate/i.test(error.message))throw Error('Upload failed: '+error.message);
 const publicUrl=db.storage.from(bucket).getPublicUrl(storagePath).data.publicUrl;
 const r=await fetch(publicUrl,{signal:AbortSignal.timeout(15000)});
 if(!r.ok||!r.headers.get('content-type')?.startsWith('image/webp'))throw Error('Public image unavailable for '+p.id);
 plan.push({id:p.id,oldImages:p.images,updatedAt:p.updated_at,newImages:[publicUrl]});
}
await fs.writeFile(path.join(dir,'rollback-'+revision+'.json'),JSON.stringify(plan,null,2),{mode:0o600});
let done=0;
for(const p of plan){
 let query=db.from('products').update({images:p.newImages}).eq('id',p.id).eq('updated_at',p.updatedAt);
 if(p.oldImages===null)query=query.is('images',null);
 else query=query.eq('images', '{'+p.oldImages.map(x=>'"'+x.replaceAll('"','\\"')+'"').join(',')+'}');
 const {data,error}=await query.select('id,images').maybeSingle();
 if(error)throw Error('Update failed for '+p.id+': '+error.message);
 if(!data){console.log('Skipped concurrently changed product',p.id);continue;}
 done++;
}
console.log('Updated products:',done,'of',plan.length);
