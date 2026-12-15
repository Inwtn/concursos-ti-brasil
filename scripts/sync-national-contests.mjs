import fs from "node:fs";
import path from "node:path";

const FEED_URL = "https://www.vagalix.com.br/dados/concursos-abertos.json";
const USER_AGENT = "Mozilla/5.0 (compatible; RadarConcursos/1.0; +https://concursos-ti-brasil.vercel.app)";
const OUTPUT = process.argv[2] || "data/national-contests.json";
const CONCURRENCY = 6;
const TIMEOUT_MS = 18000;

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
function textCells(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(x => x.trim().replace(/<[^>]+>/g, "").replace(/\*\*/g, ""));
}
function parseTables(markdown) {
  const rows = [];
  let header = null;
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.trim().startsWith("|")) {
      if (!line.trim()) header = null;
      continue;
    }
    const cells = textCells(line);
    const n = cells.map(normalize);
    const titleIndex = n.findIndex(x => /^(cargo|cargo\/ocupacao|cargo ocupacao|vaga|funcao|funcao\/cargo)$/.test(x));
    const reqIndex = n.findIndex(x => /requisito|escolaridade|formacao/.test(x));
    if (titleIndex >= 0 && reqIndex >= 0) {
      header = { names: n, titleIndex, reqIndex };
      continue;
    }
    if (!header || cells.length < header.names.length || /^[-: ]+$/.test(cells.join(""))) continue;
    const get = patterns => {
      const idx = header.names.findIndex(name => patterns.some(pattern => pattern.test(name)));
      return idx >= 0 ? (cells[idx] || "") : "";
    };
    const title = cells[header.titleIndex] || "";
    const requirement = cells[header.reqIndex] || "";
    if (!title) continue;
    rows.push({
      title,
      requirement,
      vacancies: get([/vagas?/, /quantidade/]),
      salary: get([/salario/, /remuneracao/, /vencimento/]),
      workload: get([/jornada/, /carga horaria/, /horas/]),
      duties: get([/atribuicoes/, /atividades/, /descricao do cargo/, /resumo das atividades/])
    });
  }
  return rows;
}
function formatDate(value) {
  if (!value) return "";
  const parts = value.split("-");
  return parts.length === 3 ? parts[2] + "/" + parts[1] + "/" + parts[0] : value;
}
function classify(job) {
  const title = normalize(job.title);
  const requirement = normalize(job.requirement);
  const pharmacyTitle = /\b(farmaceutico|farmaceutica|farmacia)\b/.test(title);
  const pharmacyAccepted = /\bfarmacia\b|\bfarmaceutic[oa]\b/.test(requirement);
  const journalismTitle = /\b(jornalista|jornalismo)\b/.test(title);
  const technologyTitle = /\b(ti|tic)\b|tecnologia da informacao|informatica|sistemas de informacao|analista de sistemas|desenvolvedor|desenvolvimento de sistemas|programador|programacao|engenheiro de software|engenharia de software|infraestrutura de redes|suporte de ti|ciencia da computacao|computacao|ciencia de dados|analista de dados|engenharia de dados|seguranca da informacao|pericia digital|forense digital/.test(title);
  const journalismAccepted = /\bjornalismo\b|\bjornalista\b/.test(requirement);
  const adsAccepted = /analise.{0,40}desenvolvimento.{0,40}de sistemas|\bads\b/.test(requirement);
  const anyDegree = /qualquer (curso )?(area|curso|graduacao|formacao)|curso superior.{0,50}qualquer|graduacao.{0,50}qualquer|nivel superior.{0,50}qualquer|superior completo.{0,50}qualquer/.test(requirement);
  const relatedIT = /(tecnologia da informacao|informatica|computacao|sistemas de informacao|analise e desenvolvimento de sistemas).{0,70}(areas? correlatas?|areas? afins?|areas? relacionadas?)/.test(requirement);
  if (pharmacyTitle || pharmacyAccepted) return { category: "farmacia", matchType: "farmacia", matchLabel: "Cargo de Farmácia", acceptedEducationTags: ["Farmácia"] };
  if (journalismTitle) return { category: "jornalismo", matchType: "jornalismo", matchLabel: "Cargo de Jornalismo", acceptedEducationTags: ["Jornalismo"] };
  if (technologyTitle) return {
    category: "tecnologia",
    matchType: "tecnologia",
    matchLabel: adsAccepted ? "ADS citado no requisito" : anyDegree ? "Qualquer curso superior" : "Confira a formação no edital",
    acceptedEducationTags: ["Tecnologia", ...(adsAccepted ? ["ADS"] : [])]
  };
  if (journalismAccepted || adsAccepted || anyDegree || relatedIT) {
    const tags = [];
    if (journalismAccepted) tags.push("Jornalismo");
    if (adsAccepted) tags.push("ADS");
    if (anyDegree) tags.push("Qualquer curso superior");
    if (relatedIT) tags.push("ADS? confirmar com a banca");
    const matchType = anyDegree ? "any_degree" : relatedIT && !adsAccepted && !journalismAccepted ? "manual_review" : journalismAccepted && adsAccepted ? "journalism_ads" : journalismAccepted ? "journalism" : adsAccepted ? "ads" : "manual_review";
    const matchLabel = anyDegree ? "Qualquer curso superior" : relatedIT && !adsAccepted && !journalismAccepted ? "Revisar equivalência do curso" : journalismAccepted && adsAccepted ? "Aceita Jornalismo e ADS" : journalismAccepted ? "Aceita Jornalismo" : adsAccepted ? "Aceita ADS" : "Revisar equivalência do curso";
    return { category: "outros", matchType, matchLabel, acceptedEducationTags: tags, pharmacyEligible: anyDegree };
  }
  return null;
}
async function fetchText(url, accept) {
  const response = await fetch(url, {
    headers: { "user-agent": USER_AGENT, accept: accept || "text/markdown" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: "error"
  });
  if (!response.ok) throw new Error("HTTP " + response.status + " para " + url);
  return response.text();
}
async function mapLimit(items, limit, mapper) {
  const output = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      try { output[index] = await mapper(items[index]); }
      catch (error) { output[index] = { _error: String(error?.message || error) }; }
    }
  }));
  return output;
}
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const existing = fs.existsSync(OUTPUT) ? JSON.parse(fs.readFileSync(OUTPUT, "utf8")) : null;
const feed = JSON.parse(await fetchText(FEED_URL, "application/json"));
const referenceDate = feed.data_referencia;
if (!isoDate.test(referenceDate) || !Array.isArray(feed.concursos) || !feed.concursos.length) {
  throw new Error("A fonte não entregou uma lista de concursos válida. Base anterior preservada.");
}
if (existing?.referenceDate && referenceDate < existing.referenceDate) {
  throw new Error("A fonte entregou uma data anterior à base em produção. Base anterior preservada.");
}
const open = feed.concursos.filter(item => isoDate.test(item.inscricao_fim) && item.inscricao_fim >= referenceDate);
if (!open.length) throw new Error("Nenhum prazo vigente reconhecido na fonte. Base anterior preservada.");
const details = await mapLimit(open, CONCURRENCY, async item => {
  const markdownUrl = new URL(item.url);
  if (markdownUrl.origin !== new URL(FEED_URL).origin || !/^\/concurso\/[a-z0-9-]+\/?$/.test(markdownUrl.pathname)) {
    throw new Error("Endereço de ficha fora do catálogo do Vagalix");
  }
  markdownUrl.pathname = markdownUrl.pathname.replace(/\/$/, "") + "/index.md";
  markdownUrl.search = "";
  markdownUrl.hash = "";
  const markdown = await fetchText(markdownUrl.href);
  return { item, roles: parseTables(markdown) };
});
const records = [];
const missingOrganizations = new Set();
let errors = 0;
for (const [index, detail] of details.entries()) {
  if (detail?._error || !detail?.roles.length) {
    missingOrganizations.add(normalize(open[index].orgao));
    if (detail?._error) {
      errors++;
      console.warn(detail._error);
    }
  }
}
if (errors > Math.floor(open.length / 4) || !details.some(detail => detail?.roles?.length)) {
  throw new Error("Falha na leitura dos cargos da fonte. Base anterior preservada.");
}
for (const detail of details) {
  if (!detail || detail._error) continue;
  for (const role of detail.roles) {
    const match = classify(role);
    if (!match) continue;
    const official = String(detail.item.edital_url || "");
    const source = /^https?:\/\/[^\s]+$/i.test(official) ? official : detail.item.url;
    const salary = role.salary || (detail.item.salario_min != null && detail.item.salario_max != null
      ? (detail.item.salario_min === detail.item.salario_max ? "Faixa do edital: R$ " + detail.item.salario_min : "Faixa do edital: R$ " + detail.item.salario_min + " a R$ " + detail.item.salario_max)
      : "Consulte o edital");
    const vacancies = role.vacancies || (detail.item.cadastro_reserva ? "Cadastro de reserva; consulte o edital por cargo" : detail.item.vagas != null ? "Total do concurso: " + detail.item.vagas + "; consulte o edital por cargo" : "Consulte o edital");
    const dateParts = [];
    if (detail.item.inscricao_inicio || detail.item.inscricao_fim) dateParts.push("Inscrições: " + formatDate(detail.item.inscricao_inicio) + " a " + formatDate(detail.item.inscricao_fim));
    if (detail.item.prova) dateParts.push("Prova: " + formatDate(detail.item.prova));
    records.push({
      category: match.category,
      region: String(detail.item.uf || "BR").toLowerCase(),
      ufs: detail.item.uf ? [detail.item.uf] : [],
      fit: /ensino medio|nivel medio|curso tecnico/.test(normalize(role.requirement)) && !/superior|graduacao/.test(normalize(role.requirement)) ? "before" : "after",
      status: "aberto",
      label: "Inscrições abertas",
      title: role.title,
      org: detail.item.orgao,
      city: [detail.item.cidade, detail.item.uf].filter(Boolean).join(" · ") || "Brasil",
      date: dateParts.join(" · ") || "Confira o cronograma no edital",
      startDate: detail.item.inscricao_inicio || "",
      deadlineDate: detail.item.inscricao_fim || "",
      salary,
      bank: detail.item.banca || "Não informada",
      vacancies,
      sphere: detail.item.esfera || "Consulte o edital",
      education: role.requirement || "Consulte o edital para a formação exigida.",
      areas: match.acceptedEducationTags,
      duties: role.duties || "Atribuições completas não constam no resumo nacional; consulte o edital oficial.",
      completed: "unknown",
      completedLabel: "Consultar edital",
      completedDetail: "Confira no edital quando comprovar a formação exigida.",
      source,
      sourceLabel: source === official ? "Edital / página oficial" : "Ficha da fonte · consulte o edital",
      acceptedEducationTags: match.acceptedEducationTags,
      matchType: match.matchType,
      matchLabel: match.matchLabel,
      manualReview: match.matchType === "manual_review",
      editalText: role.requirement || "Requisito de formação não identificado no resumo automático; consulte o edital.",
      nationalSource: "Vagalix · fontes oficiais"
    });
  }
}
if (!records.length) throw new Error("Nenhum cargo compatível reconhecido. Base anterior preservada.");
const compactFields = ["category", "region", "fit", "pharmacyEligible", "startDate", "deadlineDate", "title", "org", "city", "date", "salary", "bank", "vacancies", "sphere", "education", "areas", "duties", "source", "sourceLabel", "matchLabel"];
const keyFor = job => [job.region, job.org, job.title].map(normalize).join("|");
const combined = new Map();
for (const job of existing?.records || []) {
  if (job.deadlineDate >= referenceDate && missingOrganizations.has(normalize(job.org))) {
    combined.set(keyFor(job), job);
  }
}
for (const job of records) {
  const compact = Object.fromEntries(compactFields.filter(key => job[key] != null && job[key] !== "").map(key => [key, job[key]]));
  combined.set(keyFor(compact), compact);
}
const compactRecords = [...combined.values()].sort((a, b) => keyFor(a).localeCompare(keyFor(b), "pt-BR"));
const output = {
  source: "Vagalix",
  sourceUrl: "https://www.vagalix.com.br/dados/",
  license: "CC BY 4.0",
  attribution: "Fonte: Vagalix (vagalix.com.br), dados abertos sob licença CC BY 4.0",
  referenceDate,
  updatedAt: feed.atualizado_em || new Date().toISOString(),
  openContestsReviewed: open.length,
  detailPagesFailed: errors,
  records: compactRecords
};
fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
const pending = OUTPUT + ".tmp";
fs.writeFileSync(pending, JSON.stringify(output) + "\n");
fs.renameSync(pending, OUTPUT);
console.log(JSON.stringify({ referenceDate, openContestsReviewed: open.length, detailPagesFailed: errors, records: records.length, byCategory: records.reduce((acc, item) => (acc[item.category] = (acc[item.category] || 0) + 1, acc), {}) }));

