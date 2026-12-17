# OAYS store

A store (`index.html`) and an admin panel (`admin.html`), with orders, stock, prices, reviews and
Contact Us messages saved in **MongoDB**. The `api/` folder holds the server code; on Vercel each
file there becomes a serverless function, so the whole site stays in this one repo.

```
index.html, admin.html, js/, css/, assets/   ← the pages (static)
api/store.js       GET  live stock, prices and reviews
api/orders.js      POST place an order / look up an order (order ID + mobile)
api/reviews.js     POST write a review
api/enquiries.js   POST Contact Us form
api/admin.js       admin panel: login, orders, stock, prices, settings, backup  (password protected)
api/_lib/          shared server code (not a public endpoint)
dev-server.js      local test server only (Vercel doesn't use it)
```

Product details, starting stock/prices and coupons are in `js/data.js`. The server reads the same
file, so prices and coupons are always worked out on the server, not trusted from the browser.

## 1. Create the database (MongoDB Atlas, free)

1. Sign up at https://www.mongodb.com/cloud/atlas and create a free **M0** cluster.
   Pick **AWS / Mumbai (ap-south-1)** so it is close to your customers.
2. **Database Access** → add a database user with a password.
3. **Network Access** → add `0.0.0.0/0` (Vercel's servers don't have fixed IP addresses).
4. **Connect → Drivers** → copy the connection string and put your user's password into it.

## 2. Run it on your computer (optional)

Needs Node.js 20 or newer.

1. Copy `.env.example` to `.env` and fill in `MONGODB_URI`, `ADMIN_PASSWORD` and `ADMIN_SECRET`.
2. Double-click `start-site.bat` (or run `npm install` and then `npm run dev`).
3. Store: http://localhost:8080. Admin: http://localhost:8080/admin.html

## 3. Deploy on Vercel

1. Push this repo to GitHub and import it in Vercel. Framework preset: **Other**. Leave the build
   settings empty.
2. **Settings → Environment Variables**: add `MONGODB_URI`, `ADMIN_PASSWORD` and `ADMIN_SECRET`
   (same as in `.env`).
3. Optional but faster: **Settings → Functions → Function Region** → Mumbai (`bom1`), to match Atlas.
4. Deploy. The store is at `https://your-project.vercel.app/` and the admin at `/admin.html`.

After changing environment variables, redeploy for them to take effect.

## Admin panel

Sign in with `ADMIN_PASSWORD`. You can change the password under **Settings**; after that the new
password (stored hashed in the database) is used instead, and other signed-in devices are logged out.
After 8 wrong passwords from one address, login is blocked for 15 minutes.

From the panel you can move orders through Confirmed → Packed → Shipped → Out for Delivery → Delivered
(customers see this on Track Order), cancel orders (stock goes back), refund, adjust stock and prices,
see customers and messages, export orders to CSV, and download or restore a backup.

## Still demo-only

- **Online payment** (UPI / card) is simulated. Connect a gateway such as Razorpay before accepting
  online payments.
- **Customer login** uses a fixed demo OTP (`1234`). Connect an SMS OTP service before relying on it.
  Because of this, the "login only" coupon (WELCOME10) can't be strictly enforced yet.
- Customers track orders with **order ID + mobile number**. "My Orders" lists orders placed from the
  same device.
