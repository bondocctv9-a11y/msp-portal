import { evaluateStaleHeartbeats } from "../src/lib/heartbeat";
import { prisma } from "../src/lib/prisma";

async function main() {
  const res = await evaluateStaleHeartbeats();
  console.log("[heartbeat-evaluator]", JSON.stringify(res));
}

main()
  .catch((err) => {
    console.error("[heartbeat-evaluator] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
