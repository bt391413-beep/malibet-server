const express = require('express');
const cors = require('cors');
const path = require('path');
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const ODDS_API_KEY = process.env.ODDS_API_KEY;

let cacheMatchs = {};
const DUREE_CACHE = 5 * 60 * 1000;

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/matchs/:sport', async (req, res) => {
  const sport = req.params.sport;
  const maintenant = Date.now();

  if (cacheMatchs[sport] && (maintenant - cacheMatchs[sport].temps < DUREE_CACHE)) {
    return res.json(cacheMatchs[sport].donnees);
  }

  try {
    // TON IDÉE : NBA = us, les autres = eu
    let reg = 'eu';
    if (sport === 'basketball_nba') reg = 'us';

    const hote = ['api', 'the-odds-api', 'com'].join('.');
    const url = 'https://' + hote + '/v4/sports/' + sport + '/odds/?apiKey=' + ODDS_API_KEY + '&regions=' + reg + '&markets=h2h&oddsFormat=decimal';
    const reponse = await fetch(url);
    const donnees = await reponse.json();

    cacheMatchs[sport] = { temps: maintenant, donnees: donnees };
    res.json(donnees);
  } catch (erreur) {
    res.status(500).json({ error: 'Erreur lors de la récupération des cotes' });
  }
});

app.post('/webhook/jemenipay', (req, res) => {
  const paiement = req.body;
  console.log('Notification Jemenipay recue :', paiement);
  res.status(200).send('OK');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Serveur demarre sur le port ' + PORT));
