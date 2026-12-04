const DEFAULT_QUERIES = ["software engineer","software developer","desenvolvedor","programador","full stack developer"];
const ROLE_PATTERN = /software engineer|software developer|software development engineer|developer|desenvolvedor|programador|programmer|full.?stack|front.?end|back.?end|mobile developer|engenheir[oa].{0,20}(software|desenvolvimento)/i;
const SENIORITY = new Set(["Entry-level","Mid-level","Senior","Manager","Director","Executive"]);
const EMPLOYMENT = new Set(["Full Time","Part Time","Contractor","Temporary","Intern","Volunteer","Other"]);
const REMOTIVE_CATEGORY = /software|development|data and analytics|devops|sysadmin|quality assurance|\bqa\b|engineering/i;
function acceptsBrazil(location){const value=String(location||"").toLowerCase();return !value||/worldwide|anywhere|global|brazil|brasil|latam|latin america|americas|south america/i.test(value)}
let remotiveCache = null;
let remotiveFetchedAt = 0;
function one(value){return Array.isArray(value)?value[0]:value}
function normalizedText(value){return(Array.isArray(value)?value.join(" "):String(value||"")).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim()}
function normalizeSeniority(value,title=""){
 const titleText=normalizedText(title);
 const tagText=normalizedText(value);
 if(/senior|\\bsr\\b|lead|principal|staff/.test(titleText))return "Senior";
 if(/mid-level|mid level|\\bmid\\b|pleno/.test(titleText))return "Mid-level";
 if(/entry-level|entry level|junior|\\bjr\\b|intern|estagio|trainee/.test(titleText))return "Entry-level";
 if(/senior|\\bsr\\b|lead|principal|staff/.test(tagText))return "Senior";
 if(/mid-level|mid level|\\bmid\\b|pleno/.test(tagText))return "Mid-level";
 if(/entry-level|entry level|junior|\\bjr\\b|intern|estagio|trainee/.test(tagText))return "Entry-level";
 return "";
}
function normalizeEmployment(value){
 const raw=Array.isArray(value)?value[0]:String(value||"");
 const text=normalizedText(raw).replace(/[_-]+/g," ");
 if(/full.?time/.test(text))return "Full Time";
 if(/part.?time/.test(text))return "Part Time";
 if(/contract|freelanc|independent/.test(text))return "Contractor";
 if(/temporary|temp/.test(text))return "Temporary";
 if(/intern|estagio/.test(text))return "Intern";
 if(/volunteer/.test(text))return "Volunteer";
 return EMPLOYMENT.has(raw)?raw:"";
}
async function fetchHimalayas(query,page,seniority,employmentType){
 const url=new URL("https://himalayas.app/jobs/api/search");url.searchParams.set("country","BR");url.searchParams.set("q",query);url.searchParams.set("sort","recent");url.searchParams.set("page",String(page));url.searchParams.set("ai_training","hide");if(seniority)url.searchParams.set("seniority",seniority);if(employmentType)url.searchParams.set("employment_type",employmentType);
 const response=await fetch(url,{headers:{accept:"application/json"},signal:AbortSignal.timeout(10000)});if(!response.ok)throw new Error("Himalayas respondeu "+response.status);const payload=await response.json();
 return(payload.jobs||[]).filter(job=>job.guid&&job.title&&job.applicationLink&&(query||ROLE_PATTERN.test(job.title))).map(job=>({...job,seniority:normalizeSeniority(job.seniority,job.title),employmentType:normalizeEmployment(job.employmentType),sourceKey:"Himalayas",sourceUrl:"https://himalayas.app/jobs"}));
}
async function fetchRemotive(){
 if(remotiveCache&&Date.now()-remotiveFetchedAt<6*60*60*1000)return remotiveCache;
 const response=await fetch("https://remotive.com/api/remote-jobs?category=software-dev&limit=100",{headers:{accept:"application/json"},signal:AbortSignal.timeout(12000)});if(!response.ok)throw new Error("Remotive respondeu "+response.status);const payload=await response.json();
 remotiveCache=(payload.jobs||[]).filter(job=>REMOTIVE_CATEGORY.test(job.category||"")&&acceptsBrazil(job.candidate_required_location)).map(job=>({guid:"remotive-"+job.id,title:job.title,companyName:job.company_name||"",excerpt:job.description||"",categories:[job.category||"Software development"],seniority:normalizeSeniority("",job.title),employmentType:normalizeEmployment(job.job_type),location:job.candidate_required_location||"Remoto",salaryText:job.salary||"",pubDate:job.publication_date?Math.floor(new Date(job.publication_date).getTime()/1000):0,applicationLink:job.url,sourceUrl:job.url,sourceKey:"Remotive"})).filter(job=>job.title&&job.applicationLink);
 remotiveFetchedAt=Date.now();return remotiveCache;
}
module.exports=async function handler(req,res){
 if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({error:"Método não permitido."})}
 const sourceInput=String(one(req.query.source)||"all"),source=["all","himalayas","remotive"].includes(sourceInput)?sourceInput:"all";
 const q=String(one(req.query.q)||"").trim().slice(0,80),pageInput=Number.parseInt(one(req.query.page)||"1",10),page=Number.isFinite(pageInput)?Math.min(Math.max(pageInput,1),10):1;
 const seniorityValue=String(one(req.query.seniority)||""),employmentValue=String(one(req.query.employment_type)||""),seniority=SENIORITY.has(seniorityValue)?seniorityValue:"",employmentType=EMPLOYMENT.has(employmentValue)?employmentValue:"";
 const queries=q?q.split(/[,;\n]+/).map(term=>term.trim()).filter(Boolean).slice(0,8):DEFAULT_QUERIES;
 const tasks=[];
 if(source==="all"||source==="himalayas")tasks.push(Promise.all(queries.map(term=>fetchHimalayas(term,page,seniority,employmentType))).then(groups=>({source:"Himalayas",jobs:groups.flat(),hasMore:groups.some(group=>group.length>=20)})));
 if(source==="all"||source==="remotive")tasks.push(fetchRemotive().then(jobs=>{const terms=normalizedText(q).split(/[,;\n]+/).map(term=>term.trim()).filter(Boolean);const relevant=terms.length?jobs.filter(job=>{const content=normalizedText([job.title,job.companyName,job.excerpt,...(job.categories||[])].join(" "));return terms.some(term=>content.includes(term))}):jobs;return{source:"Remotive",jobs:relevant,hasMore:false}}));
 const results=await Promise.allSettled(tasks),successful=results.filter(result=>result.status==="fulfilled");
 if(!successful.length)return res.status(502).json({error:"Não foi possível consultar as fontes de vagas agora."});
 const unique=new Map();successful.forEach(result=>result.value.jobs.forEach(job=>unique.set(job.guid,job)));
 const jobs=[...unique.values()].sort((a,b)=>Number(b.pubDate||0)-Number(a.pubDate||0));
 const hasMore=successful.some(result=>result.value.hasMore);
 const maxAge=source==="remotive"?"21600":"3600";
 res.setHeader("Cache-Control","public, s-maxage="+maxAge+", stale-while-revalidate="+maxAge);
 res.setHeader("Vercel-CDN-Cache-Control","public, s-maxage="+maxAge+", stale-while-revalidate="+maxAge);
 return res.status(200).json({source:successful.map(result=>result.value.source),fetchedAt:new Date().toISOString(),page,hasMore,sourcesFailed:results.length-successful.length,jobs});
};