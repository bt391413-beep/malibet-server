const express = require("express");
const cors = require("cors");
const path = require("path");
const fetch = require("node-fetch");
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const JEMENI_TOKEN = process.env.JEMENI_TOKEN;
const JEMENI_SECRET = process.env.JEMENI_SECRET;
const JEMENI_URL = "https://jemeni.net/api/sandbox/payments/checkout";
const ODDS_API_KEY = process.env.ODDS_API_KEY;

// Firebase Admin
let db = null;
try {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const admin = require("firebase-admin");
    let raw = process.env.FIREBASE_SERVICE_ACCOUNT
      .replace("compte_de_service", "service_account")
      .replace("END CLÉ PRIVÉE", "END PRIVATE KEY");
    const sa = JSON.parse(raw);
    if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, "\n").replace(/ /g, "").replace("BEGINPRIVATEKEY", "BEGIN PRIVATE KEY").replace("ENDPRIVATEKEY", "END PRIVATE KEY");
    admin.initializeApp({
      credential: admin.credential.cert(sa),
      databaseURL: process.env.FIREBASE_DATABASE_URL || "https://malibet-30033-default-rtdb.firebaseio.com"
    });
    db = admin.database();
    console.log("Firebase Admin OK");
  } else {
    console.log("FIREBASE_SERVICE_ACCOUNT manquant");
  }
} catch(e) { console.log("Firebase error:", e.message); }

async function crediterDepot(reference) {
  if (!db || !reference) return null;
  const ref = db.ref("depots/" + reference);
  const snap = await ref.once("value");
  const depot = snap.val();
  if (!depot || depot.statut === "PAYE") return depot;
  await db.ref("users/" + depot.userId).transaction(function(u){
    if (!u) return u;
    u.solde = (u.solde || 0) + Number(depot.montant);
    if (!u.bonusDejaRecu) {
      u.soldeBonus = (u.soldeBonus || 0) + Number(depot.montant) * 2;
      u.bonusDejaRecu = true;
    }
    return u;
  });
  await ref.update({ statut: "PAYE", datePaiement: Date.now() });
  console.log("CREDIT OK", reference, depot.montant);
  return depot;
}

app.get("/api/test", function(req, res){
  res.send("MALIBET SERVER IS WORKING - Render + Jemenipay");
});

// COTES
const SPORTS = ["basketball_nba","basketball_euroleague","basketball_ncaab","basketball_wnba","americanfootball_nfl","baseball_mlb","soccer_epl","soccer_spain_la_liga","soccer_france_ligue_one","soccer_italy_serie_a","soccer_germany_bundesliga","soccer_portugal_primeira_liga","soccer_netherlands_eredivisie","soccer_uefa_champs_league","soccer_uefa_europa_league","soccer_uefa_europa_conference_league","soccer_uefa_nations_league","soccer_uefa_euro_qualification","soccer_afc_champions_league","soccer_thailand_premier_league","soccer_saudi_pro_league","soccer_saudi_king_cup","soccer_japan_j_league","soccer_japan_j2_league","soccer_korea_kleague1","soccer_korea_kleague2","soccer_egypt_premier_league","soccer_china_superleague","soccer_usa_mls","soccer_mexico_ligamx","soccer_brazil_serie_a","soccer_brazil_serie_b","soccer_brazil_copa_do_brasil","soccer_argentina_primera_division","soccer_chile_primera_division","soccer_africa_cup_of_nations","soccer_conmebol_copa_america","soccer_turkey_super_league","soccer_belgium_first_div","soccer_scotland_premiership","tennis_atp_singles"];
const cache = {};
app.get("/api/odds", async function(req, res){
  const sport = req.query.sport || "soccer_epl";
  if (!SPORTS.includes(sport)) return res.status(400).json({error:"Sport non autorise"});
  if (!ODDS_API_KEY) return res.status(500).json({error:"ODDS_API_KEY manquante"});
  if (cache[sport] && Date.now() - cache[sport].time < 600000) return res.json(cache[sport].data);
  try {
    const region = (sport.indexOf("soccer_")===0 && ["soccer_usa_mls","soccer_mexico_ligamx","soccer_conmebol_copa_america"].indexOf(sport)===-1) ? "eu" : "us";
    const r = await fetch("https://api.the-odds-api.com/v4/sports/"+sport+"/odds/?apiKey="+ODDS_API_KEY+"&regions="+region+"&markets=h2h&oddsFormat=decimal");
    const data = await r.json();
    cache[sport] = {time: Date.now(), data: data};
    res.json(data);
  } catch(e) { res.status(500).json({error:e.message}); }
});

app.post("/api/depot", async function(req, res){
  try{
    const phone = req.body.phone || req.body.telephone;
    const amount = Number(req.body.amount || req.body.montant);
    const reference = req.body.reference || ("DEP-" + Date.now());
    const userId = req.body.userId || "";
    console.log("DEPOSIT REQUEST:", phone, amount, reference, userId);
    if (db && userId) {
      await db.ref("depots/" + reference).set({
        userId: String(userId), montant: amount, telephone: String(phone),
        statut: "EN_ATTENTE", date: Date.now()
      });
    }
    const response = await fetch(JEMENI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + JEMENI_TOKEN,
        "X-Secret": JEMENI_SECRET
      },
      body: JSON.stringify({
        amount: amount,
        phone: phone,
        reference: reference,
        merchant_reference: reference,
        userId: userId,
        description: "MALIBET Deposit " + amount + " F"
      })
    });
    const data = await response.json();
    console.log("JEMENIPAY RESPONSE:", data);
    res.json({
      ok: true,
      jemeni: data,
      jemeni_id: (data.payment && data.payment.payment_reference) || data.payment_reference || data.reference || reference,
      reference: reference
    });
  }catch(e){
    console.log("DEPOSIT ERROR:", e);
    res.json({ ok: false, error: e.message });
  }
});

app.get("/api/verifier/:id", async function(req, res){
  try{
    const id = req.params.id;
    const reference = req.query.reference || id;
    const response = await fetch("https://jemeni.net/api/sandbox/payments/" + id, {
      method: "GET",
      headers: {
        "Authorization": "Bearer " + JEMENI_TOKEN,
        "X-Secret": JEMENI_SECRET
      }
    });
    const data = await response.json();
    const statut = String((data.payment && data.payment.status) || data.status || data.statut || "").toLowerCase();
    const paye = ["success","completed","paid","paye","successful"].includes(statut);
    if (paye) await crediterDepot(reference);
    res.json({ ok: true, paye: paye, statut: statut, reference: reference, jemeni: data });
  }catch(e){
    res.json({ ok: false, error: e.message });
  }
});

app.post("/webhook/jemenipay", async function(req, res){
  console.log("WEBHOOK:", req.body);
  const reference = req.body.reference || req.body.merchant_reference;
  const statut = String(req.body.status || req.body.statut || "").toLowerCase();
  if (reference && ["success","completed","paid","paye","successful"].includes(statut)) {
    await crediterDepot(reference);
  }
  res.sendStatus(200);
});

app.get("*", function(req, res){
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const PORT = process.env.PORT || 10000;
app.listen(PORT, function(){
  console.log("MALIBET SERVER ON PORT " + PORT);
});
