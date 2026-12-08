export const roles=['guest','user','advocate','professional','student','moderator','administrator','superadmin'];
export const canPublish=role=>['advocate','professional','administrator','superadmin'].includes(role);
export const isAdmin=role=>['administrator','superadmin'].includes(role);
export const isModerator=role=>isAdmin(role)||role==='moderator';
export const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function togglePair(rows,user,target){return rows.some(x=>x.user===user&&x.target===target)?rows.filter(x=>!(x.user===user&&x.target===target)):[...rows,{user,target}];}
export function slotConflicts(rows,item){return rows.some(x=>x.id!==item.id&&x.advocate===item.advocate&&x.date===item.date&&x.time===item.time&&['accepted','confirmed'].includes(x.status));}
export const safeURL=value=>{try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}};
