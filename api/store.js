/* GET /api/store — live stock & prices and product reviews for the storefront. */
const { endpoint, send } = require("./_lib/http");
const { getDb, getProducts, publicProducts } = require("./_lib/db");

module.exports = endpoint(["GET"], async (req, res) => {
  const db = await getDb();
  const [products, reviewDocs] = await Promise.all([
    getProducts(db),
    db.collection("reviews").find({}, { projection: { _id: 0, phone: 0 } }).sort({ date: -1 }).limit(1000).toArray()
  ]);
  const reviews = {};
  reviewDocs.forEach(({ pid, ...r }) => (reviews[pid] = reviews[pid] || []).push(r));
  send(res, 200, { products: publicProducts(products), reviews });
});
