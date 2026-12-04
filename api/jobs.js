const DEFAULT_QUERIES = [
  "software engineer",
  "software developer",
  "desenvolvedor",
  "programador",
  "full stack developer"
];

const ROLE_PATTERN = /software engineer|software developer|software development engineer|developer|desenvolvedor|programador|programmer|full.?stack|front.?end|back.?end|mobile developer|engenheir[oa].{0,20}(software|desenvolvimento)/i;
const SENIORITY = new Set(["Entry-level", "Mid-level", "Senior", "Manager", "Director", "Executive"]);
const EMPLOYMENT = new Set(["Full Time", "Part Time", "Contractor", "Temporary", "Intern", "Volunteer", "Other"]);

function one(value) {
  return Array.isArray(value) ? value[0] : value;
}

async function fetchPage(query, page, seniority, employmentType) {
  const url = new URL("https://himalayas.app/jobs/api/search");
  url.searchParams.set("country", "BR");
  url.searchParams.set("q", query);
  url.searchParams.set("sort", "recent");
  url.searchParams.set("page", String(page));
  url.searchParams.set("ai_training", "hide");
  if (seniority) url.searchParams.set("seniority", seniority);
  if (employmentType) url.searchParams.set("employment_type", employmentType);

  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("Fonte de vagas respondeu " + response.status);
  return response.json();
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const q = String(one(req.query.q) || "").trim().slice(0, 80);
  const pageNumber = Number.parseInt(one(req.query.page) || "1", 10);
  const page = Number.isFinite(pageNumber) ? Math.min(Math.max(pageNumber, 1), 10) : 1;
  const seniorityInput = String(one(req.query.seniority) || "");
  const employmentInput = String(one(req.query.employment_type) || "");
  const seniority = SENIORITY.has(seniorityInput) ? seniorityInput : "";
  const employmentType = EMPLOYMENT.has(employmentInput) ? employmentInput : "";
  const queries = q ? [q] : DEFAULT_QUERIES;

  const results = await Promise.allSettled(
    queries.map((term) => fetchPage(term, page, seniority, employmentType))
  );
  const successful = results.filter((result) => result.status === "fulfilled");
  if (successful.length === 0) {
    return res.status(502).json({
      error: "Não foi possível consultar a fonte de vagas agora.",
      source: "Himalayas"
    });
  }

  const unique = new Map();
  for (const result of successful) {
    const payload = result.value;
    for (const job of payload.jobs || []) {
      if (!job.guid || !job.title || !job.applicationLink || !ROLE_PATTERN.test(job.title)) continue;
      const expiry = job.expiryDate ? Number(job.expiryDate) * 1000 : 0;
      if (expiry && expiry < Date.now()) continue;
      unique.set(job.guid, job);
    }
  }

  const jobs = [...unique.values()].sort(
    (a, b) => Number(b.pubDate || 0) - Number(a.pubDate || 0)
  );

  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=3600");
  res.setHeader("Vercel-CDN-Cache-Control", "public, s-maxage=3600, stale-while-revalidate=3600");
  return res.status(200).json({
    source: "Himalayas",
    fetchedAt: new Date().toISOString(),
    page,
    pagesWithResults: successful.length,
    pagesFailed: results.length - successful.length,
    jobs
  });
};
