/* MongoDB connection, reused across requests while a serverless instance is warm. */
const { MongoClient } = require("mongodb");
const { HttpError } = require("./http");
const { PRODUCTS, STORE } = require("../../js/data.js");

let clientPromise = null;
let setupPromise = null;

async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new HttpError(500, "MONGODB_URI is not set. Add it in Vercel → Settings → Environment Variables (or in .env when running locally).");
  if (!clientPromise) {
    clientPromise = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 })
      .connect()
      .catch((e) => { clientPromise = null; throw e; });
  }
  const db = (await clientPromise).db(process.env.MONGODB_DB || "oays");
  if (!setupPromise) setupPromise = setup(db).catch((e) => { setupPromise = null; throw e; });
  await setupPromise;
  return db;
}

/* Runs once per server start: indexes, and a stock/price record for every product in js/data.js. */
async function setup(db) {
  await Promise.all([
    db.collection("orders").createIndex({ date: -1 }),
    db.collection("orders").createIndex({ phone: 1 }),
    db.collection("stock_log").createIndex({ date: -1 }),
    db.collection("reviews").createIndex({ pid: 1, date: -1 }),
    db.collection("enquiries").createIndex({ date: -1 }),
    db.collection("login_attempts").createIndex({ at: 1 }, { expireAfterSeconds: 3600 }),
    db.collection("products").bulkWrite(PRODUCTS.map((p) => ({
      updateOne: { filter: { _id: p.id }, update: { $setOnInsert: { stock: p.stock, price: p.price, mrp: p.mrp } }, upsert: true }
    })))
  ]);
}

/* Current stock / price / MRP of every product (database values win over js/data.js). */
async function getProducts(db) {
  const docs = await db.collection("products").find().toArray();
  const byId = new Map(docs.map((d) => [d._id, d]));
  return PRODUCTS.map((p) => {
    const d = byId.get(p.id) || {};
    return { id: p.id, name: p.name, img: p.images[0], stock: d.stock ?? p.stock, price: d.price ?? p.price, mrp: d.mrp ?? p.mrp };
  });
}
const publicProducts = (list) => list.map(({ id, stock, price, mrp }) => ({ id, stock, price, mrp }));

async function logStock(db, entries) {
  if (entries.length) await db.collection("stock_log").insertMany(entries.map((e) => ({ date: new Date().toISOString(), ...e })));
}

/* Order stages — same as js/shared.js */
const STAGES = ["Order Placed", "Confirmed", "Packed", "Shipped", "Out for Delivery", "Delivered"];
function orderStage(o) {
  if (o.cancelled) return { idx: -1, label: "Cancelled" };
  if (Number.isInteger(o.stage)) return { idx: o.stage, label: STAGES[o.stage] };
  const hrs = (Date.now() - new Date(o.date)) / 36e5;
  const idx = hrs < 12 ? 1 : hrs < 24 ? 2 : hrs < 72 ? 3 : hrs < 120 ? 4 : 5;
  return { idx, label: STAGES[idx] };
}

/* Strip Mongo's _id from a document */
const clean = ({ _id, ...rest }) => rest;

module.exports = { getDb, getProducts, publicProducts, logStock, STAGES, orderStage, clean, PRODUCTS, STORE };
