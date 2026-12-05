// =====================================================================
// EXC PANELİ — api/send-self-report-reminder.js
// =====================================================================
// Panelde "Bu Hafta Eksik Olanlar" listesindeki "📨 Hatırlat" butonuyla
// tetiklenir — o etkinlik türü için hâlâ veri göndermemiş (ve Discord'u
// bağlı) üyelere bir DM atar. Otomatik (cron) DEĞİL, admin'in elle
// başlattığı bir aksiyon - zamanlama/kural konusunda liderlikten dönüş
// beklendiği için bilerek otomatikleştirilmedi (bkz. commit geçmişi).
//
// Yetki: panelde oturum açmış ADMİN'in Supabase access token'ı gerekir
// (bkz. api/read-screenshot.js'teki AYNI verifyAdmin deseni) - CRON_SECRET
// değil, çünkü bu artık cron'dan değil tarayıcıdan tetikleniyor.
//
// İkinci mod — { kind: "teamPower", memberIds: [...] }: Üyeler sayfasındaki
// "💪 Takım Gücü Hatırlatması" ile admin'in listeden SEÇTİĞİ üyelere "1. takım
// (S1) gücünü güncelle" DM'i atar. Ayrı bir fonksiyon dosyası açılmadı: proje
// Vercel Hobby planının 12 fonksiyon sınırına yakın. Discord ID'ler istemciden
// ALINMAZ, sadece üye id'leri gelir; ID'ler burada member_discord_ids'ten
// (service role) okunur.
// =====================================================================

const { sendDirectMessage } = require("./_lib/discordBot");
const { findMissingMembers } = require("./_lib/selfReportGaps");
const { EVENT_LABELS } = require("./_lib/eventTypes");
const { sbFetchAll } = require("./_lib/supabaseAdmin");

const SUPABASE_URL = process.env.SUPABASE_URL || "https://sbzctjpthorlypfrqgte.supabase.co";
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "sb_publishable_FNxETjiXZ4tiWqzgyR0vng_vKxGGSp9";

async function verifyAdmin(token) {
  if (!token) return false;
  const roleRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/current_user_role`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
    body: "{}"
  });
  if (!roleRes.ok) return false;
  const role = await roleRes.json().catch(() => null);
  return role === "admin";
}

const VALID_TYPES = new Set(["svs", "kod", "kodgvg", "stellar"]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TEAM_POWER_RECIPIENTS = 300;
// Oyuncuların paylaşılan site girişi — iki DM'in de sonuna eklenir (oyuncular siteyi
// bulmakta zorlanıyordu). Şifre KODDA TUTULMAZ: Vercel'deki PLAYER_SITE_PASSWORD ortam
// değişkeninden okunur (depoda/geçmişte kalmasın, değişince sadece Vercel güncellensin).
// Değişken yoksa şifre satırı yazılmaz, mesaj yine gider.
const SITE_URL = "https://exc-panel.vercel.app/panel/";
const SITE_USERNAME = "exc";

function siteLoginBlock() {
  const lines = ["", `🌐 **Website:** ${SITE_URL}`, `👤 **Username:** \`${SITE_USERNAME}\``];
  const password = (process.env.PLAYER_SITE_PASSWORD || "").trim();
  if (password) lines.push(`🔑 **Password:** ${password.includes("`") ? password : "`" + password + "`"}`);
  return lines.join("\n");
}

// İngilizce — lonca içi ortak iletişim dili (bkz. cron-reminder.js).
function teamPowerDm() {
  return [
    "💪 **Time to update your Team 1 (S1) power!**",
    "Please send a screenshot of your **Team 1** screen, either way works:",
    "• **Discord:** use `/suggest-team-power` (in the server or right here in DM)",
    "• **Website:** log in below → **Members** → **📸 Add Team Power**",
    siteLoginBlock(),
    "",
    "Thank you! 🙏"
  ].join("\n");
}

