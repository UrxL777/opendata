"""
L'Analyste : construit le dashboard automatique d'un jeu de données.

Le partage du travail (inspiré des « Quick Insights » de Power BI) :
  1. Atlas dit, une seule fois, ce qu'est chaque colonne (son SENS : quantité, mesure, date, groupe…).
  2. Python vérifie ce sens avec des règles valables pour tous les fichiers ; sinon, il garde un sens sûr.
  3. Python essaie toutes les analyses permises par ces sens. Pour chacune, UNE SEULE RÈGLE fabrique
     en même temps le calcul (SQL), le titre et le graphique : ils ne peuvent pas se contredire.
  4. Python note chaque analyse (sa force statistique) et garde les meilleures. Atlas ne choisit pas :
     il peut seulement AJOUTER le graphique d'une colonne qu'il juge importante, jamais en retirer.
  5. Atlas rédige la question et les phrases ; Python vérifie chaque chiffre, chaque monnaie et
     refuse les mots qui affirment une cause. React dessine ensuite les graphiques.
"""
import json
import re

import duckdb
import numpy as np
import pandas as pd

from agent import _appeler_analyste, mettre_en_forme_resultat, _valeurs_filtre, base_du_kpi
from modules.requetes import executer_requete

MAX_KPI = 4
MAX_GRAPHIQUES = 4          # choisis par Python ; une colonne principale peut en ajouter un
MAX_FILTRES = 3
POINTS_NUAGE = 300          # points dessinés dans un nuage
MIN_LIGNES_MOYENNE = 5      # une moyenne calculée sur moins de 5 lignes n'est pas affichée

SENS = {
    "quantite": "un nombre qui s'additionne (ventes, écoutes, cas, décès…)",
    "mesure": "un nombre qui ne s'additionne pas (âge, note, prix, durée, taux par habitant…)",
    "pourcentage": "un pourcentage (entre 0 et 100)",
    "categorie": "un groupe qui revient sur plusieurs lignes (région, genre, sexe…)",
    "nom": "le nom propre de chaque ligne (titre d'une chanson, nom d'un pays, d'un livre…)",
    "date": "une date complète",
    "annee": "une année",
    "identifiant": "un code ou un numéro qui identifie une ligne (aucun calcul)",
    "ignorer": "une colonne technique ou sans intérêt pour l'analyse (code, constante, borne d'intervalle…)",
}
DEVISES = re.compile(r"(€|\$|£|\beuros?\b|\bdollars?\b|\bF ?CFA\b|\bfrancs?\b)", re.I)
CAUSE = re.compile(r"\b(cause|causé|causent|entraîn\w*|provoqu\w*|influenc\w*|explique\w*|grâce à|à cause|"
                   r"impact\w*|dû|due|dues|dus|détermin\w*|facteur\w*|refl[eè]t\w*)\b", re.I)


# ═══ 1. Le résumé de chaque colonne, fait par Python, pour Atlas ══════════════

def resume_colonnes(df: pd.DataFrame) -> list:
    resume = []
    for c in df.columns:
        s = df[c]
        info = {"nom": c, "type": "nombre" if pd.api.types.is_numeric_dtype(s) else
                ("date" if pd.api.types.is_datetime64_any_dtype(s) else "texte"),
                "valeurs_differentes": int(s.nunique()), "cases_vides": int(s.isna().sum())}
        if pd.api.types.is_numeric_dtype(s) and s.notna().any():
            info.update(min=float(s.min()), max=float(s.max()), moyenne=round(float(s.mean()), 3))
        info["exemples"] = [e[:60] for e in s.dropna().astype(str).value_counts().head(5).index.tolist()]
        resume.append(info)
    return resume


PROMPT_SENS = """Tu es Atlas, data analyst. Tu reçois le résumé de chaque colonne d'un fichier de données.
Pour CHAQUE colonne, donne :
- "sens" : un seul de ces mots : {sens}
- "libelle" : un nom court en français (ex. « écoutes », « note », « année de sortie », « région »). Garde les noms propres et les sigles tels quels.
  Il ne commence jamais par « nombre de » ni « total » : écris seulement la chose (« enfants », « playlists Spotify »).
- "unite" : l'unité si elle est claire (ex. « litres par habitant », « ans », « % »), sinon "". N'invente jamais de monnaie.
- "description" : une phrase courte qui dit ce que contient la colonne.
Donne aussi :
- "description_jeu" : deux phrases simples qui présentent le fichier ;
- "une_ligne" : ce que représente une ligne du fichier, au singulier et au pluriel (ex. {{"singulier": "titre", "pluriel": "titres"}}) ;
- "principales" : les 1 ou 2 colonnes de nombres qui sont le cœur du fichier ;
- "date_principale" : la colonne de date ou d'année qui date l'évènement décrit par chaque ligne (pas une date de naissance), ou null.
Règles : une colonne de nombres qui s'additionnent → "quantite" ; un taux par habitant, une moyenne, un âge, une note, un prix → "mesure" ;
une colonne constante, un code technique, une borne basse/haute d'intervalle de confiance → "ignorer" ; les textes longs et uniques (titres, noms) → "nom".
Réponds uniquement en JSON : {{"description_jeu": "...", "une_ligne": {{"singulier": "...", "pluriel": "..."}}, "principales": ["..."], "date_principale": "...", "colonnes": [{{"nom": "...", "sens": "...", "libelle": "...", "unite": "", "description": "..."}}]}}"""


# ═══ 2. Python vérifie le sens donné par Atlas (règles valables pour tous les fichiers) ═══

