# Tea Time English

Application web d'exercices d'anglais pour la classe de Miss Kokkinis. PWA installable,
publiée par GitHub Pages sur https://pirrone2917.github.io/teatime-english/ et utilisée
par toute la classe. Interface et explications **en français** ; seul le contenu enseigné
est en anglais.

`tools/README.md` décrit la fabrication en détail. Ce fichier-ci donne les règles à
connaître avant de toucher au dépôt.

## La règle qui ne se discute pas

**On ne modifie que `src/tea-time-english.html`.**

`index.html`, `sw.js`, `manifest.webmanifest`, `icons/` et `tts.json` à la racine sont
**fabriqués**. Toute modification directe sur ces fichiers sera écrasée au prochain build.
Si une correction semble devoir se faire dans `index.html`, c'est qu'on s'est trompé de
fichier.

## Fabriquer et vérifier

```bash
cd tools && npm install     # la première fois seulement
cd .. && python3 tools/build.py
```

`build.py` fabrique le site **puis lance les tests**. La dernière ligne doit dire :

> Tous les tests passent : prêt à publier

**Rien n'est commité ni publié avant cette ligne.** Si les tests échouent, on corrige la
source et on relance. Jamais de contournement, jamais de test désactivé.

## Routine hebdomadaire — le cas normal

Francesco envoie des photos de la fiche vue en cours. Le travail attendu, sans qu'il ait
à le redemander :

1. Lire les photos et en tirer le contenu réellement travaillé en classe.
2. Créer la station dans `SK` si le thème est nouveau, sinon enrichir la station existante.
3. Écrire les questions, en variant les types (voir ci-dessous).
4. Mettre à jour le marqueur de dernière leçon :
   ```js
   const LAST={id:'2026-11-30',skills:['talk','town'],label:'Parler : ma maison, ma ville'};
   ```
   `id` = la date du cours, `skills` = les stations vues, `label` = ce qui s'affiche
   sur l'accueil sous « vu en classe ».
5. Lancer `python3 tools/build.py` et attendre la ligne de succès.
6. Commiter avec un message qui nomme le cours et ce qui a été ajouté
   (ex. « Cours du 23/11 : stations "Essayer & payer" et "Lecture : Thanksgiving" »),
   puis pousser. GitHub Pages et le worker se déploient seuls.

Francesco n'a pas à connaître le build ni les tests : c'est notre part du travail.
Il envoie des photos, il reçoit une leçon en ligne qui marche.

## Écrire du contenu

Une station dans `SK` :

```js
{id:'town',lvl:2,name:'La ville',ic:'🏙',c:'#E86A10',sheet:"<p>fiche de cours en HTML</p>"}
```

`lvl` vaut 1 ou 2. `sheet` est la fiche de révision affichée avant les exercices.

Les aides pour créer les questions :

| Aide | Type | Signature |
|---|---|---|
| `M` | QCM | `M(skill, prompt, opts, why, x)` |
| `G` | À trous | `G(skill, prompt, acc, why, x)` |
| `O` | Remise en ordre | `O(skill, prompt, sentence, why, x)` |
| `D` | Dictée | `D(skill, word, why, x)` |
| `X` | Associations | `X(skill, title, pairs, why)` |

Conventions à respecter :

- **Dans un QCM, la première option est toujours la bonne.** Elles sont mélangées à
  l'affichage. Aucun QCM ne doit avoir deux options identiques, ni deux options
  défendables — les tests refusent les deux cas.
- `acc` est la **liste** des réponses acceptées. Y mettre toutes les formulations justes
  (britannique et américaine, contractée et non contractée, familière et soutenue).
- `why` explique la règle, en français, à un débutant. C'est ce que l'élève lit après
  s'être trompé : c'est la partie qui fait apprendre, pas un rappel formel.
- `wr:{...}` donne une explication **sur mesure** pour une faute prévisible :
  ```js
  {wr:{"whites trainers":"La couleur ne prend <b>jamais de -s</b> : white trainers."}}
  ```
  À utiliser dès qu'une faute est typique d'un francophone.
- `Lc(en, fr, note)` crée une carte de leçon, `T(faute, attendu, html)` enregistre un
  piège reconnu avec son explication.
- Pas de contenu inventé : on s'en tient à ce que montrent les photos du cours. Mieux vaut
  une station courte et juste qu'une station gonflée de choses non vues en classe.

## Quand une correction est signalée comme fausse

C'est le cas le plus fréquent : un élève a donné une réponse juste qui a été refusée.
L'ordre compte.

1. Ajouter la réponse et la décision attendue dans `tools/tests/bank.json`.
2. Lancer les tests : **la nouvelle ligne doit échouer.** Si elle passe déjà, le cas n'est
   pas celui qu'on croit.
3. Corriger la source jusqu'à ce que tout passe.

Ainsi la même fausse correction ne peut pas revenir. Ne jamais corriger la source sans
avoir d'abord écrit le test.

## Le serveur (`worker/`)

Cloudflare Worker `teatime-api` : statistiques anonymes, voix, ligue, rappel, codes de
transfert. Base D1 `teatime`, cron quotidien à 00h10, tableau de bord sur `/dash` protégé
par le secret `DASH_KEY`.

- Il se redéploie **à chaque push**. Une erreur ici casse l'appli pour toute la classe.
- `keep_vars = true` dans `wrangler.toml` : ne pas supprimer les variables ajoutées côté
  Cloudflare.
- Ne pas y toucher sans demande explicite. Un changement de contenu n'exige jamais de
  modifier le worker.
- Aucun secret, aucune clé, aucun identifiant dans le dépôt.

## Données des élèves

Les statistiques sont **anonymes** et le restent. Ne jamais ajouter de collecte de nom,
de classe, d'adresse ou d'identifiant d'appareil permettant de remonter à un élève.
Les codes de transfert expirent au bout de 7 jours : ne pas allonger ce délai sans
en parler, et ne jamais présenter un code comme une sauvegarde définitive.

## Ton

Les messages de l'appli parlent à un élève débutant, en français, avec bienveillance et
sans jargon grammatical inutile. Les messages de commit sont en français et disent ce qui
change pour l'élève, pas ce qui change dans le code.
