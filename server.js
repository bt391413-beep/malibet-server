const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;
const MAP = {
  soccer: 'soccer_epl',
  football: 'soccer_epl',
  soccer_epl: 'soccer_epl',
  basketball_nba: 'basketball_nba',
  americanfootball_nfl: 'americanfootball_nfl',
  tennis: 'tennis_atp_singles',
  tennis_atp_singles: 'tennis_atp_singles'
};
app.use(express.static(path.join(__dirname, 'public')));
app.get('/api/odds', async (req, res) => {
  try {
    const raw = req.query.sport || 'soccer_epl';
    const sport = MAP[raw] || 'soccer_epl';
    const key = process.env.ODDS_API_KEY;
    if (!key) return res.status(500).json({ error: 'CLE API MANQUANTE' });
    const url = `https://api.the-odds-api.com/v4/sports/${sport}/odds/?apiKey=${key}&regions=eu&markets=h2h&oddsFormat=decimal`;
    const r = await fetch(url);
    const data = await r.json();
    if (!Array.isArray(data)) return res.status(500).json({ error: 'API EXTERNE', detail: data });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: 'Erreur reseau' });
  }
});
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
app.listen(PORT, () => console.log('Serveur sur ' + PORT));
