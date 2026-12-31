// Données de l'appli Bourse 360, version 3 (8 décembre 2026, soir).
// Relevé refait le 08/12/2026 : cours, BPA de l'exercice en cours et du suivant (Yahoo Finance et Chartmill),
// révisions des prévisions sur 90 jours (Yahoo Finance), objectifs des sociétés (communiqués et presse financière).
// Mettre à jour ce fichier à chaque revue hebdo et sous 48 h après chaque publication, puis pousser sur GitHub.
window.BOURSE = {
  majLe: "2026-12-31",
  annonces: [
    { le: "2026-12-22", isin: "FR0000073272", nom: "Safran", titre: "Rachat de Triumph Geared Solutions", texte: "Safran signe un accord pour acheter Triumph Geared Solutions, filiale de Triumph Group, pour une valeur d'entreprise de 570 M$. Finalisation attendue mi-2027, sous réserve des autorisations.", src: "Safran, communiqué du 22/12/2026", grave: false },
    { le: "2026-12-16", isin: "FR0000120321", nom: "L'Oréal", titre: "Entrée au capital de Giorgio Armani", texte: "La Fondazione Giorgio Armani cède 15 % de Giorgio Armani S.p.A. à L'Oréal, à EssilorLuxottica et à la famille Armani. Montant non publié.", src: "L'Oréal Finance, communiqué du 16/12/2026", grave: false },
    { le: "2026-12-14", isin: "FR0000052292", nom: "Hermès", titre: "Barclays passe à sous-pondérer", texte: "La banque abaisse son conseil. La fiche reste orange, les prévisions de bénéfices baissent depuis 3 mois.", src: "BFM Bourse, 14/12/2026", grave: false }
  ],
  fondaLe: "2026-12-27", // date de la dernière vraie revue des fiches (BPA, feux). À changer seulement quand les fiches sont relues, jamais avec les cours
  majHeure: "7h42",
  auditLe: "2026-12-31",
  majTexte: "31 décembre 2026",
  capital: 10000,
  capiSrc: "companiesmarketcap.com, relevé du 18/12/2026, en milliards de dollars",
  versementMensuel: 100,
  eurusd: 1.0629,
  eurusdSource: "Yahoo Finance, clôture du 30 décembre 2026 (taux BCE du jour non trouvé)",
  statut: "Portefeuille exemple, pas encore investi",
  horizon: "Cette répartition vaut pour un horizon de plus de 5 ans. En dessous de 5 ans, la poche or et obligations monte à 20 ou 30 %.",
  coursTexte: "Actions, ETF, or, obligations et bitcoin coté : clôture du mercredi 30 décembre 2026, variations sur cette séance (Boursorama et Yahoo Finance). Indices S&P 500 et Stoxx 600 et once d'or (COMEX) : Yahoo Finance, clôture du 30 décembre. Bitcoin : Yahoo Finance, cours du 31 décembre à 7h40. Indice émergents : dernière clôture vérifiée du 18 décembre.",

  // Cibles de départ. Les montants réels sont calculés par l'appli selon le verdict de chaque champion.
  ia: { modele: "claude-sonnet-5-5" },
  projection: {
    annees: 10,
    seuilActions: 3000,
    taux: {
      "S&P 500": [11.8, "Curvo, S&P 500 en euros, 20 ans à novembre 2026"],
      "Stoxx 600": [5.9, "Curvo, Stoxx Europe 600 en euros, 20 ans à novembre 2026"],
      "Émergents": [6.3, "Curvo, MSCI Emerging Markets en euros, 20 ans à novembre 2026"],
      "Mes actions": [9.1, "Même moyenne que la poche actions (MSCI World en euros, 20 ans, Curvo). Tes actions ne sont pas analysées par l'appli"],
      "Actions": [9.1, "Curvo, MSCI World en euros, 20 ans à novembre 2026. On prend l'indice mondial et pas nos 9 sociétés, pour ne pas gonfler la projection"],
      "Or": [10.5, "MeltValue, once d'or en euros, 478 € le 07/12/2006 et 3 505 € le 07/12/2026"],
      "Bitcoin": [0, "Aucun rendement supposé. Moins de 20 ans d'historique et des écarts trop extrêmes pour qu'une moyenne ait un sens"],
      "Tokimo": [11.38, "Taux promis par Tokimo, moyenne des projets financés depuis 2023, brut avant impôt (tokimo.eu, consulté le 10/12/2026). 3 ans d'historique seulement, pas une moyenne sur 20 ans. Non garanti"],
      "Obligations": [1.1, "iShares, indice obligations d'État zone euro 1-3 ans, moyenne depuis 2009, la série 20 ans n'est pas publiée gratuitement"]
    },
    livretA: [1.7, "Taux du Livret A depuis le 1er août 2026 (info.gouv.fr), gardé fixe sur 10 ans"],
    plafondLivretA: 22950,
    avertissement: "Projection calculée avec la moyenne des 20 dernières années de chaque actif. Ce n'est ni une promesse ni une prévision. Les marchés peuvent baisser plusieurs années de suite, comme en 2008 ou en 2022, et une moyenne passée ne dit rien de la décennie qui vient."
  },
  etfEntree: {
    date: "08/12/2026",
    source: "Boursorama, clôture du 08/12/2026",
    versements: ["08/01/2027", "08/02/2027", "08/03/2027", "08/04/2027"],
    regles: [
      ["Premier achat", "La moitié de la part du cœur au prix du jour, plus l'argent venu des actions en attente."],
      ["Palier 1, -5 %", "Si l'ETF cote 5 % sous le prix du premier achat, j'achète le versement suivant tout de suite, sans attendre sa date."],
      ["Palier 2, -10 %", "S'il cote 10 % sous le prix du premier achat, j'achète tout ce qui reste d'un coup."],
      ["Sinon, la date", "Chaque versement part à sa date. L'argent ne reste jamais dehors plus de 4 mois."]
    ],
    pourquoi: "Sur un indice entier, attendre un prix coûte plus qu'il ne rapporte en moyenne. Vanguard a comparé les deux méthodes de 1976 à 2022, et investir tout de suite bat l'étalement environ deux fois sur trois. Les paliers servent à acheter plus vite quand le marché baisse, la date sert de filet pour ne jamais rester dehors."
  },
  etf: [
    { id: "sp", nom: "Amundi PEA S&P 500", court: "S&P 500", marche: { val: 7331.44, unite: "pts", varJ: -0.84, src: "Yahoo Finance, clôture du 30/12/2026" }, ticker: "PSP5", isin: "FR0011871128", reperes: { mm200: 57.11, bas: 48.78, basLe: "2026-03-27", haut: 61.51, le: "2026-12-27", src: "Clôtures du 29/12/2025 au 24/12/2026" }, prix0: 58.41, cours: 61.12, varJ: -0.08, per: { val: "16,9", moy: "19,1 sur 10 ans", lecture: "Moins cher que sa moyenne", src: "FactSet Earnings Insight, 18/12/2026" }, compte: "PEA", cible: 2300, couleur: "#60A5FA", lien: "https://www.boursorama.com/bourse/trackers/cours/1rTPSP5/", source: "BoursoBank", note: "0,12 % de frais par an. Le plus gros du segment, plus de 6 Md€. Sans courtage chez BoursoBank depuis le 5 octobre 2026." },
    { id: "eu", nom: "BNP Paribas Easy Stoxx Europe 600", court: "Stoxx 600", marche: { val: 663.04, unite: "pts", varJ: 0.16, src: "Yahoo Finance, clôture du 30/12/2026" }, ticker: "ETZ", isin: "FR0011550193", reperes: { mm200: 20.85, bas: 18.58, basLe: "2026-03-20", haut: 21.94, le: "2026-12-27", src: "Clôtures du 29/12/2025 au 24/12/2026" }, prix0: 21.61, cours: 21.945, varJ: 0.18, per: { val: "13,2", moy: "14,2 sur 10 ans", lecture: "Moins cher que sa moyenne", src: "EXANTE, revue des actions de novembre, 02/12/2026" }, compte: "PEA", cible: 2000, couleur: "#34D399", lien: "https://pea.fr/comparatifs/meilleur-etf-stoxx-europe-600-pea/", source: "pea.fr", note: "0,19 % de frais par an. Seul ETF Stoxx 600 vraiment éligible au PEA, environ 1,1 Md€." },
    { id: "em", nom: "Amundi PEA Emergent", court: "Émergents", marche: { val: 1455.38, unite: "pts", varJ: 0.35, src: "Investing.com, MSCI Emerging Markets, clôture du 18/12/2026" }, ticker: "PAEEM", isin: "FR0013412020", reperes: { mm200: 34.54, bas: 28.57, basLe: "2025-12-29", haut: 38.44, le: "2026-12-27", src: "Clôtures du 29/12/2025 au 24/12/2026" }, prix0: 33.195, cours: 33.64, varJ: -0.15, per: { val: "8,1", moy: "12,2 sur 10 ans", lecture: "Moins cher que sa moyenne", src: "MSCI, 30/11/2026. Moyenne : RBC Wealth Management, mai 2026" }, compte: "PEA", cible: 500, couleur: "#F472B6", lien: "https://finance-et-compagnies.com/bourse/etf/emerging-markets-pea/", source: "Finance et Compagnies", note: "Couvre les pays émergents dans le PEA." }
  ],
  defensif: [
    { nom: "Amundi Physical Gold ETC", court: "Or", marche: { val: 3533.6, unite: "$ l'once", varJ: -0.86, src: "Yahoo Finance, or COMEX (contrat à terme), clôture du 30/12/2026" }, isin: "FR0013416716", cours: 132.54, varJ: -0.50, coursSrc: "Boursorama, clôture Euronext Paris du 30/12/2026", compte: "CTO", montant: 500, couleur: "#D4AF37", lien: "https://www.justetf.com/en/etf-profile.html?isin=FR0013416716", source: "justETF", note: "Adossé à de l'or physique détenu chez HSBC, 0,12 % de frais, environ 10,5 Md€." },
    { nom: "Xtrackers Eurozone Government Bond 1-3", court: "Obligations", isin: "LU0290356871", cours: 175.49, varJ: 0.10, coursSrc: "Boursorama, clôture Borsa Italiana du 30/12/2026", compte: "CTO", montant: 500, couleur: "#94A3B8", lien: "https://www.test-achats.be/invest/investir/fonds-investissement-sicav/xtrackers-ii-eurozone-government-bond-1-3-ucits-etf-1", source: "Test-Achats", note: "Obligations d'État zone euro à court terme. Amortit les chutes, ne vise pas la performance." },
    { nom: "iShares Bitcoin ETP", court: "Bitcoin", marche: { val: 51117.96, unite: "$", varJ: 5.16, src: "Yahoo Finance, cours du 31/12/2026 à 7h40" }, ticker: "IB1T", isin: "XS2940466316", cours: 4.594, varJ: 1.95, coursSrc: "Boursorama, clôture Euronext Paris du 30/12/2026", compte: "CTO", montant: 200, etale: true, couleur: "#F7931A", lien: "https://www.boursorama.com/bourse/trackers/cours/1rPIB1T/", source: "Boursorama", note: "Bitcoin physique conservé à froid chez Coinbase, coté en euros sur Euronext Paris. 0,15 % de frais en 2026, 0,25 % à partir de 2027. Pas éligible au PEA. Très volatil, il peut perdre 75 % ou plus : on n'en met que 2 %, achetés en 5 fois." }
  ],
  btc: {
    part: "2 % du portefeuille, pris sur le S&P 500 (qui passe de 25 à 23 % de la cible de départ)",
    points: [
      ["Combien", "2 % maximum. BlackRock juge raisonnable 1 à 2 %, Morgan Stanley va jusqu'à 2 % pour un profil équilibré. Au-delà, le bitcoin pèse trop dans le risque total du portefeuille."],
      ["Le pire cas", "Le bitcoin a déjà perdu 75 à 85 % plusieurs fois (2014, 2018, 2022). À 2 %, une chute de 75 % coûte 1,5 % du portefeuille."],
      ["Pourquoi le S&P 500", "Le bitcoin se comporte comme les valeurs technologiques américaines. On le prend donc sur le S&P 500, pas sur l'or ni les obligations qui servent d'amortisseurs."],
      ["Comment on achète", "La moitié aujourd'hui, le reste en 4 versements aux mêmes dates que les ETF. Pas de palier de prix, le bitcoin bouge trop pour qu'un palier de 5 % ait un sens."],
      ["Avec quoi", "Un ETP adossé à du vrai bitcoin (iShares Bitcoin ETP), sur le compte-titres. On ne passe pas par une plateforme crypto, tout reste chez ton courtier."],
      ["Le plafond", "En janvier, si le bitcoin dépasse 4 % après une hausse, on revient à 2 % en vendant l'excédent. S'il tombe sous 1 %, on complète avec les versements."]
    ],
    projection: "Aucun rendement supposé : le bitcoin a moins de 20 ans d'historique et des écarts trop extrêmes pour qu'une moyenne veuille dire quelque chose. Il compte à sa valeur d'achat dans la projection."
  },
  cibleAction: { PEA: 445, CTO: 444 },
  plafondAction: 500,

  crowd: {
    nom: "Tokimo, crowdfunding immobilier", court: "Tokimo", part: 0.05, mini: 100, couleur: "#E07A4F",
    lien: "https://tokimo.eu/", source: "tokimo.eu",
    note: "Prêt à des projets immobiliers, dès 100 € par projet. L'argent est bloqué 12 à 18 mois, 15 mois en moyenne. Rendement moyen des projets financés 11,38 % brut par an selon Tokimo, non garanti. Risque de perte en capital et d'illiquidité. Retards de plus de 6 mois sur 11,69 % des projets selon InvestiMieux.",
    seuil: 10000,
    pris: "Pris sur la poche actions en direct, dont le plafond passe de 40 % à 35 %. Tokimo entre à partir de 10 000 € investis, pour répartir les 5 % sur au moins 5 projets de 100 €."
  },
  ouvrir: [
    { nom: "BoursoBank", pour: "PEA, pour les ETF et les actions françaises et européennes" },
    { nom: "Trade Republic", pour: "CTO, pour les actions en fractions" },
    { nom: "Tokimo", pour: "Crowdfunding immobilier, dès 100 €" }
  ],
  comptes: {
    PEA: { nom: "PEA BoursoBank", detail: "Titres entiers uniquement. Exonéré d'impôt sur le revenu après 5 ans, seuls les prélèvements sociaux restent." },
    CTO: { nom: "CTO Trade Republic", detail: "Fractions d'actions, 1 € l'ordre, 0 € en plan programmé. Imposé au prélèvement forfaitaire unique de 31,4 %." }
  },

  feuxNoms: [
    "Rentabilité des capitaux au-dessus de 12 %",
    "Cash-flow libre positif",
    "Dette nette sous 2 fois l'EBITDA",
    "Dividende couvert et pas réduit",
    "Chiffre d'affaires en hausse sur un an",
    "Marge opérationnelle stable ou en hausse (tolérance 1 point)",
    "Objectifs de la direction maintenus ou relevés",
    "Prévision de BPA pas abaissée de plus de 5 % en 3 mois"
  ],

  // feux : [vert true / rouge false / sans objet null, valeur, source]. Les 4 premiers = solidité, les 4 suivants = tendance.
  // bpa : [année, valeur retenue, [[source, valeur], ...]]. Borne prudente = bpa[0] × PER, borne haute = bpa[1] × PER.
  champions: [
    {
      nom: "Schneider Electric", gics: "Industrie", compte: "PEA", devise: "€", isin: "FR0000121972", capi: 144.93,
      cours: 237.55, varJ: -0.40,
      bpa: [
        ["2026", 9.64, [["Zonebourse (MarketScreener)", 9.64], ["Yahoo Finance (16 analystes)", 10.41]]],
        ["2027", 12.02, [["Zonebourse (MarketScreener)", 12.02], ["Yahoo Finance (13 analystes)", 12.6]]]
      ],
      per: 29.85, perTexte: "29,85, médiane des PER de fin d'année 2021-2025",
      pourquoi: "Le leader mondial de l'électrification et des centres de données. Il cote environ 18 % sous sa borne prudente, avec des prévisions en hausse.",
      sortir: "Les commandes des centres de données ralentissent deux trimestres de suite, ou la dette du rachat de PTC passe au-dessus de 2 fois l'EBITDA.",
      risque: "La dette monte avec le rachat de PTC.",
      feux: [
        [true, "ROE 18,6 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Rendement du cash-flow libre 4,6 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "1,91 fois, proche du seuil de 2", "StockAnalysis, ratios au 08/12/2026"],
        [true, "50 % du bénéfice distribué", "StockAnalysis, ratios au 08/12/2026"],
        [true, "+12,8 % attendu en 2026 (45,3 Md€)", "Zonebourse et Yahoo Finance, 25/12/2026"],
        [true, "17,5 % en 2025, 18,5 % attendu en 2026", "Chartmill"],
        [true, "Objectifs 2026 relevés le 16/10, pour la deuxième fois de l'année. Rien de nouveau depuis", "Schneider, AFP"],
        [true, "BPA 2027 passé de 12,20 € il y a 90 jours à 12,60 € (+3 %)", "Yahoo Finance, 27/12/2026"]
      ],
      resultats: { date: "2027-02-18", texte: "18 février 2027", statut: "date Chartmill, à confirmer par Schneider" }
    },
    {
      nom: "Microsoft", gics: "Technologies de l'information", compte: "CTO", devise: "$", isin: "US5949181045", capi: 3261,
      cours: 462.17, varJ: 0.07,
      bpa: [
        ["exercice juin 2027", 19.96, [["Zonebourse (MarketScreener)", 19.96], ["Yahoo Finance (33 analystes)", 20.08]]],
        ["exercice juin 2028", 24.15, [["Zonebourse (MarketScreener)", 24.15], ["Yahoo Finance (33 analystes)", 24.28]]]
      ],
      per: 30, perTexte: "30, plafond (médiane 2022-2026 de 35,0)",
      pourquoi: "La société la plus rentable du logiciel et du cloud. Azure accélère (+48 %) et l'action cote environ 20 % sous sa borne prudente.",
      sortir: "La croissance d'Azure retombe nettement, ou la marge opérationnelle perd plus d'un point sur un an malgré les investissements dans l'IA.",
      risque: "Des investissements massifs dans l'IA (45,2 Md$ sur le seul 1er trimestre) qu'il faut rentabiliser.",
      feux: [
        [true, "ROE 34,2 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Rendement du cash-flow libre 1,7 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "0,34 fois", "StockAnalysis, ratios au 08/12/2026"],
        [true, "20 % du bénéfice distribué", "StockAnalysis, ratios au 08/12/2026"],
        [true, "+19 % au 1er trimestre de l'exercice 2027 (92,3 Md$)", "Microsoft, Zacks"],
        [true, "46,8 % sur l'exercice 2026, 46,9 % attendu", "Chartmill"],
        [true, "Résultats au-dessus de ses propres prévisions au 1er trimestre", "Microsoft, 28/10/2026"],
        [true, "BPA exercice 2028 passé de 23,59 $ il y a 90 jours à 24,28 $ (+3 %)", "Yahoo Finance, 27/12/2026"]
      ],
      resultats: { date: "2027-01-26", texte: "26 janvier 2027", statut: "date Chartmill" }
    },
    {
      nom: "JPMorgan", gics: "Finance", compte: "CTO", devise: "$", isin: "US46625H1005", capi: 798.99,
      cours: 308.22, varJ: -0.95,
      bpa: [
        ["2026", 23.86, [["Yahoo Finance (14 analystes)", 23.86], ["Zonebourse (MarketScreener)", 24.91]]],
        ["2027", 25.55, [["Zonebourse (MarketScreener)", 25.55], ["Yahoo Finance (15 analystes)", 25.6]]]
      ],
      per: 10.96, perTexte: "10,96, médiane des PER de fin d'année 2021-2025",
      pourquoi: "La banque la plus rentable et la mieux capitalisée des États-Unis. Avec son PER historique réel (environ 11), elle cote au-dessus de sa borne haute.",
      sortir: "Le ratio de capital CET1 se rapproche des 11,5 % exigés, ou les pertes sur crédits montent deux trimestres de suite.",
      risque: "Une récession qui ferait monter les défauts de crédit. Les dépenses 2026 ont été relevées à 107,5 Md$.",
      feux: [
        [true, "ROE 18,0 %", "StockAnalysis, ratios au 08/12/2026"],
        [null, "Sans objet pour une banque", ""],
        [true, "Remplacé par le ratio CET1, 14,1 % pour 11,5 % exigés", "JPMorgan"],
        [true, "26 % du bénéfice distribué", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Revenus +8 % au 3e trimestre 2026", "Zacks"],
        [true, "Marge nette 30,5 % en 2025, 32,4 % attendue en 2026", "Chartmill"],
        [true, "Revenus d'intérêts 2027 maintenus à environ 107 Md$. Coûts 2027 relevés à 116-117 Md$ le 09/12, à surveiller", "Bloomberg, 09/12/2026"],
        [true, "BPA 2026 passé de 24,10 $ il y a 90 jours à 23,86 $ (-1 %)", "Yahoo Finance, 27/12/2026"]
      ],
      resultats: { date: "2027-01-14", texte: "14 janvier 2027", statut: "annoncé par JPMorgan, communiqué du 18/12/2026" }
    },
    {
      nom: "ASML", gics: "Technologies de l'information", compte: "CTO", devise: "€", isin: "NL0010273215", capi: 538.12,
      cours: 1294.60, varJ: -0.20,
      bpa: [
        ["2026", 41.46, [["Yahoo Finance (25 analystes)", 41.46], ["Zonebourse (MarketScreener)", 41.78]]],
        ["2027", 57.03, [["Yahoo Finance (27 analystes)", 57.03], ["Zonebourse (MarketScreener)", 57.55]]]
      ],
      per: 30, perTexte: "30, plafond (médiane 2021-2025 de 35,7)",
      pourquoi: "Le seul fabricant au monde des machines EUV. Les prévisions montent et le cours est juste au-dessus de sa borne prudente.",
      sortir: "Les États-Unis durcissent les ventes de machines vers la Chine (projet MATCH Act) et les prévisions 2027 baissent de plus de 5 %.",
      risque: "Le projet de loi américain MATCH Act sur les exportations vers la Chine, et le cycle des semi-conducteurs.",
      feux: [
        [true, "ROE 65,6 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Rendement du cash-flow libre 4,5 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Trésorerie nette (-0,67 fois)", "StockAnalysis, ratios au 08/12/2026"],
        [true, "22 % du bénéfice distribué", "StockAnalysis, ratios au 08/12/2026"],
        [true, "+36 % attendu en 2026 (44,5 Md€)", "Zonebourse et Yahoo Finance, 25/12/2026"],
        [true, "34,6 % en 2025, 41,7 % attendu en 2026", "Chartmill"],
        [true, "Objectif 2026 relevé à 43-45 Md€ de ventes", "ASML, 15/07/2026"],
        [true, "BPA 2027 passé de 51,72 € il y a 90 jours à 57,03 € (+10 %)", "Yahoo Finance, 27/12/2026"]
      ],
      resultats: { date: "2027-01-27", texte: "27 janvier 2027", statut: "date Chartmill" }
    },
    {
      nom: "Hermès", gics: "Consommation discrétionnaire", compte: "CTO", devise: "€", isin: "FR0000052292", capi: 130.45,
      cours: 1200.50, varJ: -0.37,
      bpa: [
        ["2026", 43.06, [["Zonebourse (MarketScreener)", 43.06], ["Yahoo Finance (22 analystes)", 43.52]]],
        ["2027", 46.02, [["Zonebourse (MarketScreener)", 46.02], ["Yahoo Finance (21 analystes)", 46.53]]]
      ],
      per: 30, perTexte: "30, plafond (médiane 2021-2025 de 49,2)",
      pourquoi: "La marque de luxe la plus rentable au monde. Le prix est sous la borne prudente, mais deux feux de tendance sont rouges.",
      sortir: "Une deuxième publication avec la marge en baisse ou les prévisions encore abaissées. La fiche passe alors au rouge.",
      risque: "Le ralentissement en Chine. La croissance est passée de 6,1 % au 1er semestre à 4,3 % au 3e trimestre.",
      feux: [
        [true, "ROE 25,5 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Rendement du cash-flow libre 3,9 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Trésorerie nette (-1,42 fois)", "StockAnalysis, ratios au 08/12/2026"],
        [true, "42 % du bénéfice distribué", "StockAnalysis, ratios au 08/12/2026"],
        [true, "+5,5 % sur 9 mois à taux constants", "Journal du Luxe, FashionUnited"],
        [false, "41,8 % en 2025, 40,0 % attendu en 2026 (-1,8 point)", "Chartmill"],
        [true, "Objectifs confirmés le 22/10 malgré un contexte dégradé", "FashionUnited"],
        [false, "BPA 2027 passé de 50,51 € il y a 90 jours à 46,53 € (-8 %)", "Yahoo Finance, 27/12/2026"]
      ],
      resultats: { date: "2027-02-12", texte: "12 février 2027", statut: "annoncé par Hermès (Zonebourse, Chartmill)" }
    },
    {
      nom: "Eli Lilly", gics: "Santé", compte: "CTO", devise: "$", isin: "US5324571083", capi: 1180,
      cours: 1339.25, varJ: -0.82,
      bpa: [
        ["2026", 34.5, [["Zonebourse (MarketScreener)", 34.5], ["Yahoo Finance (28 analystes)", 35.63]]],
        ["2027", 48.17, [["Zonebourse (MarketScreener)", 48.17], ["Yahoo Finance (29 analystes)", 50.89]]]
      ],
      per: 30, perTexte: "30, plafond (médiane 2021-2025 de 51,1, 2023 exclue)",
      pourquoi: "Le premier laboratoire mondial, leader contre l'obésité et le diabète. Solide, mais le prix est entre les deux bornes.",
      sortir: "La baisse des prix des traitements dépasse la hausse des volumes, ou la dette passe au-dessus de 2 fois l'EBITDA.",
      risque: "La baisse des prix des traitements (-15 % au 3e trimestre) et l'endettement, le plus élevé de la liste.",
      feux: [
        [true, "ROE 86 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Rendement du cash-flow libre 1,5 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "0,94 fois", "StockAnalysis, ratios au 08/12/2026"],
        [true, "22 % du bénéfice distribué", "StockAnalysis, ratios au 08/12/2026"],
        [true, "+39 % au 3e trimestre 2026", "Lilly, 29/10/2026"],
        [true, "45,6 % en 2025, 44,7 % attendu en 2026 (-0,9 point)", "Chartmill"],
        [true, "Ventes 2026 relevées à 91-92 Md$. BPA ajusté 35-36 $ après des charges de R&D acquises", "Lilly, 29/10/2026"],
        [true, "BPA 2026 passé de 36,91 $ il y a 90 jours à 35,63 $ (-3 %)", "Yahoo Finance, 27/12/2026"]
      ],
      resultats: { date: "2027-02-02", texte: "2 février 2027", statut: "date Chartmill" }
    },
    {
      nom: "L'Oréal", gics: "Consommation de base", compte: "PEA", devise: "€", isin: "FR0000120321", capi: 256.14,
      cours: 453.50, varJ: 0.45,
      bpa: [
        ["2026", 13.21, [["Zonebourse (MarketScreener)", 13.21], ["Yahoo Finance (22 analystes)", 13.83]]],
        ["2027", 14.82, [["Zonebourse (MarketScreener)", 14.82], ["Yahoo Finance (22 analystes)", 15.37]]]
      ],
      per: 30, perTexte: "30, plafond (médiane 2021-2025 de 31,9)",
      pourquoi: "Le numéro un mondial de la beauté, au bilan presque sans dette. Société solide, prix trop élevé aujourd'hui.",
      sortir: "La croissance à données comparables retombe sous celle du marché de la beauté deux trimestres de suite.",
      risque: "Le prix. L'action cote au-dessus de sa borne haute.",
      feux: [
        [true, "ROE 19,4 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Rendement du cash-flow libre 3,1 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "1,22 fois (après le rachat de Kering Beauté)", "StockAnalysis, ratios au 08/12/2026"],
        [true, "63 % du bénéfice distribué", "StockAnalysis, ratios au 08/12/2026"],
        [true, "+7,7 % sur 9 mois (35,3 Md€)", "L'Oréal via Fortuneo"],
        [true, "20,1 % en 2025, 19,9 % attendu en 2026", "Chartmill"],
        [true, "Objectif de croissance des ventes et de la rentabilité réaffirmé le 22/10", "L'Oréal"],
        [true, "BPA 2027 passé de 14,90 € il y a 90 jours à 15,37 € (+3 %)", "Yahoo Finance, 27/12/2026"]
      ],
      resultats: { date: "2027-02-11", texte: "11 février 2027 au soir", statut: "annoncé par L'Oréal" }
    },
    {
      nom: "Safran", gics: "Industrie", compte: "PEA", devise: "€", isin: "FR0000073272", capi: 137.33,
      cours: 330.70, varJ: -0.15,
      bpa: [
        ["2026", 9.95, [["Zonebourse (MarketScreener)", 9.95], ["Yahoo Finance (20 analystes)", 10.3]]],
        ["2027", 12.22, [["Zonebourse (MarketScreener)", 12.22], ["Yahoo Finance (20 analystes)", 12.54]]]
      ],
      per: 18.32, perTexte: "18,32, médiane 2021-2025 sur 2 années valables (2021, 2022, 2024 exclues)",
      pourquoi: "Les moteurs des avions Airbus et Boeing, et leur maintenance très rentable. Société solide, prix trop élevé aujourd'hui.",
      sortir: "Les livraisons de moteurs LEAP reculent ou l'après-vente ralentit nettement deux trimestres de suite.",
      risque: "Le prix, et des prévisions 2027 qui baissent depuis 3 mois (-4 %, proche du seuil de 5 %).",
      feux: [
        [true, "ROE 27,5 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Rendement du cash-flow libre 4,1 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Trésorerie nette (-0,25 fois)", "StockAnalysis, ratios au 08/12/2026"],
        [true, "36 % du bénéfice distribué", "StockAnalysis, ratios au 08/12/2026"],
        [true, "+17,5 % sur 9 mois (26,6 Md€)", "Safran, 23/10/2026"],
        [true, "14,5 % en 2025, 17,8 % attendu en 2026", "Chartmill"],
        [true, "Objectifs 2026 confirmés le 23/10, après la hausse de juillet", "Safran, France Épargne"],
        [true, "BPA 2027 passé de 12,98 € il y a 90 jours à 12,54 € (-3 %)", "Yahoo Finance, 27/12/2026"]
      ],
      resultats: { date: "2027-02-09", texte: "9 février 2027", statut: "annoncé par Safran" }
    },
    {
      nom: "TotalEnergies", gics: "Énergie", compte: "PEA", devise: "€", isin: "FR0000120271", capi: 176.32,
      cours: 80.69, varJ: 0.25,
      cyclique: true,
      bpa: [
        ["moyenne 2021-2025", 6.54, [["Zonebourse (MarketScreener), BPA publiés 5,92, 7,85, 8,67, 6,69 et 5,78 $", "6,98 $ soit 6,54 €"]]],
        ["moyenne 2022-2026", 7.79, [["Zonebourse (MarketScreener), 2026 attendu à 12,60 $", "8,32 $ soit 7,79 €"]]]
      ],
      per: 7.9, perTexte: "7,90, médiane des PER de fin d'année 2021-2025",
      pourquoi: "La major pétrolière la moins endettée d'Europe. Son juste prix se calcule sur un bénéfice moyen de cycle, pas sur l'année record en cours.",
      sortir: "Le dividende baisse, ou la dette nette dépasse 2 fois l'EBITDA.",
      risque: "Une baisse du baril fait chuter les bénéfices. Le cours actuel reflète une année pétrolière exceptionnelle.",
      cycliqueTexte: "Le bénéfice suit le prix du pétrole. La prévision 2026 est passée de 10,96 $ à 13,03 $ en 3 mois. Multiplier un bénéfice aussi instable par un PER donnerait un faux juste prix. Méthode prévue, bénéfice moyen sur 5 ans × PER médian sur 10 ans. Le PER médian sur 10 ans n'a pas été trouvé en source gratuite.",
      feux: [
        [true, "ROE 17,8 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "Rendement du cash-flow libre 11,6 %", "StockAnalysis, ratios au 08/12/2026"],
        [true, "0,52 fois", "StockAnalysis, ratios au 08/12/2026"],
        [true, "39 % du bénéfice distribué, dividende 2025 en hausse de 5,6 %", "StockAnalysis, ratios au 08/12/2026, TotalEnergies"],
        [true, "+21 % attendu en 2026 (221,5 Md$)", "Zonebourse, 25/12/2026"],
        [true, "11,3 % en 2025, 17,4 % attendu en 2026", "Chartmill"],
        [null, "Pas d'objectif de résultat chiffré, il dépend du baril", ""],
        [true, "BPA 2026 passé de 11,24 $ il y a 90 jours à 12,92 $ (+15 %)", "Yahoo Finance, 27/12/2026"]
      ],
      resultats: { date: "2027-02-10", texte: "10 février 2027", statut: "annoncé par TotalEnergies" }
    }
  ],

  bourso: {
    titre: "Tout acheter chez BoursoBank ?",
    reponse: "Oui pour tout ce que j'achète aujourd'hui, sauf ASML.",
    pourquoi: "BoursoBank ne vend pas de fractions d'actions. Une action ASML coûte environ 1 223 €, bien plus que les 444 € prévus pour la ligne.",
    lignes: [
      ["Les 3 ETF et Schneider", "PEA BoursoBank, comme prévu", true],
      ["Microsoft", "Possible en CTO BoursoBank, une action entière (environ 441 €), 6,95 € l'ordre contre 1 € chez Trade Republic", true],
      ["Or (Amundi Physical Gold ETC)", "Possible en CTO BoursoBank, coté à Paris", true],
      ["Obligations (Xtrackers 1-3)", "À vérifier dans l'appli BoursoBank avant l'achat, sinon un ETF obligataire Amundi équivalent", true],
      ["ASML", "Impossible sans fractions avec ce budget", false]
    ],
    conseil: "Pour {CAP}, le PEA BoursoBank pour l'essentiel et Trade Republic pour les actions en fractions. À partir d'environ 32 000 €, tout peut passer chez BoursoBank en actions entières, chaque ligne restant sous 5 % du portefeuille.",
    sources: "Sources des frais BoursoBank, Idéal Investisseur et InvestiMieux (2026). Fractions, Sinvestir."
  },

  methode: {
    fourchette: [
      "Borne prudente = BPA de l'exercice en cours × PER de référence",
      "Borne haute = BPA prévu pour l'exercice suivant × PER de référence",
      "PER de référence = médiane des PER de fin d'année des 5 derniers exercices (StockAnalysis), années aberrantes exclues (négatif ou au-dessus de 100), plafonnée à 30",
      "Chaque BPA vient de deux ou trois sources de moins de 3 mois (MarketScreener, Yahoo Finance, Chartmill), le plus bas est retenu",
      "Valeur cyclique (TotalEnergies), bénéfice moyen sur 5 ans à la place du bénéfice de l'année"
    ],
    pourquoiFourchette: "Les analystes se trompent souvent vers le haut, d'environ 10 % à douze mois selon McKinsey. La borne prudente n'utilise que le bénéfice de l'année presque terminée, donc l'erreur possible est petite. Sous cette borne, je ne surpaie pas même si les prévisions déçoivent.",
    verdicts: [
      { v: "achete", label: "J'achète", regle: "Fiche verte et cours sous la borne prudente" },
      { v: "reverif", label: "Fiche à revérifier, je n'achète pas", regle: "Cours sous la borne prudente, mais fiche vérifiée il y a plus de 10 jours" },
      { v: "correct", label: "Prix correct, j'attends", regle: "Fiche verte et cours entre les deux bornes" },
      { v: "cher", label: "Trop cher, j'attends", regle: "Cours au-dessus de la borne haute" },
      { v: "surveille", label: "Sous surveillance, je n'achète pas", regle: "Fiche orange, quel que soit le prix" },
      { v: "vends", label: "Je vends", regle: "Fiche rouge ou noire" },
      { v: "calcul", label: "Juste prix à calculer, je n'achète pas", regle: "Valeur cyclique sans juste prix fiable" }
    ],
    etats: [
      { e: "vert", label: "Vert, solide", regle: "Aucun feu rouge", decision: "Règles normales, j'achète sous la borne prudente" },
      { e: "orange", label: "Orange, sous surveillance", regle: "1 ou 2 feux rouges, dont un seul de solidité au plus", decision: "Je garde, mais je n'achète plus rien sur la ligne. Fourchette recalculée sous 48 h" },
      { e: "rouge", label: "Rouge, dégradée", regle: "3 feux rouges ou plus, ou 2 feux de solidité rouges, ou orange deux publications de suite, ou objectifs abaissés deux fois en 12 mois", decision: "Je vends la ligne dans la semaine, l'argent va sur l'ETF de la zone" },
      { e: "noir", label: "Noir, thèse cassée", regle: "Dividende supprimé, augmentation de capital subie, comptes contestés, ou la raison du « Pourquoi ce choix » n'est plus vraie", decision: "Je vends sous 2 séances" }
    ],
    etatsRegles: [
      "Retour au vert après une publication complète sans feu rouge",
      "Jamais de vente sur une baisse de cours seule",
      "Un prix bas ne déclenche jamais un achat sur une fiche orange"
    ],
    cadence: [
      ["Chaque matin de bourse", "Annonces des 9 sociétés lues avec les cours. Résultats publiés, objectifs abaissés ou avertissement, la fiche passe « à revérifier » le jour même et aucun achat n'est affiché"],
      ["Chaque dimanche", "Revue des 9 fiches. Prévisions de BPA sur deux sources, révision à 3 mois, objectifs de la direction, valorisation des 3 indices, repères de prix des ETF. Fourchette recalculée"],
      ["Après chaque publication", "Fiche complète refaite, 8 feux, fourchette, état. Tant qu'elle ne l'est pas, l'action reste « à revérifier » et aucun achat n'est affiché"],
      ["Chaque janvier", "Revue champion contre challenger et revue des secteurs"]
    ],
    fraicheur: "Chaque fiche affiche « Fonda vérifiée le ». Au-delà de 10 jours sans vérification, elle ne peut plus afficher « J'achète ».",
    controlesStatut: "Revue automatique chaque dimanche et annonces lues chaque matin de bourse, depuis le 25/12/2026.",
    budget: [
      ["Le capital de départ ({CAP})", "Sert une seule fois. Les actions à l'achat aujourd'hui sont achetées. Le montant prévu pour les autres part tout de suite sur les 3 ETF, dans les proportions du cœur (50 % S&P 500, 40 % Stoxx 600, 10 % émergents)."],
      ["Les ETF du cœur", "La moitié des {COEUR} prévus tout de suite, puis 4 versements mensuels égaux, avancés si l'ETF baisse de 5 % ou de 10 % sous le prix du premier achat."],
      ["Le versement du mois ({MENS})", "Va à l'action « J'achète » la plus en retard sur sa cible de {CIBLE}, sans dépasser 5 % du portefeuille. Si aucune action n'est à l'achat, ils vont à l'ETF le plus en retard sur sa part."],
      ["Titres entiers", "Dans le PEA, les versements se cumulent jusqu'à pouvoir acheter une action entière. Dans le CTO, les fractions permettent d'investir tout de suite."],
      ["Plus de renfort", "Avec {CAP} et {MENS} par mois, il n'y a pas d'argent pour renforcer une ligne déjà pleine. Le renfort et la gâchette RSI sont retirés."]
    ],
    selection: [
      ["Sortie", "Par la fiche fonda, état rouge ou noir"],
      ["Revue de janvier", "Champion contre challenger sur les 8 feux. Le challenger prend la place s'il fait mieux pendant un an"],
      ["Entrée d'un nouveau nom", "Fiche verte, prix sous la borne prudente et une place libre dans son secteur"],
      ["Jamais", "Parce qu'une action a baissé ou qu'une autre est à la mode"],
      ["Banc", "Un challenger par secteur, suivi avec la même fiche. À construire après cette version"]
    ],
    secteurs: [
      "Classement GICS, la norme en 11 secteurs utilisée par MSCI et S&P",
      "2 lignes maximum par secteur, revue des secteurs chaque janvier",
      "Aujourd'hui 2 industrielles (Schneider, Safran) et 2 technologiques (Microsoft, ASML)",
      "4 secteurs absents, couverts par les ETF (services de communication, matériaux, services aux collectivités, immobilier)",
      "La 10e ligne est réservée à un secteur absent"
    ],
    repartition: [
      "40 % d'actions en direct, c'est un plafond, pas une cible",
      "Pari Europe assumé. Les États-Unis pèsent environ 73 % du MSCI World, ce portefeuille en a beaucoup moins",
      "Aucune action au-dessus de 5 % du portefeuille, aucun secteur au-dessus de 25 %",
      "5 % en crowdfunding immobilier chez Tokimo à partir de 10 000 € investis, pris sur la poche actions (plafond ramené à 35 %). Or et obligations restent à 5 % chacun",
      "2 % en bitcoin, sur le compte-titres, pris sur le S&P 500. Jamais plus de 4 %, ramené à 2 % chaque janvier",
      "Les paliers se comptent sur le capital investi (départ plus versements), jamais sur la valeur du portefeuille. À 3 000 € investis les actions entrent, à 10 000 € Tokimo entre",
      "Quand un palier est franchi, on ne vend rien. Les versements suivants remplissent la nouvelle poche jusqu'à sa part, puis reprennent leur répartition normale"
    ],
    arbitrages: [
      { titre: "Rééquilibrage par bandes", texte: "En janvier, une poche qui s'écarte de plus de 5 points de sa cible revient à sa cible. En dessous de 5 points, on ne touche à rien." },
      { titre: "Allègement partiel", texte: "Une ligne qui dépasse deux fois son poids cible, ou 1,5 fois sa borne haute, est allégée d'un tiers. En priorité dans le PEA." }
    ],
    criteresEtf: [
      ["Émetteur", "Amundi, iShares, BNP Paribas, Xtrackers, Vanguard"],
      ["Encours", "Au moins 250 M€, idéalement plus d'1 Md€"],
      ["Ancienneté", "Au moins 5 ans"],
      ["Frais", "Les plus bas de la catégorie éligible"],
      ["Suivi", "Écart avec l'indice faible et stable"],
      ["Indice", "Large et standard (S&P 500, Stoxx 600, MSCI Emerging)"],
      ["Revenus", "Capitalisant"],
      ["Enveloppe", "Éligible PEA quand c'est possible"]
    ],
    croisement: [
      "Chaque BPA vient d'au moins deux sources de moins de 3 mois",
      "En cas d'écart, le plus prudent est retenu",
      "Pas de verdict « J'achète » sans deux sources sur le BPA de l'exercice en cours",
      "Le site investisseurs de la société est consulté pour les objectifs"
    ]
  },

  limites: [
    "PER de référence sur 5 ans et non 10. Les sites gratuits s'arrêtent à 5 exercices, la profondeur 10 ans est payante (StockAnalysis Pro). La même règle s'applique aux 9 sociétés",
    "Safran n'a que 2 années de PER utilisables, ses comptes publiés étant faussés par les couvertures de change",
    "TotalEnergies, BPA en dollars converti au cours du jour (1,0675) et non au cours de chaque année"
  ],

  disclaimer: "Contenu pédagogique, pas un conseil en investissement. Le trading comporte des risques ; résultats individuels non représentatifs.",
  accord: {
    version: "2026-12-18", // à changer à chaque modification du texte, avec une ligne dans bourse_charte_versions : tout le monde accepte à nouveau
    titre: "Charte d'utilisation de Bourse 360",
    points: [
      "Bourse 360 est un outil pédagogique. Il montre un exemple de portefeuille et explique une méthode.",
      "Trader 360 n'est pas conseiller en investissements financiers. Rien dans Bourse 360 n'est un conseil en investissement personnalisé, ni une recommandation d'acheter ou de vendre.",
      "Bourse 360 t'aide seulement à t'orienter. Chaque décision d'investir reste personnelle, tu la prends seul selon ta situation.",
      "Ni Trader 360 ni aucune société qui lui est rattachée ne peut être tenue responsable de tes choix d'investissement ni de leurs résultats.",
      "Investir comporte un risque de perte en capital. Les performances passées ne préjugent pas des performances futures."
    ],
    texte: "Bourse 360 est un outil pédagogique. Trader 360 n'est pas conseiller en investissements financiers, et ni Trader 360 ni aucune société qui lui est rattachée ne peut être tenue responsable de tes choix d'investissement.",
    case: "J'ai lu la charte. Je reconnais que Bourse 360 est un outil pédagogique, que Trader 360 n'est pas mon conseiller en investissements financiers et que mes décisions d'investissement m'appartiennent.",
    provisoire: ""
  }
};
