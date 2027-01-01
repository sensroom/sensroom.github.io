// Recoil of Siege's automatic guns on mouse and keyboard, in degrees of view movement.
// Numbers: siegedex.com, which reads them from the installed game and checked them for Y11S4.1 on December 22, 2026.
export const GUNS_SOURCE = { name: 'Siegedex', url: 'https://siegedex.com/weapons?tool=recoil', checked: 'Year 11 Season 4.1, December 22, 2026' };
const CAP = 30; // the view stops climbing this far above where the spray started

// id, name, type, rounds a minute, magazine, first kick [furthest left, furthest right, times stronger],
// then stages [from bullet, up, furthest left, furthest right, growth per bullet, largest growth]
const ROWS = [
  ['r4c', 'R4-C', 'Assault rifle', 859, 25, [-0.1, 0.6, 1.55], [[0, 1.85, -0.46, 0.47, 0, 1], [3, 1.85, -0.5, 1.97, 0, 1], [8, 2.1275, -0.75, 2.5, 0, 1], [25, 2.405, -0.75, 2.75, 0, 1]]],
  ['m4', 'M4', 'Assault rifle', 750, 30, [-0.1, 0.25, 1.4], [[0, 1.9, -0.3, 0.35, 0, 1], [4, 1.9, -0.61, 1.3, 0, 1], [12, 2.185, -1, 1.7, 0.0077, 1.1], [25, 2.47, -1, 2, 0, 1]]],
  ['416', '416-C Carbine', 'Assault rifle', 739, 25, [-0.1, 0.4, 1.7], [[0, 1.7, -0.16, 0.46, 0, 1], [2, 1.7, -1.1, 1.35, 0.05, 1.2], [10, 2, -1.76, 2.7, 0, 1]]],
  ['556', '556XI', 'Assault rifle', 689, 30, [-0.2, 0.3, 1.45], [[0, 1.4, -0.26, 0.26, 0, 1], [3, 1.4, -0.82, -0.62, 0, 1], [8, 1.61, -2, 0.6, 0.0029, 1.05], [25, 1.68, -2.15, 0.9, 0, 1]]],
  ['ak12', 'AK-12', 'Assault rifle', 850, 30, [-0.1, 0.1, 1.6], [[0, 1.85, -0.26, 0.26, 0, 1], [3, 1.85, -0.2, 1.4, 0, 1], [10, 2.1275, 0, 1.8, 0.0033, 1.05], [25, 2.405, 0, 2, 0.05, 2]]],
  ['c8', 'C8-SFW', 'Assault rifle', 837, 30, [-0.15, 0.25, 1.75], [[0, 1.55, -0.46, 0.46, 0, 1], [3, 1.5, -1.06, 1.07, 0, 1], [12, 1.725, -1.8, 2.4, 0, 1], [25, 2.015, -1.8, 2.6, 0, 1]]],
  ['f2', 'F2', 'Assault rifle', 978, 25, [-0.15, 0.45, 1.7], [[0, 2, -0.38, 0.36, 0, 1.2], [3, 2, -0.8, 1.5, 0, 1.2], [9, 2.3, -1.34, 2.5, 0, 1.2]]],
  ['l85', 'L85A2', 'Assault rifle', 669, 30, [-0.1, 0.3, 1.45], [[0, 1.5, -0.28, 0.26, 0, 1], [3, 1.5, -0.91, -0.1, 0, 1], [12, 1.725, -2.71, 2.2, 0, 1], [25, 1.95, -2.8, 2.2, 0, 1]]],
  ['552', '552 Commando', 'Assault rifle', 690, 30, [-0.15, 0.4, 1.55], [[0, 1.6, -0.36, 0.36, 0, 1], [3, 1.6, -1.91, 2.31, 0, 1], [8, 1.84, -2.55, 2.85, 0.0147, 1.25], [25, 2.08, -2.55, 3, 0, 1]]],
  ['g36c', 'G36C', 'Assault rifle', 779, 30, [-0.125, 0.25, 1.4], [[0, 1.75, -0.5, 0.4, 0, 1], [3, 1.75, -1.11, 0.9, 0, 1], [6, 2.0125, -1.6, 1, 0.0079, 1.15], [25, 2.275, -2, 1.8, 0, 1]]],
  ['arx', 'ARX200', 'Assault rifle', 700, 20, [-0.1, 0.225, 1.4], [[0, 1.72, 0, 0.4, 0, 1], [3, 1.72, 0.5, 1.25, 0, 1], [12, 1.978, 0.5, 2.5, 0, 1]]],
  ['m762', 'M762', 'Assault rifle', 729, 30, [-0.1, 0.3, 1.6], [[0, 2, -0.35, 0.3, 0, 1], [3, 2, -1.5, 1, 0.0111, 1.1], [12, 2.3, -2.1, 1.8, 0.0154, 1.2], [25, 2.6, -2.2, 2, 0.03, 2]]],
  ['v308', 'V308', 'Assault rifle', 699, 50, [-0.2, 0.4, 1.5], [[0, 1.5, -0.5, 0.5, 0, 1], [3, 1.5, -1, 1, 0, 1], [8, 1.725, -1.2, 1.2, 0.0059, 1.1], [25, 1.95, -1.5, 1.5, 0, 1]]],
  ['type89', 'Type-89', 'Assault rifle', 848, 20, [-0.15, 0.25, 1.3], [[0, 1.75, -0.36, 0.6, 0, 1], [3, 1.75, 0, 2.3, 0.0133, 1.16], [15, 2.0125, 0, 3, 0, 1]]],
  ['sc3000', 'SC3000K', 'Assault rifle', 800, 25, [-0.15, 0.25, 1.2], [[0, 2.1, -0.1, 0.2, 0, 1], [3, 2.1, -0.55, 1.3, 0.02, 1.1], [10, 2.415, -0.95, 2.15, 0, 1.2]]],
  ['f90', 'F90', 'Assault rifle', 780, 30, [-0.125, 0.25, 1.35], [[0, 1.7, -0.25, 0.26, 0, 1], [3, 1.7, -0.9, 0.91, 0, 1], [9, 1.955, -2.95, 2.96, 0.0063, 1.1], [25, 2.21, -3, 3.25, 0, 1]]],
  ['auga2', 'AUG A2', 'Assault rifle', 719, 30, [-0.3, 0.4, 1.21], [[0, 1.6, -0.3, 0.3, 0, 1], [3, 1.6, -1, 0.95, 0, 1], [8, 1.792, -1.9, 1.5, 0.0088, 1.15], [25, 2.08, -2.3, 1.1, 0, 1]]],
  ['spear', 'Spear .308', 'Assault rifle', 699, 30, [-0.1, 0.3, 1.2], [[0, 1.9, -0.26, 0.28, 0, 1], [3, 1.9, -0.3, 1.4, 0, 1], [8, 2.185, -1.44, 2.1, 0.0118, 1.2], [25, 2.47, -1.65, 2.1, 0.025, 2]]],
  ['mp5', 'MP5', 'Submachine gun', 799, 30, [-0.175, 0.25, 1.4], [[0, 1.74, -0.26, 0.26, 0, 1], [3, 1.74, -0.9, 1.95, 0, 1], [10, 2.001, -1.05, 1.75, 0.0133, 1.2], [25, 2.262, -1.05, 2.25, 0, 1]]],
  ['mp7', 'MP7', 'Submachine gun', 899, 30, [-0.15, 0.3, 1.5], [[0, 1.4, -0.2, 0.2, 0, 1], [3, 1.4, -1.5, 1.05, 0, 1], [10, 1.61, -2, 1.6, 0.02, 1.3], [25, 1.82, -2.6, 1.7, 0, 1]]],
  ['mpx', 'MPX', 'Submachine gun', 830, 30, [-0.1, 0.25, 1.525], [[0, 1.53, -0.3, 0.3, 0, 1], [3, 1.53, -0.55, 0.88, 0, 1], [10, 1.7595, -1.74, 1.74, 0.008, 1.12], [25, 1.989, -1.94, 1.94, 0.005, 1.1]]],
  ['vector', 'Vector .45 ACP', 'Submachine gun', 1200, 25, [-0.35, 0.65, 1.4], [[0, 1.5, -0.2, 0.2, 0, 1], [4, 1.5, -1.25, 1.25, 0.0583, 1.35], [10, 1.725, -1.8, 1.8, 0, 1]]],
  ['ump', 'UMP45', 'Submachine gun', 599, 25, [-0.1, 0.275, 1.4], [[0, 1.35, -0.1, 0.1, 0, 1], [3, 1.35, -1.5, 2, 0, 1], [25, 1.5525, -2, 3, 0, 1]]],
  ['scorpion', 'Scorpion EVO 3 A1', 'Submachine gun', 1079, 40, [-0.1, 0.75, 1.7], [[0, 1.5, -0.75, 0.4, 0, 1], [2, 1.2, -1.75, 1, 0.1125, 1.45], [6, 1.38, -2.55, 1, 0.06, 1.3], [11, 1.95, -2.7, 1.75, 0.125, 1.5]]],
  ['commando-9', 'Commando 9', 'Assault rifle', 780, 25, [-0.2, 0.8, 1.8], [[0, 1.35, -0.75, 0.86, 0.1, 1.5], [5, 1.35, -0.96, 1, 0.1, 1.5], [12, 1.5525, -1.08, 1.14, 0.1, 1.5]]],
  ['k1a', 'K1A', 'Submachine gun', 720, 30, [-0.1, 0.4, 1.5], [[0, 1.85, -0.28, 0.28, 0, 1], [3, 1.85, -0.1, 1.5, 0, 1], [6, 2.1275, -0.3, 2, 0.0158, 1.3], [25, 2.405, -0.3, 2.5, 0, 1]]],
  ['p90', 'P90', 'Submachine gun', 968, 50, [-0.15, 0.4, 1.4], [[0, 1.2, -0.2, 0.2, 0, 1], [3, 1.2, -1, 1, 0, 1], [10, 1.38, -2.2, 1.8, 0.011, 1.22], [30, 1.56, -2.4, 2, 0, 1]]],
  ['mx4', 'Mx4 Storm', 'Submachine gun', 948, 30, [-0.1, 0.25, 1.55], [[0, 1.7, -0.28, 0.26, 0, 1], [3, 1.7, -1.25, 0.95, 0, 1], [10, 1.955, -2.75, 1.6, 0.02, 1.3], [25, 2.21, -3.3, 1.6, 0, 1]]],
  ['t5', 'T-5 SMG', 'Submachine gun', 899, 30, [-0.25, 0.25, 1.3], [[0, 1.8, -0.28, 0.28, 0, 1], [3, 1.8, -0.58, 0.58, 0, 1], [10, 2.07, -1.44, 1.44, 0.0233, 1.35], [25, 2.34, -2, 1.44, 0.1, 2]]],
  ['9x19-vsn', '9x19VSN', 'Submachine gun', 749, 30, [-0.1, 0.25, 1.3], [[0, 1.85, -0.2, 0.2, 0, 1], [3, 1.85, -0.6, 1.9, 0, 1], [8, 2.1275, -1.34, 2.54, 0.0118, 1.2], [25, 2.405, -1.34, 3.04, 0, 1]]],
  ['alda', 'ALDA 5.56', 'Light machine gun', 900, 80, [-0.1, 0.45, 1.3], [[0, 1.75, -0.55, 0.55, 0, 1], [2, 1.75, -0.9, 0.9, 0, 1], [8, 2.0125, -1.4, 1.4, 0.0136, 1.3], [30, 2.275, -1.8, 1.8, 0.07, 1.5]]],
  ['smg11', 'SMG-11', 'Machine pistol', 1271, 16, [-0.2, 0.8, 1.7], [[0, 1.7, -0.2, 0.2, 0, 1], [4, 1.7, -2.35, 0.55, 0, 1], [6, 1.7, -2, 2, 0, 1]]],
  ['smg12', 'SMG-12', 'Machine pistol', 1273, 22, [0, 0.7, 1.7], [[0, 1.8, -0.25, 0.15, 0, 1], [3, 1.8, -2.1, 0.1, 0, 1], [12, 1.8, -2.3, 2.3, 0.0231, 1.3], [25, 2.34, -2.6, 2.6, 0, 1]]],
  ['6p41', '6P41', 'Light machine gun', 680, 100, [-0.2, 0.325, 1.5], [[0, 2.15, -0.25, 0.75, 0, 1], [2, 2.15, -0.5, 0.8, 0.0063, 1.05], [10, 2.365, -0.75, 1.8, 0.0075, 1.15], [30, 2.58, -0.75, 2.75, 0.02, 2]]],
  ['ak74', 'AK-74M', 'Assault rifle', 649, 40, [-0.05, 0.2, 1.8], [[0, 1.35, -0.2, 0.3, 0, 1], [3, 1.35, 0.618, 1.5, 0, 1], [12, 1.5525, -0.2, 2, 0.0056, 1.1], [30, 1.755, -2, 3.4, 0, 1]]],
  ['ar33', 'AR33', 'Assault rifle', 748, 25, [-0.1, 0.3, 1.5], [[0, 1.5, -0.26, 0.28, 0, 1], [3, 1.5, -3.99, 4.1, 0, 1], [9, 1.725, -4.04, 4.15, 0, 1]]],
  ['bearing9', 'Bearing 9', 'Machine pistol', 1098, 25, [-0.2, 0.8, 1.7], [[0, 1.7, -0.2, 0.2, 0, 1], [4, 1.7, -2.35, 0.55, 0, 1], [6, 1.7, -2, 2, 0, 1]]],
  ['c75', 'C75 Auto', 'Machine pistol', 999, 26, [-0.125, 0.6, 1.4], [[0, 1.35, -0.4, 0.4, 0, 1], [2, 1.35, -1.25, 1.25, 0, 1], [6, 1.35, -3.2, 3.2, 0, 1]]],
  ['c7e', 'C7E', 'Assault rifle', 799, 30, [-0.1, 0.3, 1.25], [[0, 2.1, -0.25, 0.26, 0, 1], [3, 2.1, -1, 1.6, 0, 1], [12, 2.415, -1.4, 2.3, 0.05, 1.25], [25, 2.73, -1.7, 2.6, 0.1, 2]]],
  ['dp27', 'DP27', 'Light machine gun', 550, 70, [-0.2, 0.325, 1.2], [[0, 1.1, -0.5, 0.5, 0, 1], [2, 1.1, -0.82, 0.7, 0, 1], [8, 1.1, -1.1, 1.1, 0, 1], [16, 1.1, -1.42, 1.12, 0, 1]]],
  ['g8', 'G8A1', 'Light machine gun', 851, 50, [-0.2, 0.325, 1.3], [[0, 1.6, -0.55, 0.55, 0, 1], [2, 1.6, -0.3, 1.2, 0, 1], [10, 1.76, 0, 1.85, 0.03, 1.6], [30, 1.92, 0, 2.2, 0.06, 1.5]]],
  ['lmge', 'LMG-E', 'Light machine gun', 720, 150, [-0.2, 0.325, 1.3], [[0, 2.1, 0, 0.8, 0, 1], [2, 2.3, 0, 1.5, 0.0063, 1.05], [10, 2.53, -0.5, 2.2, 0.0075, 1.15], [30, 2.625, -0.5, 3.2, 0.02, 2]]],
  ['m249', 'M249', 'Light machine gun', 650, 100, [-0.1, 0.1, 1.325], [[0, 1.5, -0.26, 0.26, 0, 1], [2, 1.5, -0.5, 1.2, 0, 1], [10, 1.725, -0.7, 1.6, 0.02, 1.4], [30, 1.95, -1, 2.1, 0.03, 1.5]]],
  ['m249saw', 'M249 SAW', 'Light machine gun', 650, 60, [-0.1, 0.25, 1.2], [[0, 1.8, -0.55, 0.25, 0, 1], [2, 1.8, -1.25, 0.5, 0, 1], [10, 2.07, -1.7, 0.6, 0.02, 1.4], [30, 2.34, -2.5, 0.6, 0.03, 1.5]]],
  ['mk17', 'MK17 CQB', 'Assault rifle', 584, 20, [-0.2, 0.5, 1.5], [[0, 1, -0.46, 0.46, 0, 1], [3, 1, -1.25, 0.25, 0, 1], [8, 1.15, -2.25, 0.95, 0, 1]]],
  ['para', 'PARA-308', 'Assault rifle', 649, 30, [-0.15, 0.3, 1.2], [[0, 1.7, -0.26, 0.26, 0, 1], [3, 1.7, -2.2, 2.23, 0.0167, 1.1], [9, 1.955, -1.94, 2.4, 0.0182, 1.2], [20, 2.21, -1.94, 2.9, 0, 1]]],
  ['pcx33', 'PCX-33', 'Assault rifle', 744, 31, [-0.1, 0.3, 1.2], [[0, 1.5, -0.26, 0.28, 0, 1], [3, 1.5, -3.99, 4.1, 0, 1], [9, 1.725, -4.04, 4.15, 0, 1]]],
  ['pof9', 'POF-9', 'Assault rifle', 739, 50, [0, 0.6, 1.3], [[0, 1.5, -0.48, -0.42, 0, 1], [2, 1.5, -0.81, 0.6, 0, 1], [10, 1.5, -1, 1.25, 0.02, 1.3], [25, 1.725, -1.5, 2, 0.03, 1.4]]],
  ['reapermk2', 'Reaper MK2', 'Machine pistol', 764, 33, [0.1, 0.9, 1.5], [[0, 1.53, -0.33, 0.53, 0, 1], [3, 1.53, 0, 2.5, 0.1, 1.1], [10, 2, -0.5, 3.5, 0.1, 1.5], [25, 2.2, -2.5, 4, 0.1, 2]]],
  ['aug-a3', 'AUG A3', 'Submachine gun', 699, 31, [-0.1, 0.3, 1.7], [[0, 1.63, -0.2, 0.2, 0, 1], [3, 1.63, -0.65, 0.5, 0, 1], [12, 1.8745, -1.5, 1.2, 0.0192, 1.25], [25, 2.119, -1.8, 1.4, 0, 1]]],
  ['c1', '9mm C1', 'Submachine gun', 575, 34, [-0.1, 0.275, 1.35], [[0, 1.42, -0.1, 0.1, 0, 1], [3, 1.42, -0.9, 0.4, 0, 1], [25, 1.633, -0.9, 1, 0, 1]]],
  ['fmg9', 'FMG-9', 'Submachine gun', 799, 30, [-0.1, 0.25, 1.25], [[0, 1.75, -0.28, 0.28, 0, 1], [3, 1.5, -1.2, 0.9, 0, 1], [10, 1.725, -2, 1.8, 0.01, 1.15], [25, 2.1, -2.3, 2, 0, 1]]],
  ['m12', 'M12', 'Submachine gun', 550, 30, [-0.1, 0.275, 1.2], [[0, 1.3, -0.1, 0.1, 0, 1], [3, 1.3, -0.7, 1.5, 0, 1], [25, 1.495, -0.7, 2, 0, 1]]],
  ['mp5k', 'MP5K', 'Submachine gun', 799, 30, [-0.1, 0.25, 1.4], [[0, 1.55, -0.26, 0.26, 0, 1], [3, 1.55, -0.85, 0.85, 0, 1], [12, 1.7825, -1.2, 1.5, 0.0192, 1.25], [25, 2.015, -1.2, 2, 0, 1]]],
  ['mp5sd', 'MP5SD', 'Submachine gun', 800, 30, [-0.1, 0.25, 1.4], [[0, 1.56, -0.28, 0.26, 0, 1], [3, 1.56, -0.9, 1.95, 0, 1], [10, 1.794, -1.05, 1.75, 0.0133, 1.2], [25, 2.028, -1.05, 2.25, 0, 1]]],
  ['p10-roni', 'P10 RONI', 'Submachine gun', 979, 15, [-0.09, 0.4, 1.3], [[0, 1.45, -0.28, 0.28, 0, 1], [3, 1.45, -1, 0.2, 0, 1], [10, 1.6675, -1.8, 0.5, 0, 1]]],
  ['pdw9', 'PDW9', 'Submachine gun', 799, 50, [-0.15, 0.3, 1.4], [[0, 1.55, -0.28, 0.28, 0, 1], [3, 1.55, -0.9, 0.99, 0, 1], [8, 1.7825, -2, 2.24, 0.0118, 1.2], [25, 2.015, -2.3, 2.54, 0, 1]]],
  ['spsmg9', 'SPSMG9', 'Machine pistol', 980, 20, [-0.1, 0.6, 1.7], [[0, 1, -0.28, 0.26, 0, 1], [3, 1, -0.7, 0.7, 0, 1], [6, 1, -3.3, 3.3, 0, 1]]],
  ['t95', 'T-95 LSW', 'Light machine gun', 650, 80, [-0.2, 0.325, 1.35], [[0, 1.85, -0.55, 0.55, 0, 1], [2, 1.85, -0.7, 0.7, 0, 1], [8, 2.1275, -1.3, 1.3, 0.0091, 1.2], [30, 2.405, -2, 1.8, 0.075, 2]]],
  ['uzk50gi', 'UZK50GI', 'Submachine gun', 700, 22, [-0.1, 0.25, 1.2], [[0, 2, -0.28, 0.28, 0, 1], [3, 2, -1.51, 1.5, 0, 1], [10, 2.3, -2.8, 2, 0, 1]]],
  ['xk23', 'XK23', 'Assault rifle', 675, 35, [-0.1, 0.3, 1.25], [[0, 1.6, -0.3, 0.2, 0, 1], [1, 1.6, -1.4, 0, 0.0091, 1.1], [12, 1.7, -2, 0.575, 0.0111, 1.2], [30, 1.8, -2.9, 0.7, 0, 1]]],
  ['mbz19', 'MBZ-19', 'Submachine gun', 750, 64, [-0.1, 0.15, 1.3], [[0, 1.9, -0.28, 0.31, 0, 1], [3, 1.9, -0.7, 1.7, 0, 1], [10, 2.185, -1, 2, 0.011, 1.2], [25, 2.375, -1.34, 3.5, 0.01, 1.2]]],
];
export const GUNS = Object.fromEntries(ROWS.map(([id, name, type, rpm, mag, first, stages]) => [id, { id, name, type, rpm, mag, first, stages }]));
export const BARRELS = { none: { name: 'No barrel' }, flash: { name: 'Flash hider', up: 0.85 }, comp: { name: 'Compensator', side: 0.65 }, brake: { name: 'Muzzle brake', first: 0.5 } };
export const GRIPS = { none: { name: 'No vertical grip' }, vertical: { name: 'Vertical grip', up: 0.8 } };