function participationDm(label) {
  return [
    `⏰ Looks like you haven't reported your **${label}** participation yet. Send a screenshot, either way works:`,
    "• **Discord:** use `/report-participation` (in the server or right here in DM)",
    "• **Website:** log in below → **Events** → **📸 Report Your Participation**",
    siteLoginBlock()
  ].join("\n");
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tek bir DM; Discord hız sınırına (HTTP 429) takılırsa bir kez bekleyip tekrar dener. */
async function sendWithRetry(discordId, content) {
  try {
    await sendDirectMessage(discordId, content);
  } catch (error) {
    if (!/HTTP 429/.test(String(error && error.message))) throw error;
    await sleep(2000);
    await sendDirectMessage(discordId, content);
  }
}

/** Seçilen üyelere takım gücü hatırlatma DM'i atar — küçük gruplar hâlinde, Discord hız sınırına takılmamak için. */
async function handleTeamPowerReminder(memberIds, res) {
  if (!Array.isArray(memberIds) || !memberIds.length || memberIds.length > MAX_TEAM_POWER_RECIPIENTS || !memberIds.every((id) => typeof id === "string" && UUID_RE.test(id))) {
    res.status(400).json({ error: "Geçersiz üye listesi." });
    return;
  }
  const idList = [...new Set(memberIds)].join(",");
  const [members, discordRows] = await Promise.all([
    sbFetchAll(`members?id=in.(${idList})&select=id,name,is_old,is_migrated`),
    sbFetchAll(`member_discord_ids?member_id=in.(${idList})&select=member_id,discord_id`)
  ]);
  const discordByMember = {};
  discordRows.forEach((row) => { discordByMember[row.member_id] = row.discord_id; });
  // Eski/göç etmiş üyelere ve Discord ID'si olmayanlara gönderilmez.
  const active = members.filter((m) => !m.is_old && !m.is_migrated);
  const recipients = active.filter((m) => discordByMember[m.id]);
  const skipped = active.filter((m) => !discordByMember[m.id]).map((m) => m.name);

  const dmText = teamPowerDm();
  const failures = [];
  const CHUNK = 5;
  for (let i = 0; i < recipients.length; i += CHUNK) {
    const chunk = recipients.slice(i, i + CHUNK);
    const results = await Promise.allSettled(chunk.map((m) => sendWithRetry(discordByMember[m.id], dmText)));
    results.forEach((r, j) => {
      if (r.status === "rejected") failures.push({ name: chunk[j].name, error: (r.reason && r.reason.message) || String(r.reason) });
    });
    if (i + CHUNK < recipients.length) await sleep(300);
  }
  failures.forEach((f) => console.error(`[send-self-report-reminder] Takım gücü DM hatası (${f.name}):`, f.error));
  res.status(200).json({ ok: true, attempted: recipients.length, failed: failures.length, failures, skipped });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    const isAdmin = await verifyAdmin(token);
    if (!isAdmin) {
      res.status(403).json({ error: "Bu işlem için yönetici oturumu gerekli." });
      return;
    }

    if (!process.env.DISCORD_BOT_TOKEN) {
      res.status(500).json({ error: "Sunucuda DISCORD_BOT_TOKEN tanımlı değil." });
      return;
    }

    const { type, kind, memberIds } = req.body || {};
    if (kind === "teamPower") {
      await handleTeamPowerReminder(memberIds, res);
      return;
    }
    if (!VALID_TYPES.has(type)) {
      res.status(400).json({ error: "Geçersiz etkinlik türü." });
      return;
    }

    const { week, missing } = await findMissingMembers(type);
    if (!week || !missing.length) {
      res.status(200).json({ ok: true, attempted: 0, failed: 0 });
      return;
    }

    const label = EVENT_LABELS[type] || type;
    const dmText = participationDm(label);
    const results = await Promise.allSettled(missing.map((m) => sendDirectMessage(m.discordId, dmText)));
    // Her hata, hangi üye için olduğuyla birlikte admin'e dönülür - sadece
    // başarısızlık SAYISI değil, SEBEBİ de panelde görünsün diye (ör.
    // "kullanıcı sunucu üyelerinden DM kabul etmiyor" gibi Discord'un kendi
    // hata mesajı).
    const failures = results
      .map((r, i) => (r.status === "rejected" ? { name: missing[i].name, error: (r.reason && r.reason.message) || String(r.reason) } : null))
      .filter(Boolean);
    failures.forEach((f) => console.error(`[send-self-report-reminder] DM hatası (${f.name}):`, f.error));

    res.status(200).json({ ok: true, attempted: missing.length, failed: failures.length, failures });
  } catch (error) {
    console.error("[send-self-report-reminder] Beklenmeyen hata:", error);
    res.status(500).json({ error: "Beklenmeyen bir hata oluştu: " + (error && error.message ? error.message : String(error)) });
  }
};
