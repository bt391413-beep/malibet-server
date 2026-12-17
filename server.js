const express=require('express');
const path=require('path');
const app=express();
const PORT=process.env.PORT||3000;
app.use(express.static(path.join(__dirname,'public')));
app.get('/api/odds',async(req,res)=>{
 try{
  const sport=req.query.sport||'soccer_epl';
  const url=`https://api.the-odds-api.com/v4/sports/${sport}/odds/?apiKey=${process.env.ODDS_API_KEY}&regions=eu&markets=h2h&oddsFormat=decimal`;
  const r=await fetch(url);
  const data=await r.json();
  res.json(data);
 }catch(e){res.status(500).json({error:'Erreur reseau'})}
});
app.listen(PORT,()=>console.log('Serveur sur '+PORT));