/** Guns that cannot take these in Siege. Same source. */
const NO_BARREL = ['c75', 'dp27', 'mp5sd', 'smg12'], NO_GRIP = ['auga2', 'bearing9', 'c75', 'c8', 'dp27', 'fmg9', 'mbz19', 'mp5k', 'mp7', 'p90', 'reapermk2', 'spsmg9'];
export const canBarrel = (id) => !NO_BARREL.includes(id), canGrip = (id) => !NO_GRIP.includes(id);
/** The attachments a gun really ends up with when this is picked. */
export const fitted = (id, { barrel, grip }) => ({ barrel: canBarrel(id) ? barrel : 'none', grip: canGrip(id) ? grip : 'none' });

/** Limits of every kick in one magazine: how far up, and the furthest it can go left and right. */
export function kicks(gun, { barrel = 'none', grip = 'none' } = {}, rounds = gun.mag) {
  const B = BARRELS[barrel] ?? {}, up = (B.up ?? 1) * (GRIPS[grip]?.up ?? 1), side = B.side ?? 1; let stage = null, grow = 1; const out = [];
  for (let n = 0; n < rounds; n++) {
    const s = gun.stages.findLast((q) => q[0] <= n); if (s !== stage) { stage = s; grow = 1; }
    const k = s[4] ? Math.min(grow, s[5]) : 1; if (s[4]) grow = Math.min(grow + s[4], s[5]);
    const lo = (n ? s[2] : gun.first[0]) * side, hi = (n ? s[3] : gun.first[1]) * side;
    out.push({ up: s[1] * k * up * (n ? 1 : gun.first[2] * (B.first ?? 1)), lo, hi, mean: (lo + hi) / (n ? 3 : 2), vari: n ? (lo * lo + hi * hi - lo * hi) / 18 : (hi - lo) ** 2 / 12 });
  }
  return out;
}

