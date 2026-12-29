const form = document.querySelector("#filters");
const search = document.querySelector("#search");
const area = document.querySelector("#area");
const kind = document.querySelector("#kind");
const state = document.querySelector("#state");
const situation = document.querySelector("#situation");
const statusLine = document.querySelector("#results-status");
const results = document.querySelector("#results");
const template = document.querySelector("#opportunity");
const resultCount = document.querySelector("#result-count");
const chipClass = { open: "aberto", upcoming: "previsto", check: "encerrado" };

const kindLabels = {
  vaga: "Vaga profissional",
  plantao: "Plantão",
  programa: "Aprimoramento",
  estagio: "Estágio / vivência",
  concurso: "Concurso público"
};
const statusLabels = {
  open: "Inscrições abertas",
  upcoming: "Abre em breve",
  check: "Confira disponibilidade"
};
const dateFormats = new Map();
const formatDate = date => date.split("-").reverse().join("/");
const normalize = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
let opportunities = [];

function statusOf(job, now) {
  const zone = job.timeZone || "America/Sao_Paulo";
  if (!dateFormats.has(zone)) {
    dateFormats.set(zone, new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone, dateStyle: "short", timeStyle: "short", hourCycle: "h23"
    }));
  }
  const [today, currentTime] = dateFormats.get(zone).format(now).split(" ");
  const opening = job.startDate && job.startDate + "T" + (job.startTime || "00:00");
  const closing = job.deadline && job.deadline + "T" + (job.deadlineTime || "23:59");
  const current = today + "T" + currentTime;
  if ((closing && current > closing) || (job.listedUntil && today > job.listedUntil)) return null;
  if (opening && current < opening) return "upcoming";
  return job.deadline ? "open" : "check";
}

function renderRow(job, status) {
  const row = template.content.firstElementChild.cloneNode(true);
  const set = (selector, value) => { row.querySelector(selector).textContent = value; };
  set(".status", statusLabels[status]);
  row.querySelector(".status").dataset.status = status;
  row.querySelector(".status").classList.add(chipClass[status]);
  set(".title", job.title);
  set(".organization", job.organization);
  set(".kind", [kindLabels[job.kind], job.contract].filter(Boolean).join(", "));
  row.querySelector(".specialty").hidden = !job.imaging;
  set(".location", job.city + ", " + job.state);
  const zoneNote = job.timeZone && job.timeZone !== "America/Sao_Paulo" ? " (hora local)" : "";
  set(".date-open", job.startDate ? (status === "upcoming" ? "Abre " : "Desde ") + formatDate(job.startDate) + (job.startTime ? " às " + job.startTime + zoneNote : "") : "");
  set(".date-close", job.deadline ? "Até " + formatDate(job.deadline) + (job.deadlineTime ? " às " + job.deadlineTime + zoneNote : "") : "Prazo não divulgado");
  set(".pay", job.pay || "Não informada");
  set(".requirements", job.requirements);
  set(".details p", job.description || "");
  row.querySelector(".details").hidden = !job.description;
  const link = row.querySelector("a.source");
  link.href = job.source;
  link.querySelector(".source-label").textContent = job.sourceLabel || (job.kind === "concurso" || job.kind === "programa" ? "Ver edital / seleção" : "Ver anúncio");
  set(".verification", "Conferida em " + formatDate(job.verified));
  return row;
}

function render() {
  const now = new Date();
  const query = normalize(search.value.trim());
  const rows = opportunities.map(job => ({ job, status: statusOf(job, now) })).filter(({ job, status }) =>
    status &&
    (!area.value || job.imaging) &&
    (!kind.value || job.kind === kind.value) &&
    (!state.value || job.state === state.value) &&
    (!situation.value || status === situation.value) &&
    (!query || normalize([job.title, job.organization, job.city, job.state, job.description, job.requirements].join(" ")).includes(query))
  );
  rows.sort((a, b) => Number(b.job.imaging) - Number(a.job.imaging) ||
    (a.status === "upcoming" ? a.job.startDate : a.job.deadline || "9999")
      .localeCompare(b.status === "upcoming" ? b.job.startDate : b.job.deadline || "9999"));

  const open = rows.filter(({ status }) => status === "open").length;
  const states = new Set(rows.map(({ job }) => job.state)).size;
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
  statusLine.textContent = rows.length
    ? plural(rows.length, "oportunidade", "oportunidades") + ", " + plural(open, "com inscrições abertas", "com inscrições abertas") + ", em " + plural(states, "UF", "UFs") + "."
    : "Nenhuma oportunidade corresponde aos filtros. Tente outro estado ou limpe os filtros.";
  resultCount.textContent = plural(rows.length, "oportunidade", "oportunidades");
  results.replaceChildren(...rows.map(({ job, status }) => renderRow(job, status)));
}

async function loadOpportunities() {
  try {
    const response = await fetch("./data/vet-jobs.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const { jobs } = await response.json();
    opportunities = jobs.filter(job => URL.canParse(job.source) && new URL(job.source).protocol === "https:");
    for (const uf of [...new Set(opportunities.map(job => job.state))].sort()) {
      state.add(new Option(uf, uf));
    }
    const filters = new URLSearchParams(location.search);
    for (const [control, parameter] of [[area, "area"], [kind, "tipo"], [state, "uf"], [situation, "situacao"]]) {
      const value = filters.get(parameter);
      if (Array.from(control.options).some(option => option.value === value)) control.value = value;
    }
    form.addEventListener("submit", event => event.preventDefault());
    form.addEventListener("input", render);
    document.querySelector("#clear-filters").addEventListener("click", () => { form.reset(); render(); });
    if (matchMedia("(max-width:760px)").matches) document.querySelector("#filters-box").open = false;
    render();
  } catch {
    statusLine.textContent = "As vagas não carregaram. Recarregue a página para tentar novamente.";
  }
}

loadOpportunities();