def verifier_sens(df: pd.DataFrame, proposition: dict, titre: str) -> tuple[dict, list]:
    """Rend {colonne: {sens, libelle, unite, description, principale}} et la liste des avis refusés (avec la raison)."""
    proposes = {c.get("nom"): c for c in proposition.get("colonnes") or [] if isinstance(c, dict)}
    final, refus = {}, []
    for c in df.columns:
        s, p = df[c], proposes.get(c) or {}
        sens = p.get("sens") if p.get("sens") in SENS else None
        numerique = pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)
        uniques, non_vides = s.nunique(), s.notna().sum()
        raison = None
        if sens in ("quantite", "mesure", "pourcentage") and not numerique:
            raison = "la colonne ne contient pas que des nombres"
        elif sens == "pourcentage" and not (s.min() >= 0 and s.max() <= 100):
            raison = "un pourcentage doit être entre 0 et 100"
        elif sens == "annee" and not (numerique and s.dropna().between(1000, 2200).all() and (s.dropna() % 1 == 0).all()):
            raison = "une année doit être un nombre entier entre 1000 et 2200"
        elif sens == "date" and not pd.api.types.is_datetime64_any_dtype(s):
            raison = "la colonne n'a pas pu être lue comme des dates"
        elif sens == "categorie" and (uniques < 2 or uniques > 50 or uniques > non_vides * 0.5):
            raison = "une catégorie doit revenir sur plusieurs lignes (2 à 50 groupes)"
        elif sens == "identifiant" and non_vides and uniques < non_vides * 0.9:
            raison = "un identifiant doit être presque unique sur chaque ligne"
        if uniques <= 1:
            sens, raison = "ignorer", None   # une colonne constante n'apprend rien
        if raison or sens is None:
            if raison:
                refus.append(f"Colonne '{c}' : sens « {p.get('sens')} » refusé ({raison}).")
            sens = "mesure" if numerique else ("categorie" if 2 <= uniques <= 50 and uniques <= non_vides * 0.5 else "ignorer")
        final[c] = {"sens": sens, "libelle": str(p.get("libelle") or c).strip(), "unite": str(p.get("unite") or "").strip(),
                    "description": str(p.get("description") or "").strip()}
    # Une monnaie n'est acceptée comme unité que si le fichier lui-même en parle (nom de colonne, valeurs, titre)
    for c, v in final.items():
        if v["unite"] and DEVISES.search(v["unite"]):
            trace = (c + " " + titre + " " + " ".join(df[c].dropna().astype(str).head(50))).lower()
            if not any(m.lower() in trace for m in DEVISES.findall(v["unite"])):
                refus.append(f"Colonne '{c}' : unité « {v['unite']} » refusée (aucune monnaie n'apparaît dans le fichier).")
                v["unite"] = ""
    # Les colonnes principales doivent être des nombres
    for c in proposition.get("principales") or []:
        if c in final and final[c]["sens"] in ("quantite", "mesure", "pourcentage"):
            final[c]["principale"] = True
        elif c in final:
            refus.append(f"Colonne '{c}' proposée comme principale, refusée (ce n'est pas une colonne de nombres).")
    return final, refus


def rang_corr(a: pd.Series, b: pd.Series) -> float:
    """Corrélation de Spearman (sur les rangs) : mesure si deux colonnes montent ou descendent ensemble."""
    return float(a.rank().reset_index(drop=True).corr(b.rank().reset_index(drop=True)))


def simplifier(df: pd.DataFrame, sens: dict) -> list:
    """
    Règles universelles contre les répétitions :
    - deux colonnes de nombres presque identiques (corrélation ≥ 0,95) : on garde la première (ex. les bornes d'un intervalle) ;
    - une colonne de groupes qui se déduit entièrement de la date (ex. « dernière année : oui/non ») : ignorée ;
    - deux colonnes de groupes qui se correspondent une à une (un code et son nom) : on garde la plus lisible.
    """
    notes = []
    nombres = [c for c, v in sens.items() if v["sens"] in ("quantite", "mesure", "pourcentage")]
    ordre = [c for c in nombres if sens[c].get("principale")] + [c for c in nombres if not sens[c].get("principale")]
    for i, a in enumerate(ordre):
        if sens[a]["sens"] == "ignorer":
            continue
        for b in ordre[i + 1:]:
            if sens[b]["sens"] == "ignorer":
                continue
            d = df[[a, b]].dropna()
            if len(d) >= 20 and abs(rang_corr(d[a], d[b])) >= 0.95:
                sens[b]["sens"] = "ignorer"
                notes.append(f"'{b}' suit presque exactement '{a}' (même information) : seule '{a}' est analysée.")
    groupes = [c for c, v in sens.items() if v["sens"] == "categorie"]
    dates = [c for c, v in sens.items() if v["sens"] in ("date", "annee")]
    for g in groupes:
        for t in dates:
            d = df[[g, t]].dropna()
            if len(d) and d.groupby(t)[g].nunique().max() == 1 and d[t].nunique() > d[g].nunique():
                sens[g]["sens"] = "ignorer"
                notes.append(f"'{g}' se déduit entièrement de '{t}' (même information que la date) : ignorée.")
                break
    groupes = [c for c in groupes if sens[c]["sens"] == "categorie"]
    for i, a in enumerate(groupes):
        for b in groupes[i + 1:]:
            if sens[a]["sens"] != "categorie" or sens[b]["sens"] != "categorie":
                continue
            d = df[[a, b]].dropna().astype(str)
            if d.groupby(a)[b].nunique().max() == 1 and d.groupby(b)[a].nunique().max() == 1:
                lisible, code = (a, b) if d[a].str.len().mean() >= d[b].str.len().mean() else (b, a)
                sens[code]["sens"] = "ignorer"
                notes.append(f"'{code}' et '{lisible}' se correspondent une à une (un code et son nom) : seule '{lisible}' est gardée.")
    return notes


# ═══ 3. Les analyses : une règle = un calcul + un titre + un graphique ════════

