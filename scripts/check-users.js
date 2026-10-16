const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    select: { id: true, email: true, role: true, name: true },
    take: 20,
  });
  console.log(JSON.stringify(users, null, 2));
}

main()
  .catch(e => { console.error(e.message); })
  .finally(() => prisma.$disconnect());