/** One random sideways kick. Small ones are more likely than big ones, as Ubisoft has described it. */
export function draw({ lo, hi }, n, u) {
  if (!n) return lo + (hi - lo) * u; if (lo === hi) return (2 * lo) / 3;
  const a = Math.min(lo, 0), b = Math.max(hi, 0), c = lo > 0 ? lo : hi < 0 ? hi : 0, t = (c - a) / (b - a);
  return u < t ? a + Math.sqrt(u * (b - a) * (c - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - c));
}

/** Every kick added up, bullet by bullet. Average path, or one random spray when rng is given. */
export function spray(gun, att, rng) {
  let x = 0, y = 0, v = 0; const pts = [{ x, y, sd: 0 }];
  kicks(gun, att, gun.mag - 1).forEach((k, n) => { y += k.up; x += rng ? draw(k, n, rng()) : k.mean; v += k.vari; pts.push({ x, y, sd: Math.sqrt(v) }); });
  return pts;
}

/** Plain-words guide to the average pull, a run of bullets at a time. */
export function howTo(gun, att) {
  const all = kicks(gun, att, gun.mag - 1), cuts = [...new Set([...gun.stages.map((s) => Math.min(s[0], all.length)), all.length])], out = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const part = all.slice(cuts[i], cuts[i + 1]), side = part.reduce((s, k) => s + k.mean, 0) / part.reduce((s, k) => s + k.up, 0), way = side > 0 ? 'left' : 'right';
    const text = Math.abs(side) < 0.06 ? 'straight down' : Math.abs(side) < 0.2 ? `down and a touch ${way}` : `down and ${way}`;
    if (out.at(-1)?.text === text || (out.length && part.length < 5)) out.at(-1).to = cuts[i + 1] + 1; else out.push({ from: cuts[i] + 1, to: cuts[i + 1] + 1, text });
  }
  out.forEach((r, i) => { if (i) r.from = out[i - 1].to + 1; }); return out.filter((r) => r.to >= r.from);
}
/** Headline numbers, worked out the same way as the source so they can be compared (the source counts the extra round in the chamber). */
export function stats(gun, att) {
  const all = kicks(gun, att, gun.mag); let y = 0, n = 0; for (const k of all) { if (y + k.up >= CAP) break; y += k.up; n++; }
  const side = all.slice(0, 30); return { up: y / n, pull: side.reduce((s, k) => s + k.mean, 0), random: 2 * Math.sqrt(side.reduce((s, k) => s + k.vari, 0)) };
}

