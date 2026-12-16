/*
 * =====================================================================
 *  FRENCH TEXT: every French word shown on the views is in this list.
 * =====================================================================
 *
 *  The "language" view property picks what the views show: English,
 *  French (the French alone), or Bilingual (the French beside or under
 *  the English). It defaults to English.
 *
 *  To change a translation, edit the text between the double quotes and
 *  save. Then refresh the views (refresh the browser sources in OBS);
 *  they only read this file when they load.
 *
 *  - Change only the text inside the quotes. Keep the name before the
 *    colon, the quotes, and the comma at the end of the line.
 *  - Apostrophes are fine ("l'entretien"). Don't type a double quote
 *    inside the text; use « » instead.
 *  - {n} is replaced with a number: the laps left, or the lane.
 *  - Leave the quotes empty ("") to show the English alone for that item,
 *    in every language.
 *
 *  The comment after each line shows where it appears and how it looks
 *  next to the English.
 */
window.FRENCH_TEXT = {
  // Startlist and results views: badge above the event name
  startlist:         "Liste de départ",          // STARTLIST · LISTE DE DÉPART
  unofficialResults: "Résultats non-officiels",  // UNOFFICIAL RESULTS · RÉSULTATS NON-OFFICIELS

  // Event name, second line (startlist, results and race overlays)
  advancement:       "Avancement",               // ADVANCEMENT · AVANCEMENT (2 + 2)

  // Startlist rows: small second line under "Lane 3"; lap counter card label
  lane:              "Couloir {n}",              // LANE 3 / COULOIR 3 (lap counter: LANE 3 · COULOIR 3)

  // Results rows: skater who hasn't finished yet (two lines)
  pending:           "En attente",               // PENDING / EN ATTENTE

  // Race overlays: placard above the skaters
  bellLap:           "Dernier tour",             // BELL LAP · DERNIER TOUR
  lapsToGo:          "{n} tours à faire",        // 5 LAPS TO GO · 5 TOURS À FAIRE

  // Announcements, title, track_maintenance, racing_resumes_shortly, video_review_in_progress
  liveUpdate:        "En direct",                // LIVE UPDATE · EN DIRECT (label above the message)
  trackMaintenance:  "Entretien de la glace en cours...",   // second line under TRACK MAINTENANCE IN PROGRESS...
  racingResumes:     "La compétition reprendra sous peu...", // second line under RACING WILL RESUME SHORTLY...
  videoReview:       "Révision vidéo en cours...",          // second line under VIDEO REVIEW IN PROGRESS...
};