def q(nom: str) -> str:
    return '"' + str(nom).replace('"', '""') + '"'


def nb(v, d: int = 2) -> str:
    """Un nombre écrit à la française, sans décimales inutiles ; les très grands nombres en millions ou milliards."""
    if v is None:
        return "—"
    if abs(v) >= 1e9:
        return f"{v / 1e9:,.1f} milliards".replace(",", " ").replace(".", ",")
    if abs(v) >= 1e7:
        return f"{v / 1e6:,.1f} millions".replace(",", " ").replace(".", ",")
    texte = f"{v:,.{d}f}".replace(",", " ").replace(".", ",")
    return texte.rstrip("0").rstrip(",") if "," in texte else texte


def de(mot: str) -> str:
    """« de » ou « d' » devant le mot (de livres, d'observations)."""
    return "d'" + mot if mot[:1].lower() in "aeiouyhéèêàâîôû" else "de " + mot


class Calculateur:
    """Exécute les calculs de notation sur le fichier chargé une seule fois en mémoire (DuckDB, table donnees)."""

    def __init__(self, df: pd.DataFrame):
        self.con = duckdb.connect()
        self.con.register("donnees", df)

    def __call__(self, sql: str) -> list:
        lignes = self.con.execute(sql).fetchall()
        return [[float(v) if isinstance(v, (int, float, np.integer, np.floating)) and not isinstance(v, bool)
                 else (None if v is None else str(v)) for v in l] for l in lignes]

    def fermer(self):
        self.con.close()


