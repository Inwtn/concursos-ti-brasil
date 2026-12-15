const form = document.querySelector("#filters");
const search = document.querySelector("#search");
const area = document.querySelector("#area");
const kind = document.querySelector("#kind");
const state = document.querySelector("#state");
const statusLine = document.querySelector("#results-status");
const results = document.querySelector("#results");
const template = document.querySelector("#opportunity");

const kindLabels = {
  vaga: "Vaga profissional",
  plantao: "Plantão",
  programa: "Aprimoramento",
  estagio: "Estágio"
};
const localDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });
const displayDate = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });
const formatDate = date => displayDate.format(new Date(date + "T12:00:00Z"));
const normalize = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
let opportunities = [];

function addTag(list, label, className) {
  const tag = document.createElement("li");
  tag.textContent = label;
  if (className) tag.className = className;
  list.append(tag);
}

function addDetail(list, label, value) {
  if (!value) return;
  const row = document.createElement("div");
  const term = document.createElement("dt");
  const description = document.createElement("dd");
  term.textContent = label;
  description.textContent = value;
  row.append(term, description);
  list.append(row);
}

function renderCard(job, today) {
  const card = template.content.firstElementChild.cloneNode(true);
  const tags = card.querySelector(".tags");
  const upcoming = job.startDate && job.startDate > today;
  addTag(tags, kindLabels[job.kind]);
  if (job.imaging) {
    card.dataset.image = "";
    addTag(tags, "Diagnóstico por imagem", "specialty");
  }
  addTag(tags, upcoming ? "Inscrições em breve" : job.deadline ? "Candidaturas abertas" : "Confira disponibilidade");

  card.querySelector("h2").textContent = job.title;
  card.querySelector(".meta").textContent = [job.organization, job.city + " / " + job.state, job.contract].filter(Boolean).join(" · ");
  const details = card.querySelector("dl");
  const deadline = job.deadline ? "até " + formatDate(job.deadline) + (job.deadlineTime ? " às " + job.deadlineTime : "") : "prazo não informado";
  addDetail(details, "Inscrições", upcoming ? "A partir de " + formatDate(job.startDate) + ", " + deadline : deadline);
  addDetail(details, "Remuneração", job.pay || "Não informada");
  addDetail(details, "Requisitos", job.requirements);
  addDetail(details, "Sobre a oportunidade", job.description);
  card.querySelector("a").href = job.source;
  card.querySelector(".verification").textContent = "Conferida em " + formatDate(job.verified);
  return card;
}

function render() {
  const today = localDate.format(new Date());
  const query = normalize(search.value.trim());
  const rows = opportunities.filter(job =>
    (job.deadline || job.listedUntil || "9999-12-31") >= today &&
    (!area.value || job.imaging) &&
    (!kind.value || job.kind === kind.value) &&
    (!state.value || job.state === state.value) &&
    (!query || normalize([job.title, job.organization, job.city, job.state, job.description, job.requirements].join(" ")).includes(query))
  );
  rows.sort((a, b) => Number(b.imaging) - Number(a.imaging) || (a.deadline || "9999").localeCompare(b.deadline || "9999"));
  statusLine.textContent = rows.length ? rows.length + (rows.length === 1 ? " oportunidade" : " oportunidades") : "Nenhuma oportunidade disponível corresponde aos filtros.";
  results.replaceChildren(...rows.map(job => renderCard(job, today)));
}

async function loadOpportunities() {
  try {
    const response = await fetch("./data/vet-jobs.json");
    if (!response.ok) throw new Error("HTTP " + response.status);
    const { jobs } = await response.json();
    opportunities = jobs.filter(job => URL.canParse(job.source) && new URL(job.source).protocol === "https:");
    for (const uf of [...new Set(opportunities.map(job => job.state))].sort()) {
      state.add(new Option(uf, uf));
    }
    form.addEventListener("submit", event => event.preventDefault());
    form.addEventListener("input", render);
    render();
  } catch {
    statusLine.textContent = "As vagas não carregaram. Recarregue a página para tentar novamente.";
  }
}

loadOpportunities();
