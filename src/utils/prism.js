// Cells are numbered by row. Mirror bit 0 is a backslash, bit 1 a slash.
export function trace(board, mask) {
  const {size, start, exit, mirrors, gems, portals} = board;
  const paths = [[[-0.38, Math.floor(start/size)+0.5]]];
  const lit = new Set();
  const visited = new Set();
  let x=0, y=Math.floor(start/size), dx=1, dy=0;
  let reached=false;
  while (x>=0 && x<size && y>=0 && y<size) {
    const cell=y*size+x;
    const state=cell*8+dx+dy*3;
    if (visited.has(state)) break;
    visited.add(state);
    paths[paths.length-1].push([x+0.5,y+0.5]);
    if (cell===exit) { reached=true; break; }
    if (gems.includes(cell)) lit.add(cell);
    const i=mirrors.indexOf(cell);
    if (i>=0) [dx,dy]=mask & (1<<i) ? [-dy,-dx] : [dy,dx];
    if (portals.includes(cell)) {
      const dest=portals[1-portals.indexOf(cell)];
      x=dest%size;
      y=Math.floor(dest/size);
      paths.push([[x+0.5,y+0.5]]);
    }
    x+=dx; y+=dy;
  }
  if (!reached) paths[paths.length-1].push([x+0.5-dx*0.5,y+0.5-dy*0.5]);
  return {paths,lit,reached,won:reached && lit.size===gems.length};
}

export function distance(mask, solutions) {
  let best=Infinity;
  for (const target of solutions) {
    let n=mask^target, count=0;
    while(n) { n &= n-1; count++; }
    best=Math.min(best,count);
  }
  return best;
}

export function hint(board, mask) {
  const d=distance(mask,board.solutions);
  return board.mirrors.findIndex((_,i)=>distance(mask^(1<<i),board.solutions)<d);
}

