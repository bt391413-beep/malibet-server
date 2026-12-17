const express = require("express");
const cors = require("cors");
const path = require("path");
const fetch = require("node-fetch");
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const JEMENI_TOKEN = process.env.JEMENI_TOKEN || "J9WBuXyWEExz5h4BeKSw4HdXkc4nT01c";
const JEMENI_SECRET = process.env.JEMENI_SECRET || "sk_test_181d2fa148455d84cb528c6ab33c67494ae65900";
const JEMENI_URL = "https://jemeni.net/api/sandbox/payments/checkout";

app.get("/api/test", function(req, res){
  res.send("MALIBET SERVER IS WORKING - Render + Jemenipay");
});

app.post("/api/depot", async function(req, res){
  try{
    const phone = req.body.phone;
    const amount = req.body.amount;
    const reference = req.body.reference || ("DEP-" + Date.now());
    const userId = req.body.userId || "";
    console.log("DEPOSIT REQUEST:", phone, amount, reference);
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
    const response = await fetch("https://jemeni.net/api/sandbox/payments/" + id, {
      method: "GET",
      headers: {
        "Authorization": "Bearer " + JEMENI_TOKEN,
        "X-Secret": JEMENI_SECRET
      }
    });
    const data = await response.json();
    res.json({ ok: true, jemeni: data });
  }catch(e){
    res.json({ ok: false, error: e.message });
  }
});

const PORT = process.env.PORT || 10000;
app.listen(PORT, function(){
  console.log("MALIBET SERVER ON PORT " + PORT);
});
