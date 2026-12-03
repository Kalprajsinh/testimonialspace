const { connectDB, Organization, User } = require("./database/database");

const REVIEWS = [
  { text: "Excellent service and great product quality. Highly recommended!", star: 5 },
  { text: "Good experience overall, but delivery could be faster.", star: 4 },
  { text: "Very disappointed with the customer support response.", star: 1 },
  { text: "Affordable prices and impressive product quality.", star: 5 },
  { text: "The experience was okay, nothing too special.", star: 3 },
  { text: "Great staff and smooth purchasing experience!", star: 5 },
  { text: "Product quality was not as expected.", star: 2 },
  { text: "NovaTech offers good value for money.", star: 4 },
  { text: "Average service, but the products are decent.", star: 3 },
  { text: "Quick delivery and excellent customer support.", star: 5 },
  { text: "Had some issues with my order, not fully satisfied.", star: 2 },
  { text: "Really happy with the quality and overall experience.", star: 5 },
  { text: "Service was satisfactory, but there's room for improvement.", star: 3 },
  { text: "Poor communication and delayed delivery.", star: 1 },
  { text: "Amazing experience! Will definitely shop again.", star: 5 },
  { text: "Products are good, but prices could be more competitive.", star: 4 },
  { text: "Nothing impressive, just an average experience.", star: 3 },
  { text: "Very professional team and reliable service.", star: 5 },
  { text: "Received a defective product. Quite disappointing.", star: 1 },
  { text: "Good products with helpful customer support.", star: 4 },
  { text: "The service was slow, but eventually everything was resolved.", star: 3 },
  { text: "Excellent quality at reasonable prices!", star: 5 },
  { text: "Expected better service for the price paid.", star: 2 },
  { text: "Overall a decent experience with NovaTech.", star: 4 },
  { text: "Not satisfied with the product quality or support.", star: 1 },
];

async function seedNovaTechReviews() {
  await connectDB();

  const org = await Organization.findOne({ name: "NovaTech" });
  if (!org) {
    throw new Error("Organization 'NovaTech' was not found in MongoDB.");
  }

  console.log(`Found NovaTech under admin: "${org.admin}"`);

  const response = await fetch(
    `https://randomuser.me/api/?results=${REVIEWS.length}&inc=name,email,picture&noinfo`
  );
  if (!response.ok) {
    throw new Error(`randomuser.me failed with status ${response.status}`);
  }

  const data = await response.json();
  const randomUsers = data.results || [];
  if (randomUsers.length < REVIEWS.length) {
    throw new Error(`Expected ${REVIEWS.length} random users, got ${randomUsers.length}`);
  }

  let inserted = 0;
  let skipped = 0;

  for (let i = 0; i < REVIEWS.length; i++) {
    const ru = randomUsers[i];
    const fullName = `${ru.name.first} ${ru.name.last}`;
    const email = ru.email;
    const photo = ru.picture.large;
    const { text, star } = REVIEWS[i];

    const existing = await User.findOne({
      admin: org.admin,
      organizationName: org.name,
      email,
    });

    if (existing) {
      skipped++;
      continue;
    }

    await User.create({
      admin: org.admin,
      name: fullName,
      email,
      photo,
      text,
      star,
      organizationName: org.name,
      favorite: false,
    });
    inserted++;
    console.log(`[${i + 1}/25] Added ${fullName} (${email}) - ${star}★`);
  }

  const totalNow = await User.countDocuments({
    admin: org.admin,
    organizationName: org.name,
  });

  console.log(`\nDone! Inserted: ${inserted}, Skipped: ${skipped}, Total NovaTech reviews: ${totalNow}`);
  process.exit(0);
}

seedNovaTechReviews().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
