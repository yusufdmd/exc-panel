// =====================================================================
// EXC PANELİ — api/discord-interactions.js
// =====================================================================
// Discord'un TÜM slash komut etkileşimleri için POST attığı tek webhook
// hedefi (Discord Developer Portal > Application > General Information >
// "Interactions Endpoint URL"). Proje tamamen sunucusuz olduğu için
// klasik "gateway" botu (7/24 bağlı, DM'leri dinleyen) kurulmuyor —
// bunun yerine Discord'un webhook tabanlı Interactions modeli kullanılır,
// tıpkı diğer tüm Vercel fonksiyonlarımız gibi.
//
// İki komut var: "/report-participation" — bir oyuncu kendi ekran görüntüsünü
// ekleyerek haftalık etkinlik katılımını bildirir, "/suggest-name" — bir
// isim değişikliği önerir (panildeki aynı özelliğin Discord karşılığı,
// bkz. handleSuggestName). "/report-participation" akışı:
//   1) Komutu çalıştıran kişinin Discord ID'si member_discord_ids'te
//      aranır (bkz. sql/move_discord_id_to_admin_table.sql - admin, üye
//      düzenleme formundan elle giriyor; burada SADECE okunuyor).
//   2) Eşleşme yoksa anında bir hata mesajıyla (ephemeral) biter.
//   3) Eşleşme varsa Discord'a "düşünüyorum" (deferred) yanıtı hemen
//      dönülür (Discord'un 3 saniyelik zorunlu yanıt süresi burada
//      karşılanır) - asıl iş (görsel indirme + AI + DB yazma) ise
//      @vercel/functions'ın waitUntil()'ıyla AÇIKÇA kaydedilip yanıt
//      gönderildikten SONRA da devam etmesi sağlanır (canlı testte
//      görüldü: Vercel res.json() sonrası fonksiyonu dondurabiliyor,
//      sadece await ile devam ettirmeye güvenmek yetmiyor).
//   4) Ekli görsel indirilip api/_lib/screenshotAi.js (admin panelindeki
//      "AI ile Doldur" ile AYNI, paylaşılan Gemini mantığı) ile okunur.
//   5) Sonuç self_report_submissions'a "pending" olarak yazılır - BURADA
//      hiçbir gerçek katılım kaydına DOKUNULMAZ, sadece bir admin/R4
//      panelden onaylayınca ilgili {type}_records tablosuna işlenir.
//   6) Discord'daki "düşünüyorum" mesajı gerçek bir onay/hata mesajına
//      güncellenir.
//
// Güvenlik: Discord'un gönderdiği HER istek Ed25519 imzasıyla doğrulanır
// (DISCORD_PUBLIC_KEY) - bu olmadan HERKES bu URL'e sahte "komut çalıştı"
// isteği atıp sahte veri enjekte edebilirdi. İmza, isteğin HAM (ham/raw)
// body baytları üzerinden hesaplandığı için Vercel'in otomatik JSON
// parse'ı burada KAPALI (bkz. module.exports.config altta) - body'yi
// kendimiz ham olarak okuyup önce imzayı, sonra JSON'u ayrıştırıyoruz.
// =====================================================================

const { verifyKey, InteractionType, InteractionResponseType, InteractionResponseFlags } = require("discord-interactions");
const { waitUntil } = require("@vercel/functions");
const { sbFetch, sbWrite } = require("./_lib/supabaseAdmin");
const { readScreenshots, readTeamPower } = require("./_lib/screenshotAi");
const { EVENT_LABELS } = require("./_lib/eventTypes");
const { messagesFor } = require("./_lib/botMessages");

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function optionsToMap(options) {
  const map = {};
  (options || []).forEach((opt) => { map[opt.name] = opt.value; });
  return map;
}

/**
 * "/report-participation"daki etkinlik seçimini (type, session) çiftine çevirir.
 * Stellar Pursuit'in iki oturumu ayrı seçenekler olarak gelir ("stellar1"/"stellar2",
 * bkz. discord-register-commands.js); diğer türlerde oturum yoktur.
 */
function parseEventChoice(value) {
  if (value === "stellar1" || value === "stellar2") return { type: "stellar", session: Number(value.slice(-1)) };
  return { type: value, session: null };
}