def analyses_possibles(df: pd.DataFrame, sens: dict, une_ligne: dict, date_principale: str | None, executer) -> list:
    """Toutes les analyses permises par le sens des colonnes, chacune notée par Python entre 0 et 1."""
    col = lambda s: [c for c, v in sens.items() if v["sens"] == s]
    lib = lambda c: sens[c]["libelle"]
    quantites, mesures, pourcentages = col("quantite"), col("mesure"), col("pourcentage")
    categories, noms = col("categorie"), col("nom")
    temps = [date_principale] if date_principale else (col("annee") + col("date"))[:1]
    nombres = quantites + mesures + pourcentages
    plur, sing = une_ligne.get("pluriel") or "lignes", une_ligne.get("singulier") or "ligne"
    analyses = []

    def ajouter(**a):
        a["score"] = round(min(a["score"], 1), 3)
        analyses.append(a)

    def valeur(c):
        """Le calcul qui résume une colonne de nombres, et son nom : une somme pour une quantité, une moyenne sinon."""
        if c is None:
            return "COUNT(*)", f"Nombre {de(plur)}"
        if sens[c]["sens"] == "quantite":
            return f"SUM({q(c)})", f"{lib(c)[:1].upper() + lib(c)[1:]} (total)"
        return f"AVG({q(c)})", f"{lib(c)[:1].upper() + lib(c)[1:]} (moyenne)"

    def en_mots(expr, c):
        """Le calcul écrit en mots, à partir de la même règle que le SQL (il ne peut donc pas le contredire)."""
        if c is None:
            return f"le nombre de lignes ({plur})"
        nom = f"de la colonne « {c} » ({lib(c)})"
        if expr.startswith("SUM"):
            return f"la somme {nom}, sur les lignes qui ont une valeur"
        par = f" par {sing}" if sens[c]["sens"] == "quantite" else ""
        return f"la moyenne{par} {nom}, sur les lignes qui ont une valeur (les cases vides ne comptent pas)"

    def variantes(c):
        """Pour une quantité : le total et la moyenne par ligne ; pour le reste : la moyenne."""
        v = [(c, *valeur(c))]
        if c is not None and sens[c]["sens"] == "quantite":
            v.append((c, f"AVG({q(c)})", f"{lib(c)[:1].upper() + lib(c)[1:]} (moyenne par {sing})"))
        return v

    def comme_le_comptage(res, sql_compte):
        """Un total par groupe qui suit le nombre de lignes du groupe n'apprend rien de plus que le comptage."""
        compte = dict((r[0], r[1]) for r in executer(sql_compte))
        paires = [(r[1], compte.get(r[0])) for r in res if r[1] is not None and compte.get(r[0])]
        if len(paires) < 3:
            return False
        return abs(pd.Series([p[0] for p in paires]).corr(pd.Series([p[1] for p in paires]))) >= 0.8

    # ── Chiffres clés : le nombre de lignes, puis un chiffre par colonne de nombres ──
    ajouter(type="kpi", score=1.0, titre=f"Nombre {de(plur)}", sql="SELECT COUNT(*) AS valeur FROM donnees", unite="", colonnes=[],
            calcul=f"Le nombre de lignes du fichier propre (une ligne = un {sing}).")
    for c in nombres:
        expr, titre = valeur(c)
        ajouter(type="kpi", score=0.5 - 0.01 * nombres.index(c), titre=titre, sql=f"SELECT {expr} AS valeur FROM donnees",
                calcul=f"Sur tout le fichier : {en_mots(expr, c)}.",
                unite=sens[c]["unite"], colonnes=[c])

    # ── Évolution dans le temps (courbe), sur la date principale seulement ──
    for t in temps:
        if sens[t]["sens"] == "date":
            axe, nb_periodes = f"CAST(year({q(t)}) AS VARCHAR)", df[t].dt.year.nunique()
        else:
            axe, nb_periodes = f"CAST(CAST({q(t)} AS INTEGER) AS VARCHAR)", df[t].nunique()
        if nb_periodes < 3:
            continue
        sql_compte = f"SELECT {axe} AS x, COUNT(*) FROM donnees WHERE {q(t)} IS NOT NULL GROUP BY x"
        # Une période avec très peu de lignes (année incomplète, années anciennes isolées) donne une moyenne
        # ou un total trompeur : retirée si elle a moins de 5 lignes ou moins du quart de la période habituelle
        comptes = dict(executer(sql_compte))
        seuil = max(MIN_LIGNES_MOYENNE, 0.25 * float(np.median(list(comptes.values()))))
        petites = sorted(x for x, n_ in comptes.items() if n_ < seuil)
        garde = (f" AND {axe} NOT IN ({', '.join(repr(x) for x in petites)})") if petites else ""
        note = (f"{len(petites)} période(s) retirée(s) car elles ont trop peu de lignes (moins de {nb(seuil, 0)}) : "
                + ", ".join(petites[:6]) + (" …" if len(petites) > 6 else "")) if petites else ""
        for c, expr, titre_val in [v for c in [None] + nombres for v in variantes(c)]:
            sql = (f"SELECT {axe} AS x, {expr} AS y FROM donnees WHERE {q(t)} IS NOT NULL"
                   + (f" AND {q(c)} IS NOT NULL" if c else "") + garde + " GROUP BY x ORDER BY x")
            res = executer(sql)
            ys = [r[1] for r in res if r[1] is not None]
            if len(ys) < 3:
                continue
            variation = (max(ys) - min(ys)) / (abs(np.mean(ys)) or 1)
            if variation < 0.01:
                continue   # une courbe plate n'apprend rien
            rho = rang_corr(pd.Series(ys), pd.Series(range(len(ys))))
            redite = expr.startswith("SUM") and comme_le_comptage(res, sql_compte)
            ajouter(type="courbe", score=0.4 + 0.3 * abs(0 if np.isnan(rho) else rho) + 0.15 * min(1, variation) - (0.3 if redite else 0),
                    titre=f"{titre_val} par {lib(t)}", sql=sql, libelle_x=lib(t), libelle_y=titre_val,
                    calcul=(f"Pour chaque année de la colonne « {t} » ({lib(t)}) : {en_mots(expr, c)}. Les années sont dans l'ordre."
                            + (f" {note}." if note else "")),
                    unite=sens[c]["unite"] if c else "", colonnes=[t] + ([c] if c else []), note=note)

    # ── Classement des groupes (barres) et répartition (anneau) ──
    for g in categories:
        k = df[g].nunique()
        if pd.to_numeric(df[g].dropna().astype(str), errors="coerce").notna().all():
            continue   # des groupes nommés par des nombres (jour, mois, code) ne se classent pas : leur ordre compte
        sql_compte = f"SELECT CAST({q(g)} AS VARCHAR) AS x, COUNT(*) FROM donnees WHERE {q(g)} IS NOT NULL GROUP BY x"
        for c, expr, titre_val in [v for c in [None] + nombres for v in variantes(c)]:
            moyenne = expr.startswith("AVG")
            sql = (f"SELECT CAST({q(g)} AS VARCHAR) AS x, {expr} AS y FROM donnees WHERE {q(g)} IS NOT NULL"
                   + (f" AND {q(c)} IS NOT NULL" if c else "") + " GROUP BY x"
                   + (f" HAVING COUNT(*) >= {MIN_LIGNES_MOYENNE}" if moyenne else "") + " ORDER BY y DESC LIMIT 12")
            res = executer(sql)
            if len(res) < 2:
                continue
            ys = np.array([r[1] for r in res if r[1] is not None], dtype=float)
            if not moyenne:
                parts = ys / ys.sum() if ys.sum() else ys
                force = float(np.abs(parts - 1 / len(parts)).sum() / 2)   # écart à une répartition égale
            else:
                d = df[[g, c]].dropna()
                total = ((d[c] - d[c].mean()) ** 2).sum()
                inter = d.groupby(g)[c].apply(lambda s: len(s) * (s.mean() - d[c].mean()) ** 2).sum()
                force = min(1, 4 * float(inter / total)) if total else 0   # part de la variation expliquée par le groupe
            redite = c is not None and not moyenne and comme_le_comptage(res, sql_compte)
            score = 0.35 + 0.45 * force - (0.3 if redite else 0)
            commun = dict(sql=sql, libelle_x=lib(g), libelle_y=titre_val, unite=sens[c]["unite"] if c else "",
                          colonnes=[g] + ([c] if c else []),
                          calcul=(f"Pour chaque valeur de la colonne « {g} » ({lib(g)}) : {en_mots(expr, c)}. "
                                  + (f"Les groupes de moins de {MIN_LIGNES_MOYENNE} lignes sont retirés. " if moyenne else "")
                                  + "Classés du plus grand au plus petit, 12 groupes au plus."
                                  + (" Chaque part de l'anneau est la part de ce groupe dans le total." if 2 <= k <= 6 and not moyenne else "")))
            if 2 <= k <= 6 and not moyenne:
                ajouter(type="anneau", score=score - 0.02, titre=f"Répartition : {titre_val[0].lower() + titre_val[1:]} par {lib(g)}", **commun)
            else:
                ajouter(type="barres", score=score, titre=f"{titre_val} par {lib(g)}", **commun)

    # ── Les 10 premiers (classement des lignes par leur nom) ──
    for nm in noms[:1]:
        unique = df[nm].nunique() >= 0.9 * df[nm].notna().sum()
        for c in quantites + mesures:
            if unique:
                sql = f"SELECT CAST({q(nm)} AS VARCHAR) AS x, {q(c)} AS y FROM donnees WHERE {q(c)} IS NOT NULL ORDER BY y DESC LIMIT 10"
                titre = f"Les 10 {plur} en tête : {lib(c)}"
                calcul = f"Les 10 lignes qui ont la plus grande valeur de la colonne « {c} » ({lib(c)}), avec leur nom (colonne « {nm} »)."
            else:   # le même nom sur plusieurs lignes (ex. un pays chaque année) : on regroupe par nom
                expr, tv = valeur(c)
                sql = f"SELECT CAST({q(nm)} AS VARCHAR) AS x, {expr} AS y FROM donnees WHERE {q(c)} IS NOT NULL GROUP BY x ORDER BY y DESC LIMIT 10"
                titre = f"Les 10 premiers ({lib(nm)}) : {tv[0].lower() + tv[1:]}"
                calcul = (f"La colonne « {nm} » ({lib(nm)}) revient sur plusieurs lignes : pour chacune de ses valeurs, "
                          f"{en_mots(expr, c)} ; puis les 10 plus grandes.")
            res = executer(sql)
            if len(res) < 3:
                continue
            onzieme = executer(sql.replace("LIMIT 10", "LIMIT 1 OFFSET 10"))
            if onzieme and onzieme[0][1] == res[-1][1]:
                continue   # égalité à la 10e place : le « top 10 » serait tiré au hasard parmi les ex æquo
            moyenne = df[c].mean()
            force = min(1, (res[0][1] / moyenne - 1) / 5) if moyenne else 0
            ajouter(type="barres_horizontales", score=0.4 + 0.3 * max(force, 0), titre=titre, sql=sql, calcul=calcul,
                    libelle_x=lib(nm), libelle_y=lib(c), unite=sens[c]["unite"], colonnes=[nm, c])

    # ── Lien entre deux colonnes de nombres (nuage) ──
    for i, a in enumerate(nombres):
        for b in nombres[i + 1:]:
            d = df[[a, b]].dropna()
            if len(d) < 20:
                continue
            r = rang_corr(d[a], d[b])
            if np.isnan(r) or abs(r) < 0.3:
                continue
            sql = f"SELECT {q(a)} AS x, {q(b)} AS y FROM donnees WHERE {q(a)} IS NOT NULL AND {q(b)} IS NOT NULL"
            ajouter(type="nuage", score=0.3 + 0.5 * abs(r), titre=f"{lib(b)[:1].upper() + lib(b)[1:]} selon {lib(a)}", sql=sql,
                    calcul=(f"Chaque point est une ligne : en horizontal la colonne « {a} » ({lib(a)}), en vertical la colonne « {b} » ({lib(b)}). "
                            f"Le coefficient de corrélation de Spearman ({round(float(r), 2)}) est calculé sur les {len(d)} lignes qui ont les deux valeurs "
                            f"(entre -1 et 1 : plus il est loin de 0, plus les deux colonnes varient ensemble ; ce n'est pas une cause). "
                            f"{POINTS_NUAGE} points au plus sont dessinés."),
                    libelle_x=lib(a), libelle_y=lib(b), unite="", r=round(float(r), 2), colonnes=[a, b], limite=POINTS_NUAGE)
    return analyses


