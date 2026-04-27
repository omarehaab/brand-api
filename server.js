const express = require("express");
const axios = require("axios");
const cors = require("cors");
const dns = require("dns").promises;

const app = express();

app.use(cors());
app.use(express.json());

/* -----------------------------
   CORE CHECK FUNCTIONS
------------------------------*/

async function checkUsername(url) {
  try {
    const res = await axios.get(url, {
      timeout: 5000,
      validateStatus: () => true,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
      },
    });

    if (res.status === 404) return "available";
    if (res.status === 200) return "taken";

    return "unknown";
  } catch {
    return "unknown";
  }
}

/* -----------------------------
   DOMAIN CHECK (IMPROVED)
------------------------------*/

async function checkDomain(domain) {
  try {
    await dns.resolve(domain);
    return "taken";
  } catch {
    return "available";
  }
}

/* -----------------------------
   BRAND INTELLIGENCE
------------------------------*/

function brandScore(name) {
  let score = 50;

  if (name.length >= 3 && name.length <= 8) score += 20;
  if (!/[0-9]/.test(name)) score += 10;
  if (!name.includes("_")) score += 10;
  if (name.length > 12) score -= 15;
  if (/^[a-zA-Z]+$/.test(name)) score += 10;

  return Math.max(0, Math.min(100, score));
}

function startupReadiness(domainAvailable, score) {
  if (domainAvailable === "available" && score >= 75) return "high";
  if (score >= 50) return "medium";
  return "low";
}

/* -----------------------------
   SMART SUGGESTIONS
------------------------------*/

function generateSuggestions(name) {
  const prefixes = ["get", "try", "use", "go", "meet"];
  const suffixes = ["app", "hub", "io", "ai", "hq", "labs"];

  const results = [];

  prefixes.forEach((p) => results.push(p + name));
  suffixes.forEach((s) => results.push(name + s));

  results.push(name + "official");
  results.push(name + "x");

  return results.slice(0, 10);
}

/* -----------------------------
   MAIN CHECK ROUTE
------------------------------*/

app.get("/check", async (req, res) => {
  const username = req.query.username;

  if (!username) {
    return res.status(400).json({ error: "Missing username parameter" });
  }

  const checks = await Promise.all([
    checkUsername(`https://github.com/${username}`),
    checkUsername(`https://www.instagram.com/${username}/`),
    checkUsername(`https://www.tiktok.com/@${username}`),
    checkUsername(`https://www.youtube.com/@${username}`),
    checkUsername(`https://x.com/${username}`),
    checkDomain(`${username}.com`),
  ]);

  const platforms = {
    github: checks[0],
    instagram: checks[1],
    tiktok: checks[2],
    youtube: checks[3],
    x: checks[4],
  };

  const domain = checks[5];

  const availableCount = Object.values(platforms).filter(
    (v) => v === "available"
  ).length;

  const socialConsistency = Math.round((availableCount / 5) * 100);

  const score = brandScore(username);
  const readiness = startupReadiness(domain, score);

  res.json({
    username,

    platforms,

    domain: {
      com: domain,
    },

    metrics: {
      brandScore: score,
      socialConsistency,
      startupReadiness: readiness,
    },

    suggestions: generateSuggestions(username),
  });
});

/* -----------------------------
   BULK CHECK (IMPORTANT FOR SCALE)
------------------------------*/

app.post("/bulk-check", async (req, res) => {
  const { names } = req.body;

  if (!names || !Array.isArray(names)) {
    return res.status(400).json({ error: "Send { names: [] }" });
  }

  const results = await Promise.all(
    names.map(async (name) => {
      const domain = await checkDomain(`${name}.com`);
      const score = brandScore(name);

      return {
        name,
        domain,
        brandScore: score,
        startupReadiness: startupReadiness(domain, score),
      };
    })
  );

  res.json({ results });
});

/* -----------------------------
   SERVER START
------------------------------*/

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`API running on port ${PORT}`);
});