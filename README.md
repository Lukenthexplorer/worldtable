# Velha Era

The site our group plays on: a world map with campaigns, character sheets, maps to walk on, dice, fights and cutscenes. ([Em português](LEIA-ME.md))

It is plain JavaScript with no framework. `site/` is what people see, `cloud/` is the server that saves the world and decides what each player may see.

## Run it on your computer

1. Install [Node.js](https://nodejs.org) 22 or newer.
2. In this folder, run `npm install` once.
3. Run `npm start` and open the address it prints. You are the master of a small example world.

Save a file and reload the page to see your change. To be a player too, add one on the Players page and sign in as them in a private window. Your copy is separate from the real site, so nothing you do there can break the group's world. Delete the `.local` folder to start over.

## Where the gameplay is

| To change | Look in |
| --- | --- |
| Rules and numbers: classes, skills, armor, weapons, conditions, Hit Points, attacks | `site/rules.js` |
| What each kind of person can do at level 1 | `site/looks/species.js` |
| Turn order: whose turn is next | `site/guide/turns.js` |
| The fight on screen, tips, "What can I do?" | `site/guide/guide.js`, texts in `site/guide/words.js` |
| Making a character, step by step | `site/guide/make.js` |
| Clicking an enemy, choosing an attack, walking up to it, rolls the master asks for | `site/look/table.js` |
| Walking on maps, doors, the map editor | `site/maps.js` (drawing and paths: `site/local.js`) |
| Kinds of maps that "New map" can make | `site/mapgen.js`, `site/maps/kinds.js` |
| Starting and running a session, the waiting room | `site/play.js` |
| The page after a session | `site/ending/ending.js` |
| Dice | `site/dice/dice.js` |
| Character sheets, groups, people, lore pages | `site/app.js` |
| Monsters and spells (free D&D rules, SRD 5.2.1) | `site/srd-monsters.json`, `site/srd-spells.json` |
| Close-up view and light | `site/closeup/`, `site/look/scene.js`, `site/look/light.js` |
| World map | `site/map.js`, `site/world/` |
| Cutscenes | `site/cutscenes/` |
| Portuguese texts | `lang-source/pt/`, then `node lang-source/build.js` (don't edit `site/lang/pt.js` by hand) |

**What players are allowed to do is decided on the server**, in `cloud/src/index.js`. `playerDo` holds what a player can do (`step`, `act`, `roll`, `death`, `hd`, `door`, `pass`...) and `masterDo` what the master can. A new action usually needs a button in `site/` and a function there.

**What players are allowed to see** is in `cloud/src/view.js`. A new field on a character, map or group stays hidden from players until it is listed there. Keep it that way for anything secret.

The files in `site/` load in the order written in `site/index.html`, and later ones replace functions from earlier ones. If a change seems to do nothing, search for the function's name: a later file may have its own version. For example, `site/look/scene.js` and `site/world/view.js` replace the drawing in `local.js` and `map.js`.

## Check that nothing broke

Run `npx playwright install chromium` once, then:

- `npm test` runs every test, which takes several minutes
- `npm test -- rules play guide` runs only those

`server` tries to cheat and to read the master's secrets as a player, so run it after changing anything in `cloud/src/`. The tests were written on Linux and leave pictures in `/tmp`.

## Send a change

Work on a branch and open a pull request, so the others can look before it goes online. Saving to this repo **does not** change the real site.

To put it online, the owner of the Cloudflare account runs `npm run publish-site` with `CLOUDFLARE_API_TOKEN` set. Do it when nobody is playing. The saved world stays as it is.

## Never put in this repo

Passwords, sign-in links, Cloudflare tokens, or backups of the real world: they hold the master's secrets. `.gitignore` already leaves out the usual ones.

The licences of the fonts, the PDF reader and the picture tools are beside their files. This work includes material from the System Reference Document 5.2.1 by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd under the [Creative Commons Attribution 4.0 licence](https://creativecommons.org/licenses/by/4.0/legalcode).
