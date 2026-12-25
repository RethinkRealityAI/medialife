// The mazes. A map of n x n cells is written on (2n+1) lines: odd lines hold the cells, with a thin wall ('|') or a
// space between them; even lines hold the thin walls ('-') between rows. Row 0 is the far side (-z), column 0 is -x.
// Cells: S start, G goal, . floor, O hole, * gem, # solid block, K key (the goal stays shut until you have it),
//        P pressure pad (opens every gate for `open` seconds), C checkpoint.   Edges: | - wall, A gate, space = open
export const LEVELS = [
  { name: 'Say hello', color: 'blue', tip: 'Roll it to the flag', map: `
+-+-+-+-+-+
|. . * . G|
+ + + + + +
|. . . . .|
+ +-+-+-+-+
|. . . . .|
+ + + + + +
|* . . . .|
+-+-+-+-+ +
|S . * . .|
+-+-+-+-+-+` },
  { name: 'Mind the edge', color: 'green', tip: 'Lean away from the holes', map: `
+-+-+-+-+-+-+
|. . * . . G|
+ + + + + + +
|. . . . . .|
+ +-+-+-+-+-+
|. . . . . .|
+ + + + + + +
|. . O . . *|
+-+-+-+-+ + +
|. . . . . .|
+ + + + + + +
|S . O . * .|
+-+-+-+-+-+-+` },
  { name: 'The spiral', color: 'orange', tip: 'Round and round, no rushing', map: `
+-+-+-+-+-+-+-+
|. . . . . . .|
+ + + + + + + +
|. # O # # * .|
+ + + + + + + +
|C # . . . # .|
+ + + + + + + +
|. O|G # . O .|
+ + +-+ + + + +
|. . . . . # .|
+ + + + + + + +
|# # O # # # .|
+ + + + + + + +
|S . . * . . .|
+-+-+-+-+-+-+-+` },
  { name: 'Stepping stones', color: 'violet', tip: 'Small moves between the holes', map: `
+-+-+-+-+-+-+-+
|* . . . O . G|
+ + + + + + + +
|. O . . . . .|
+ + + + + + + +
|. . . O . O .|
+ + + + + + + +
|O . . C|. . *|
+ + + + + + + +
|. . O . O O #|
+ + + + + + + +
|. O . . . . .|
+ + + + + + + +
|S . . O . * .|
+-+-+-+-+-+-+-+` },
  { name: 'Open sesame', color: 'blue', open: 6, tip: 'Touch the pad, then run for the gate', map: `
+-+-+-+-+-+-+-+
|* . . .|. . G|
+ + + + + + + +
|. # O .|. O .|
+ + + + + + + +
|. # # .|C . .|
+ + + + + + + +
|. . . .A. . O|
+ + + + + + + +
|P . . .|O . .|
+ + + + + + + +
|# # O .|. . *|
+ + + + + + + +
|S . . .|. O .|
+-+-+-+-+-+-+-+` },
  { name: 'Lock and key', color: 'green', tip: 'Fetch the key, it opens the goal', map: `
+-+-+-+-+-+-+-+
|* . . O . . K|
+ + + + + + + +
|. # . . . # .|
+ + + + + + + +
|. O # # . O .|
+ + + + + + + +
|. . . C . . .|
+ + + + + + + +
|# O . # . O #|
+ + + + + + + +
|* . . # . . *|
+ + + + + + + +
|S . O # O . G|
+-+-+-+-+-+-+-+` },
  { name: 'Overshoot', color: 'orange', tip: 'Brake before the bend', map: `
+-+-+-+-+-+-+-+
|G . . . . . *|
+ + + + + + + +
|# # O # # . #|
+ + + + + + + +
|* . . . . . O|
+ + + + + + + +
|# C # # O # #|
+ + + + + + + +
|O . . . . . *|
+ + + + + + + +
|# # # # # . #|
+ + + + + + + +
|S . . * . . O|
+-+-+-+-+-+-+-+` },
  { name: 'All together now', color: 'violet', open: 6, tip: 'Pad, gate, key, goal', map: `
+-+-+-+-+-+-+-+-+
|G . . . . . . K|
+ + + + + + + + +
|# # O . . . # .|
+ + + + + + + + +
|P . # # O . . .|
+ + + + + + + + +
|. . . # # # C #|
+ + + + + + + + +
|. # .A. . . . .|
+ + + + + + + + +
|. C .|# O * O .|
+ + +-+-+-+-+-+-+
|. . O . . . O .|
+ + + + + + + + +
|# * . . O . . S|
+-+-+-+-+-+-+-+-+` },
];
