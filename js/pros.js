// Published settings, read on 2026-12-31. 5x and 12x sliders are left out: Y11S3 removed those scopes.
// mult null means the source does not list a multiplier, so the default 0.02 is assumed and shown as such.
const L = 'https://prosettings.net/lists/rainbow-six-siege/', P = (s) => `https://prosettings.net/players/${s}/`;
export const CHECKED = 'December 31, 2026';
const row = (name, team, kind, dpi, mult, sens, ads, fov, aspect, src, note) => ({ name, team, kind, dpi, mult, h: sens[0], v: sens[1] ?? sens[0], ads: { '1': ads[0], '2.5': ads[1], '3.5': ads[2] }, fov, aspect, src, note });
export const PROS = [
  row('Spoit', 'Shopify Rebellion', 'pro', 1600, 0.001, [60], [35, 65, 75], 89, '3:2', P('spoit'), 'Updated Dec 7, 2026'),
  row('Beaulo', 'Retired, creator', 'creator', 800, 0.002, [38], [58, 100, 110], 90, '4:3', P('beaulo'), 'Updated Oct 26, 2026'),
  row('Shaiiko', 'G2 Esports', 'pro', 400, 0.02, [12], [35, 61, null], 84, '4:3', P('shaiiko'), 'Updated Nov 3, 2026'),
  row('Jynxzi', 'Creator', 'creator', null, null, [40, 20], [24, 32, 35], 90, '16:9', P('jynxzi'), 'Controller. Updated Jun 10, 2026'),
  row('Pengu', 'Creator', 'creator', 1600, 0.02, [2], [58, 102, 103], 85, '16:10', L),
  row('KingGeorge', 'Creator', 'creator', 800, 0.02, [15], [16, 28, 29], 90, '16:9', L),
  row('MacieJay', 'Creator', 'creator', 400, 0.02, [11], [60, 80, 82], 75, '16:9', L),
  row('Oozie', 'Creator', 'creator', 400, 0.00223, [88], [53, 87, 100], 90, '16:10', P('oozie'), 'Updated Jul 30, 2025'),
  row('Handyy', 'FaZe Clan', 'pro', 400, 0.02, [9], [25, 49, null], 90, '4:3', L),
  row('Cyber', 'FaZe Clan', 'pro', 800, 0.02, [5], [35, 59, null], 90, '16:9', L),
  row('Soulz1', 'FaZe Clan', 'pro', 400, 0.02, [9], [34, 48, null], 90, '4:3', L),
  row('VITAKING', 'FaZe Clan', 'pro', 400, null, [8], [31, 31, 31], 90, '16:9', L),
  row('Alem4o', 'G2 Esports', 'pro', 400, 0.02, [12], [31, 52, 54], 90, '3:2', L),
  row('Doki', 'G2 Esports', 'pro', 400, 0.02, [12], [24, 42, 42], 84, '4:3', L),
  row('Stompn', 'G2 Esports', 'pro', 800, 0.02, [6], [37, 61, null], 90, '4:3', 'https://www.r6sens.com/player/7', 'Sent in by the player. Updated Dec 15, 2026'),
  row('Benjamaster', 'G2 Esports', 'pro', 800, null, [6], [58, 102, 103], 90, '3:2', L),
  row('Ambi', 'Shopify Rebellion', 'pro', 800, 0.02, [12], [42, 42, 42], 84, '4:3', L),
  row('njr', 'DarkZero', 'pro', 800, 0.02, [12], [31.5, 31.5, 31.5], 90, '16:10', L),
  row('Fultz', 'DarkZero', 'pro', 400, 0.02, [9], [59, 102, 103], 90, '4:3', L),
  row('BriD', 'Team Falcons', 'pro', 400, 0.02, [6], [58, 87, 89], 90, '4:3', L),
  row('Solotov', 'Team Falcons', 'pro', 400, 0.02, [12], [28, 28, 28], 84, '4:3', L),
  row('Kheyze', 'FURIA', 'pro', 400, null, [11], [29, 49, 49], 84, '4:3', L),
  row('Paluh', 'W7M', 'pro', 400, 0.02, [10], [28, 49, 49], 88, '4:3', L),
  row('FelipoX', 'Team Liquid', 'pro', 400, 0.002, [10], [28, 45, null], 90, '3:2', L, 'The listed 10 at 0.002 is ten times slower than any other pro, so it is probably 0.02 or 100. Check before you copy it.'),
  row('Mowwwgli', 'Twisted Minds', 'pro', 400, 0.002, [12], [40, 40, 40], 84, '4:3', L, 'The listed 12 at 0.002 is ten times slower than any other pro, so it is probably 0.02 or 120. Check before you copy it.'),
  row('Rexen', 'Cloud9', 'pro', 800, 0.02, [6], [32, 55, 56], 90, '4:3', L),
  row('Deapek', 'Team Secret', 'pro', 800, 0.02, [5], [58, 98, 99], 90, '4:3', L),
  row('Yoggah', 'Geekay Esports', 'pro', 400, 0.0166, [8], [45, 69, 70], 90, '16:9', L),
  row('Canadian', 'Free agent', 'pro', 800, 0.02, [4], [25, 43, 43], 90, '3:2', L),
  row('Kantoraketti', 'Free agent', 'pro', 800, 0.02, [5], [32, 55, 56], 90, '4:3', L),
  row('UUNO', 'Free agent', 'pro', 400, 0.02, [11], [42, 74, 74], 90, '16:10', L),
].map((p) => ({ ...p, suspect: /ten times slower/.test(p.note ?? '') }));
