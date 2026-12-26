import { randomUUID, randomBytes, argon2 } from "node:crypto";
import { promisify } from "node:util";
import { execFileSync } from "node:child_process";
import pg from "pg";
const kitchens = [
  [
    "The Commons",
    "Student Centre · Ground floor",
    "commons",
    [
      [
        "Paneer tikka bowl",
        "Smoky paneer, rice, mint chutney and pickled onions",
        "Meals",
        "bowl",
        120,
      ],
      [
        "Garden club sandwich",
        "Grilled sourdough, cucumber, tomato and cheddar",
        "Snacks",
        "sandwich",
        85,
      ],
      [
        "Mango lassi",
        "Chilled mango, yogurt and a pinch of cardamom",
        "Drinks",
        "lassi",
        55,
      ],
      [
        "Masala dosa",
        "Crisp rice crepe, potato masala and coconut chutney",
        "Meals",
        "dosa",
        90,
      ],
      [
        "Samosa duo",
        "Two potato and pea samosas with tamarind chutney",
        "Snacks",
        "samosa",
        40,
      ],
      [
        "Iced coffee",
        "Cold brew, milk and a touch of jaggery",
        "Drinks",
        "coffee",
        70,
      ],
    ],
  ],
  [
    "Library Café",
    "Library annex · Courtyard",
    "library",
    [
      [
        "Bombay toastie",
        "Spiced potato, green chutney and cheese",
        "Snacks",
        "sandwich",
        75,
      ],
      [
        "Rajma rice bowl",
        "Red kidney beans, steamed rice and lemon",
        "Meals",
        "bowl",
        100,
      ],
      ["Cold coffee", "Espresso, ice and milk", "Drinks", "coffee", 65],
    ],
  ],
];
export const adminURL = (name = "campusflow") =>
  "postgresql://campus_admin:" +
  process.env.CAMPUS_ADMIN_PASSWORD +
  "@" +
  (process.env.CAMPUS_DB_HOST || "127.0.0.1:55434") +
  "/" +
  name;
export async function migrate(name = "campusflow") {
  const {
    CAMPUS_DB_PASSWORD: password,
    COMMONS_PASSWORD,
    LIBRARY_PASSWORD,
  } = process.env;
  if (
    !/^[a-f0-9]{64}$/.test(password || "") ||
    !COMMONS_PASSWORD ||
    !LIBRARY_PASSWORD
  )
    throw Error("CampusFlow setup required");
  const connectionString = adminURL(name);
  execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "deploy",
      "--config",
      "campus.config.ts",
    ],
    {
      stdio: "inherit",
      env: { ...process.env, CAMPUS_ADMIN_URL: connectionString },
    },
  );
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    if (
      !(await client.query("SELECT 1 FROM pg_roles WHERE rolname='campus_app'"))
        .rowCount
    )
      await client.query(
        "CREATE ROLE campus_app LOGIN PASSWORD '" + password + "'",
      );
    await client.query("GRANT USAGE ON SCHEMA public TO campus_app");
    await client.query(
      'GRANT SELECT, INSERT, UPDATE ON "Account","MenuItem","TicketCounter","Order" TO campus_app',
    );
    await client.query('GRANT SELECT ON "Canteen" TO campus_app');
    await client.query(
      'GRANT INSERT,SELECT ON "OrderEvent","OrderItem","FailedCheckout" TO campus_app',
    );
    await client.query(
      'GRANT INSERT,SELECT,UPDATE,DELETE ON "Session" TO campus_app',
    );
    for (const [title, location, slug, items] of kitchens) {
      const id = randomUUID();
      const created = await client.query(
        'INSERT INTO "Canteen" (id,name,location) VALUES ($1,$2,$3) ON CONFLICT (name) DO NOTHING',
        [id, title, location],
      );
      if (!created.rowCount) continue;
      for (const [item, desc, cat, art, rupees] of items)
        await client.query(
          'INSERT INTO "MenuItem" (id,"canteenId",name,description,category,art,price) VALUES ($1,$2,$3,$4,$5,$6,$7)',
          [randomUUID(), id, item, desc, cat, art, rupees * 100],
        );
      const salt = randomBytes(16);
      const hash = await promisify(argon2)("argon2id", {
        message: slug === "commons" ? COMMONS_PASSWORD : LIBRARY_PASSWORD,
        nonce: salt,
        memory: 32768,
        passes: 3,
        parallelism: 1,
        tagLength: 32,
      });
      await client.query(
        'INSERT INTO "Account" (id,email,password,verified,"staffOf") VALUES ($1,$2,$3,true,$4)',
        [
          randomUUID(),
          slug + "@campus.test",
          salt.toString("hex") + ":" + hash.toString("hex"),
          id,
        ],
      );
    }
    await client.query("COMMIT");
  } finally {
    await client.end();
  }
}
if (process.argv.includes("--migrate-campus")) await migrate();