// Fixed puzzles and precomputed winning masks keep hints instant, even offline.
export const levels = [
  {"size":4,"start":0,"exit":9,"mirrors":[1],"gems":[5],"portals":[],"initial":1,"solutions":[0]},
  {"size":4,"start":4,"exit":10,"mirrors":[6],"gems":[5],"portals":[],"initial":1,"solutions":[0]},
  {"size":4,"start":12,"exit":10,"mirrors":[14],"gems":[13],"portals":[],"initial":0,"solutions":[1]},
  {"size":4,"start":0,"exit":7,"mirrors":[2,6],"gems":[1],"portals":[],"initial":2,"solutions":[0]},
  {"size":4,"start":4,"exit":1,"mirrors":[6,2],"gems":[5],"portals":[],"initial":3,"solutions":[1]},
  {"size":4,"start":8,"exit":0,"mirrors":[10,2],"gems":[6],"portals":[],"initial":2,"solutions":[1]},
  {"size":4,"start":12,"exit":3,"mirrors":[13,1],"gems":[9],"portals":[],"initial":0,"solutions":[3]},
  {"size":4,"start":12,"exit":0,"mirrors":[14,6,4,1],"gems":[13],"portals":[],"initial":4,"solutions":[1,9]},
  {"size":4,"start":0,"exit":12,"mirrors":[2,6,4,10],"gems":[1],"portals":[],"initial":0,"solutions":[6,14]},
  {"size":4,"start":12,"exit":14,"mirrors":[13,5,6,1],"gems":[9,10],"portals":[],"initial":14,"solutions":[3,11]},
  {"size":5,"start":0,"exit":21,"mirrors":[3,18,16,11],"gems":[1,13],"portals":[],"initial":1,"solutions":[6,14]},
  {"size":5,"start":5,"exit":11,"mirrors":[7,17,15,10,8],"gems":[16,6],"portals":[],"initial":20,"solutions":[10,26]},
  {"size":5,"start":10,"exit":2,"mirrors":[13,8,9,4,23],"gems":[11,3],"portals":[],"initial":25,"solutions":[7,23]},
  {"size":5,"start":10,"exit":16,"mirrors":[12,22,20,15,0],"gems":[21,11],"portals":[],"initial":29,"solutions":[10,26]},
  {"size":5,"start":5,"exit":4,"mirrors":[7,17,18,3,21,15],"gems":[8,13],"portals":[],"initial":11,"solutions":[12,28,44,60]},
  {"size":5,"start":20,"exit":0,"mirrors":[22,7,6,16,15,9,4],"gems":[10,21],"portals":[],"initial":112,"solutions":[13,45,77,109]},
  {"size":5,"start":0,"exit":20,"mirrors":[2,22,21,16,15,18,5],"gems":[17,1],"portals":[],"initial":108,"solutions":[18,50,82,114]},
  {"size":5,"start":15,"exit":0,"mirrors":[19,4,2,12,10,8,23],"gems":[18,14],"portals":[],"initial":98,"solutions":[13,45,77,109]},
  {"size":5,"start":0,"exit":9,"mirrors":[1,11,12,22,24,3,16],"gems":[6,23,17],"portals":[],"initial":109,"solutions":[16,48,80,112]},
  {"size":5,"start":15,"exit":9,"mirrors":[16,6,7,22,23,8,3,2],"gems":[17,18,12],"portals":[],"initial":212,"solutions":[51,115,147,179,183,243]},
  {"size":6,"start":18,"exit":22,"mirrors":[20,26,24,14,17,23,11,6],"gems":[25,16,15],"portals":[30,8],"initial":81,"solutions":[38,102,166,230]},
  {"size":6,"start":18,"exit":35,"mirrors":[20,2,0,27,26,32,25,29,23],"gems":[1,34,21],"portals":[12,15],"initial":306,"solutions":[29,93,157,221,285,349,413,477]},
  {"size":6,"start":12,"exit":31,"mirrors":[16,10,9,24,27,33,5,23,28],"gems":[14,32,25],"portals":[3,30],"initial":350,"solutions":[41,105,169,233,297,361,425,489]},
  {"size":6,"start":12,"exit":26,"mirrors":[14,2,0,29,28,22,20,15,4,35],"gems":[21,1,11],"portals":[6,5],"initial":42,"solutions":[77,205,333,461,589,717,845,973]},
  {"size":6,"start":30,"exit":11,"mirrors":[31,25,26,23,22,16,17,24,15,12],"gems":[29,8,20],"portals":[2,35],"initial":785,"solutions":[103,231,359,487,615,743,871,999]},
  {"size":6,"start":30,"exit":0,"mirrors":[35,17,15,13,14,8,6,11,3,2],"gems":[19,16,34],"portals":[9,25],"initial":374,"solutions":[25,153,281,409,537,665,793,921]},
  {"size":6,"start":18,"exit":12,"mirrors":[19,25,27,14,13,1,0,5,34,3],"gems":[6,7,26],"portals":[33,8],"initial":407,"solutions":[72,200,328,456,584,712,840,968]},
  {"size":6,"start":30,"exit":24,"mirrors":[34,16,17,26,25,1,0,5,3,27],"gems":[19,23,6],"portals":[29,8],"initial":148,"solutions":[75,203,331,459,587,715,843,971]},
  {"size":6,"start":6,"exit":19,"mirrors":[7,1,2,27,24,12,13,33,23,0,11],"gems":[8,25,21],"portals":[14,9],"initial":1365,"solutions":[43,171,299,427,555,683,811,939,1067,1195,1323,1451,1579,1707,1835,1963]},
  {"size":6,"start":24,"exit":2,"mirrors":[28,34,35,4,5,23,20,15,3,1,13],"gems":[26,11,25],"portals":[29,16],"initial":1115,"solutions":[44,172,300,428,556,684,812,940,1068,1196,1324,1452,1580,1708,1836,1964]},
];
