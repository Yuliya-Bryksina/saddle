# Saddle

Walks and rides in New Zealand. A web app for the iPhone home screen, test version.

- Real DOC tracks, huts and campsites, with an elevation profile for each track
- Topographic map with contours that can be saved for use without signal
- GPS trip recording, route following, off-track warning, logbook, GPX in and out
- Hourly forecast for the time you reach each part of the track

`docs/` is the built app that GitHub Pages serves. The source is in `src/`.

    npm install
    npm run build     # writes dist/, then copies it to docs/

Trips, position and the emergency contact are stored only on the phone.

This is a test version. Do not rely on it alone in the hills: carry a paper map or a proven app, and a distress beacon.

## Data

Tracks, huts, campsites: Department of Conservation Te Papa Atawhai, CC BY 4.0.
Map: © OpenStreetMap contributors (ODbL), OpenMapTiles, OpenFreeMap.
Heights: Terrain Tiles (Mapzen, AWS Open Data) including LINZ data.
Forecast: Open-Meteo, CC BY 4.0, non-commercial use.
Fonts: Barlow, SIL Open Font License.
