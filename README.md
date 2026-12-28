# Moroccool Planner

One sentence, in any language, becomes a day-by-day Morocco trip built from Moroccool's own hotels and restaurants.

## Open it in Google AI Studio
In Build mode, open the **+** menu in the prompt box and choose **Import from GitHub**, then pick this repository. AI Studio supplies the Gemini key itself.

After the import, a good first message is: "Run this app as it is. Do not redesign or rewrite any file."

## Put it on GitHub from the browser
GitHub's web page takes a limited number of files at a time, and the folder names must stay as they are. Upload the `public` folder in two parts: first on its own with only `satellite` inside, then with the rest. Upload everything else last.

## Run it yourself
Node 22 or newer. Create a file named `.env.local` holding `GEMINI_API_KEY=your-key`, then `npm install` and `npm run dev`. The app opens on http://localhost:3000. Without a key it still works, using simple rules in place of AI.

## Where things are
- `src/glass/` is the interface: `scene.ts` draws the glass, `PhotoMap.tsx` the photo pins, `glass.css` the styling.
- `server/trip.ts` decides which places are allowed and when. Gemini only suggests.
- `server/gemini.ts` is the only file that talks to Gemini.
- `server/listings.ts` reads api.moroccool.com and removes private fields.
- `server/sights.ts` is the list of sights. It still needs Moroccool's review.
- `src/glass/voice.ts` listens to the microphone and draws the voice.
- `public/sights/` holds the sight photos, from Wikimedia Commons. `shared/sight-photos.json` names each photographer and licence. The app shows that credit when a sight is opened; the licences require it, so keep it visible.
- `public/map/` holds the city maps. Data © OpenStreetMap contributors, Overture Maps.

- `public/satellite/` holds the satellite pictures: `region.webp` (north-west Africa and the seas around it), `6/` (all of Morocco), `8/` (the north, about 65 metres per dot) and one file per city (10 metres per dot, soft up close). They are made from ESA WorldCover 2021, CC BY 4.0, which contains modified Copernicus Sentinel data; the map shows this credit, and it must stay.
- `src/glass/Sheets.tsx` holds the panels: trip options, answers, spoken guide, Darija phrases, sharing. `say.ts` holds their words in four languages; the Darija needs a native check.

## Settings, all optional
- `VITE_SATELLITE_TILES`: a map provider's satellite address with `{z}/{x}/{y}` and your key, for sharper pictures. The key is visible in the browser, so limit it to your domain, and add the provider's credit in `src/App.tsx`.
- `PLANNER_MODEL` and `SPEECH_MODEL`: other Gemini models.

Questions about a trip use Google Search through Gemini, and the spoken guide uses Gemini's voice. Both can cost money beyond the free allowance.

`npm test` checks the planner.
