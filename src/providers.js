import {seed} from './seed.js';
import {config} from './config.js';
export class DemoDataProvider {
 constructor(storage=globalThis.localStorage){this.storage=storage;this.key='advonora-v1';this.persistent=true;try{this.state=JSON.parse(storage.getItem(this.key))||seed();}catch{this.state=seed();this.persistent=false;}}
 async load(){return this.state;}
 async commit(next){try{this.storage.setItem(this.key,JSON.stringify(next));this.state=next;}catch(e){if(e?.name==='QuotaExceededError')throw new Error('Yaddaş doludur. Media ölçüsünü azaldın.');this.state=next;this.persistent=false;}return next;}
 async reset(){this.state=seed();return this.commit(this.state);}
}
export class SupabaseDataProvider {
 constructor(){if(!/^https:\/\/[^/]+\.supabase\.co$/.test(config.url)||!config.key||/YOUR_/.test(config.key))throw new Error('Supabase konfiqurasiyası tələb olunur. Demo məlumatlarına keçid edilmir.');this.session=null;this.key='advonora-production-session';try{this.session=JSON.parse(localStorage.getItem(this.key));}catch{}this.state=null;}
 async request(path,{method='GET',body,auth=true}={}){if(auth&&this.session?.expires_at<Date.now()/1000+30)await this.refresh();const response=await fetch(config.url+path,{method,headers:{apikey:config.key,Authorization:'Bearer '+(auth&&this.session?.access_token||config.key),'Content-Type':'application/json',Prefer:'return=representation,resolution=merge-duplicates'},...(body!==undefined?{body:JSON.stringify(body)}:{})});const text=await response.text();let result;try{result=text?JSON.parse(text):null;}catch{throw new Error('Server cavabı oxunmadı.');}if(!response.ok)throw new Error(result?.message||result?.msg||result?.error_description||'Server xətası');return result;}
 setSession(session){this.session=session?.access_token?{...session,expires_at:session.expires_at||Date.now()/1000+session.expires_in}:null;localStorage.setItem(this.key,JSON.stringify(this.session));}
 async refresh(){const data=await this.request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:this.session.refresh_token},auth:false});this.setSession(data);}
 async signIn(email,password){this.setSession(await this.request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password},auth:false}));return this.load();}
 async signUp(form){return this.request('/auth/v1/signup?redirect_to=https%3A%2F%2Fadvonora.github.io%2FADVONORA%2F',{method:'POST',auth:false,body:{email:form.email,password:form.password,data:{name:form.name,username:form.username,category:form.role}}});}
 async handleConfirmation(){
  const url=new URL(location.href);
  const hash=new URLSearchParams(url.hash.slice(1));
  const pending=url.searchParams.get('confirm');
  if(pending)return null;
  if(hash.has('access_token')||hash.has('error_code')){
   history.replaceState(null,'',url.pathname+'#/community');
   return hash.has('error_code')?'Təsdiq linkinin müddəti bitib və ya artıq istifadə olunub.':'E-poçt təsdiqləndi. Hesabınıza daxil olun.';
  }
  return null;
 }
 async confirmEmail(tokenHash){
  const session=await this.request('/auth/v1/verify',{method:'POST',auth:false,body:{type:'email',token_hash:tokenHash}});
  this.setSession(session);
 }
 async fetchMessages(){
  const rows=await this.request('/rest/v1/entities?select=id,data,owner_id&kind=eq.messages&order=created_at.desc&limit=100');
  return rows.map(row=>({...row.data,id:row.id,owner_id:row.owner_id}));
 }
 async signOut(){if(this.session)await this.request('/auth/v1/logout',{method:'POST'});this.setSession(null);}
 async recover(email){return this.request('/auth/v1/recover',{method:'POST',auth:false,body:{email}});}
 async load(){const result=seed();for(const k of Object.keys(result))if(Array.isArray(result[k]))result[k]=[];result.settings={name:'ADVONORA',hidden:[],order:['services','articles','advocates','community'],contact:''};const entities=await this.request('/rest/v1/entities?select=id,kind,data,owner_id');for(const row of entities){if(row.kind==='settings')result.settings={...result.settings,...row.data};else if(Array.isArray(result[row.kind]))result[row.kind].push({...row.data,id:row.id,owner_id:row.owner_id});}this.state=result;return result;}
 async commit(next){const previous=this.state;const changes=[];for(const kind of Object.keys(next)){if(!Array.isArray(next[kind]))continue;const old=previous[kind]||[];for(const row of next[kind])if(!old.some(x=>x.id===row.id&&JSON.stringify(x)===JSON.stringify(row)))changes.push({op:'save',kind,row});for(const row of old)if(!next[kind].some(x=>x.id===row.id))changes.push({op:'delete',kind,row});}
 if(JSON.stringify(previous.settings)!==JSON.stringify(next.settings))changes.push({op:'settings',row:next.settings});
 if(changes.length>1)throw new Error('İstehsalat rejimində hər dəfə bir dəyişiklik edin.');
 for(const c of changes){if(c.op==='delete')await this.request('/rest/v1/entities?id=eq.'+encodeURIComponent(c.row.id),{method:'DELETE'});else if(c.op==='settings'){await this.request('/rest/v1/rpc/set_site_settings',{method:'POST',body:{settings:c.row}});}else {let {id,owner_id,...data}=c.row;id=id||crypto.randomUUID();const existing=previous[c.kind].some(row=>row.id===id);
 if(existing){
  const updated=await this.request('/rest/v1/entities?id=eq.'+encodeURIComponent(id),{method:'PATCH',body:{data}});
  if(!updated?.length)throw new Error('Dəyişiklik üçün icazə yoxdur.');
 }else await this.request('/rest/v1/entities',{method:'POST',body:{id,kind:c.kind,owner_id:owner_id||this.session?.user.id,data}});}}
 return this.load();}
 async upload(file,privateFile=false){if(!this.session)throw new Error('Daxil olun.');const bucket=privateFile?'private-documents':'public-media';const path=this.session.user.id+'/'+crypto.randomUUID()+'/'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');const r=await fetch(config.url+'/storage/v1/object/'+bucket+'/'+path,{method:'POST',headers:{apikey:config.key,Authorization:'Bearer '+this.session.access_token,'Content-Type':file.type},body:file});if(!r.ok)throw new Error('Yükləmə alınmadı.');return privateFile?{path,bucket}:config.url+'/storage/v1/object/public/'+bucket+'/'+path;}
}