def choisir(analyses: list, principales: list) -> tuple[list, list]:
    """
    Python choisit seul, par la note. Les colonnes principales d'Atlas ne font qu'AJOUTER :
    chacune reçoit son chiffre clé et un graphique si Python ne l'avait pas déjà retenue ; elles ne retirent jamais rien.
    """
    tries = sorted([a for a in analyses if a["type"] == "kpi"], key=lambda a: -a["score"])
    kpis = [tries[0]] + [a for a in tries if a["colonnes"] and a["colonnes"][0] in principales][:MAX_KPI - 1]
    kpis += [a for a in tries if a not in kpis][:max(0, 3 - len(kpis))]   # au moins 3 chiffres clés
    graphes, vus = [], set()
    candidats = sorted([a for a in analyses if a["type"] != "kpi"], key=lambda a: -a["score"])
    # 1er passage : le meilleur graphique de chaque type ; 2e passage : on complète par note
    for passage in (1, 2):
        for a in candidats:
            cle = tuple(sorted(a.get("colonnes", [])))
            if len(graphes) == MAX_GRAPHIQUES or a in graphes or cle in vus:
                continue
            if passage == 1 and any(g["type"] == a["type"] for g in graphes):
                continue
            graphes.append(a)
            vus.add(cle)
    for a in graphes:
        a["raison"] = f"choisi par Python : meilleure note ({a['score']}) parmi les analyses de type « {a['type']} »"
    graphes.sort(key=lambda a: -a["score"])
    # Ajout : une colonne principale absente des graphiques reçoit son meilleur graphique (de préférence son top 10)
    for c in principales:
        if any(c in g.get("colonnes", []) for g in graphes):
            continue
        siens = sorted([a for a in candidats if c in a.get("colonnes", []) and a not in graphes],
                       key=lambda a: (a["type"] != "barres_horizontales", -a["score"]))
        if siens:
            siens[0]["raison"] = f"ajouté parce qu'Atlas juge la colonne « {c} » principale et qu'aucun graphique ne la montrait"
            graphes.append(siens[0])
    return kpis, graphes


# ═══ 4. Les phrases : Atlas rédige, Python vérifie chaque chiffre ═════════════

def faits_graphique(g: dict) -> dict:
    l = g["resultat"]["lignes"]
    if not l:
        return {}
    if g["type"] == "courbe":
        ys = [r[1] for r in l]
        imax, imin = int(np.argmax(ys)), int(np.argmin(ys))
        evolution = round((l[-1][1] / l[0][1] - 1) * 100, 1) if l[0][1] else None
        return {"debut": l[0], "fin": l[-1], "plus_haut": l[imax], "plus_bas": l[imin],
                "evolution_pct": evolution if evolution is not None and abs(evolution) <= 500 else None}
    if g["type"] in ("barres", "barres_horizontales", "anneau"):
        f = {"premier": l[0], "dernier": l[-1], "nombre_de_groupes": len(l)}
        total = sum(r[1] for r in l if r[1])
        if g["type"] == "anneau" and total:
            f["parts_pct"] = {r[0]: round(r[1] / total * 100, 1) for r in l}
        return f
    if g["type"] == "nuage":
        return {"correlation": g["r"], "force": "forte" if abs(g["r"]) >= 0.6 else "moyenne",
                "sens": "positive" if g["r"] > 0 else "négative"}
    return {}


