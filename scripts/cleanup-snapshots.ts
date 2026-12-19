import { prisma } from "../src/lib/prisma";

async function main() {
  const retentionDays = Math.max(7, Number(process.env.SNAPSHOT_RETENTION_DAYS ?? 90));
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const now = new Date();

  const [deletedSnapshots, deletedSessions] = await Promise.all([
    prisma.telemetrySnapshot.deleteMany({
      where: { recordedAt: { lt: cutoff } },
    }),
    prisma.session.deleteMany({
      where: { expiresAt: { lt: now } },
    }),
  ]);

  console.log(
    "[cleanup]",
    JSON.stringify({
      retentionDays,
      cutoff: cutoff.toISOString(),
      deletedSnapshots: deletedSnapshots.count,
      deletedSessions: deletedSessions.count,
    })
  );
}

main()
  .catch((err) => {
    console.error("[cleanup] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