/** How long one kick takes to play out, and how much of that it spends at full speed before easing off.
 *  Measured from real 120 frames a second Siege footage of the 556XI (18 kicks), and the M4 at 60 fits it too. */
export const KICK_TIME = 0.085;
const STEADY = 0.45, PUSH = 2 / (1 + STEADY);
const glide = (t) => { const u = Math.min(1, t / KICK_TIME); return u < STEADY ? PUSH * u : 1 - (PUSH * (1 - u) ** 2) / (2 * (1 - STEADY)); };
/** The view holds still this long after the last bullet, then comes back down at an even speed. Same footage. */
export const HOLD = 0.14;
/** Seconds the way back down takes. Nearly every gun is 0.4. */
const RETURN = { scorpion: 0.55, ump: 0.25, c1: 0.25, m12: 0.25 };
const backTime = (id, shots) => (id === 'reapermk2' && shots <= 3 ? 0.3 : RETURN[id] ?? 0.4);

/** Glides a gun's kicks into the player's view as it fires, and lets the view settle back after the burst. */
export class Recoil {
  constructor(gun, att, rng) { Object.assign(this, { gun, rng, list: kicks(gun, att), n: 0, debt: 0, since: 0, moving: [], back: null }); }
  /** One bullet. `late` is how long ago it really left the gun, so the kick looks the same at any frame rate. */
  fire(range, late = 0) {
    const R = Math.PI / 180, rest = range.pitch + this.moving.reduce((s, m) => s + m.up * (1 - m.done), 0); if (!this.n) { this.floor = rest; this.debt = 0; }
    const k = this.list[Math.min(this.n, this.list.length - 1)], up = Math.max(0, Math.min(k.up * R, this.floor + CAP * R - rest));
    this.moving.push({ up, side: -draw(k, this.n, this.rng()) * R, t: 0, done: 0 }); this.debt += up; this.n++; this.since = 0; this.back = null; this.play(range, late, this.moving.slice(-1));
  }
  /** Moves the view along every kick still playing. Call once a frame. */
  play(range, dt, list = this.moving) {
    this.since += dt;
    for (const m of list) { m.t += dt; const f = glide(m.t), d = f - m.done; m.done = f; range.pitch += m.up * d; range.yaw += m.side * d; }
    this.moving = this.moving.filter((m) => m.done < 1);
  }
  /** After the last bullet the climb you did not pull down comes back by itself. Call every frame you are not firing, after play. */
  settle(range) {
    if (!this.n || this.since < HOLD) return; const all = backTime(this.gun.id, this.n);
    if (!this.back) this.back = { all: Math.max(0, Math.min(this.debt, range.pitch + this.moving.reduce((s, m) => s + m.up * (1 - m.done), 0) - this.floor)), done: 0 };
    const u = Math.min(1, (this.since - HOLD) / all); range.pitch -= this.back.all * (u - this.back.done); this.back.done = u; if (u >= 1) this.n = 0;
  }
}