def phrase_modele(g: dict) -> str:
    """La phrase toute faite, si Atlas ne répond pas ou se trompe."""
    f = g["faits"]
    if not f:
        return ""
    if g["type"] == "courbe":
        return (f"De {f['debut'][0]} à {f['fin'][0]}, la valeur passe de {nb(f['debut'][1])} à {nb(f['fin'][1])} ; "
                f"le plus haut est atteint en {f['plus_haut'][0]} ({nb(f['plus_haut'][1])}).")
    if g["type"] in ("barres", "barres_horizontales", "anneau"):
        return f"{f['premier'][0]} arrive en tête avec {nb(f['premier'][1])}, {f['dernier'][0]} ferme la marche avec {nb(f['dernier'][1])}."
    if g["type"] == "nuage":
        return (f"Les deux colonnes varient ensemble (lien {f['force']} et {f['sens']}, coefficient {nb(f['correlation'])}). "
                "Un lien n'est pas une cause.")
    return ""


PROMPT_TEXTE = """Tu es Atlas. Tu rédiges les textes d'un dashboard, en français simple, pour un visiteur qui découvre les données.
Tu reçois les chiffres clés et, pour chaque graphique, le calcul exact écrit en mots (« calcul ») et ses faits (déjà calculés).
N'utilise QUE ces chiffres : n'en calcule et n'en invente aucun. Chaque phrase doit dire exactement ce que le calcul fait :
les mêmes colonnes, la même opération (somme, moyenne, nombre de lignes), les mêmes groupes. Ne mélange jamais deux graphiques.
Écris :
- "question" : la question à laquelle le dashboard répond (une phrase, sans chiffre).
- "phrases" : pour chaque graphique (par son id), une ou deux phrases qui disent ce qu'on y voit, avec ses chiffres.
- "conclusion" : deux ou trois phrases qui relient les résultats.
Écris les nombres à la française (virgule décimale : 4,58 ; espace entre les milliers : 1 173). N'ajoute aucune unité ni monnaie absente des chiffres clés.
Ne parle jamais de cause : un lien entre deux colonnes s'écrit « va de pair avec », jamais « entraîne », « influence » ou « explique ».
Réponds uniquement en JSON : {"question": "...", "phrases": {"g1": "..."}, "conclusion": "..."}"""


def nombres_du_texte(t: str) -> list:
    """Les nombres écrits dans un texte, avec leur nombre de décimales : [(valeur, décimales)]."""
    sortie = []
    for x in re.findall(r"\d+(?:[   ]\d{3}(?!\d))*(?:[.,]\d+)?", t):
        x = re.sub(r"[   ]", "", x).replace(",", ".")
        sortie.append((float(x), len(x.split(".")[1]) if "." in x else 0))
    return sortie


def nombres_permis(kpis: list, graphes: list) -> set:
    """Tous les nombres que le texte a le droit de citer : les résultats, arrondis à 0, 1 ou 2 décimales, en milliers/millions/milliards."""
    permis = {1.0, 2.0, 3.0, 10.0, 100.0}

    def ajoute(v):
        try:
            v = abs(float(v))
        except (TypeError, ValueError):
            return
        if np.isnan(v):
            return
        for div in (1, 1e3, 1e6, 1e9):
            for d in (0, 1, 2):
                permis.add(round(v / div, d))

    def parcourir(o):
        if isinstance(o, dict):
            for v in o.values():
                parcourir(v)
        elif isinstance(o, list):
            for v in o:
                parcourir(v)
        else:
            ajoute(o)

    parcourir([k["valeur"] for k in kpis])
    for g in graphes:
        if g["type"] != "nuage":
            parcourir(g["resultat"]["lignes"])
        parcourir(g["faits"])
        permis.add(float(len(g["resultat"]["lignes"])))
    return permis


def arrondir(o):
    if isinstance(o, float):
        return round(o, 2) if abs(o) < 1000 else round(o)
    if isinstance(o, list):
        return [arrondir(x) for x in o]
    if isinstance(o, dict):
        return {k: arrondir(v) for k, v in o.items()}
    return o


PROMPT_RELECTURE = """Tu es Atlas, et tu relis les textes d'un dashboard avant leur publication.
Pour chaque graphique, tu reçois le calcul exact (écrit par Python à partir du calcul lui-même), ses faits, et la phrase proposée.
Vérifie que la phrase dit EXACTEMENT ce que le calcul fait : les bonnes colonnes (homme ou femme, Spotify ou Deezer…), la bonne opération
(somme, moyenne, nombre de lignes, corrélation), les bons groupes, et aucune affirmation que les faits ne montrent pas. Fais de même pour la conclusion,
qui doit rester fidèle à tous les calculs, et pour la question.
Si une phrase est juste, recopie-la telle quelle. Si elle est fausse ou illogique, réécris-la avec les mêmes chiffres (n'en ajoute aucun, ne parle jamais de cause).
Réponds uniquement en JSON : {"phrases": {"g1": {"probleme": "" ou "ce qui était faux", "phrase": "..."}}, "conclusion": {"probleme": "", "texte": "..."}, "question": {"probleme": "", "texte": "..."}}"""


