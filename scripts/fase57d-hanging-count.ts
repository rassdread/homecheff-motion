import { readFileSync } from "node:fs";
import { countHangingSugarBalls, foliageScore } from "../src/server/studio/live-hanging-count";

async function main() {
  const files = [
    "/tmp/hc-fase56/ep3/t1.3.jpg",
    "/tmp/hc-fase56/ep3/t1.jpg",
    "/tmp/hc-fase56/ep3/t8.jpg",
    "/tmp/hc-fase56/ep3/t8.2.jpg",
    "/tmp/hc-fase56/ep3/t3.3.jpg",
    "/tmp/hc-fase56/ep3/t23.5.jpg",
    "/tmp/fase57c-v7/frames/t36.jpg",
  ];
  for (const file of files) {
    const bytes = readFileSync(file);
    const hanging = await countHangingSugarBalls(bytes);
    const foliage = await foliageScore(bytes);
    console.log(JSON.stringify({ file, hanging, foliage: Number(foliage.toFixed(3)) }));
  }
}

void main();
