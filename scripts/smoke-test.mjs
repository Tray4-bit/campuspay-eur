const BASE_URL = process.env.BASE_URL || "http://localhost:3000"

async function check(name, fn) {
  try {
    await fn();
    console.log(`✅ PASS: ${name}`);
  } catch (err) {
    console.error(`❌ FAIL: ${name} -> ${err.message}`);
    process.exitCode = 1;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function run() {
  console.log(`\n🔎 Стартиране на автоматизирани проверки срещу ${BASE_URL}...\n`);

  // 1. Health check (PostgreSQL + Redis)
  await check("GET /api/health (PostgreSQL & Redis)", async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    const data = await res.json();
    assert(res.status === 200, `Очакван статус 200, получен ${res.status}`);
    assert(data.status === "ok", "status не е ok");
    assert(data.postgres?.connected === true, "PostgreSQL не е свързан");
    assert(data.redis?.connected === true, "Redis не е свързан");
  });

  // 2. Marketplace & Redis Cache
  await check("GET /api/skills (активни обяви)", async () => {
    const res = await fetch(`${BASE_URL}/api/skills`);
    const data = await res.json();
    assert(res.status === 200, `Статус ${res.status}`);
    assert(Array.isArray(data.skills) && data.skills.length > 0, "Няма активни обяви");
  });

  // 3. Проверка на сметките и KYC статусите за всички студенти
  for (const email of [
    "alex.p@university.edu",
    "elena.t@university.edu",
    "martin.d@university.edu",
  ]) {
    await check(`GET /api/wallet за ${email}`, async () => {
      const res = await fetch(`${BASE_URL}/api/wallet?email=${encodeURIComponent(email)}`);
      const data = await res.json();
      assert(res.status === 200, `Статус ${res.status}`);
      assert(data.wallet?.currency === "EUR", "Валутата не е EUR");
      const earned = Number(data.wallet.earned_eur);
      const purchased = Number(data.wallet.purchased_eur);
      const locked = Number(data.wallet.locked_eur);
      assert(earned >= 0 && purchased >= 0 && locked >= 0, "Открит отрицателен баланс!");
      assert(Array.isArray(data.ledger), "Липсва ledger масив");
    });
  }

  // 4. Валидация на минимална сума за Top-up (< 5 EUR трябва да върне 400)
  await check("POST /api/wallet/topup валидация (< €5.00 се блокира)", async () => {
    const walletRes = await fetch(`${BASE_URL}/api/wallet?email=alex.p@university.edu`);
    const { user } = await walletRes.json();
    const res = await fetch(`${BASE_URL}/api/wallet/topup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: user.id, amountEur: 2 }),
    });
    assert(res.status === 400, `Очакван статус 400, получен ${res.status}`);
  });

  // 5. Админ endpoints
  await check("GET /api/admin/withdrawals и /api/admin/overview", async () => {
    const [wRes, oRes] = await Promise.all([
      fetch(`${BASE_URL}/api/admin/withdrawals`),
      fetch(`${BASE_URL}/api/admin/overview`),
    ]);
    assert(wRes.status === 200 && oRes.status === 200, "Админ API не отговаря с 200");
  });

  console.log("\n🏁 Проверките приключиха.\n");
}

run();
