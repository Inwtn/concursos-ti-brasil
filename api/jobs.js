const DEFAULT_QUERIES = ["software engineer","software developer","desenvolvedor","programador","full stack developer"];
const ROLE_PATTERN = /software engineer|software developer|software development engineer|developer|desenvolvedor|programador|programmer|full.?stack|front.?end|back.?end|mobile developer|engenheir[oa].{0,20}(software|desenvolvimento)/i;
const SENIORITY = new Set(["Entry-level","Mid-level","Senior","Manager","Director","Executive"]);
const EMPLOYMENT = new Set(["Full Time","Part Time","Contractor","Temporary","Intern","Volunteer","Other"]);
const REMOTIVE_CATEGORY = /software|development|data and analytics|devops|sysadmin|quality assurance|\bqa\b|engineering/i;
const INTERNATIONAL_QUERIES = ["software engineer","software developer","data engineer","devops engineer","full stack developer"];
// remote: regiões aceitas nos anúncios da Remotive. local: como o país aparece no campo de local da Arbeitnow (só países que ela cobre).
const COUNTRIES = {
 BR:{remote:/brazil|brasil|latam|latin america|americas|south america/i},
 DE:{remote:/germany|europe|\beu\b|emea|dach/i,local:/germany|deutschland|homeoffice|berlin|m[uü]nchen|munich|hamburg|k[oö]ln|cologne|frankfurt|stuttgart|d[uü]sseldorf|leipzig|dresden|hann?over|n[uü]rnberg|nuremberg|bremen|bonn|essen|dortmund|karlsruhe|mannheim|heidelberg|augsburg|potsdam|bayern|bavaria|baden-w[uü]rttemberg|nordrhein|hessen|niedersachsen|sachsen|rheinland-pfalz|schleswig|th[uü]ringen|brandenburg|saarland/i},
 PT:{remote:/portugal|europe|\beu\b|emea/i},
 ES:{remote:/spain|europe|\beu\b|emea/i},
 FR:{remote:/france|europe|\beu\b|emea/i,local:/france|paris|lyon|bordeaux|marseille|toulouse|nantes|lille|grenoble|rennes|strasbourg|montpellier|sophia antipolis/i},
 IE:{remote:/ireland|europe|\beu\b|emea/i},
 NL:{remote:/netherlands|europe|\beu\b|emea|benelux/i,local:/netherlands|nederland|amsterdam|rotterdam|utrecht|eindhoven|delft|den haag|the hague|groningen/i},
 GB:{remote:/united kingdom|\buk\b|europe|emea/i,local:/united kingdom|\buk\b|england|scotland|wales|northern ireland|london|manchester|edinburgh|bristol|glasgow|birmingham/i},
 CH:{remote:/switzerland|europe|emea|dach/i,local:/switzerland|schweiz|suisse|svizzera|z[uü]rich|gen[eè]ve|geneva|basel|\bbern\b|lausanne|\bzug\b|luzern|lucerne|winterthur|st\. gallen|nyon|lugano/i},
 CA:{remote:/canada|north america|americas/i},
 US:{remote:/\busa?\b|united states|north america|americas/i}
};
const COUNTRY_NAME = {DE:/germany|deutschland/i,FR:/france/i,NL:/netherlands|nederland/i,GB:/united kingdom|\buk\b|england|scotland/i,CH:/switzerland|schweiz|suisse/i};
const TECH_TITLE = /software|developer|entwickl|programmier|d[ée]veloppeu|devops|\bsre\b|full.?stack|front.?end|back.?end|\bdata\b|\bdaten|machine learning|\bai\b|\bki\b|cloud|\bit\b|informati|sysadmin|system.?administrat|netzwerk|cyber|security engineer|\bqa\b|platform engineer|\bios\b|android|ontwikkelaar/i;
const NOT_TECH_TITLE = /recruit|\bsales\b|account (executive|manager)|lawyer|legal|counsel|business develop|projektentwickl|personalentwickl|marketing|vertrieb|buchhalt|accountant|juriste|influencer|copywriter|steuerfach|growth/i;
function acceptsCountry(location,country){const value=String(location||"");return !value||/worldwide|anywhere|global/i.test(value)||COUNTRIES[country].remote.test(value)}
// O nome do país tem prioridade: "Frankfurt, Germany" não pode cair em outro país por causa da cidade.
function isInCountry(location,country){
 const value=String(location||""),named=Object.keys(COUNTRY_NAME).filter(code=>COUNTRY_NAME[code].test(value));
 return named.length?named.includes(country):COUNTRIES[country].local.test(value);
}
let arbeitnowCache = null;
let arbeitnowFetchedAt = 0;
let remotiveCache = null;
let remotiveFetchedAt = 0;
function one(value){return Array.isArray(value)?value[0]:value}
function normalizedText(value){return(Array.isArray(value)?value.join(" "):String(value||"")).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim()}
function normalizeSeniority(value,title=""){
 const titleText=normalizedText(title);
 const tagText=normalizedText(value);
 if(/senior|\bsr\b|lead|principal|staff/.test(titleText))return "Senior";
 if(/mid-level|mid level|\bmid\b|pleno/.test(titleText))return "Mid-level";
 if(/entry-level|entry level|junior|\bjr\b|\bintern(?:ship)?\b|estagio|trainee/.test(titleText))return "Entry-level";
 if(/senior|\bsr\b|lead|principal|staff/.test(tagText))return "Senior";
 if(/mid-level|mid level|\bmid\b|pleno/.test(tagText))return "Mid-level";
 if(/entry-level|entry level|junior|\bjr\b|\bintern(?:ship)?\b|estagio|trainee/.test(tagText))return "Entry-level";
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
// Palavras curtas ("it", "ai", "go") só valem inteiras; as demais valem pelo começo.
function matchesTerm(content,term){return term.split(/\s+/).filter(Boolean).every(word=>{const safe=word.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");return new RegExp("(^|[^a-z0-9])"+safe+(word.length<=3?"($|[^a-z0-9])":"")).test(content)})}
function plainText(html){return String(html||"").replace(/<[^>]*>/g," ").replace(/&nbsp;/gi," ").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&quot;/gi,'"').replace(/&#0?39;/g,"'").replace(/&amp;/gi,"&").replace(/\s+/g," ").trim()}
function shorten(text){return text.length>1200?text.slice(0,1200).replace(/\s+\S*$/,"")+"…":text}
function arbeitnowSeniority(types){
 if(/student|praktikum|\bintern(ship)?\b|\bstage\b|ausbildung|apprentice|entry|berufseinstieg|debutant/.test(types))return "Entry-level";
 if(/\bmid\b|experienced|berufserfahren|experimente/.test(types))return "Mid-level";
 return "";
}
function arbeitnowEmployment(types){
 if(/praktikum|\bintern(ship)?\b|\bstage\b/.test(types))return "Intern";
 if(/freelanc|freiberuf|contractor|independant/.test(types))return "Contractor";
 if(/part.?time|teilzeit|working student|werkstudent|minijob/.test(types))return "Part Time";
 if(/full.?time|vollzeit/.test(types))return "Full Time";
 return "";
}
async function fetchArbeitnow(){
 if(arbeitnowCache&&Date.now()-arbeitnowFetchedAt<60*60*1000)return arbeitnowCache;
 const pages=await Promise.allSettled([1,2,3,4].map(async page=>{const response=await fetch("https://www.arbeitnow.com/api/job-board-api?page="+page,{headers:{accept:"application/json"},signal:AbortSignal.timeout(10000)});if(!response.ok)throw new Error("Arbeitnow respondeu "+response.status);return(await response.json()).data||[]}));
 const loaded=pages.filter(page=>page.status==="fulfilled");if(!loaded.length)throw new Error("Arbeitnow não respondeu");
 const jobs=loaded.flatMap(page=>page.value).filter(job=>job.slug&&job.title&&job.url).map(job=>{const types=normalizedText(job.job_types);return{guid:"arbeitnow-"+job.slug,title:job.title,companyName:job.company_name||"",excerpt:shorten(plainText(job.description)),categories:(job.tags||[]).filter(tag=>tag!=="Remote"),seniority:normalizeSeniority("",job.title)||arbeitnowSeniority(types),employmentType:arbeitnowEmployment(types),location:job.location||"",remote:Boolean(job.remote),pubDate:Number(job.created_at)||0,applicationLink:job.url,sourceUrl:job.url,sourceKey:"Arbeitnow"}});
 if(loaded.length===pages.length){arbeitnowCache=jobs;arbeitnowFetchedAt=Date.now()}
 return jobs;
}
async function searchArbeitnow(country,q){
 const terms=normalizedText(q).split(/[,;\n]+/).map(term=>term.trim()).filter(Boolean);
 return(await fetchArbeitnow()).filter(job=>isInCountry(job.location,country)&&(terms.length?terms.some(term=>matchesTerm(normalizedText([job.title,job.companyName,job.location,...job.categories]),term)):TECH_TITLE.test(job.title)&&!NOT_TECH_TITLE.test(job.title)));
}
async function fetchHimalayas(query,page,seniority,employmentType,country){
 const url=new URL("https://himalayas.app/jobs/api/search");url.searchParams.set("country",country);url.searchParams.set("q",query);url.searchParams.set("sort","recent");url.searchParams.set("page",String(page));url.searchParams.set("ai_training","hide");if(seniority)url.searchParams.set("seniority",seniority);if(employmentType)url.searchParams.set("employment_type",employmentType);
 const response=await fetch(url,{headers:{accept:"application/json"},signal:AbortSignal.timeout(10000)});if(!response.ok)throw new Error("Himalayas respondeu "+response.status);const payload=await response.json();
 return(payload.jobs||[]).filter(job=>job.guid&&job.title&&job.applicationLink&&(query||ROLE_PATTERN.test(job.title))).map(job=>({...job,seniority:normalizeSeniority(job.seniority,job.title),employmentType:normalizeEmployment(job.employmentType),sourceKey:"Himalayas",sourceUrl:"https://himalayas.app/jobs"}));
}
async function fetchRemotive(){
 if(remotiveCache&&Date.now()-remotiveFetchedAt<6*60*60*1000)return remotiveCache;
 const response=await fetch("https://remotive.com/api/remote-jobs?category=software-dev&limit=100",{headers:{accept:"application/json"},signal:AbortSignal.timeout(12000)});if(!response.ok)throw new Error("Remotive respondeu "+response.status);const payload=await response.json();
 remotiveCache=(payload.jobs||[]).filter(job=>REMOTIVE_CATEGORY.test(job.category||"")).map(job=>({guid:"remotive-"+job.id,title:job.title,companyName:job.company_name||"",excerpt:job.description||"",categories:[job.category||"Software development"],seniority:normalizeSeniority("",job.title),employmentType:normalizeEmployment(job.job_type),location:job.candidate_required_location||"Remoto",salaryText:job.salary||"",pubDate:job.publication_date?Math.floor(new Date(job.publication_date).getTime()/1000):0,applicationLink:job.url,sourceUrl:job.url,sourceKey:"Remotive"})).filter(job=>job.title&&job.applicationLink);
 remotiveFetchedAt=Date.now();return remotiveCache;
}
module.exports=async function handler(req,res){
 if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({error:"Método não permitido."})}
 const sourceInput=String(one(req.query.source)||"all"),source=["all","himalayas","remotive","arbeitnow"].includes(sourceInput)?sourceInput:"all";
 const countryInput=String(one(req.query.country)||"BR").toUpperCase(),country=Object.hasOwn(COUNTRIES,countryInput)?countryInput:"BR";
 const q=String(one(req.query.q)||"").trim().slice(0,200),pageInput=Number.parseInt(one(req.query.page)||"1",10),page=Number.isFinite(pageInput)?Math.min(Math.max(pageInput,1),10):1;
 const seniorityValue=String(one(req.query.seniority)||""),employmentValue=String(one(req.query.employment_type)||""),seniority=SENIORITY.has(seniorityValue)?seniorityValue:"",employmentType=EMPLOYMENT.has(employmentValue)?employmentValue:"";
 const queries=q?q.split(/[,;\n]+/).map(term=>term.trim()).filter(Boolean).slice(0,8):country==="BR"?DEFAULT_QUERIES:INTERNATIONAL_QUERIES;
 const tasks=[];
 if(source==="all"||source==="himalayas")tasks.push(Promise.all(queries.map(term=>fetchHimalayas(term,page,seniority,employmentType,country))).then(groups=>({source:"Himalayas",jobs:groups.flat(),hasMore:groups.some(group=>group.length>=20)})));
 if(source==="all"||source==="remotive")tasks.push(fetchRemotive().then(all=>{const jobs=all.filter(job=>acceptsCountry(job.location==="Remoto"?"":job.location,country));const terms=normalizedText(q).split(/[,;\n]+/).map(term=>term.trim()).filter(Boolean);const relevant=terms.length?jobs.filter(job=>{const content=normalizedText([job.title,job.companyName,job.excerpt,...(job.categories||[])].join(" "));return terms.some(term=>content.includes(term))}):jobs;return{source:"Remotive",jobs:relevant,hasMore:false}}));
 if((source==="all"||source==="arbeitnow")&&COUNTRIES[country].local)tasks.push(searchArbeitnow(country,q).then(jobs=>({source:"Arbeitnow",jobs,hasMore:false})));
 if(!tasks.length)return res.status(400).json({error:"A Arbeitnow não cobre este país."});
 const results=await Promise.allSettled(tasks),successful=results.filter(result=>result.status==="fulfilled");
 if(!successful.length)return res.status(502).json({error:"Não foi possível consultar as fontes de vagas agora."});
 const unique=new Map();successful.forEach(result=>result.value.jobs.forEach(job=>unique.set(job.guid,job)));
 const jobs=[...unique.values()].sort((a,b)=>Number(b.pubDate||0)-Number(a.pubDate||0));
 const hasMore=successful.some(result=>result.value.hasMore);
 const maxAge=source==="remotive"?"21600":"3600";
 res.setHeader("Cache-Control","public, s-maxage="+maxAge+", stale-while-revalidate="+maxAge);
 res.setHeader("Vercel-CDN-Cache-Control","public, s-maxage="+maxAge+", stale-while-revalidate="+maxAge);
 return res.status(200).json({source:successful.map(result=>result.value.source),country,fetchedAt:new Date().toISOString(),page,hasMore,sourcesFailed:results.length-successful.length,jobs});
};