/** The first 30 bullets as a picture. Bullet 1 is at the bottom. The band holds 19 of 20 sprays. */
export function patternSvg(gun, att, { w = 360, h = 460, one = null, label = true } = {}) {
  const p = spray(gun, att).slice(0, 30), lo = Math.min(...p.map((q) => q.x - 2 * q.sd)), hi = Math.max(...p.map((q) => q.x + 2 * q.sd)), k = Math.min((h - 24) / (p.at(-1).y + 1.5), (w - 50) / (hi - lo)), X = (x) => (w / 2 + (x - (lo + hi) / 2) * k).toFixed(1), Y = (y) => (h - 14 - y * k).toFixed(1);
  const band = `${p.map((q) => `${X(q.x - 2 * q.sd)} ${Y(q.y)}`).join('L')}L${[...p].reverse().map((q) => `${X(q.x + 2 * q.sd)} ${Y(q.y)}`).join('L')}`, r = Math.max(2.6, Math.min(7, k * 0.5)) * (label ? 1 : 1.25);
  const nums = label ? p.map((q, i) => ((i + 1) % 5 === 0 ? `<text x="${+X(q.x) + 14}" y="${+Y(q.y) + 5}">${i + 1}</text>` : '')).join('') : '';
  return `<svg class="pattern" viewBox="0 0 ${w} ${h}" role="img" aria-label="${gun.name} recoil pattern, ${gun.mag} bullets"><path class="band" d="M${band}Z"/><path class="mid" d="M${X(0)} ${h - 14}V8"/>${one ? `<path class="one" d="M${one.map((q) => `${X(q.x)} ${Y(q.y)}`).join('L')}"/>` : ''}<path class="avg" d="M${p.map((q) => `${X(q.x)} ${Y(q.y)}`).join('L')}"/>${p.map((q, i) => `<circle data-n="${i + 1}" cx="${X(q.x)}" cy="${Y(q.y)}" r="${r.toFixed(1)}"/>`).join('')}${nums}</svg>`;
}