/** AI'nin okuduğu tek bir sonucu, oyuncuya gösterilecek kısa bir özete çevirir — kendi Discord dilinde (bkz. api/_lib/botMessages.js). */
function summarizeExtracted(type, extracted, msg, session) {
  const label = session ? `${EVENT_LABELS[type] || type} (${session})` : (EVENT_LABELS[type] || type);
  if (type === "gvg" || type === "kodgvg" || type === "stellar") {
    return `${msg.recorded(label)}: **${Number(extracted.points) || 0}**. ${msg.pendingApproval}`;
  }
  if (type === "kod" || type === "svs") {
    const status = extracted.status === "joined" ? msg.joined : msg.notJoined;
    return `${msg.recorded(label)}: **${status}**. ${msg.pendingApproval}`;
  }
  if (type === "ss") {
    const status = extracted.attended ? msg.joined : msg.notJoined;
    return `${msg.recorded(label)}: **${status}** (${extracted.group || msg.noGroup}). ${msg.pendingApproval}`;
  }
  return `${msg.recorded(label)}. ${msg.pendingApproval}`;
}

/** Komutu çalıştıran kişinin Discord ID'siyle member_discord_ids'te üyesini bulur - her iki komut da kullanır. */
async function lookupMember(interaction) {
  const discordUserId = interaction.member?.user?.id || interaction.user?.id;
  const rows = discordUserId && /^\d{17,20}$/.test(discordUserId)
    ? await sbFetch(`member_discord_ids?discord_id=eq.${discordUserId}&select=member_id,members(id,name,game_id,is_old,is_migrated)`).catch(() => [])
    : [];
  return { discordUserId, member: rows[0]?.members || null };
}