def relire(texte: dict, entree: dict, problemes) -> dict:
    """Atlas relit ses textes face aux calculs ; une correction n'est gardée que si Python l'accepte (chiffres, monnaies, causes)."""
    a_relire = {"graphiques": [dict(g, phrase=(texte.get("phrases") or {}).get(g["id"], "")) for g in entree["graphiques"]],
                "chiffres_cles": entree["chiffres_cles"], "conclusion": texte.get("conclusion", ""), "question": texte.get("question", "")}
    try:
        rep = _appeler_analyste([{"role": "system", "content": PROMPT_RELECTURE},
                                 {"role": "user", "content": json.dumps(a_relire, ensure_ascii=False, default=str)}], "relecture")
    except Exception as e:
        print(f"[ANALYSTE] Relecture indisponible : {str(e)[:200]}")
        return texte
    corrige = dict(texte, phrases=dict(texte.get("phrases") or {}))
    for gid, v in (rep.get("phrases") or {}).items():
        if isinstance(v, dict) and v.get("probleme") and v.get("phrase") and not problemes(str(v["phrase"])):
            print(f"[ANALYSTE] Relecture {gid} : {v['probleme']}")
            corrige["phrases"][gid] = str(v["phrase"])
    for cle in ("conclusion", "question"):
        v = rep.get(cle)
        if isinstance(v, dict) and v.get("probleme") and v.get("texte") and not problemes(str(v["texte"])):
            print(f"[ANALYSTE] Relecture {cle} : {v['probleme']}")
            corrige[cle] = str(v["texte"])
    corrige["_relecture"] = rep
    return corrige


def rediger(kpis: list, graphes: list, titre: str) -> dict:
    """Atlas écrit la question, une phrase par graphique et la conclusion ; Python refuse tout texte faux."""
    for g in graphes:
        g["faits"] = faits_graphique(g)
    permis = nombres_permis(kpis, graphes)
    unites = " ".join([k["unite"] for k in kpis] + [g.get("unite", "") for g in graphes])

    def problemes(t: str) -> list:
        inventes = [n for n, d in nombres_du_texte(t) if round(n, min(d, 2)) not in permis]
        devises = [m for m in DEVISES.findall(t) if m.lower() not in unites.lower()]
        return inventes + devises + CAUSE.findall(t)

    entree = arrondir({"titre_du_jeu": titre,
                       "chiffres_cles": [{"titre": k["titre"], "valeur": k["valeur"], "unite": k["unite"], "calcul": k.get("calcul", ""),
                                          "lignes_avec_valeur": k.get("nb"), "lignes_sans_valeur": k.get("nb_sans_valeur")} for k in kpis],
                       "graphiques": [{"id": g["id"], "titre": g["titre"], "type": g["type"], "calcul": g.get("calcul", ""),
                                       "faits": g["faits"]} for g in graphes]})
    texte = None
    for essai in range(2):
        try:
            texte = _appeler_analyste([{"role": "system", "content": PROMPT_TEXTE},
                                       {"role": "user", "content": json.dumps(entree, ensure_ascii=False, default=str)}], "textes")
        except Exception as e:
            print(f"[ANALYSTE] Textes d'Atlas indisponibles : {str(e)[:200]}")
            texte = None
            break
        tout = " ".join([str(texte.get("question", "")), str(texte.get("conclusion", ""))]
                        + [str(v) for v in (texte.get("phrases") or {}).values()])
        faux = problemes(tout)
        if not faux:
            break
        print(f"[ANALYSTE] Textes refusés (essai {essai + 1}) : {faux}")
        entree["attention"] = f"Ces nombres, unités ou mots ne sont pas permis, ne les écris pas : {faux}"
    # Après deux essais, on garde seulement les morceaux justes, un par un (les autres sont remplacés ou retirés)
    texte = texte or {}
    # Relecture : Atlas compare chaque phrase au calcul exact et corrige celles qui ne disent pas ce que le calcul fait
    avant = json.loads(json.dumps(texte, default=str))
    if texte.get("phrases") or texte.get("conclusion"):
        texte = relire(texte, entree, problemes)
    corrections = [f"{gid} : {v.get('probleme')}" for gid, v in ((texte.get("_relecture") or {}).get("phrases") or {}).items()
                   if isinstance(v, dict) and v.get("probleme")]
    for g in graphes:
        p = str((texte.get("phrases") or {}).get(g["id"]) or "")
        g["phrase"] = p if p and not problemes(p) else phrase_modele(g)
    question = str(texte.get("question") or "")
    conclusion = str(texte.get("conclusion") or "")
    if not question or problemes(question):   # une question sûre, sans chiffre
        question = "Que montrent ces données ? " + " ; ".join(g["titre"] for g in graphes[:2]) + "."
    return {"question": question, "conclusion": conclusion if conclusion and not problemes(conclusion) else "",
            "relecture": {"avant": avant, "corrections": corrections}}


# ═══ 5. Le dashboard complet ══════════════════════════════════════════════════

