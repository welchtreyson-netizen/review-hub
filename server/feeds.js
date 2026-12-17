// Fictional inputs use different rating scales and dates to exercise both adapters.
const people = [
  "Zara Bell",
  "Finn Davis",
  "Amelie Ross",
  "Nico Walsh",
  "Yara Lee",
  "Sam Kim",
  "Olive Park",
  "Ren Brooks",
  "Ava Cruz",
  "Max Ellis",
  "Isha Patel",
  "Jon Hall",
  "Mika Hart",
  "Dev Ali",
  "Rose Yang",
  "Lin Wells",
  "Jay Lee",
  "Noa Reed",
  "Clio King",
  "Miles Lake",
  "Ari Fox",
  "Drew Hill",
  "Ellis Day",
  "Tess West",
  "Milo Ford",
  "Cam Cole",
  "Lina Lane",
  "Rae Wood",
  "Juno Chen",
  "Owen Park",
  "Leah Quinn",
  "Remy Cole",
  "Theo Shaw",
  "Mina Hall",
  "Nora Hale",
  "Kai Reed",
];
const items = [
  "Weekender tote",
  "Studio mug",
  "Pocket notebook",
  "Task lamp",
  "Desk mat",
  "Travel flask",
];
const lines = [
  "The wide straps are comfortable even with a laptop and groceries inside.",
  "The glaze is a little lighter in daylight. I love the shape of the handle.",
  "The paper holds up to fountain pens and the binding opens flat.",
  "I can move the light across my whole desk with one hand.",
  "It unrolled completely flat within an hour. My mouse glides smoothly now.",
  "The cap seals tightly on my commute. Still warm at lunchtime.",
  "The zip pocket is just the right size for my phone and keys.",
  "Fits under the espresso machine with room to spare.",
  "The corners stayed crisp after a month in my work bag.",
  "Warm light, quick setup, and no glare on my screen.",
  "The stitched edge looks even better in person.",
  "The narrow base fits the cup holder on my bike.",
];
const specials = [
  "The pockets actually make sense. I can grab my keys without taking everything out of the bag.",
  "Bought a pair for our new apartment. The speckled finish is different on each one, which I love.",
  "I like the paper, but the elastic came loose after a week. I would try a different binding next time.",
  "My desk is tiny and the clamp leaves the whole surface free. The warm setting is perfect for late nights.",
  "The green works beautifully with my oak desk. I would love a wider size for two monitors.",
  "Six hours on the train and my tea was still hot. No leaks in my backpack either.",
];
export const providers = ["Market", "Storefront", "Survey"];
export const sample = {
  source: "Community",
  id: "example-1",
  author: "Ivy Dale",
  product: "Pocket notebook",
  rating: 5,
  date: "2026-06-24",
  text: "The dot grid makes planning my week so easy.",
};
function record(i) {
  const rating =
    i === 2 ? 3 : [4, 11, 17, 21, 28, 31].includes(i) ? 4 : i === 22 ? 2 : 5;
  const offset = i < 6 ? i : Math.floor(i * 4.5);
  const day = new Date(Date.UTC(2026, 5, 23 - offset));
  const row = {
    id: "r" + i,
    author: people[i],
    product: items[i % 6],
    rating,
    date: day.toISOString().slice(0, 10),
    text:
      specials[i] ||
      (i === 22
        ? "The edges started curling on the second day."
        : lines[i % 12]),
  };
  return row;
}
const adapters = {
  Market: (r) => ({
    key: r.id,
    buyer: r.author,
    item: r.product,
    stars: r.rating,
    created: Date.parse(r.date) / 1000,
    comment: r.text,
  }),
  Storefront: (r) => r,
  Survey: (r) => ({
    ref: r.id,
    participant: r.author,
    topic: r.product,
    score: r.rating * 2,
    day: r.date,
    response: r.text,
  }),
};
export function readFeed(source, expanded) {
  return people
    .map((_, i) => i)
    .filter((i) => providers[i % 3] === source && (expanded || i >= 3))
    .map((i) => adapters[source](record(i)));
}
export function normalize(source, r) {
  if (source === "Market")
    return validate({
      source,
      id: r.key,
      author: r.buyer,
      product: r.item,
      rating: r.stars,
      date: new Date(r.created * 1000).toISOString().slice(0, 10),
      text: r.comment,
    });
  if (source === "Survey")
    return validate({
      source,
      id: r.ref,
      author: r.participant,
      product: r.topic,
      rating: r.score / 2,
      date: r.day,
      text: r.response,
    });
  return validate({ ...r, source });
}
export function validate(row) {
  if (!row || typeof row !== "object")
    throw new RangeError("Each review must be an object.");
  const result = {};
  for (const [key, limit] of Object.entries({
    source: 30,
    id: 64,
    author: 60,
    product: 80,
    text: 1500,
    date: 10,
  })) {
    const val = row[key];
    if (
      typeof val !== "string" ||
      !val.trim() ||
      val.length > limit ||
      /[\x00-\x1f]/.test(val)
    )
      throw new RangeError("Invalid " + key + " (1–" + limit + " characters).");
    result[key] = val.trim();
  }
  if (
    !/^\d{4}-\d\d-\d\d$/.test(result.date) ||
    !Number.isFinite(Date.parse(result.date)) ||
    new Date(result.date).toISOString().slice(0, 10) !== result.date
  )
    throw new RangeError("Use a real YYYY-MM-DD date.");
  if (!Number.isInteger(row.rating) || row.rating < 1 || row.rating > 5)
    throw new RangeError("Rating must be a whole number from 1 to 5.");
  return { ...result, rating: row.rating };
}