async function patchOriginalMessage(interactionToken, content) {
  const url = `https://discord.com/api/v10/webhooks/${process.env.DISCORD_APPLICATION_ID}/${interactionToken}/messages/@original`;
  try {
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content })
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[discord-interactions] Takip mesajı güncellenemedi: HTTP ${res.status} ${body.slice(0, 500)}`);
    }
  } catch (error) {
    console.error("[discord-interactions] Takip mesajı güncellenemedi (network):", error);
  }
}

async function handleKatilimBildir(interaction, member) {
  const options = optionsToMap(interaction.data.options);
  const { type, session } = parseEventChoice(options.event);
  const attachmentId = options.screenshot;
  const attachment = interaction.data.resolved?.attachments?.[attachmentId];
  const interactionToken = interaction.token;
  const msg = messagesFor(interaction);

  try {
    if (!EVENT_LABELS[type] || !attachment) {
      await patchOriginalMessage(interactionToken, msg.incomplete);
      return;
    }

    // TANI: Gemini/DB adımlarına girmeden hemen bir "işleniyor" mesajı
    // dener - bu bile görünmüyorsa sorun patchOriginalMessage/token/app-id
    // tarafında, görünüp sonrası gelmiyorsa sorun Gemini/DB tarafında demektir.
    await patchOriginalMessage(interactionToken, msg.processing);

    const imgRes = await fetch(attachment.url);
    if (!imgRes.ok) {
      await patchOriginalMessage(interactionToken, msg.downloadFailed);
      return;
    }
    const imgBuffer = Buffer.from(await imgRes.arrayBuffer());
    const dataUrl = `data:${attachment.content_type || "image/png"};base64,${imgBuffer.toString("base64")}`;

    const roster = [{ id: member.id, name: member.name, gameId: member.game_id }];
    const { results } = await readScreenshots({ type, roster, images: [dataUrl], geminiApiKey: process.env.GEMINI_API_KEY });
    const extracted = results.find((r) => r.memberId === member.id) || null;

    const weeks = await sbFetch(`${type}_weeks?select=id,week_date&order=week_date.desc&limit=1`);
    const weekId = weeks[0]?.id || null;

    await sbWrite("self_report_submissions", {
      method: "POST",
      body: {
        member_id: member.id,
        discord_id: interaction.member?.user?.id || interaction.user?.id,
        event_type: type,
        week_id: weekId,
        image_url: attachment.url,
        // Stellar Pursuit: puanın hangi oturuma ait olduğu (AI okuyamasa bile) saklanır — admin onayında kullanılır.
        ai_extracted: type === "stellar" ? { points: extracted ? extracted.points : null, session } : extracted,
        ai_unmatched: !extracted
      }
    });

    const message = extracted ? summarizeExtracted(type, extracted, msg, session) : msg.unmatched;
    await patchOriginalMessage(interactionToken, message);
  } catch (error) {
    console.error("[discord-interactions] /report-participation işlenirken hata:", error);
    await patchOriginalMessage(interactionToken, msg.unexpectedError);
  }
}

/**
 * "/suggest-name" — panildeki "✏️ İsim Değişikliği Öner" formunun Discord
 * karşılığı. AI/ekran görüntüsü yok, sadece metin — bu yüzden deferred
 * yanıta gerek yok, direkt (type 4) cevap dönülür. Kaydedilen satır,
 * panildeki AYNI "İsim Önerileri" onay kuyruğunda (name_suggestions) görünür,
 * kaynağı (panel mi Discord mu) ayırt edilmez - onay akışı zaten ortak.
 */
async function handleSuggestName(interaction, member) {
  const msg = messagesFor(interaction);
  const options = optionsToMap(interaction.data.options);
  const suggestedName = (options.name || "").trim();

  if (!suggestedName) {
    return { content: msg.incomplete, flags: InteractionResponseFlags.EPHEMERAL };
  }
  if (suggestedName === member.name) {
    return { content: msg.nameSuggestionSameAsCurrent, flags: InteractionResponseFlags.EPHEMERAL };
  }

  try {
    await sbWrite("name_suggestions", {
      method: "POST",
      body: { member_id: member.id, old_name: member.name, suggested_name: suggestedName }
    });
    return { content: msg.nameSuggestionReceived(suggestedName), flags: InteractionResponseFlags.EPHEMERAL };
  } catch (error) {
    console.error("[discord-interactions] /suggest-name işlenirken hata:", error);
    return { content: msg.unexpectedError, flags: InteractionResponseFlags.EPHEMERAL };
  }
}

/**
 * "/suggest-team-power" — bir "1. Ekip" ekran görüntüsünden takım gücü +
 * elementini okuyup team_power_suggestions'a "pending" yazar. AI çağrısı
 * olduğu için handleKatilimBildir ile AYNI deferred + waitUntil deseni
 * kullanılır (bkz. dosya başı NOT). Roster eşleştirme gerekmiyor (her zaman
 * gönderenin KENDİ takımı), bu yüzden screenshotAi.js'teki ayrı, daha basit
 * readTeamPower() fonksiyonunu kullanır.
 */
async function handleSuggestTeamPower(interaction, member) {
  const options = optionsToMap(interaction.data.options);
  const attachmentId = options.screenshot;
  const attachment = interaction.data.resolved?.attachments?.[attachmentId];
  const interactionToken = interaction.token;
  const msg = messagesFor(interaction);

  try {
    if (!attachment) {
      await patchOriginalMessage(interactionToken, msg.incomplete);
      return;
    }

    await patchOriginalMessage(interactionToken, msg.processing);

    const imgRes = await fetch(attachment.url);
    if (!imgRes.ok) {
      await patchOriginalMessage(interactionToken, msg.downloadFailed);
      return;
    }
    const imgBuffer = Buffer.from(await imgRes.arrayBuffer());
    const dataUrl = `data:${attachment.content_type || "image/png"};base64,${imgBuffer.toString("base64")}`;

    const { teamPower, teamElement } = await readTeamPower({ images: [dataUrl], geminiApiKey: process.env.GEMINI_API_KEY });

    await sbWrite("team_power_suggestions", {
      method: "POST",
      body: {
        member_id: member.id,
        discord_id: interaction.member?.user?.id || interaction.user?.id,
        team_power: teamPower,
        team_element: teamElement,
        claimed_element: options.element || null,
        hawk_boss: !!options.hawk_boss,
        snake_boss: !!options.snake_boss,
        image_url: attachment.url
      }
    });

    await patchOriginalMessage(interactionToken, msg.teamPowerReceived(teamPower, msg.elements[teamElement]));
  } catch (error) {
    console.error("[discord-interactions] /suggest-team-power işlenirken hata:", error);
    await patchOriginalMessage(interactionToken, msg.unexpectedError);
  }
}

const handler = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).end();
    return;
  }

  const rawBody = await readRawBody(req);
  const signature = req.headers["x-signature-ed25519"];
  const timestamp = req.headers["x-signature-timestamp"];
  const isValid = signature && timestamp && await verifyKey(rawBody, signature, timestamp, process.env.DISCORD_PUBLIC_KEY);
  if (!isValid) {
    res.status(401).end("Bad request signature");
    return;
  }

  let interaction;
  try {
    interaction = JSON.parse(rawBody.toString("utf8"));
  } catch {
    res.status(400).end("Invalid JSON");
    return;
  }

  if (interaction.type === InteractionType.PING) {
    res.status(200).json({ type: InteractionResponseType.PONG });
    return;
  }

  if (interaction.type === InteractionType.APPLICATION_COMMAND && interaction.data?.name === "report-participation") {
    const msg = messagesFor(interaction);
    const { member } = await lookupMember(interaction);

    if (!member) {
      res.status(200).json({
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: { content: msg.notLinked, flags: InteractionResponseFlags.EPHEMERAL }
      });
      return;
    }
    if (member.is_old || member.is_migrated) {
      res.status(200).json({
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: { content: msg.notActive, flags: InteractionResponseFlags.EPHEMERAL }
      });
      return;
    }

    // Discord'un 3 saniyelik yanıt sınırı burada karşılanıyor. Asıl işlem
    // (görsel indirme + AI + DB yazma) yanıt dönüldükten SONRA devam etmesi
    // gerekiyor - canlı testte görüldü ki Vercel, res.json() sonrası
    // fonksiyonu DONDURUYOR (await ile devam ettirmek yetmiyor), bu yüzden
    // @vercel/functions'ın waitUntil()'ı ile işi AÇIKÇA kaydediyoruz; bu,
    // o promise bitene kadar invocation'ı canlı tutuyor.
    waitUntil(handleKatilimBildir(interaction, member));
    res.status(200).json({
      type: InteractionResponseType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE,
      data: { flags: InteractionResponseFlags.EPHEMERAL }
    });
    return;
  }

  if (interaction.type === InteractionType.APPLICATION_COMMAND && interaction.data?.name === "suggest-name") {
    const msg = messagesFor(interaction);
    const { member } = await lookupMember(interaction);

    // İsim değişikliği, aktif olmayan (eski/göç etmiş) bir üye için de
    // anlamlı olabilir (kayıtlı adının düzeltilmesi) - report-participation'ın
    // aksine aktiflik şartı aranmaz.
    if (!member) {
      res.status(200).json({
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: { content: msg.notLinked, flags: InteractionResponseFlags.EPHEMERAL }
      });
      return;
    }

    const data = await handleSuggestName(interaction, member);
    res.status(200).json({ type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE, data });
    return;
  }

  if (interaction.type === InteractionType.APPLICATION_COMMAND && interaction.data?.name === "suggest-team-power") {
    const msg = messagesFor(interaction);
    const { member } = await lookupMember(interaction);

    if (!member) {
      res.status(200).json({
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: { content: msg.notLinked, flags: InteractionResponseFlags.EPHEMERAL }
      });
      return;
    }
    if (member.is_old || member.is_migrated) {
      res.status(200).json({
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: { content: msg.notActive, flags: InteractionResponseFlags.EPHEMERAL }
      });
      return;
    }

    waitUntil(handleSuggestTeamPower(interaction, member));
    res.status(200).json({
      type: InteractionResponseType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE,
      data: { flags: InteractionResponseFlags.EPHEMERAL }
    });
    return;
  }

  res.status(400).end("Unknown interaction");
};

// Discord imza doğrulaması HAM body baytları üzerinden çalışır - Vercel'in
// otomatik JSON parse'ı body'yi tüketip yeniden üretemeyeceğimiz bir
// obje haline getirir, bu yüzden burada kapatılması ŞART.
handler.config = { api: { bodyParser: false } };

module.exports = handler;