def analyser_dataset(fiche: dict, chemin_propre: str) -> dict:
    """
    Construit le dashboard automatique, dans le format attendu par le site
    (comprehension, kpi, graphiques, filtres, conclusion), plus la description des colonnes.
    """
    titre = fiche.get("titre") or ""
    print(f"\n[ANALYSTE] ── Début de l'analyse : {titre or '(sans titre)'}")
    df = pd.read_parquet(chemin_propre) if chemin_propre.endswith(".parquet") else pd.read_csv(chemin_propre)

    # 1. Atlas donne le sens des colonnes (un seul appel)
    proposition = _appeler_analyste([
        {"role": "system", "content": PROMPT_SENS.format(sens=", ".join(f'"{k}" ({v})' for k, v in SENS.items()))},
        {"role": "user", "content": json.dumps({"titre_du_fichier": titre, "description": fiche.get("description") or "",
                                                "nombre_de_lignes": len(df), "colonnes": resume_colonnes(df)},
                                               ensure_ascii=False, default=str)},
    ], "sens des colonnes")

    # 2. Python vérifie ce sens, retire les répétitions et la date principale proposée
    sens, refus = verifier_sens(df, proposition, titre)
    notes = simplifier(df, sens)
    date_p = proposition.get("date_principale")
    if date_p not in sens or sens[date_p]["sens"] not in ("date", "annee"):
        if date_p:
            refus.append(f"Date principale '{date_p}' refusée (ce n'est pas une colonne de date ou d'année).")
        date_p = None
    une_ligne = proposition.get("une_ligne") if isinstance(proposition.get("une_ligne"), dict) else {}
    # « une ligne = un pays » alors que les pays se répètent : une ligne n'est pas un pays
    mot = str(une_ligne.get("singulier") or "").lower()
    for c, v in sens.items():
        if mot and v["sens"] in ("nom", "categorie") and mot in v["libelle"].lower() and df[c].nunique() < 0.9 * df[c].notna().sum():
            refus.append(f"« Une ligne = un {mot} » refusé : la colonne '{c}' répète les mêmes valeurs.")
            une_ligne = {"singulier": "ligne", "pluriel": "lignes"}
            break
    for r in refus + notes:
        print(f"[ANALYSTE] {r}")

    # 3-4. Python teste toutes les analyses, les note et choisit
    calc = Calculateur(df)
    try:
        analyses = analyses_possibles(df, sens, une_ligne, date_p, calc)
    finally:
        calc.fermer()
    principales = [c for c, v in sens.items() if v.get("principale") and v["sens"] != "ignorer"]
    kpis, graphes = choisir(analyses, principales)
    print(f"[ANALYSTE] {len(analyses)} analyses testées, {len(kpis)} chiffres clés et {len(graphes)} graphiques gardés")

    # Les résultats affichés sont calculés par le même moteur que les filtres (requetes.py), sur le fichier propre
    kpi = []
    for i, k in enumerate(kpis):
        r = executer_requete(chemin_propre, k["sql"])
        if not r["ok"] or not r["lignes"]:
            continue
        colonne = k["colonnes"][0] if k["colonnes"] else None
        kpi.append({"id": f"k{i}", "titre": k["titre"], "valeur": r["lignes"][0][0], "format": "nombre", "unite": k["unite"],
                    "sql": k["sql"], "colonne": colonne, "sans_base": colonne is None, "calcul": k["calcul"],
                    **base_du_kpi(chemin_propre, colonne, None, [])})
    graphiques = []
    for g in graphes:
        r = executer_requete(chemin_propre, g["sql"], limite=g.get("limite"))
        if not r["ok"] or len(r["lignes"]) < 2:
            print(f"[ANALYSTE] Graphique écarté ({g['titre']}) : {r.get('erreur', 'trop peu de lignes')}")
            continue
        graphiques.append({"id": f"g{len(graphiques) + 1}", "type": g["type"], "titre": g["titre"],
                           "x": "x", "y": "y", "serie": None, "effectif": None,
                           "libelle_x": g["libelle_x"], "libelle_y": g["libelle_y"], "libelle_serie": None,
                           "unite": g["unite"], "note": g.get("note", ""), "r": g.get("r"), "limite": g.get("limite"),
                           "calcul": g["calcul"], "raison": g.get("raison", ""),
                           "sql": g["sql"], "resultat": mettre_en_forme_resultat(r, "x", None) if g["type"] != "nuage" else r,
                           "phrase": ""})
    if not graphiques:
        raise ValueError("Aucun graphique n'a pu être calculé sur ce fichier.")

    # 5. Les filtres : les colonnes de groupes (2 à 15 valeurs), puis le mois si la date principale est une vraie date
    filtres, colonnes_calculees = [], []
    for c, v in sens.items():
        if v["sens"] == "categorie" and len(filtres) < MAX_FILTRES:
            valeurs = _valeurs_filtre(chemin_propre, c, [])
            if valeurs:
                filtres.append({"colonne": c, "valeurs": valeurs, "libelle": v["libelle"]})
    if date_p and sens[date_p]["sens"] == "date" and "mois" not in df.columns:
        calcul = {"nom": "mois", "expression": f"strftime({q(date_p)}, '%Y-%m')", "explication": f"Le mois de la colonne {date_p}"}
        valeurs = _valeurs_filtre(chemin_propre, "mois", [calcul])
        if valeurs:
            colonnes_calculees.append(calcul)
            filtres.insert(0, {"colonne": "mois", "valeurs": valeurs, "libelle": "Mois"})

    # 6. Atlas rédige, Python contrôle
    textes = rediger(kpi, graphiques, titre)
    for g in graphiques:
        g.pop("faits", None)

    dashboard = {
        "version": 3,
        "comprehension": {"question_centrale": textes["question"], "sujet": str(proposition.get("description_jeu") or ""),
                          "colonne_principale": ", ".join(principales)},
        "description": {"description_jeu": str(proposition.get("description_jeu") or ""),
                        "colonnes": [{"nom": c, "gardee": v["sens"] != "ignorer", "sens": v["sens"], "libelle": v["libelle"],
                                      "description": v["description"]} for c, v in sens.items()]},
        "verifications": refus + notes,
        "relecture": textes["relecture"]["corrections"],
        "colonnes_calculees": colonnes_calculees,
        "kpi": kpi,
        "graphiques": graphiques,
        "filtres": filtres,
        "conclusion": textes["conclusion"],
        "pistes": [],
        "effectif_min": 0,
    }
    print(f"[ANALYSTE] ✓ Dashboard prêt : {len(graphiques)} graphique(s), {len(kpi)} chiffre(s) clé(s), {len(filtres)} filtre(s)")
    return dashboard
